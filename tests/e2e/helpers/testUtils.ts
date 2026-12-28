import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import type {
  BuildingKind,
  Projectile,
  TacticalBattleConfig,
  TacticalBuilding,
  TacticalTeam,
} from '../../../src/engine/tactical/tacticalTypes';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../../..');

export function repoPath(...segments: string[]): string {
  return path.resolve(REPO_ROOT, ...segments);
}

export function fileExists(relPathFromRoot: string): boolean {
  return fs.existsSync(repoPath(relPathFromRoot));
}

export function readRepoFile(relPathFromRoot: string): string {
  const abs = repoPath(relPathFromRoot);
  if (!fs.existsSync(abs)) {
    throw new Error(`Required file does not exist: ${relPathFromRoot}`);
  }
  return fs.readFileSync(abs, 'utf8');
}

export function readRepoFileSafe(relPathFromRoot: string): string | null {
  const abs = repoPath(relPathFromRoot);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, 'utf8');
}

/**
 * Safely imports a module under the repository root via Vitest's TS/ESM pipeline.
 * Checks fs.existsSync first so missing concurrent milestone modules return null
 * cleanly without crashing Vitest collection.
 */
export async function safeImportSrc<T = Record<string, unknown>>(
  relPathFromRoot: string,
): Promise<T | null> {
  const abs = repoPath(relPathFromRoot);
  if (!fs.existsSync(abs)) return null;
  const mod = (await import(abs)) as T;
  return mod;
}

/**
 * Finds the first exported function matching any candidate name in a module.
 */
export function findExportedFn<T extends (...args: never[]) => unknown>(
  mod: Record<string, unknown> | null | undefined,
  candidateNames: readonly string[],
): T | null {
  if (!mod) return null;
  for (const name of candidateNames) {
    if (typeof mod[name] === 'function') {
      return mod[name] as T;
    }
  }
  return null;
}

export interface MemoryStorage extends Storage {
  setQuotaBytes(limit: number | null): void;
  getUsedBytes(): number;
}

/**
 * Realistic in-memory Storage implementation supporting optional UTF-16 byte quota
 * enforcement (throws QuotaExceededError DOMException matching browser localStorage).
 */
export function createMemoryStorage(quotaBytes: number | null = null): MemoryStorage {
  const store = new Map<string, string>();
  let quota: number | null = quotaBytes;

  const calcBytes = (extraKey?: string, extraVal?: string): number => {
    let total = 0;
    for (const [k, v] of store.entries()) {
      if (k === extraKey) continue;
      total += (k.length + v.length) * 2;
    }
    if (extraKey !== undefined && extraVal !== undefined) {
      total += (extraKey.length + extraVal.length) * 2;
    }
    return total;
  };

  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      const strVal = String(value);
      if (quota !== null && calcBytes(key, strVal) > quota) {
        const err = new Error('The quota has been exceeded.');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, strVal);
    },
    setQuotaBytes(limit: number | null) {
      quota = limit;
    },
    getUsedBytes() {
      return calcBytes();
    },
  };
}

export interface MockAudioContextTracker {
  instances: MockAudioContextInstance[];
}

export interface MockAudioContextInstance {
  state: 'running' | 'suspended' | 'closed';
  currentTime: number;
  sampleRate: number;
  suspendCount: number;
  resumeCount: number;
  oscillatorsCreated: number;
  suspend(): Promise<void>;
  resume(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Installs minimal browser globals (localStorage, window, document, AudioContext)
 * for exercising real client services inside Vitest's node environment.
 * Always pair with `vi.unstubAllGlobals()` in `afterEach`.
 */
export function stubBrowserGlobals(options?: {
  quotaBytes?: number | null;
  initialHash?: string;
}): {
  storage: MemoryStorage;
  audioTracker: MockAudioContextTracker;
  dispatchDocumentEvent: (type: string) => void;
  dispatchWindowEvent: (type: string) => void;
  setDocumentHidden: (hidden: boolean) => void;
} {
  const storage = createMemoryStorage(options?.quotaBytes ?? null);
  const audioTracker: MockAudioContextTracker = { instances: [] };

  const makeAudioParam = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const makeAudioNode = () => ({
    gain: makeAudioParam(),
    frequency: makeAudioParam(),
    Q: makeAudioParam(),
    detune: makeAudioParam(),
    type: 'sine',
    buffer: null as unknown,
    loop: false,
    connect: vi.fn(function (this: unknown) {
      return this;
    }),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as null | (() => void),
  });

  class FakeAudioContext implements MockAudioContextInstance {
    state: 'running' | 'suspended' | 'closed' = 'running';
    currentTime = 0;
    sampleRate = 44100;
    suspendCount = 0;
    resumeCount = 0;
    oscillatorsCreated = 0;
    destination = makeAudioNode();

    constructor() {
      audioTracker.instances.push(this);
    }

    createGain() {
      return makeAudioNode();
    }
    createOscillator() {
      this.oscillatorsCreated += 1;
      return makeAudioNode();
    }
    createBiquadFilter() {
      return makeAudioNode();
    }
    createDynamicsCompressor() {
      return makeAudioNode();
    }
    createStereoPanner() {
      return { ...makeAudioNode(), pan: makeAudioParam() };
    }
    createBuffer(_channels: number, length: number, _sampleRate: number) {
      const data = new Float32Array(Math.max(1, length));
      return {
        length,
        getChannelData: () => data,
      };
    }
    createBufferSource() {
      return makeAudioNode();
    }
    async suspend() {
      this.suspendCount += 1;
      this.state = 'suspended';
    }
    async resume() {
      this.resumeCount += 1;
      this.state = 'running';
    }
    async close() {
      this.state = 'closed';
    }
  }

  const docListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const winListeners = new Map<string, Set<(...args: unknown[]) => void>>();

  const fakeDocument = {
    hidden: false,
    visibilityState: 'visible' as 'visible' | 'hidden',
    addEventListener(type: string, fn: (...args: unknown[]) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (...args: unknown[]) => void) {
      docListeners.get(type)?.delete(fn);
    },
    createElement: vi.fn(() => ({
      href: '',
      download: '',
      target: '',
      rel: '',
      click: vi.fn(),
      remove: vi.fn(),
      style: {},
    })),
    body: {
      appendChild: vi.fn(),
      removeChild: vi.fn(),
    },
  };

  const fakeWindow = {
    localStorage: storage,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    AudioContext: FakeAudioContext,
    webkitAudioContext: FakeAudioContext,
    location: {
      hash: options?.initialHash ?? '',
      href: `http://localhost/${options?.initialHash ?? ''}`,
    },
    open: vi.fn(),
    addEventListener(type: string, fn: (...args: unknown[]) => void) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (...args: unknown[]) => void) {
      winListeners.get(type)?.delete(fn);
    },
  };

  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('document', fakeDocument);
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('AudioContext', FakeAudioContext);

  return {
    storage,
    audioTracker,
    dispatchDocumentEvent(type: string) {
      for (const fn of docListeners.get(type) ?? []) fn({ type });
    },
    dispatchWindowEvent(type: string) {
      for (const fn of winListeners.get(type) ?? []) fn({ type });
    },
    setDocumentHidden(hidden: boolean) {
      fakeDocument.hidden = hidden;
      fakeDocument.visibilityState = hidden ? 'hidden' : 'visible';
      for (const fn of docListeners.get('visibilitychange') ?? []) fn({ type: 'visibilitychange' });
    },
  };
}

export type ExtendedTacticalBattleConfig = TacticalBattleConfig & {
  aiDifficulty?: 'recruit' | 'commander' | 'marshal';
  mapPreset?: 'standard' | 'river_crossing' | 'urban_fortress' | 'open_steppe' | 'mountain_pass';
  unlockedUnits?: string[];
  playerVisionBonus?: number;
  enemyVisionBonus?: number;
  playerAtomicUnlocked?: boolean;
  enemyAtomicUnlocked?: boolean;
  playerStartVetBonus?: number;
  enemyStartVetBonus?: number;
  startingReqBonus?: number;
  startingTickets?: number;
  mapSeed?: number;
};

export function makeBattleConfig(
  overrides: Partial<ExtendedTacticalBattleConfig> = {},
): ExtendedTacticalBattleConfig {
  return {
    mode: 'skirmish',
    provinceId: 'skirmish_e2e',
    provinceNameEn: 'Heartland Proving Ground',
    provinceNameTh: 'สนามทดสอบฮาร์ทแลนด์',
    biome: 'plains',
    playerFaction: 'GBR',
    enemyFaction: 'DEU',
    playerIsAttacker: true,
    playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
    enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
    fortLevel: 0,
    playerAttackMult: 1,
    playerDefenseMult: 1,
    enemyAttackMult: 1,
    enemyDefenseMult: 1,
    seed: 193501,
    ...overrides,
  };
}

export function makeBuilding(overrides: Partial<TacticalBuilding> & { id: string; kind: BuildingKind; gx: number; gy: number }): TacticalBuilding {
  return {
    team: 'player',
    factionId: 'GBR',
    hp: 400,
    maxHp: 400,
    cooldown: 0,
    queue: [],
    rallyPoint: { x: overrides.gx + 2, y: overrides.gy + 2 },
    selected: false,
    buildProgress: 1,
    ...overrides,
  };
}

export function makeProjectile(
  overrides: Partial<Projectile> & { id: string; team: TacticalTeam; x: number; y: number; targetX: number; targetY: number },
): Projectile {
  return {
    weaponKind: 'infantry',
    fromX: overrides.x,
    fromY: overrides.y,
    speed: 100,
    damage: 25,
    splashRadius: 0,
    suppressionAmount: 0,
    color: 0xffcc00,
    ...overrides,
  };
}

