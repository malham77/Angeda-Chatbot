import React, { useRef, useState } from 'react';
import {
  Brain,
  Camera,
  CameraOff,
  HeartHandshake,
  MessageSquare,
  Music,
  Palette,
  Play,
  Plus,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BUILTIN_SONGS } from '../audio/musicEngine';
import type {
  CameraPreset,
  ChatTurn,
  DanceStyle,
  GradeLevel,
  LearnedMemoryItem,
  RobotFinishTheme,
  SongPayload,
  UploadedSongTrack,
} from '../types/robot';

export type SidebarPanel = 'learn' | 'music' | 'emotion' | 'memory' | 'look';

interface FeatureSidebarProps {
  sidebarOpen: boolean;
  onCloseSidebar: () => void;
  activePanel: SidebarPanel;
  onSelectPanel: (panel: SidebarPanel) => void;
  gradeLevel: GradeLevel;
  isLoading: boolean;
  onSubmitQuestion: (text: string) => void;
  activeDance: DanceStyle | null;
  onStartDance: (style: DanceStyle) => void;
  onStopActivity: () => void;
  onPlayBuiltinSong: (song: SongPayload) => void;
  onRequestCustomSong: (title: string) => void;
  uploadedSongs: UploadedSongTrack[];
  onUploadSongs: (files: FileList) => Promise<void>;
  onPlayUploadedSong: (track: UploadedSongTrack) => void;
  onDeleteUploadedSong: (id: string) => Promise<void>;
  cameraActive: boolean;
  cameraError: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onToggleCamera: () => void;
  onScanEmotion: () => void;
  isScanningEmotion: boolean;
  onQuickMood: (mood: string) => void;
  memories: LearnedMemoryItem[];
  history: ChatTurn[];
  onClearHistory: () => void;
  onTeachMemory: (question: string, answer: string, topic: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  theme: RobotFinishTheme;
  onSelectTheme: (theme: RobotFinishTheme) => void;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  speechRate: number;
  onChangeSpeechRate: (rate: number) => void;
}

const NURSERY_PROMPTS = [
  'Why is the sky blue?',
  'Let us count from 1 to 10 together!',
  'What is the national bird of Uganda?',
  'Sing Twinkle Twinkle Little Star',
  'Tell me a story about a brave little star',
];

const PRIMARY_PROMPTS = [
  'How do rainbows form after rain?',
  'Tell me 3 cool facts about Lake Victoria and the River Nile',
  'What is 8 times 7 and how can I remember it easily?',
  'Play a song about science and space',
  'How can we be kind and helpful leaders at Angeda Stars?',
];

const QUICK_MOODS = ['Happy', 'Excited', 'Curious', 'Calm', 'Tired', 'Sad'];

const THEME_OPTIONS: Array<{ id: RobotFinishTheme; label: string; swatch: string }> = [
  { id: 'angeda_uniform', label: 'Peach Shirt & Navy Shorts', swatch: '#FFB088' },
  { id: 'sky_azure', label: 'Sky Blue & Peach', swatch: '#0284C7' },
  { id: 'mint_sprout', label: 'Mint & Coral', swatch: '#059669' },
  { id: 'coral_sunrise', label: 'Sunrise Red & Blue', swatch: '#E11D48' },
];

export const FeatureSidebar: React.FC<FeatureSidebarProps> = ({
  sidebarOpen,
  onCloseSidebar,
  activePanel,
  onSelectPanel,
  gradeLevel,
  isLoading,
  onSubmitQuestion,
  activeDance,
  onStartDance,
  onStopActivity,
  onPlayBuiltinSong,
  onRequestCustomSong,
  uploadedSongs,
  onUploadSongs,
  onPlayUploadedSong,
  onDeleteUploadedSong,
  cameraActive,
  cameraError,
  videoRef,
  onToggleCamera,
  onScanEmotion,
  isScanningEmotion,
  onQuickMood,
  memories,
  history,
  onClearHistory,
  onTeachMemory,
  onDeleteMemory,
  theme,
  onSelectTheme,
  cameraPreset,
  onSelectCameraPreset,
  speechRate,
  onChangeSpeechRate,
}) => {
  const customSongRef = useRef<HTMLInputElement>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);
  const [teachQ, setTeachQ] = useState('');
  const [teachA, setTeachA] = useState('');
  const [teachTopic, setTeachTopic] = useState('Classroom Fact');
  const [savingTeach, setSavingTeach] = useState(false);

  if (!sidebarOpen) return null;

  const prompts = gradeLevel === 'nursery' ? NURSERY_PROMPTS : PRIMARY_PROMPTS;
  const allSongs = Object.values(BUILTIN_SONGS);
  const ugandanSongs = allSongs.filter((s) => s.category === 'ugandan');
  const classicSongs = allSongs.filter((s) => s.category !== 'ugandan');

  const navItems: Array<{
    id: SidebarPanel;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'learn', label: 'Learn', icon: Sparkles },
    { id: 'music', label: 'Songs', icon: Music },
    { id: 'emotion', label: 'Mood', icon: Smile },
    { id: 'memory', label: 'Memory', icon: Brain },
    { id: 'look', label: 'Look', icon: Palette },
  ];

  const handleSaveTeach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teachQ.trim() || !teachA.trim() || savingTeach) return;
    setSavingTeach(true);
    try {
      await onTeachMemory(teachQ.trim(), teachA.trim(), teachTopic.trim() || 'Classroom Fact');
      setTeachQ('');
      setTeachA('');
    } finally {
      setSavingTeach(false);
    }
  };

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-40 flex">
      <button
        type="button"
        onClick={onCloseSidebar}
        aria-label="Close features sidebar"
        className="fixed inset-x-0 top-14 bottom-0 bg-slate-950/25 cursor-default"
      />

      <aside
        aria-label="StarBot Features"
        className="relative z-10 w-[min(92vw,378px)] h-full bg-white border-r border-slate-200 shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h2 className="font-display text-sm font-bold text-[#1E3A8A]">
            {activePanel === 'learn' && 'Ask & Classroom Starters'}
            {activePanel === 'music' && 'Dance, Ugandan Beats & Uploads'}
            {activePanel === 'emotion' && 'Emotion Reader & Check-In'}
            {activePanel === 'memory' && 'Conversation & Learned Memory'}
            {activePanel === 'look' && 'Robot Outfit & Camera'}
          </h2>
          <button
            type="button"
            onClick={onCloseSidebar}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="grid grid-cols-5 gap-1 p-2 border-b border-slate-100 bg-slate-50">
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = activePanel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPanel(id)}
                className={`py-2 px-1 min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] font-semibold leading-none">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activePanel === 'learn' && (
            <>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tap any starter question below or use the Ask bar at the bottom to talk with StarBot by voice or text.
              </p>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  {gradeLevel === 'nursery' ? 'Nursery Questions (Ages 3–6)' : 'Primary Questions (Ages 7–12)'}
                </div>
                {prompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={isLoading}
                    onClick={() => {
                      onSubmitQuestion(p);
                      onCloseSidebar();
                    }}
                    className="w-full text-left px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-xs sm:text-sm font-medium text-slate-800 transition-colors disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </>
          )}

          {activePanel === 'music' && (
            <>
              {/* Upload Own Song Directly From Browser */}
              <div className="space-y-2 p-3 rounded-xl border border-blue-200 bg-blue-50/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E3A8A]">Upload Your Own Songs</span>
                  <span className="text-[11px] text-slate-500">MP3 / WAV / M4A</span>
                </div>
                <input
                  ref={fileUploadRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    if (e.target.files?.length) {
                      await onUploadSongs(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileUploadRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold"
                >
                  <Upload className="w-4 h-4" />
                  <span>Choose Song File from Device</span>
                </button>

                {uploadedSongs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {uploadedSongs.map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white border border-blue-100"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onPlayUploadedSong(track);
                            onCloseSidebar();
                          }}
                          className="flex-1 min-w-0 inline-flex items-center gap-2 text-left text-xs font-semibold text-slate-800 hover:text-[#1E3A8A]"
                        >
                          <Play className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="truncate">{track.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteUploadedSong(track.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                          aria-label={`Delete ${track.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">3D Dance Choreography</span>
                  {activeDance && (
                    <button
                      type="button"
                      onClick={onStopActivity}
                      className="text-xs font-semibold text-amber-700 hover:underline"
                    >
                      Stop Dance
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'star_shuffle', label: 'Star Shuffle' },
                      { id: 'robot_groove', label: 'Robot Groove' },
                      { id: 'jump_cheer', label: 'Jump & Cheer' },
                      { id: 'gentle_sway', label: 'Gentle Sway' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onStartDance(d.id)}
                      className={`px-3 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeDance === d.id
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-[#1E3A8A]">Trending Ugandan Dance Beats</span>
                  <span className="font-mono tabular-nums">~4:00</span>
                </div>
                <div className="space-y-1.5">
                  {ugandanSongs.map((song) => (
                    <button
                      key={song.title}
                      type="button"
                      onClick={() => {
                        onPlayBuiltinSong(song);
                        onCloseSidebar();
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 min-h-[42px] rounded-xl border border-amber-200/80 bg-amber-50/50 hover:bg-amber-100/70 text-xs font-semibold text-slate-800"
                    >
                      <span className="truncate">{song.title}</span>
                      <span className="font-mono tabular-nums text-[11px] font-medium text-amber-700 shrink-0">
                        4:00
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-600">Classroom Dance Classics</span>
                  <span className="font-mono tabular-nums">~4:00</span>
                </div>
                <div className="space-y-1.5">
                  {classicSongs.map((song) => (
                    <button
                      key={song.title}
                      type="button"
                      onClick={() => {
                        onPlayBuiltinSong(song);
                        onCloseSidebar();
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-semibold text-slate-800"
                    >
                      <span className="truncate">{song.title}</span>
                      <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500 shrink-0">
                        4:00
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-600">Ask StarBot to Compose Any Song</div>
                <input
                  ref={customSongRef}
                  type="text"
                  placeholder="e.g., A song about Kampala or planets"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customSongRef.current?.value.trim()) {
                      onRequestCustomSong(customSongRef.current.value.trim());
                      customSongRef.current.value = '';
                      onCloseSidebar();
                    }
                  }}
                  className="w-full px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
                />
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    const val = customSongRef.current?.value.trim();
                    if (val) {
                      onRequestCustomSong(val);
                      if (customSongRef.current) customSongRef.current.value = '';
                      onCloseSidebar();
                    }
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
                >
                  Compose &amp; Play Song
                </button>
              </div>
            </>
          )}

          {activePanel === 'emotion' && (
            <>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold ${
                    cameraActive
                      ? 'bg-slate-800 text-white'
                      : 'bg-[#1E3A8A] text-white hover:bg-blue-900'
                  }`}
                >
                  {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                  <span>{cameraActive ? 'Turn Off Camera' : 'Start Camera Mood Reader'}</span>
                </button>

                {cameraActive && (
                  <div className="space-y-2">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-40 rounded-xl object-cover border border-slate-200 bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={isScanningEmotion}
                      onClick={onScanEmotion}
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      <span>{isScanningEmotion ? 'Reading Mood...' : 'Read My Expression'}</span>
                    </button>
                  </div>
                )}

                {cameraError && <p className="text-xs text-red-600">{cameraError}</p>}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-600">Quick Mood Check-In</div>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_MOODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onQuickMood(m);
                        onCloseSidebar();
                      }}
                      className="px-3 py-2.5 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-800"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activePanel === 'memory' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A]">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Conversation Memory ({history.length})</span>
                  </div>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearHistory}
                      className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                    >
                      Clear Chat
                    </button>
                  )}
                </div>
                {history.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Start asking questions—StarBot remembers your conversation across turns!
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {history.slice(-8).map((turn) => (
                      <div
                        key={turn.id}
                        className={`px-3 py-2 rounded-xl text-xs leading-snug ${
                          turn.role === 'student'
                            ? 'bg-blue-50 text-slate-800 border border-blue-100'
                            : 'bg-slate-50 text-slate-700 border border-slate-200'
                        }`}
                      >
                        <span className="font-bold text-[#1E3A8A] mr-1">
                          {turn.role === 'student' ? 'You:' : 'StarBot:'}
                        </span>
                        {turn.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveTeach} className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-[#1E3A8A]">Teach StarBot a Permanent Fact</div>
                <input
                  type="text"
                  value={teachTopic}
                  onChange={(e) => setTeachTopic(e.target.value)}
                  placeholder="Topic (e.g. School Motto, Science)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
                <input
                  type="text"
                  value={teachQ}
                  onChange={(e) => setTeachQ(e.target.value)}
                  placeholder="Question pattern (e.g. What is our motto?)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
                <textarea
                  rows={2}
                  value={teachA}
                  onChange={(e) => setTeachA(e.target.value)}
                  placeholder="Answer StarBot should remember..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
                <button
                  type="submit"
                  disabled={savingTeach || !teachQ.trim() || !teachA.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingTeach ? 'Saving...' : 'Store in Memory'}</span>
                </button>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  Learned Classroom Patterns ({memories.length})
                </div>
                {memories.length === 0 ? (
                  <p className="text-xs text-slate-400">No question patterns stored yet. Ask StarBot a question!</p>
                ) : (
                  memories.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate font-semibold text-[#1E3A8A]">
                          {item.topic} · Asked {item.askCount}x
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(item.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSubmitQuestion(item.sampleQuestion);
                          onCloseSidebar();
                        }}
                        className="text-left w-full text-xs font-semibold text-slate-800 hover:text-[#1E3A8A]"
                      >
                        {item.sampleQuestion}
                      </button>
                      <p className="text-xs text-slate-600 line-clamp-3 leading-snug">
                        {item.storedAnswer}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {activePanel === 'look' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">Uniform &amp; Finish</div>
                <div className="space-y-1.5">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTheme(t.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold ${
                        theme === t.id
                          ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-slate-200"
                        style={{ backgroundColor: t.swatch }}
                      />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-600">Camera Angle</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: 'companion', label: 'Full Body Front View' },
                      { id: 'closeup', label: 'Close-Up Face' },
                      { id: 'stage', label: 'Dance Stage Angle' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSelectCameraPreset(cam.id)}
                      className={`w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold ${
                        cameraPreset === cam.id
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-600">Voice Speed</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeSpeechRate(0.86)}
                    className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold ${
                      speechRate < 0.92 ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Gentle
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSpeechRate(0.98)}
                    className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold ${
                      speechRate >= 0.92 ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Normal
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
