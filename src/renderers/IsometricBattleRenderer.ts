import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { FACTIONS, FactionId } from '../data/factions';
import {
  FactionArtSetId,
  getBuildingSpriteUrl,
  getUnitSpriteUrl,
  getUniversalBuildingSpriteUrl,
  getUniversalUnitSpriteUrl,
  resolveFactionArtSet,
} from '../data/factionSprites';
import { BiomeType } from '../data/worldMap';
import type { GraphicsQuality, HealthBarMode } from '../store/gameStore';
import {
  gridToIso,
  HALF_TILE_H,
  HALF_TILE_W,
  isoDepthKey,
  isoToGrid,
  Point2D,
} from '../engine/tactical/isoMath';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  TacticalBridge,
  TacticalState,
  UNIT_BLUEPRINTS,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import {
  areEntitiesHostile,
  canPlaceBuilding,
  getBridgeCenter,
  getBuildingCenter,
} from '../engine/tactical/tacticalEngine';

export type ArmedOrderMode = 'none' | 'attack_move' | 'patrol' | 'guard';

export interface IsometricRendererCallbacks {
  onSelectEntities: (unitIds: string[], buildingId: string | null) => void;
  onRightClickGround: (gx: number, gy: number, attackMove: boolean) => void;
  onRightClickEnemy: (entityId: string) => void;
  onPlaceBuildingClick: (gx: number, gy: number) => void;
  onAbilityTargetClick: (gx: number, gy: number) => void;
  onAtomicTargetClick?: (gx: number, gy: number) => void;
  onPatrolTargetClick?: (gx: number, gy: number) => void;
  onGuardTargetClick?: (target: { entityId?: string; x: number; y: number }) => void;
  onSelectBridge?: (bridgeId: string | null) => void;
  onRightClickBridge?: (bridgeId: string) => void;
}

interface BiomeTheme {
  baseHex: string;
  patchA: string;
  patchB: string;
  mudHex: string;
  roadHex: string;
  roadEdge: string;
  foliageDark: string;
  foliageMid: string;
  foliageHi: string;
  rockHex: string;
  weatherColor: number;
  weatherKind: 'rain' | 'snow' | 'dust' | 'ash';
}

const BIOME_THEMES: Record<BiomeType, BiomeTheme> = {
  plains: {
    baseHex: '#4b5b39',
    patchA: '#3f4f2f',
    patchB: '#5a6841',
    mudHex: '#594b38',
    roadHex: '#76654e',
    roadEdge: '#5b4d3a',
    foliageDark: '#1f331c',
    foliageMid: '#2d4726',
    foliageHi: '#426036',
    rockHex: '#5a5650',
    weatherColor: 0xdce6f2,
    weatherKind: 'rain',
  },
  urban: {
    baseHex: '#535852',
    patchA: '#464b46',
    patchB: '#62665f',
    mudHex: '#4f463d',
    roadHex: '#3a3e42',
    roadEdge: '#56595b',
    foliageDark: '#263424',
    foliageMid: '#374734',
    foliageHi: '#4d5d47',
    rockHex: '#686b6e',
    weatherColor: 0xcbd5e1,
    weatherKind: 'ash',
  },
  desert: {
    baseHex: '#b49460',
    patchA: '#a3814e',
    patchB: '#c3a470',
    mudHex: '#8d6c41',
    roadHex: '#8c6f46',
    roadEdge: '#745935',
    foliageDark: '#4d5529',
    foliageMid: '#636c34',
    foliageHi: '#7c8444',
    rockHex: '#7c6244',
    weatherColor: 0xe6cfa2,
    weatherKind: 'dust',
  },
  steppe: {
    baseHex: '#6d6f42',
    patchA: '#5f6138',
    patchB: '#7d7b4b',
    mudHex: '#62523a',
    roadHex: '#7a684d',
    roadEdge: '#5e503b',
    foliageDark: '#2f3d20',
    foliageMid: '#43522d',
    foliageHi: '#5a683b',
    rockHex: '#625d54',
    weatherColor: 0xd8cba8,
    weatherKind: 'dust',
  },
  mountain: {
    baseHex: '#585c57',
    patchA: '#4a4e4a',
    patchB: '#686b64',
    mudHex: '#4f483e',
    roadHex: '#6c6152',
    roadEdge: '#51493e',
    foliageDark: '#1f3322',
    foliageMid: '#2e4731',
    foliageHi: '#435e45',
    rockHex: '#42464a',
    weatherColor: 0xe2e8f0,
    weatherKind: 'ash',
  },
  jungle: {
    baseHex: '#2f4d32',
    patchA: '#253f28',
    patchB: '#3b5c3b',
    mudHex: '#493c2b',
    roadHex: '#69533b',
    roadEdge: '#4d3c2a',
    foliageDark: '#142c19',
    foliageMid: '#1f4225',
    foliageHi: '#345c36',
    rockHex: '#484f4c',
    weatherColor: 0xbfdbfe,
    weatherKind: 'rain',
  },
  snow: {
    baseHex: '#bac3cc',
    patchA: '#aeb8c2',
    patchB: '#cad2da',
    mudHex: '#7e7d78',
    roadHex: '#70767f',
    roadEdge: '#596069',
    foliageDark: '#223836',
    foliageMid: '#314c49',
    foliageHi: '#486561',
    rockHex: '#616a73',
    weatherColor: 0xf8fafc,
    weatherKind: 'snow',
  },
};

const ALL_BUILDING_KINDS: BuildingKind[] = [
  'hq',
  'barracks',
  'armor_foundry',
  'artillery_battery',
  'bunker',
  'supply_depot',
  'naval_pier',
  'airfield',
];

const ALL_UNIT_KINDS: UnitKind[] = [
  'infantry',
  'anti_tank',
  'mechanized',
  'medium_tank',
  'artillery',
  'air_recon',
  'gunboat',
  'monitor',
  'fighter',
  'dive_bomber',
];

const CHUNK_SIZE = 32;
const MAX_CACHED_CHUNKS = 18;
const VIEWPORT_FOG_W = 640;
const VIEWPORT_FOG_H = 384;

interface TerrainChunk {
  key: string;
  cx: number;
  cy: number;
  texture: Texture;
  sprite: Sprite;
  terrainVersion: number;
  lastUsedFrame: number;
}

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1935;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

interface BuildingRenderNode {
  container: Container;
  footG: Graphics;
  sprite: Sprite | null;
  fallbackG: Graphics;
  scafG: Graphics;
  smokeG: Graphics;
  hudG: Graphics;
  kind: BuildingKind;
  textureKey: string | null;
}

interface UnitRenderNode {
  container: Container;
  baseG: Graphics;
  sprite: Sprite | null;
  fallbackG: Graphics;
  propG: Graphics;
  hudG: Graphics;
  badgeText: Text;
  lastBadgeStr: string;
  kind: UnitKind;
  textureKey: string | null;
}

interface VpRenderNode {
  container: Container;
  g: Graphics;
}

interface CalloutRenderNode {
  text: Text;
  color: number;
}

const FOG_DOWNSAMPLE = 4;

export class IsometricBattleRenderer {
  private app: Application;
  private worldContainer: Container;
  private terrainLayer: Container;
  private bridgeLayer: Graphics;
  private decalLayer: Graphics;
  private orderLayer: Graphics;
  private vpLayer: Container;
  private entityLayer: Container;
  private fxLayer: Graphics;
  private calloutLayer: Container;
  private fogContainer: Container;
  private ghostLayer: Graphics;
  private weatherLayer: Graphics;
  private selectionBoxLayer: Graphics;

  // Persistent zero-leak entity/VFX pools (CRIT-01)
  private buildingNodes = new Map<string, BuildingRenderNode>();
  private unitNodes = new Map<string, UnitRenderNode>();
  private vpNodes = new Map<string, VpRenderNode>();
  private sectorNodes = new Map<string, VpRenderNode>();
  private calloutNodes = new Map<string, CalloutRenderNode>();
  private badgeTextStyle: TextStyle;
  private calloutStyleCache = new Map<number, TextStyle>();

  // On-demand per-faction texture caches keyed by `${artSet}:${kind}`
  private bldTextures = new Map<string, Texture>();
  private unitTextures = new Map<string, Texture>();
  private loadedArtSets = new Set<FactionArtSetId>();
  private loadingArtSets = new Set<FactionArtSetId>();
  private terrainTexture: Texture | null = null;
  private terrainSprite: Sprite | null = null;
  private terrainChunks = new Map<string, TerrainChunk>();
  private lastTerrainVersion = -1;
  private frameCount = 0;
  private selectedBridgeId: string | null = null;
  private terrainBounds = { minIsoX: -1376, maxIsoX: 1376, minIsoY: -96, maxIsoY: 1376, canvasW: 2752, canvasH: 1472 };

  private fogCanvas: HTMLCanvasElement | null = null;
  private fogCtx: CanvasRenderingContext2D | null = null;
  private fogTexture: Texture | null = null;
  private fogSprite: Sprite | null = null;
  private lastFogVersion = -1;
  private lastFogCamKey = '';

  private callbacks: IsometricRendererCallbacks;
  private latestState: TacticalState | null = null;
  private hoverGrid = { x: 20, y: 20 };

  private keysDown = new Set<string>();
  private hotkeysBlocked = false;
  private isBoxSelecting = false;
  private boxStart = { x: 0, y: 0 };
  private boxCurrent = { x: 0, y: 0 };
  private isPanning = false;
  private panStart = { x: 0, y: 0 };
  private worldStart = { x: 0, y: 0 };

  // Lifecycle guards (HIGH-01)
  private initialized = false;
  private destroyed = false;
  private terrainBaked = false;

  // Base camera coordinates + inertial velocity (MED-07)
  private camX = 0;
  private camY = 0;
  private camVelX = 0;
  private camVelY = 0;
  private camScale = 0.92;

  private quality: GraphicsQuality = 'high';
  private panSpeed = 1.0;
  private healthBarMode: HealthBarMode = 'always';
  private colorblindPalette = false;
  private weatherParticles: WeatherParticle[] = [];
  private touchMode: 'select' | 'order' | 'pan' = 'select';
  private armedOrderMode: ArmedOrderMode = 'none';
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  // Stored event listener cleanup callbacks (CRIT-02)
  private cleanupListeners: (() => void)[] = [];

  constructor(callbacks: IsometricRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.terrainLayer = new Container();
    this.bridgeLayer = new Graphics();
    this.decalLayer = new Graphics();
    this.orderLayer = new Graphics();
    this.vpLayer = new Container();
    this.entityLayer = new Container();
    this.entityLayer.sortableChildren = true;
    this.fxLayer = new Graphics();
    this.calloutLayer = new Container();
    this.fogContainer = new Container();
    this.ghostLayer = new Graphics();
    this.weatherLayer = new Graphics();
    this.selectionBoxLayer = new Graphics();

    this.badgeTextStyle = new TextStyle({
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 9,
      fill: 0xfef08a,
      fontWeight: '900',
      stroke: { color: 0x111111, width: 2.5 },
    });
  }

  private getCalloutStyle(color: number): TextStyle {
    let style = this.calloutStyleCache.get(color);
    if (!style) {
      style = new TextStyle({
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
        fontWeight: '900',
        fill: color,
        stroke: { color: 0x111111, width: 3 },
      });
      this.calloutStyleCache.set(color, style);
    }
    return style;
  }

  async init(mountEl: HTMLElement, initialState: TacticalState, quality: GraphicsQuality = 'high'): Promise<void> {
    this.latestState = initialState;
    this.mountEl = mountEl;
    this.quality = quality;

    await this.app.init({
      resizeTo: mountEl,
      backgroundColor: 0x0b0f14,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    // HIGH-01: Guard StrictMode unmount during async app.init()
    if (this.destroyed) {
      try {
        this.app.destroy(true, { children: true });
      } catch {
        // Ignore cleanup errors
      }
      return;
    }

    this.initialized = true;
    mountEl.innerHTML = '';
    mountEl.appendChild(this.app.canvas);

    this.worldContainer.addChild(
      this.terrainLayer,
      this.bridgeLayer,
      this.decalLayer,
      this.orderLayer,
      this.vpLayer,
      this.entityLayer,
      this.fxLayer,
      this.calloutLayer,
      this.fogContainer,
      this.ghostLayer
    );
    this.app.stage.addChild(this.worldContainer, this.weatherLayer, this.selectionBoxLayer);

    this.computeTerrainBounds(initialState);

    // Center camera over actual Player HQ (works for 40x40 and 128..512 multi-spawn maps!)
    const playerHQ = initialState.buildings.find(
      (b) => (b.ownerSlotId ?? (b.team === 'player' ? 0 : 1)) === 0 && b.kind === 'hq'
    );
    const hqPt = playerHQ ? getBuildingCenter(playerHQ) : { x: 9, y: Math.max(9, initialState.height - 10) };
    const startIso = gridToIso(hqPt.x, hqPt.y);
    this.camScale = initialState.width > 64 ? 0.88 : 0.95;
    this.camX = mountEl.clientWidth / 2 - startIso.x * this.camScale;
    this.camY = mountEl.clientHeight / 2 - startIso.y * this.camScale;
    this.clampCamera();
    this.applyCamera(0, 0);

    this.initTerrain(initialState);
    this.initSmoothFogCanvas(initialState);
    this.updateSmoothFogCanvas(initialState);
    this.initWeatherParticles(initialState.config.biome);
    this.attachControls(mountEl);

    const allFactions = new Set<FactionId>([
      initialState.config.playerFaction,
      initialState.config.enemyFaction,
    ]);
    if (initialState.slots) {
      for (const s of initialState.slots) allFactions.add(s.factionId);
    }
    await this.loadSpritesForFactions(Array.from(allFactions));
  }

  public setSelectedBridgeId(bridgeId: string | null): void {
    this.selectedBridgeId = bridgeId;
  }

  public setQuality(q: GraphicsQuality): void {
    this.quality = q;
    if (this.latestState) {
      this.initWeatherParticles(this.latestState.config.biome);
    }
  }

  public setDisplayOptions(opts: {
    panSpeed?: number;
    healthBarMode?: HealthBarMode;
    colorblindPalette?: boolean;
  }): void {
    if (typeof opts.panSpeed === 'number') this.panSpeed = Math.max(0.5, Math.min(2.0, opts.panSpeed));
    if (opts.healthBarMode) this.healthBarMode = opts.healthBarMode;
    if (typeof opts.colorblindPalette === 'boolean') this.colorblindPalette = opts.colorblindPalette;
  }

  public setHotkeysBlocked(blocked: boolean): void {
    this.hotkeysBlocked = blocked;
    if (blocked) {
      this.keysDown.clear();
      this.camVelX = 0;
      this.camVelY = 0;
    }
  }

  public setArmedOrderMode(mode: ArmedOrderMode): void {
    this.armedOrderMode = mode;
    if (this.initialized && this.app.canvas) {
      this.app.canvas.style.cursor = mode !== 'none' ? 'crosshair' : 'default';
    }
  }

  public setAttackMoveArmed(armed: boolean): void {
    this.setArmedOrderMode(armed ? 'attack_move' : 'none');
  }

  private clampCamera(): void {
    if (!this.mountEl) return;
    const w = this.mountEl.clientWidth || 1280;
    const h = this.mountEl.clientHeight || 720;
    const b = this.terrainBounds;
    const margin = 120;

    const minCamX = w - b.maxIsoX * this.camScale - margin;
    const maxCamX = -b.minIsoX * this.camScale + margin;
    const minCamY = h - b.maxIsoY * this.camScale - margin;
    const maxCamY = -b.minIsoY * this.camScale + margin;

    if (minCamX <= maxCamX) {
      this.camX = Math.max(minCamX, Math.min(maxCamX, this.camX));
    } else {
      this.camX = (minCamX + maxCamX) * 0.5;
    }
    if (minCamY <= maxCamY) {
      this.camY = Math.max(minCamY, Math.min(maxCamY, this.camY));
    } else {
      this.camY = (minCamY + maxCamY) * 0.5;
    }
  }

  private applyCamera(shakeX: number, shakeY: number): void {
    this.worldContainer.scale.set(this.camScale);
    this.worldContainer.x = this.camX + shakeX;
    this.worldContainer.y = this.camY + shakeY;
  }

  private async loadSpritesForFactions(factionIds: FactionId[]): Promise<void> {
    const setsToLoad = new Set<FactionArtSetId>(['universal']);
    for (const fid of factionIds) {
      setsToLoad.add(resolveFactionArtSet(fid));
    }

    const pendingSets: FactionArtSetId[] = [];
    for (const artSet of setsToLoad) {
      if (!this.loadedArtSets.has(artSet) && !this.loadingArtSets.has(artSet)) {
        this.loadingArtSets.add(artSet);
        pendingSets.push(artSet);
      }
    }
    if (pendingSets.length === 0) return;

    const entries: Array<{ group: 'bld' | 'unit'; cacheKey: string; url: string }> = [];
    for (const artSet of pendingSets) {
      for (const kind of ALL_BUILDING_KINDS) {
        entries.push({
          group: 'bld',
          cacheKey: `${artSet}:${kind}`,
          url: artSet === 'universal' ? getUniversalBuildingSpriteUrl(kind) : getBuildingSpriteUrl(artSet, kind),
        });
      }
      for (const kind of ALL_UNIT_KINDS) {
        entries.push({
          group: 'unit',
          cacheKey: `${artSet}:${kind}`,
          url: artSet === 'universal' ? getUniversalUnitSpriteUrl(kind) : getUnitSpriteUrl(artSet, kind),
        });
      }
    }

    await Promise.all(
      entries.map(async (entry) => {
        try {
          const tex = await Assets.load<Texture>(entry.url);
          if (this.destroyed) return;
          if (entry.group === 'bld') this.bldTextures.set(entry.cacheKey, tex);
          else this.unitTextures.set(entry.cacheKey, tex);
        } catch {
          // Graceful fallback to universal sprite or procedural shape
        }
      })
    );

    if (this.destroyed) return;
    for (const artSet of pendingSets) {
      this.loadingArtSets.delete(artSet);
      this.loadedArtSets.add(artSet);
    }
  }

  private resolveBuildingTexture(factionId: FactionId, kind: BuildingKind): { tex: Texture; key: string } | null {
    const artSet = resolveFactionArtSet(factionId);
    if (!this.loadedArtSets.has(artSet) && !this.loadingArtSets.has(artSet)) {
      void this.loadSpritesForFactions([factionId]);
    }
    const facKey = `${artSet}:${kind}`;
    const facTex = this.bldTextures.get(facKey);
    if (facTex) return { tex: facTex, key: facKey };
    const univKey = `universal:${kind}`;
    const univTex = this.bldTextures.get(univKey);
    return univTex ? { tex: univTex, key: univKey } : null;
  }

  private resolveUnitTexture(factionId: FactionId, kind: UnitKind): { tex: Texture; key: string } | null {
    const artSet = resolveFactionArtSet(factionId);
    if (!this.loadedArtSets.has(artSet) && !this.loadingArtSets.has(artSet)) {
      void this.loadSpritesForFactions([factionId]);
    }
    const facKey = `${artSet}:${kind}`;
    const facTex = this.unitTextures.get(facKey);
    if (facTex) return { tex: facTex, key: facKey };
    const univKey = `universal:${kind}`;
    const univTex = this.unitTextures.get(univKey);
    return univTex ? { tex: univTex, key: univKey } : null;
  }

  public setTouchMode(mode: 'select' | 'order' | 'pan'): void {
    this.touchMode = mode;
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.initialized || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.camScale;
    const newScale = Math.max(0.45, Math.min(1.85, oldScale * factor));
    const ratio = newScale / oldScale;
    this.camScale = newScale;
    this.camX = cx - (cx - this.camX) * ratio;
    this.camY = cy - (cy - this.camY) * ratio;
    this.clampCamera();
    this.applyCamera(0, 0);
  }

  public centerOnGrid(gx: number, gy: number): void {
    if (this.destroyed || !this.initialized || !this.mountEl) return;
    const iso = gridToIso(gx, gy);
    this.camX = this.mountEl.clientWidth / 2 - iso.x * this.camScale;
    this.camY = this.mountEl.clientHeight / 2 - iso.y * this.camScale;
    this.camVelX = 0;
    this.camVelY = 0;
    this.clampCamera();
    this.applyCamera(0, 0);
  }

  /** LOW-07: Exact 4-corner rotated isometric camera viewport polygon in grid coordinates */
  public getVisibleGridPolygon(): Point2D[] | null {
    if (this.destroyed || !this.initialized || !this.mountEl) return null;
    const w = this.mountEl.clientWidth;
    const h = this.mountEl.clientHeight;
    return [
      { sx: 0, sy: 0 },
      { sx: w, sy: 0 },
      { sx: w, sy: h },
      { sx: 0, sy: h },
    ].map(({ sx, sy }) => {
      const wx = (sx - this.camX) / this.camScale;
      const wy = (sy - this.camY) / this.camScale;
      return isoToGrid(wx, wy);
    });
  }

  /** Axis-aligned bounding box of visible grid coordinates (legacy helper) */
  public getVisibleGridBounds(): { minX: number; maxX: number; minY: number; maxY: number } | null {
    const poly = this.getVisibleGridPolygon();
    if (!poly) return null;
    const xs = poly.map((c) => c.x);
    const ys = poly.map((c) => c.y);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  }

  private computeTerrainBounds(state: TacticalState): void {
    const pad = 96;
    const minIsoX = -state.height * HALF_TILE_W - pad;
    const maxIsoX = state.width * HALF_TILE_W + pad;
    const minIsoY = -pad;
    const maxIsoY = (state.width + state.height) * HALF_TILE_H + pad;
    const canvasW = Math.ceil(maxIsoX - minIsoX);
    const canvasH = Math.ceil(maxIsoY - minIsoY);
    this.terrainBounds = { minIsoX, maxIsoX, minIsoY, maxIsoY, canvasW, canvasH };
  }

  private clearTerrainCaches(): void {
    if (this.terrainSprite) {
      this.terrainLayer.removeChild(this.terrainSprite);
      this.terrainSprite.destroy();
      this.terrainSprite = null;
    }
    if (this.terrainTexture) {
      this.terrainTexture.destroy(true);
      this.terrainTexture = null;
    }
    for (const chunk of this.terrainChunks.values()) {
      this.terrainLayer.removeChild(chunk.sprite);
      chunk.sprite.destroy();
      chunk.texture.destroy(true);
    }
    this.terrainChunks.clear();
  }

  private initTerrain(state: TacticalState): void {
    this.computeTerrainBounds(state);
    this.clearTerrainCaches();
    this.lastTerrainVersion = state.terrainVersion ?? 0;
    if (state.width <= 48 && state.height <= 48) {
      this.bakeSingleTerrain(state);
    } else {
      // Stream initial visible 32x32 chunks immediately
      this.updateTerrainChunks(state, 12);
    }
    this.terrainBaked = true;
  }

  /**
   * Shared organic Company of Heroes–style painted battlefield renderer for either
   * a full 40x40 map or a single 32x32 virtual terrain chunk (guaranteed < 2200px WebGL texture).
   */
  private paintTerrainRegion(
    state: TacticalState,
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    minIsoX: number,
    minIsoY: number,
    canvasW: number,
    canvasH: number,
    seed: number,
    drawPerimeter: boolean
  ): void {
    const theme = BIOME_THEMES[state.config.biome];
    const rand = seededRand(seed);
    const spanW = Math.max(1, x1 - x0);
    const spanH = Math.max(1, y1 - y0);
    const areaScale = (spanW * spanH) / (40 * 40);

    const toC = (gx: number, gy: number) => {
      const p = gridToIso(gx, gy);
      return { x: p.x - minIsoX, y: p.y - minIsoY };
    };

    const top = toC(x0, y0);
    const right = toC(x1, y0);
    const bottom = toC(x1, y1);
    const left = toC(x0, y1);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(right.x, right.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.lineTo(left.x, left.y);
    ctx.closePath();
    ctx.clip();

    // 1. Rich continuous base ground fill
    ctx.fillStyle = theme.baseHex;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 2. Layered organic biome macro-patches
    const patchCount = Math.max(60, Math.round(280 * areaScale));
    for (let i = 0; i < patchCount; i++) {
      const gx = x0 + rand() * spanW;
      const gy = y0 + rand() * spanH;
      const c = toC(gx, gy);
      const rx = 38 + rand() * 105;
      const ry = rx * (0.42 + rand() * 0.16);
      const color = i % 3 === 0 ? theme.patchA : i % 3 === 1 ? theme.patchB : theme.mudHex;

      const grad = ctx.createRadialGradient(c.x, c.y, rx * 0.08, c.x, c.y, rx);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.save();
      ctx.globalAlpha = i % 3 === 2 ? 0.24 : 0.42;
      ctx.translate(c.x, c.y);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    // 3. Organic micro-speckle texture
    const speckCount = Math.max(500, Math.round(2400 * areaScale));
    for (let i = 0; i < speckCount; i++) {
      const gx = x0 + rand() * spanW;
      const gy = y0 + rand() * spanH;
      const c = toC(gx, gy);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,240,0.06)' : 'rgba(10,12,8,0.11)';
      ctx.fillRect(c.x, c.y, 1.5 + rand() * 3.5, 1 + rand() * 2);
    }

    // 4. Continuous seamless WWII dirt road network (padded by 1 tile so seams connect cleanly)
    const isRoad = (x: number, y: number) => {
      if (x < 0 || x >= state.width || y < 0 || y >= state.height) return false;
      const t = state.tiles[y * state.width + x];
      return t === 'road' || t === 'bridge';
    };

    const rx0 = Math.max(0, x0 - 1);
    const ry0 = Math.max(0, y0 - 1);
    const rx1 = Math.min(state.width, x1 + 1);
    const ry1 = Math.min(state.height, y1 + 1);

    const strokeRoadNetwork = (color: string, width: number, alpha: number, ox = 0, oy = 0) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let gy = ry0; gy < ry1; gy++) {
        for (let gx = rx0; gx < rx1; gx++) {
          if (!isRoad(gx, gy)) continue;
          const a = toC(gx + 0.5, gy + 0.5);
          let linked = false;
          const dirs = [
            [1, 0],
            [0, 1],
            [1, 1],
            [1, -1],
          ];
          for (const [dx, dy] of dirs) {
            if (isRoad(gx + dx, gy + dy)) {
              const b = toC(gx + dx + 0.5, gy + dy + 0.5);
              ctx.moveTo(a.x + ox, a.y + oy);
              ctx.lineTo(b.x + ox, b.y + oy);
              linked = true;
            }
          }
          if (!linked) {
            ctx.moveTo(a.x + ox, a.y + oy);
            ctx.lineTo(a.x + ox + 0.1, a.y + oy + 0.1);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    strokeRoadNetwork(theme.roadEdge, 40, 0.52);
    strokeRoadNetwork(theme.roadHex, 26, 0.92);
    strokeRoadNetwork(theme.patchB, 14, 0.18);
    strokeRoadNetwork('#2a2118', 2.2, 0.28, -5, -2.5);
    strokeRoadNetwork('#2a2118', 2.2, 0.28, 5, 2.5);
    ctx.globalAlpha = 1;

    // 5. Rivers, Fords, Bridges, Boulders, Ruins, Sandbags, Trenches, Forests & Resource Nodes
    for (let gy = y0; gy < y1; gy++) {
      for (let gx = x0; gx < x1; gx++) {
        const tile = state.tiles[gy * state.width + gx];
        if (tile === 'ground' || tile === 'road') continue;
        const c = toC(gx + 0.5, gy + 0.5);

        if (tile === 'water') {
          ctx.fillStyle = theme.mudHex;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 38, 20, 0, 0, Math.PI * 2);
          ctx.fill();

          const wGrad = ctx.createRadialGradient(c.x - 4, c.y - 2, 3, c.x, c.y, 32);
          wGrad.addColorStop(0, '#2d6285');
          wGrad.addColorStop(1, '#14334b');
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = wGrad;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 32, 16.5, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(c.x - 10, c.y - 2);
          ctx.lineTo(c.x + 6, c.y - 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (tile === 'river_ford') {
          ctx.fillStyle = theme.mudHex;
          ctx.globalAlpha = 0.6;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 34, 17, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#4888a4';
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 28, 14, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
          for (let k = 0; k < 4; k++) {
            ctx.fillRect(c.x - 14 + k * 8, c.y - 3 + (k % 2) * 5, 5, 2);
          }
          ctx.globalAlpha = 1;
        } else if (tile === 'bridge') {
          ctx.fillStyle = '#173852';
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 4, 34, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.fillStyle = '#7c6244';
          ctx.strokeStyle = '#291e14';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(c.x, c.y - 16);
          ctx.lineTo(c.x + 30, c.y);
          ctx.lineTo(c.x, c.y + 16);
          ctx.lineTo(c.x - 30, c.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(41, 30, 20, 0.55)';
          ctx.lineWidth = 1.2;
          for (let p = -10; p <= 10; p += 5) {
            ctx.beginPath();
            ctx.moveTo(c.x - 14 + p, c.y - 7 - p * 0.5);
            ctx.lineTo(c.x + 14 + p, c.y + 7 - p * 0.5);
            ctx.stroke();
          }
          ctx.strokeStyle = '#9ca3af';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(c.x - 24, c.y - 3);
          ctx.lineTo(c.x, c.y - 15);
          ctx.moveTo(c.x, c.y + 15);
          ctx.lineTo(c.x + 24, c.y + 3);
          ctx.stroke();
        } else if (tile === 'sandbags') {
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 3, 21, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          for (let sb = -2; sb <= 2; sb++) {
            const bx = c.x + sb * 7;
            const by = c.y - Math.abs(sb) * 1.4 - 2;
            ctx.fillStyle = sb % 2 === 0 ? '#a89673' : '#968462';
            ctx.strokeStyle = '#3b3325';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(bx, by, 5.5, 3.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(bx, by - 3.2, 4.8, 3.0, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else if (tile === 'trench') {
          ctx.fillStyle = theme.mudHex;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 26, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.fillStyle = '#241c15';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 17, 7.5, -0.25, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#6b533b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y - 1, 18, 8.2, -0.25, Math.PI, Math.PI * 2);
          ctx.stroke();
        } else if (tile === 'rock') {
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.beginPath();
          ctx.ellipse(c.x + 4, c.y + 4, 21, 11, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = theme.rockHex;
          ctx.beginPath();
          ctx.moveTo(c.x - 16, c.y + 5);
          ctx.lineTo(c.x - 9, c.y - 11);
          ctx.lineTo(c.x + 4, c.y - 15);
          ctx.lineTo(c.x + 17, c.y + 2);
          ctx.lineTo(c.x + 6, c.y + 9);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(15,15,15,0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.moveTo(c.x - 9, c.y - 11);
          ctx.lineTo(c.x + 4, c.y - 15);
          ctx.lineTo(c.x + 5, c.y - 3);
          ctx.lineTo(c.x - 11, c.y - 1);
          ctx.closePath();
          ctx.fill();
        } else if (tile === 'ruins') {
          ctx.fillStyle = 'rgba(24,20,16,0.45)';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 2, 26, 13, 0, 0, Math.PI * 2);
          ctx.fill();

          for (let r = 0; r < 6; r++) {
            const rx = c.x + (rand() - 0.5) * 28;
            const ry = c.y + (rand() - 0.5) * 14;
            ctx.fillStyle = r % 2 === 0 ? '#6e645b' : '#855849';
            ctx.fillRect(rx, ry, 4 + rand() * 4, 3 + rand() * 3);
          }

          ctx.fillStyle = '#7c766d';
          ctx.beginPath();
          ctx.moveTo(c.x - 16, c.y + 2);
          ctx.lineTo(c.x - 16, c.y - 14);
          ctx.lineTo(c.x - 4, c.y - 18);
          ctx.lineTo(c.x - 4, c.y - 10);
          ctx.lineTo(c.x + 12, c.y - 4);
          ctx.lineTo(c.x + 12, c.y + 4);
          ctx.lineTo(c.x - 4, c.y - 2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#1f1d1a';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (tile === 'forest') {
          ctx.fillStyle = theme.foliageDark;
          ctx.globalAlpha = 0.5;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 2, 25, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          const treeCount = 2 + ((gx + gy) % 2);
          for (let t = 0; t < treeCount; t++) {
            const tx = c.x + (t - 0.7) * 11 + (rand() - 0.5) * 6;
            const ty = c.y + (t % 2 === 0 ? -3 : 4) + (rand() - 0.5) * 4;
            const r = 8.5 + rand() * 4.5;

            ctx.fillStyle = 'rgba(0,0,0,0.32)';
            ctx.beginPath();
            ctx.ellipse(tx + 5, ty + 4, r * 1.1, r * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#3d2c1e';
            ctx.fillRect(tx - 1.5, ty - 7, 3, 9);

            ctx.fillStyle = theme.foliageDark;
            ctx.beginPath();
            ctx.arc(tx, ty - 11, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = theme.foliageMid;
            ctx.beginPath();
            ctx.arc(tx - 2, ty - 13, r * 0.78, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = theme.foliageHi;
            ctx.beginPath();
            ctx.arc(tx - 3.5, ty - 15, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (tile === 'resource_node') {
          ctx.fillStyle = '#4c4639';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 20, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = '#92400e';
          ctx.fillRect(c.x - 8, c.y - 6, 8, 6);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(c.x + 1, c.y - 4, 7, 5);
          ctx.fillStyle = '#b91c1c';
          ctx.fillRect(c.x - 2, c.y - 9, 5, 5);
        }
      }
    }

    ctx.restore();

    if (drawPerimeter) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(right.x, right.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.lineTo(left.x, left.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private bakeSingleTerrain(state: TacticalState): void {
    const { minIsoX, minIsoY, canvasW, canvasH } = this.terrainBounds;
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;

    this.paintTerrainRegion(
      state,
      ctx,
      0,
      0,
      state.width,
      state.height,
      minIsoX,
      minIsoY,
      canvasW,
      canvasH,
      (state.config.mapSeed ?? state.config.seed) * 7919 + 1935,
      true
    );

    this.terrainTexture = Texture.from(canvas);
    this.terrainSprite = new Sprite(this.terrainTexture);
    this.terrainSprite.x = minIsoX;
    this.terrainSprite.y = minIsoY;
    this.terrainLayer.addChild(this.terrainSprite);
  }

  private bakeChunk(state: TacticalState, cx: number, cy: number): TerrainChunk {
    const x0 = cx * CHUNK_SIZE;
    const y0 = cy * CHUNK_SIZE;
    const x1 = Math.min(state.width, x0 + CHUNK_SIZE);
    const y1 = Math.min(state.height, y0 + CHUNK_SIZE);

    const pad = 48;
    const topIso = gridToIso(x0, y0);
    const rightIso = gridToIso(x1, y0);
    const bottomIso = gridToIso(x1, y1);
    const leftIso = gridToIso(x0, y1);
    const minIsoX = Math.floor(Math.min(topIso.x, rightIso.x, bottomIso.x, leftIso.x) - pad);
    const maxIsoX = Math.ceil(Math.max(topIso.x, rightIso.x, bottomIso.x, leftIso.x) + pad);
    const minIsoY = Math.floor(Math.min(topIso.y, rightIso.y, bottomIso.y, leftIso.y) - pad);
    const maxIsoY = Math.ceil(Math.max(topIso.y, rightIso.y, bottomIso.y, leftIso.y) + pad);
    const canvasW = Math.max(64, maxIsoX - minIsoX);
    const canvasH = Math.max(64, maxIsoY - minIsoY);

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;
    const baseSeed = (state.config.mapSeed ?? state.config.seed) * 7919 + 1935;
    const chunkSeed = (baseSeed ^ Math.imul(cx + 17, 374761393) ^ Math.imul(cy + 31, 668265263)) >>> 0;

    this.paintTerrainRegion(state, ctx, x0, y0, x1, y1, minIsoX, minIsoY, canvasW, canvasH, chunkSeed, false);

    const texture = Texture.from(canvas);
    const sprite = new Sprite(texture);
    sprite.x = minIsoX;
    sprite.y = minIsoY;
    this.terrainLayer.addChild(sprite);

    return {
      key: `${cx}_${cy}`,
      cx,
      cy,
      texture,
      sprite,
      terrainVersion: state.terrainVersion ?? 0,
      lastUsedFrame: this.frameCount,
    };
  }

  private updateTerrainChunks(state: TacticalState, maxNewBakesPerFrame = 2): void {
    const tVer = state.terrainVersion ?? 0;
    if (state.width <= 48 && state.height <= 48) {
      if (tVer !== this.lastTerrainVersion) {
        this.lastTerrainVersion = tVer;
        this.clearTerrainCaches();
        this.bakeSingleTerrain(state);
      }
      return;
    }

    const bounds = this.getVisibleGridBounds();
    if (!bounds) return;

    const minGx = Math.max(0, Math.floor(bounds.minX) - 4);
    const maxGx = Math.min(state.width - 1, Math.ceil(bounds.maxX) + 4);
    const minGy = Math.max(0, Math.floor(bounds.minY) - 4);
    const maxGy = Math.min(state.height - 1, Math.ceil(bounds.maxY) + 4);

    const minCx = Math.floor(minGx / CHUNK_SIZE);
    const maxCx = Math.floor(maxGx / CHUNK_SIZE);
    const minCy = Math.floor(minGy / CHUNK_SIZE);
    const maxCy = Math.floor(maxGy / CHUNK_SIZE);

    const visibleKeys = new Set<string>();
    let bakedThisFrame = 0;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx}_${cy}`;
        visibleKeys.add(key);
        const existing = this.terrainChunks.get(key);
        if (existing) {
          if (existing.terrainVersion !== tVer && bakedThisFrame < maxNewBakesPerFrame) {
            this.terrainLayer.removeChild(existing.sprite);
            existing.sprite.destroy();
            existing.texture.destroy(true);
            const rebuilt = this.bakeChunk(state, cx, cy);
            this.terrainChunks.set(key, rebuilt);
            bakedThisFrame++;
          } else {
            existing.lastUsedFrame = this.frameCount;
            existing.sprite.visible = true;
          }
        } else if (bakedThisFrame < maxNewBakesPerFrame) {
          const created = this.bakeChunk(state, cx, cy);
          this.terrainChunks.set(key, created);
          bakedThisFrame++;
        }
      }
    }

    // Hide offscreen chunks and evict oldest LRU chunks past MAX_CACHED_CHUNKS
    for (const [key, chunk] of this.terrainChunks) {
      if (!visibleKeys.has(key)) {
        chunk.sprite.visible = false;
      }
    }

    if (this.terrainChunks.size > MAX_CACHED_CHUNKS) {
      const evictable = Array.from(this.terrainChunks.values())
        .filter((c) => !visibleKeys.has(c.key))
        .sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      while (this.terrainChunks.size > MAX_CACHED_CHUNKS && evictable.length > 0) {
        const victim = evictable.shift()!;
        this.terrainLayer.removeChild(victim.sprite);
        victim.sprite.destroy();
        victim.texture.destroy(true);
        this.terrainChunks.delete(victim.key);
      }
    }
    this.lastTerrainVersion = tVer;
  }

  /**
   * Smooth Soft Fog-of-War offscreen canvas texture.
   * - 40x40 maps: full-map 1/4-res texture updated only on fogVersion changes.
   * - 128..512 maps: viewport-aligned 640x384 texture covering only visible tiles (<0.4ms on 512x512!).
   */
  private initSmoothFogCanvas(state?: TacticalState): void {
    if (this.fogSprite) {
      this.fogContainer.removeChild(this.fogSprite);
      this.fogSprite.destroy();
      this.fogSprite = null;
    }
    if (this.fogTexture) {
      this.fogTexture.destroy(true);
      this.fogTexture = null;
    }

    const isLarge = (state?.width ?? 40) > 48 || (state?.height ?? 40) > 48;
    const fw = isLarge ? VIEWPORT_FOG_W : Math.max(64, Math.ceil(this.terrainBounds.canvasW / FOG_DOWNSAMPLE));
    const fh = isLarge ? VIEWPORT_FOG_H : Math.max(64, Math.ceil(this.terrainBounds.canvasH / FOG_DOWNSAMPLE));

    const canvas = document.createElement('canvas');
    canvas.width = fw;
    canvas.height = fh;
    const ctx = canvas.getContext('2d');
    this.fogCanvas = canvas;
    this.fogCtx = ctx;
    this.fogTexture = Texture.from(canvas);
    this.fogSprite = new Sprite(this.fogTexture);
    if (!isLarge) {
      this.fogSprite.x = this.terrainBounds.minIsoX;
      this.fogSprite.y = this.terrainBounds.minIsoY;
      this.fogSprite.scale.set(FOG_DOWNSAMPLE);
    }
    this.fogContainer.addChild(this.fogSprite);
    this.lastFogVersion = -1;
    this.lastFogCamKey = '';
  }

  private updateSmoothFogCanvas(state: TacticalState): void {
    if (!this.fogCanvas || !this.fogCtx || !this.fogTexture || !this.fogSprite) return;

    const isLarge = state.width > 48 || state.height > 48;
    if (!isLarge) {
      if (state.fogVersion === this.lastFogVersion) return;
      this.lastFogVersion = state.fogVersion;

      const ctx = this.fogCtx;
      const fw = this.fogCanvas.width;
      const fh = this.fogCanvas.height;
      const inv = 1 / FOG_DOWNSAMPLE;
      const { minIsoX, minIsoY } = this.terrainBounds;

      ctx.clearRect(0, 0, fw, fh);
      if (state.cipherRevealTimer > 0) {
        this.fogTexture.source.update();
        return;
      }

      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(3.5px)';
      const halfW = HALF_TILE_W * inv * 1.15;
      const halfH = HALF_TILE_H * inv * 1.15;

      ctx.fillStyle = 'rgba(5, 8, 12, 0.44)';
      ctx.beginPath();
      for (let gy = 0; gy < state.height; gy++) {
        for (let gx = 0; gx < state.width; gx++) {
          if (state.fog[gy * state.width + gx] !== 1) continue;
          const iso = gridToIso(gx + 0.5, gy + 0.5);
          const cx = (iso.x - minIsoX) * inv;
          const cy = (iso.y - minIsoY) * inv;
          ctx.moveTo(cx, cy - halfH);
          ctx.lineTo(cx + halfW, cy);
          ctx.lineTo(cx, cy + halfH);
          ctx.lineTo(cx - halfW, cy);
          ctx.closePath();
        }
      }
      ctx.fill();

      ctx.fillStyle = 'rgba(4, 6, 10, 0.86)';
      ctx.beginPath();
      for (let gy = 0; gy < state.height; gy++) {
        for (let gx = 0; gx < state.width; gx++) {
          if (state.fog[gy * state.width + gx] !== 0) continue;
          const iso = gridToIso(gx + 0.5, gy + 0.5);
          const cx = (iso.x - minIsoX) * inv;
          const cy = (iso.y - minIsoY) * inv;
          ctx.moveTo(cx, cy - halfH);
          ctx.lineTo(cx + halfW, cy);
          ctx.lineTo(cx, cy + halfH);
          ctx.lineTo(cx - halfW, cy);
          ctx.closePath();
        }
      }
      ctx.fill();
      ctx.restore();
      this.fogTexture.source.update();
      return;
    }

    // Large map (128..512): viewport-aligned Fog overlay (O(visible tiles) only!)
    const w = this.mountEl?.clientWidth || 1280;
    const h = this.mountEl?.clientHeight || 720;
    const padWorld = 240;
    const worldMinX = -this.camX / this.camScale - padWorld;
    const worldMinY = -this.camY / this.camScale - padWorld;
    const worldW = w / this.camScale + padWorld * 2;
    const worldH = h / this.camScale + padWorld * 2;

    const camKey = `${Math.round(worldMinX / 96)}_${Math.round(worldMinY / 96)}_${Math.round(this.camScale * 20)}`;
    if (state.fogVersion === this.lastFogVersion && camKey === this.lastFogCamKey) {
      return;
    }
    this.lastFogVersion = state.fogVersion;
    this.lastFogCamKey = camKey;

    const ctx = this.fogCtx;
    const fw = this.fogCanvas.width;
    const fh = this.fogCanvas.height;
    ctx.clearRect(0, 0, fw, fh);

    this.fogSprite.x = worldMinX;
    this.fogSprite.y = worldMinY;
    this.fogSprite.scale.set(worldW / fw, worldH / fh);

    if (state.cipherRevealTimer > 0) {
      this.fogTexture.source.update();
      return;
    }

    const bounds = this.getVisibleGridBounds();
    if (!bounds) return;
    const minGx = Math.max(0, Math.floor(bounds.minX) - 5);
    const maxGx = Math.min(state.width - 1, Math.ceil(bounds.maxX) + 5);
    const minGy = Math.max(0, Math.floor(bounds.minY) - 5);
    const maxGy = Math.min(state.height - 1, Math.ceil(bounds.maxY) + 5);

    const sx = fw / worldW;
    const sy = fh / worldH;
    const halfW = HALF_TILE_W * sx * 1.18;
    const halfH = HALF_TILE_H * sy * 1.18;

    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(2.5px)';

    ctx.fillStyle = 'rgba(5, 8, 12, 0.44)';
    ctx.beginPath();
    for (let gy = minGy; gy <= maxGy; gy++) {
      const row = gy * state.width;
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (state.fog[row + gx] !== 1) continue;
        const iso = gridToIso(gx + 0.5, gy + 0.5);
        const cx = (iso.x - worldMinX) * sx;
        const cy = (iso.y - worldMinY) * sy;
        ctx.moveTo(cx, cy - halfH);
        ctx.lineTo(cx + halfW, cy);
        ctx.lineTo(cx, cy + halfH);
        ctx.lineTo(cx - halfW, cy);
        ctx.closePath();
      }
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(4, 6, 10, 0.86)';
    ctx.beginPath();
    for (let gy = minGy; gy <= maxGy; gy++) {
      const row = gy * state.width;
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (state.fog[row + gx] !== 0) continue;
        const iso = gridToIso(gx + 0.5, gy + 0.5);
        const cx = (iso.x - worldMinX) * sx;
        const cy = (iso.y - worldMinY) * sy;
        ctx.moveTo(cx, cy - halfH);
        ctx.lineTo(cx + halfW, cy);
        ctx.lineTo(cx, cy + halfH);
        ctx.lineTo(cx - halfW, cy);
        ctx.closePath();
      }
    }
    ctx.fill();

    ctx.restore();
    this.fogTexture.source.update();
  }

  private initWeatherParticles(biome: BiomeType): void {
    const count = this.quality === 'high' ? 65 : this.quality === 'medium' ? 25 : 0;
    const theme = BIOME_THEMES[biome];
    const w = this.mountEl?.clientWidth || 1280;
    const h = this.mountEl?.clientHeight || 720;
    this.weatherParticles = [];
    for (let i = 0; i < count; i++) {
      this.weatherParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: theme.weatherKind === 'dust' ? 95 + Math.random() * 55 : theme.weatherKind === 'rain' ? -35 : 18,
        vy:
          theme.weatherKind === 'rain'
            ? 240 + Math.random() * 90
            : theme.weatherKind === 'snow'
              ? 35 + Math.random() * 25
              : 15,
        size: theme.weatherKind === 'rain' ? 10 : theme.weatherKind === 'snow' ? 2.4 : 2.0,
        alpha: theme.weatherKind === 'rain' ? 0.24 : 0.34,
      });
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.camX) / this.camScale,
      y: (sy - this.camY) / this.camScale,
    };
  }

  private attachControls(mountEl: HTMLElement): void {
    const canvas = this.app.canvas;
    canvas.style.touchAction = 'none';

    const onContextMenu = (e: Event) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => {
      if (this.hotkeysBlocked) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keysDown.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keysDown.delete(e.key.toLowerCase());
    };
    const onWindowBlur = () => {
      this.keysDown.clear();
      this.camVelX = 0;
      this.camVelY = 0;
      this.isPanning = false;
      this.isBoxSelecting = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!this.latestState || this.hotkeysBlocked) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const world = this.screenToWorld(e.clientX, e.clientY);
      const grid = isoToGrid(world.x, world.y);
      this.hoverGrid = { x: Math.floor(grid.x), y: Math.floor(grid.y) };

      if (this.activePointers.size === 2) {
        this.isBoxSelecting = false;
        this.isPanning = false;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartScale = this.camScale;
        return;
      }

      // Middle-drag pans camera (CRIT-03 Modern RTS Hybrid)
      if (e.pointerType === 'mouse' && e.button === 1) {
        e.preventDefault();
        this.isPanning = true;
        this.panStart = { x: e.clientX, y: e.clientY };
        this.worldStart = { x: this.camX, y: this.camY };
        return;
      }

      const dispatchArmedOrder = (gx: number, gy: number): boolean => {
        if (this.armedOrderMode === 'none') return false;
        const mode = this.armedOrderMode;
        this.armedOrderMode = 'none';
        canvas.style.cursor = 'default';
        if (mode === 'patrol') {
          this.callbacks.onPatrolTargetClick?.(gx, gy);
          return true;
        }
        if (mode === 'guard') {
          const st = this.latestState;
          let entityId: string | undefined;
          if (st) {
            const allyUnit = st.units.find(
              (u) => u.team === 'player' && u.hp > 0 && !u.dead && Math.hypot(u.x - gx, u.y - gy) <= 1.4
            );
            if (allyUnit) {
              entityId = allyUnit.id;
            } else {
              const allyBld = st.buildings.find((b) => {
                if (b.team !== 'player' || b.hp <= 0) return false;
                const bc = getBuildingCenter(b);
                const fp = BUILDING_BLUEPRINTS[b.kind].footprint * 0.5 + 0.6;
                return Math.hypot(bc.x - gx, bc.y - gy) <= fp;
              });
              if (allyBld) entityId = allyBld.id;
            }
          }
          this.callbacks.onGuardTargetClick?.({ entityId, x: gx, y: gy });
          return true;
        }
        this.handleOrderClick(gx, gy, true);
        return true;
      };

      // RMB: Clean Move/Disengage (or Shift+RMB = Attack-Move, or Attack on enemy)
      if (e.pointerType === 'mouse' && e.button === 2) {
        this.armedOrderMode = 'none';
        canvas.style.cursor = 'default';
        this.handleOrderClick(grid.x, grid.y, e.shiftKey);
        return;
      }

      if (e.pointerType !== 'mouse') {
        if (this.latestState.buildPlacementKind) {
          this.callbacks.onPlaceBuildingClick(Math.floor(grid.x), Math.floor(grid.y));
          return;
        }
        if (this.latestState.atomicTargeting) {
          this.callbacks.onAtomicTargetClick?.(grid.x, grid.y);
          return;
        }
        if (this.latestState.abilityTargeting) {
          this.callbacks.onAbilityTargetClick(grid.x, grid.y);
          return;
        }
        if (this.touchMode === 'pan') {
          this.isPanning = true;
          this.panStart = { x: e.clientX, y: e.clientY };
          this.worldStart = { x: this.camX, y: this.camY };
          return;
        }
        if (this.armedOrderMode !== 'none') {
          dispatchArmedOrder(grid.x, grid.y);
          return;
        }
        if (this.touchMode === 'order') {
          this.handleOrderClick(grid.x, grid.y, true);
          return;
        }
      }

      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (this.latestState.buildPlacementKind) {
        this.callbacks.onPlaceBuildingClick(Math.floor(grid.x), Math.floor(grid.y));
        return;
      }
      if (this.latestState.atomicTargeting) {
        this.callbacks.onAtomicTargetClick?.(grid.x, grid.y);
        return;
      }
      if (this.latestState.abilityTargeting) {
        this.callbacks.onAbilityTargetClick(grid.x, grid.y);
        return;
      }
      if (this.armedOrderMode !== 'none') {
        dispatchArmedOrder(grid.x, grid.y);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      this.isBoxSelecting = true;
      this.boxStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.boxCurrent = { ...this.boxStart };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.initialized || this.destroyed) return;
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = canvas.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;

        const oldScale = this.camScale;
        const newScale = Math.max(0.45, Math.min(1.85, this.pinchStartScale * (dist / this.pinchStartDist)));
        const ratio = newScale / oldScale;
        this.camScale = newScale;
        this.camX = midX - (midX - this.camX) * ratio;
        this.camY = midY - (midY - this.camY) * ratio;
        this.clampCamera();
        this.applyCamera(0, 0);
        return;
      }

      const world = this.screenToWorld(e.clientX, e.clientY);
      const grid = isoToGrid(world.x, world.y);
      this.hoverGrid = { x: Math.floor(grid.x), y: Math.floor(grid.y) };

      if (this.isPanning) {
        this.camX = this.worldStart.x + (e.clientX - this.panStart.x);
        this.camY = this.worldStart.y + (e.clientY - this.panStart.y);
        this.clampCamera();
        this.applyCamera(0, 0);
      } else if (this.isBoxSelecting) {
        const rect = canvas.getBoundingClientRect();
        this.boxCurrent = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;

      if (this.isPanning && this.activePointers.size === 0) {
        this.isPanning = false;
        return;
      }
      if (!this.isBoxSelecting || !this.latestState) return;
      this.isBoxSelecting = false;
      this.selectionBoxLayer.clear();

      const dx = Math.abs(this.boxCurrent.x - this.boxStart.x);
      const dy = Math.abs(this.boxCurrent.y - this.boxStart.y);

      if (dx < 10 && dy < 10) {
        const world = this.screenToWorld(e.clientX, e.clientY);
        const grid = isoToGrid(world.x, world.y);

        const hitUnit = this.latestState.units.find(
          (u) =>
            u.team === 'player' &&
            (u.ownerSlotId ?? 0) === 0 &&
            u.hp > 0 &&
            !u.dead &&
            Math.hypot(u.x - grid.x, u.y - grid.y) <= 1.4
        );
        if (hitUnit) {
          this.selectedBridgeId = null;
          this.callbacks.onSelectBridge?.(null);
          this.callbacks.onSelectEntities([hitUnit.id], null);
          return;
        }
        const hitBld = this.latestState.buildings.find((b) => {
          if (b.team !== 'player' || (b.ownerSlotId ?? 0) !== 0 || b.hp <= 0) return false;
          const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
          return grid.x >= b.gx - 0.5 && grid.x <= b.gx + fp + 0.5 && grid.y >= b.gy - 0.5 && grid.y <= b.gy + fp + 0.5;
        });
        if (hitBld) {
          this.selectedBridgeId = null;
          this.callbacks.onSelectBridge?.(null);
          this.callbacks.onSelectEntities([], hitBld.id);
          return;
        }
        const hitBridge = this.findBridgeAt(grid.x, grid.y);
        if (hitBridge) {
          this.selectedBridgeId = hitBridge.id;
          this.callbacks.onSelectBridge?.(hitBridge.id);
          return;
        }
        this.selectedBridgeId = null;
        this.callbacks.onSelectBridge?.(null);
        this.callbacks.onSelectEntities([], null);
      } else {
        const minX = Math.min(this.boxStart.x, this.boxCurrent.x);
        const maxX = Math.max(this.boxStart.x, this.boxCurrent.x);
        const minY = Math.min(this.boxStart.y, this.boxCurrent.y);
        const maxY = Math.max(this.boxStart.y, this.boxCurrent.y);

        const selectedIds: string[] = [];
        for (const u of this.latestState.units) {
          if (u.team !== 'player' || (u.ownerSlotId ?? 0) !== 0 || u.hp <= 0 || u.dead) continue;
          const iso = gridToIso(u.x, u.y);
          const sx = iso.x * this.camScale + this.camX;
          const sy = iso.y * this.camScale + this.camY;
          if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
            selectedIds.push(u.id);
          }
        }
        this.selectedBridgeId = null;
        this.callbacks.onSelectBridge?.(null);
        this.callbacks.onSelectEntities(selectedIds, null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.hotkeysBlocked) return;
      e.preventDefault();
      const rect = mountEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const oldScale = this.camScale;
      const factor = e.deltaY < 0 ? 1.12 : 0.9;
      const newScale = Math.max(0.45, Math.min(1.85, oldScale * factor));
      const ratio = newScale / oldScale;
      this.camScale = newScale;
      this.camX = mx - (mx - this.camX) * ratio;
      this.camY = my - (my - this.camY) * ratio;
      this.clampCamera();
      this.applyCamera(0, 0);
    };

    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // CRIT-02: Track ALL window & canvas listeners for guaranteed cleanup on destroy()
    this.cleanupListeners.push(
      () => canvas.removeEventListener('contextmenu', onContextMenu),
      () => canvas.removeEventListener('pointerdown', onPointerDown),
      () => canvas.removeEventListener('wheel', onWheel),
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onWindowBlur),
      () => window.removeEventListener('pointermove', onPointerMove),
      () => window.removeEventListener('pointerup', onPointerUp),
      () => window.removeEventListener('pointercancel', onPointerUp)
    );
  }

  private findBridgeAt(gx: number, gy: number): TacticalBridge | null {
    const st = this.latestState;
    if (!st || !st.bridges || st.bridges.length === 0) return null;
    for (const br of st.bridges) {
      for (const t of br.tiles) {
        if (Math.abs(gx - (t.x + 0.5)) <= 0.9 && Math.abs(gy - (t.y + 0.5)) <= 0.9) {
          return br;
        }
      }
    }
    return null;
  }

  private handleOrderClick(gx: number, gy: number, attackMove: boolean): void {
    if (!this.latestState) return;
    const humanIdentity = {
      team: 'player' as const,
      ownerSlotId: 0,
      allianceTeam: this.latestState.slots?.[0]?.allianceTeam ?? 1,
    };
    const enemyUnit = this.latestState.units.find((u) => {
      if (u.hp <= 0 || u.dead || !areEntitiesHostile(humanIdentity, u)) return false;
      const ux = Math.max(0, Math.min(this.latestState!.width - 1, Math.round(u.x)));
      const uy = Math.max(0, Math.min(this.latestState!.height - 1, Math.round(u.y)));
      if (this.latestState!.cipherRevealTimer <= 0 && this.latestState!.fog[uy * this.latestState!.width + ux] !== 2) {
        return false;
      }
      return Math.hypot(u.x - gx, u.y - gy) <= 1.5;
    });
    if (enemyUnit) {
      this.callbacks.onRightClickEnemy(enemyUnit.id);
      return;
    }
    const enemyBld = this.latestState.buildings.find((b) => {
      if (b.hp <= 0 || !areEntitiesHostile(humanIdentity, b)) return false;
      const fogVal = this.latestState!.fog[Math.min(this.latestState!.fog.length - 1, b.gy * this.latestState!.width + b.gx)];
      if (this.latestState!.cipherRevealTimer <= 0 && fogVal === 0) return false;
      const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
      return gx >= b.gx - 0.5 && gx <= b.gx + fp + 0.5 && gy >= b.gy - 0.5 && gy <= b.gy + fp + 0.5;
    });
    if (enemyBld) {
      this.callbacks.onRightClickEnemy(enemyBld.id);
      return;
    }
    // Check right-click on a bridge (destroyed -> repair with infantry; intact -> cross unless Shift+attackMove / explicit bridge target)
    const hitBridge = this.findBridgeAt(gx, gy);
    if (hitBridge && (hitBridge.state !== 'intact' || attackMove) && this.callbacks.onRightClickBridge) {
      this.callbacks.onRightClickBridge(hitBridge.id);
      return;
    }
    this.callbacks.onRightClickGround(gx, gy, attackMove);
  }

  private getOrCreateBuildingNode(id: string, kind: BuildingKind, factionId: FactionId): BuildingRenderNode {
    let node = this.buildingNodes.get(id);
    if (!node) {
      const container = new Container();
      const footG = new Graphics();
      const fallbackG = new Graphics();
      const scafG = new Graphics();
      const smokeG = new Graphics();
      const hudG = new Graphics();
      container.addChild(footG, fallbackG, scafG, smokeG, hudG);
      this.entityLayer.addChild(container);
      node = {
        container,
        footG,
        sprite: null,
        fallbackG,
        scafG,
        smokeG,
        hudG,
        kind,
        textureKey: null,
      };
      this.buildingNodes.set(id, node);
    }

    // Attach or hot-swap faction-specific sprite once textures resolve
    const resolved = this.resolveBuildingTexture(factionId, kind);
    if (resolved && node.textureKey !== resolved.key) {
      const targetW =
        kind === 'hq'
          ? 118
          : kind === 'airfield'
            ? 122
            : kind === 'naval_pier'
              ? 114
              : kind === 'bunker'
                ? 66
                : kind === 'supply_depot'
                  ? 74
                  : 108;
      if (!node.sprite) {
        const sp = new Sprite(resolved.tex);
        sp.anchor.set(0.5, 0.72);
        sp.scale.set(targetW / Math.max(1, resolved.tex.width));
        node.container.addChildAt(sp, 1);
        node.sprite = sp;
        node.fallbackG.visible = false;
      } else {
        node.sprite.texture = resolved.tex;
        node.sprite.scale.set(targetW / Math.max(1, resolved.tex.width));
      }
      node.textureKey = resolved.key;
    }
    return node;
  }

  private getOrCreateUnitNode(id: string, kind: UnitKind, factionId: FactionId): UnitRenderNode {
    let node = this.unitNodes.get(id);
    if (!node) {
      const container = new Container();
      const baseG = new Graphics();
      const fallbackG = new Graphics();
      const propG = new Graphics();
      const hudG = new Graphics();
      const badgeText = new Text({ text: '', style: this.badgeTextStyle });
      badgeText.anchor.set(0.5, 1);
      badgeText.visible = false;

      container.addChild(baseG, fallbackG, propG, hudG, badgeText);
      this.entityLayer.addChild(container);
      node = {
        container,
        baseG,
        sprite: null,
        fallbackG,
        propG,
        hudG,
        badgeText,
        lastBadgeStr: '',
        kind,
        textureKey: null,
      };
      this.unitNodes.set(id, node);
    }

    const resolved = this.resolveUnitTexture(factionId, kind);
    if (resolved && node.textureKey !== resolved.key) {
      if (!node.sprite) {
        const sp = new Sprite(resolved.tex);
        sp.anchor.set(0.5, 0.72);
        node.container.addChildAt(sp, 1);
        node.sprite = sp;
        node.fallbackG.visible = false;
      } else {
        node.sprite.texture = resolved.tex;
      }
      node.textureKey = resolved.key;
    }
    return node;
  }

  private resolveSlotColorHex(
    state: TacticalState,
    ownerSlotId: number | undefined,
    factionId: FactionId,
    team: 'player' | 'enemy'
  ): number {
    if (this.colorblindPalette) {
      return team === 'player' ? 0x0ea5e9 : 0xf97316;
    }
    if (typeof ownerSlotId === 'number' && state.slots?.[ownerSlotId]?.color) {
      return parseInt(state.slots[ownerSlotId].color.replace('#', ''), 16);
    }
    const facCol = FACTIONS[factionId]?.color;
    if (facCol) return parseInt(facCol.replace('#', ''), 16);
    return team === 'player' ? 0x38bdf8 : 0xef4444;
  }

  private renderBridges(
    state: TacticalState,
    inView: (gx: number, gy: number) => boolean
  ): void {
    this.bridgeLayer.clear();
    if (!state.bridges || state.bridges.length === 0) return;

    for (const br of state.bridges) {
      const center = getBridgeCenter(br);
      if (!inView(center.x, center.y)) continue;

      const isSelected = this.selectedBridgeId === br.id;
      const cIso = gridToIso(center.x, center.y);

      if (br.state === 'destroyed') {
        // Submerged debris ripples + broken stone piers on both ends + warning ring
        for (const t of br.tiles) {
          const ti = gridToIso(t.x + 0.5, t.y + 0.5);
          this.bridgeLayer
            .ellipse(ti.x, ti.y, 18, 9)
            .stroke({ color: 0x94a3b8, width: 1.2, alpha: 0.45 });
          this.bridgeLayer
            .rect(ti.x - 6, ti.y - 3, 5, 3)
            .fill({ color: 0x475569, alpha: 0.72 });
          this.bridgeLayer
            .rect(ti.x + 3, ti.y + 1, 4, 3)
            .fill({ color: 0x64748b, alpha: 0.65 });
        }
        for (const bank of br.bankTiles) {
          const bi = gridToIso(bank.x, bank.y);
          this.bridgeLayer
            .poly([bi.x - 10, bi.y, bi.x, bi.y - 6, bi.x + 10, bi.y, bi.x, bi.y + 6])
            .fill({ color: 0x57534e, alpha: 0.92 })
            .stroke({ color: 0x1c1917, width: 1.4 });
        }
        this.bridgeLayer
          .ellipse(cIso.x, cIso.y, isSelected ? 42 : 34, isSelected ? 21 : 17)
          .stroke({ color: isSelected ? 0xfef08a : 0xef4444, width: isSelected ? 2.6 : 1.8, alpha: 0.85 });
      } else if (br.state === 'repairing') {
        // Timber scaffolding planks across gap + amber/teal repair bar
        for (const t of br.tiles) {
          const ti = gridToIso(t.x + 0.5, t.y + 0.5);
          this.bridgeLayer
            .poly([ti.x, ti.y - 12, ti.x + 22, ti.y, ti.x, ti.y + 12, ti.x - 22, ti.y])
            .fill({ color: 0xb45309, alpha: 0.52 })
            .stroke({ color: 0xf59e0b, width: 1.6, alpha: 0.9 });
        }
        this.bridgeLayer
          .rect(cIso.x - 26, cIso.y - 26, 52, 7)
          .fill({ color: 0x111111, alpha: 0.9 });
        this.bridgeLayer
          .rect(cIso.x - 25, cIso.y - 25, 50 * Math.max(0, Math.min(1, br.repairProgress)), 5)
          .fill(0x14b8a6);
      } else {
        // Intact / Damaged steel truss rails + fracture cracks + HP bar when damaged/selected
        const hpFrac = Math.max(0, br.hp / br.maxHp);
        for (const t of br.tiles) {
          const ti = gridToIso(t.x + 0.5, t.y + 0.5);
          this.bridgeLayer
            .moveTo(ti.x - 22, ti.y - 2)
            .lineTo(ti.x, ti.y - 13)
            .moveTo(ti.x, ti.y + 13)
            .lineTo(ti.x + 22, ti.y + 2)
            .stroke({ color: hpFrac < 0.5 ? 0xf97316 : 0xcbd5e1, width: 2.0, alpha: 0.8 });
          if (hpFrac < 0.65) {
            this.bridgeLayer
              .moveTo(ti.x - 10, ti.y - 3)
              .lineTo(ti.x + 2, ti.y + 1)
              .lineTo(ti.x + 9, ti.y - 4)
              .stroke({ color: 0x0f172a, width: 1.8, alpha: 0.88 });
          }
        }
        if (isSelected) {
          this.bridgeLayer
            .ellipse(cIso.x, cIso.y, 40, 20)
            .stroke({ color: 0xfef08a, width: 2.4, alpha: 0.9 });
        }
        if (hpFrac < 0.995 || isSelected) {
          this.bridgeLayer
            .rect(cIso.x - 26, cIso.y - 28, 52, 6)
            .fill({ color: 0x111111, alpha: 0.9 });
          this.bridgeLayer
            .rect(cIso.x - 25, cIso.y - 27, 50 * hpFrac, 4)
            .fill(hpFrac < 0.35 ? 0xef4444 : hpFrac < 0.7 ? 0xf59e0b : 0x22c55e);
        }
      }
    }
  }

  public render(state: TacticalState, dt = 0.016): void {
    if (this.destroyed || !this.initialized) return;
    this.frameCount++;
    this.latestState = state;
    if (!this.terrainBaked) {
      this.initTerrain(state);
      this.initSmoothFogCanvas(state);
    }

    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // MED-07: dt-normalized inertial keyboard camera panning clamped to battlefield bounds
    if (!this.hotkeysBlocked) {
      let ix = 0;
      let iy = 0;
      if (this.keysDown.has('w') || this.keysDown.has('arrowup')) iy += 1;
      if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) iy -= 1;
      if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) ix += 1;
      if (this.keysDown.has('d') || this.keysDown.has('arrowright')) ix -= 1;

      const maxSpeed = 760 * this.panSpeed; // px/sec scaled by Accessibility Pan Speed
      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        const targetVx = (ix / len) * maxSpeed;
        const targetVy = (iy / len) * maxSpeed;
        const accel = Math.min(1, safeDt * 12);
        this.camVelX += (targetVx - this.camVelX) * accel;
        this.camVelY += (targetVy - this.camVelY) * accel;
      } else {
        const damp = Math.exp(-safeDt * 11);
        this.camVelX *= damp;
        this.camVelY *= damp;
        if (Math.abs(this.camVelX) < 4) this.camVelX = 0;
        if (Math.abs(this.camVelY) < 4) this.camVelY = 0;
      }

      if (this.camVelX !== 0 || this.camVelY !== 0) {
        this.camX += this.camVelX * safeDt;
        this.camY += this.camVelY * safeDt;
        this.clampCamera();
      }
    }

    // Adaptive screen shake
    const shakeScale = this.quality === 'high' ? 1.0 : this.quality === 'medium' ? 0.5 : 0;
    const shakeMag = state.cameraShake * shakeScale;
    const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    this.applyCamera(shakeX, shakeY);

    // Stream visible 32x32 terrain chunks & rebake dirty bridge chunks
    this.updateTerrainChunks(state, 2);

    // Camera frustum bounds with 6-tile margin for zero-lag culling on 512x512 maps
    const vis = this.getVisibleGridBounds();
    const padTiles = 6;
    const inView = (gx: number, gy: number): boolean =>
      !vis ||
      (gx >= vis.minX - padTiles &&
        gx <= vis.maxX + padTiles &&
        gy >= vis.minY - padTiles &&
        gy <= vis.maxY + padTiles);

    // 0. Destructible & Repairable Bridges Overlay
    this.renderBridges(state, inView);

    // 1. Ground Blast Craters, Scorch Decals & Subtle Tank Tread Tracks
    this.decalLayer.clear();
    const maxCraters = this.quality === 'high' ? 64 : this.quality === 'medium' ? 24 : 0;
    if (maxCraters > 0 && state.scorchDecals.length > 0) {
      const startIdx = Math.max(0, state.scorchDecals.length - maxCraters);
      for (let i = startIdx; i < state.scorchDecals.length; i++) {
        const d = state.scorchDecals[i];
        if (!inView(d.x, d.y)) continue;
        const iso = gridToIso(d.x, d.y);
        const rx = d.radius * 22;
        const ry = d.radius * 11;
        this.decalLayer.ellipse(iso.x, iso.y, rx, ry).fill({ color: 0x1a1510, alpha: d.alpha * 0.72 });
        this.decalLayer.ellipse(iso.x, iso.y, rx * 0.55, ry * 0.55).fill({ color: 0x0b0907, alpha: d.alpha * 0.9 });
      }
    }
    if (this.quality !== 'low' && state.treadTracks.length > 0) {
      for (const tr of state.treadTracks) {
        if (!inView(tr.x, tr.y)) continue;
        const iso = gridToIso(tr.x, tr.y);
        this.decalLayer.ellipse(iso.x - 4, iso.y + 1, 3.2, 1.5).fill({ color: 0x1c1712, alpha: tr.alpha });
        this.decalLayer.ellipse(iso.x + 4, iso.y - 1, 3.2, 1.5).fill({ color: 0x1c1712, alpha: tr.alpha });
      }
    }

    const teamPlayerHex = this.colorblindPalette ? 0x0ea5e9 : 0x38bdf8;
    const teamEnemyHex = this.colorblindPalette ? 0xf97316 : 0xef4444;
    const hpPlayerHex = this.colorblindPalette ? 0x0ea5e9 : 0x22c55e;
    const hpEnemyHex = this.colorblindPalette ? 0xf97316 : 0xef4444;

    // 2. Selected Unit Order Arrows, Patrol Routes, Guard Tethers, Weapon Range Rings & Rally Lines
    this.orderLayer.clear();
    for (const b of state.buildings) {
      if (!b.selected || b.team !== 'player' || BUILDING_BLUEPRINTS[b.kind].trainableUnits.length === 0) continue;
      const bc = getBuildingCenter(b);
      const from = gridToIso(bc.x, bc.y);
      const to = gridToIso(b.rallyPoint.x, b.rallyPoint.y);
      this.orderLayer.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: teamPlayerHex, width: 2, alpha: 0.75 });
      this.orderLayer.circle(to.x, to.y, 5).fill({ color: teamPlayerHex, alpha: 0.85 });
      this.orderLayer.moveTo(to.x, to.y).lineTo(to.x, to.y - 16).stroke({ color: 0xfafaf7, width: 1.6 });
      this.orderLayer.poly([to.x, to.y - 16, to.x + 11, to.y - 12, to.x, to.y - 8]).fill(teamPlayerHex);
    }
    for (const u of state.units) {
      if (!u.selected || u.team !== 'player' || u.hp <= 0) continue;
      const from = gridToIso(u.x, u.y);
      // Weapon range ring on selected unit
      const range = UNIT_BLUEPRINTS[u.kind].range;
      this.orderLayer
        .ellipse(from.x, from.y, range * HALF_TILE_W * 0.95, range * HALF_TILE_H * 0.95)
        .stroke({ color: u.stance === 'hold' ? teamPlayerHex : 0xfef08a, width: 1.2, alpha: 0.28 });

      if (u.stance === 'patrol' && u.patrolOrigin && u.patrolTarget) {
        const pA = gridToIso(u.patrolOrigin.x, u.patrolOrigin.y);
        const pB = gridToIso(u.patrolTarget.x, u.patrolTarget.y);
        this.orderLayer.moveTo(pA.x, pA.y).lineTo(pB.x, pB.y).stroke({ color: 0x14b8a6, width: 2, alpha: 0.75 });
        this.orderLayer.poly([pA.x, pA.y - 5, pA.x + 5, pA.y, pA.x, pA.y + 5, pA.x - 5, pA.y]).fill({ color: 0x14b8a6, alpha: 0.85 });
        this.orderLayer.poly([pB.x, pB.y - 5, pB.x + 5, pB.y, pB.x, pB.y + 5, pB.x - 5, pB.y]).fill({ color: 0x14b8a6, alpha: 0.85 });
      } else if (u.stance === 'guard' && u.guardAnchor) {
        const gIso = gridToIso(u.guardAnchor.x, u.guardAnchor.y);
        this.orderLayer.moveTo(from.x, from.y).lineTo(gIso.x, gIso.y).stroke({ color: 0xf59e0b, width: 1.8, alpha: 0.75 });
        this.orderLayer.ellipse(gIso.x, gIso.y, 18, 9).stroke({ color: 0xf59e0b, width: 1.6, alpha: 0.8 });
      } else {
        const dest = u.path.length > 0 ? u.path[u.path.length - 1] : null;
        if (dest) {
          const to = gridToIso(dest.x, dest.y);
          const lineCol = u.stance === 'retreat' ? 0xf59e0b : u.attackMoveTarget ? teamEnemyHex : teamPlayerHex;
          this.orderLayer.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: lineCol, width: 1.5, alpha: 0.6 });
          this.orderLayer.circle(to.x, to.y, 4).stroke({ color: lineCol, width: 1.5, alpha: 0.85 });
        }
      }
    }

    // 3. Pooled Victory Points with Radial Capture Arcs (CRIT-01 zero-leak)
    const activeVpIds = new Set<string>();
    for (const vp of state.victoryPoints) {
      activeVpIds.add(vp.id);
      let node = this.vpNodes.get(vp.id);
      if (!node) {
        const container = new Container();
        const g = new Graphics();
        container.addChild(g);
        this.vpLayer.addChild(container);
        node = { container, g };
        this.vpNodes.set(vp.id, node);
      }
      const iso = gridToIso(vp.gx + 0.5, vp.gy + 0.5);
      node.container.x = iso.x;
      node.container.y = iso.y;
      const g = node.g;
      g.clear();

      const ringCol = vp.owner === 'player' ? 0x38bdf8 : vp.owner === 'enemy' ? 0xef4444 : 0xf59e0b;
      const capFrac = Math.min(1, Math.abs(vp.captureProgress) / 100);
      const capCol = vp.captureProgress > 0 ? 0x38bdf8 : vp.captureProgress < 0 ? 0xef4444 : 0xf59e0b;

      // Ground drop shadow
      g.ellipse(4, 3, 36, 18).fill({ color: 0x0f172a, alpha: 0.24 });

      // Outer isometric capture zone ring
      g.ellipse(0, 0, 38, 19).stroke({ color: ringCol, width: 2.0, alpha: 0.65 });
      g.ellipse(0, 0, 34, 17).fill({ color: ringCol, alpha: 0.08 });

      // Radial capture progress arc (0..100%)
      if (capFrac > 0.02) {
        const segments = Math.max(4, Math.round(capFrac * 24));
        const startA = -Math.PI / 2;
        const endA = startA + capFrac * Math.PI * 2;
        for (let s = 0; s < segments; s++) {
          const a0 = startA + ((endA - startA) * s) / segments;
          const a1 = startA + ((endA - startA) * (s + 1)) / segments;
          g.moveTo(Math.cos(a0) * 42, Math.sin(a0) * 21)
            .lineTo(Math.cos(a1) * 42, Math.sin(a1) * 21)
            .stroke({ color: capCol, width: 3.4, alpha: 0.95 });
        }
      }

      // Octagonal 1935 concrete foundation plinth (isometric slab)
      g.poly([-18, 2, -10, -7, 10, -7, 18, 2, 10, 10, -10, 10])
        .fill({ color: 0x64748b, alpha: 0.96 })
        .stroke({ color: 0x1e293b, width: 1.4 });
      g.poly([-15, 0, -8, -6, 8, -6, 15, 0, 8, 6, -8, 6])
        .fill({ color: 0x94a3b8, alpha: 0.98 })
        .stroke({ color: 0x334155, width: 1.0 });

      // Sandbag defensive perimeter cushions around plinth
      const sandbagOffsets = [
        [-16, 4],
        [-11, 8],
        [0, 10],
        [11, 8],
        [16, 4],
      ];
      for (const [sx, sy] of sandbagOffsets) {
        g.ellipse(sx, sy, 4.2, 2.3)
          .fill({ color: 0xb59f74, alpha: 0.95 })
          .stroke({ color: 0x5c4f35, width: 0.9 });
      }

      // Tapered 1935 steel & masonry watchtower base (48px tall)
      g.poly([-9, 2, -6, -24, 6, -24, 9, 2])
        .fill({ color: 0x475569, alpha: 0.95 })
        .stroke({ color: 0x0f172a, width: 1.4 });

      // Steel cross-bracing lattice struts
      g.moveTo(-8, 0).lineTo(6, -12).moveTo(8, 0).lineTo(-6, -12)
        .moveTo(-7, -12).lineTo(5, -24).moveTo(7, -12).lineTo(-5, -24)
        .stroke({ color: 0xcbd5e1, width: 1.1, alpha: 0.85 });

      // Upper steel lattice column to observation balcony
      g.poly([-6, -24, -4, -40, 4, -40, 6, -24])
        .fill({ color: 0x334155, alpha: 0.92 })
        .stroke({ color: 0x0f172a, width: 1.2 });
      g.moveTo(-5, -25).lineTo(4, -39).moveTo(5, -25).lineTo(-4, -39)
        .stroke({ color: 0xe2e8f0, width: 1.0, alpha: 0.85 });

      // Observation balcony deck & railing
      g.poly([-10, -39, -6, -43, 6, -43, 10, -39, 6, -35, -6, -35])
        .fill({ color: 0x1e293b, alpha: 0.98 })
        .stroke({ color: 0xf8fafc, width: 1.1 });

      // Radio antenna mast + glowing top beacon lamp
      g.moveTo(0, -40).lineTo(0, -56).stroke({ color: 0xe2e8f0, width: 2.0 });
      g.circle(0, -57, 6.2).fill({ color: ringCol, alpha: 0.28 });
      g.circle(0, -57, 3.6)
        .fill({ color: ringCol, alpha: 1.0 })
        .stroke({ color: 0xffffff, width: 1.1 });

      // Rising faction pennant whose height tracks captureProgress (0..100%)
      const mastBottomY = -36;
      const mastTopY = -54;
      const pennantY = mastBottomY + (mastTopY - mastBottomY) * (vp.owner ? 1 : Math.max(0.18, capFrac));
      g.poly([1, pennantY, 17, pennantY + 4.5, 1, pennantY + 9.5])
        .fill({ color: vp.owner ? ringCol : capCol, alpha: 0.95 })
        .stroke({ color: 0x0f172a, width: 0.9 });
    }
    for (const [id, node] of this.vpNodes) {
      if (!activeVpIds.has(id)) {
        this.vpLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        this.vpNodes.delete(id);
      }
    }

    // 3b. Pooled Territory Resource Sectors (Manpower / Munitions / Fuel — CoH-style capturable points)
    const activeSectorIds = new Set<string>();
    for (const sec of state.resourceSectors) {
      activeSectorIds.add(sec.id);
      let node = this.sectorNodes.get(sec.id);
      if (!node) {
        const container = new Container();
        const g = new Graphics();
        container.addChild(g);
        this.vpLayer.addChild(container);
        node = { container, g };
        this.sectorNodes.set(sec.id, node);
      }
      const iso = gridToIso(sec.gx + 0.5, sec.gy + 0.5);
      node.container.x = iso.x;
      node.container.y = iso.y;
      const g = node.g;
      g.clear();

      const kindCol =
        sec.kind === 'fuel' ? 0x0d9488 : sec.kind === 'munitions' ? 0xd97706 : 0x2563eb;
      const ownerCol =
        sec.owner === 'player' ? 0x38bdf8 : sec.owner === 'enemy' ? 0xef4444 : kindCol;
      const capFrac = Math.min(1, Math.abs(sec.captureProgress) / 100);
      const capCol =
        sec.captureProgress > 0 ? 0x38bdf8 : sec.captureProgress < 0 ? 0xef4444 : kindCol;

      // Ground shadow & isometric sector capture perimeter
      g.ellipse(3, 2, 29, 14.5).fill({ color: 0x0f172a, alpha: 0.22 });
      g.ellipse(0, 0, 31, 15.5).stroke({ color: ownerCol, width: sec.tier === 'high' ? 2.4 : 1.8, alpha: 0.78 });
      g.ellipse(0, 0, 27, 13.5).fill({ color: kindCol, alpha: sec.owner ? 0.14 : 0.08 });
      if (sec.tier === 'high') {
        g.ellipse(0, 0, 35, 17.5).stroke({ color: kindCol, width: 1.3, alpha: 0.5 });
      }
      // Fortified Supply Depot Cache Halo (+65% yield active!)
      if (sec.cachedByTeam) {
        g.ellipse(0, 0, 23, 11.5).stroke({ color: 0xfef08a, width: 2.0, alpha: 0.9 });
      }

      // Radial capture progress arc (0..100%)
      if (capFrac > 0.02) {
        const segments = Math.max(4, Math.round(capFrac * 20));
        const startA = -Math.PI / 2;
        const endA = startA + capFrac * Math.PI * 2;
        for (let s = 0; s < segments; s++) {
          const a0 = startA + ((endA - startA) * s) / segments;
          const a1 = startA + ((endA - startA) * (s + 1)) / segments;
          g.moveTo(Math.cos(a0) * 33.5, Math.sin(a0) * 16.8)
            .lineTo(Math.cos(a1) * 33.5, Math.sin(a1) * 16.8)
            .stroke({ color: capCol, width: 3.0, alpha: 0.95 });
        }
      }

      // Concrete/timber isometric staging pad
      g.poly([-14, 1, -7, -5, 7, -5, 14, 1, 7, 7, -7, 7])
        .fill({ color: 0x64748b, alpha: 0.9 })
        .stroke({ color: 0x1e293b, width: 1.1 });

      // Distinct 1935 physical props per resource type
      if (sec.kind === 'fuel') {
        // Petrol storage drums (teal/olive + red stripe) + pump pipe
        const drums = [
          [-7, 1, 0x0f766e],
          [-2, 3, 0x115e59],
          [4, 1, 0xb91c1c],
        ] as const;
        for (const [dx, dy, col] of drums) {
          g.rect(dx - 3, dy - 8, 6, 8).fill({ color: col }).stroke({ color: 0x0f172a, width: 0.9 });
          g.ellipse(dx, dy - 8, 3, 1.5).fill({ color: 0x5eead4 }).stroke({ color: 0x0f172a, width: 0.7 });
        }
      } else if (sec.kind === 'munitions') {
        // Stacked wooden ordnance crates & brass shell boxes
        g.rect(-10, -6, 10, 7).fill({ color: 0x92400e }).stroke({ color: 0x1c1917, width: 1.0 });
        g.rect(-1, -4, 9, 6).fill({ color: 0xb45309 }).stroke({ color: 0x1c1917, width: 1.0 });
        g.rect(-6, -11, 8, 6).fill({ color: 0xd97706 }).stroke({ color: 0x1c1917, width: 1.0 });
        g.circle(6, 1, 1.6).fill({ color: 0xfde047 });
        g.circle(9, 0, 1.6).fill({ color: 0xfde047 });
      } else {
        // Strategic Manpower sandbagged dispatch post
        g.poly([-10, 2, -5, -4, 5, -4, 10, 2, 5, 5, -5, 5])
          .fill({ color: 0x475569 })
          .stroke({ color: 0x0f172a, width: 1.0 });
        g.ellipse(-8, 4, 4, 2).fill({ color: 0xb59f74 }).stroke({ color: 0x5c4f35, width: 0.8 });
        g.ellipse(8, 4, 4, 2).fill({ color: 0xb59f74 }).stroke({ color: 0x5c4f35, width: 0.8 });
      }

      // Sector flagpole & rising faction pennant + top resource jewel
      g.moveTo(0, -4).lineTo(0, -34).stroke({ color: 0xe2e8f0, width: 1.8 });
      g.circle(0, -36, 4.2).fill({ color: kindCol, alpha: 0.98 }).stroke({ color: 0xffffff, width: 1.0 });
      const flagBottomY = -12;
      const flagTopY = -32;
      const flagY = flagBottomY + (flagTopY - flagBottomY) * (sec.owner ? 1 : Math.max(0.15, capFrac));
      g.poly([1, flagY, 13, flagY + 3.5, 1, flagY + 7.5])
        .fill({ color: sec.owner ? ownerCol : capCol, alpha: 0.95 })
        .stroke({ color: 0x0f172a, width: 0.85 });
    }
    for (const [id, node] of this.sectorNodes) {
      if (!activeSectorIds.has(id)) {
        this.vpLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        this.sectorNodes.delete(id);
      }
    }

    // 4. Pooled Depth-Sorted Isometric Buildings & Units (CRIT-01 zero-leak + Camera-Frustum Culled!)
    const activeBldIds = new Set<string>();
    for (const b of state.buildings) {
      if (b.hp <= 0) continue;
      activeBldIds.add(b.id);
      const fogVal = state.fog[Math.min(state.fog.length - 1, b.gy * state.width + b.gx)];
      const fogVisible = b.team === 'player' || state.cipherRevealTimer > 0 || fogVal > 0;
      const bc = getBuildingCenter(b);
      const visible = fogVisible && inView(bc.x, bc.y);

      const node = this.getOrCreateBuildingNode(b.id, b.kind, b.factionId);
      node.container.visible = visible;
      if (!visible) continue;

      const bp = BUILDING_BLUEPRINTS[b.kind];
      const iso = gridToIso(bc.x, bc.y);
      const col = this.resolveSlotColorHex(state, b.ownerSlotId, b.factionId, b.team);

      node.container.x = iso.x;
      node.container.y = iso.y;
      node.container.zIndex = isoDepthKey(bc.x, bc.y);

      const footRx = bp.footprint === 2 ? 52 : 30;
      const footRy = bp.footprint === 2 ? 26 : 15;
      node.footG.clear();
      node.footG.ellipse(0, 6, footRx, footRy).fill({ color: 0x000000, alpha: 0.36 });
      if (b.selected) {
        node.footG.ellipse(0, 4, footRx + 8, footRy + 5).stroke({ color: 0xfef08a, width: 2.5 });
      }

      const targetW =
        b.kind === 'hq'
          ? 118
          : b.kind === 'airfield'
            ? 122
            : b.kind === 'naval_pier'
              ? 114
              : b.kind === 'bunker'
                ? 66
                : b.kind === 'supply_depot'
                  ? 74
                  : 108;

      if (node.sprite) {
        node.sprite.alpha = b.buildProgress < 1 ? 0.4 + b.buildProgress * 0.55 : 1;
      } else {
        node.fallbackG.clear();
        node.fallbackG.rect(-24, -36, 48, 36).fill(col).stroke({ color: 0x111111, width: 2 });
      }

      // Scaffolding overlay
      node.scafG.clear();
      if (b.buildProgress < 1) {
        const hw = targetW * 0.34;
        const hh = targetW * 0.45 * b.buildProgress;
        node.scafG.rect(-hw, -hh - 8, hw * 2, hh + 12).stroke({ color: 0xd97706, width: 2 });
        node.scafG
          .moveTo(-hw, -hh - 8)
          .lineTo(hw, 4)
          .moveTo(hw, -hh - 8)
          .lineTo(-hw, 4)
          .stroke({ color: 0xf59e0b, width: 1.2, alpha: 0.85 });
      }

      // Damaged building rising smoke plume (Med/High)
      node.smokeG.clear();
      if (b.buildProgress >= 1 && b.hp / b.maxHp < 0.5 && this.quality !== 'low') {
        const t = state.elapsedSec;
        const puffCount = this.quality === 'high' ? 4 : 2;
        for (let i = 0; i < puffCount; i++) {
          const phase = (t * 0.8 + i * 0.27) % 1;
          node.smokeG
            .circle(Math.sin(t * 2 + i) * 7, -28 - phase * 38, 6 + phase * 11)
            .fill({ color: 0x1f2937, alpha: (1 - phase) * 0.55 });
        }
      }

      // Faction pennant + crisp Swiss health / build bar (respects healthBarMode & colorblindPalette)
      const barY = b.kind === 'hq' ? -68 : b.kind === 'bunker' || b.kind === 'supply_depot' ? -44 : -60;
      const hpPct = Math.max(0, b.hp / b.maxHp);
      const showBldBar =
        this.healthBarMode === 'always' ||
        b.selected ||
        b.buildProgress < 1 ||
        b.queue.length > 0 ||
        (this.healthBarMode === 'damaged' && hpPct < 0.995);
      node.hudG.clear();
      if (showBldBar) {
        node.hudG.rect(-28, barY, 8, 6).fill(col).stroke({ color: 0x111111, width: 1 });
        node.hudG.rect(-18, barY, 44, 6).fill(0x111111);
        node.hudG.rect(-17, barY + 1, 42 * hpPct, 4).fill(b.team === 'player' ? hpPlayerHex : hpEnemyHex);
      }

      if (b.buildProgress < 1) {
        node.hudG.rect(-18, barY + 8, 44, 4).fill(0x111111);
        node.hudG.rect(-17, barY + 9, 42 * b.buildProgress, 2).fill(0xf59e0b);
      } else if (b.queue.length > 0) {
        const q = b.queue[0];
        const prog = 1 - q.remainingSec / q.totalSec;
        node.hudG.rect(-18, barY + 8, 44, 4).fill(0x111111);
        node.hudG.rect(-17, barY + 9, 42 * prog, 2).fill(teamPlayerHex);
      }
    }
    for (const [id, node] of this.buildingNodes) {
      if (!activeBldIds.has(id)) {
        this.entityLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        this.buildingNodes.delete(id);
      }
    }

    const activeUnitIds = new Set<string>();
    for (const u of state.units) {
      if (u.hp <= 0 || u.dead) continue;
      activeUnitIds.add(u.id);
      const ugx = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
      const ugy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
      const fogVisible =
        u.team === 'player' || state.cipherRevealTimer > 0 || state.fog[ugy * state.width + ugx] === 2;
      const visible = fogVisible && inView(u.x, u.y);

      const node = this.getOrCreateUnitNode(u.id, u.kind, u.factionId);
      node.container.visible = visible;
      if (!visible) continue;

      const iso = gridToIso(u.x, u.y);
      const col = this.resolveSlotColorHex(state, u.ownerSlotId, u.factionId, u.team);
      const isAir = u.kind === 'air_recon' || u.kind === 'fighter' || u.kind === 'dive_bomber';
      const isNaval = u.kind === 'gunboat' || u.kind === 'monitor';
      const heading = u.smoothHeading ?? u.facing;

      const isMoving = u.path.length > 0;
      const bobY = isAir
        ? -28 + Math.sin(state.elapsedSec * 3.2 + u.moveBobPhase) * 3.5
        : isNaval
          ? Math.sin(state.elapsedSec * 2.4 + u.moveBobPhase) * 1.4
          : isMoving
            ? -Math.abs(Math.sin(u.moveBobPhase)) * (u.kind === 'infantry' ? 2.6 : 1.1)
            : 0;
      const recoilPx = u.recoilTimer > 0 ? Math.sin((u.recoilTimer / 0.2) * Math.PI) * 3.5 : 0;
      const recoilX = -Math.cos(heading) * recoilPx;
      const recoilY = -Math.sin(heading) * recoilPx * 0.5;

      node.container.x = iso.x;
      node.container.y = iso.y;
      node.container.zIndex = isoDepthKey(u.x, u.y) + (isAir ? 40 : 0.4);

      // Ground shadow / naval wake, faction hull ring & selection ring
      const shadowRx =
        u.kind === 'monitor'
          ? 27
          : u.kind === 'medium_tank' || u.kind === 'artillery' || u.kind === 'gunboat'
            ? 24
            : 18;
      node.baseG.clear();
      if (isNaval) {
        const wakePulse = 1 + Math.sin(state.elapsedSec * 4 + u.moveBobPhase) * 0.08;
        node.baseG
          .ellipse(0, 5, shadowRx * wakePulse, shadowRx * 0.48 * wakePulse)
          .stroke({ color: 0xbae6fd, width: 1.5, alpha: isMoving ? 0.55 : 0.3 });
      }
      node.baseG.ellipse(0, 4, shadowRx, shadowRx * 0.48).fill({ color: 0x000000, alpha: isAir ? 0.22 : 0.34 });
      // Distinct per-slot faction hull ring
      node.baseG.ellipse(0, 3, shadowRx - 2, (shadowRx - 2) * 0.48).stroke({ color: col, width: 1.7, alpha: 0.72 });
      if (u.selected) {
        const selCol =
          u.stance === 'hold'
            ? teamPlayerHex
            : u.stance === 'patrol'
              ? 0x14b8a6
              : u.stance === 'guard' || u.stance === 'retreat'
                ? 0xf59e0b
                : 0xfef08a;
        node.baseG
          .ellipse(0, 2, shadowRx + 5, (shadowRx + 5) * 0.52)
          .stroke({ color: selCol, width: 2.3 });
      }

      const targetW =
        u.kind === 'monitor'
          ? 80
          : u.kind === 'medium_tank' || u.kind === 'dive_bomber'
            ? 74
            : u.kind === 'air_recon' || u.kind === 'fighter' || u.kind === 'gunboat'
              ? 70
              : u.kind === 'artillery'
                ? 68
                : u.kind === 'mechanized'
                  ? 66
                  : u.kind === 'anti_tank'
                    ? 56
                    : 58;

      if (node.sprite) {
        const s = targetW / Math.max(1, node.sprite.texture.width);
        const isoDx = Math.cos(heading) - Math.sin(heading);
        node.sprite.scale.set(isoDx < 0 ? -s : s, s);
        node.sprite.x = recoilX;
        node.sprite.y = bobY + recoilY;
      } else {
        node.fallbackG.clear();
        node.fallbackG.circle(recoilX, -8 + bobY, 10).fill(col).stroke({ color: 0x111111, width: 1.5 });
      }

      // Spinning aircraft propeller blur on all Air units
      node.propG.clear();
      if (isAir) {
        const propAngle = state.elapsedSec * 28 + u.moveBobPhase;
        const isoDx = Math.cos(heading) - Math.sin(heading);
        const noseX = (isoDx < 0 ? -18 : 18) + recoilX;
        const noseY = -20 + bobY;
        const px = Math.cos(propAngle) * 7;
        const py = Math.sin(propAngle) * 3.5;
        node.propG
          .moveTo(noseX - px, noseY - py)
          .lineTo(noseX + px, noseY + py)
          .stroke({ color: 0xe2e8f0, width: 1.8, alpha: 0.78 });
        node.propG.circle(noseX, noseY, 2.5).fill({ color: 0xf8fafc, alpha: 0.65 });
      }

      // Faction pennant, Health bar, Suppression bar & Cover Shield
      const barY = isAir ? -56 : u.kind === 'medium_tank' || u.kind === 'artillery' || u.kind === 'monitor' ? -40 : -34;
      const hpPct = Math.max(0, u.hp / u.maxHp);
      const showUnitBar =
        this.healthBarMode === 'always' ||
        u.selected ||
        (this.healthBarMode === 'damaged' && hpPct < 0.995);
      node.hudG.clear();
      if (showUnitBar) {
        node.hudG.rect(-19, barY, 6, 5).fill(col).stroke({ color: 0x111111, width: 1 });
        node.hudG.rect(-12, barY, 30, 5).fill(0x111111);
        node.hudG.rect(-11, barY + 1, 28 * hpPct, 3).fill(u.team === 'player' ? hpPlayerHex : hpEnemyHex);
      }

      if (u.suppression >= 30) {
        node.hudG.rect(-12, barY + 6, 30, 3).fill(0x111111);
        node.hudG
          .rect(-11, barY + 6.5, 28 * Math.min(1, u.suppression / 100), 2)
          .fill(u.suppression >= 50 ? 0xf97316 : 0xfacc15);
      }

      if (u.inCover) {
        node.hudG
          .poly([22, barY - 1, 28, barY - 1, 28, barY + 3, 25, barY + 6, 22, barY + 3])
          .fill(0x0ea5e9)
          .stroke({ color: 0x111111, width: 1 });
      }

      // Stance / Control Group / Veterancy badge (update text only when string changes!)
      const labelParts: string[] = [];
      if (u.team === 'player' && u.controlGroup) labelParts.push(`[${u.controlGroup}]`);
      if (u.stance === 'hold') labelParts.push('HLD');
      else if (u.stance === 'retreat') labelParts.push('RET');
      else if (u.stance === 'patrol') labelParts.push('PTR');
      else if (u.stance === 'guard') labelParts.push('GRD');
      if (u.vetRank > 0) labelParts.push('★'.repeat(u.vetRank));
      const badgeStr = labelParts.join(' ');
      if (badgeStr.length > 0) {
        node.badgeText.visible = true;
        if (node.lastBadgeStr !== badgeStr) {
          node.badgeText.text = badgeStr;
          node.lastBadgeStr = badgeStr;
        }
        node.badgeText.x = 0;
        node.badgeText.y = barY - 2;
      } else {
        node.badgeText.visible = false;
      }
    }
    for (const [id, node] of this.unitNodes) {
      if (!activeUnitIds.has(id)) {
        this.entityLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        this.unitNodes.delete(id);
      }
    }

    // 5. Projectiles, Muzzle Flashes, Shockwaves & Explosions (frustum culled)
    this.fxLayer.clear();

    for (const mf of state.muzzleFlashes) {
      if (!inView(mf.x, mf.y)) continue;
      const iso = gridToIso(mf.x, mf.y);
      const ratio = mf.life / mf.maxLife;
      const r = 8 * mf.size * ratio;
      this.fxLayer.circle(iso.x, iso.y - 12, r * 1.45).fill({ color: 0xf97316, alpha: ratio * 0.7 });
      this.fxLayer.circle(iso.x, iso.y - 12, r * 0.75).fill({ color: 0xfef9c3, alpha: ratio });
    }

    for (const p of state.projectiles) {
      if (!inView(p.x, p.y) && !inView(p.targetX, p.targetY)) continue;
      const totalDist = Math.max(0.01, Math.hypot(p.targetX - p.fromX, p.targetY - p.fromY));
      const curDist = Math.hypot(p.x - p.fromX, p.y - p.fromY);
      const t = Math.min(1, curDist / totalDist);
      const arcLift = p.isArcing ? Math.sin(t * Math.PI) * 78 : 0;

      const cur = gridToIso(p.x, p.y);
      const from = gridToIso(p.fromX, p.fromY);
      const dx = cur.x - from.x;
      const dy = cur.y - from.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const tailLen = p.isArcing ? 18 : p.weaponKind === 'medium_tank' || p.weaponKind === 'monitor' ? 22 : 14;
      const tx = cur.x - (dx / len) * Math.min(len, tailLen);
      const ty = cur.y - (dy / len) * Math.min(len, tailLen);

      this.fxLayer
        .moveTo(tx, ty - 12 - arcLift * 0.85)
        .lineTo(cur.x, cur.y - 12 - arcLift)
        .stroke({ color: p.color, width: p.isArcing ? 3.2 : p.weaponKind === 'medium_tank' || p.weaponKind === 'monitor' ? 2.8 : 2, alpha: 0.9 });
      this.fxLayer.circle(cur.x, cur.y - 12 - arcLift, p.isArcing ? 3.6 : 2.2).fill(0xffffff);
    }

    for (const pt of state.particles) {
      if (!inView(pt.x, pt.y)) continue;
      const iso = gridToIso(pt.x, pt.y);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const r = Math.max(4, pt.radius * 22);
      if (pt.isShockwave) {
        this.fxLayer
          .ellipse(iso.x, iso.y - 6, r * 1.45, r * 0.72)
          .stroke({ color: pt.color, width: 2.5, alpha: alpha * 0.85 });
      }
      this.fxLayer.circle(iso.x, iso.y - 12, r * 1.15).fill({ color: 0x1c1917, alpha: alpha * 0.42 });
      this.fxLayer.circle(iso.x, iso.y - 10, r * 0.85).fill({ color: pt.color, alpha: alpha * 0.7 });
      this.fxLayer.circle(iso.x, iso.y - 8, r * 0.42).fill({ color: 0xfef08a, alpha: alpha * 0.88 });
    }

    // Pending Atomic Strike countdown warning reticle
    if (state.pendingAtomicStrike) {
      const strike = state.pendingAtomicStrike;
      const iso = gridToIso(strike.x, strike.y);
      const frac = Math.max(0, strike.countdown / strike.maxCountdown);
      const pulse = 0.65 + 0.35 * Math.sin(state.elapsedSec * 16);
      this.fxLayer
        .ellipse(iso.x, iso.y, 8.5 * HALF_TILE_W, 8.5 * HALF_TILE_H)
        .fill({ color: 0xef4444, alpha: 0.14 * pulse })
        .stroke({ color: 0xef4444, width: 3, alpha: 0.9 });
      this.fxLayer
        .ellipse(iso.x, iso.y, 8.5 * HALF_TILE_W * frac, 8.5 * HALF_TILE_H * frac)
        .stroke({ color: 0xfef08a, width: 2.5, alpha: 0.95 });
    }

    // Pooled Floating Combat Callouts (CRIT-01 zero-leak)
    const activeCalloutIds = new Set<string>();
    for (const fc of state.floatingCallouts) {
      activeCalloutIds.add(fc.id);
      let node = this.calloutNodes.get(fc.id);
      if (!node) {
        const text = new Text({ text: fc.text, style: this.getCalloutStyle(fc.color) });
        text.anchor.set(0.5, 1);
        this.calloutLayer.addChild(text);
        node = { text, color: fc.color };
        this.calloutNodes.set(fc.id, node);
      }
      const iso = gridToIso(fc.x, fc.y);
      const ratio = fc.life / fc.maxLife;
      node.text.x = iso.x;
      node.text.y = iso.y - 42 - (1 - ratio) * 26;
      node.text.alpha = Math.min(1, ratio * 1.5);
    }
    for (const [id, node] of this.calloutNodes) {
      if (!activeCalloutIds.has(id)) {
        this.calloutLayer.removeChild(node.text);
        node.text.destroy();
        this.calloutNodes.delete(id);
      }
    }

    // 6. Smooth Soft Offscreen Fog-of-War (~5 Hz update)
    this.updateSmoothFogCanvas(state);

    // 7. Placement Ghost (HIGH-03 half-tile fixed) or Ability / Atomic Target Reticle
    this.ghostLayer.clear();
    if (state.buildPlacementKind) {
      const ok = canPlaceBuilding(state, 'player', state.buildPlacementKind, this.hoverGrid.x, this.hoverGrid.y);
      const fp = BUILDING_BLUEPRINTS[state.buildPlacementKind].footprint;
      const gCol = ok ? 0x22c55e : 0xef4444;
      for (let dy = 0; dy < fp; dy++) {
        for (let dx = 0; dx < fp; dx++) {
          // HIGH-03: Center diamond at (gx + dx + 0.5, gy + dy + 0.5) matching terrain
          const iso = gridToIso(this.hoverGrid.x + dx + 0.5, this.hoverGrid.y + dy + 0.5);
          this.ghostLayer
            .poly([
              iso.x,
              iso.y - HALF_TILE_H,
              iso.x + HALF_TILE_W,
              iso.y,
              iso.x,
              iso.y + HALF_TILE_H,
              iso.x - HALF_TILE_W,
              iso.y,
            ])
            .fill({ color: gCol, alpha: 0.34 })
            .stroke({ color: gCol, width: 2 });
        }
      }
    } else if (state.atomicTargeting) {
      const iso = gridToIso(this.hoverGrid.x + 0.5, this.hoverGrid.y + 0.5);
      this.ghostLayer
        .ellipse(iso.x, iso.y, 8.5 * HALF_TILE_W, 8.5 * HALF_TILE_H)
        .fill({ color: 0xf59e0b, alpha: 0.16 })
        .stroke({ color: 0xef4444, width: 3 });
    } else if (state.abilityTargeting) {
      const iso = gridToIso(this.hoverGrid.x + 0.5, this.hoverGrid.y + 0.5);
      this.ghostLayer
        .ellipse(iso.x, iso.y, 132, 66)
        .fill({ color: 0xd92b2b, alpha: 0.2 })
        .stroke({ color: 0xd92b2b, width: 2.5 });
    }

    // 8. Ambient Biome Weather Overlay (Screen Space, Med/High)
    this.weatherLayer.clear();
    if (this.weatherParticles.length > 0 && this.mountEl) {
      const theme = BIOME_THEMES[state.config.biome];
      const w = this.mountEl.clientWidth;
      const h = this.mountEl.clientHeight;
      for (const wp of this.weatherParticles) {
        wp.x += wp.vx * safeDt;
        wp.y += wp.vy * safeDt;
        if (wp.x < 0) wp.x += w;
        if (wp.x > w) wp.x -= w;
        if (wp.y > h) {
          wp.y -= h;
          wp.x = Math.random() * w;
        }
        if (theme.weatherKind === 'rain') {
          this.weatherLayer
            .moveTo(wp.x, wp.y)
            .lineTo(wp.x - 3, wp.y + wp.size)
            .stroke({ color: theme.weatherColor, width: 1, alpha: wp.alpha });
        } else {
          this.weatherLayer
            .circle(wp.x, wp.y, wp.size)
            .fill({ color: theme.weatherColor, alpha: wp.alpha });
        }
      }
    }

    // 9. Drag-box Selection Rect
    this.selectionBoxLayer.clear();
    if (this.isBoxSelecting) {
      const x = Math.min(this.boxStart.x, this.boxCurrent.x);
      const y = Math.min(this.boxStart.y, this.boxCurrent.y);
      const w = Math.abs(this.boxCurrent.x - this.boxStart.x);
      const h = Math.abs(this.boxCurrent.y - this.boxStart.y);
      if (w > 4 && h > 4) {
        this.selectionBoxLayer
          .rect(x, y, w, h)
          .fill({ color: 0x38bdf8, alpha: 0.14 })
          .stroke({ color: 0xfef08a, width: 1.5 });
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;

    // CRIT-02: Remove all global window & canvas event listeners
    for (const cleanup of this.cleanupListeners) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.cleanupListeners = [];
    this.keysDown.clear();
    this.activePointers.clear();

    // Destroy all pooled nodes cleanly
    for (const node of this.buildingNodes.values()) {
      node.container.destroy({ children: true });
    }
    this.buildingNodes.clear();

    for (const node of this.unitNodes.values()) {
      node.container.destroy({ children: true });
    }
    this.unitNodes.clear();

    for (const node of this.vpNodes.values()) {
      node.container.destroy({ children: true });
    }
    this.vpNodes.clear();

    for (const node of this.sectorNodes.values()) {
      node.container.destroy({ children: true });
    }
    this.sectorNodes.clear();

    for (const node of this.calloutNodes.values()) {
      node.text.destroy();
    }
    this.calloutNodes.clear();

    try {
      this.clearTerrainCaches();
      this.fogTexture?.destroy(true);
      this.fogTexture = null;
      this.fogCanvas = null;
      this.fogCtx = null;
      if (this.initialized) {
        this.app.destroy(true, { children: true });
      }
    } catch {
      // Ignore if already destroyed
    }
  }
}
