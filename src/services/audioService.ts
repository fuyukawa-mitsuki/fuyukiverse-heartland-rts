import type { UnitKind } from '../engine/tactical/tacticalTypes';
import { registerAppStateListener } from './platformService';

export type MusicMode =
  | 'homepage'
  | 'title'
  | 'strategic'
  | 'tactical'
  | 'briefing_imperial'
  | 'briefing_eurasian'
  | 'briefing_japanese';
export type WeaponSfxKind = UnitKind | 'bunker';

export interface AudioVolumes {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
}

type CanonicalMusicTheme =
  | 'homepage'
  | 'strategic'
  | 'tactical'
  | 'briefing_imperial'
  | 'briefing_eurasian'
  | 'briefing_japanese';

const BRIEFING_IMPERIAL_BASS = [87.31, 87.31, 73.42, 65.41, 58.27, 65.41, 87.31, 65.41]; // F - Dm - C - Bb - C - F
const BRIEFING_IMPERIAL_MELODY: (number | null)[] = [
  349.23, null, 392.0, 440.0, 349.23, null, 293.66, null,
  261.63, null, 293.66, 349.23, 392.0, null, 349.23, null,
];

const BRIEFING_EURASIAN_BASS = [65.41, 65.41, 51.91, 58.27, 61.74, 51.91, 49.0, 65.41]; // Cm - Ab - Bb - Bdim - G - Cm
const BRIEFING_EURASIAN_MELODY: (number | null)[] = [
  261.63, null, 311.13, 293.66, 261.63, null, 233.08, null,
  207.65, null, 233.08, 246.94, 293.66, null, 261.63, null,
];

const BRIEFING_JAPANESE_BASS = [73.42, 73.42, 82.41, 98.0, 110.0, 98.0, 82.41, 73.42]; // D Yo/In pentatonic pedal
const BRIEFING_JAPANESE_MELODY: (number | null)[] = [
  293.66, null, 329.63, 440.0, 392.0, null, 329.63, null,
  440.0, null, 587.33, 440.0, 392.0, 329.63, 293.66, null,
];

interface ActiveAmbienceNodes {
  source: AudioBufferSourceNode;
  filters: BiquadFilterNode[];
  gain: GainNode;
  lfo?: OscillatorNode;
  lfoGain?: GainNode;
}

// 1935 Orchestral/Chamber Multi-Phrase Progressions (16–24 bars per theme)
// Frequencies in Hz (low bass root + upper voice degrees)
const HOMEPAGE_BASS_BARS = [
  // 16-bar D Dorian / D Minor Swiss editorial archival progression
  73.42, 73.42, 58.27, 65.41, // Dm - Dm - Bb - C
  55.0, 73.42, 98.0, 110.0,   // Am - Dm - Gm - A
  87.31, 65.41, 98.0, 73.42,  // F  - C  - Gm - Dm
  58.27, 98.0, 110.0, 73.42,  // Bb - Gm - A7 - Dm
];
const HOMEPAGE_MELODY_STEPS: (number | null)[] = [
  // 32 steps (2 steps per bar = 16 bars)
  293.66, null, 349.23, 329.63, 293.66, null, 261.63, null,
  220.0, null, 293.66, 329.63, 349.23, null, 329.63, null,
  349.23, null, 392.0, 349.23, 329.63, null, 293.66, null,
  233.08, 261.63, 293.66, null, 329.63, 277.18, 293.66, null,
];

const STRATEGIC_BASS_BARS = [
  // 24-bar A Minor grand strategy geopolitical cycle
  55.0, 55.0, 87.31, 73.42,   // Am - Am - F  - Dm
  82.41, 82.41, 55.0, 65.41,  // E  - E  - Am - C
  98.0, 73.42, 87.31, 82.41,  // G  - Dm - F  - E
  55.0, 65.41, 73.42, 82.41,  // Am - C  - Dm - E
  87.31, 98.0, 65.41, 55.0,   // F  - G  - C  - Am
  73.42, 87.31, 82.41, 55.0,  // Dm - F  - E7 - Am
];
const STRATEGIC_MOTIF_STEPS: (number | null)[] = [
  // 48 steps (2 steps per bar = 24 bars)
  220.0, null, null, 261.63, 349.23, null, 293.66, null,
  329.63, null, 246.94, null, 220.0, null, 261.63, null,
  392.0, null, 293.66, null, 349.23, 329.63, 329.63, null,
  220.0, null, 329.63, null, 293.66, null, 246.94, 329.63,
  349.23, null, 392.0, null, 523.25, null, 440.0, null,
  293.66, null, 349.23, null, 329.63, 246.94, 220.0, null,
];

const TACTICAL_BASS_BARS = [
  // 16-bar E Minor / Phrygian battlefield ostinato
  82.41, 82.41, 65.41, 73.42, // Em - Em - C  - D
  61.74, 82.41, 98.0, 110.0,  // Bm - Em - G  - Am
  82.41, 87.31, 82.41, 73.42, // Em - F  - Em - D
  65.41, 110.0, 123.47, 82.41,// C  - Am - B7 - Em
];
const TACTICAL_BRASS_STEPS: (number | null)[] = [
  // 32 steps (2 steps per bar = 16 bars)
  164.81, 196.0, 246.94, null, 196.0, 164.81, 146.83, null,
  185.0, 164.81, 246.94, null, 293.66, 261.63, 220.0, null,
  246.94, 261.63, 246.94, 196.0, 246.94, null, 220.0, 196.0,
  196.0, 220.0, 246.94, 293.66, 329.63, 246.94, 164.81, null,
];

export class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private backgroundSuspended = false;
  private volumes: AudioVolumes = { master: 0.75, music: 0.38, sfx: 0.85 };
  private musicMode: MusicMode = 'homepage';
  private combatIntensity = 0; // 0..1

  private activeBiome: string | null = null;
  private ambienceNodes: ActiveAmbienceNodes | null = null;

  private lastWeaponAt: Record<string, number> = {};
  private lastExplosionAt = 0;

  // Dynamic 1935 wartime procedural music state
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  // Lifecycle cleanup handles (visibilitychange + Capacitor appStateChange)
  private lifecycleAttached = false;
  private removeVisibilityListener: (() => void) | null = null;
  private removeAppStateListener: (() => void) | null = null;

  constructor() {
    this.attachLifecycleListeners();
  }

  private normalizeTheme(mode: MusicMode): CanonicalMusicTheme {
    if (mode === 'title' || mode === 'homepage') return 'homepage';
    return mode;
  }

  private attachLifecycleListeners(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVisibilityChange = () => {
        if (document.hidden) {
          this.handleBackgroundPause();
        } else {
          this.handleForegroundResume();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      this.removeVisibilityListener = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    this.removeAppStateListener = registerAppStateListener((isActive) => {
      if (isActive) {
        this.handleForegroundResume();
      } else {
        this.handleBackgroundPause();
      }
    });
  }

  private handleBackgroundPause(): void {
    this.backgroundSuspended = true;
    if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private handleForegroundResume(): void {
    this.backgroundSuspended = false;
    // Never unmute a user-muted session on foreground resume
    if (this.muted) return;
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    this.attachLifecycleListeners();

    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyGains();
      this.buildNoiseBuffer(this.ctx);
      this.startMusicLoop();

      if (this.activeBiome) {
        this.startBiomeAmbienceNodes(this.activeBiome);
      }
    }

    if (!this.backgroundSuspended && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext): void {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.volumes.music, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.03);
    if (this.ambienceGain) {
      // Scale biome bed softly with master & music/sfx presence
      const ambLevel = this.volumes.sfx * 0.45 + this.volumes.music * 0.25;
      this.ambienceGain.gain.setTargetAtTime(ambLevel, now, 0.08);
    }
  }

  public unlock(): void {
    this.ensureCtx();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    const wasMuted = this.muted;
    this.muted = muted;

    if (!muted) {
      // MED-11 fix: unmuting from an initial-muted boot creates & resumes AudioContext cleanly
      const ctx = this.ensureCtx();
      if (ctx) {
        this.applyGains();
        if (this.activeBiome && !this.ambienceNodes) {
          this.startBiomeAmbienceNodes(this.activeBiome);
        }
      }
    } else {
      this.applyGains();
      if (!wasMuted || this.ambienceNodes) {
        this.stopBiomeAmbienceNodes();
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setVolumes(v: Partial<AudioVolumes>): void {
    this.volumes = {
      master: v.master !== undefined ? Math.max(0, Math.min(1, v.master)) : this.volumes.master,
      music: v.music !== undefined ? Math.max(0, Math.min(1, v.music)) : this.volumes.music,
      sfx: v.sfx !== undefined ? Math.max(0, Math.min(1, v.sfx)) : this.volumes.sfx,
    };
    this.applyGains();
  }

  public getMusicMode(): MusicMode {
    return this.musicMode;
  }

  public setMusicMode(mode: MusicMode): void {
    const prevTheme = this.normalizeTheme(this.musicMode);
    const nextTheme = this.normalizeTheme(mode);
    this.musicMode = mode;
    if (nextTheme !== 'tactical') {
      this.combatIntensity = 0;
    }
    if (prevTheme !== nextTheme) {
      this.musicStep = 0;
    }
  }

  public setCombatIntensity(level: number): void {
    this.combatIntensity = Math.max(0, Math.min(1, level));
  }

  public getActiveBiome(): string | null {
    return this.activeBiome;
  }

  /**
   * Starts, switches, or stops the procedural biome ambient soundscape bed.
   * Cleanly stops and disconnects all active nodes when set to null, changed, or muted.
   */
  public setBiomeAmbience(biome: string | null): void {
    const normalized = biome ? biome.trim().toLowerCase() : null;
    if (normalized === this.activeBiome && (normalized === null || this.ambienceNodes !== null)) {
      return;
    }
    this.activeBiome = normalized;
    this.stopBiomeAmbienceNodes();

    if (!normalized || this.muted) return;
    if (this.ctx) {
      this.startBiomeAmbienceNodes(normalized);
    }
  }

  private stopBiomeAmbienceNodes(): void {
    const nodes = this.ambienceNodes;
    if (!nodes) return;
    this.ambienceNodes = null;
    try {
      nodes.source.stop();
    } catch {
      // Already stopped
    }
    try {
      nodes.source.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    for (const f of nodes.filters) {
      try {
        f.disconnect();
      } catch {
        // Ignore
      }
    }
    if (nodes.lfo) {
      try {
        nodes.lfo.stop();
      } catch {
        // Ignore
      }
      try {
        nodes.lfo.disconnect();
      } catch {
        // Ignore
      }
    }
    if (nodes.lfoGain) {
      try {
        nodes.lfoGain.disconnect();
      } catch {
        // Ignore
      }
    }
    try {
      nodes.gain.disconnect();
    } catch {
      // Ignore
    }
  }

  private startBiomeAmbienceNodes(biome: string): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.muted) return;
    this.stopBiomeAmbienceNodes();

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;

    const gain = ctx.createGain();
    const filters: BiquadFilterNode[] = [];
    let lfo: OscillatorNode | undefined;
    let lfoGain: GainNode | undefined;

    const f1 = ctx.createBiquadFilter();
    filters.push(f1);

    let targetLevel = 0.032;

    if (biome === 'snow') {
      // Whistling arctic wind with slow frequency modulation
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(680, now);
      f1.Q.setValueAtTime(2.8, now);
      targetLevel = 0.04;

      lfo = ctx.createOscillator();
      lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.22, now);
      lfoGain.gain.setValueAtTime(190, now);
      lfo.connect(lfoGain).connect(f1.frequency);
      lfo.start(now);
    } else if (biome === 'desert') {
      // Dry sweeping desert wind
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(420, now);
      f1.Q.setValueAtTime(1.5, now);
      targetLevel = 0.036;
    } else if (biome === 'jungle') {
      // Humid tropical rainfall & canopy wash
      f1.type = 'highpass';
      f1.frequency.setValueAtTime(1350, now);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.setValueAtTime(4200, now);
      filters.push(f2);
      targetLevel = 0.028;
    } else if (biome === 'urban') {
      // Distant industrial & frontline artillery rumble
      f1.type = 'lowpass';
      f1.frequency.setValueAtTime(190, now);
      f1.Q.setValueAtTime(1.0, now);
      targetLevel = 0.048;
    } else if (biome === 'mountain') {
      // Crisp alpine ridge gust
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(540, now);
      f1.Q.setValueAtTime(2.2, now);
      targetLevel = 0.036;
    } else if (biome === 'steppe') {
      // Wide open steppe wind
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(340, now);
      f1.Q.setValueAtTime(1.2, now);
      targetLevel = 0.035;
    } else {
      // Plains / temperate countryside breeze
      f1.type = 'lowpass';
      f1.frequency.setValueAtTime(380, now);
      targetLevel = 0.026;
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(targetLevel, now + 0.45);

    let chain: AudioNode = source;
    for (const flt of filters) {
      chain = chain.connect(flt);
    }
    chain.connect(gain).connect(this.ambienceGain);
    source.start(now);

    this.ambienceNodes = { source, filters, gain, lfo, lfoGain };
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;

    this.musicTimer = setInterval(() => {
      if (this.muted || this.backgroundSuspended || !this.ctx || !this.musicGain || this.ctx.state !== 'running') {
        return;
      }
      if (this.volumes.master <= 0.005 || this.volumes.music <= 0.005) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const step = this.musicStep++;
      const theme = this.normalizeTheme(this.musicMode);

      if (theme === 'homepage') {
        this.scheduleHomepageBarStep(ctx, now, step);
      } else if (theme === 'strategic') {
        this.scheduleStrategicBarStep(ctx, now, step);
      } else if (
        theme === 'briefing_imperial' ||
        theme === 'briefing_eurasian' ||
        theme === 'briefing_japanese'
      ) {
        this.scheduleBriefingThemeStep(ctx, now, step, theme);
      } else {
        this.scheduleTacticalBarStep(ctx, now, step);
      }
    }, 440);
  }

  private scheduleHomepageBarStep(ctx: AudioContext, now: number, step: number): void {
    if (!this.musicGain) return;
    const barIdx = Math.floor(step / 2) % HOMEPAGE_BASS_BARS.length;
    const stepInPhrase = step % HOMEPAGE_MELODY_STEPS.length;

    // Warm archival cello/horn chord pad on each bar downbeat (2 steps per bar)
    if (step % 2 === 0) {
      const rootHz = HOMEPAGE_BASS_BARS[barIdx];
      // Root + fifth warm brass/strings dyad
      const freqs = [rootHz, rootHz * 1.498];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freqs[i], now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(i === 0 ? 220 : 340, now);
        const amp = i === 0 ? 0.062 : 0.032;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.92);
        osc.connect(filter).connect(gain).connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.95);
      }
    }

    // Chamber woodwind / archival piano melody across the 16-bar phrase
    const melHz = HOMEPAGE_MELODY_STEPS[stepInPhrase];
    if (melHz !== null) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(melHz, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.038, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  }

  private scheduleStrategicBarStep(ctx: AudioContext, now: number, step: number): void {
    if (!this.musicGain) return;
    const barIdx = Math.floor(step / 2) % STRATEGIC_BASS_BARS.length;
    const stepInPhrase = step % STRATEGIC_MOTIF_STEPS.length;

    // Stately 24-bar Heartland brass & contrabass chord cycle
    if (step % 2 === 0) {
      const rootHz = STRATEGIC_BASS_BARS[barIdx];
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootHz, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(210 + (barIdx % 4) * 20, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.068, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.98);
    }

    // Diplomatic clarion / cartographic bell motif
    const motifHz = STRATEGIC_MOTIF_STEPS[stepInPhrase];
    if (motifHz !== null) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(motifHz, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.034, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.78);
      osc.connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.8);
    }

    // Subtle map-room pulse every 4 steps
    if (step % 4 === 0 && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.Q.setValueAtTime(2.5, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.012, now);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.05);
      src.connect(bp).connect(gain).connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.055);
    }
  }

  private scheduleTacticalBarStep(ctx: AudioContext, now: number, step: number): void {
    if (!this.musicGain) return;
    const intensity = this.combatIntensity;
    const barIdx = Math.floor(step / 2) % TACTICAL_BASS_BARS.length;
    const stepInPhrase = step % TACTICAL_BRASS_STEPS.length;

    // Driving low brass & timpani pulse every bar
    if (step % 2 === 0) {
      const rootHz = TACTICAL_BASS_BARS[barIdx];
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootHz, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(250 + intensity * 380, now);
      const amp = 0.075 + intensity * 0.045;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.88);
    }

    // Military snare cadence scaling dynamically with combatIntensity
    if ((step % 2 === 0 || (intensity > 0.35 && step % 2 === 1)) && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.setValueAtTime(1.6, now);
      const gain = ctx.createGain();
      const accent = step % 4 === 0 ? 1.0 : 0.55;
      gain.gain.setValueAtTime((0.022 + intensity * 0.05) * accent, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
      src.connect(bp).connect(gain).connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.09);
    }

    // War brass counter-melody across the 16-bar phrase (brightens with combatIntensity)
    const brassHz = TACTICAL_BRASS_STEPS[stepInPhrase];
    if (brassHz !== null && (step % 2 === 0 || intensity > 0.25)) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = intensity > 0.55 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(brassHz, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480 + intensity * 520, now);
      const amp = 0.024 + intensity * 0.036;
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }

  public playClick(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playOrder(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playAlert(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.setValueAtTime(480, now + 0.08);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playBuildComplete(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [330, 440, 554.37].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.075, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.15);
    });
  }

  public playUnitReady(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.07, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.12);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.13);
    });
  }

  public playVeterancyUp(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.08, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.18);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.2);
    });
  }

  public playVictoryFanfare(won: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = won ? [293.66, 369.99, 440, 587.33] : [293.66, 261.63, 233.08, 196.0];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(won ? 900 : 480, now + i * 0.14);
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.08, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.36);
      osc.connect(filter).connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.38);
    });
  }

  // --- Audio 2.0 Tactile & Strategic Command SFX ---

  /** Crisp 1935 field radio static burst + Morse squelch acknowledge chirp */
  public playRadioAck(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.Q.setValueAtTime(2.4, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.055, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(bp).connect(ng).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.05);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now + 0.02);
    osc.frequency.setValueAtTime(1560, now + 0.06);
    gain.gain.setValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now + 0.02);
    osc.stop(now + 0.12);
  }

  /** Victory Point captured (friendly brass chime) or lost (enemy minor warning horn) */
  public playVpCapture(friendly: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = friendly ? [523.25, 659.25, 783.99] : [311.13, 261.63, 220.0];

    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = friendly ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(friendly ? 1400 : 540, t);
      gain.gain.setValueAtTime(friendly ? 0.095 : 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(filter).connect(gain).connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Sharp metallic flank armor penetration / ricochet clang */
  public playFlankHit(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1850, now);
    ping.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    pg.gain.setValueAtTime(0.11, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    ping.connect(pg).connect(this.sfxGain);
    ping.start(now);
    ping.stop(now + 0.19);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, now);
      bp.Q.setValueAtTime(4.0, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.085, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(bp).connect(ng).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.1);
    }
  }

  /** Authentic 1935 officer pea-whistle retreat signal (dual vibrato bursts) */
  public playRetreatWhistle(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [0, 0.18].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2820, t);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(28, t);
      lfoGain.gain.setValueAtTime(140, t);

      lfo.connect(lfoGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.065, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain).connect(this.sfxGain!);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.15);
      lfo.stop(t + 0.15);
    });
  }

  /** Deep ominous 1935 declaration-of-war low brass horn */
  public playWarHorn(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [82.41, 123.47].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.linearRampToValueAtTime(520, now + 0.35);
      filter.frequency.exponentialRampToValueAtTime(150, now + 1.1);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.08, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

      osc.connect(filter).connect(gain).connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 1.18);
    });
  }

  /** Monumental multi-stage Atomic Ordinance detonation SFX */
  public playAtomicDetonation(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // 1. Sub-bass shockwave drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(18, now + 1.8);
    subGain.gain.setValueAtTime(0.28, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    sub.connect(subGain).connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 1.95);

    // 2. Initial flash crack + sustained roaring blast wave
    if (this.noiseBuffer) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1200, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.24, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      crack.connect(hp).connect(cg).connect(this.sfxGain);
      crack.start(now);
      crack.stop(now + 0.2);

      const roar = ctx.createBufferSource();
      roar.buffer = this.noiseBuffer;
      roar.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now + 0.05);
      lp.frequency.exponentialRampToValueAtTime(85, now + 2.1);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.linearRampToValueAtTime(0.24, now + 0.08);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      roar.connect(lp).connect(rg).connect(this.sfxGain);
      roar.start(now);
      roar.stop(now + 2.25);
    }
  }

  /** Distinct synthesized WWII weapon signatures per unit class */
  public playWeaponFire(kind: WeaponSfxKind): void {
    const nowMs = Date.now();
    const minGap = kind === 'medium_tank' || kind === 'artillery' ? 140 : 85;
    if (nowMs - (this.lastWeaponAt[kind] ?? 0) < minGap) return;
    this.lastWeaponAt[kind] = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (kind === 'infantry' && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.setValueAtTime(1.1, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      src.connect(bp).connect(gain).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.06);
      return;
    }

    if ((kind === 'mechanized' || kind === 'bunker') && this.noiseBuffer) {
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.055;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1450, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.065, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        src.connect(bp).connect(gain).connect(this.sfxGain);
        src.start(t);
        src.stop(t + 0.045);
      }
      return;
    }

    if (kind === 'anti_tank') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.11);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    if (kind === 'medium_tank') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.25);

      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.1, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(lp).connect(ng).connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.17);
      }
      return;
    }

    if (kind === 'artillery') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(105, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.32);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.35);

      const whistle = ctx.createOscillator();
      const wg = ctx.createGain();
      whistle.type = 'sine';
      whistle.frequency.setValueAtTime(1100, now + 0.08);
      whistle.frequency.exponentialRampToValueAtTime(480, now + 0.36);
      wg.gain.setValueAtTime(0.022, now + 0.08);
      wg.gain.exponentialRampToValueAtTime(0.0005, now + 0.36);
      whistle.connect(wg).connect(this.sfxGain);
      whistle.start(now + 0.08);
      whistle.stop(now + 0.37);
      return;
    }

    // air_recon strafing burst
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playGunshot(): void {
    this.playWeaponFire('infantry');
  }

  public playExplosion(heavy = false): void {
    const nowMs = Date.now();
    if (nowMs - this.lastExplosionAt < (heavy ? 110 : 90)) return;
    this.lastExplosionAt = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.52 : 0.28;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 110 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + dur);
    gain.gain.setValueAtTime(heavy ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(heavy ? 750 : 1100, now);
      lp.frequency.exponentialRampToValueAtTime(120, now + dur);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.19 : 0.1, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(lp).connect(ng).connect(this.sfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }
  }

  private scheduleBriefingThemeStep(
    ctx: AudioContext,
    now: number,
    step: number,
    theme: 'briefing_imperial' | 'briefing_eurasian' | 'briefing_japanese'
  ): void {
    if (!this.musicGain) return;
    const bassBars =
      theme === 'briefing_imperial'
        ? BRIEFING_IMPERIAL_BASS
        : theme === 'briefing_eurasian'
          ? BRIEFING_EURASIAN_BASS
          : BRIEFING_JAPANESE_BASS;
    const melodySteps =
      theme === 'briefing_imperial'
        ? BRIEFING_IMPERIAL_MELODY
        : theme === 'briefing_eurasian'
          ? BRIEFING_EURASIAN_MELODY
          : BRIEFING_JAPANESE_MELODY;

    const barIdx = Math.floor(step / 2) % bassBars.length;
    const rootHz = bassBars[barIdx];

    if (step % 2 === 0) {
      // Resonant chamber pad + subtle march percussion
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = theme === 'briefing_japanese' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(rootHz, now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(theme === 'briefing_imperial' ? 520 : 420, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(flt).connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.88);

      // Ceremonial timpani / taiko pulse on bar 1 & 5
      if (barIdx % 4 === 0) {
        const drum = ctx.createOscillator();
        const dg = ctx.createGain();
        drum.type = 'sine';
        drum.frequency.setValueAtTime(theme === 'briefing_japanese' ? 98 : 84, now);
        drum.frequency.exponentialRampToValueAtTime(42, now + 0.24);
        dg.gain.setValueAtTime(0.055, now);
        dg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        drum.connect(dg).connect(this.musicGain);
        drum.start(now);
        drum.stop(now + 0.28);
      }
    }

    const note = melodySteps[step % melodySteps.length];
    if (note) {
      const lead = ctx.createOscillator();
      const lflt = ctx.createBiquadFilter();
      const lg = ctx.createGain();
      lead.type =
        theme === 'briefing_imperial'
          ? 'sawtooth'
          : theme === 'briefing_eurasian'
            ? 'triangle'
            : 'sine';
      lead.frequency.setValueAtTime(note, now);
      lflt.type = 'lowpass';
      lflt.frequency.setValueAtTime(theme === 'briefing_imperial' ? 1150 : 920, now);
      lg.gain.setValueAtTime(0.001, now);
      lg.gain.linearRampToValueAtTime(theme === 'briefing_imperial' ? 0.042 : 0.052, now + 0.04);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      lead.connect(lflt).connect(lg).connect(this.musicGain);
      lead.start(now);
      lead.stop(now + 0.45);
    }
  }

  /** Crisp 1935 field radio squelch + double Morse pip when a campaign character transmits. */
  public playRadioChirp(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    for (const [offset, freq] of [
      [0, 1280],
      [0.065, 1620],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.075, now + offset + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(g).connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    }
  }

  /** Dramatic steel girder snap + low demolition rumble + river splash when a bridge collapses. */
  public playBridgeCollapse(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(92, now);
    boom.frequency.exponentialRampToValueAtTime(22, now + 0.72);
    bg.gain.setValueAtTime(0.24, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    boom.connect(bg).connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.78);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, now + 0.12);
      bp.frequency.exponentialRampToValueAtTime(180, now + 0.8);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now + 0.12);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
      src.connect(bp).connect(ng).connect(this.sfxGain);
      src.start(now + 0.12);
      src.stop(now + 0.85);
    }
  }

  /** Brief 1935 air-raid warning sweep when bombers enter combat. */
  public playAirSiren(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(740, now + 0.35);
    osc.frequency.linearRampToValueAtTime(380, now + 0.75);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  /** Tears down music scheduler, ambience nodes, and lifecycle listeners (useful for tests/cleanup). */
  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.stopBiomeAmbienceNodes();
    this.removeVisibilityListener?.();
    this.removeVisibilityListener = null;
    this.removeAppStateListener?.();
    this.removeAppStateListener = null;
    this.lifecycleAttached = false;
  }
}

export const audioService = new AudioService();
