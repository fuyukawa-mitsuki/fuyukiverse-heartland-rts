import type { UnitKind } from '../engine/tactical/tacticalTypes';

export type MusicMode = 'title' | 'strategic' | 'tactical';
export type WeaponSfxKind = UnitKind | 'bunker';

export interface AudioVolumes {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
}

class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volumes: AudioVolumes = { master: 0.75, music: 0.38, sfx: 0.85 };
  private musicMode: MusicMode = 'title';
  private combatIntensity = 0; // 0..1

  private lastWeaponAt: Record<string, number> = {};
  private lastExplosionAt = 0;

  // Dynamic 1935 wartime procedural music state
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyGains();
      this.buildNoiseBuffer(this.ctx);
      this.startMusicLoop();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext): void {
    const length = ctx.sampleRate * 1.2;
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
  }

  public unlock(): void {
    this.ensureCtx();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyGains();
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

  public setMusicMode(mode: MusicMode): void {
    this.musicMode = mode;
    if (mode !== 'tactical') this.combatIntensity = 0;
  }

  public setCombatIntensity(level: number): void {
    this.combatIntensity = Math.max(0, Math.min(1, level));
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    // 1935 austere orchestral/radio pulse scheduler (runs every 500ms = 120 BPM eighth-pulse)
    const minorScale = [110.0, 123.47, 130.81, 146.83, 164.81, 174.61, 196.0, 220.0]; // A minor
    const droneSeq = [0, 0, 4, 3, 0, 5, 4, 2];

    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.volumes.master <= 0.005 || this.volumes.music <= 0.005) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const step = this.musicStep++;

      // Deep 1935 brass/cello swell every 4 beats
      if (step % 4 === 0) {
        const rootHz = minorScale[droneSeq[Math.floor(step / 4) % droneSeq.length]];
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(rootHz * (this.musicMode === 'tactical' ? 1 : 0.5), now);

        filter.type = 'lowpass';
        const cutoff =
          this.musicMode === 'tactical'
            ? 240 + this.combatIntensity * 340
            : this.musicMode === 'strategic'
              ? 210
              : 180;
        filter.frequency.setValueAtTime(cutoff, now);

        const amp = this.musicMode === 'tactical' ? 0.09 + this.combatIntensity * 0.04 : 0.07;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.95);

        osc.connect(filter).connect(gain).connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.0);
      }

      // Sparse cartographic telegraph/piano overtone on strategic & title screens
      if (this.musicMode !== 'tactical' && step % 8 === 2) {
        const noteHz = minorScale[(step * 3) % minorScale.length] * 2;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(noteHz, now);
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.8);
        osc.connect(gain).connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.85);
      }

      // Tactical military snare cadence & low brass ostinato scaling with combat intensity
      if (this.musicMode === 'tactical') {
        const intensity = this.combatIntensity;
        // Snare tap on marching cadence
        if ((step % 2 === 0 || (intensity > 0.45 && step % 2 === 1)) && this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1600, now);
          bp.Q.setValueAtTime(1.6, now);
          const gain = ctx.createGain();
          const accent = step % 4 === 0 ? 1.0 : 0.55;
          gain.gain.setValueAtTime((0.025 + intensity * 0.045) * accent, now);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
          src.connect(bp).connect(gain).connect(this.musicGain);
          src.start(now);
          src.stop(now + 0.09);
        }

        // Urgent minor brass pulse when combat is active
        if (intensity > 0.25 && step % 2 === 0) {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const noteIdx = (step / 2) % 4 === 3 ? 5 : 0;
          osc.frequency.setValueAtTime(minorScale[noteIdx] * 1.5, now);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(520 + intensity * 400, now);
          gain.gain.setValueAtTime(0.04 * intensity, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          osc.connect(filter).connect(gain).connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 0.3);
        }
      }
    }, 480);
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
      // Crisp rifle crack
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
      // Rapid dual-pulse heavy MG chatter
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
      // Sharp high-velocity armor-piercing crack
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
      // Heavy 75mm cannon thump + muzzle blast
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
      // Distant booming howitzer + shell whistle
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
}

export const audioService = new AudioService();
