export type Genre =
  | "Synthwave"
  | "Lo-Fi Chill"
  | "Indie Pop"
  | "Trap Beat"
  | "Acoustic Folk"
  | "Ambient";

export type Mood =
  | "Euphoric"
  | "Melancholic"
  | "Midnight"
  | "Dreamy"
  | "Energetic"
  | "Intimate";

export type MusicalKey =
  | "C Minor"
  | "A Minor"
  | "D Minor"
  | "E Minor"
  | "F Major"
  | "G Major";

export type DrumLane = "kick" | "snare" | "hat" | "clap";

export type DrumPattern = Record<DrumLane, boolean[]>;

export type TrackChannel = "drums" | "bass" | "chords" | "lead";

export interface ChannelMix {
  volume: number;
  muted: boolean;
  solo: boolean;
}

export type MixerState = Record<TrackChannel, ChannelMix>;

export interface SongProject {
  id: string;
  title: string;
  prompt: string;
  genre: Genre;
  mood: Mood;
  key: MusicalKey;
  bpm: number;
  lyrics: string;
  chords: string[];
  melodySteps: (number | null)[];
  drumPattern: DrumPattern;
  mixer: MixerState;
  updatedAt: string;
}

export const GENRES: Genre[] = [
  "Synthwave",
  "Lo-Fi Chill",
  "Indie Pop",
  "Trap Beat",
  "Acoustic Folk",
  "Ambient",
];

export const MOODS: Mood[] = [
  "Euphoric",
  "Melancholic",
  "Midnight",
  "Dreamy",
  "Energetic",
  "Intimate",
];

export const MUSICAL_KEYS: MusicalKey[] = [
  "C Minor",
  "A Minor",
  "D Minor",
  "E Minor",
  "F Major",
  "G Major",
];

const KEY_SCALES: Record<MusicalKey, number[]> = {
  "C Minor": [48, 50, 51, 53, 55, 56, 58],
  "A Minor": [45, 47, 48, 50, 52, 53, 55],
  "D Minor": [50, 52, 53, 55, 57, 58, 60],
  "E Minor": [52, 54, 55, 57, 59, 60, 62],
  "F Major": [53, 55, 57, 58, 60, 62, 64],
  "G Major": [55, 57, 59, 60, 62, 64, 66],
};

const KEY_CHORD_POOLS: Record<MusicalKey, string[]> = {
  "C Minor": ["Cm", "Ab", "Eb", "Bb", "Fm", "Gm"],
  "A Minor": ["Am", "F", "C", "G", "Dm", "Em"],
  "D Minor": ["Dm", "Bb", "F", "C", "Gm", "Am"],
  "E Minor": ["Em", "C", "G", "D", "Am", "Bm"],
  "F Major": ["F", "Dm", "Bb", "C", "Am", "Gm"],
  "G Major": ["G", "Em", "C", "D", "Bm", "Am"],
};

const CHORD_MIDI: Record<string, number[]> = {
  Cm: [48, 51, 55],
  Ab: [44, 48, 51],
  Eb: [51, 55, 58],
  Bb: [46, 50, 53],
  Fm: [41, 44, 48],
  Gm: [43, 46, 50],
  Am: [45, 48, 52],
  F: [41, 45, 48],
  C: [48, 52, 55],
  G: [43, 47, 50],
  Dm: [50, 53, 57],
  Em: [52, 55, 59],
  D: [50, 54, 57],
  Bm: [47, 50, 54],
};

const GENRE_BPM: Record<Genre, number> = {
  Synthwave: 108,
  "Lo-Fi Chill": 78,
  "Indie Pop": 116,
  "Trap Beat": 134,
  "Acoustic Folk": 94,
  Ambient: 72,
};

function patternFromIndices(indices: number[]): boolean[] {
  const steps = Array.from({ length: 16 }, () => false);
  for (const idx of indices) {
    if (idx >= 0 && idx < 16) steps[idx] = true;
  }
  return steps;
}

const GENRE_DRUMS: Record<Genre, DrumPattern> = {
  Synthwave: {
    kick: patternFromIndices([0, 4, 8, 12]),
    snare: patternFromIndices([4, 12]),
    hat: patternFromIndices([2, 6, 10, 14]),
    clap: patternFromIndices([4, 12]),
  },
  "Lo-Fi Chill": {
    kick: patternFromIndices([0, 3, 7, 10]),
    snare: patternFromIndices([4, 12]),
    hat: patternFromIndices([0, 2, 4, 6, 8, 10, 12, 14]),
    clap: patternFromIndices([12]),
  },
  "Indie Pop": {
    kick: patternFromIndices([0, 6, 8, 14]),
    snare: patternFromIndices([4, 12]),
    hat: patternFromIndices([0, 2, 4, 6, 8, 10, 12, 14]),
    clap: patternFromIndices([4, 12]),
  },
  "Trap Beat": {
    kick: patternFromIndices([0, 3, 6, 10, 13]),
    snare: patternFromIndices([8]),
    hat: patternFromIndices([0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15]),
    clap: patternFromIndices([8]),
  },
  "Acoustic Folk": {
    kick: patternFromIndices([0, 6, 8]),
    snare: patternFromIndices([4, 12]),
    hat: patternFromIndices([0, 4, 8, 12, 14]),
    clap: patternFromIndices([]),
  },
  Ambient: {
    kick: patternFromIndices([0, 8]),
    snare: patternFromIndices([]),
    hat: patternFromIndices([4, 12]),
    clap: patternFromIndices([12]),
  },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getChordPoolForKey(key: MusicalKey): string[] {
  return KEY_CHORD_POOLS[key];
}

export function getChordNotes(chordName: string): number[] {
  return CHORD_MIDI[chordName] ?? [48, 52, 55];
}

export function getDefaultBpm(genre: Genre): number {
  return GENRE_BPM[genre];
}

export function getDefaultDrums(genre: Genre): DrumPattern {
  const base = GENRE_DRUMS[genre];
  return {
    kick: [...base.kick],
    snare: [...base.snare],
    hat: [...base.hat],
    clap: [...base.clap],
  };
}

export function createDefaultMixer(): MixerState {
  return {
    drums: { volume: 0.85, muted: false, solo: false },
    bass: { volume: 0.78, muted: false, solo: false },
    chords: { volume: 0.72, muted: false, solo: false },
    lead: { volume: 0.68, muted: false, solo: false },
  };
}

export function generateChordsForContext(key: MusicalKey, mood: Mood): string[] {
  const pool = KEY_CHORD_POOLS[key];
  if (mood === "Melancholic" || mood === "Midnight") {
    return [pool[0], pool[1], pool[2], pool[3]];
  }
  if (mood === "Euphoric" || mood === "Energetic") {
    return [pool[2], pool[3], pool[0], pool[1]];
  }
  return [pool[0], pool[4], pool[2], pool[3]];
}

export function generateMelodySteps(
  key: MusicalKey,
  mood: Mood,
  genre: Genre,
  seedOffset = 0,
): (number | null)[] {
  const scale = KEY_SCALES[key];
  const density =
    genre === "Ambient" ? 0.45 : genre === "Trap Beat" ? 0.68 : 0.6;
  const octaveShift = mood === "Midnight" || mood === "Intimate" ? 12 : 24;

  const patterns: Record<Mood, number[]> = {
    Euphoric: [0, 2, 4, 6, 4, 2, 5, 4],
    Melancholic: [0, 2, 1, 4, 2, 0, 5, 3],
    Midnight: [0, 4, 3, 2, 0, 5, 4, 2],
    Dreamy: [2, 4, 6, 4, 5, 2, 4, 1],
    Energetic: [0, 4, 5, 4, 6, 4, 2, 4],
    Intimate: [0, 1, 2, 4, 2, 1, 0, 3],
  };

  const contour = patterns[mood];
  return Array.from({ length: 16 }, (_, step) => {
    const hash = Math.abs(Math.sin((step + 1) * 12.9898 + seedOffset * 78.233));
    if (step % 2 === 1 && hash > density) {
      return null;
    }
    const degree = contour[(step + seedOffset) % contour.length];
    return scale[degree % scale.length] + octaveShift;
  });
}

export const STARTER_SONGS: SongProject[] = [
  {
    id: "starter-midnight-neon",
    title: "Midnight Neon",
    prompt: "Late-night drive through rain-lit neon streets chasing a fading memory",
    genre: "Synthwave",
    mood: "Midnight",
    key: "C Minor",
    bpm: 108,
    lyrics: `[Intro]
Static hums along the avenue
Sodium lights bleed into blue

[Verse 1]
Raindrops flicker on the windshield glass
Every skyline feels like looking at the past
Hands on the wheel, chasing ghosts in the rearview
Every frequency is tuning back to you

[Chorus]
We glow in midnight neon, burning through the haze
Spinning silver echoes from our better days
If the morning finds us miles away from home
Keep the signal running, don't let go

[Verse 2]
Cassette reels turning in the dashboard light
Turning every shadow into satellite
Wait for the downbeat, feel the skyline breathe
Some electric promises are hard to leave

[Bridge]
Turn the dial up past the static line
Meet me where the city lights align

[Outro]
Midnight neon fading into gold
Another frequency waiting to be told`,
    chords: ["Cm", "Ab", "Eb", "Bb"],
    melodySteps: generateMelodySteps("C Minor", "Midnight", "Synthwave", 1),
    drumPattern: getDefaultDrums("Synthwave"),
    mixer: createDefaultMixer(),
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
  {
    id: "starter-rain-cassette",
    title: "Rain on Cassette",
    prompt: "Warm lo-fi coffee shop afternoon with vinyl crackle and quiet reflection",
    genre: "Lo-Fi Chill",
    mood: "Dreamy",
    key: "A Minor",
    bpm: 78,
    lyrics: `[Intro]
Warm tape hiss and rain against the pane

[Verse 1]
Steam curls upward from a ceramic cup
Pages turning slowly while the clouds build up
Dust motes floating in an amber beam
Every chord progression feels half like a dream

[Chorus]
Press play on the afternoon, slow the clock down
Soft analog echoes across a quiet town
Nothing needs an answer, nothing has to rush
Just a steady rhythm in the evening hush

[Outro]
Looping one warm measure till the rain clears out`,
    chords: ["Am", "Dm", "C", "G"],
    melodySteps: generateMelodySteps("A Minor", "Dreamy", "Lo-Fi Chill", 3),
    drumPattern: getDefaultDrums("Lo-Fi Chill"),
    mixer: createDefaultMixer(),
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
];
