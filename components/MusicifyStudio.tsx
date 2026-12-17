"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { MusicifyAudioEngine, renderSongToWavBlob } from "@/lib/audio-engine";
import {
  analyzeLyrics,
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
  MUSICAL_KEYS,
  STARTER_SONGS,
  type DrumLane,
  type Genre,
  type Mood,
  type MusicalKey,
  type SongProject,
  type TrackChannel,
} from "@/lib/music-theory";
import { ConfirmDialog } from "./ConfirmDialog";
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

const SECTION_TAGS = [
  "[Intro]",
  "[Verse]",
  "[Pre-Chorus]",
  "[Chorus]",
  "[Bridge]",
  "[Outro]",
] as const;

const DRUM_LANES: Array<{ id: DrumLane; label: string }> = [
  { id: "kick", label: "Kick" },
  { id: "snare", label: "Snare" },
  { id: "hat", label: "Hi-Hat" },
  { id: "clap", label: "Clap" },
];

const MIX_CHANNELS: Array<{ id: TrackChannel; label: string }> = [
  { id: "drums", label: "Drums" },
  { id: "bass", label: "Bass" },
  { id: "chords", label: "Chords" },
  { id: "lead", label: "Lead" },
];

const AI_MODES: Array<{ id: GenerationMode; label: string }> = [
  { id: "full", label: "Generate Full Song" },
  { id: "verse", label: "+ Add Verse" },
  { id: "chorus", label: "Rewrite Chorus" },
  { id: "polish", label: "Polish Lines" },
];

function createBlankSong(): SongProject {
  const genre: Genre = "Indie Pop";
  const mood: Mood = "Euphoric";
  const key: MusicalKey = "G Major";
  return {
    id: `song-${Date.now()}`,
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

function rangeProgressStyle(value: number, min: number, max: number): CSSProperties {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return { "--progress": `${pct}%` } as CSSProperties;
}

export function MusicifyStudio() {
  const songs = useSyncExternalStore(
    subscribeSongsStore,
    getClientSongsSnapshot,
    getServerSongsSnapshot,
  );
  const [activeId, setActiveId] = useState<string>(STARTER_SONGS[0].id);

  const [isPlaying, setIsPlaying] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [masterVolume, setMasterVolume] = useState<number>(82);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isExportingWav, setIsExportingWav] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const engineRef = useRef<MusicifyAudioEngine | null>(null);
  const lyricsTextareaRef = useRef<HTMLTextAreaElement>(null);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeId) ?? songs[0],
    [songs, activeId],
  );

  const lyricStats = useMemo(
    () => analyzeLyrics(activeSong.lyrics),
    [activeSong.lyrics],
  );

  const chordPool = useMemo(
    () => getChordPoolForKey(activeSong.key),
    [activeSong.key],
  );

  useEffect(() => {
    fetch("/api/generate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { geminiConfigured?: boolean } | null) => {
        if (data && typeof data.geminiConfigured === "boolean") {
          setGeminiConfigured(data.geminiConfigured);
        }
      })
      .catch(() => {
        setGeminiConfigured(false);
      });
  }, []);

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
      setIsPlaying(false);
      return;
    }

    await engine.start(activeSong, (step, bar) => {
      setCurrentStep(step);
      setCurrentBar(bar);
    });
    setAnalyser(engine.getAnalyser());
    setIsPlaying(true);
  };

  const handleStop = () => {
    engineRef.current?.stop(true);
    setIsPlaying(false);
    setCurrentStep(0);
    setCurrentBar(0);
  };

  const handleGenerateAI = async (mode: GenerationMode) => {
    setIsGenerating(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: activeSong.prompt,
          genre: activeSong.genre,
          mood: activeSong.mood,
          key: activeSong.key,
          bpm: activeSong.bpm,
          mode,
          currentLyrics: activeSong.lyrics,
        }),
      });

      if (!response.ok) {
        throw new Error("Generation request failed");
      }

      const data = (await response.json()) as GenerateSongResponse;
      updateActiveSong((song) => ({
        ...song,
        title: mode === "full" ? data.title : song.title,
        lyrics: data.lyrics,
        chords: mode === "full" ? data.chords : song.chords,
        bpm: mode === "full" ? data.bpm : song.bpm,
        melodySteps: mode === "full" ? data.melodySteps : song.melodySteps,
        drumPattern: mode === "full" ? data.drumPattern : song.drumPattern,
      }));

      setStatusMessage({
        kind: "success",
        text:
          data.source === "gemini"
            ? "Generated with Gemini AI and synced to the beat studio."
            : "Generated with Built-in Studio AI. Add GEMINI_API_KEY in .env.local to use Gemini.",
      });
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Could not generate lyrics right now. Please try again.",
      });
    } finally {
      setIsGenerating(false);
    }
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
    const blank = createBlankSong();
    commitSongsStore((prev) => [blank, ...prev]);
    setActiveId(blank.id);
    setStatusMessage({
      kind: "info",
      text: "Created a new blank track.",
    });
  };

  const handleConfirmDelete = () => {
    setDeleteDialogOpen(false);
    handleStop();
    commitSongsStore((prev) => {
      const remaining = prev.filter((s) => s.id !== activeSong.id);
      if (remaining.length === 0) {
        const fresh = createBlankSong();
        setActiveId(fresh.id);
        return [fresh];
      }
      setActiveId(remaining[0].id);
      return remaining;
    });
    setStatusMessage({
      kind: "info",
      text: `Deleted "${activeSong.title}".`,
    });
  };

  const handleExportLyrics = () => {
    const content = [
      `# ${activeSong.title}`,
      `Genre: ${activeSong.genre} | Mood: ${activeSong.mood} | Key: ${activeSong.key} | BPM: ${activeSong.bpm}`,
      `Chords: ${activeSong.chords.join(" - ")}`,
      "",
      activeSong.lyrics,
    ].join("\n");
    const slug = activeSong.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "musicify";
    downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), `${slug}-lyrics.txt`);
  };

  const handleExportWav = async () => {
    setIsExportingWav(true);
    try {
      const wavBlob = await renderSongToWavBlob(activeSong, 4);
      const slug = activeSong.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "musicify";
      downloadBlob(wavBlob, `${slug}.wav`);
      setStatusMessage({
        kind: "success",
        text: `Exported 4-bar mix as ${slug}.wav.`,
      });
    } catch {
      setStatusMessage({
        kind: "error",
        text: "WAV export failed in this browser context.",
      });
    } finally {
      setIsExportingWav(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] text-[var(--text-primary)]">
      {/* Top Studio Header */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-sm font-bold text-white shadow-sm"
              >
                M
              </span>
              <div>
                <span className="block text-base font-bold tracking-tight">Musicify</span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Lyrics &amp; AI Music Studio
                </span>
              </div>
            </div>

            <div className="h-6 w-px bg-[var(--border-subtle)] hidden sm:block" />

            <label className="sr-only" htmlFor="song-library-select">
              Select saved song
            </label>
            <select
              id="song-library-select"
              value={activeSong.id}
              onChange={(e) => {
                handleStop();
                setActiveId(e.target.value);
              }}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)]"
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
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-sm font-medium transition hover:bg-[var(--surface-hover)]"
            >
              + New Track
            </button>

            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-sm font-medium text-[var(--danger-text)] transition hover:bg-[var(--surface-hover)]"
            >
              Delete
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3 py-1 text-xs font-medium text-[var(--text-muted)]">
              <span aria-hidden="true">{geminiConfigured ? "✦" : "◆"}</span>
              {geminiConfigured ? "Gemini AI Ready" : "Built-in Studio AI"}
            </span>

            <button
              type="button"
              onClick={handleExportLyrics}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-sm font-medium transition hover:bg-[var(--surface-hover)]"
            >
              Export Lyrics
            </button>

            <button
              type="button"
              onClick={handleExportWav}
              disabled={isExportingWav}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
            >
              {isExportingWav ? "Rendering WAV..." : "Export .WAV"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6">
        {/* AI Song Prompt & Musical Context Bar */}
        <section
          aria-label="AI Song Generator"
          className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4 shadow-sm"
        >
          <div className="grid gap-3 lg:grid-cols-[1.5fr_repeat(3,minmax(0,0.45fr))]">
            <div>
              <label
                htmlFor="song-prompt"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Song Concept / AI Prompt
              </label>
              <input
                id="song-prompt"
                type="text"
                value={activeSong.prompt}
                onChange={(e) =>
                  updateActiveSong((s) => ({ ...s, prompt: e.target.value }))
                }
                placeholder="e.g. Driving past neon billboards after midnight rain..."
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div>
              <label
                htmlFor="song-genre"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Genre
              </label>
              <select
                id="song-genre"
                value={activeSong.genre}
                onChange={(e) => {
                  const genre = e.target.value as Genre;
                  updateActiveSong((s) => ({
                    ...s,
                    genre,
                    bpm: getDefaultBpm(genre),
                    drumPattern: getDefaultDrums(genre),
                    melodySteps: generateMelodySteps(s.key, s.mood, genre, 2),
                  }));
                }}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3 py-2 text-sm"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="song-mood"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Mood
              </label>
              <select
                id="song-mood"
                value={activeSong.mood}
                onChange={(e) => {
                  const mood = e.target.value as Mood;
                  updateActiveSong((s) => ({
                    ...s,
                    mood,
                    chords: generateChordsForContext(s.key, mood),
                    melodySteps: generateMelodySteps(s.key, mood, s.genre, 4),
                  }));
                }}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3 py-2 text-sm"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="song-key"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Key
              </label>
              <select
                id="song-key"
                value={activeSong.key}
                onChange={(e) => {
                  const key = e.target.value as MusicalKey;
                  updateActiveSong((s) => ({
                    ...s,
                    key,
                    chords: generateChordsForContext(key, s.mood),
                    melodySteps: generateMelodySteps(key, s.mood, s.genre, 5),
                  }));
                }}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] px-3 py-2 text-sm"
              >
                {MUSICAL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {AI_MODES.map((mode, idx) => (
                <button
                  key={mode.id}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleGenerateAI(mode.id)}
                  className={
                    idx === 0
                      ? "rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                      : "rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm font-medium transition hover:bg-[var(--surface-hover)] disabled:opacity-60"
                  }
                >
                  {isGenerating && idx === 0 ? "Composing..." : mode.label}
                </button>
              ))}
            </div>

            {statusMessage && (
              <p
                role="status"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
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
          </div>
        </section>

        {/* Two-Pane Workspace: Lyrics Pad + Music Studio */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left Pane: Lyrics Editor */}
          <section
            aria-label="Lyrics Studio"
            className="flex flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex-1 min-w-[12rem]">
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
                  className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-lg font-bold tracking-tight hover:border-[var(--border-subtle)] focus:border-[var(--border-strong)] focus:bg-[var(--surface-inset)]"
                />
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-medium text-[var(--text-muted)]">
                <span>{lyricStats.sections} sections</span>
                <span>{lyricStats.lines} lines</span>
                <span>{lyricStats.words} words</span>
                <span>~{lyricStats.avgSyllablesPerLine} syl/line</span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">
                Insert:
              </span>
              {SECTION_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleInsertSection(tag)}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-inset)] px-2.5 py-1 font-mono text-xs font-medium transition hover:bg-[var(--surface-hover)]"
                >
                  {tag}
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
              className="mt-3 min-h-[24rem] w-full flex-1 resize-y rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] p-4 font-mono text-sm leading-7 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </section>

          {/* Right Pane: AI Music & Beat Engine */}
          <section
            aria-label="Music & Beat Studio"
            className="flex flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4 shadow-sm"
          >
            {/* Transport + Visualizer */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
                  <span>{isPlaying ? "Pause" : "Play Beat"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStop}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm font-medium transition hover:bg-[var(--surface-hover)]"
                >
                  <span aria-hidden="true">■ </span>Stop
                </button>

                <span className="ml-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1 font-mono text-xs text-[var(--text-muted)]">
                  Bar {currentBar + 1}/4 · Step {currentStep + 1}/16
                </span>
              </div>

              <button
                type="button"
                onClick={handleComposeBeat}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold transition hover:bg-[var(--surface-hover)]"
              >
                ↻ AI Compose Beat
              </button>
            </div>

            <VisualizerCanvas
              analyser={analyser}
              isPlaying={isPlaying}
              bpm={activeSong.bpm}
            />

            {/* Tempo & Master Volume */}
            <div className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold">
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
                  style={rangeProgressStyle(activeSong.bpm, 60, 170)}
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
                <div className="mb-1 flex items-center justify-between text-xs font-semibold">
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
                  style={rangeProgressStyle(masterVolume, 0, 100)}
                  onChange={(e) => setMasterVolume(Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>

            {/* 4-Bar Chord Progression */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Chord Progression (click a bar to cycle chord)
                </h2>
                <span className="text-xs text-[var(--text-muted)]">
                  In {activeSong.key}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {activeSong.chords.map((chord, barIdx) => {
                  const isBarActive = isPlaying && currentBar === barIdx;
                  return (
                    <button
                      key={`${barIdx}-${chord}`}
                      type="button"
                      onClick={() => handleCycleChord(barIdx)}
                      aria-label={`Bar ${barIdx + 1} chord ${chord}, click to change`}
                      className={`rounded-xl border px-3 py-2.5 text-center transition ${
                        isBarActive
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                          : "border-[var(--border-strong)] bg-[var(--surface-inset)] hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <span
                        className={`block text-[10px] font-medium uppercase ${
                          isBarActive ? "text-white/80" : "text-[var(--text-muted)]"
                        }`}
                      >
                        Bar {barIdx + 1}
                      </span>
                      <span className="mt-0.5 block font-mono text-base font-bold">
                        {chord}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 16-Step Drum Sequencer */}
            <div>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                16-Step Drum Sequencer
              </h2>
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                {DRUM_LANES.map((lane) => (
                  <div
                    key={lane.id}
                    className="grid grid-cols-[4rem_1fr] items-center gap-2"
                  >
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {lane.label}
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
                            className={`h-7 rounded border transition ${
                              active
                                ? "border-[var(--accent)] bg-[var(--accent)]"
                                : isBeatStart
                                  ? "border-[var(--border-strong)] bg-[var(--surface-subtle)]"
                                  : "border-[var(--border-subtle)] bg-transparent"
                            } ${
                              isPlayhead
                                ? "ring-2 ring-[var(--accent-soft)] ring-offset-1 ring-offset-[var(--surface-inset)]"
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
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Track Mixer
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MIX_CHANNELS.map((ch) => {
                  const mix = activeSong.mixer[ch.id];
                  const pct = Math.round(mix.volume * 100);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`mix-${ch.id}`}
                          className="text-xs font-semibold"
                        >
                          {ch.label}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-pressed={mix.muted}
                            aria-label={`Mute ${ch.label}`}
                            onClick={() =>
                              handleChannelChange(ch.id, { muted: !mix.muted })
                            }
                            className={`rounded px-2 py-0.5 text-[11px] font-bold border ${
                              mix.muted
                                ? "border-[var(--danger)] bg-[var(--danger)] text-white"
                                : "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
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
                            className={`rounded px-2 py-0.5 text-[11px] font-bold border ${
                              mix.solo
                                ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                : "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            S
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          id={`mix-${ch.id}`}
                          type="range"
                          min={0}
                          max={100}
                          value={pct}
                          style={rangeProgressStyle(pct, 0, 100)}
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
      </main>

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
