<p align="center">
  <img src="app/icon.svg" alt="Musicify Piano Logo" width="64" height="64" />
</p>

<h1 align="center">Musicify</h1>

<p align="center">
  AI-assisted songwriting studio with separate <strong>Lyric Generator</strong> and <strong>Music Prompt Generator</strong>, live multi-track beat synthesis, chord progressions, spoken lyric playback, and <code>.WAV</code> export.
</p>

---

## Features

- **Lyric Generator (`5 credits`):** Generate structured song lyrics (`[Intro]`, `[Verse]`, `[Chorus]`, `[Bridge]`, `[Outro]`) from a topic, genre (`Pop`, `Rap`, `Rock`, `R&B`, etc.), mood (`Happy`, `Sad`, `Romantic`, `Energetic`, etc.), and language (`English`, `Hindi`, `Spanish`, `French`, `Punjabi`, `Korean`, `Portuguese`). Includes `+ Add Verse`, `Rewrite Chorus`, and `Polish Lines` actions.
- **Music Prompt Generator (`2 credits`):** Create detailed, copy-ready AI music prompts tailored by idea, genre, mood, instruments, vocal style, and tempo/energy.
- **Live Beat & Harmony Studio (`/create-music/[trackId]`):**
  - Real-time Web Audio API synthesizer with 4-bar clickable chord progressions, 16-step drum sequencer (`Kick`, `Snare`, `Hi-Hat`, `Clap`), and 4-channel mixer (`Drums`, `Bass`, `Chords`, `Lead`) with Mute/Solo controls.
  - Real-time frequency spectrum visualizer and **Hear Lyrics** playback synced to BPM and mood.
  - One-click **Export Lyrics (`.txt`)** and **Export `.WAV`** 4-bar audio rendering.
- **Supabase Auth, History & Credit System:**
  - Email/password Sign Up and Sign In (`10` free credits for every new user).
  - Atomic credit deduction only after successful AI generation; failed AI requests never consume credits.
  - Saved prompts and lyrics persisted in Supabase (`public.generations`).
- **Responsive Light & Dark UI:** Single-row mobile/tablet header with hamburger drawer, side-by-side generators on desktop and tabs on mobile/tablet, plus a persistent Light/Dark theme switch.

---

## Screenshots

### Landing Page

![Musicify Landing Page](public/screenshots/home-light.png)

### Studio Workspace — Desktop (Side-by-Side Lyric & Music Prompt Generators + Beat Studio)

![Musicify Studio Desktop](public/screenshots/studio-desktop.png)

### Studio Workspace — Mobile (Tabbed Generators)

<p align="center">
  <img src="public/screenshots/studio-mobile.png" alt="Musicify Studio Mobile" width="320" />
</p>

---

## Tech Stack

- **Framework:** Next.js 16.5 (App Router, Turbopack) & React 19
- **Styling:** Tailwind CSS v4
- **State & Caching:** TanStack React Query (`@tanstack/react-query`)
- **Database & Auth:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **AI Provider:** Groq (`openai/gpt-oss-20b`) or OpenAI (`gpt-4o-mini`)
- **Audio:** Web Audio API + Browser SpeechSynthesis

---

## Prerequisites

- **Node.js** `20+` and `npm`
- A **Supabase** project ([supabase.com](https://supabase.com))
- A **Groq** API key ([console.groq.com/keys](https://console.groq.com/keys)) or **OpenAI** API key ([platform.openai.com/api-keys](https://platform.openai.com/api-keys))
- _(Recommended for local dev without `.env` files)_ A **Vercel** account & linked project

---

## 1. Supabase Setup

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor → New query**, paste the full contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. This creates:
   - `public.profiles` (with `10` starting credits)
   - `public.generations` (stores generated prompts and lyrics)
   - `handle_new_user()` trigger & `deduct_user_credits()` RPC
   - Row Level Security (RLS) policies and `authenticated` role grants
3. Go to **Authentication → Providers → Email** and ensure **Email** is enabled (disable **Confirm email** if you want instant sign-up without email verification).
4. Go to **Project Settings → API Keys** and copy your **Project URL** and **Publishable key** (`sb_publishable_...`).

---

## 2. Installation & Local Setup

### Option A: Run with Vercel CLI (`vercel dev`) — Recommended

1. **Clone and install dependencies:**

   ```bash
   git clone https://github.com/manish-kushwah/musicify.git
   cd musicify
   npm install
   ```

2. **Add Environment Variables in Vercel:**
   In **Vercel Dashboard → Project Settings → Environment Variables** (enable for **Development**, **Preview**, and **Production**):
   - `GROQ_API_KEY` (or `OPENAI_API_KEY`) — **Server-only**
   - `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase Project URL (`https://<project-ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Your Supabase Publishable Key (`sb_publishable_...`)

3. **Link & start the local server:**
   ```bash
   npx vercel login
   npx vercel link
   npm run dev:vercel
   ```

### Option B: Run with Standard `next dev`

Export the required environment variables in your shell (or place them in a local `.env` file, which is gitignored) and start Next.js:

```bash
export GROQ_API_KEY="gsk_your_groq_key"
export NEXT_PUBLIC_SUPABASE_URL="https://your-project-ref.supabase.co"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key"

npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Available Scripts

| Script               | Description                                                             |
| :------------------- | :---------------------------------------------------------------------- |
| `npm run dev`        | Start Next.js development server                                        |
| `npm run dev:vercel` | Start local dev server with Vercel Environment Variables (`vercel dev`) |
| `npm run build`      | Build production bundle                                                 |
| `npm run start`      | Start production server                                                 |
| `npm run lint`       | Run ESLint checks                                                       |
