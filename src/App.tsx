import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Volume2, VolumeX } from 'lucide-react';
import { musicEngine } from './audio/musicEngine';
import { createVoiceRecognition, speechEngine } from './audio/speechEngine';
import { BottomAskBar } from './components/BottomAskBar';
import { FeatureSidebar, type SidebarPanel } from './components/FeatureSidebar';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { mountRobotScene, type RobotSceneController } from './robot/RobotScene';
import type {
  AskRobotResponse,
  CameraPreset,
  ChatTurn,
  DanceStyle,
  EmotionAnalysisResponse,
  GradeLevel,
  LearnedMemoryItem,
  RobotAction,
  RobotEmotion,
  RobotFinishTheme,
  SongPayload,
  UploadedSongTrack,
} from './types/robot';
import {
  deleteUploadedSong,
  listUploadedSongs,
  saveUploadedSong,
} from './utils/uploadedSongsDb';

const CHAT_STORAGE_KEY = 'angeda_starbot_conversation_v1';
const MEMORY_STORAGE_KEY = 'angeda_starbot_memories_v1';

const MOOD_RESPONSES: Record<
  string,
  { reply: string; robotEmotion: RobotEmotion; action: RobotAction }
> = {
  Happy: {
    reply: 'Your smile lights up our Angeda Stars courtyard! Let us celebrate with a cheerful wave and learn something wonderful!',
    robotEmotion: 'excited',
    action: 'cheer',
  },
  Excited: {
    reply: 'Whoa, I can feel your awesome energy! Shall we dance to a Ugandan beat or explore an exciting science question?',
    robotEmotion: 'excited',
    action: 'dance',
  },
  Curious: {
    reply: 'Curiosity is a superpower at Angeda Stars! Ask me anything about animals, numbers, space, or music!',
    robotEmotion: 'curious',
    action: 'think',
  },
  Calm: {
    reply: 'Peaceful and focused—what a wonderful way to learn today. I am right here whenever you want to chat or hear a gentle song.',
    robotEmotion: 'happy',
    action: 'nod',
  },
  Tired: {
    reply: 'Feeling a little sleepy? Take a gentle deep breath with me. I can play Twinkle Twinkle Little Star if you would like to relax.',
    robotEmotion: 'sleepy',
    action: 'idle',
  },
  Sad: {
    reply: 'It is always okay to feel sad sometimes. You are never alone at Angeda Stars—sending you a big warm StarBot hug!',
    robotEmotion: 'empathetic',
    action: 'hug',
  },
};

function loadSavedHistory(): ChatTurn[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-14) : [];
  } catch {
    return [];
  }
}

function loadSavedMemories(): LearnedMemoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function findOfflineMemoryReply(prompt: string, items: LearnedMemoryItem[]): string | null {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0 || items.length === 0) return null;

  let bestScore = 0;
  let bestAnswer: string | null = null;
  for (const item of items) {
    const hay = `${item.sampleQuestion} ${item.questionPattern} ${item.topic}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (hay.includes(w)) score += 1;
    }
    if (score > bestScore && score >= 2) {
      bestScore = score;
      bestAnswer = item.storedAnswer;
    }
  }
  return bestAnswer;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RobotSceneController | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const voiceRecRef = useRef(createVoiceRecognition());

  const [gradeLevel, setGradeLevel] = useState<GradeLevel>('nursery');
  const [muted, setMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState(0.98);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<SidebarPanel>('learn');
  const [theme, setTheme] = useState<RobotFinishTheme>('angeda_uniform');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('companion');

  const [questionInput, setQuestionInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [activeDance, setActiveDance] = useState<DanceStyle | null>(null);
  const [currentSongTitle, setCurrentSongTitle] = useState<string | null>(null);
  const [currentMood, setCurrentMood] = useState<string>('Happy');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [history, setHistory] = useState<ChatTurn[]>(loadSavedHistory);
  const [memories, setMemories] = useState<LearnedMemoryItem[]>(loadSavedMemories);
  const [uploadedSongs, setUploadedSongs] = useState<UploadedSongTrack[]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanningEmotion, setIsScanningEmotion] = useState(false);

  const refreshMemories = useCallback(async () => {
    try {
      const res = await fetch('/api/memory');
      if (res.ok) {
        const data = (await res.json()) as { items?: LearnedMemoryItem[] };
        if (Array.isArray(data.items)) {
          setMemories(data.items);
        }
      }
    } catch {
      // Keep locally cached memories when offline
    }
  }, []);

  const refreshUploadedSongs = useCallback(async () => {
    const tracks = await listUploadedSongs();
    setUploadedSongs(tracks);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(history.slice(-14)));
    } catch {
      // ignore quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memories.slice(0, 120)));
    } catch {
      // ignore quota errors
    }
  }, [memories]);

  const speakResponse = useCallback((text: string, bundledAudioBase64?: string | null) => {
    void speechEngine.playBundledOrSpeak(text, bundledAudioBase64, {
      onStart: () => {
        sceneRef.current?.setThinking(false);
        sceneRef.current?.setListening(false);
        sceneRef.current?.setSpeaking(true);
      },
      onWord: () => sceneRef.current?.pulseMouth(),
      onEnd: () => sceneRef.current?.setSpeaking(false),
    });
  }, []);

  const handlePartTap = useCallback(
    (part: 'head' | 'chest' | 'hand') => {
      speechEngine.unlockAudio();
      musicEngine.playChime(part === 'head' ? 'happy' : part === 'hand' ? 'greet' : 'curious');
      if (part === 'head') {
        sceneRef.current?.setEmotion('excited');
        sceneRef.current?.setAction('nod');
        speakResponse('Hehe! That tickles my star antenna! What would you like to learn next?');
      } else if (part === 'hand') {
        sceneRef.current?.setEmotion('happy');
        sceneRef.current?.setAction('wave');
        speakResponse('High five, Angeda Star! You are doing awesome today!');
      } else {
        sceneRef.current?.setEmotion('proud');
        sceneRef.current?.setAction('cheer');
        speakResponse('Modelling Excellence at Angeda Stars Nursery and Primary School!');
      }
    },
    [speakResponse],
  );

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const controller = mountRobotScene(container, 'angeda_uniform', {
      onPartTap: handlePartTap,
      getAudioEnergy: (dt) => musicEngine.getEnergy(dt),
      getBeatState: (dt) => musicEngine.getBeatState(dt),
    });
    sceneRef.current = controller;
    refreshMemories();
    refreshUploadedSongs();

    return () => {
      speechEngine.stop();
      musicEngine.stopSong();
      controller.dispose();
      sceneRef.current = null;
    };
  }, [handlePartTap, refreshMemories, refreshUploadedSongs]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopAllActivities = useCallback(() => {
    musicEngine.stopSong();
    speechEngine.stop();
    setActiveDance(null);
    setCurrentSongTitle(null);
    sceneRef.current?.setSpeaking(false);
    sceneRef.current?.setThinking(false);
    sceneRef.current?.setListening(false);
    sceneRef.current?.setAction('idle');
    sceneRef.current?.setEmotion('happy');
  }, []);

  const playSongPayload = useCallback((song: SongPayload) => {
    musicEngine.stopSong();
    speechEngine.stop();
    sceneRef.current?.setThinking(false);
    sceneRef.current?.setListening(false);
    setCurrentSongTitle(song.title);
    const initialStyle = song.danceStyle || 'star_shuffle';
    setActiveDance(initialStyle);
    sceneRef.current?.setEmotion('singing');
    sceneRef.current?.setAction('play_song', initialStyle);

    musicEngine.playSong(song, {
      onNote: () => {
        sceneRef.current?.pulseMouth();
      },
      onSingLyric: (line) => {
        if (!speechEngine.getIsSpeaking()) {
          void speechEngine.speak(
            line,
            {
              onStart: () => sceneRef.current?.setSpeaking(true),
              onWord: () => sceneRef.current?.pulseMouth(),
              onEnd: () => sceneRef.current?.setSpeaking(false),
            },
            'sing',
          );
        }
      },
      onDanceShift: (nextStyle) => {
        setActiveDance(nextStyle);
        sceneRef.current?.setAction('play_song', nextStyle);
      },
      onEnd: () => {
        speechEngine.stop();
        setCurrentSongTitle(null);
        setActiveDance(null);
        sceneRef.current?.setSpeaking(false);
        sceneRef.current?.setAction('cheer');
        sceneRef.current?.setEmotion('happy');
        window.setTimeout(() => {
          sceneRef.current?.setAction('idle');
        }, 1800);
      },
    });
  }, []);

  const handlePlayUploadedSong = useCallback(
    (track: UploadedSongTrack) => {
      musicEngine.stopSong();
      speechEngine.stop();
      sceneRef.current?.setThinking(false);
      sceneRef.current?.setListening(false);
      setCurrentSongTitle(track.title);
      setActiveDance('star_shuffle');
      sceneRef.current?.setEmotion('dancing');
      sceneRef.current?.setAction('play_song', 'star_shuffle');

      void musicEngine.playUploadedTrack(track.blob, track.title, {
        onDanceShift: (nextStyle) => {
          setActiveDance(nextStyle);
          sceneRef.current?.setAction('play_song', nextStyle);
        },
        onEnd: () => {
          setCurrentSongTitle(null);
          setActiveDance(null);
          sceneRef.current?.setAction('cheer');
          sceneRef.current?.setEmotion('happy');
          window.setTimeout(() => {
            sceneRef.current?.setAction('idle');
          }, 1800);
        },
      });
    },
    [],
  );

  const handleUploadSongs = useCallback(
    async (files: FileList) => {
      const savedList: UploadedSongTrack[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name)) {
          continue;
        }
        const saved = await saveUploadedSong(file);
        savedList.push(saved);
      }
      if (savedList.length > 0) {
        setUploadedSongs((prev) => [...savedList, ...prev]);
        handlePlayUploadedSong(savedList[0]);
      } else {
        setErrorText('Please choose an audio file such as MP3, WAV, M4A, or OGG.');
      }
    },
    [handlePlayUploadedSong],
  );

  const handleDeleteUploadedSong = useCallback(async (id: string) => {
    await deleteUploadedSong(id);
    setUploadedSongs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleSubmitQuestion = useCallback(
    async (overrideText?: string) => {
      const prompt = (overrideText ?? questionInput).trim();
      if (!prompt || isLoading) return;

      speechEngine.unlockAudio();
      setQuestionInput('');
      setErrorText(null);
      setIsLoading(true);
      musicEngine.stopSong();
      speechEngine.stop();
      setCurrentSongTitle(null);
      setActiveDance(null);

      sceneRef.current?.setListening(false);
      sceneRef.current?.setSpeaking(false);
      sceneRef.current?.setThinking(true);
      sceneRef.current?.setEmotion('curious');
      sceneRef.current?.setAction('think');

      const controller = new AbortController();
      const requestTimeout = window.setTimeout(() => controller.abort(), 30000);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: prompt,
            gradeLevel,
            history: history.slice(-10),
            currentMood: currentMood || 'Curious',
            includeAudio: !muted,
          }),
          signal: controller.signal,
        });

        const data = (await res.json()) as AskRobotResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'StarBot had trouble reaching Gemini AI.');
        }

        const reply = data.reply || 'What a great question! Let us explore it together.';
        setCurrentMood(data.detectedUserEmotion || 'Curious');

        setHistory((prev) => [
          ...prev.slice(-12),
          { id: `${Date.now()}-u`, role: 'student', text: prompt, timestamp: Date.now() },
          { id: `${Date.now()}-r`, role: 'robot', text: reply, timestamp: Date.now() },
        ]);

        refreshMemories();
        sceneRef.current?.setThinking(false);

        if (data.song && Array.isArray(data.song.notes) && data.song.notes.length > 0) {
          playSongPayload(data.song);
        } else {
          const emotion: RobotEmotion = data.robotEmotion || 'happy';
          const action: RobotAction = data.action || 'nod';
          sceneRef.current?.setEmotion(emotion);
          sceneRef.current?.setAction(action, data.danceStyle);
          if (action === 'dance') {
            setActiveDance(data.danceStyle || 'star_shuffle');
          }
          speakResponse(reply, data.audioBase64);
        }
      } catch (err) {
        const offlineAnswer =
          typeof navigator !== 'undefined' && !navigator.onLine
            ? findOfflineMemoryReply(prompt, memories)
            : null;
        if (offlineAnswer) {
          sceneRef.current?.setThinking(false);
          sceneRef.current?.setEmotion('happy');
          sceneRef.current?.setAction('nod');
          speakResponse(offlineAnswer);
          return;
        }
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
        const msg = isOffline
          ? 'You are currently offline. Songs, dances, moods, and stored memories still work!'
          : isAbort
          ? 'StarBot took too long to reply. Please try asking again!'
          : err instanceof Error
          ? err.message
          : 'Something went wrong.';
        setErrorText(msg);
        sceneRef.current?.setThinking(false);
        sceneRef.current?.setEmotion('empathetic');
        sceneRef.current?.setAction('idle');
      } finally {
        window.clearTimeout(requestTimeout);
        setIsLoading(false);
      }
    },
    [
      currentMood,
      gradeLevel,
      history,
      isLoading,
      memories,
      muted,
      playSongPayload,
      questionInput,
      refreshMemories,
      speakResponse,
    ],
  );

  const handleRequestCustomSong = useCallback(
    async (songTitle: string) => {
      if (!songTitle.trim() || isLoading) return;
      speechEngine.unlockAudio();
      setErrorText(null);
      setIsLoading(true);
      musicEngine.stopSong();
      speechEngine.stop();
      sceneRef.current?.setListening(false);
      sceneRef.current?.setThinking(true);
      sceneRef.current?.setEmotion('curious');
      sceneRef.current?.setAction('think');

      const controller = new AbortController();
      const requestTimeout = window.setTimeout(() => controller.abort(), 22000);

      try {
        const res = await fetch('/api/compose-song', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ songRequest: songTitle, gradeLevel }),
          signal: controller.signal,
        });
        const data = (await res.json()) as AskRobotResponse & { error?: string };
        sceneRef.current?.setThinking(false);
        if (!res.ok || !data.song) {
          throw new Error(data.error || 'Could not compose that song right now.');
        }
        playSongPayload(data.song);
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Could not compose that song.');
        sceneRef.current?.setThinking(false);
        sceneRef.current?.setEmotion('empathetic');
        sceneRef.current?.setAction('idle');
      } finally {
        window.clearTimeout(requestTimeout);
        setIsLoading(false);
      }
    },
    [gradeLevel, isLoading, playSongPayload],
  );

  const handleToggleListen = useCallback(() => {
    speechEngine.unlockAudio();
    if (isListening) {
      voiceRecRef.current.stop();
      setIsListening(false);
      sceneRef.current?.setListening(false);
      sceneRef.current?.setAction('idle');
      return;
    }
    setErrorText(null);
    musicEngine.stopSong();
    speechEngine.stop();
    setIsListening(true);
    sceneRef.current?.setThinking(false);
    sceneRef.current?.setSpeaking(false);
    sceneRef.current?.setListening(true);
    sceneRef.current?.setEmotion('curious');
    sceneRef.current?.setAction('listen');

    voiceRecRef.current.start(
      (transcript) => {
        setIsListening(false);
        sceneRef.current?.setListening(false);
        handleSubmitQuestion(transcript);
      },
      (msg) => {
        setIsListening(false);
        sceneRef.current?.setListening(false);
        setErrorText(msg);
        sceneRef.current?.setAction('idle');
      },
      () => {
        setIsListening(false);
        sceneRef.current?.setListening(false);
      },
      (partial) => {
        setQuestionInput(partial);
      },
    );
  }, [handleSubmitQuestion, isListening]);

  const handleStartDance = useCallback(
    (style: DanceStyle) => {
      speechEngine.unlockAudio();
      speechEngine.stop();
      sceneRef.current?.setThinking(false);
      sceneRef.current?.setListening(false);
      musicEngine.playChime('happy');
      setActiveDance(style);
      sceneRef.current?.setEmotion('dancing');
      sceneRef.current?.setAction('dance', style);
      const label =
        style === 'robot_groove'
          ? 'Robot Groove'
          : style === 'jump_cheer'
          ? 'Jump and Cheer'
          : style === 'gentle_sway'
          ? 'Gentle Sway'
          : 'Star Shuffle';
      speakResponse(`Let us do the ${label} dance together at Angeda Stars!`);
    },
    [speakResponse],
  );

  const handleToggleCamera = useCallback(async () => {
    setCameraError(null);
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraActive(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is not supported on this browser. Try Quick Check-In below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setCameraError('Camera permission was blocked. You can use Quick Check-In below!');
    }
  }, [cameraActive]);

  const handleScanEmotion = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !cameraActive || isScanningEmotion) return;

    speechEngine.unlockAudio();
    setIsScanningEmotion(true);
    setErrorText(null);
    sceneRef.current?.setThinking(true);
    sceneRef.current?.setEmotion('curious');
    sceneRef.current?.setAction('think');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not capture camera image.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageBase64 = canvas.toDataURL('image/jpeg', 0.8);

      const res = await fetch('/api/analyze-emotion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg', gradeLevel, includeAudio: !muted }),
      });

      const data = (await res.json()) as EmotionAnalysisResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not read emotion from camera.');
      }

      setCurrentMood(data.detectedEmotion);
      const fullReply = `${data.observation ? data.observation + ' ' : ''}${data.robotReply}`;

      sceneRef.current?.setThinking(false);
      sceneRef.current?.setEmotion(data.robotEmotion || 'happy');
      sceneRef.current?.setAction(data.action || 'wave');
      musicEngine.playChime(data.robotEmotion === 'empathetic' ? 'hug' : 'happy');
      speakResponse(fullReply, data.audioBase64);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Camera emotion scan failed.');
      sceneRef.current?.setThinking(false);
      sceneRef.current?.setAction('idle');
    } finally {
      setIsScanningEmotion(false);
    }
  }, [cameraActive, gradeLevel, isScanningEmotion, muted, speakResponse]);

  const handleQuickMood = useCallback(
    (mood: string) => {
      speechEngine.unlockAudio();
      const preset = MOOD_RESPONSES[mood] || MOOD_RESPONSES.Happy;
      musicEngine.stopSong();
      setCurrentSongTitle(null);
      setActiveDance(preset.action === 'dance' ? 'star_shuffle' : null);
      setCurrentMood(mood);
      sceneRef.current?.setThinking(false);
      sceneRef.current?.setListening(false);
      sceneRef.current?.setEmotion(preset.robotEmotion);
      sceneRef.current?.setAction(preset.action, 'star_shuffle');
      musicEngine.playChime(mood === 'Sad' ? 'hug' : 'happy');
      speakResponse(preset.reply);
    },
    [speakResponse],
  );

  const handleTeachMemory = useCallback(
    async (question: string, answer: string, topic: string) => {
      speechEngine.unlockAudio();
      try {
        const res = await fetch('/api/memory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, answer, topic, gradeLevel }),
        });
        if (res.ok) {
          const data = (await res.json()) as { items?: LearnedMemoryItem[] };
          if (Array.isArray(data.items)) setMemories(data.items);
          sceneRef.current?.setEmotion('proud');
          sceneRef.current?.setAction('nod');
          musicEngine.playChime('happy');
          speakResponse(`Got it! I stored ${question} in my classroom memory.`);
          return;
        }
      } catch {
        // Fall through to local browser memory storage when offline
      }
      const localItem: LearnedMemoryItem = {
        id: `local-${Date.now()}`,
        questionPattern: topic || 'Classroom Fact',
        sampleQuestion: question,
        storedAnswer: answer,
        topic: topic || 'Classroom Fact',
        keywords: question.toLowerCase().split(/\s+/).filter((w) => w.length >= 2),
        gradeLevel,
        askCount: 1,
        source: 'teacher',
        lastAskedAt: Date.now(),
      };
      setMemories((prev) => [localItem, ...prev]);
      sceneRef.current?.setEmotion('proud');
      sceneRef.current?.setAction('nod');
      musicEngine.playChime('happy');
      speakResponse(`Got it! I stored ${question} in my classroom memory.`);
    },
    [gradeLevel, speakResponse],
  );

  const handleDeleteMemory = useCallback(async (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    try {
      const res = await fetch(`/api/memory/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = (await res.json()) as { items?: LearnedMemoryItem[] };
        if (Array.isArray(data.items)) setMemories(data.items);
      }
    } catch {
      // Local removal already applied cleanly
    }
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    musicEngine.setMuted(next);
    speechEngine.setMuted(next);
    if (next) {
      setCurrentSongTitle(null);
      setActiveDance(null);
      sceneRef.current?.setSpeaking(false);
    }
  };

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#DBEAFE] text-slate-900">
      {/* Top Bar: 3-Dash Sidebar Button, School Badge + Brand, Grade Switch, Sound Toggle */}
      <header className="relative z-30 flex items-center justify-between gap-2 sm:gap-4 px-2.5 sm:px-5 h-14 bg-white/95 border-b border-slate-200 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-expanded={sidebarOpen}
            aria-label="Toggle features menu"
            title="Open classroom features"
            className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors shrink-0 ${
              sidebarOpen
                ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-[#1E3A8A]'
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>

          <img
            src="/assets/aistudio/image_d1948bb9.png"
            alt="Angeda Stars Nursery and Primary School Badge"
            referrerPolicy="no-referrer"
            className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
          />
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-[#1E3A8A] truncate">
            Angeda ChatBot
          </span>
          <span className="text-slate-300 hidden md:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-sm font-semibold text-slate-600 hidden md:inline whitespace-nowrap">
            Angeda Stars School
          </span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setGradeLevel('nursery')}
            className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              gradeLevel === 'nursery'
                ? 'bg-white text-[#1E3A8A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nursery <span className="hidden md:inline">(3–6)</span>
          </button>
          <button
            type="button"
            onClick={() => setGradeLevel('primary')}
            className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              gradeLevel === 'primary'
                ? 'bg-white text-[#1E3A8A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Primary <span className="hidden md:inline">(7–12)</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
            title={muted ? 'Unmute StarBot' : 'Mute StarBot'}
            aria-label={muted ? 'Unmute StarBot' : 'Mute StarBot'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-red-600" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>
      </header>

      <OfflineIndicator />

      <div className="pointer-events-none absolute top-16 left-3 sm:left-5 z-10 px-2.5 py-1 rounded-lg bg-white/80 text-[11px] sm:text-xs font-semibold text-slate-700 shadow-xs">
        Drag to rotate · Tap StarBot to wave or giggle
      </div>

      {/* Full-Width 3D WebGL Courtyard Stage */}
      <div
        ref={canvasMountRef}
        className="absolute inset-x-0 top-14 bottom-0 z-0"
        aria-label="Interactive 3D StarBot Robot Stage"
      />

      {/* Feature Drawer (Opens only from top-left 3-dash menu button) */}
      <FeatureSidebar
        sidebarOpen={sidebarOpen}
        onCloseSidebar={() => setSidebarOpen(false)}
        activePanel={activePanel}
        onSelectPanel={setActivePanel}
        gradeLevel={gradeLevel}
        isLoading={isLoading}
        onSubmitQuestion={handleSubmitQuestion}
        activeDance={activeDance}
        onStartDance={handleStartDance}
        onStopActivity={stopAllActivities}
        onPlayBuiltinSong={(song) => playSongPayload(song)}
        onRequestCustomSong={handleRequestCustomSong}
        uploadedSongs={uploadedSongs}
        onUploadSongs={handleUploadSongs}
        onPlayUploadedSong={handlePlayUploadedSong}
        onDeleteUploadedSong={handleDeleteUploadedSong}
        cameraActive={cameraActive}
        cameraError={cameraError}
        videoRef={videoRef}
        onToggleCamera={handleToggleCamera}
        onScanEmotion={handleScanEmotion}
        isScanningEmotion={isScanningEmotion}
        onQuickMood={handleQuickMood}
        memories={memories}
        history={history}
        onClearHistory={() => setHistory([])}
        onTeachMemory={handleTeachMemory}
        onDeleteMemory={handleDeleteMemory}
        theme={theme}
        onSelectTheme={(nextTheme) => {
          setTheme(nextTheme);
          sceneRef.current?.setTheme(nextTheme);
        }}
        cameraPreset={cameraPreset}
        onSelectCameraPreset={(preset) => {
          setCameraPreset(preset);
          sceneRef.current?.setCameraPreset(preset);
        }}
        speechRate={speechRate}
        onChangeSpeechRate={(rate) => {
          setSpeechRate(rate);
          speechEngine.setRate(rate);
        }}
      />

      {/* Ask Question Bar */}
      <BottomAskBar
        questionInput={questionInput}
        onQuestionChange={setQuestionInput}
        onSubmitQuestion={() => handleSubmitQuestion()}
        isListening={isListening}
        voiceSupported={voiceRecRef.current.supported}
        onToggleListen={handleToggleListen}
        isLoading={isLoading}
        currentSongTitle={currentSongTitle}
        activeDance={activeDance}
        onStopActivity={stopAllActivities}
        errorText={errorText}
        onClearError={() => setErrorText(null)}
      />
    </div>
  );
}
