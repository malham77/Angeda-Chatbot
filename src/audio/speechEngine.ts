export interface SpeechCallbacks {
  onStart?: () => void;
  onWord?: () => void;
  onEnd?: () => void;
}

class SpeechEngine {
  private muted = false;
  private rate = 0.98;
  private isSpeaking = false;
  private lipTimer: number | null = null;
  private audioCtx: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private currentAudioUrl: string | null = null;
  private safetyTimer: number | null = null;
  private activeToken = 0;
  private wavCache = new Map<string, string>();

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    return this.audioCtx;
  }

  /**
   * Call synchronously inside click/submit handlers so Web Audio remains unlocked
   * even after async Gemini API or voice transcription round-trips.
   */
  public unlockAudio() {
    if (typeof window === 'undefined') return;
    try {
      const ctx = this.getAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {
      // ignore if audio context blocked prior to gesture
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  public setRate(rate: number) {
    this.rate = rate;
    const clamped = Math.max(0.88, Math.min(1.24, rate + 0.04));
    if (this.currentAudio) {
      this.currentAudio.playbackRate = clamped;
    }
    if (this.currentSource) {
      this.currentSource.playbackRate.value = clamped;
    }
  }

  public getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  public stop() {
    this.activeToken++;
    this.isSpeaking = false;
    if (this.lipTimer !== null) {
      globalThis.clearInterval(this.lipTimer);
      this.lipTimer = null;
    }
    if (this.safetyTimer !== null) {
      globalThis.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch {
        // ignore already-stopped source
      }
      this.currentSource = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl);
      this.currentAudioUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private playBrowserKidFallback(cleanText: string, token: number, callbacks?: SpeechCallbacks) {
    if (token !== this.activeToken || this.muted) return;

    const runMouthOnly = () => {
      if (token !== this.activeToken || this.muted) return;
      this.isSpeaking = true;
      callbacks?.onStart?.();
      const approxMs = Math.min(6000, Math.max(1200, cleanText.length * 55));
      this.lipTimer = globalThis.setInterval(() => callbacks?.onWord?.(), 150) as unknown as number;
      this.safetyTimer = globalThis.setTimeout(() => {
        if (token === this.activeToken) {
          this.stop();
          callbacks?.onEnd?.();
        }
      }, approxMs) as unknown as number;
    };

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      runMouthOnly();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en/i.test(v.lang) && /(aria|jenny|samantha|karen|zira|google us|natural)/i.test(v.name)) ||
      voices.find((v) => /en/i.test(v.lang)) ||
      voices[0];
    if (preferred) utterance.voice = preferred;

    // Bright playful child-friendly pitch
    utterance.pitch = 1.6;
    utterance.rate = Math.min(1.16, this.rate + 0.05);

    let started = false;
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      if (token === this.activeToken) {
        this.isSpeaking = false;
        if (this.lipTimer !== null) {
          globalThis.clearInterval(this.lipTimer);
          this.lipTimer = null;
        }
        if (this.safetyTimer !== null) {
          globalThis.clearTimeout(this.safetyTimer);
          this.safetyTimer = null;
        }
      }
      callbacks?.onEnd?.();
    };

    utterance.onstart = () => {
      if (token !== this.activeToken) return;
      started = true;
      this.isSpeaking = true;
      callbacks?.onStart?.();
      if (this.lipTimer === null) {
        this.lipTimer = globalThis.setInterval(() => callbacks?.onWord?.(), 135) as unknown as number;
      }
    };

    utterance.onboundary = () => callbacks?.onWord?.();
    utterance.onend = finish;
    utterance.onerror = () => {
      if (!started && token === this.activeToken) {
        runMouthOnly();
      } else {
        finish();
      }
    };

    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
    window.speechSynthesis.speak(utterance);

    // Watchdog: if browser speechSynthesis never triggers onstart (e.g. headless/silent driver), still animate mouth & finish
    const startWatchdog = globalThis.setTimeout(() => {
      if (!started && !ended && token === this.activeToken) {
        started = true;
        this.isSpeaking = true;
        callbacks?.onStart?.();
        if (this.lipTimer === null) {
          this.lipTimer = globalThis.setInterval(() => callbacks?.onWord?.(), 140) as unknown as number;
        }
      }
    }, 900);

    const safetyMs = Math.max(3800, cleanText.length * 85 + 2200);
    this.safetyTimer = globalThis.setTimeout(() => {
      globalThis.clearTimeout(startWatchdog);
      if (!ended && token === this.activeToken) {
        finish();
      }
    }, safetyMs) as unknown as number;
  }

  private async playDecodedWav(base64: string, cleanText: string, token: number, callbacks?: SpeechCallbacks) {
    if (token !== this.activeToken || this.muted) return;

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const playbackRate = Math.max(0.88, Math.min(1.22, this.rate + 0.04));

    // Preferred path: decode into unlocked Web Audio AudioBufferSourceNode (immune to post-async HTMLAudio autoplay blocks)
    const ctx = this.getAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const bufCopy = bytes.buffer.slice(0);
        const audioBuffer = await new Promise<AudioBuffer>((resolve, reject) => {
          const maybePromise = ctx.decodeAudioData(bufCopy, resolve, reject);
          if (maybePromise && typeof (maybePromise as Promise<AudioBuffer>).then === 'function') {
            (maybePromise as Promise<AudioBuffer>).then(resolve, reject);
          }
        });
        if (token !== this.activeToken || this.muted) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = playbackRate;
        source.connect(ctx.destination);
        this.currentSource = source;

        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          if (token === this.activeToken) {
            this.isSpeaking = false;
            if (this.lipTimer !== null) {
              globalThis.clearInterval(this.lipTimer);
              this.lipTimer = null;
            }
            if (this.safetyTimer !== null) {
              globalThis.clearTimeout(this.safetyTimer);
              this.safetyTimer = null;
            }
            if (this.currentSource === source) {
              this.currentSource = null;
            }
          }
          callbacks?.onEnd?.();
        };

        source.onended = finish;
        this.isSpeaking = true;
        callbacks?.onStart?.();
        this.lipTimer = globalThis.setInterval(() => callbacks?.onWord?.(), 120) as unknown as number;
        const durationMs = (audioBuffer.duration / playbackRate) * 1000 + 800;
        this.safetyTimer = globalThis.setTimeout(finish, durationMs) as unknown as number;
        source.start(0);
        return;
      } catch {
        // Fall through to HTMLAudioElement path
      }
    }

    if (token !== this.activeToken || this.muted) return;

    const blob = new Blob([bytes], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    this.currentAudioUrl = url;

    const audio = new Audio(url);
    audio.playbackRate = playbackRate;
    this.currentAudio = audio;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (token === this.activeToken) {
        this.isSpeaking = false;
        if (this.lipTimer !== null) {
          globalThis.clearInterval(this.lipTimer);
          this.lipTimer = null;
        }
        if (this.currentAudioUrl === url) {
          URL.revokeObjectURL(url);
          this.currentAudioUrl = null;
        }
        this.currentAudio = null;
      }
      callbacks?.onEnd?.();
    };

    audio.onplay = () => {
      if (token !== this.activeToken) return;
      this.isSpeaking = true;
      callbacks?.onStart?.();
      this.lipTimer = globalThis.setInterval(() => callbacks?.onWord?.(), 120) as unknown as number;
    };
    audio.onended = finish;
    audio.onerror = () => {
      if (!finished && token === this.activeToken) {
        this.playBrowserKidFallback(cleanText, token, callbacks);
      }
    };

    await audio.play();
  }

  public async playBundledOrSpeak(
    text: string,
    bundledAudioBase64?: string | null,
    callbacks?: SpeechCallbacks,
    mode: 'speak' | 'sing' = 'speak',
  ) {
    if (bundledAudioBase64) {
      this.stop();
      if (this.muted || typeof window === 'undefined') {
        callbacks?.onEnd?.();
        return;
      }
      const cleanText = text.replace(/[*_`#]/g, '').trim();
      const token = this.activeToken;
      try {
        await this.playDecodedWav(bundledAudioBase64, cleanText, token, callbacks);
        return;
      } catch {
        if (token === this.activeToken && !this.muted) {
          this.playBrowserKidFallback(cleanText, token, callbacks);
        }
        return;
      }
    }
    return this.speak(text, callbacks, mode);
  }

  public async speak(text: string, callbacks?: SpeechCallbacks, mode: 'speak' | 'sing' = 'speak') {
    this.stop();
    if (this.muted || !text.trim() || typeof window === 'undefined') {
      callbacks?.onEnd?.();
      return;
    }

    const cleanText = text.replace(/[*_`#]/g, '').trim();
    const token = this.activeToken;

    try {
      const cacheKey = `${mode}:${cleanText}`;
      let base64 = this.wavCache.get(cacheKey);

      if (!base64) {
        const controller = new AbortController();
        const timeout = globalThis.setTimeout(() => controller.abort(), 3000);
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, mode }),
          signal: controller.signal,
        });
        globalThis.clearTimeout(timeout);

        if (!res.ok) throw new Error('TTS request failed');
        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64) throw new Error('Empty audio payload');
        base64 = data.audioBase64;
        if (this.wavCache.size > 25) {
          const firstKey = this.wavCache.keys().next().value;
          if (firstKey) this.wavCache.delete(firstKey);
        }
        this.wavCache.set(cacheKey, base64);
      }

      if (token !== this.activeToken || this.muted) return;
      await this.playDecodedWav(base64, cleanText, token, callbacks);
    } catch {
      if (token === this.activeToken && !this.muted) {
        this.playBrowserKidFallback(cleanText, token, callbacks);
      }
    }
  }
}

export const speechEngine = new SpeechEngine();

export interface VoiceRecognitionController {
  supported: boolean;
  start: (
    onResult: (transcript: string) => void,
    onError: (msg: string) => void,
    onEnd: () => void,
    onInterim?: (partial: string) => void,
  ) => void;
  stop: () => void;
}

export function createVoiceRecognition(): VoiceRecognitionController {
  if (typeof window === 'undefined') {
    return { supported: false, start: () => {}, stop: () => {} };
  }

  const SpeechRec =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  if (!SpeechRec && !hasMediaRecorder) {
    return { supported: false, start: () => {}, stop: () => {} };
  }

  let recognition: SpeechRecognitionInstance | null = null;
  let recorder: MediaRecorder | null = null;
  let recordStream: MediaStream | null = null;
  let recordTimeout: number | null = null;

  const stopRecorderOnly = () => {
    if (recordTimeout !== null) {
      globalThis.clearTimeout(recordTimeout);
      recordTimeout = null;
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    recordStream?.getTracks().forEach((t) => t.stop());
    recordStream = null;
  };

  const startGeminiRecorder = async (
    onResult: (transcript: string) => void,
    onError: (msg: string) => void,
    onEnd: () => void,
    onInterim?: (partial: string) => void,
  ) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStream = stream;
      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const mimeType =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
          : '';
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const effectiveMime = mimeType || rec.mimeType || 'audio/webm';
      recorder = rec;
      const chunks: Blob[] = [];

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStream = null;
        if (chunks.length === 0) {
          onEnd();
          return;
        }
        onInterim?.('Understanding your voice...');
        try {
          const blob = new Blob(chunks, { type: effectiveMime });
          const reader = new FileReader();
          const dataUrl: string = await new Promise((resolve, reject) => {
            reader.onloadend = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Could not read recorded audio.'));
            reader.readAsDataURL(blob);
          });
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: dataUrl, mimeType: effectiveMime }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Voice transcription failed.');
          const text = data.transcript?.trim();
          if (text) onResult(text);
          else onError('I did not catch any words—please try speaking again.');
        } catch (err) {
          onError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          onEnd();
        }
      };

      rec.start();
      onInterim?.('Listening...');
      recordTimeout = globalThis.setTimeout(() => {
        if (rec.state !== 'inactive') rec.stop();
      }, 7000) as unknown as number;
    } catch {
      onError('Microphone access was denied.');
      onEnd();
    }
  };

  return {
    supported: true,
    start(onResult, onError, onEnd, onInterim) {
      if (!SpeechRec) {
        void startGeminiRecorder(onResult, onError, onEnd, onInterim);
        return;
      }

      try {
        if (recognition) {
          recognition.abort();
        }
        let delivered = false;
        let latestTranscript = '';
        recognition = new SpeechRec();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          const lastIdx = event.results.length - 1;
          const res = event.results[lastIdx];
          const transcript = res?.[0]?.transcript?.trim();
          if (!transcript) return;
          latestTranscript = transcript;
          if (res.isFinal) {
            delivered = true;
            onResult(transcript);
          } else {
            onInterim?.(transcript);
          }
        };
        recognition.onerror = (event) => {
          if (event.error === 'not-allowed') {
            onError('Microphone access was denied.');
            onEnd();
          } else if (hasMediaRecorder && !delivered) {
            void startGeminiRecorder(onResult, onError, onEnd, onInterim);
          } else {
            onError('Could not hear clearly—please try again.');
            onEnd();
          }
        };
        recognition.onend = () => {
          if (!delivered && latestTranscript) {
            delivered = true;
            onResult(latestTranscript);
          }
          onEnd();
        };
        recognition.start();
      } catch {
        if (hasMediaRecorder) {
          void startGeminiRecorder(onResult, onError, onEnd, onInterim);
        } else {
          onError('Voice input is unavailable on this browser.');
          onEnd();
        }
      }
    },
    stop() {
      stopRecorderOnly();
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
    },
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: { results: ArrayLike<{ isFinal?: boolean; [idx: number]: { transcript: string } }> }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
