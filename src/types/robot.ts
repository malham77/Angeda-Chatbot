export type RobotEmotion =
  | 'happy'
  | 'excited'
  | 'curious'
  | 'empathetic'
  | 'proud'
  | 'singing'
  | 'dancing'
  | 'sleepy'
  | 'surprised';

export type RobotAction =
  | 'idle'
  | 'wave'
  | 'dance'
  | 'nod'
  | 'cheer'
  | 'think'
  | 'listen'
  | 'play_song'
  | 'hug';

export type DanceStyle =
  | 'star_shuffle'
  | 'robot_groove'
  | 'jump_cheer'
  | 'gentle_sway';

export type GradeLevel = 'nursery' | 'primary';

export type RobotFinishTheme =
  | 'angeda_uniform'
  | 'sky_azure'
  | 'mint_sprout'
  | 'coral_sunrise';

export type CameraPreset = 'companion' | 'closeup' | 'stage';

export interface SongNote {
  note: string;
  beats: number;
  lyric?: string;
}

export interface SongPayload {
  title: string;
  tempoBpm: number;
  danceStyle: DanceStyle;
  category?: 'ugandan' | 'classic';
  lyrics: string[];
  notes: SongNote[];
}

export interface UploadedSongTrack {
  id: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  blob: Blob;
}

export interface AskRobotResponse {
  reply: string;
  detectedUserEmotion: string;
  robotEmotion: RobotEmotion;
  action: RobotAction;
  danceStyle?: DanceStyle;
  song?: SongPayload;
  educationalTopic?: string;
  learnedFromPattern?: boolean;
  patternCount?: number;
  audioBase64?: string | null;
  audioMimeType?: string;
}

export interface EmotionAnalysisResponse {
  detectedEmotion: string;
  observation: string;
  robotReply: string;
  robotEmotion: RobotEmotion;
  action: RobotAction;
  suggestedActionLabel?: string;
  audioBase64?: string | null;
  audioMimeType?: string;
}

export interface LearnedMemoryItem {
  id: string;
  questionPattern: string;
  sampleQuestion: string;
  storedAnswer: string;
  topic: string;
  keywords: string[];
  gradeLevel: GradeLevel;
  askCount: number;
  source: 'learned' | 'teacher';
  lastAskedAt: number;
}

export interface ChatTurn {
  id: string;
  role: 'student' | 'robot';
  text: string;
  emotion?: string;
  songTitle?: string;
  timestamp: number;
}
