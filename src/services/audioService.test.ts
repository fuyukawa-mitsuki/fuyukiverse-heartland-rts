import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { appStateCallbacks } = vi.hoisted(() => ({
  appStateCallbacks: [] as Array<(isActive: boolean) => void>,
}));

vi.mock('./platformService', () => ({
  registerAppStateListener: vi.fn((cb: (isActive: boolean) => void) => {
    appStateCallbacks.push(cb);
    return () => {
      const idx = appStateCallbacks.indexOf(cb);
      if (idx >= 0) appStateCallbacks.splice(idx, 1);
    };
  }),
}));

import { AudioService } from './audioService';

function createMockParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  };
}

class MockAudioNode {
  connect = vi.fn((dest: unknown) => dest);
  disconnect = vi.fn();
}

class MockGainNode extends MockAudioNode {
  gain = createMockParam(1);
}

class MockBiquadFilterNode extends MockAudioNode {
  type: BiquadFilterType = 'lowpass';
  frequency = createMockParam(350);
  Q = createMockParam(1);
}

class MockOscillatorNode extends MockAudioNode {
  type: OscillatorType = 'sine';
  frequency = createMockParam(440);
  start = vi.fn();
  stop = vi.fn();
}

class MockBufferSourceNode extends MockAudioNode {
  buffer: AudioBuffer | null = null;
  loop = false;
  start = vi.fn();
  stop = vi.fn();
}

class MockAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 1.0;
  sampleRate = 44100;
  destination = new MockAudioNode();

  createdGains: MockGainNode[] = [];
  createdFilters: MockBiquadFilterNode[] = [];
  createdOscillators: MockOscillatorNode[] = [];
  createdBufferSources: MockBufferSourceNode[] = [];

  resume = vi.fn(async () => {
    this.state = 'running';
  });

  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });

  createGain = vi.fn(() => {
    const n = new MockGainNode();
    this.createdGains.push(n);
    return n;
  });

  createBiquadFilter = vi.fn(() => {
    const n = new MockBiquadFilterNode();
    this.createdFilters.push(n);
    return n;
  });

  createOscillator = vi.fn(() => {
    const n = new MockOscillatorNode();
    this.createdOscillators.push(n);
    return n;
  });

  createBufferSource = vi.fn(() => {
    const n = new MockBufferSourceNode();
    this.createdBufferSources.push(n);
    return n;
  });

  createBuffer = vi.fn((_channels: number, length: number, _sampleRate: number) => {
    const data = new Float32Array(length);
    return {
      getChannelData: () => data,
    };
  });
}

describe('AudioService 2.0 — Unmute Lifecycle, Suspend/Resume, Soundtrack, Ambience & SFX', () => {
  let contexts: MockAudioContext[] = [];
  let visibilityListeners: Array<() => void> = [];
  let docHidden = false;
  let svc: AudioService;

  beforeEach(() => {
    vi.useFakeTimers();
    contexts = [];
    visibilityListeners = [];
    appStateCallbacks.length = 0;
    docHidden = false;

    const AudioCtxCtor = vi.fn(() => {
      const ctx = new MockAudioContext();
      contexts.push(ctx);
      return ctx;
    });

    vi.stubGlobal('window', {
      AudioContext: AudioCtxCtor,
      setInterval,
      clearInterval,
    });

    vi.stubGlobal('document', {
      get hidden() {
        return docHidden;
      },
      addEventListener: vi.fn((ev: string, fn: () => void) => {
        if (ev === 'visibilitychange') visibilityListeners.push(fn);
      }),
      removeEventListener: vi.fn((ev: string, fn: () => void) => {
        if (ev === 'visibilitychange') {
          const idx = visibilityListeners.indexOf(fn);
          if (idx >= 0) visibilityListeners.splice(idx, 1);
        }
      }),
    });

    svc = new AudioService();
  });

  afterEach(() => {
    svc.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fixes MED-11: unmuting from an initially muted state creates and resumes AudioContext', () => {
    svc.setMuted(true);
    svc.unlock();
    // Unlock while muted must not create AudioContext
    expect(contexts).toHaveLength(0);

    // Unmuting via setMuted(false) initializes and resumes AudioContext
    svc.setMuted(false);
    expect(contexts).toHaveLength(1);
    expect(contexts[0].resume).toHaveBeenCalled();

    // Also test toggleMute() from a fresh initially-muted service
    const svc2 = new AudioService();
    svc2.setMuted(true);
    svc2.unlock();
    expect(contexts).toHaveLength(1);
    const nextMuted = svc2.toggleMute();
    expect(nextMuted).toBe(false);
    expect(contexts).toHaveLength(2);
    expect(contexts[1].resume).toHaveBeenCalled();
    svc2.dispose();
  });

  it('auto-suspends and resumes AudioContext on document.visibilitychange without unmuting a user-muted session', () => {
    svc.unlock();
    const ctx = contexts[0];
    ctx.state = 'running';

    // Tab hidden -> suspend
    docHidden = true;
    visibilityListeners.forEach((fn) => fn());
    expect(ctx.suspend).toHaveBeenCalledTimes(1);

    // Tab visible -> resume (not user-muted)
    ctx.state = 'suspended';
    docHidden = false;
    visibilityListeners.forEach((fn) => fn());
    expect(ctx.resume).toHaveBeenCalledTimes(2); // 1 from unlock + 1 from resume

    // If user muted, returning to foreground MUST NOT resume or unmute
    svc.setMuted(true);
    ctx.state = 'suspended';
    const resumesBefore = ctx.resume.mock.calls.length;
    docHidden = true;
    visibilityListeners.forEach((fn) => fn());
    docHidden = false;
    visibilityListeners.forEach((fn) => fn());
    expect(svc.isMuted()).toBe(true);
    expect(ctx.resume.mock.calls.length).toBe(resumesBefore);
  });

  it('auto-suspends and resumes AudioContext on Capacitor appStateChange', () => {
    svc.unlock();
    const ctx = contexts[0];
    ctx.state = 'running';
    expect(appStateCallbacks.length).toBeGreaterThan(0);

    // Backgrounded on Android
    appStateCallbacks.forEach((cb) => cb(false));
    expect(ctx.suspend).toHaveBeenCalledTimes(1);

    // Foregrounded on Android
    ctx.state = 'suspended';
    const beforeResume = ctx.resume.mock.calls.length;
    appStateCallbacks.forEach((cb) => cb(true));
    expect(ctx.resume.mock.calls.length).toBe(beforeResume + 1);
  });

  it('transitions cleanly across homepage, strategic, and tactical music modes and schedules multi-phrase audio', () => {
    svc.unlock();
    const ctx = contexts[0];
    ctx.state = 'running';

    svc.setMusicMode('homepage');
    expect(svc.getMusicMode()).toBe('homepage');
    const oscBefore = ctx.createdOscillators.length;
    vi.advanceTimersByTime(1000);
    expect(ctx.createdOscillators.length).toBeGreaterThan(oscBefore);

    svc.setMusicMode('strategic');
    expect(svc.getMusicMode()).toBe('strategic');
    const oscBeforeStrat = ctx.createdOscillators.length;
    vi.advanceTimersByTime(1000);
    expect(ctx.createdOscillators.length).toBeGreaterThan(oscBeforeStrat);

    svc.setMusicMode('tactical');
    svc.setCombatIntensity(0.85);
    expect(svc.getMusicMode()).toBe('tactical');
    const oscBeforeTac = ctx.createdOscillators.length;
    const noiseBeforeTac = ctx.createdBufferSources.length;
    vi.advanceTimersByTime(1000);
    expect(ctx.createdOscillators.length).toBeGreaterThan(oscBeforeTac);
    expect(ctx.createdBufferSources.length).toBeGreaterThan(noiseBeforeTac);
  });

  it('manages biome ambient soundscape lifecycle and disconnects all nodes on change, null, or mute', () => {
    svc.unlock();
    const ctx = contexts[0];
    ctx.state = 'running';

    // Start snow biome (source + filter + LFO + gain)
    svc.setBiomeAmbience('snow');
    expect(svc.getActiveBiome()).toBe('snow');
    expect(ctx.createdBufferSources.length).toBe(1);
    const snowSrc = ctx.createdBufferSources[0];
    expect(snowSrc.loop).toBe(true);
    expect(snowSrc.start).toHaveBeenCalledTimes(1);

    // Switch to jungle -> snow nodes MUST be stopped and disconnected
    svc.setBiomeAmbience('jungle');
    expect(svc.getActiveBiome()).toBe('jungle');
    expect(snowSrc.stop).toHaveBeenCalledTimes(1);
    expect(snowSrc.disconnect).toHaveBeenCalledTimes(1);
    expect(ctx.createdBufferSources.length).toBe(2);
    const jungleSrc = ctx.createdBufferSources[1];

    // Muting stops active biome nodes, unmuting restores the biome
    svc.setMuted(true);
    expect(jungleSrc.stop).toHaveBeenCalledTimes(1);
    expect(jungleSrc.disconnect).toHaveBeenCalledTimes(1);

    svc.setMuted(false);
    expect(ctx.createdBufferSources.length).toBe(3);
    const restoredJungleSrc = ctx.createdBufferSources[2];

    // Setting null stops & clears biome cleanly
    svc.setBiomeAmbience(null);
    expect(svc.getActiveBiome()).toBeNull();
    expect(restoredJungleSrc.stop).toHaveBeenCalledTimes(1);
    expect(restoredJungleSrc.disconnect).toHaveBeenCalledTimes(1);
  });

  it('plays all 6 Audio 2.0 tactile SFX methods without error and schedules audio nodes', () => {
    svc.unlock();
    const ctx = contexts[0];
    ctx.state = 'running';

    const expectNodesCreated = (fn: () => void) => {
      const oscBefore = ctx.createdOscillators.length;
      const srcBefore = ctx.createdBufferSources.length;
      fn();
      const totalNew =
        ctx.createdOscillators.length - oscBefore + (ctx.createdBufferSources.length - srcBefore);
      expect(totalNew).toBeGreaterThan(0);
    };

    expectNodesCreated(() => svc.playRadioAck());
    expectNodesCreated(() => svc.playVpCapture(true));
    expectNodesCreated(() => svc.playVpCapture(false));
    expectNodesCreated(() => svc.playFlankHit());
    expectNodesCreated(() => svc.playRetreatWhistle());
    expectNodesCreated(() => svc.playWarHorn());
    expectNodesCreated(() => svc.playAtomicDetonation());
  });
});
