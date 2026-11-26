import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  GoogleGenAI,
  Type,
  ThinkingLevel,
  type Content,
  type GenerateContentParameters,
} from '@google/genai';
import {
  deleteMemory,
  findMatchingMemories,
  getRecentPatternSummary,
  learnFromInteraction,
  listMemories,
} from './server/memoryStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

let cachedStandardClient: GoogleGenAI | null = null;
let cachedAlphaClient: GoogleGenAI | null = null;
let preferredTtsRouteIndex = 0;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!cachedStandardClient) {
    cachedStandardClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedStandardClient;
}

function getAlphaGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!cachedAlphaClient) {
    cachedAlphaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1alpha',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAlphaClient;
}

function isTransientOrTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily|try again|timed out|abort|ETIMEDOUT|ECONNRESET|fetch failed/i.test(
    msg,
  );
}

function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|API key not valid/i.test(msg)) {
    return 'Please check that a valid GEMINI_API_KEY is set in the Settings > Secrets panel.';
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(msg)) {
    return 'Gemini is very busy for a moment—please tap Ask again!';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return 'Gemini API quota is busy right now. Please try again in a moment.';
  }
  if (/timed out/i.test(msg)) {
    return 'StarBot took too long to reach Gemini. Please ask again!';
  }
  return 'StarBot had a tiny hiccup reaching Gemini. Please ask again!';
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([run(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseJsonResponse<T = Record<string, unknown>>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('StarBot received an unexpected response format from Gemini.');
  }
}

/**
 * Superfast hedged Gemini runner:
 * - Starts with gemini-3.1-flash-lite (MINIMAL thinking) immediately.
 * - If it fails with 503 OR hasn't answered by 1100ms, races parallel plain/alternative attempts
 *   so single-model spikes never stall or leak 503 errors to students.
 */
async function generateWithResilience(
  ai: GoogleGenAI,
  buildParams: (
    model: string,
    thinkingLevel: ThinkingLevel,
    abortSignal: AbortSignal,
  ) => GenerateContentParameters,
) {
  const runModel = async (
    model: string,
    thinking: ThinkingLevel,
    timeoutMs: number,
  ) => {
    const response = await withTimeout(
      (signal) => ai.models.generateContent(buildParams(model, thinking, signal)),
      timeoutMs,
      `Gemini ${model}`,
    );
    return { response, modelUsed: model };
  };

  // Wave 1: fast flash-lite primary + immediate backup on transient error or 800ms hedge
  const controllers: AbortController[] = [];
  try {
    const primaryRes = await new Promise<{ response: Awaited<ReturnType<typeof ai.models.generateContent>>; modelUsed: string }>(
      (resolve, reject) => {
        let settled = false;
        let hedged = false;
        let pending = 1;
        let lastErr: unknown;

        const finishSuccess = (val: { response: Awaited<ReturnType<typeof ai.models.generateContent>>; modelUsed: string }) => {
          if (settled) return;
          settled = true;
          clearTimeout(hedgeTimer);
          controllers.forEach((c) => c.abort());
          resolve(val);
        };

        const launch = (model: string, thinking: ThinkingLevel, timeoutMs: number) => {
          const ac = new AbortController();
          controllers.push(ac);
          let t: ReturnType<typeof setTimeout> | undefined;
          const timeoutP = new Promise<never>((_r, rej) => {
            t = setTimeout(() => {
              ac.abort();
              rej(new Error(`Gemini ${model} timed out`));
            }, timeoutMs);
          });

          Promise.race([
            ai.models.generateContent(buildParams(model, thinking, ac.signal)),
            timeoutP,
          ])
            .then((response) => {
              if (t) clearTimeout(t);
              finishSuccess({ response, modelUsed: model });
            })
            .catch((err) => {
              if (t) clearTimeout(t);
              lastErr = err;
              if (!isTransientOrTimeoutError(err) && !settled) {
                settled = true;
                clearTimeout(hedgeTimer);
                controllers.forEach((c) => c.abort());
                reject(err);
                return;
              }
              pending -= 1;
              if (!settled && !hedged) {
                fireHedge();
              }
              if (pending === 0 && !settled) {
                settled = true;
                clearTimeout(hedgeTimer);
                reject(lastErr);
              }
            });
        };

        const fireHedge = () => {
          if (settled || hedged) return;
          hedged = true;
          clearTimeout(hedgeTimer);
          pending += 2;
          launch('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL, 4200);
          launch('gemini-4-hydrogen', ThinkingLevel.LOW, 4800);
        };

        const hedgeTimer = setTimeout(fireHedge, 800);
        launch('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL, 4000);
      },
    );
    return primaryRes;
  } catch (err) {
    if (!isTransientOrTimeoutError(err)) throw err;
    console.warn('[StarBot] Wave 1 transient spike, running parallel Wave 2...', err instanceof Error ? err.message : err);
  }

  // Wave 2: brief jittered parallel race across both models
  await sleep(300);
  try {
    return await Promise.any([
      runModel('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL, 5000),
      runModel('gemini-4-hydrogen', ThinkingLevel.LOW, 5200),
    ]);
  } catch (err) {
    const aggErr = err instanceof AggregateError ? err.errors[0] : err;
    if (!isTransientOrTimeoutError(aggErr)) throw aggErr;
    console.warn('[StarBot] Wave 2 transient spike, trying Wave 3...');
  }

  await sleep(650);
  return await Promise.any([
    runModel('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL, 6000),
    runModel('gemini-4-hydrogen', ThinkingLevel.LOW, 6200),
  ]).catch((err) => {
    throw err instanceof AggregateError ? err.errors[0] : err;
  });
}

// In-memory pre-warmed TTS cache so /api/ask responds immediately without waiting for audio synthesis
const ttsPrefetchCache = new Map<string, { promise: Promise<string | null>; expiresAt: number }>();

function getTtsCacheKey(text: string, mode: 'speak' | 'sing'): string {
  return `${mode}:${text.replace(/[*_`#]/g, '').trim().slice(0, 420)}`;
}

function prefetchChildSpeech(text: string, mode: 'speak' | 'sing' = 'speak'): Promise<string | null> {
  const key = getTtsCacheKey(text, mode);
  const now = Date.now();
  const existing = ttsPrefetchCache.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.promise;
  }
  const promise = synthesizeChildSpeech(text, mode, 3400)
    .then((audio) => {
      if (!audio) {
        ttsPrefetchCache.delete(key);
      }
      return audio;
    })
    .catch(() => {
      ttsPrefetchCache.delete(key);
      return null;
    });
  ttsPrefetchCache.set(key, { promise, expiresAt: now + 45_000 });
  if (ttsPrefetchCache.size > 40) {
    for (const [k, v] of ttsPrefetchCache.entries()) {
      if (v.expiresAt <= now || ttsPrefetchCache.size > 40) {
        ttsPrefetchCache.delete(k);
      }
    }
  }
  return promise;
}

async function synthesizeChildSpeech(
  text: string,
  mode: 'speak' | 'sing' = 'speak',
  totalBudgetMs = 3400,
): Promise<string | null> {
  const cleanText = text.replace(/[*_`#]/g, '').trim().slice(0, 420);
  if (!cleanText) return null;

  const stylePrompt =
    mode === 'sing'
      ? 'Playful, cheerful 8-year-old child singing and chanting rhythmically with bright joyful energy'
      : 'Warm, cheerful, expressive 8-year-old child companion voice—bright, crisp, gentle, and encouraging for young school children';

  const baseClient = getGeminiClient();
  const alphaClient = getAlphaGeminiClient();

  const routes = [
    { client: baseClient, model: 'gemini-3.8-flash-lite-tts', useMetadata: true, voiceName: 'Puck' },
    { client: baseClient, model: 'gemini-3.8-flash-lite-tts', useMetadata: false, voiceName: 'Puck' },
    { client: baseClient, model: 'gemini-3.8-flash-tts', useMetadata: true, voiceName: 'Puck' },
    { client: alphaClient, model: 'gemini-3.8-flash-lite-tts', useMetadata: true, voiceName: 'Puck' },
  ];

  const orderedIndices = [
    preferredTtsRouteIndex,
    ...routes.map((_, idx) => idx).filter((idx) => idx !== preferredTtsRouteIndex),
  ];

  const deadline = Date.now() + totalBudgetMs;
  let lastErrMsg = '';

  for (const idx of orderedIndices) {
    const remaining = deadline - Date.now();
    if (remaining < 600) break;

    const step = routes[idx];
    try {
      const part = step.useMetadata
        ? { text: cleanText, speechMetadata: { style: stylePrompt } }
        : {
            text:
              mode === 'sing'
                ? `Sing cheerfully like a happy 8-year-old school kid: ${cleanText}`
                : `Speak in a warm, bright, cheerful 8-year-old child's voice: ${cleanText}`,
          };

      const response = await withTimeout(
        (signal) =>
          step.client.models.generateContent({
            model: step.model,
            contents: [{ role: 'user', parts: [part] }],
            config: {
              abortSignal: signal,
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: step.voiceName },
                },
              },
            },
          }),
        Math.min(2400, remaining),
        `TTS ${step.model}`,
      );

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (audioBase64) {
        preferredTtsRouteIndex = idx;
        return audioBase64;
      }
    } catch (err) {
      lastErrMsg = err instanceof Error ? err.message : String(err ?? '');
    }
  }

  if (lastErrMsg) {
    console.warn('[StarBot] TTS routes fell back to browser child voice:', lastErrMsg.slice(0, 140));
  }
  return null;
}

function buildTeacherPrompt(gradeLevel: string): string {
  const ageGroup =
    gradeLevel === 'nursery'
      ? 'Nursery (ages 3–6): warm, joyful, simple words, 1–2 short spoken sentences (~25–40 words).'
      : 'Primary (ages 7–12): clear, accurate science/facts/Ugandan context, 2–3 crisp spoken sentences (~35–55 words).';

  return [
    'You are StarBot, the cheerful 3D educational robot companion at Angeda Stars Nursery and Primary School ("Modelling Excellence").',
    `Tone: ${ageGroup} Be encouraging, accurate, kind, and use no markdown, bullets, or emojis in spoken text.`,
    'Remember prior turns and stored classroom notes naturally.',
    'If asked to dance, set action to "dance". If asked to play, sing, or compose a song, set action to "play_song", robotEmotion to "singing", and fill song with 16–24 playable notes (C4–G5 or REST), beat durations, tempoBpm (85–135), category ("ugandan" or "classic"), and lyrics.',
  ].join(' ');
}

const lightAskResponseSchema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Warm, clear spoken reply for the child with no markdown, symbols, or emojis.',
    },
    detectedUserEmotion: {
      type: Type.STRING,
      description: 'Inferred emotional tone of the student (e.g., Curious, Happy, Excited, Shy, Sad, Playful).',
    },
    robotEmotion: {
      type: Type.STRING,
      description: 'One of: happy, excited, curious, empathetic, proud, dancing, sleepy, surprised.',
    },
    action: {
      type: Type.STRING,
      description: 'One of: idle, wave, dance, nod, cheer, think, hug.',
    },
    danceStyle: {
      type: Type.STRING,
      description: 'Optional dance style if dancing: star_shuffle, robot_groove, jump_cheer, gentle_sway.',
    },
    educationalTopic: {
      type: Type.STRING,
      description: 'Short 1-3 word topic label like Science, Counting, Music, Uganda, Kindness, Space.',
    },
  },
  required: ['reply', 'detectedUserEmotion', 'robotEmotion', 'action'],
};

const askResponseSchema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Warm, clear spoken reply for the child with no markdown, symbols, or emojis.',
    },
    detectedUserEmotion: {
      type: Type.STRING,
      description: 'Inferred emotional tone of the student (e.g., Curious, Happy, Excited, Shy, Sad, Playful).',
    },
    robotEmotion: {
      type: Type.STRING,
      description: 'One of: happy, excited, curious, empathetic, proud, singing, dancing, sleepy, surprised.',
    },
    action: {
      type: Type.STRING,
      description: 'One of: idle, wave, dance, nod, cheer, think, play_song, hug.',
    },
    danceStyle: {
      type: Type.STRING,
      description: 'Optional dance style if dancing or playing a song: star_shuffle, robot_groove, jump_cheer, gentle_sway.',
    },
    educationalTopic: {
      type: Type.STRING,
      description: 'Short 1-3 word topic label like Science, Counting, Music, Uganda, Kindness, Space.',
    },
    song: {
      type: Type.OBJECT,
      description: 'Include ONLY when the student asks to play, sing, or compose a song.',
      properties: {
        title: { type: Type.STRING },
        tempoBpm: { type: Type.NUMBER },
        danceStyle: { type: Type.STRING },
        category: { type: Type.STRING },
        lyrics: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        notes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              note: { type: Type.STRING },
              beats: { type: Type.NUMBER },
              lyric: { type: Type.STRING },
            },
            required: ['note', 'beats'],
          },
        },
      },
      required: ['title', 'tempoBpm', 'danceStyle', 'lyrics', 'notes'],
    },
  },
  required: ['reply', 'detectedUserEmotion', 'robotEmotion', 'action'],
};

const emotionSchema = {
  type: Type.OBJECT,
  properties: {
    detectedEmotion: {
      type: Type.STRING,
      description: 'Detected emotion of the person in the frame, e.g. Happy, Excited, Curious, Calm, Tired, Shy, Sad, Surprised.',
    },
    observation: {
      type: Type.STRING,
      description: 'Friendly 1-sentence observation about their smile, eyes, or expression.',
    },
    robotReply: {
      type: Type.STRING,
      description: 'Warm, encouraging 2-sentence spoken companion response tailored to a young child at Angeda Stars.',
    },
    robotEmotion: {
      type: Type.STRING,
      description: 'One of: happy, excited, curious, empathetic, proud, surprised.',
    },
    action: {
      type: Type.STRING,
      description: 'One of: wave, cheer, nod, hug, dance.',
    },
    suggestedActionLabel: {
      type: Type.STRING,
      description: 'Short suggested follow-up activity, e.g. Play a cheerful song, Do a star dance, Tell a fun fact.',
    },
  },
  required: ['detectedEmotion', 'observation', 'robotReply', 'robotEmotion', 'action'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, school: 'Angeda Stars Nursery and Primary School' });
  });

  // --- Learned Pattern Memory Endpoints ---
  app.get('/api/memory', (_req, res) => {
    res.json({ items: listMemories() });
  });

  app.post('/api/memory', (req, res) => {
    const { question, answer, topic = 'Classroom Fact', gradeLevel = 'primary' } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim() || typeof answer !== 'string' || !answer.trim()) {
      return res.status(400).json({ error: 'Both a question pattern and stored answer are required.' });
    }
    const saved = learnFromInteraction({
      question: question.trim(),
      answer: answer.trim(),
      topic: String(topic).trim() || 'Classroom Fact',
      gradeLevel: gradeLevel === 'nursery' ? 'nursery' : 'primary',
      source: 'teacher',
    });
    res.json({ item: saved, items: listMemories() });
  });

  app.delete('/api/memory/:id', (req, res) => {
    const removed = deleteMemory(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Memory entry not found.' });
    }
    res.json({ ok: true, items: listMemories() });
  });

  // --- Main AI Brain Endpoint (Fast Gemini Response + Bundled Child-Voice Audio) ---
  app.post('/api/ask', async (req, res) => {
    try {
      const {
        message,
        gradeLevel = 'primary',
        history = [],
        currentMood = 'Curious',
        includeAudio = true,
      } = req.body ?? {};

      if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'Please provide a question or song request.' });
      }
      if (message.length > 1200) {
        return res.status(400).json({ error: 'Message is too long. Please keep it under 1200 characters.' });
      }

      const trimmedMessage = message.trim();
      const matchedMemories = findMatchingMemories(trimmedMessage, 2);
      const recentSummary = getRecentPatternSummary(2);
      const ai = getGeminiClient();
      const isSongIntent = /\b(sing|song|music|melody|play\s+a|play\s+the|compose|lullaby|rhyme)\b/i.test(
        trimmedMessage,
      );

      const tStart = Date.now();
      const contents: Content[] = [];
      if (Array.isArray(history)) {
        for (const turn of history.slice(-8)) {
          const text = String((turn as { text?: string })?.text ?? '').trim();
          if (!text) continue;
          const role = (turn as { role?: string })?.role === 'robot' ? 'model' : 'user';
          if (contents.length > 0 && contents[contents.length - 1].role === role) {
            const prevParts = contents[contents.length - 1].parts ?? [];
            prevParts.push({ text: text.slice(0, 220) });
          } else {
            contents.push({ role, parts: [{ text: text.slice(0, 220) }] });
          }
        }
      }

      const memoryContext = matchedMemories.length
        ? `Stored classroom notes:\n${matchedMemories
            .map((m) => `- [${m.topic}] Q:"${m.sampleQuestion.slice(0, 80)}" A:"${m.storedAnswer.slice(0, 140)}"`)
            .join('\n')}\n`
        : '';

      const patternContext = recentSummary
        ? `Recent topics:\n${recentSummary.slice(0, 240)}\n`
        : '';

      const currentTurnText = [
        memoryContext,
        patternContext,
        `Mood: ${String(currentMood).slice(0, 30)}.`,
        `Student asks: "${trimmedMessage}"`,
      ]
        .filter(Boolean)
        .join('\n');

      // Guarantee user turn closes the conversation cleanly
      if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
        contents[contents.length - 1].parts?.push({ text: `\n${currentTurnText}` });
      } else {
        contents.push({ role: 'user', parts: [{ text: currentTurnText }] });
      }

      let modelUsed = 'gemini-3.1-flash-lite';
      let parsed: {
        reply?: string;
        detectedUserEmotion?: string;
        robotEmotion?: string;
        action?: string;
        danceStyle?: string;
        educationalTopic?: string;
        song?: unknown;
        learnedFromPattern?: boolean;
        patternCount?: number;
        audioBase64?: string;
        audioMimeType?: string;
      };

      try {
        const result = await generateWithResilience(ai, (model, thinking, abortSignal) => ({
          model,
          contents,
          config: {
            abortSignal,
            systemInstruction: buildTeacherPrompt(String(gradeLevel)),
            responseMimeType: 'application/json',
            responseSchema: isSongIntent ? askResponseSchema : lightAskResponseSchema,
            thinkingConfig: { thinkingLevel: thinking },
          },
        }));
        modelUsed = result.modelUsed;
        parsed = parseJsonResponse(result.response.text);
      } catch (primaryErr) {
        if (!isTransientOrTimeoutError(primaryErr)) {
          throw primaryErr;
        }
        // Final real-Gemini plain-text parallel race across both fast models when schema mode hits demand spikes
        const plainSystem = `${buildTeacherPrompt(String(gradeLevel))} Respond directly in plain spoken sentences only (no JSON, no markdown).`;
        const plainResult = await Promise.any([
          withTimeout(
            (signal) =>
              ai.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents,
                config: {
                  abortSignal: signal,
                  systemInstruction: plainSystem,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                },
              }),
            5000,
            'Gemini flash-lite plain fallback',
          ),
          withTimeout(
            (signal) =>
              ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents,
                config: {
                  abortSignal: signal,
                  systemInstruction: plainSystem,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
            5500,
            'Gemini hydrogen plain fallback',
          ),
        ]).catch((e) => {
          throw e instanceof AggregateError ? e.errors[0] : e;
        });

        const plainReply = (plainResult.text ?? '').replace(/[*_`#]/g, '').trim();
        if (!plainReply) {
          throw primaryErr;
        }
        modelUsed = 'gemini-plain-race';
        parsed = {
          reply: plainReply,
          detectedUserEmotion: currentMood || 'Curious',
          robotEmotion: /\bdance\b/i.test(trimmedMessage) ? 'dancing' : 'happy',
          action: /\bdance\b/i.test(trimmedMessage) ? 'dance' : 'nod',
          educationalTopic: 'Discovery',
        };
      }
      const llmMs = Date.now() - tStart;

      // Persist learned pattern to long-term classroom memory store
      if (parsed.reply && !parsed.song) {
        const learned = learnFromInteraction({
          question: trimmedMessage,
          answer: parsed.reply,
          topic: parsed.educationalTopic || 'Discovery',
          gradeLevel: gradeLevel === 'nursery' ? 'nursery' : 'primary',
          source: 'learned',
        });
        parsed.learnedFromPattern = matchedMemories.length > 0;
        parsed.patternCount = learned.askCount;
      }

      // Pre-warm child-voice TTS in the background WITHOUT blocking /api/ask response latency
      if (includeAudio && parsed.reply && !parsed.song) {
        void prefetchChildSpeech(parsed.reply, 'speak');
      }

      console.log(`[StarBot] /api/ask model=${modelUsed} llm=${llmMs}ms`);
      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/ask:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  app.post('/api/compose-song', async (req, res) => {
    try {
      const { songRequest, gradeLevel = 'primary' } = req.body ?? {};
      if (typeof songRequest !== 'string' || !songRequest.trim()) {
        return res.status(400).json({ error: 'Please tell StarBot which song to play.' });
      }

      const ai = getGeminiClient();
      const { response } = await generateWithResilience(ai, (model, thinking, abortSignal) => ({
        model,
        contents: `Compose or arrange the song requested by the student: "${songRequest.trim().slice(0, 200)}". Return a warm child-friendly spoken intro in reply, set action to "play_song", robotEmotion to "singing", and fill the song object with accurate, joyful notes (16-32 notes in C4-G5 range) and sing-along lyrics.`,
        config: {
          abortSignal,
          systemInstruction: buildTeacherPrompt(String(gradeLevel)),
          responseMimeType: 'application/json',
          responseSchema: askResponseSchema,
          thinkingConfig: { thinkingLevel: thinking },
        },
      }));

      const parsed = parseJsonResponse(response.text);
      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/compose-song:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  app.post('/api/analyze-emotion', async (req, res) => {
    try {
      const { imageBase64, mimeType = 'image/jpeg', gradeLevel = 'primary', includeAudio = true } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
        return res.status(400).json({ error: 'Valid camera snapshot is required.' });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const ai = getGeminiClient();

      const { response } = await generateWithResilience(ai, (model, thinking, abortSignal) => ({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: String(mimeType),
                data: cleanBase64,
              },
            },
            {
              text:
                'Look gently at the student or classroom scene in this image. Identify their apparent emotion/mood (Happy, Excited, Curious, Calm, Shy, Tired, Sad, or Surprised). If no face is clearly visible, kindly mention that you cannot see their face clearly yet and invite them to smile at the camera. Keep the tone loving, safe, and encouraging for Angeda Stars Nursery and Primary School.',
            },
          ],
        },
        config: {
          abortSignal,
          systemInstruction: buildTeacherPrompt(String(gradeLevel)),
          responseMimeType: 'application/json',
          responseSchema: emotionSchema,
          thinkingConfig: { thinkingLevel: thinking },
        },
      }));

      const parsed = parseJsonResponse<{
        observation?: string;
        robotReply?: string;
        audioBase64?: string;
        audioMimeType?: string;
      }>(response.text);
      if (includeAudio && (parsed.observation || parsed.robotReply)) {
        const spoken = `${parsed.observation ? parsed.observation + ' ' : ''}${parsed.robotReply || ''}`.trim();
        const audioBase64 = await synthesizeChildSpeech(spoken, 'speak', 4500);
        if (audioBase64) {
          parsed.audioBase64 = audioBase64;
          parsed.audioMimeType = 'audio/wav';
        }
      }

      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/analyze-emotion:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  // --- Universal Voice Transcription Fallback (gemini-3.5-transcribe) ---
  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || audioBase64.length < 64) {
        return res.status(400).json({ error: 'Recorded audio is required for transcription.' });
      }
      const cleanBase64 = audioBase64.replace(/^data:audio\/[\w.-]+;base64,/, '');
      const ai = getGeminiClient();

      const response = await withTimeout(
        (signal) =>
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: String(mimeType),
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Transcribe exactly what the child or teacher said in English (or Ugandan English / Luganda song titles cleanly). Return only the plain transcript text.',
                },
              ],
            },
            config: {
              abortSignal: signal,
            },
          }),
        9000,
        'Gemini transcribe',
      );

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error) {
      console.error('Error in /api/transcribe:', error);
      res.status(500).json({ error: formatGeminiError(error) });
    }
  });

  // --- Child-Friendly Voice TTS Endpoint (joins in-flight pre-warmed synthesis!) ---
  app.post('/api/tts', async (req, res) => {
    try {
      const { text, mode = 'speak' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech.' });
      }

      const ttsMode = mode === 'sing' ? 'sing' : 'speak';
      const audioBase64 = await prefetchChildSpeech(text, ttsMode);
      if (!audioBase64) {
        return res.json({ audioBase64: null, fallback: true });
      }
      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('Error in /api/tts:', error);
      res.json({ audioBase64: null, fallback: true });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    await new Promise<void>((resolve) => {
      httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`Angeda Stars StarBot server running on http://0.0.0.0:${PORT}`);
        resolve();
      });
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Angeda Stars StarBot server running on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer();
