import {
  getChordNotes,
  midiToFreq,
  type DrumLane,
  type Genre,
  type Mood,
  type SongProject,
  type TrackChannel,
} from "./music-theory";

export function extractSingableLines(lyrics: string): string[] {
  return lyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^\[.*\]$/.test(line));
}

export function speakLyricLine(
  line: string,
  mood: Mood,
  bpm: number,
  volume = 0.85,
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const clean = line.trim();
  if (!clean) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);

  // Adapt vocal rate & pitch to BPM and Mood
  const baseRate = Math.max(0.8, Math.min(1.35, bpm / 112));
  const moodPitch: Record<Mood, number> = {
    Euphoric: 1.12,
    Energetic: 1.08,
    Dreamy: 0.98,
    Intimate: 0.94,
    Melancholic: 0.88,
    Midnight: 0.9,
  };

  utterance.rate = baseRate;
  utterance.pitch = moodPitch[mood] ?? 1.0;
  utterance.volume = Math.max(0, Math.min(1, volume));
  window.speechSynthesis.speak(utterance);
}

export function stopLyricSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

type StepCallback = (step: number, bar: number) => void;

interface SynthTargets {
  ctx: BaseAudioContext;
  drumsGain: GainNode;
  bassGain: GainNode;
  chordsGain: GainNode;
  leadGain: GainNode;
  noiseBuffer: AudioBuffer;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function triggerKick(targets: SynthTargets, time: number, genre: Genre): void {
  const osc = targets.ctx.createOscillator();
  const gain = targets.ctx.createGain();
  osc.type = "sine";
  const startFreq = genre === "Trap Beat" ? 135 : 150;
  const endFreq = genre === "Trap Beat" ? 36 : 44;
  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.14);

  gain.gain.setValueAtTime(0.95, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);

  osc.connect(gain);
  gain.connect(targets.drumsGain);
  osc.start(time);
  osc.stop(time + 0.3);
}

function triggerSnare(targets: SynthTargets, time: number): void {
  const noise = targets.ctx.createBufferSource();
  noise.buffer = targets.noiseBuffer;
  const filter = targets.ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(1100, time);

  const noiseGain = targets.ctx.createGain();
  noiseGain.gain.setValueAtTime(0.45, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(targets.drumsGain);
  noise.start(time);
  noise.stop(time + 0.2);

  const body = targets.ctx.createOscillator();
  const bodyGain = targets.ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(185, time);
  body.frequency.exponentialRampToValueAtTime(85, time + 0.08);
  bodyGain.gain.setValueAtTime(0.35, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  body.connect(bodyGain);
  bodyGain.connect(targets.drumsGain);
  body.start(time);
  body.stop(time + 0.11);
}

function triggerHat(targets: SynthTargets, time: number): void {
  const noise = targets.ctx.createBufferSource();
  noise.buffer = targets.noiseBuffer;
  const filter = targets.ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(6500, time);

  const gain = targets.ctx.createGain();
  gain.gain.setValueAtTime(0.22, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(targets.drumsGain);
  noise.start(time);
  noise.stop(time + 0.06);
}

function triggerClap(targets: SynthTargets, time: number): void {
  const noise = targets.ctx.createBufferSource();
  noise.buffer = targets.noiseBuffer;
  const filter = targets.ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1600, time);
  filter.Q.setValueAtTime(1.4, time);

  const gain = targets.ctx.createGain();
  gain.gain.setValueAtTime(0.01, time);
  gain.gain.linearRampToValueAtTime(0.42, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(targets.drumsGain);
  noise.start(time);
  noise.stop(time + 0.16);
}

function triggerBass(
  targets: SynthTargets,
  time: number,
  midiNote: number,
  duration: number,
  genre: Genre,
  mood: Mood,
): void {
  const osc = targets.ctx.createOscillator();
  const filter = targets.ctx.createBiquadFilter();
  const gain = targets.ctx.createGain();

  osc.type =
    genre === "Synthwave" || genre === "Trap Beat" || mood === "Energetic"
      ? "sawtooth"
      : "triangle";
  osc.frequency.setValueAtTime(midiToFreq(midiNote - 12), time);

  const cutoff =
    mood === "Midnight" || mood === "Dreamy"
      ? 380
      : mood === "Energetic" || mood === "Euphoric"
        ? 980
        : genre === "Lo-Fi Chill"
          ? 420
          : 720;

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, time);
  filter.frequency.exponentialRampToValueAtTime(190, time + duration);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.45, time + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(targets.bassGain);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function triggerChord(
  targets: SynthTargets,
  time: number,
  chordName: string,
  duration: number,
  genre: Genre,
  mood: Mood,
): void {
  const notes = getChordNotes(chordName);
  const filter = targets.ctx.createBiquadFilter();
  filter.type = "lowpass";
  const chordCutoff =
    mood === "Dreamy" || mood === "Melancholic"
      ? 1150
      : mood === "Euphoric" || mood === "Energetic"
        ? 2900
        : genre === "Lo-Fi Chill"
          ? 1300
          : 2200;
  filter.frequency.setValueAtTime(chordCutoff, time);

  const gain = targets.ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.18, time + (mood === "Dreamy" ? 0.14 : 0.05));
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

  filter.connect(gain);
  gain.connect(targets.chordsGain);

  for (const midi of notes) {
    const osc = targets.ctx.createOscillator();
    osc.type =
      genre === "Acoustic Folk" || mood === "Intimate" ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(midiToFreq(midi), time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 8, time);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + duration + 0.04);
  }
}

function triggerLead(
  targets: SynthTargets,
  time: number,
  midiNote: number,
  duration: number,
  genre: Genre,
  mood: Mood,
): void {
  const osc = targets.ctx.createOscillator();
  const filter = targets.ctx.createBiquadFilter();
  const gain = targets.ctx.createGain();

  osc.type =
    genre === "Ambient" || genre === "Lo-Fi Chill" || mood === "Dreamy"
      ? "sine"
      : mood === "Energetic"
        ? "sawtooth"
        : "triangle";
  osc.frequency.setValueAtTime(midiToFreq(midiNote), time);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(
    mood === "Midnight" || mood === "Melancholic" ? 1900 : 3400,
    time,
  );

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.28, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(targets.leadGain);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function scheduleStep(
  targets: SynthTargets,
  song: SongProject,
  step: number,
  bar: number,
  time: number,
  stepDuration: number,
): void {
  const drumHandlers: Record<DrumLane, () => void> = {
    kick: () => triggerKick(targets, time, song.genre),
    snare: () => triggerSnare(targets, time),
    hat: () => triggerHat(targets, time),
    clap: () => triggerClap(targets, time),
  };

  for (const lane of Object.keys(drumHandlers) as DrumLane[]) {
    if (song.drumPattern[lane]?.[step]) {
      drumHandlers[lane]();
    }
  }

  const activeChord = song.chords[bar % song.chords.length] ?? "Cm";
  const chordNotes = getChordNotes(activeChord);

  if (step === 0 || (song.mood === "Energetic" && step === 8)) {
    triggerChord(
      targets,
      time,
      activeChord,
      stepDuration * (song.mood === "Energetic" ? 7 : 15),
      song.genre,
      song.mood,
    );
  }

  const bassSteps =
    song.genre === "Synthwave" || song.mood === "Energetic"
      ? [0, 2, 4, 6, 8, 10, 12, 14]
      : song.mood === "Intimate" || song.mood === "Dreamy"
        ? [0, 8]
        : [0, 6, 10];
  if (bassSteps.includes(step)) {
    const bassNote = chordNotes[0] ?? 48;
    triggerBass(targets, time, bassNote, stepDuration * 1.8, song.genre, song.mood);
  }

  const leadMidi = song.melodySteps[step];
  if (leadMidi !== null && leadMidi !== undefined) {
    triggerLead(targets, time, leadMidi, stepDuration * 1.7, song.genre, song.mood);
  }
}

function effectiveChannelVolume(song: SongProject, channel: TrackChannel): number {
  const channels = Object.keys(song.mixer) as TrackChannel[];
  const anySolo = channels.some((c) => song.mixer[c].solo);
  const mix = song.mixer[channel];
  if (mix.muted) return 0;
  if (anySolo && !mix.solo) return 0;
  return mix.volume;
}

export class MusicifyAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private targets: SynthTargets | null = null;
  private timerId: number | null = null;
  private song: SongProject | null = null;
  private masterVolume = 0.82;
  private currentStep = 0;
  private currentBar = 0;
  private nextNoteTime = 0;
  private onStep?: StepCallback;

  private ensureContext(): void {
    if (this.ctx) return;
    const ctx = new AudioContext();
    const masterGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;

    masterGain.gain.value = this.masterVolume;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    const drumsGain = ctx.createGain();
    const bassGain = ctx.createGain();
    const chordsGain = ctx.createGain();
    const leadGain = ctx.createGain();

    drumsGain.connect(masterGain);
    bassGain.connect(masterGain);
    chordsGain.connect(masterGain);
    leadGain.connect(masterGain);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.analyser = analyser;
    this.targets = {
      ctx,
      drumsGain,
      bassGain,
      chordsGain,
      leadGain,
      noiseBuffer: createNoiseBuffer(ctx),
    };
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public setMasterVolume(value: number): void {
    this.masterVolume = value;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.02);
    }
  }

  public updateSong(song: SongProject): void {
    this.song = song;
    if (!this.targets || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.targets.drumsGain.gain.setTargetAtTime(
      effectiveChannelVolume(song, "drums"),
      now,
      0.02,
    );
    this.targets.bassGain.gain.setTargetAtTime(
      effectiveChannelVolume(song, "bass"),
      now,
      0.02,
    );
    this.targets.chordsGain.gain.setTargetAtTime(
      effectiveChannelVolume(song, "chords"),
      now,
      0.02,
    );
    this.targets.leadGain.gain.setTargetAtTime(
      effectiveChannelVolume(song, "lead"),
      now,
      0.02,
    );
  }

  public async start(song: SongProject, onStep: StepCallback): Promise<void> {
    this.ensureContext();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    this.stop(false);
    this.onStep = onStep;
    this.updateSong(song);
    this.currentStep = 0;
    this.currentBar = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;

    this.timerId = window.setInterval(() => this.scheduler(), 25);
  }

  public stop(resetStep = true): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (resetStep) {
      this.currentStep = 0;
      this.currentBar = 0;
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.targets = null;
      this.analyser = null;
      this.masterGain = null;
    }
  }

  private scheduler(): void {
    if (!this.ctx || !this.targets || !this.song) return;
    const lookahead = 0.12;
    const stepDuration = 60 / this.song.bpm / 4;

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      const step = this.currentStep;
      const bar = this.currentBar;
      scheduleStep(
        this.targets,
        this.song,
        step,
        bar,
        this.nextNoteTime,
        stepDuration,
      );
      this.onStep?.(step, bar);

      this.nextNoteTime += stepDuration;
      this.currentStep = (this.currentStep + 1) % 16;
      if (this.currentStep === 0) {
        this.currentBar = (this.currentBar + 1) % this.song.chords.length;
      }
    }
  }
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const samples = buffer.length;
  const bytesPerSample = 2;
  const dataSize = samples * numChannels * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channelData = Array.from({ length: numChannels }, (_, ch) =>
    buffer.getChannelData(ch),
  );
  for (let i = 0; i < samples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function renderSongToWavBlob(
  song: SongProject,
  bars = 4,
): Promise<Blob> {
  const sampleRate = 44100;
  const stepDuration = 60 / song.bpm / 4;
  const totalSteps = bars * 16;
  const totalDuration = totalSteps * stepDuration + 0.6;
  const offline = new OfflineAudioContext(
    2,
    Math.ceil(totalDuration * sampleRate),
    sampleRate,
  );

  const masterGain = offline.createGain();
  masterGain.gain.value = 0.85;
  masterGain.connect(offline.destination);

  const drumsGain = offline.createGain();
  const bassGain = offline.createGain();
  const chordsGain = offline.createGain();
  const leadGain = offline.createGain();

  drumsGain.gain.value = effectiveChannelVolume(song, "drums");
  bassGain.gain.value = effectiveChannelVolume(song, "bass");
  chordsGain.gain.value = effectiveChannelVolume(song, "chords");
  leadGain.gain.value = effectiveChannelVolume(song, "lead");

  drumsGain.connect(masterGain);
  bassGain.connect(masterGain);
  chordsGain.connect(masterGain);
  leadGain.connect(masterGain);

  const targets: SynthTargets = {
    ctx: offline,
    drumsGain,
    bassGain,
    chordsGain,
    leadGain,
    noiseBuffer: createNoiseBuffer(offline),
  };

  for (let bar = 0; bar < bars; bar++) {
    for (let step = 0; step < 16; step++) {
      const time = (bar * 16 + step) * stepDuration + 0.02;
      scheduleStep(targets, song, step, bar, time, stepDuration);
    }
  }

  const rendered = await offline.startRendering();
  return encodeWav(rendered);
}
