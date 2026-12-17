import { NextResponse } from "next/server";
import {
  generateStudioSong,
  type GenerateSongRequest,
  type GenerateSongResponse,
} from "@/lib/lyrics-engine";
import {
  generateMelodySteps,
  GENRES,
  getChordPoolForKey,
  getDefaultDrums,
  MOODS,
  MUSICAL_KEYS,
  type Genre,
  type Mood,
  type MusicalKey,
} from "@/lib/music-theory";

function isValidOption<T extends string>(val: unknown, list: readonly T[]): val is T {
  return typeof val === "string" && (list as readonly string[]).includes(val);
}

function sanitizeRequest(raw: Record<string, unknown>): GenerateSongRequest {
  const genre: Genre = isValidOption(raw.genre, GENRES) ? raw.genre : "Synthwave";
  const mood: Mood = isValidOption(raw.mood, MOODS) ? raw.mood : "Midnight";
  const key: MusicalKey = isValidOption(raw.key, MUSICAL_KEYS) ? raw.key : "C Minor";
  const bpmNum = typeof raw.bpm === "number" ? raw.bpm : 108;
  const bpm = Math.max(60, Math.min(180, Math.round(bpmNum)));
  const mode =
    raw.mode === "verse" ||
    raw.mode === "chorus" ||
    raw.mode === "polish" ||
    raw.mode === "full"
      ? raw.mode
      : "full";

  return {
    prompt: typeof raw.prompt === "string" ? raw.prompt.slice(0, 500) : "",
    genre,
    mood,
    key,
    bpm,
    mode,
    currentLyrics:
      typeof raw.currentLyrics === "string" ? raw.currentLyrics.slice(0, 6000) : "",
  };
}

async function generateWithLLM(
  req: GenerateSongRequest,
  config: { endpoint: string; apiKey: string; model: string },
): Promise<GenerateSongResponse | null> {
  const allowedChords = getChordPoolForKey(req.key).join(", ");
  const instruction = [
    "You are Musicify, a songwriter and music producer.",
    `Task mode: ${req.mode}.`,
    `Genre: ${req.genre}, Mood: ${req.mood}, Key: ${req.key}, Target BPM: ${req.bpm}.`,
    `Prompt: ${req.prompt || "Create an evocative original song."}`,
    req.currentLyrics
      ? `Existing lyrics:\n${req.currentLyrics}`
      : "No existing lyrics yet.",
    `Return strict JSON with keys: "title" (string, 2-5 words), "lyrics" (string with [Intro], [Verse 1], [Chorus], [Bridge], [Outro] tags), "chords" (array of 4 chord symbols chosen from: ${allowedChords}), and "bpm" (number between 65 and 165).`,
  ].join("\n");

  const res = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      response_format: { type: "json_object" },
      temperature: 0.85,
      messages: [
        {
          role: "system",
          content:
            "You are Musicify, a creative songwriter and music producer. Always respond with valid JSON.",
        },
        {
          role: "user",
          content: instruction,
        },
      ],
    }),
  });

  if (!res.ok) return null;
  const payload = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawText = payload.choices?.[0]?.message?.content;
  if (!rawText) return null;

  const parsed = JSON.parse(rawText) as Partial<{
    title: string;
    lyrics: string;
    chords: string[];
    bpm: number;
  }>;

  if (!parsed.lyrics || typeof parsed.lyrics !== "string") return null;

  const pool = getChordPoolForKey(req.key);
  const validChords =
    Array.isArray(parsed.chords) && parsed.chords.length === 4
      ? parsed.chords.map((c, idx) => (pool.includes(c) ? c : pool[idx % pool.length]))
      : [pool[0], pool[1], pool[2], pool[3]];

  const bpm =
    typeof parsed.bpm === "number"
      ? Math.max(60, Math.min(180, Math.round(parsed.bpm)))
      : req.bpm;

  return {
    title:
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : "Untitled AI Track",
    lyrics: parsed.lyrics.trim(),
    chords: validChords,
    bpm,
    key: req.key,
    melodySteps: generateMelodySteps(req.key, req.mood, req.genre, parsed.lyrics.length),
    drumPattern: getDefaultDrums(req.genre),
    source: "openai",
  };
}

function getLLMConfig(): { endpoint: string; apiKey: string; model: string } | null {
  const groqKey =
    process.env.GROQ_API_KEY ||
    (process.env.OPENAI_API_KEY?.startsWith("gsk_")
      ? process.env.OPENAI_API_KEY
      : undefined);

  if (groqKey) {
    return {
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: "openai/gpt-oss-20b",
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      endpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: process.env.OPENAI_API_KEY,
      model: "gpt-4o-mini",
    };
  }
  return null;
}

export async function GET() {
  return NextResponse.json({
    openaiConfigured: Boolean(getLLMConfig()),
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const sanitized = sanitizeRequest(body);
  const config = getLLMConfig();

  if (config) {
    try {
      const llmResult = await generateWithLLM(sanitized, config);
      if (llmResult) {
        return NextResponse.json(llmResult);
      }
    } catch {
      // Fall back to deterministic studio songwriter if LLM call fails
    }
  }

  return NextResponse.json(generateStudioSong(sanitized));
}
