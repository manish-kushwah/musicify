import { NextResponse } from "next/server";
import { getLLMConfig, type LLMProviderConfig } from "@/lib/env";
import {
  CREDIT_COSTS,
  LYRIC_GENRES,
  LYRIC_LANGUAGES,
  LYRIC_MOODS,
  PROMPT_INSTRUMENTS,
  PROMPT_TEMPOS,
  PROMPT_VOCAL_STYLES,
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
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    raw.mode === "prompt" ||
    raw.mode === "full"
      ? raw.mode
      : "full";

  const instruments = Array.isArray(raw.instruments)
    ? raw.instruments
        .filter((i): i is string => isValidOption(i, PROMPT_INSTRUMENTS))
        .slice(0, 6)
    : [];

  return {
    prompt: typeof raw.prompt === "string" ? raw.prompt.slice(0, 500) : "",
    genre,
    mood,
    key,
    bpm,
    mode,
    currentLyrics:
      typeof raw.currentLyrics === "string" ? raw.currentLyrics.slice(0, 6000) : "",
    trackId:
      typeof raw.trackId === "string" && raw.trackId.trim()
        ? raw.trackId.trim().slice(0, 64)
        : "track-default",
    displayGenre: isValidOption(raw.displayGenre, LYRIC_GENRES)
      ? raw.displayGenre
      : genre,
    displayMood: isValidOption(raw.displayMood, LYRIC_MOODS)
      ? raw.displayMood
      : mood,
    language: isValidOption(raw.language, LYRIC_LANGUAGES)
      ? raw.language
      : "English",
    instruments,
    vocalStyle: isValidOption(raw.vocalStyle, PROMPT_VOCAL_STYLES)
      ? raw.vocalStyle
      : PROMPT_VOCAL_STYLES[0],
    tempoEnergy: isValidOption(raw.tempoEnergy, PROMPT_TEMPOS)
      ? raw.tempoEnergy
      : PROMPT_TEMPOS[1],
  };
}

async function generateWithLLM(
  req: GenerateSongRequest,
  config: LLMProviderConfig,
): Promise<GenerateSongResponse | null> {
  const allowedChords = getChordPoolForKey(req.key).join(", ");
  const isPromptMode = req.mode === "prompt";
  const targetGenre = req.displayGenre || req.genre;
  const targetMood = req.displayMood || req.mood;

  const instruction = isPromptMode
    ? [
        "You are Musicify, an expert AI music prompt engineer and producer.",
        `Music Idea: ${req.prompt || "Create an evocative original track concept."}`,
        `Genre: ${targetGenre}`,
        `Mood: ${targetMood}`,
        `Instruments: ${req.instruments && req.instruments.length > 0 ? req.instruments.join(", ") : "Synthesizer, Live Drums, Bass"}`,
        `Vocal Style: ${req.vocalStyle || "Warm Pop Vocals"}`,
        `Tempo / Energy: ${req.tempoEnergy || `${req.bpm} BPM`}`,
        `Musical Key: ${req.key}`,
        `Return strict JSON with keys: "prompt" (string, a rich 35-55 word detailed music-generation prompt ready to paste into an AI music generator like Suno or Udio, describing instrumentation, vocal texture, groove, mix atmosphere, and dynamics), "title" (string, 2-4 words), "chords" (array of 4 chord symbols chosen from: ${allowedChords}), and "bpm" (number between 65 and 165).`,
      ].join("\n")
    : [
        "You are Musicify, a songwriter and music producer.",
        `Task mode: ${req.mode}.`,
        `Language: ${req.language || "English"}. Write all lyrics in ${req.language || "English"} (keep section tags like [Intro], [Verse 1], [Chorus], [Bridge], [Outro] in English).`,
        `Genre: ${targetGenre}, Mood: ${targetMood}, Key: ${req.key}, Target BPM: ${req.bpm}.`,
        `Song Topic / Idea: ${req.prompt || "Create an evocative original song."}`,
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
    prompt: string;
    lyrics: string;
    chords: string[];
    bpm: number;
  }>;

  if (isPromptMode) {
    if (!parsed.prompt || typeof parsed.prompt !== "string") return null;
  } else if (!parsed.lyrics || typeof parsed.lyrics !== "string") {
    return null;
  }

  const pool = getChordPoolForKey(req.key);
  const validChords =
    Array.isArray(parsed.chords) && parsed.chords.length === 4
      ? parsed.chords.map((c, idx) => (pool.includes(c) ? c : pool[idx % pool.length]))
      : [pool[0], pool[1], pool[2], pool[3]];

  const bpm =
    typeof parsed.bpm === "number"
      ? Math.max(60, Math.min(180, Math.round(parsed.bpm)))
      : req.bpm;

  const generatedPrompt =
    typeof parsed.prompt === "string" && parsed.prompt.trim()
      ? parsed.prompt.trim()
      : req.prompt;
  const generatedLyrics =
    typeof parsed.lyrics === "string" ? parsed.lyrics.trim() : req.currentLyrics ?? "";

  return {
    title:
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : "Untitled AI Track",
    prompt: generatedPrompt,
    lyrics: generatedLyrics,
    chords: validChords,
    bpm,
    key: req.key,
    melodySteps: generateMelodySteps(
      req.key,
      req.mood,
      req.genre,
      (generatedLyrics || generatedPrompt).length,
    ),
    drumPattern: getDefaultDrums(req.genre),
    source: "openai",
  };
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

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured on the server." },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in to generate AI lyrics or music prompts." },
      { status: 401 },
    );
  }

  const sanitized = sanitizeRequest(body);
  const kind = sanitized.mode === "prompt" ? "prompt" : "lyrics";
  const cost = kind === "prompt" ? CREDIT_COSTS.prompt : CREDIT_COSTS.lyrics;

  // Read current credit balance
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("credits")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json(
      { error: "Could not verify your credit balance." },
      { status: 500 },
    );
  }

  const currentCredits = typeof profile?.credits === "number" ? profile.credits : 0;

  if (currentCredits < cost) {
    return NextResponse.json(
      {
        error: `Insufficient credits. This action costs ${cost} credits, and you have ${currentCredits}.`,
        code: "INSUFFICIENT_CREDITS",
        creditsRemaining: currentCredits,
      },
      { status: 402 },
    );
  }

  const config = getLLMConfig();
  if (!config) {
    return NextResponse.json(
      {
        error: "AI provider is not configured. Your credits were not deducted.",
        creditsRemaining: currentCredits,
      },
      { status: 503 },
    );
  }

  // Run AI generation BEFORE deducting credits so failed requests never consume credits
  let llmResult: GenerateSongResponse | null = null;
  try {
    llmResult = await generateWithLLM(sanitized, config);
  } catch {
    llmResult = null;
  }

  if (!llmResult) {
    return NextResponse.json(
      {
        error: "AI generation failed. Your credits were not deducted.",
        creditsRemaining: currentCredits,
      },
      { status: 502 },
    );
  }

  // Deduct credits atomically only after successful generation
  const { data: updatedCredits, error: deductError } = await supabase.rpc(
    "deduct_user_credits",
    {
      p_user_id: user.id,
      p_amount: cost,
    },
  );

  if (
    deductError ||
    typeof updatedCredits !== "number" ||
    updatedCredits < 0
  ) {
    return NextResponse.json(
      {
        error: "Could not deduct credits (insufficient balance).",
        creditsRemaining: currentCredits,
      },
      { status: 402 },
    );
  }

  // Store generated lyrics and/or prompt in Supabase
  await supabase.from("generations").insert({
    user_id: user.id,
    track_id: sanitized.trackId ?? "track-default",
    kind,
    title: llmResult.title,
    prompt: llmResult.prompt,
    lyrics: kind === "lyrics" ? llmResult.lyrics : null,
    genre: sanitized.displayGenre ?? sanitized.genre,
    mood: sanitized.displayMood ?? sanitized.mood,
    musical_key: sanitized.key,
    bpm: llmResult.bpm,
    credits_used: cost,
  });

  return NextResponse.json({
    ...llmResult,
    creditsRemaining: updatedCredits,
    creditsUsed: cost,
  });
}
