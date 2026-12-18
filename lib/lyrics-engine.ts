import {
  generateChordsForContext,
  generateMelodySteps,
  getDefaultBpm,
  getDefaultDrums,
  type DrumPattern,
  type Genre,
  type Mood,
  type MusicalKey,
} from "./music-theory";

export type GenerationMode = "full" | "verse" | "chorus" | "polish" | "prompt";

export const CREDIT_COSTS = {
  lyrics: 5,
  prompt: 2,
} as const;

export const LYRIC_GENRES = [
  "Pop",
  "Rap",
  "Rock",
  "R&B",
  "Indie Pop",
  "Synthwave",
  "Lo-Fi Chill",
  "Acoustic Folk",
  "Ambient",
  "EDM",
] as const;

export const LYRIC_MOODS = [
  "Happy",
  "Sad",
  "Romantic",
  "Energetic",
  "Euphoric",
  "Melancholic",
  "Midnight",
  "Dreamy",
  "Intimate",
] as const;

export const LYRIC_LANGUAGES = [
  "English",
  "Hindi",
  "Spanish",
  "French",
  "Punjabi",
  "Korean",
  "Portuguese",
] as const;

export const PROMPT_INSTRUMENTS = [
  "Synthesizer",
  "Acoustic Guitar",
  "Electric Guitar",
  "Piano",
  "808 Bass",
  "Live Drums",
  "Strings",
  "Saxophone",
] as const;

export const PROMPT_VOCAL_STYLES = [
  "Warm Pop Vocals",
  "Rap / Hip-Hop Flow",
  "Soulful R&B",
  "Gritty Rock Vocals",
  "Soft Whisper / Indie",
  "Choir / Harmonies",
  "Instrumental (No Vocals)",
] as const;

export const PROMPT_TEMPOS = [
  "Slow & Chill (65–85 BPM)",
  "Mid-Tempo Groove (90–115 BPM)",
  "Upbeat & Danceable (118–132 BPM)",
  "Fast & High-Energy (135–165 BPM)",
] as const;

export interface GenerateSongRequest {
  prompt: string;
  genre: Genre;
  mood: Mood;
  key: MusicalKey;
  bpm: number;
  mode: GenerationMode;
  currentLyrics?: string;
  trackId?: string;
  displayGenre?: string;
  displayMood?: string;
  language?: string;
  instruments?: string[];
  vocalStyle?: string;
  tempoEnergy?: string;
}

export interface GenerateSongResponse {
  title: string;
  prompt: string;
  lyrics: string;
  chords: string[];
  bpm: number;
  key: MusicalKey;
  melodySteps: (number | null)[];
  drumPattern: DrumPattern;
  source: "openai" | "studio";
  creditsRemaining?: number;
  creditsUsed?: number;
}

export interface LyricStats {
  sections: number;
  lines: number;
  words: number;
  avgSyllablesPerLine: number;
}

export function countLineSyllables(line: string): number {
  const cleaned = line
    .toLowerCase()
    .replace(/\[.*?\]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .trim();
  if (!cleaned) return 0;

  return cleaned.split(/\s+/).reduce((total, word) => {
    const trimmed = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
    const groups = trimmed.replace(/^y/, "").match(/[aeiouy]{1,2}/g);
    return total + Math.max(1, groups ? groups.length : 1);
  }, 0);
}

export function analyzeLyrics(lyrics: string): LyricStats {
  const rawLines = lyrics.split("\n").map((l) => l.trim());
  const sectionCount = rawLines.filter((l) => /^\[.+\]$/.test(l)).length;
  const lyricLines = rawLines.filter((l) => l.length > 0 && !/^\[.+\]$/.test(l));
  const words = lyricLines.join(" ").trim().split(/\s+/).filter(Boolean).length;
  const totalSyllables = lyricLines.reduce(
    (sum, line) => sum + countLineSyllables(line),
    0,
  );

  return {
    sections: sectionCount,
    lines: lyricLines.length,
    words,
    avgSyllablesPerLine:
      lyricLines.length > 0 ? Math.round(totalSyllables / lyricLines.length) : 0,
  };
}

const IMAGERY_BY_MOOD: Record<Mood, string[]> = {
  Euphoric: ["golden static", "open sky", "rising tide", "electric pulse"],
  Melancholic: ["silver rain", "fading echoes", "empty station", "midnight glass"],
  Midnight: ["neon skyline", "shadow lane", "midnight radio", "velvet haze"],
  Dreamy: ["amber clouds", "floating embers", "soft cassette", "paper stars"],
  Energetic: ["thunderline", "strobe horizon", "rapid heartbeat", "city fire"],
  Intimate: ["quiet ember", "window breath", "wooden floor", "low candlelight"],
};

function pickTopicWords(prompt: string): [string, string] {
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  const first = tokens[0] ?? "midnight";
  const second = tokens[1] ?? "melody";
  return [first, second];
}

function toTitleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function generateStudioSong(req: GenerateSongRequest): GenerateSongResponse {
  const [topicA, topicB] = pickTopicWords(req.prompt);
  const imagery = IMAGERY_BY_MOOD[req.mood];
  const seed = req.prompt.length + req.genre.length + req.mood.length;
  const bpm = req.bpm || getDefaultBpm(req.genre);

  const title =
    req.prompt.trim().length > 0
      ? toTitleCase(req.prompt.trim())
      : `${req.mood} ${req.genre}`;

  const verseBlock = `[Verse]
Walking through the ${imagery[0]}, thinking of ${topicA}
Every single measure pulls the ${topicB} closer now
Tracing out a rhythm in the ${imagery[1]} glow
Finding all the frequencies only we would know`;

  const chorusBlock = `[Chorus]
Turn it up inside the ${imagery[2]}, let the signal run
Counting every heartbeat till the night is done
Even when the ${topicA} fades into the blue
Every ${req.genre.toLowerCase()} echo leads me back to you`;

  let lyrics = "";
  if (req.mode === "verse") {
    lyrics = req.currentLyrics?.trim()
      ? `${req.currentLyrics.trim()}\n\n${verseBlock}`
      : verseBlock;
  } else if (req.mode === "chorus") {
    const existing = req.currentLyrics?.trim() ?? "";
    if (/\[Chorus\][\s\S]*?(?=\n\[|$)/i.test(existing)) {
      lyrics = existing.replace(/\[Chorus\][\s\S]*?(?=\n\[|$)/i, chorusBlock);
    } else {
      lyrics = existing ? `${existing}\n\n${chorusBlock}` : chorusBlock;
    }
  } else if (req.mode === "polish") {
    const existing = req.currentLyrics?.trim() ?? "";
    lyrics = existing
      ? existing
          .split("\n")
          .map((line) => line.trim())
          .join("\n")
      : `${verseBlock}\n\n${chorusBlock}`;
  } else {
    lyrics = `[Intro]
${imagery[0]} hums under ${topicA} skies

[Verse 1]
Stepping through the ${imagery[1]}, chasing ${topicA} light
Every quiet chord progression cuts across the night
Writing down the ${topicB} on a weathered sleeve
Keeping every melody we never want to leave

${chorusBlock}

[Verse 2]
Shadows draw a tempo on the studio floor
Every passing bar line opens up another door
Hear the bassline settle in the ${imagery[3]} air
Spinning out a story only both of us can share

[Bridge]
Hold the final measure, let the chorus breathe
Nothing left to borrow, nothing left to grieve

[Outro]
${imagery[2]} fading as the tape winds slow
One last ${topicB} hanging in the afterglow`;
  }

  return {
    title,
    prompt: req.prompt,
    lyrics,
    chords: generateChordsForContext(req.key, req.mood),
    bpm,
    key: req.key,
    melodySteps: generateMelodySteps(req.key, req.mood, req.genre, seed),
    drumPattern: getDefaultDrums(req.genre),
    source: "studio",
  };
}
