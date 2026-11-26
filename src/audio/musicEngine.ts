import type { DanceStyle, SongNote, SongPayload } from '../types/robot';

const NOTE_OFFSETS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToFrequency(noteStr: string): number | null {
  const clean = noteStr.trim();
  if (!clean || clean.toUpperCase() === 'REST' || clean === '-') return null;
  const match = clean.match(/^([A-Ga-g])([#b]?)(-?\d)$/);
  if (!match) return null;
  const letter = match[1].toUpperCase();
  const accidental = match[2] || '';
  const octave = parseInt(match[3], 10);
  const semitone = NOTE_OFFSETS[letter + accidental];
  if (semitone === undefined) return null;
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function pickChordForMelody(freq: number | null, beatIdx: number, isUgandan = false): [number, number, number] {
  const progression: Array<[number, number, number]> = isUgandan
    ? [
        [261.63, 329.63, 392.0], // C
        [174.61, 220.0, 261.63], // F
        [196.0, 246.94, 293.66], // G (classic joyful East African I-IV-V-IV groove!)
        [174.61, 220.0, 261.63], // F
      ]
    : [
        [261.63, 329.63, 392.0], // C major
        [196.0, 246.94, 293.66], // G major
        [220.0, 261.63, 329.63], // A minor
        [174.61, 220.0, 261.63], // F major
      ];
  const barSlot = Math.floor(beatIdx / 4) % progression.length;
  if (!freq) return progression[barSlot];

  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  const pc = ((midi % 12) + 12) % 12;
  if (pc === 5 || pc === 9) return isUgandan ? progression[1] : progression[3];
  if (pc === 7 || pc === 11 || pc === 2) return isUgandan ? progression[2] : progression[1];
  if (!isUgandan && pc === 4 && barSlot === 2) return progression[2];
  return progression[barSlot];
}

export const TARGET_SONG_DURATION_SEC = 240; // ~4 minutes per classroom dance song

export const BUILTIN_SONGS: Record<string, SongPayload> = {
  // --- TRENDING UGANDAN & EAST AFRICAN DANCE SONGS ---
  sitya_loss: {
    title: 'Sitya Loss · Eddy Kenzo Groove',
    tempoBpm: 122,
    danceStyle: 'star_shuffle',
    category: 'ugandan',
    lyrics: [
      'Sitya loss, we dance with joyful feet!',
      'Angeda Stars moving to the Kampala beat!',
      'Jump up high and clap your hands together,',
      'Shine your light in sunny Uganda weather!',
    ],
    notes: [
      { note: 'C5', beats: 0.5, lyric: 'Si-' },
      { note: 'E5', beats: 0.5, lyric: 'tya' },
      { note: 'G5', beats: 1, lyric: 'loss!' },
      { note: 'A5', beats: 0.5, lyric: 'Dance' },
      { note: 'G5', beats: 0.5, lyric: 'and' },
      { note: 'E5', beats: 1, lyric: 'smile!' },
      { note: 'F5', beats: 0.5, lyric: 'Kam-' },
      { note: 'D5', beats: 0.5, lyric: 'pa-' },
      { note: 'B4', beats: 0.5, lyric: 'la' },
      { note: 'C5', beats: 1.5, lyric: 'groove!' },
      { note: 'E5', beats: 0.5, lyric: 'Clap' },
      { note: 'G5', beats: 0.5, lyric: 'your' },
      { note: 'A5', beats: 0.5, lyric: 'hands' },
      { note: 'G5', beats: 0.5, lyric: 'to-' },
      { note: 'F5', beats: 0.5, lyric: 'ge-' },
      { note: 'E5', beats: 0.5, lyric: 'ther' },
      { note: 'D5', beats: 1, lyric: 'now,' },
      { note: 'C5', beats: 1, lyric: 'Yay!' },
    ],
  },
  mbilo_mbilo: {
    title: 'Mbilo Mbilo · Sunny Uganda Pop',
    tempoBpm: 118,
    danceStyle: 'jump_cheer',
    category: 'ugandan',
    lyrics: [
      'Mbilo mbilo, step left and step right!',
      'Smiling faces shining warm and bright!',
      'Afropop rhythm lifting us so high,',
      'Dancing stars beneath the blue sky!',
    ],
    notes: [
      { note: 'G4', beats: 0.5, lyric: 'Mbi-' },
      { note: 'C5', beats: 0.5, lyric: 'lo' },
      { note: 'E5', beats: 1, lyric: 'mbi-' },
      { note: 'C5', beats: 0.5, lyric: 'lo!' },
      { note: 'A4', beats: 0.5, lyric: 'Step' },
      { note: 'C5', beats: 1, lyric: 'left,' },
      { note: 'D5', beats: 0.5, lyric: 'step' },
      { note: 'E5', beats: 0.5, lyric: 'right!' },
      { note: 'F5', beats: 1, lyric: 'Joy-' },
      { note: 'E5', beats: 0.5, lyric: 'ful' },
      { note: 'D5', beats: 0.5, lyric: 'beat' },
      { note: 'C5', beats: 1, lyric: 'tonight!' },
      { note: 'G5', beats: 0.5, lyric: 'Shake' },
      { note: 'E5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 0.5, lyric: 'spin' },
      { note: 'C5', beats: 1.5, lyric: 'around!' },
    ],
  },
  koona_dance: {
    title: 'Koona! Kampala Dance Party',
    tempoBpm: 124,
    danceStyle: 'robot_groove',
    category: 'ugandan',
    lyrics: [
      'Koona, koona, move to the Afrobeat!',
      'Hands in the air and tap your happy feet!',
      'Groove left, groove right, turn around and cheer,',
      'Best classroom party of the year!',
    ],
    notes: [
      { note: 'D5', beats: 0.5, lyric: 'Koo-' },
      { note: 'F5', beats: 0.5, lyric: 'na!' },
      { note: 'A5', beats: 0.5, lyric: 'Koo-' },
      { note: 'G5', beats: 0.5, lyric: 'na!' },
      { note: 'F5', beats: 1, lyric: 'Move!' },
      { note: 'E5', beats: 0.5, lyric: 'Tap' },
      { note: 'D5', beats: 0.5, lyric: 'your' },
      { note: 'C5', beats: 1, lyric: 'feet!' },
      { note: 'D5', beats: 0.5, lyric: 'Hands' },
      { note: 'E5', beats: 0.5, lyric: 'up' },
      { note: 'F5', beats: 0.5, lyric: 'high' },
      { note: 'G5', beats: 0.5, lyric: 'to' },
      { note: 'A5', beats: 1, lyric: 'cheer!' },
      { note: 'G5', beats: 0.5, lyric: 'Hey!' },
      { note: 'F5', beats: 0.5, lyric: 'Hey!' },
      { note: 'D5', beats: 1, lyric: 'Yay!' },
    ],
  },
  nyenya_groove: {
    title: 'Nyenya! Ugandan Party Bounce',
    tempoBpm: 126,
    danceStyle: 'star_shuffle',
    category: 'ugandan',
    lyrics: [
      'Nyenya shoulders, bounce to the drum!',
      'Everyone together, sing and hum!',
      'Marimba ringing sweet across the yard,',
      'Working together makes us shine like stars!',
    ],
    notes: [
      { note: 'C5', beats: 0.5, lyric: 'Nye-' },
      { note: 'D5', beats: 0.5, lyric: 'nya!' },
      { note: 'E5', beats: 0.5, lyric: 'Bounce' },
      { note: 'G5', beats: 0.5, lyric: 'and' },
      { note: 'E5', beats: 1, lyric: 'glide!' },
      { note: 'A5', beats: 0.5, lyric: 'Shoul-' },
      { note: 'G5', beats: 0.5, lyric: 'ders' },
      { note: 'E5', beats: 1, lyric: 'wide!' },
      { note: 'F5', beats: 0.5, lyric: 'Sing' },
      { note: 'E5', beats: 0.5, lyric: 'with' },
      { note: 'D5', beats: 0.5, lyric: 'me' },
      { note: 'C5', beats: 1.5, lyric: 'today!' },
      { note: 'G4', beats: 0.5, lyric: 'An-' },
      { note: 'A4', beats: 0.5, lyric: 'ge-' },
      { note: 'C5', beats: 1, lyric: 'da!' },
    ],
  },
  azawi_party: {
    title: 'Azawi Party Mood · Afropop Flow',
    tempoBpm: 116,
    danceStyle: 'gentle_sway',
    category: 'ugandan',
    lyrics: [
      'Smooth Afropop swaying side to side,',
      'Angeda Stars stepping out with pride!',
      'Wave both hands high in the morning breeze,',
      'Dancing gently beneath the acacia trees!',
    ],
    notes: [
      { note: 'E5', beats: 1, lyric: 'Smooth' },
      { note: 'G5', beats: 0.5, lyric: 'A-' },
      { note: 'E5', beats: 0.5, lyric: 'fro-' },
      { note: 'D5', beats: 1, lyric: 'pop' },
      { note: 'C5', beats: 1, lyric: 'sway!' },
      { note: 'A4', beats: 0.5, lyric: 'Wave' },
      { note: 'C5', beats: 0.5, lyric: 'your' },
      { note: 'D5', beats: 1, lyric: 'hands' },
      { note: 'E5', beats: 1, lyric: 'high!' },
      { note: 'G5', beats: 0.5, lyric: 'Shine' },
      { note: 'F5', beats: 0.5, lyric: 'like' },
      { note: 'E5', beats: 0.5, lyric: 'gold-' },
      { note: 'D5', beats: 0.5, lyric: 'en' },
      { note: 'C5', beats: 2, lyric: 'stars!' },
    ],
  },
  wire_celebration: {
    title: 'Wire Wire Celebration Beat (Uganda)',
    tempoBpm: 120,
    danceStyle: 'jump_cheer',
    category: 'ugandan',
    lyrics: [
      'Celebrate learning, jump and shout hooray!',
      'Every single child is a star today!',
      'Drum beat kicking in East African style,',
      'Show the whole school your brightest smile!',
    ],
    notes: [
      { note: 'G5', beats: 0.5, lyric: 'Ce-' },
      { note: 'G5', beats: 0.5, lyric: 'le-' },
      { note: 'E5', beats: 0.5, lyric: 'brate' },
      { note: 'C5', beats: 0.5, lyric: 'with' },
      { note: 'D5', beats: 1, lyric: 'joy!' },
      { note: 'F5', beats: 0.5, lyric: 'Ev-' },
      { note: 'E5', beats: 0.5, lyric: 'ery' },
      { note: 'D5', beats: 1, lyric: 'star!' },
      { note: 'E5', beats: 0.5, lyric: 'Jump' },
      { note: 'G5', beats: 0.5, lyric: 'up' },
      { note: 'A5', beats: 1, lyric: 'high,' },
      { note: 'G5', beats: 0.5, lyric: 'clap' },
      { note: 'E5', beats: 0.5, lyric: 'and' },
      { note: 'C5', beats: 1, lyric: 'smile!' },
    ],
  },
  nakyuka_beat: {
    title: 'Nakyuka! Kampala Joy Dance',
    tempoBpm: 125,
    danceStyle: 'robot_groove',
    category: 'ugandan',
    lyrics: [
      'Nakyuka! Spin around and strike a pose!',
      'From the bright sunrise down to your toes!',
      'Uganda rhythm keeps our spirits tall,',
      'StarBot dancing happily with all!',
    ],
    notes: [
      { note: 'A4', beats: 0.5, lyric: 'Na-' },
      { note: 'C5', beats: 0.5, lyric: 'kyu-' },
      { note: 'E5', beats: 0.5, lyric: 'ka!' },
      { note: 'G5', beats: 0.5, lyric: 'Spin' },
      { note: 'E5', beats: 1, lyric: 'round!' },
      { note: 'D5', beats: 0.5, lyric: 'Strike' },
      { note: 'C5', beats: 0.5, lyric: 'a' },
      { note: 'A4', beats: 1, lyric: 'pose!' },
      { note: 'C5', beats: 0.5, lyric: 'U-' },
      { note: 'D5', beats: 0.5, lyric: 'gan-' },
      { note: 'E5', beats: 0.5, lyric: 'da' },
      { note: 'G5', beats: 0.5, lyric: 'beat' },
      { note: 'A5', beats: 1, lyric: 'plays' },
      { note: 'G5', beats: 1, lyric: 'on!' },
    ],
  },
  pearl_of_africa: {
    title: 'Pearl of Africa · Uganda Pride Anthem',
    tempoBpm: 114,
    danceStyle: 'star_shuffle',
    category: 'ugandan',
    lyrics: [
      'Pearl of Africa, green hills and sunlit sky,',
      'Crested crane wings soaring proud and high!',
      'Nile River flowing bright and free,',
      'Angeda Stars, the best we can be!',
    ],
    notes: [
      { note: 'C5', beats: 1, lyric: 'Pearl' },
      { note: 'D5', beats: 0.5, lyric: 'of' },
      { note: 'E5', beats: 1, lyric: 'A-' },
      { note: 'G5', beats: 1.5, lyric: 'fri-' },
      { note: 'E5', beats: 1, lyric: 'ca!' },
      { note: 'F5', beats: 1, lyric: 'Bright' },
      { note: 'E5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 1, lyric: 'green' },
      { note: 'C5', beats: 1.5, lyric: 'land!' },
      { note: 'G4', beats: 0.5, lyric: 'Cres-' },
      { note: 'C5', beats: 0.5, lyric: 'ted' },
      { note: 'E5', beats: 1, lyric: 'crane' },
      { note: 'D5', beats: 1, lyric: 'flies' },
      { note: 'C5', beats: 2, lyric: 'high!' },
    ],
  },

  // --- CLASSROOM CLASSICS & KIDS DANCE SONGS ---
  angeda_anthem: {
    title: 'Angeda Stars Dance Groove',
    tempoBpm: 118,
    danceStyle: 'jump_cheer',
    category: 'classic',
    lyrics: [
      'Angeda Stars, we shine so bright!',
      'Modelling Excellence day and night!',
      'Clap your hands and jump up high,',
      'Like golden stars across the sky!',
    ],
    notes: [
      { note: 'C5', beats: 0.5, lyric: 'An-' },
      { note: 'E5', beats: 0.5, lyric: 'ge-' },
      { note: 'G5', beats: 1, lyric: 'da' },
      { note: 'E5', beats: 0.5, lyric: 'Stars,' },
      { note: 'C5', beats: 1.5, lyric: 'shine!' },
      { note: 'D5', beats: 0.5, lyric: 'Mod-' },
      { note: 'F5', beats: 0.5, lyric: 'el-' },
      { note: 'A5', beats: 1, lyric: 'ling' },
      { note: 'G5', beats: 2, lyric: 'best!' },
      { note: 'C5', beats: 0.5, lyric: 'Clap' },
      { note: 'D5', beats: 0.5, lyric: 'your' },
      { note: 'E5', beats: 0.5, lyric: 'hands' },
      { note: 'G5', beats: 0.5, lyric: 'and' },
      { note: 'A5', beats: 1, lyric: 'jump' },
      { note: 'G5', beats: 1, lyric: 'up' },
      { note: 'E5', beats: 1, lyric: 'high,' },
      { note: 'C5', beats: 1, lyric: 'Yay!' },
    ],
  },
  happy_know_it: {
    title: "If You're Happy and You Know It",
    tempoBpm: 122,
    danceStyle: 'jump_cheer',
    category: 'classic',
    lyrics: [
      "If you're happy and you know it, clap your hands!",
      "If you're happy and you know it, stomp your feet!",
      "If you're happy and you know it, then your smile will surely show it!",
      "If you're happy and you know it, shout Hooray!",
    ],
    notes: [
      { note: 'C4', beats: 0.5, lyric: 'If' },
      { note: 'C4', beats: 0.5, lyric: "you're" },
      { note: 'F4', beats: 1, lyric: 'hap-' },
      { note: 'F4', beats: 1, lyric: 'py' },
      { note: 'F4', beats: 0.5, lyric: 'and' },
      { note: 'F4', beats: 0.5, lyric: 'you' },
      { note: 'F4', beats: 1, lyric: 'know' },
      { note: 'F4', beats: 1, lyric: 'it,' },
      { note: 'E4', beats: 0.5, lyric: 'clap' },
      { note: 'F4', beats: 0.5, lyric: 'your' },
      { note: 'G4', beats: 2, lyric: 'hands!' },
      { note: 'C4', beats: 0.5, lyric: 'If' },
      { note: 'C4', beats: 0.5, lyric: "you're" },
      { note: 'G4', beats: 1, lyric: 'hap-' },
      { note: 'G4', beats: 1, lyric: 'py' },
      { note: 'G4', beats: 0.5, lyric: 'and' },
      { note: 'G4', beats: 0.5, lyric: 'you' },
      { note: 'G4', beats: 1, lyric: 'know' },
      { note: 'G4', beats: 1, lyric: 'it,' },
      { note: 'F4', beats: 0.5, lyric: 'stomp' },
      { note: 'G4', beats: 0.5, lyric: 'your' },
      { note: 'A4', beats: 2, lyric: 'feet!' },
    ],
  },
  baby_shark: {
    title: 'Baby Shark Ocean Dance',
    tempoBpm: 120,
    danceStyle: 'star_shuffle',
    category: 'classic',
    lyrics: [
      'Baby shark, doo doo doo doo doo doo!',
      'Mommy shark, doo doo doo doo doo doo!',
      'Daddy shark, doo doo doo doo doo doo!',
      'Let us swim and dance together!',
    ],
    notes: [
      { note: 'D4', beats: 1, lyric: 'Ba-' },
      { note: 'E4', beats: 1, lyric: 'by' },
      { note: 'G4', beats: 0.5, lyric: 'shark,' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.25, lyric: 'doo' },
      { note: 'G4', beats: 0.25, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo!' },
      { note: 'D4', beats: 1, lyric: 'Mom-' },
      { note: 'E4', beats: 1, lyric: 'my' },
      { note: 'G4', beats: 0.5, lyric: 'shark,' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.25, lyric: 'doo' },
      { note: 'G4', beats: 0.25, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo' },
      { note: 'G4', beats: 0.5, lyric: 'doo!' },
      { note: 'G4', beats: 0.5, lyric: 'Dad-' },
      { note: 'G4', beats: 0.5, lyric: 'dy' },
      { note: 'F#4', beats: 2, lyric: 'shark!' },
    ],
  },
  head_shoulders: {
    title: 'Head, Shoulders, Knees and Toes',
    tempoBpm: 124,
    danceStyle: 'robot_groove',
    category: 'classic',
    lyrics: [
      'Head, shoulders, knees and toes, knees and toes!',
      'Head, shoulders, knees and toes, knees and toes!',
      'Eyes and ears and mouth and nose,',
      'Head, shoulders, knees and toes!',
    ],
    notes: [
      { note: 'C5', beats: 1, lyric: 'Head,' },
      { note: 'C5', beats: 0.5, lyric: 'shoul-' },
      { note: 'D5', beats: 0.5, lyric: 'ders,' },
      { note: 'E5', beats: 1, lyric: 'knees' },
      { note: 'C5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 1.5, lyric: 'toes,' },
      { note: 'E5', beats: 1, lyric: 'knees' },
      { note: 'C5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 1.5, lyric: 'toes!' },
      { note: 'E5', beats: 0.5, lyric: 'Eyes' },
      { note: 'F5', beats: 0.5, lyric: 'and' },
      { note: 'G5', beats: 1, lyric: 'ears' },
      { note: 'E5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 0.5, lyric: 'mouth' },
      { note: 'C5', beats: 0.5, lyric: 'and' },
      { note: 'D5', beats: 1.5, lyric: 'nose!' },
      { note: 'C5', beats: 1, lyric: 'Head,' },
      { note: 'G4', beats: 1, lyric: 'shoul-' },
      { note: 'E4', beats: 1, lyric: 'ders,' },
      { note: 'C4', beats: 1, lyric: 'toes!' },
    ],
  },
  wheels_on_bus: {
    title: 'The Wheels on the Bus',
    tempoBpm: 116,
    danceStyle: 'star_shuffle',
    category: 'classic',
    lyrics: [
      'The wheels on the bus go round and round,',
      'Round and round, round and round!',
      'The wipers on the bus go swish, swish, swish,',
      'All through the town!',
    ],
    notes: [
      { note: 'C4', beats: 0.5, lyric: 'The' },
      { note: 'F4', beats: 1, lyric: 'wheels' },
      { note: 'F4', beats: 0.5, lyric: 'on' },
      { note: 'F4', beats: 0.5, lyric: 'the' },
      { note: 'F4', beats: 0.5, lyric: 'bus' },
      { note: 'A4', beats: 1, lyric: 'go' },
      { note: 'C5', beats: 1, lyric: 'round' },
      { note: 'A4', beats: 0.5, lyric: 'and' },
      { note: 'F4', beats: 1.5, lyric: 'round,' },
      { note: 'G4', beats: 1, lyric: 'Round' },
      { note: 'E4', beats: 0.5, lyric: 'and' },
      { note: 'C4', beats: 1.5, lyric: 'round,' },
      { note: 'C5', beats: 1, lyric: 'round' },
      { note: 'A4', beats: 0.5, lyric: 'and' },
      { note: 'F4', beats: 1.5, lyric: 'round!' },
      { note: 'C4', beats: 0.5, lyric: 'All' },
      { note: 'G4', beats: 1, lyric: 'through' },
      { note: 'E4', beats: 1, lyric: 'the' },
      { note: 'F4', beats: 2, lyric: 'town!' },
    ],
  },
  old_macdonald: {
    title: 'Old MacDonald Had a Farm',
    tempoBpm: 118,
    danceStyle: 'robot_groove',
    category: 'classic',
    lyrics: [
      'Old MacDonald had a farm, E-I-E-I-O!',
      'And on his farm he had a cow, E-I-E-I-O!',
      'With a moo-moo here and a moo-moo there,',
      'Old MacDonald had a farm, E-I-E-I-O!',
    ],
    notes: [
      { note: 'G4', beats: 1, lyric: 'Old' },
      { note: 'G4', beats: 1, lyric: 'Mac-' },
      { note: 'G4', beats: 1, lyric: 'Don-' },
      { note: 'D4', beats: 1, lyric: 'ald' },
      { note: 'E4', beats: 1, lyric: 'had' },
      { note: 'E4', beats: 1, lyric: 'a' },
      { note: 'D4', beats: 2, lyric: 'farm,' },
      { note: 'B4', beats: 1, lyric: 'E-' },
      { note: 'B4', beats: 1, lyric: 'I-' },
      { note: 'A4', beats: 1, lyric: 'E-' },
      { note: 'A4', beats: 1, lyric: 'I-' },
      { note: 'G4', beats: 2, lyric: 'O!' },
      { note: 'D4', beats: 0.5, lyric: 'With' },
      { note: 'D4', beats: 0.5, lyric: 'a' },
      { note: 'G4', beats: 1, lyric: 'moo' },
      { note: 'G4', beats: 1, lyric: 'moo' },
      { note: 'G4', beats: 1, lyric: 'here!' },
    ],
  },
  twinkle: {
    title: 'Twinkle Twinkle Little Star',
    tempoBpm: 104,
    danceStyle: 'gentle_sway',
    category: 'classic',
    lyrics: [
      'Twinkle, twinkle, little star,',
      'How I wonder what you are!',
      'Up above the world so high,',
      'Like a diamond in the sky!',
    ],
    notes: [
      { note: 'C4', beats: 1, lyric: 'Twin-' },
      { note: 'C4', beats: 1, lyric: 'kle,' },
      { note: 'G4', beats: 1, lyric: 'twin-' },
      { note: 'G4', beats: 1, lyric: 'kle,' },
      { note: 'A4', beats: 1, lyric: 'lit-' },
      { note: 'A4', beats: 1, lyric: 'tle' },
      { note: 'G4', beats: 2, lyric: 'star,' },
      { note: 'F4', beats: 1, lyric: 'How' },
      { note: 'F4', beats: 1, lyric: 'I' },
      { note: 'E4', beats: 1, lyric: 'won-' },
      { note: 'E4', beats: 1, lyric: 'der' },
      { note: 'D4', beats: 1, lyric: 'what' },
      { note: 'D4', beats: 1, lyric: 'you' },
      { note: 'C4', beats: 2, lyric: 'are!' },
      { note: 'G4', beats: 1, lyric: 'Up' },
      { note: 'G4', beats: 1, lyric: 'a-' },
      { note: 'F4', beats: 1, lyric: 'bove' },
      { note: 'F4', beats: 1, lyric: 'the' },
      { note: 'E4', beats: 1, lyric: 'world' },
      { note: 'E4', beats: 1, lyric: 'so' },
      { note: 'D4', beats: 2, lyric: 'high,' },
      { note: 'G4', beats: 1, lyric: 'Like' },
      { note: 'G4', beats: 1, lyric: 'a' },
      { note: 'F4', beats: 1, lyric: 'dia-' },
      { note: 'F4', beats: 1, lyric: 'mond' },
      { note: 'E4', beats: 1, lyric: 'in' },
      { note: 'E4', beats: 1, lyric: 'the' },
      { note: 'D4', beats: 2, lyric: 'sky!' },
    ],
  },
  abc_song: {
    title: 'ABC Classroom Alphabet Song',
    tempoBpm: 110,
    danceStyle: 'star_shuffle',
    category: 'classic',
    lyrics: [
      'A, B, C, D, E, F, G,',
      'H, I, J, K, L-M-N-O-P!',
      'Q, R, S, T, U, V,',
      'W, X, Y, and Z!',
    ],
    notes: [
      { note: 'C4', beats: 1, lyric: 'A' },
      { note: 'C4', beats: 1, lyric: 'B' },
      { note: 'G4', beats: 1, lyric: 'C' },
      { note: 'G4', beats: 1, lyric: 'D' },
      { note: 'A4', beats: 1, lyric: 'E' },
      { note: 'A4', beats: 1, lyric: 'F' },
      { note: 'G4', beats: 2, lyric: 'G' },
      { note: 'F4', beats: 1, lyric: 'H' },
      { note: 'F4', beats: 1, lyric: 'I' },
      { note: 'E4', beats: 1, lyric: 'J' },
      { note: 'E4', beats: 1, lyric: 'K' },
      { note: 'D4', beats: 0.5, lyric: 'L' },
      { note: 'D4', beats: 0.5, lyric: 'M' },
      { note: 'D4', beats: 0.5, lyric: 'N' },
      { note: 'D4', beats: 0.5, lyric: 'O' },
      { note: 'C4', beats: 2, lyric: 'P!' },
      { note: 'G4', beats: 1, lyric: 'Q' },
      { note: 'G4', beats: 1, lyric: 'R' },
      { note: 'F4', beats: 2, lyric: 'S' },
      { note: 'E4', beats: 1, lyric: 'T' },
      { note: 'E4', beats: 1, lyric: 'U' },
      { note: 'D4', beats: 2, lyric: 'V' },
    ],
  },
  hokey_pokey: {
    title: 'Hokey Pokey Star Dance',
    tempoBpm: 120,
    danceStyle: 'jump_cheer',
    category: 'classic',
    lyrics: [
      'You put your right hand out and shake it all about!',
      'You do the Hokey Pokey and you turn yourself around!',
      'Put your left hand out and wiggle to the beat,',
      'That is what it is all about!',
    ],
    notes: [
      { note: 'G4', beats: 0.5, lyric: 'Put' },
      { note: 'G4', beats: 0.5, lyric: 'your' },
      { note: 'C5', beats: 1, lyric: 'right' },
      { note: 'C5', beats: 1, lyric: 'hand' },
      { note: 'C5', beats: 1, lyric: 'out!' },
      { note: 'D5', beats: 0.5, lyric: 'Shake' },
      { note: 'E5', beats: 0.5, lyric: 'it' },
      { note: 'C5', beats: 1, lyric: 'all' },
      { note: 'A4', beats: 0.5, lyric: 'a-' },
      { note: 'G4', beats: 1.5, lyric: 'bout!' },
      { note: 'E5', beats: 1, lyric: 'Turn' },
      { note: 'D5', beats: 1, lyric: 'your-' },
      { note: 'C5', beats: 1, lyric: 'self' },
      { note: 'D5', beats: 0.5, lyric: 'a-' },
      { note: 'C5', beats: 1.5, lyric: 'round!' },
    ],
  },
  happy_birthday: {
    title: 'Happy Birthday Celebration',
    tempoBpm: 108,
    danceStyle: 'robot_groove',
    category: 'classic',
    lyrics: [
      'Happy Birthday to you!',
      'Happy Birthday to you!',
      'Happy Birthday dear Star friend,',
      'Happy Birthday to you!',
    ],
    notes: [
      { note: 'C4', beats: 0.75, lyric: 'Hap-' },
      { note: 'C4', beats: 0.25, lyric: 'py' },
      { note: 'D4', beats: 1, lyric: 'Birth-' },
      { note: 'C4', beats: 1, lyric: 'day' },
      { note: 'F4', beats: 1, lyric: 'to' },
      { note: 'E4', beats: 2, lyric: 'you!' },
      { note: 'C4', beats: 0.75, lyric: 'Hap-' },
      { note: 'C4', beats: 0.25, lyric: 'py' },
      { note: 'D4', beats: 1, lyric: 'Birth-' },
      { note: 'C4', beats: 1, lyric: 'day' },
      { note: 'G4', beats: 1, lyric: 'to' },
      { note: 'F4', beats: 2, lyric: 'you!' },
      { note: 'C4', beats: 0.75, lyric: 'Hap-' },
      { note: 'C4', beats: 0.25, lyric: 'py' },
      { note: 'C5', beats: 1, lyric: 'Birth-' },
      { note: 'A4', beats: 1, lyric: 'day' },
      { note: 'F4', beats: 1, lyric: 'dear' },
      { note: 'E4', beats: 1, lyric: 'friend,' },
      { note: 'D4', beats: 1.5, lyric: '!' },
      { note: 'Bb4', beats: 0.75, lyric: 'Hap-' },
      { note: 'Bb4', beats: 0.25, lyric: 'py' },
      { note: 'A4', beats: 1, lyric: 'Birth-' },
      { note: 'F4', beats: 1, lyric: 'day' },
      { note: 'G4', beats: 1, lyric: 'to' },
      { note: 'F4', beats: 2, lyric: 'you!' },
    ],
  },
};

export interface BeatState {
  isPlaying: boolean;
  bpm: number;
  beatPhase: number;
  beatCount: number;
  beatPulse: number;
  energy: number;
}

export interface SongPlaybackCallbacks {
  onNote?: (index: number, note: SongNote) => void;
  onBeat?: (beatNumber: number) => void;
  onSingLyric?: (line: string) => void;
  onProgress?: (elapsedSec: number, totalSec: number, sectionLabel: string) => void;
  onDanceShift?: (style: DanceStyle) => void;
  onEnd?: () => void;
}

class MusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private isUploadedMode = false;
  private currentBpm = 118;
  private songStartAudioTime = 0;
  private schedulerTimer: number | null = null;
  private uiTimers: number[] = [];
  private energy = 0;
  private muted = false;

  // Browser-uploaded audio file state
  private uploadedAudioEl: HTMLAudioElement | null = null;
  private uploadedObjectUrl: string | null = null;
  private uploadedBeatCount = 0;
  private uploadedBeatPulse = 0;
  private lastBassAvg = 0;
  private lastBeatPeakMs = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.15, ctx.currentTime);

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.7;

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.72, ctx.currentTime);

        compressor.connect(analyser);
        analyser.connect(masterGain);
        masterGain.connect(ctx.destination);

        const sampleRate = ctx.sampleRate;
        const length = sampleRate;
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        this.ctx = ctx;
        this.compressor = compressor;
        this.analyser = analyser;
        this.masterGain = masterGain;
        this.freqBins = new Uint8Array(analyser.frequencyBinCount);
        this.noiseBuffer = buffer;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutputBus(ctx: AudioContext): AudioNode {
    return this.compressor ?? ctx.destination;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
    if (this.uploadedAudioEl) {
      this.uploadedAudioEl.muted = muted;
    }
    if (muted) {
      this.stopSong();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getEnergy(dt: number): number {
    this.energy = Math.max(0, this.energy - dt * 2.4);
    if (this.isPlaying && this.analyser && this.freqBins) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let sum = 0;
      const count = Math.min(16, this.freqBins.length);
      for (let i = 0; i < count; i++) sum += this.freqBins[i];
      const specEnergy = Math.min(1, sum / (count * 165));
      this.energy = Math.max(this.energy, specEnergy);

      if (this.isUploadedMode) {
        let bassSum = 0;
        const bassBins = Math.min(5, this.freqBins.length);
        for (let i = 0; i < bassBins; i++) bassSum += this.freqBins[i];
        const bassAvg = bassSum / Math.max(1, bassBins);
        const now = performance.now();
        this.uploadedBeatPulse = Math.max(0, this.uploadedBeatPulse - dt * 3.8);
        if (bassAvg > 120 && bassAvg - this.lastBassAvg > 22 && now - this.lastBeatPeakMs > 280) {
          this.uploadedBeatPulse = 1;
          this.uploadedBeatCount++;
          this.lastBeatPeakMs = now;
        }
        this.lastBassAvg = bassAvg * 0.65 + this.lastBassAvg * 0.35;
      }
    }
    return this.energy;
  }

  public getBeatState(dt: number): BeatState {
    const energy = this.getEnergy(dt);
    if (!this.isPlaying || !this.ctx) {
      return {
        isPlaying: false,
        bpm: this.currentBpm,
        beatPhase: 0,
        beatCount: 0,
        beatPulse: 0,
        energy,
      };
    }

    if (this.isUploadedMode) {
      const elapsed = Math.max(0, this.uploadedAudioEl?.currentTime ?? 0);
      const totalBeats = elapsed * (this.currentBpm / 60);
      const synthPhase = totalBeats - Math.floor(totalBeats);
      return {
        isPlaying: true,
        bpm: this.currentBpm,
        beatPhase: synthPhase,
        beatCount: Math.max(this.uploadedBeatCount, Math.floor(totalBeats)),
        beatPulse: Math.max(this.uploadedBeatPulse, energy * 0.8),
        energy,
      };
    }

    const elapsed = Math.max(0, this.ctx.currentTime - this.songStartAudioTime);
    const totalBeats = elapsed * (this.currentBpm / 60);
    const beatCount = Math.floor(totalBeats);
    const beatPhase = totalBeats - beatCount;
    const beatPulse = Math.pow(Math.max(0, 1 - beatPhase * 2.1), 2);
    return {
      isPlaying: true,
      bpm: this.currentBpm,
      beatPhase,
      beatCount,
      beatPulse,
      energy,
    };
  }

  public playChime(kind: 'greet' | 'happy' | 'curious' | 'hug' | 'tap' = 'happy') {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const seq =
      kind === 'greet'
        ? [523.25, 659.25, 783.99]
        : kind === 'curious'
        ? [440, 554.37, 659.25]
        : kind === 'hug'
        ? [392, 493.88, 587.33, 783.99]
        : [587.33, 783.99, 1046.5];

    const bus = this.getOutputBus(ctx);
    const now = ctx.currentTime;
    seq.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.24);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.26);
    });
    this.energy = 0.7;
  }

  private scheduleDrumBeat(
    ctx: AudioContext,
    beatTime: number,
    secPerBeat: number,
    beatIndex: number,
    isDanceBreak: boolean,
    isUgandan: boolean,
  ) {
    if (this.muted) return;
    const bus = this.getOutputBus(ctx);
    const beatInBar = beatIndex % 4;

    // 1. Kick drum
    if (beatInBar === 0 || beatInBar === 2 || isDanceBreak || isUgandan) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(isUgandan ? 162 : 155, beatTime);
      kick.frequency.exponentialRampToValueAtTime(46, beatTime + 0.11);
      kGain.gain.setValueAtTime(beatInBar === 0 ? 0.36 : 0.26, beatTime);
      kGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.17);
      kick.connect(kGain);
      kGain.connect(bus);
      kick.start(beatTime);
      kick.stop(beatTime + 0.18);
    }

    // 2. Snare / Rim-clap on beats 2 & 4
    if (beatInBar === 1 || beatInBar === 3) {
      if (this.noiseBuffer) {
        const snareNoise = ctx.createBufferSource();
        snareNoise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isUgandan ? 2200 : 1850, beatTime);
        filter.Q.setValueAtTime(1.1, beatTime);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(isDanceBreak ? 0.22 : 0.16, beatTime);
        sGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.14);
        snareNoise.connect(filter);
        filter.connect(sGain);
        sGain.connect(bus);
        snareNoise.start(beatTime);
        snareNoise.stop(beatTime + 0.15);
      }

      const snareBody = ctx.createOscillator();
      const sbGain = ctx.createGain();
      snareBody.type = 'triangle';
      snareBody.frequency.setValueAtTime(210, beatTime);
      snareBody.frequency.exponentialRampToValueAtTime(115, beatTime + 0.08);
      sbGain.gain.setValueAtTime(0.14, beatTime);
      sbGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.09);
      snareBody.connect(sbGain);
      sbGain.connect(bus);
      snareBody.start(beatTime);
      snareBody.stop(beatTime + 0.1);
    }

    // 3. Afrobeat syncopated woodblock / agogo groove on Ugandan tracks
    if (isUgandan) {
      const subHits = beatInBar % 2 === 0 ? [0, secPerBeat * 0.75] : [secPerBeat * 0.5];
      subHits.forEach((offset, idx) => {
        const t = beatTime + offset;
        const bell = ctx.createOscillator();
        const bGain = ctx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(idx === 0 ? 880 : 1174.66, t);
        bGain.gain.setValueAtTime(0.001, t);
        bGain.gain.linearRampToValueAtTime(0.085, t + 0.006);
        bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        bell.connect(bGain);
        bGain.connect(bus);
        bell.start(t);
        bell.stop(t + 0.08);
      });
    }

    // 4. Hi-Hat shaker
    if (this.noiseBuffer) {
      for (const offset of [0, secPerBeat * 0.5]) {
        const hatTime = beatTime + offset;
        const hat = ctx.createBufferSource();
        hat.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(7400, hatTime);
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(offset === 0 ? 0.075 : 0.05, hatTime);
        hGain.gain.exponentialRampToValueAtTime(0.001, hatTime + 0.055);
        hat.connect(hp);
        hp.connect(hGain);
        hGain.connect(bus);
        hat.start(hatTime);
        hat.stop(hatTime + 0.06);
      }
    }
  }

  private scheduleBandAccompaniment(
    ctx: AudioContext,
    beatTime: number,
    secPerBeat: number,
    melodyFreq: number | null,
    beatIndex: number,
    isDanceBreak: boolean,
    isUgandan: boolean,
  ) {
    if (this.muted) return;
    const bus = this.getOutputBus(ctx);
    const chord = pickChordForMelody(melodyFreq, beatIndex, isUgandan);

    const bassFreq = (beatIndex % 2 === 0 ? chord[0] : chord[2]) * 0.5;
    const bass = ctx.createOscillator();
    const bassFilter = ctx.createBiquadFilter();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(bassFreq, beatTime);
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(420, beatTime);
    bassGain.gain.setValueAtTime(0.001, beatTime);
    bassGain.gain.linearRampToValueAtTime(0.21, beatTime + 0.015);
    bassGain.gain.exponentialRampToValueAtTime(0.001, beatTime + secPerBeat * 0.85);
    bass.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(bus);
    bass.start(beatTime);
    bass.stop(beatTime + secPerBeat * 0.9);

    const chordStab = beatIndex % 2 === 0 || isDanceBreak || isUgandan;
    if (chordStab) {
      const stabOffset = isUgandan && beatIndex % 2 === 1 ? secPerBeat * 0.5 : 0;
      const dur = secPerBeat * (isDanceBreak || isUgandan ? 0.45 : 0.9);
      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const cGain = ctx.createGain();
        osc.type = idx === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, beatTime + stabOffset + idx * 0.008);
        cGain.gain.setValueAtTime(0.001, beatTime + stabOffset + idx * 0.008);
        cGain.gain.linearRampToValueAtTime(0.055, beatTime + stabOffset + idx * 0.008 + 0.016);
        cGain.gain.exponentialRampToValueAtTime(0.001, beatTime + stabOffset + dur);
        osc.connect(cGain);
        cGain.connect(bus);
        osc.start(beatTime + stabOffset + idx * 0.008);
        osc.stop(beatTime + stabOffset + dur + 0.02);
      });
    }
  }

  private scheduleNote(
    ctx: AudioContext,
    freq: number | null,
    startTime: number,
    durationSec: number,
    isDanceBreak: boolean,
    octaveShift: number,
  ) {
    if (this.muted || !freq) return;
    const bus = this.getOutputBus(ctx);
    const pitchedFreq = freq * octaveShift;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = isDanceBreak ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(pitchedFreq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isDanceBreak ? 2600 : 2100, startTime);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(pitchedFreq * 2, startTime);

    const peak = isDanceBreak ? 0.16 : 0.21;
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.max(0.14, durationSec * 0.94));

    overGain.gain.setValueAtTime(0.001, startTime);
    overGain.gain.linearRampToValueAtTime(0.065, startTime + 0.012);
    overGain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.2, durationSec * 0.55));

    osc.connect(filter);
    filter.connect(gain);
    overtone.connect(overGain);
    gain.connect(bus);
    overGain.connect(bus);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.05);
    overtone.start(startTime);
    overtone.stop(startTime + durationSec + 0.05);
  }

  public playSong(song: SongPayload, callbacks?: SongPlaybackCallbacks) {
    this.stopSong();
    const ctx = this.ensureContext();
    if (!ctx) {
      callbacks?.onEnd?.();
      return;
    }

    const baseNotes = song.notes?.length ? song.notes : BUILTIN_SONGS.twinkle.notes;
    const bpm = Math.max(76, Math.min(150, song.tempoBpm || 116));
    const isUgandan = song.category === 'ugandan';
    this.currentBpm = bpm;
    const secPerBeat = 60 / bpm;
    const targetDurationSec = TARGET_SONG_DURATION_SEC;

    this.isPlaying = true;
    this.isUploadedMode = false;
    const startAudioTime = ctx.currentTime + 0.08;
    this.songStartAudioTime = startAudioTime;

    let nextNoteTime = startAudioTime;
    let nextBeatTime = startAudioTime;
    let scheduledBeatCount = 0;
    let noteCursor = 0;
    let verseCycle = 0;
    let lastDanceShiftCycle = -1;
    let lastVocalIndex = -1;
    let latestScheduledFreq: number | null = null;

    const danceCycleOrder: DanceStyle[] = [
      song.danceStyle || 'star_shuffle',
      'robot_groove',
      'jump_cheer',
      'gentle_sway',
    ];

    const lookaheadMs = 100;
    const scheduleAheadSec = 0.42;

    const schedulerTick = () => {
      if (!this.isPlaying || !this.ctx || this.isUploadedMode) return;

      const elapsed = Math.max(0, this.ctx.currentTime - startAudioTime);
      const sectionIndex = Math.floor(elapsed / 30) % 4;
      const sectionNames = ['Verse', 'Chorus Sing-Along', 'Dance Break', 'Grand Finale'];
      callbacks?.onProgress?.(Math.min(elapsed, targetDurationSec), targetDurationSec, sectionNames[sectionIndex]);

      if (elapsed >= targetDurationSec) {
        this.stopSong();
        callbacks?.onEnd?.();
        return;
      }

      while (nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const scheduledElapsed = nextNoteTime - startAudioTime;
        if (scheduledElapsed >= targetDurationSec) break;

        const n = baseNotes[noteCursor];
        const beats = Math.max(0.25, Math.min(4, Number(n.beats) || 1));
        const durSec = beats * secPerBeat;
        const freq = noteToFrequency(n.note);
        if (freq) latestScheduledFreq = freq;

        const isDanceBreak = verseCycle % 3 === 2;
        const octaveShift = verseCycle % 4 === 3 ? 1.25 : 1;

        this.scheduleNote(this.ctx, freq, nextNoteTime, durSec, isDanceBreak, octaveShift);

        const delayMs = Math.max(0, (nextNoteTime - this.ctx.currentTime) * 1000);
        const capturedNote = n;
        const capturedIdx = noteCursor;
        const capturedCycle = verseCycle;

        const uiTimer = globalThis.setTimeout(() => {
          if (!this.isPlaying) return;
          this.energy = Math.max(this.energy, freq ? 0.95 : 0.45);
          callbacks?.onNote?.(capturedIdx, capturedNote);
          if (capturedCycle !== lastDanceShiftCycle) {
            lastDanceShiftCycle = capturedCycle;
            callbacks?.onDanceShift?.(danceCycleOrder[capturedCycle % danceCycleOrder.length]);
          }
        }, delayMs) as unknown as number;
        this.uiTimers.push(uiTimer);
        if (this.uiTimers.length > 72) {
          this.uiTimers.shift();
        }

        nextNoteTime += durSec;
        noteCursor++;
        if (noteCursor >= baseNotes.length) {
          noteCursor = 0;
          verseCycle++;
        }
      }

      while (nextBeatTime < this.ctx.currentTime + scheduleAheadSec) {
        const beatElapsed = nextBeatTime - startAudioTime;
        if (beatElapsed >= targetDurationSec) break;

        const isDanceBreak = Math.floor(beatElapsed / 30) % 4 === 2;
        this.scheduleDrumBeat(this.ctx, nextBeatTime, secPerBeat, scheduledBeatCount, isDanceBreak, isUgandan);
        this.scheduleBandAccompaniment(
          this.ctx,
          nextBeatTime,
          secPerBeat,
          latestScheduledFreq,
          scheduledBeatCount,
          isDanceBreak,
          isUgandan,
        );

        const beatDelayMs = Math.max(0, (nextBeatTime - this.ctx.currentTime) * 1000);
        const capturedBeat = scheduledBeatCount;
        const vocalSlot = Math.floor(beatElapsed / 14);

        const beatTimer = globalThis.setTimeout(() => {
          if (!this.isPlaying) return;
          this.energy = Math.max(this.energy, capturedBeat % 2 === 0 ? 1.0 : 0.72);
          callbacks?.onBeat?.(capturedBeat);

          if (song.lyrics?.length && vocalSlot > lastVocalIndex) {
            lastVocalIndex = vocalSlot;
            const line = song.lyrics[vocalSlot % song.lyrics.length];
            callbacks?.onSingLyric?.(line);
          }
        }, beatDelayMs) as unknown as number;
        this.uiTimers.push(beatTimer);

        nextBeatTime += secPerBeat;
        scheduledBeatCount++;
      }
    };

    schedulerTick();
    this.schedulerTimer = globalThis.setInterval(schedulerTick, lookaheadMs) as unknown as number;
  }

  /**
   * Plays an audio file uploaded directly in the user's web browser (MP3, WAV, M4A, OGG)
   * routed through Web Audio AnalyserNode so StarBot dances to its real beat!
   */
  public async playUploadedTrack(blob: Blob, _title: string, callbacks?: SongPlaybackCallbacks) {
    this.stopSong();
    const ctx = this.ensureContext();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.muted = this.muted;

    this.uploadedObjectUrl = url;
    this.uploadedAudioEl = audio;
    this.isPlaying = true;
    this.isUploadedMode = true;
    this.currentBpm = 120;
    this.uploadedBeatCount = 0;
    this.uploadedBeatPulse = 0;
    this.lastBassAvg = 0;
    this.lastBeatPeakMs = 0;

    if (ctx && this.analyser) {
      try {
        const source = ctx.createMediaElementSource(audio);
        source.connect(this.analyser);
      } catch {
        // Fallback if media source routing is restricted
      }
    }

    const styles: DanceStyle[] = ['star_shuffle', 'robot_groove', 'jump_cheer', 'gentle_sway'];
    let lastShiftIdx = 0;

    audio.ontimeupdate = () => {
      if (!this.isPlaying || !this.isUploadedMode) return;
      const elapsed = audio.currentTime || 0;
      const total = Number.isFinite(audio.duration) ? audio.duration : 240;
      callbacks?.onProgress?.(elapsed, total, 'Your Uploaded Song');
      const shiftIdx = Math.floor(elapsed / 20);
      if (shiftIdx > lastShiftIdx) {
        lastShiftIdx = shiftIdx;
        callbacks?.onDanceShift?.(styles[shiftIdx % styles.length]);
      }
    };

    const finish = () => {
      if (!this.isUploadedMode) return;
      this.stopSong();
      callbacks?.onEnd?.();
    };
    audio.onended = finish;
    audio.onerror = finish;

    try {
      await audio.play();
    } catch {
      finish();
    }
  }

  public stopSong() {
    this.isPlaying = false;
    this.isUploadedMode = false;
    this.energy = 0;
    this.uploadedBeatPulse = 0;
    if (this.schedulerTimer !== null) {
      globalThis.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.uiTimers.forEach((id) => globalThis.clearTimeout(id));
    this.uiTimers = [];

    if (this.uploadedAudioEl) {
      this.uploadedAudioEl.pause();
      this.uploadedAudioEl.onended = null;
      this.uploadedAudioEl.onerror = null;
      this.uploadedAudioEl.ontimeupdate = null;
      this.uploadedAudioEl.src = '';
      this.uploadedAudioEl = null;
    }
    if (this.uploadedObjectUrl) {
      URL.revokeObjectURL(this.uploadedObjectUrl);
      this.uploadedObjectUrl = null;
    }
  }
}

export const musicEngine = new MusicEngine();
