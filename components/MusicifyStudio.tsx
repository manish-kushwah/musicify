"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  extractSingableLines,
  MusicifyAudioEngine,
  renderSongToWavBlob,
  speakLyricLine,
  stopLyricSpeech,
} from "@/lib/audio-engine";
import {
  generateRandomTrackId,
  useAuthUser,
  useUpdateCredits,
} from "@/lib/auth";
import {
  analyzeLyrics,
  CREDIT_COSTS,
  LYRIC_GENRES,
  LYRIC_LANGUAGES,
  LYRIC_MOODS,
  PROMPT_INSTRUMENTS,
  PROMPT_TEMPOS,
  PROMPT_VOCAL_STYLES,
  type GenerateSongResponse,
  type GenerationMode,
} from "@/lib/lyrics-engine";
import {
  createDefaultMixer,
  generateChordsForContext,
  generateMelodySteps,
  GENRES,
  getChordPoolForKey,
  getDefaultBpm,
  getDefaultDrums,
  MOODS,
  STARTER_SONGS,
  type DrumLane,
  type Genre,
  type Mood,
  type MusicalKey,
  type SongProject,
  type TrackChannel,
} from "@/lib/music-theory";
import { AuthModal } from "./AuthModal";
import { ConfirmDialog } from "./ConfirmDialog";
import { SiteHeader } from "./SiteHeader";
import { VisualizerCanvas } from "./VisualizerCanvas";

const STORAGE_KEY = "musicify.studio.songs.v1";

let cachedRawSongs: string | null = null;
let cachedSongsSnapshot: SongProject[] = STARTER_SONGS;
const songStoreListeners = new Set<() => void>();

function getServerSongsSnapshot(): SongProject[] {
  return STARTER_SONGS;
}

function getClientSongsSnapshot(): SongProject[] {
  if (typeof window === "undefined") return STARTER_SONGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawSongs) return cachedSongsSnapshot;
    cachedRawSongs = raw;
    if (raw) {
      const parsed = JSON.parse(raw) as SongProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedSongsSnapshot = parsed;
        return cachedSongsSnapshot;
      }
    }
  } catch {
    // Ignore storage access or parse errors
  }
  cachedSongsSnapshot = STARTER_SONGS;
  return cachedSongsSnapshot;
}

function subscribeSongsStore(listener: () => void): () => void {
  songStoreListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    songStoreListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function commitSongsStore(updater: (prev: SongProject[]) => SongProject[]): void {
  const prev = getClientSongsSnapshot();
  const next = updater(prev);
  try {
    const raw = JSON.stringify(next);
    cachedRawSongs = raw;
    cachedSongsSnapshot = next;
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    cachedSongsSnapshot = next;
  }
  for (const listener of songStoreListeners) {
    listener();
  }
}

const SECTION_TAGS: Array<{ tag: string; color: string }> = [
  { tag: "[Intro]", color: "#4DADF7" },
  { tag: "[Verse]", color: "#7752BE" },
  { tag: "[Pre-Chorus]", color: "#FAB005" },
  { tag: "[Chorus]", color: "#F03E3D" },
  { tag: "[Bridge]", color: "#20C997" },
  { tag: "[Outro]", color: "#FF9900" },
];

const DRUM_LANES: Array<{ id: DrumLane; label: string; color: string }> = [
  { id: "kick", label: "Kick", color: "#F03E3D" },
  { id: "snare", label: "Snare", color: "#FAB005" },
  { id: "hat", label: "Hi-Hat", color: "#4DADF7" },
  { id: "clap", label: "Clap", color: "#7752BE" },
];

const MIX_CHANNELS: Array<{ id: TrackChannel; label: string; color: string }> = [
  { id: "drums", label: "Drums", color: "#F03E3D" },
  { id: "bass", label: "Bass", color: "#7752BE" },
  { id: "chords", label: "Chords", color: "#4DADF7" },
  { id: "lead", label: "Lead", color: "#20C997" },
];

const CHORD_CARD_COLORS = ["#4DADF7", "#7752BE", "#F03E3D", "#20C997"];

interface SavedGenerationItem {
  id: string;
  track_id: string;
  kind: "lyrics" | "prompt";
  title: string | null;
  prompt: string;
  lyrics: string | null;
  genre: string;
  mood: string;
  musical_key: string;
  bpm: number;
  credits_used: number;
  created_at: string;
}

const LYRIC_SUB_MODES: Array<{ id: GenerationMode; label: string }> = [
  { id: "verse", label: "+ Add Verse" },
  { id: "chorus", label: "Rewrite Chorus" },
  { id: "polish", label: "Polish Lines" },
];

function mapToStudioGenre(genre: string): Genre {
  if ((GENRES as readonly string[]).includes(genre)) return genre as Genre;
  if (genre === "Pop" || genre === "EDM") return "Indie Pop";
  if (genre === "Rap" || genre === "R&B") return "Trap Beat";
  if (genre === "Rock") return "Synthwave";
  return "Indie Pop";
}

function mapToStudioMood(mood: string): Mood {
  if ((MOODS as readonly string[]).includes(mood)) return mood as Mood;
  if (mood === "Happy") return "Euphoric";
  if (mood === "Sad") return "Melancholic";
  if (mood === "Romantic") return "Intimate";
  return "Euphoric";
}

function createBlankSong(customId?: string): SongProject {
  const genre: Genre = "Indie Pop";
  const mood: Mood = "Euphoric";
  const key: MusicalKey = "G Major";
  return {
    id: customId ?? generateRandomTrackId(),
    title: "Untitled Track",
    prompt: "",
    genre,
    mood,
    key,
    bpm: getDefaultBpm(genre),
    lyrics: "[Verse 1]\nWrite your opening lines here...\n\n[Chorus]\n",
    chords: generateChordsForContext(key, mood),
    melodySteps: generateMelodySteps(key, mood, genre, Date.now() % 17),
    drumPattern: getDefaultDrums(genre),
    mixer: createDefaultMixer(),
    updatedAt: new Date().toISOString(),
  };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function rangeProgressStyle(
  value: number,
  min: number,
  max: number,
  accentColor?: string,
): CSSProperties {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return {
    "--progress": `${pct}%`,
    ...(accentColor ? { accentColor } : {}),
  } as CSSProperties;
}

export function MusicifyStudio({ trackId }: { trackId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user } = useAuthUser();
  const updateCredits = useUpdateCredits();
  const songs = useSyncExternalStore(
    subscribeSongsStore,
    getClientSongsSnapshot,
    getServerSongsSnapshot,
  );

  // Ensure a new /create-music/track-x route initializes its own track in storage
  useEffect(() => {
    if (!trackId) return;
    const exists = getClientSongsSnapshot().some((s) => s.id === trackId);
    if (!exists) {
      const created = createBlankSong(trackId);
      commitSongsStore((prev) =>
        prev.some((s) => s.id === trackId) ? prev : [created, ...prev],
      );
    }
  }, [trackId]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [hearLyrics, setHearLyrics] = useState(true);
  const [activeLyricLine, setActiveLyricLine] = useState<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [masterVolume, setMasterVolume] = useState<number>(82);

  const [statusMessage, setStatusMessage] = useState<{
    kind: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);

  // Mobile/Tablet tab switcher (< lg); desktop shows both side by side
  const [mobileGeneratorTab, setMobileGeneratorTab] = useState<"lyrics" | "prompt">("lyrics");

  // Feature 1: Lyric Generator state
  const [lyricTopic, setLyricTopic] = useState("");
  const [lyricGenre, setLyricGenre] = useState<string>("Pop");
  const [lyricMood, setLyricMood] = useState<string>("Happy");
  const [lyricLanguage, setLyricLanguage] = useState<string>("English");

  // Feature 2: Music Prompt Generator state
  const [promptIdea, setPromptIdea] = useState("");
  const [promptGenre, setPromptGenre] = useState<string>("Pop");
  const [promptMood, setPromptMood] = useState<string>("Energetic");
  const [promptInstruments, setPromptInstruments] = useState<string[]>([
    "Synthesizer",
    "Live Drums",
  ]);
  const [promptVocalStyle, setPromptVocalStyle] = useState<string>(
    PROMPT_VOCAL_STYLES[0],
  );
  const [promptTempo, setPromptTempo] = useState<string>(PROMPT_TEMPOS[1]);
  const [generatedMusicPrompt, setGeneratedMusicPrompt] = useState<string>("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const engineRef = useRef<MusicifyAudioEngine | null>(null);
  const lyricsTextareaRef = useRef<HTMLTextAreaElement>(null);
  const hearLyricsRef = useRef(hearLyrics);
  const masterVolumeRef = useRef(masterVolume);
  const lyricLineIndexRef = useRef(0);

  const activeSong = useMemo(
    () =>
      (trackId ? songs.find((s) => s.id === trackId) : undefined) ?? songs[0],
    [songs, trackId],
  );
  const activeSongRef = useRef(activeSong);

  useEffect(() => {
    hearLyricsRef.current = hearLyrics;
    if (!hearLyrics) {
      stopLyricSpeech();
    }
  }, [hearLyrics]);

  useEffect(() => {
    masterVolumeRef.current = masterVolume;
  }, [masterVolume]);

  useEffect(() => {
    activeSongRef.current = activeSong;
  }, [activeSong]);

  const lyricStats = useMemo(
    () => analyzeLyrics(activeSong.lyrics),
    [activeSong.lyrics],
  );

  const chordPool = useMemo(
    () => getChordPoolForKey(activeSong.key),
    [activeSong.key],
  );

  const { data: llmStatus } = useQuery({
    queryKey: ["llm-status"],
    queryFn: async () => {
      const res = await fetch("/api/generate");
      if (!res.ok) return { openaiConfigured: false };
      return (await res.json()) as { openaiConfigured?: boolean };
    },
    staleTime: 5 * 60 * 1000,
  });
  const openaiConfigured = llmStatus?.openaiConfigured ?? null;

  const { data: generationsData } = useQuery({
    queryKey: ["generations", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await fetch("/api/generations");
      if (!res.ok) {
        return { credits: null as number | null, generations: [] as SavedGenerationItem[] };
      }
      const data = (await res.json()) as {
        credits?: number | null;
        generations?: SavedGenerationItem[];
      };
      if (typeof data.credits === "number") {
        updateCredits(data.credits);
      }
      return {
        credits: data.credits ?? null,
        generations: Array.isArray(data.generations) ? data.generations : [],
      };
    },
  });
  const savedGenerations = generationsData?.generations ?? [];

  useEffect(() => {
    const engine = new MusicifyAudioEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateSong(activeSong);
  }, [activeSong]);

  useEffect(() => {
    engineRef.current?.setMasterVolume(masterVolume / 100);
  }, [masterVolume]);

  const updateActiveSong = useCallback(
    (updater: (song: SongProject) => SongProject) => {
      commitSongsStore((prev) =>
        prev.map((s) =>
          s.id === activeSong.id
            ? { ...updater(s), updatedAt: new Date().toISOString() }
            : s,
        ),
      );
    },
    [activeSong.id],
  );

  const handleTogglePlay = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop(false);
      stopLyricSpeech();
      setActiveLyricLine(null);
      setIsPlaying(false);
      return;
    }

    lyricLineIndexRef.current = 0;
    await engine.start(activeSong, (step, bar) => {
      setCurrentStep(step);
      setCurrentBar(bar);

      if (step === 0 && hearLyricsRef.current) {
        const songNow = activeSongRef.current;
        const lines = extractSingableLines(songNow.lyrics);
        if (lines.length > 0) {
          const line = lines[lyricLineIndexRef.current % lines.length];
          lyricLineIndexRef.current += 1;
          setActiveLyricLine(line);
          speakLyricLine(
            line,
            songNow.mood,
            songNow.bpm,
            masterVolumeRef.current / 100,
          );
        }
      }
    });
    setAnalyser(engine.getAnalyser());
    setIsPlaying(true);
  };

  const handleStop = () => {
    engineRef.current?.stop(true);
    stopLyricSpeech();
    setActiveLyricLine(null);
    setIsPlaying(false);
    setCurrentStep(0);
    setCurrentBar(0);
  };

  const generateMutation = useMutation({
    mutationFn: async (mode: GenerationMode) => {
      const isPromptMode = mode === "prompt";
      const chosenGenre = isPromptMode ? promptGenre : lyricGenre;
      const chosenMood = isPromptMode ? promptMood : lyricMood;
      const studioGenre = mapToStudioGenre(chosenGenre);
      const studioMood = mapToStudioMood(chosenMood);

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: isPromptMode ? promptIdea : lyricTopic,
          genre: studioGenre,
          mood: studioMood,
          key: activeSong.key,
          bpm: activeSong.bpm,
          mode,
          currentLyrics: activeSong.lyrics,
          trackId: activeSong.id,
          displayGenre: chosenGenre,
          displayMood: chosenMood,
          language: lyricLanguage,
          instruments: promptInstruments,
          vocalStyle: promptVocalStyle,
          tempoEnergy: promptTempo,
        }),
      });

      const payload = (await response.json()) as GenerateSongResponse & {
        error?: string;
        creditsRemaining?: number;
      };

      if (typeof payload.creditsRemaining === "number") {
        updateCredits(payload.creditsRemaining);
      }

      if (!response.ok) {
        throw new Error(
          payload.error || "AI generation failed. Your credits were not deducted.",
        );
      }

      return { mode, payload, studioGenre, studioMood };
    },
    onSuccess: ({ mode, payload, studioGenre, studioMood }) => {
      if (mode === "prompt") {
        setGeneratedMusicPrompt(payload.prompt);
        setCopiedPrompt(false);
        updateActiveSong((song) => ({
          ...song,
          title: payload.title || song.title,
          prompt: payload.prompt,
          genre: studioGenre,
          mood: studioMood,
          chords: payload.chords,
          bpm: payload.bpm,
          melodySteps: payload.melodySteps,
          drumPattern: payload.drumPattern,
        }));
      } else {
        updateActiveSong((song) => ({
          ...song,
          title: mode === "full" ? payload.title : song.title,
          genre: studioGenre,
          mood: studioMood,
          lyrics: payload.lyrics,
          chords: mode === "full" ? payload.chords : song.chords,
          bpm: mode === "full" ? payload.bpm : song.bpm,
          melodySteps: mode === "full" ? payload.melodySteps : song.melodySteps,
          drumPattern: mode === "full" ? payload.drumPattern : song.drumPattern,
        }));
      }

      void queryClient.invalidateQueries({ queryKey: ["generations"] });

      setStatusMessage({
        kind: "success",
        text:
          mode === "prompt"
            ? `Music prompt generated (-2 credits · ${payload.creditsRemaining ?? user?.credits ?? 0} left).`
            : `Lyrics generated & saved (-5 credits · ${payload.creditsRemaining ?? user?.credits ?? 0} left).`,
      });
    },
    onError: (err) => {
      setStatusMessage({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "AI generation failed. Your credits were not deducted.",
      });
    },
  });

  const isGenerating = generateMutation.isPending;

  const handleGenerateAI = (mode: GenerationMode) => {
    if (!user) {
      setAuthPromptOpen(true);
      setStatusMessage({
        kind: "info",
        text: "Sign in or sign up (10 free credits) to generate with AI.",
      });
      return;
    }

    const requiredCredits =
      mode === "prompt" ? CREDIT_COSTS.prompt : CREDIT_COSTS.lyrics;

    if (user.credits < requiredCredits) {
      setStatusMessage({
        kind: "error",
        text: `Not enough credits. This action costs ${requiredCredits} credits, and you have ${user.credits}.`,
      });
      return;
    }

    setStatusMessage(null);
    generateMutation.mutate(mode);
  };

  const handleComposeBeat = () => {
    const seed = Math.floor(Math.random() * 100);
    updateActiveSong((song) => ({
      ...song,
      chords: generateChordsForContext(song.key, song.mood),
      melodySteps: generateMelodySteps(song.key, song.mood, song.genre, seed),
      drumPattern: getDefaultDrums(song.genre),
    }));
    setStatusMessage({
      kind: "info",
      text: `Composed a fresh ${activeSong.genre} beat & melody in ${activeSong.key}.`,
    });
  };

  const handleInsertSection = (tag: string) => {
    const textarea = lyricsTextareaRef.current;
    const snippet = `\n\n${tag}\n`;
    if (!textarea) {
      updateActiveSong((s) => ({ ...s, lyrics: `${s.lyrics.trimEnd()}${snippet}` }));
      return;
    }

    const start = textarea.selectionStart ?? activeSong.lyrics.length;
    const end = textarea.selectionEnd ?? activeSong.lyrics.length;
    const nextLyrics =
      activeSong.lyrics.slice(0, start) + snippet + activeSong.lyrics.slice(end);
    updateActiveSong((s) => ({ ...s, lyrics: nextLyrics }));

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + snippet.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleToggleDrumStep = (lane: DrumLane, step: number) => {
    updateActiveSong((song) => ({
      ...song,
      drumPattern: {
        ...song.drumPattern,
        [lane]: song.drumPattern[lane].map((val, idx) =>
          idx === step ? !val : val,
        ),
      },
    }));
  };

  const handleCycleChord = (barIndex: number) => {
    updateActiveSong((song) => {
      const current = song.chords[barIndex];
      const currentIdx = chordPool.indexOf(current);
      const nextChord = chordPool[(currentIdx + 1) % chordPool.length];
      return {
        ...song,
        chords: song.chords.map((c, idx) => (idx === barIndex ? nextChord : c)),
      };
    });
  };

  const handleChannelChange = (
    channel: TrackChannel,
    patch: Partial<SongProject["mixer"][TrackChannel]>,
  ) => {
    updateActiveSong((song) => ({
      ...song,
      mixer: {
        ...song.mixer,
        [channel]: { ...song.mixer[channel], ...patch },
      },
    }));
  };

  const handleNewSong = () => {
    handleStop();
    const newId = generateRandomTrackId();
    const blank = createBlankSong(newId);
    commitSongsStore((prev) => [blank, ...prev]);
    router.push(`/create-music/${newId}`);
  };

  const handleConfirmDelete = () => {
    setDeleteDialogOpen(false);
    handleStop();
    let nextId = "";
    commitSongsStore((prev) => {
      const remaining = prev.filter((s) => s.id !== activeSong.id);
      if (remaining.length === 0) {
        const fresh = createBlankSong(generateRandomTrackId());
        nextId = fresh.id;
        return [fresh];
      }
      nextId = remaining[0].id;
      return remaining;
    });
    if (nextId) {
      router.push(`/create-music/${nextId}`);
    }
  };

  const handleExportLyrics = () => {
    const content = [
      `# ${activeSong.title}`,
      `Genre: ${activeSong.genre} | Mood: ${activeSong.mood} | Key: ${activeSong.key} | BPM: ${activeSong.bpm}`,
      `Chords: ${activeSong.chords.join(" - ")}`,
      "",
      activeSong.lyrics,
    ].join("\n");
    const slug =
      activeSong.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "musicify";
    downloadBlob(
      new Blob([content], { type: "text/plain;charset=utf-8" }),
      `${slug}-lyrics.txt`,
    );
  };

  const exportWavMutation = useMutation({
    mutationFn: async () => {
      const wavBlob = await renderSongToWavBlob(activeSong, 4);
      const slug =
        activeSong.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "musicify";
      downloadBlob(wavBlob, `${slug}.wav`);
      return slug;
    },
    onSuccess: (slug) => {
      setStatusMessage({
        kind: "success",
        text: `Exported 4-bar mix as ${slug}.wav.`,
      });
    },
    onError: () => {
      setStatusMessage({
        kind: "error",
        text: "WAV export failed in this browser context.",
      });
    },
  });

  const isExportingWav = exportWavMutation.isPending;

  const handleExportWav = () => {
    exportWavMutation.mutate();
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] text-[var(--text-primary)]">
      <SiteHeader />

      {/* Smooth Peach Track Toolbar */}
      <div className="bg-[var(--surface-peach)] py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="song-library-select">
              Select saved song
            </label>
            <select
              id="song-library-select"
              value={activeSong.id}
              onChange={(e) => {
                handleStop();
                router.push(`/create-music/${e.target.value}`);
              }}
              className="soft-input max-w-full rounded-xl bg-[var(--surface-panel)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] shadow-xs sm:max-w-xs"
            >
              {songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.genre})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNewSong}
              className="rounded-xl bg-[var(--surface-panel)] px-3.5 py-2 text-sm font-semibold shadow-xs transition hover:bg-[var(--surface-hover)]"
            >
              + New Track
            </button>

            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="rounded-xl bg-[var(--surface-panel)] px-3.5 py-2 text-sm font-semibold text-[var(--danger-text)] shadow-xs transition hover:bg-[var(--surface-hover)]"
            >
              Delete
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-panel)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-primary)] shadow-xs">
                <span aria-hidden="true" className="text-[var(--brand-amber)]">
                  ✦
                </span>
                <span>{user.credits} credits</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setAuthPromptOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-amber)] shadow-xs transition hover:bg-[var(--surface-hover)]"
              >
                Sign in · 10 free credits
              </button>
            )}

            <span className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] shadow-xs">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{
                  background: openaiConfigured ? "#20C997" : "#FAB005",
                }}
              />
              {openaiConfigured ? "Groq AI Ready" : "AI Provider Needed"}
            </span>

            <button
              type="button"
              onClick={handleExportLyrics}
              className="rounded-xl bg-[var(--surface-panel)] px-3.5 py-2 text-sm font-semibold shadow-xs transition hover:bg-[var(--surface-hover)]"
            >
              Export Lyrics
            </button>

            <button
              type="button"
              onClick={handleExportWav}
              disabled={isExportingWav}
              className="btn-amber rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-60"
            >
              {isExportingWav ? "Rendering WAV..." : "Export .WAV"}
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-6 sm:px-8">
        {/* Mobile / Tablet Tabs for the 2 Separate Generators */}
        <div
          role="tablist"
          aria-label="AI Generators"
          className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-inset)] p-1.5 lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileGeneratorTab === "lyrics"}
            onClick={() => setMobileGeneratorTab("lyrics")}
            className={`rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
              mobileGeneratorTab === "lyrics"
                ? "bg-[var(--surface-panel)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            ♪ Lyric Generator · 5 cr
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileGeneratorTab === "prompt"}
            onClick={() => setMobileGeneratorTab("prompt")}
            className={`rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
              mobileGeneratorTab === "prompt"
                ? "bg-[var(--surface-panel)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            ✦ Music Prompt · 2 cr
          </button>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <p
            role="status"
            className="inline-flex items-center gap-2 self-start rounded-full bg-[var(--surface-peach)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <span aria-hidden="true">
              {statusMessage.kind === "error"
                ? "⚠"
                : statusMessage.kind === "success"
                  ? "✓"
                  : "ℹ"}
            </span>
            <span>{statusMessage.text}</span>
          </p>
        )}

        {/* Feature 1 (Lyric Generator) & Feature 2 (Music Prompt Generator) — Side by Side on Laptops */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Feature 1: Lyric Generator */}
          <section
            aria-label="Lyric Generator"
            className={`soft-card flex flex-col justify-between rounded-3xl p-5 sm:p-6 ${
              mobileGeneratorTab === "lyrics" ? "block" : "hidden lg:flex"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight">
                    Lyric Generator
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Write full lyrics from a topic, genre, mood, and language
                  </p>
                </div>
                <span className="rounded-full bg-[var(--surface-peach)] px-3 py-1 text-xs font-bold text-[var(--brand-amber)]">
                  5 credits
                </span>
              </div>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="lyric-topic"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Song Topic or Idea
                  </label>
                  <input
                    id="lyric-topic"
                    type="text"
                    value={lyricTopic}
                    onChange={(e) => setLyricTopic(e.target.value)}
                    placeholder="e.g. Driving past neon billboards after midnight rain..."
                    className="soft-input w-full rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="lyric-genre"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Music Genre
                    </label>
                    <select
                      id="lyric-genre"
                      value={lyricGenre}
                      onChange={(e) => setLyricGenre(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {LYRIC_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="lyric-mood"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Mood
                    </label>
                    <select
                      id="lyric-mood"
                      value={lyricMood}
                      onChange={(e) => setLyricMood(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {LYRIC_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="lyric-language"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Language
                    </label>
                    <select
                      id="lyric-language"
                      value={lyricLanguage}
                      onChange={(e) => setLyricLanguage(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {LYRIC_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  isGenerating ||
                  Boolean(user && user.credits < CREDIT_COSTS.lyrics)
                }
                onClick={() => handleGenerateAI("full")}
                className="btn-amber rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                {isGenerating && generateMutation.variables === "full"
                  ? "Generating Lyrics..."
                  : "Generate Lyrics · 5 cr"}
              </button>

              {LYRIC_SUB_MODES.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  disabled={
                    isGenerating ||
                    Boolean(user && user.credits < CREDIT_COSTS.lyrics)
                  }
                  onClick={() => handleGenerateAI(sub.id)}
                  className="rounded-xl bg-[var(--surface-inset)] px-3.5 py-2.5 text-xs font-semibold transition hover:bg-[var(--surface-hover)] disabled:opacity-50"
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </section>

          {/* Feature 2: Music Prompt Generator */}
          <section
            aria-label="Music Prompt Generator"
            className={`soft-card flex flex-col justify-between rounded-3xl p-5 sm:p-6 ${
              mobileGeneratorTab === "prompt" ? "block" : "hidden lg:flex"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight">
                    Music Prompt Generator
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Build a detailed AI music prompt for Suno, Udio &amp; beat engines
                  </p>
                </div>
                <span className="rounded-full bg-[var(--surface-peach)] px-3 py-1 text-xs font-bold text-[#7752BE]">
                  2 credits
                </span>
              </div>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="music-idea"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Music Idea
                  </label>
                  <input
                    id="music-idea"
                    type="text"
                    value={promptIdea}
                    onChange={(e) => setPromptIdea(e.target.value)}
                    placeholder="e.g. Dreamy rooftop sunset groove with warm analog chords..."
                    className="soft-input w-full rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prompt-genre"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Genre
                    </label>
                    <select
                      id="prompt-genre"
                      value={promptGenre}
                      onChange={(e) => setPromptGenre(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {LYRIC_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prompt-mood"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Mood
                    </label>
                    <select
                      id="prompt-mood"
                      value={promptMood}
                      onChange={(e) => setPromptMood(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {LYRIC_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prompt-vocal"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Vocal Style
                    </label>
                    <select
                      id="prompt-vocal"
                      value={promptVocalStyle}
                      onChange={(e) => setPromptVocalStyle(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {PROMPT_VOCAL_STYLES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prompt-tempo"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Tempo or Energy
                    </label>
                    <select
                      id="prompt-tempo"
                      value={promptTempo}
                      onChange={(e) => setPromptTempo(e.target.value)}
                      className="soft-input w-full rounded-xl px-3 py-2.5 text-sm font-medium"
                    >
                      {PROMPT_TEMPOS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Instruments
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PROMPT_INSTRUMENTS.map((inst) => {
                      const selected = promptInstruments.includes(inst);
                      return (
                        <button
                          key={inst}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setPromptInstruments((prev) =>
                              prev.includes(inst)
                                ? prev.filter((item) => item !== inst)
                                : [...prev, inst],
                            )
                          }
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                            selected
                              ? "bg-[#7752BE] text-white shadow-xs"
                              : "bg-[var(--surface-inset)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                          }`}
                        >
                          {inst}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {generatedMusicPrompt && (
                <div className="mt-4 rounded-2xl bg-[var(--surface-inset)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Generated AI Music Prompt
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(generatedMusicPrompt);
                        setCopiedPrompt(true);
                      }}
                      className="rounded-lg bg-[var(--surface-panel)] px-2.5 py-1 text-[11px] font-semibold shadow-xs transition hover:bg-[var(--surface-hover)]"
                    >
                      {copiedPrompt ? "Copied ✓" : "Copy Prompt"}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs leading-6 text-[var(--text-primary)]">
                    {generatedMusicPrompt}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={
                  isGenerating ||
                  Boolean(user && user.credits < CREDIT_COSTS.prompt)
                }
                onClick={() => handleGenerateAI("prompt")}
                className="rounded-xl bg-[#7752BE] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
              >
                {isGenerating && generateMutation.variables === "prompt"
                  ? "Generating Prompt..."
                  : "Generate Prompt · 2 cr"}
              </button>
            </div>
          </section>
        </div>

        {/* Two-Pane Workspace */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left Pane: Lyrics Editor */}
          <section className="soft-card flex flex-col rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
              <div className="min-w-[12rem] flex-1">
                <label htmlFor="song-title" className="sr-only">
                  Song title
                </label>
                <input
                  id="song-title"
                  type="text"
                  value={activeSong.title}
                  onChange={(e) =>
                    updateActiveSong((s) => ({ ...s, title: e.target.value }))
                  }
                  className="font-display w-full rounded-xl bg-transparent px-2 py-1 text-2xl font-bold tracking-tight transition hover:bg-[var(--surface-inset)] focus:bg-[var(--surface-inset)]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <span className="rounded-full bg-[var(--surface-inset)] px-2.5 py-1">
                  {lyricStats.sections} sections
                </span>
                <span className="rounded-full bg-[var(--surface-inset)] px-2.5 py-1">
                  {lyricStats.lines} lines
                </span>
                <span className="rounded-full bg-[var(--surface-inset)] px-2.5 py-1">
                  {lyricStats.words} words
                </span>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">
                Insert:
              </span>
              {SECTION_TAGS.map(({ tag, color }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleInsertSection(tag)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-inset)] px-3 py-1 font-mono text-xs font-medium transition hover:bg-[var(--surface-hover)]"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ background: color }}
                  />
                  <span>{tag}</span>
                </button>
              ))}
            </div>

            <label htmlFor="lyrics-editor" className="sr-only">
              Song lyrics editor
            </label>
            <textarea
              id="lyrics-editor"
              ref={lyricsTextareaRef}
              value={activeSong.lyrics}
              onChange={(e) =>
                updateActiveSong((s) => ({ ...s, lyrics: e.target.value }))
              }
              rows={18}
              spellCheck
              placeholder="Write your lyrics here or generate them with AI above..."
              className="soft-input mt-4 min-h-[16rem] w-full flex-1 resize-y rounded-2xl p-4 font-mono text-sm leading-7 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:min-h-[22rem] lg:min-h-[24rem]"
            />
          </section>

          {/* Right Pane: Beat & Music Studio */}
          <section className="soft-card flex flex-col gap-5 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="btn-amber inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold"
                >
                  <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
                  <span>{isPlaying ? "Pause" : "Play Beat"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStop}
                  className="rounded-xl bg-[var(--surface-inset)] px-3.5 py-2 text-sm font-semibold transition hover:bg-[var(--surface-hover)]"
                >
                  <span aria-hidden="true">■ </span>Stop
                </button>

                <span className="rounded-full bg-[var(--surface-peach)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-muted)]">
                  Bar {currentBar + 1}/4 · Step {currentStep + 1}/16
                </span>
              </div>

              <button
                type="button"
                aria-pressed={hearLyrics}
                onClick={() => {
                  setHearLyrics((prev) => {
                    if (prev) setActiveLyricLine(null);
                    return !prev;
                  });
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  hearLyrics
                    ? "bg-[#7752BE] text-white shadow-xs"
                    : "bg-[var(--surface-inset)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                {hearLyrics ? "♪ Hear Lyrics: On" : "♪ Hear Lyrics: Off"}
              </button>

              <button
                type="button"
                onClick={handleComposeBeat}
                className="rounded-xl bg-[var(--surface-inset)] px-3.5 py-2 text-xs font-semibold transition hover:bg-[var(--surface-hover)]"
              >
                ↻ AI Compose Beat
              </button>
            </div>

            {isPlaying && activeLyricLine && (
              <p
                role="status"
                className="rounded-2xl bg-[var(--surface-peach)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <span className="mr-2 text-[#7752BE]">♪ Singing:</span>
                <span className="font-sora-serif text-sm italic">
                  &ldquo;{activeLyricLine}&rdquo;
                </span>
              </p>
            )}

            <VisualizerCanvas
              analyser={analyser}
              isPlaying={isPlaying}
              bpm={activeSong.bpm}
            />

            {/* Tempo & Master Volume */}
            <div className="grid gap-4 rounded-2xl bg-[var(--surface-inset)] p-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                  <label htmlFor="bpm-slider">Tempo</label>
                  <span className="font-mono text-[var(--text-muted)]">
                    {activeSong.bpm} BPM
                  </span>
                </div>
                <input
                  id="bpm-slider"
                  type="range"
                  min={60}
                  max={170}
                  value={activeSong.bpm}
                  style={rangeProgressStyle(
                    activeSong.bpm,
                    60,
                    170,
                    "#4DADF7",
                  )}
                  onChange={(e) =>
                    updateActiveSong((s) => ({
                      ...s,
                      bpm: Number(e.target.value),
                    }))
                  }
                  className="w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                  <label htmlFor="master-vol-slider">Master Volume</label>
                  <span className="font-mono text-[var(--text-muted)]">
                    {masterVolume}%
                  </span>
                </div>
                <input
                  id="master-vol-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={masterVolume}
                  style={rangeProgressStyle(
                    masterVolume,
                    0,
                    100,
                    "#FF9900",
                  )}
                  onChange={(e) => setMasterVolume(Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>

            {/* 4-Bar Chord Progression */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Chord Progression (click a bar to cycle)
                </h2>
                <span className="font-sora-serif text-base italic text-[var(--text-muted)]">
                  in {activeSong.key}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {activeSong.chords.map((chord, barIdx) => {
                  const isBarActive = isPlaying && currentBar === barIdx;
                  const barColor =
                    CHORD_CARD_COLORS[barIdx % CHORD_CARD_COLORS.length];
                  return (
                    <button
                      key={`${barIdx}-${chord}`}
                      type="button"
                      onClick={() => handleCycleChord(barIdx)}
                      aria-label={`Bar ${barIdx + 1} chord ${chord}, click to change`}
                      style={
                        isBarActive
                          ? { backgroundColor: barColor, color: "#FFFFFF" }
                          : undefined
                      }
                      className={`rounded-2xl px-3 py-3 text-center transition ${
                        isBarActive
                          ? "shadow-md"
                          : "bg-[var(--surface-inset)] hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <span
                        className={`block text-[10px] font-semibold uppercase ${
                          isBarActive ? "text-white/85" : "text-[var(--text-muted)]"
                        }`}
                      >
                        Bar {barIdx + 1}
                      </span>
                      <span className="font-display mt-0.5 block text-lg font-bold">
                        {chord}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 16-Step Drum Sequencer */}
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                16-Step Drum Sequencer
              </h2>
              <div className="space-y-2 overflow-x-auto rounded-2xl bg-[var(--surface-inset)] p-3.5">
                {DRUM_LANES.map((lane) => (
                  <div
                    key={lane.id}
                    className="grid min-w-[26rem] grid-cols-[3.75rem_1fr] items-center gap-2 sm:min-w-0 sm:grid-cols-[4.5rem_1fr]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ background: lane.color }}
                      />
                      <span>{lane.label}</span>
                    </span>
                    <div className="grid grid-cols-16 gap-1">
                      {activeSong.drumPattern[lane.id].map((active, stepIdx) => {
                        const isPlayhead = isPlaying && currentStep === stepIdx;
                        const isBeatStart = stepIdx % 4 === 0;
                        return (
                          <button
                            key={stepIdx}
                            type="button"
                            aria-pressed={active}
                            aria-label={`${lane.label} step ${stepIdx + 1}`}
                            onClick={() => handleToggleDrumStep(lane.id, stepIdx)}
                            style={
                              active ? { backgroundColor: lane.color } : undefined
                            }
                            className={`h-7 rounded-lg transition ${
                              active
                                ? "shadow-xs"
                                : isBeatStart
                                  ? "bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]"
                                  : "bg-[var(--surface-panel)]/70 hover:bg-[var(--surface-hover)]"
                            } ${
                              isPlayhead
                                ? "ring-2 ring-[var(--brand-amber)] ring-offset-1 ring-offset-[var(--surface-inset)]"
                                : ""
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4-Channel Mixer */}
            <div>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Track Mixer
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MIX_CHANNELS.map((ch) => {
                  const mix = activeSong.mixer[ch.id];
                  const pct = Math.round(mix.volume * 100);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl bg-[var(--surface-inset)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`mix-${ch.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ background: ch.color }}
                          />
                          <span>{ch.label}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-pressed={mix.muted}
                            aria-label={`Mute ${ch.label}`}
                            onClick={() =>
                              handleChannelChange(ch.id, { muted: !mix.muted })
                            }
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                              mix.muted
                                ? "bg-[var(--danger)] text-white"
                                : "bg-[var(--surface-panel)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            aria-pressed={mix.solo}
                            aria-label={`Solo ${ch.label}`}
                            onClick={() =>
                              handleChannelChange(ch.id, { solo: !mix.solo })
                            }
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                              mix.solo
                                ? "bg-[var(--brand-amber)] text-white"
                                : "bg-[var(--surface-panel)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            S
                          </button>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          id={`mix-${ch.id}`}
                          type="range"
                          min={0}
                          max={100}
                          value={pct}
                          style={rangeProgressStyle(pct, 0, 100, ch.color)}
                          onChange={(e) =>
                            handleChannelChange(ch.id, {
                              volume: Number(e.target.value) / 100,
                            })
                          }
                          className="w-full cursor-pointer"
                        />
                        <span className="w-9 text-right font-mono text-[11px] text-[var(--text-muted)]">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Saved AI Generations from Supabase */}
        {user && savedGenerations.length > 0 && (
          <section className="soft-card rounded-3xl p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold tracking-tight">
                Saved Prompts &amp; Lyrics
              </h2>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Synced with Supabase
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedGenerations.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    updateActiveSong((s) => ({
                      ...s,
                      title: item.title || s.title,
                      prompt: item.prompt || s.prompt,
                      lyrics: item.lyrics ?? s.lyrics,
                    }));
                    setStatusMessage({
                      kind: "info",
                      text: `Loaded "${item.title || item.kind}" from your Supabase history.`,
                    });
                  }}
                  className="rounded-2xl bg-[var(--surface-inset)] p-4 text-left transition hover:bg-[var(--surface-hover)]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                    <span className="uppercase">
                      {item.kind === "prompt" ? "Music Prompt" : "Lyrics"} ·{" "}
                      {item.credits_used} cr
                    </span>
                    <span>
                      {item.genre} · {item.bpm} BPM
                    </span>
                  </div>
                  <p className="font-display mt-1.5 truncate text-sm font-bold text-[var(--text-primary)]">
                    {item.title || "Untitled Track"}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                    {item.lyrics || item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      <AuthModal
        open={authPromptOpen}
        initialMode="signup"
        onClose={() => setAuthPromptOpen(false)}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete this track?"
        description={`"${activeSong.title}" will be permanently removed from your local Musicify library.`}
        confirmLabel="Delete Track"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteDialogOpen(false)}
      />
    </div>
  );
}
