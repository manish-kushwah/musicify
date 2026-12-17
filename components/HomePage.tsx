"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { generateRandomTrackId } from "@/lib/auth";
import { AuthModal, type AuthMode } from "./AuthModal";
import { MusicifyLogo } from "./MusicifyLogo";
import { SiteHeader } from "./SiteHeader";

const FEATURE_CARDS = [
  {
    title: "AI Lyric Muse",
    description:
      "Turn a fleeting thought into structured verses, pre-choruses, and hooks in seconds.",
    bg: "#7752BE",
    icon: "♪",
  },
  {
    title: "16-Step Beat Grid",
    description:
      "Sculpt punchy kicks, snares, hi-hats, and claps with an intuitive live sequencer.",
    bg: "#FAB005",
    icon: "◈",
  },
  {
    title: "Chord Harmony",
    description:
      "Cycle through lush key-locked chord progressions that sync to your mood.",
    bg: "#F03E3D",
    icon: "♥",
  },
  {
    title: "Instant .WAV Export",
    description:
      "Mix 4 live channels and render studio-ready WAV audio straight from your browser.",
    bg: "#4DADF7",
    icon: "♫",
  },
];

const STORIES = [
  {
    tag: "Indie Pop · 116 BPM",
    title: "Writing a Midnight Chorus in Five Minutes Flat",
    date: "Dec 14, 2026",
    bg: "#20C997",
    accent: "#FFF4E6",
  },
  {
    tag: "Synthwave · 108 BPM",
    title: "Blending Retro Chords with Modern AI Hooks",
    date: "Dec 10, 2026",
    bg: "#EDF2FF",
    accent: "#7752BE",
    highlight: true,
  },
  {
    tag: "Lo-Fi Chill · 78 BPM",
    title: "From Rainy Voice Memo to Exported .WAV Loop",
    date: "Dec 04, 2026",
    bg: "#FFD43B",
    accent: "#EDF2FF",
  },
];

export function HomePage() {
  const router = useRouter();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signup");

  const handleStartCreating = () => {
    router.push(`/create-music/${generateRandomTrackId()}`);
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const my = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    e.currentTarget.style.setProperty("--mx", mx.toFixed(3));
    e.currentTarget.style.setProperty("--my", my.toFixed(3));
  };

  const handleStageMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--mx", "0");
    e.currentTarget.style.setProperty("--my", "0");
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] text-[var(--text-primary)]">
      <SiteHeader />

      <main>
        {/* Hero Section */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pt-10 pb-16 sm:px-8 lg:grid-cols-2 lg:pt-14 lg:pb-20">
          <div className="mx-auto max-w-xl text-center lg:mx-0 lg:text-left">
            <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">
              The AI Music &amp; Lyric{" "}
              <span className="font-sora-serif italic font-normal text-[var(--brand-amber)]">
                superpowers
              </span>
            </h1>
            <p className="mt-5 text-base leading-7 text-[var(--text-muted)] sm:text-lg">
              Lyrics, beat synthesis, chord progressions, and live mixing—all in
              one playful studio. The most intuitive way to imagine and produce
              your next song.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-5 lg:justify-start">
              <button
                type="button"
                onClick={handleStartCreating}
                className="btn-amber rounded-lg px-7 py-3.5 text-sm font-bold"
              >
                Start Creating
              </button>

              <button
                type="button"
                onClick={handleStartCreating}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-amber)] transition hover:opacity-80"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-peach)] text-xs"
                >
                  ▶
                </span>
                <span className="underline underline-offset-4">
                  Open Live Beat Studio
                </span>
              </button>
            </div>
          </div>

          {/* Interactive Mouse-Reactive Music Creation Illustration */}
          <div
            onMouseMove={handleStageMouseMove}
            onMouseLeave={handleStageMouseLeave}
            className="music-stage relative mx-auto w-full max-w-lg cursor-pointer select-none"
          >
            <svg
              viewBox="0 0 520 400"
              fill="none"
              role="img"
              aria-label="Musicians creating music with floating notes, synth keyboard, and vinyl"
              className="h-auto w-full"
            >
              {/* Soft Peach Backdrop Blob */}
              <ellipse
                cx="270"
                cy="205"
                rx="195"
                ry="165"
                fill="var(--surface-peach)"
                className="music-ambient-pulse"
              />

              {/* Rotating Vinyl Record */}
              <g
                className="music-disc"
                style={{ transformOrigin: "395px 115px" }}
              >
                <circle cx="395" cy="115" r="46" fill="#2F281E" />
                <circle
                  cx="395"
                  cy="115"
                  r="34"
                  stroke="#7752BE"
                  strokeWidth="2"
                />
                <circle
                  cx="395"
                  cy="115"
                  r="22"
                  stroke="#4DADF7"
                  strokeWidth="2"
                />
                <circle cx="395" cy="115" r="14" fill="#FF9900" />
                <circle cx="395" cy="115" r="4.5" fill="#FFF4E6" />
              </g>

              {/* Floating Musical Notes (animate on hover) */}
              <g className="music-note-float music-note-float-a">
                <circle cx="122" cy="126" r="18" fill="#7752BE" />
                <text
                  x="122"
                  y="133"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="18"
                  fontWeight="bold"
                >
                  ♪
                </text>
              </g>

              <g className="music-note-float music-note-float-b">
                <circle cx="268" cy="72" r="20" fill="#F03E3D" />
                <text
                  x="268"
                  y="79"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="19"
                  fontWeight="bold"
                >
                  ♫
                </text>
              </g>

              <g className="music-note-float music-note-float-c">
                <rect
                  x="418"
                  y="218"
                  width="38"
                  height="38"
                  rx="12"
                  fill="#20C997"
                />
                <text
                  x="437"
                  y="244"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="18"
                  fontWeight="bold"
                >
                  ✦
                </text>
              </g>

              {/* Tilting Synth Keyboard & Equalizer Stage */}
              <g className="music-tilt">
                {/* Synth Body */}
                <rect
                  x="110"
                  y="205"
                  width="290"
                  height="112"
                  rx="22"
                  fill="var(--surface-panel)"
                />
                {/* Top Equalizer Bars */}
                <rect
                  x="138"
                  y="224"
                  width="14"
                  height="32"
                  rx="6"
                  fill="#7752BE"
                  className="music-eq-bar music-eq-bar-1"
                />
                <rect
                  x="160"
                  y="216"
                  width="14"
                  height="40"
                  rx="6"
                  fill="#FF9900"
                  className="music-eq-bar music-eq-bar-2"
                />
                <rect
                  x="182"
                  y="228"
                  width="14"
                  height="28"
                  rx="6"
                  fill="#F03E3D"
                  className="music-eq-bar music-eq-bar-3"
                />
                <rect
                  x="204"
                  y="218"
                  width="14"
                  height="38"
                  rx="6"
                  fill="#4DADF7"
                  className="music-eq-bar music-eq-bar-4"
                />

                {/* Colorful Piano Keys */}
                <rect
                  x="138"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#7752BE"
                />
                <rect
                  x="170"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#FF9900"
                />
                <rect
                  x="202"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#F03E3D"
                />
                <rect
                  x="234"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#4DADF7"
                />
                <rect
                  x="266"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#20C997"
                />
                <rect
                  x="298"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#FAB005"
                />
                <rect
                  x="330"
                  y="268"
                  width="26"
                  height="36"
                  rx="6"
                  fill="#7752BE"
                />

                {/* Sharp Keys */}
                <rect
                  x="158"
                  y="268"
                  width="14"
                  height="20"
                  rx="4"
                  fill="#2F281E"
                />
                <rect
                  x="190"
                  y="268"
                  width="14"
                  height="20"
                  rx="4"
                  fill="#2F281E"
                />
                <rect
                  x="254"
                  y="268"
                  width="14"
                  height="20"
                  rx="4"
                  fill="#2F281E"
                />
                <rect
                  x="286"
                  y="268"
                  width="14"
                  height="20"
                  rx="4"
                  fill="#2F281E"
                />
                <rect
                  x="318"
                  y="268"
                  width="14"
                  height="20"
                  rx="4"
                  fill="#2F281E"
                />

                {/* Playful Waveform Pill */}
                <rect
                  x="242"
                  y="224"
                  width="128"
                  height="28"
                  rx="14"
                  fill="var(--surface-peach)"
                />
                <path
                  d="M 258 238 Q 272 224 286 238 T 314 238 T 342 238 T 356 238"
                  stroke="#FF9900"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            </svg>
          </div>
        </section>

        {/* Smooth Blending Curved Peach Section: 4 Feature Badges */}
        <section id="features" className="relative overflow-hidden">
          <div className="bg-[var(--surface-peach)] pt-14 pb-20 sm:pt-16 sm:pb-24">
            <div className="mx-auto max-w-7xl px-5 text-center sm:px-8">
              <h2 className="font-display mx-auto max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">
                We design tools to unveil your musical superpowers
              </h2>

              <div className="mt-12 grid gap-8 text-center sm:grid-cols-2 lg:grid-cols-4 lg:text-left">
                {FEATURE_CARDS.map((card) => (
                  <div
                    key={card.title}
                    className="group flex flex-col items-center rounded-2xl p-3 transition hover:-translate-y-1 lg:items-start"
                  >
                    <div
                      aria-hidden="true"
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-md transition group-hover:scale-110"
                      style={{ backgroundColor: card.bg }}
                    >
                      {card.icon}
                    </div>
                    <h3 className="font-display mt-5 text-lg font-bold">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
                      {card.description}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-12">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setAuthOpen(true);
                  }}
                  className="btn-amber rounded-lg px-7 py-3 text-xs font-bold uppercase tracking-wider"
                >
                  Sign Up Now
                </button>
              </div>
            </div>
          </div>

          {/* Smooth Curved Wave Transition */}
          <svg
            viewBox="0 0 1440 80"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="block h-12 w-full bg-[var(--surface-peach)] text-[var(--surface-page)] sm:h-16"
          >
            <path
              d="M0,10 C360,85 1080,85 1440,10 L1440,80 L0,80 Z"
              fill="currentColor"
            />
          </svg>
        </section>

        {/* Alternating Section: Effortless Songwriting */}
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2">
          <div className="mx-auto max-w-xl text-center lg:mx-0 lg:text-left">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Effortless Creation for
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Songwriters &amp; Beatmakers
            </h2>
            <p className="mt-4 text-sm leading-7 text-[var(--text-muted)]">
              Whether you start with a late-night lyric or a 4-bar chord loop,
              Musicify keeps your words, harmony, drums, and mix in sync.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold">Section-Aware Lyric Pad</h3>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Insert Verse, Pre-Chorus, Chorus, and Bridge tags with live
                  syllable and word counts.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold">Live 4-Channel Mixer</h3>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Balance Drums, Bass, Chords, and Lead with instant Mute and
                  Solo controls.
                </p>
              </div>
            </div>
          </div>

          {/* Mouse-Reactive Songwriter & Chords Illustration */}
          <div
            onMouseMove={handleStageMouseMove}
            onMouseLeave={handleStageMouseLeave}
            className="music-stage mx-auto w-full max-w-md cursor-pointer select-none"
          >
            <svg
              viewBox="0 0 460 340"
              fill="none"
              role="img"
              aria-label="Animated chord cards and equalizer waves"
              className="h-auto w-full"
            >
              <circle
                cx="235"
                cy="170"
                r="142"
                fill="var(--surface-peach)"
                className="music-ambient-pulse"
              />
              <g className="music-tilt">
                <rect
                  x="76"
                  y="72"
                  width="175"
                  height="52"
                  rx="14"
                  fill="#4DADF7"
                />
                <text
                  x="98"
                  y="104"
                  fill="#FFFFFF"
                  fontSize="15"
                  fontWeight="bold"
                >
                  [Chorus] · G Major
                </text>

                <rect
                  x="170"
                  y="140"
                  width="200"
                  height="54"
                  rx="14"
                  fill="#FAB005"
                />
                <text
                  x="194"
                  y="173"
                  fill="#2F281E"
                  fontSize="15"
                  fontWeight="bold"
                >
                  116 BPM · Indie Pop
                </text>

                <rect
                  x="96"
                  y="212"
                  width="186"
                  height="52"
                  rx="14"
                  fill="#F03E3D"
                />
                <text
                  x="120"
                  y="244"
                  fill="#FFFFFF"
                  fontSize="15"
                  fontWeight="bold"
                >
                  4-Bar Beat Synced
                </text>
              </g>

              <g className="music-note-float music-note-float-b">
                <circle cx="348" cy="96" r="22" fill="#7752BE" />
                <text
                  x="348"
                  y="104"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="20"
                  fontWeight="bold"
                >
                  ♫
                </text>
              </g>
            </svg>
          </div>
        </section>

        {/* Curved Top Peach Callout */}
        <section className="relative overflow-hidden">
          <svg
            viewBox="0 0 1440 80"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="block h-12 w-full bg-[var(--surface-page)] text-[var(--surface-peach)] sm:h-16"
          >
            <path
              d="M0,70 C360,-10 1080,-10 1440,70 L1440,80 L0,80 Z"
              fill="currentColor"
            />
          </svg>

          <div className="bg-[var(--surface-peach)] py-16 text-center sm:py-20">
            <div className="mx-auto max-w-2xl px-5 sm:px-8">
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Need a melody spark?
              </h2>
              <p className="mt-3 text-sm leading-7 text-[var(--text-muted)] sm:text-base">
                Jump straight into a fresh track workspace with a random track
                ID, compose a beat in one click, and export your mix.
              </p>
              <button
                type="button"
                onClick={handleStartCreating}
                className="btn-amber mt-7 rounded-lg px-7 py-3.5 text-sm font-bold"
              >
                Create a New Track
              </button>
            </div>
          </div>
        </section>

        {/* Studio Stories */}
        <section
          id="stories"
          className="mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 sm:py-20 lg:text-left"
        >
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Studio Stories
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            See how creators blend AI lyrics and live synthesis in Musicify.
          </p>

          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            {STORIES.map((story) => (
              <article
                key={story.title}
                onClick={handleStartCreating}
                className="soft-card group cursor-pointer overflow-hidden rounded-2xl transition hover:-translate-y-1"
              >
                <div
                  className="flex h-36 items-center justify-center p-6"
                  style={{ backgroundColor: story.bg }}
                >
                  <span
                    className="rounded-full px-4 py-1.5 text-xs font-bold shadow-sm transition group-hover:scale-105"
                    style={{
                      backgroundColor: story.accent,
                      color: story.highlight ? "#FFFFFF" : "#2F281E",
                    }}
                  >
                    {story.tag}
                  </span>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[var(--text-muted)]">
                    {story.date}
                  </p>
                  <h3
                    className={`font-display mt-2 text-base font-bold leading-snug ${
                      story.highlight ? "text-[var(--brand-amber)]" : ""
                    }`}
                  >
                    {story.title}
                  </h3>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Clean Blending Footer */}
      <footer className="bg-[var(--surface-peach)] py-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <MusicifyLogo size={30} />
            <span className="font-display text-lg font-bold">Musicify</span>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Built for songwriters, beatmakers, and playful sonic experiments.
          </p>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
      />
    </div>
  );
}
