import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { FACTIONS } from '../data/factions';
import { BiomeType } from '../data/worldMap';
import type { GraphicsQuality } from '../store/gameStore';
import {
  gridToIso,
  HALF_TILE_H,
  HALF_TILE_W,
  isoDepthKey,
  isoToGrid,
} from '../engine/tactical/isoMath';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  TacticalState,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import { canPlaceBuilding } from '../engine/tactical/tacticalEngine';

export interface IsometricRendererCallbacks {
  onSelectEntities: (unitIds: string[], buildingId: string | null) => void;
  onRightClickGround: (gx: number, gy: number) => void;
  onRightClickEnemy: (entityId: string) => void;
  onPlaceBuildingClick: (gx: number, gy: number) => void;
  onAbilityTargetClick: (gx: number, gy: number) => void;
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

const BUILDING_SPRITE_URLS: Record<BuildingKind, string> = {
  hq: './sprites/bld_hq.png',
  barracks: './sprites/bld_barracks.png',
  armor_foundry: './sprites/bld_foundry.png',
  artillery_battery: './sprites/bld_artillery.png',
  bunker: './sprites/bld_bunker.png',
  supply_depot: './sprites/bld_depot.png',
};

const UNIT_SPRITE_URLS: Record<UnitKind, string> = {
  infantry: './sprites/unit_infantry.png',
  anti_tank: './sprites/unit_anti_tank.png',
  mechanized: './sprites/unit_mechanized.png',
  medium_tank: './sprites/unit_tank.png',
  artillery: './sprites/unit_artillery.png',
  air_recon: './sprites/unit_air.png',
};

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

export class IsometricBattleRenderer {
  private app: Application;
  private worldContainer: Container;
  private terrainLayer: Container;
  private decalLayer: Graphics;
  private orderLayer: Graphics;
  private vpLayer: Container;
  private entityLayer: Container;
  private fxLayer: Graphics;
  private calloutLayer: Container;
  private fogLayer: Graphics;
  private ghostLayer: Graphics;
  private weatherLayer: Graphics;
  private selectionBoxLayer: Graphics;

  private bldTextures = new Map<BuildingKind, Texture>();
  private unitTextures = new Map<UnitKind, Texture>();
  private terrainTexture: Texture | null = null;

  private callbacks: IsometricRendererCallbacks;
  private latestState: TacticalState | null = null;
  private hoverGrid = { x: 20, y: 20 };

  private keysDown = new Set<string>();
  private isBoxSelecting = false;
  private boxStart = { x: 0, y: 0 };
  private boxCurrent = { x: 0, y: 0 };
  private isPanning = false;
  private panStart = { x: 0, y: 0 };
  private worldStart = { x: 0, y: 0 };
  private destroyed = false;
  private terrainBaked = false;

  // Base camera coordinates (kept separate from transient screen-shake offset)
  private camX = 0;
  private camY = 0;
  private camScale = 0.92;

  private quality: GraphicsQuality = 'high';
  private weatherParticles: WeatherParticle[] = [];
  private touchMode: 'select' | 'order' | 'pan' = 'select';
  private attackMoveArmed = false;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  constructor(callbacks: IsometricRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.terrainLayer = new Container();
    this.decalLayer = new Graphics();
    this.orderLayer = new Graphics();
    this.vpLayer = new Container();
    this.entityLayer = new Container();
    this.entityLayer.sortableChildren = true;
    this.fxLayer = new Graphics();
    this.calloutLayer = new Container();
    this.fogLayer = new Graphics();
    this.ghostLayer = new Graphics();
    this.weatherLayer = new Graphics();
    this.selectionBoxLayer = new Graphics();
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
    if (this.destroyed) return;

    mountEl.innerHTML = '';
    mountEl.appendChild(this.app.canvas);

    this.worldContainer.addChild(
      this.terrainLayer,
      this.decalLayer,
      this.orderLayer,
      this.vpLayer,
      this.entityLayer,
      this.fxLayer,
      this.calloutLayer,
      this.fogLayer,
      this.ghostLayer
    );
    this.app.stage.addChild(this.worldContainer, this.weatherLayer, this.selectionBoxLayer);

    // Center camera over Player HQ
    const startIso = gridToIso(9, 30);
    this.camScale = 0.95;
    this.camX = mountEl.clientWidth / 2 - startIso.x * this.camScale;
    this.camY = mountEl.clientHeight / 2 - startIso.y * this.camScale;
    this.applyCamera(0, 0);

    this.bakeCoHTerrain(initialState);
    this.initWeatherParticles(initialState.config.biome);
    this.attachControls(mountEl);

    await this.loadSprites();
  }

  public setQuality(q: GraphicsQuality): void {
    this.quality = q;
    if (this.latestState) {
      this.initWeatherParticles(this.latestState.config.biome);
    }
  }

  public setAttackMoveArmed(armed: boolean): void {
    this.attackMoveArmed = armed;
    if (this.app.canvas) {
      this.app.canvas.style.cursor = armed ? 'crosshair' : 'default';
    }
  }

  private applyCamera(shakeX: number, shakeY: number): void {
    this.worldContainer.scale.set(this.camScale);
    this.worldContainer.x = this.camX + shakeX;
    this.worldContainer.y = this.camY + shakeY;
  }

  private async loadSprites(): Promise<void> {
    const entries: Array<{ group: 'bld' | 'unit'; key: string; url: string }> = [
      ...(Object.entries(BUILDING_SPRITE_URLS) as [BuildingKind, string][]).map(([key, url]) => ({
        group: 'bld' as const,
        key,
        url,
      })),
      ...(Object.entries(UNIT_SPRITE_URLS) as [UnitKind, string][]).map(([key, url]) => ({
        group: 'unit' as const,
        key,
        url,
      })),
    ];

    await Promise.all(
      entries.map(async (entry) => {
        try {
          const tex = await Assets.load<Texture>(entry.url);
          if (this.destroyed) return;
          if (entry.group === 'bld') this.bldTextures.set(entry.key as BuildingKind, tex);
          else this.unitTextures.set(entry.key as UnitKind, tex);
        } catch {
          // Fallback procedural rendering if asset unavailable
        }
      })
    );
  }

  public setTouchMode(mode: 'select' | 'order' | 'pan'): void {
    this.touchMode = mode;
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.camScale;
    const newScale = Math.max(0.45, Math.min(1.85, oldScale * factor));
    const ratio = newScale / oldScale;
    this.camScale = newScale;
    this.camX = cx - (cx - this.camX) * ratio;
    this.camY = cy - (cy - this.camY) * ratio;
    this.applyCamera(0, 0);
  }

  public centerOnGrid(gx: number, gy: number): void {
    if (this.destroyed || !this.mountEl) return;
    const iso = gridToIso(gx, gy);
    this.camX = this.mountEl.clientWidth / 2 - iso.x * this.camScale;
    this.camY = this.mountEl.clientHeight / 2 - iso.y * this.camScale;
    this.applyCamera(0, 0);
  }

  /** Returns the current camera viewport bounds in grid coordinates for drawing the minimap camera box */
  public getVisibleGridBounds(): { minX: number; maxX: number; minY: number; maxY: number } | null {
    if (this.destroyed || !this.mountEl) return null;
    const w = this.mountEl.clientWidth;
    const h = this.mountEl.clientHeight;
    const corners = [
      { sx: 0, sy: 0 },
      { sx: w, sy: 0 },
      { sx: 0, sy: h },
      { sx: w, sy: h },
    ].map(({ sx, sy }) => {
      const wx = (sx - this.camX) / this.camScale;
      const wy = (sy - this.camY) / this.camScale;
      return isoToGrid(wx, wy);
    });
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  }

  /**
   * Bakes a seamless, organic Company of Heroes–style painted battlefield surface
   * onto an offscreen canvas texture — ZERO checkerboard diamond grid!
   */
  private bakeCoHTerrain(state: TacticalState): void {
    this.terrainLayer.removeChildren();
    if (this.terrainTexture) {
      this.terrainTexture.destroy(true);
      this.terrainTexture = null;
    }

    const theme = BIOME_THEMES[state.config.biome];
    const rand = seededRand(state.config.seed * 7919 + 1935);

    // Iso bounds for a WxH map: x in [-H*HALF_TILE_W, W*HALF_TILE_W], y in [0, (W+H)*HALF_TILE_H]
    const pad = 96;
    const minIsoX = -state.height * HALF_TILE_W - pad;
    const maxIsoX = state.width * HALF_TILE_W + pad;
    const minIsoY = -pad;
    const maxIsoY = (state.width + state.height) * HALF_TILE_H + pad;
    const canvasW = Math.ceil(maxIsoX - minIsoX);
    const canvasH = Math.ceil(maxIsoY - minIsoY);

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;

    const toC = (gx: number, gy: number) => {
      const p = gridToIso(gx, gy);
      return { x: p.x - minIsoX, y: p.y - minIsoY };
    };

    // Clip to outer isometric battlefield diamond
    const top = toC(0, 0);
    const right = toC(state.width, 0);
    const bottom = toC(state.width, state.height);
    const left = toC(0, state.height);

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

    // 2. Layered organic biome macro-patches (meadows, damp soil, sun-baked earth, snow drifts)
    for (let i = 0; i < 420; i++) {
      const gx = rand() * state.width;
      const gy = rand() * state.height;
      const c = toC(gx, gy);
      const rx = 38 + rand() * 115;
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

    // 3. Organic micro-speckle texture (soil grain, grass blades, pebbles)
    for (let i = 0; i < 4200; i++) {
      const gx = rand() * state.width;
      const gy = rand() * state.height;
      const c = toC(gx, gy);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,240,0.06)' : 'rgba(10,12,8,0.11)';
      ctx.fillRect(c.x, c.y, 1.5 + rand() * 3.5, 1 + rand() * 2);
    }

    // 4. Continuous seamless WWII dirt road network (connected round-capped strokes — zero tile stamps!)
    const isRoad = (x: number, y: number) =>
      x >= 0 && x < state.width && y >= 0 && y < state.height && state.tiles[y * state.width + x] === 'road';

    const strokeRoadNetwork = (color: string, width: number, alpha: number, ox = 0, oy = 0) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let gy = 0; gy < state.height; gy++) {
        for (let gx = 0; gx < state.width; gx++) {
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

    // Muddy road shoulder -> compacted gravel roadbed -> sunlit road crown -> twin armor tread ruts
    strokeRoadNetwork(theme.roadEdge, 40, 0.52);
    strokeRoadNetwork(theme.roadHex, 26, 0.92);
    strokeRoadNetwork(theme.patchB, 14, 0.18);
    strokeRoadNetwork('#2a2118', 2.2, 0.28, -5, -2.5);
    strokeRoadNetwork('#2a2118', 2.2, 0.28, 5, 2.5);
    ctx.globalAlpha = 1;

    // 5. Realistic Water ponds/streams, Mossy Boulders, Shattered Ruins, Resource Nodes & Forest Canopies
    for (let gy = 0; gy < state.height; gy++) {
      for (let gx = 0; gx < state.width; gx++) {
        const tile = state.tiles[gy * state.width + gx];
        const c = toC(gx + 0.5, gy + 0.5);

        if (tile === 'water') {
          // Muddy bank + deep reflective river water
          ctx.fillStyle = theme.mudHex;
          ctx.globalAlpha = 0.7;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 34, 18, 0, 0, Math.PI * 2);
          ctx.fill();

          const wGrad = ctx.createRadialGradient(c.x - 4, c.y - 2, 3, c.x, c.y, 28);
          wGrad.addColorStop(0, '#2d6285');
          wGrad.addColorStop(1, '#173852');
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = wGrad;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, 28, 14.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Water glint
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(c.x - 10, c.y - 2);
          ctx.lineTo(c.x + 6, c.y - 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (tile === 'rock') {
          // Ground shadow + faceted boulder cluster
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

          // Sunlit top ridge facet
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.moveTo(c.x - 9, c.y - 11);
          ctx.lineTo(c.x + 4, c.y - 15);
          ctx.lineTo(c.x + 5, c.y - 3);
          ctx.lineTo(c.x - 11, c.y - 1);
          ctx.closePath();
          ctx.fill();
        } else if (tile === 'ruins') {
          // Company of Heroes shattered brick wall + rubble cover
          ctx.fillStyle = 'rgba(24,20,16,0.45)';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 2, 26, 13, 0, 0, Math.PI * 2);
          ctx.fill();

          // Rubble chunks
          for (let r = 0; r < 6; r++) {
            const rx = c.x + (rand() - 0.5) * 28;
            const ry = c.y + (rand() - 0.5) * 14;
            ctx.fillStyle = r % 2 === 0 ? '#6e645b' : '#855849';
            ctx.fillRect(rx, ry, 4 + rand() * 4, 3 + rand() * 3);
          }

          // Broken L-shaped masonry wall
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
          // Dark leafy underbrush pad (signals natural cover)
          ctx.fillStyle = theme.foliageDark;
          ctx.globalAlpha = 0.5;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 2, 25, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          // Cluster of 2-3 organic painted trees with ground shadows
          const treeCount = 2 + (gx + gy) % 2;
          for (let t = 0; t < treeCount; t++) {
            const tx = c.x + (t - 0.7) * 11 + (rand() - 0.5) * 6;
            const ty = c.y + (t % 2 === 0 ? -3 : 4) + (rand() - 0.5) * 4;
            const r = 8.5 + rand() * 4.5;

            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.32)';
            ctx.beginPath();
            ctx.ellipse(tx + 5, ty + 4, r * 1.1, r * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();

            // Trunk
            ctx.fillStyle = '#3d2c1e';
            ctx.fillRect(tx - 1.5, ty - 7, 3, 9);

            // Layered canopy lobes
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
          // Supply cache pad with sandbags & crates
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

    // Subtle dark vignette border around battlefield perimeter
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(right.x, right.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.lineTo(left.x, left.y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    this.terrainTexture = Texture.from(canvas);
    const sprite = new Sprite(this.terrainTexture);
    sprite.x = minIsoX;
    sprite.y = minIsoY;
    this.terrainLayer.addChild(sprite);
    this.terrainBaked = true;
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
        vy: theme.weatherKind === 'rain' ? 240 + Math.random() * 90 : theme.weatherKind === 'snow' ? 35 + Math.random() * 25 : 15,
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
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const onKeyDown = (e: KeyboardEvent) => this.keysDown.add(e.key.toLowerCase());
    const onKeyUp = (e: KeyboardEvent) => this.keysDown.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onPointerDown = (e: PointerEvent) => {
      if (!this.latestState) return;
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

      if (e.pointerType === 'mouse' && (e.button === 1 || (e.button === 0 && e.shiftKey))) {
        this.isPanning = true;
        this.panStart = { x: e.clientX, y: e.clientY };
        this.worldStart = { x: this.camX, y: this.camY };
        return;
      }

      if (e.pointerType === 'mouse' && e.button === 2) {
        this.attackMoveArmed = false;
        canvas.style.cursor = 'default';
        this.handleOrderClick(grid.x, grid.y);
        return;
      }

      if (e.pointerType !== 'mouse') {
        if (this.latestState.buildPlacementKind) {
          this.callbacks.onPlaceBuildingClick(Math.floor(grid.x), Math.floor(grid.y));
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
        if (this.touchMode === 'order' || this.attackMoveArmed) {
          this.attackMoveArmed = false;
          this.handleOrderClick(grid.x, grid.y);
          return;
        }
      }

      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (this.latestState.buildPlacementKind) {
        this.callbacks.onPlaceBuildingClick(Math.floor(grid.x), Math.floor(grid.y));
        return;
      }
      if (this.latestState.abilityTargeting) {
        this.callbacks.onAbilityTargetClick(grid.x, grid.y);
        return;
      }
      if (this.attackMoveArmed) {
        this.attackMoveArmed = false;
        canvas.style.cursor = 'default';
        this.handleOrderClick(grid.x, grid.y);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      this.isBoxSelecting = true;
      this.boxStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.boxCurrent = { ...this.boxStart };
    };

    const onPointerMove = (e: PointerEvent) => {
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
        this.applyCamera(0, 0);
        return;
      }

      const world = this.screenToWorld(e.clientX, e.clientY);
      const grid = isoToGrid(world.x, world.y);
      this.hoverGrid = { x: Math.floor(grid.x), y: Math.floor(grid.y) };

      if (this.isPanning) {
        this.camX = this.worldStart.x + (e.clientX - this.panStart.x);
        this.camY = this.worldStart.y + (e.clientY - this.panStart.y);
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
          (u) => u.team === 'player' && Math.hypot(u.x - grid.x, u.y - grid.y) <= 1.4
        );
        if (hitUnit) {
          this.callbacks.onSelectEntities([hitUnit.id], null);
          return;
        }
        const hitBld = this.latestState.buildings.find((b) => {
          if (b.team !== 'player') return false;
          const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
          return grid.x >= b.gx - 0.5 && grid.x <= b.gx + fp + 0.5 && grid.y >= b.gy - 0.5 && grid.y <= b.gy + fp + 0.5;
        });
        if (hitBld) {
          this.callbacks.onSelectEntities([], hitBld.id);
          return;
        }
        this.callbacks.onSelectEntities([], null);
      } else {
        const minX = Math.min(this.boxStart.x, this.boxCurrent.x);
        const maxX = Math.max(this.boxStart.x, this.boxCurrent.x);
        const minY = Math.min(this.boxStart.y, this.boxCurrent.y);
        const maxY = Math.max(this.boxStart.y, this.boxCurrent.y);

        const selectedIds: string[] = [];
        for (const u of this.latestState.units) {
          if (u.team !== 'player') continue;
          const iso = gridToIso(u.x, u.y);
          const sx = iso.x * this.camScale + this.camX;
          const sy = iso.y * this.camScale + this.camY;
          if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
            selectedIds.push(u.id);
          }
        }
        this.callbacks.onSelectEntities(selectedIds, null);
      }
    };

    const onWheel = (e: WheelEvent) => {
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
      this.applyCamera(0, 0);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
  }

  private handleOrderClick(gx: number, gy: number): void {
    if (!this.latestState) return;
    const enemyUnit = this.latestState.units.find(
      (u) => u.team === 'enemy' && Math.hypot(u.x - gx, u.y - gy) <= 1.5
    );
    if (enemyUnit) {
      this.callbacks.onRightClickEnemy(enemyUnit.id);
      return;
    }
    const enemyBld = this.latestState.buildings.find((b) => {
      if (b.team !== 'enemy') return false;
      const fp = BUILDING_BLUEPRINTS[b.kind].footprint;
      return gx >= b.gx - 0.5 && gx <= b.gx + fp + 0.5 && gy >= b.gy - 0.5 && gy <= b.gy + fp + 0.5;
    });
    if (enemyBld) {
      this.callbacks.onRightClickEnemy(enemyBld.id);
      return;
    }
    this.callbacks.onRightClickGround(gx, gy);
  }

  public render(state: TacticalState): void {
    if (this.destroyed) return;
    this.latestState = state;
    if (!this.terrainBaked) this.bakeCoHTerrain(state);

    // Keyboard camera panning
    const panSpeed = 12;
    if (this.keysDown.has('w') || this.keysDown.has('arrowup')) this.camY += panSpeed;
    if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) this.camY -= panSpeed;
    if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) this.camX += panSpeed;
    if (this.keysDown.has('d') || this.keysDown.has('arrowright')) this.camX -= panSpeed;

    // Adaptive screen shake
    const shakeScale = this.quality === 'high' ? 1.0 : this.quality === 'medium' ? 0.5 : 0;
    const shakeMag = state.cameraShake * shakeScale;
    const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    this.applyCamera(shakeX, shakeY);

    // 1. Persistent Ground Blast Craters & Scorch Decals (quality-capped)
    this.decalLayer.clear();
    const maxCraters = this.quality === 'high' ? 64 : this.quality === 'medium' ? 24 : 0;
    if (maxCraters > 0 && state.scorchDecals.length > 0) {
      const startIdx = Math.max(0, state.scorchDecals.length - maxCraters);
      for (let i = startIdx; i < state.scorchDecals.length; i++) {
        const d = state.scorchDecals[i];
        const iso = gridToIso(d.x, d.y);
        const rx = d.radius * 22;
        const ry = d.radius * 11;
        this.decalLayer
          .ellipse(iso.x, iso.y, rx, ry)
          .fill({ color: 0x1a1510, alpha: d.alpha * 0.72 });
        this.decalLayer
          .ellipse(iso.x, iso.y, rx * 0.55, ry * 0.55)
          .fill({ color: 0x0b0907, alpha: d.alpha * 0.9 });
      }
    }

    // 2. Selected Unit Order Arrows & Production Rally Lines
    this.orderLayer.clear();
    for (const b of state.buildings) {
      if (!b.selected || b.team !== 'player' || BUILDING_BLUEPRINTS[b.kind].trainableUnits.length === 0) continue;
      const from = gridToIso(b.gx + 0.5, b.gy + 0.5);
      const to = gridToIso(b.rallyPoint.x, b.rallyPoint.y);
      this.orderLayer.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0x38bdf8, width: 2, alpha: 0.75 });
      this.orderLayer.circle(to.x, to.y, 5).fill({ color: 0x38bdf8, alpha: 0.85 });
      this.orderLayer.moveTo(to.x, to.y).lineTo(to.x, to.y - 16).stroke({ color: 0xfafaf7, width: 1.6 });
      this.orderLayer
        .poly([to.x, to.y - 16, to.x + 11, to.y - 12, to.x, to.y - 8])
        .fill(0x38bdf8);
    }
    for (const u of state.units) {
      if (!u.selected || u.team !== 'player') continue;
      const dest = u.path.length > 0 ? u.path[u.path.length - 1] : null;
      if (dest) {
        const from = gridToIso(u.x, u.y);
        const to = gridToIso(dest.x, dest.y);
        const lineCol = u.attackMoveTarget ? 0xf59e0b : 0x38bdf8;
        this.orderLayer.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: lineCol, width: 1.5, alpha: 0.55 });
        this.orderLayer.circle(to.x, to.y, 4).stroke({ color: lineCol, width: 1.5, alpha: 0.8 });
      }
    }

    // 3. Victory Points
    this.vpLayer.removeChildren();
    for (const vp of state.victoryPoints) {
      const iso = gridToIso(vp.gx + 0.5, vp.gy + 0.5);
      const g = new Graphics();
      const ringCol = vp.owner === 'player' ? 0x38bdf8 : vp.owner === 'enemy' ? 0xef4444 : 0xf59e0b;
      g.ellipse(iso.x, iso.y, 34, 17).stroke({ color: ringCol, width: 2.5, alpha: 0.9 });
      g.moveTo(iso.x, iso.y).lineTo(iso.x, iso.y - 34).stroke({ color: 0xfafaf7, width: 2.2 });
      g.poly([iso.x, iso.y - 34, iso.x + 18, iso.y - 28, iso.x, iso.y - 21]).fill(ringCol);
      this.vpLayer.addChild(g);
    }

    // 4. Depth-sorted Isometric Buildings & Units
    this.entityLayer.removeChildren();
    const playerColor = parseInt(FACTIONS[state.config.playerFaction].color.replace('#', ''), 16);
    const enemyColor = parseInt(FACTIONS[state.config.enemyFaction].color.replace('#', ''), 16);

    const badgeTextStyle = new TextStyle({
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 9,
      fill: 0xfef08a,
      fontWeight: '900',
      stroke: { color: 0x111111, width: 2.5 },
    });

    // Buildings
    for (const b of state.buildings) {
      const fogVal = state.fog[Math.min(state.fog.length - 1, b.gy * state.width + b.gx)];
      if (b.team === 'enemy' && fogVal === 0) continue;

      const bp = BUILDING_BLUEPRINTS[b.kind];
      const cx = b.gx + bp.footprint / 2;
      const cy = b.gy + bp.footprint / 2;
      const iso = gridToIso(cx, cy);
      const col = b.team === 'player' ? playerColor : enemyColor;

      const c = new Container();
      c.x = iso.x;
      c.y = iso.y;
      c.zIndex = isoDepthKey(cx, cy);

      const footG = new Graphics();
      const footRx = bp.footprint === 2 ? 52 : 30;
      const footRy = bp.footprint === 2 ? 26 : 15;
      footG.ellipse(0, 6, footRx, footRy).fill({ color: 0x000000, alpha: 0.36 });
      if (b.selected) {
        footG.ellipse(0, 4, footRx + 8, footRy + 5).stroke({ color: 0xfef08a, width: 2.5 });
      }
      c.addChild(footG);

      const tex = this.bldTextures.get(b.kind);
      const targetW =
        b.kind === 'hq' ? 118 : b.kind === 'bunker' ? 66 : b.kind === 'supply_depot' ? 74 : 108;

      if (tex) {
        const sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.72);
        const scale = targetW / Math.max(1, tex.width);
        sp.scale.set(scale);
        sp.alpha = b.buildProgress < 1 ? 0.4 + b.buildProgress * 0.55 : 1;
        c.addChild(sp);
      } else {
        const fallback = new Graphics();
        fallback.rect(-24, -36, 48, 36).fill(col).stroke({ color: 0x111111, width: 2 });
        c.addChild(fallback);
      }

      // Construction scaffolding overlay while building
      if (b.buildProgress < 1) {
        const scaf = new Graphics();
        const hw = targetW * 0.34;
        const hh = targetW * 0.45 * b.buildProgress;
        scaf.rect(-hw, -hh - 8, hw * 2, hh + 12).stroke({ color: 0xd97706, width: 2 });
        scaf.moveTo(-hw, -hh - 8).lineTo(hw, 4).moveTo(hw, -hh - 8).lineTo(-hw, 4).stroke({ color: 0xf59e0b, width: 1.2, alpha: 0.85 });
        c.addChild(scaf);
      }

      // Damaged building rising smoke plume (Med/High)
      if (b.buildProgress >= 1 && b.hp / b.maxHp < 0.5 && this.quality !== 'low') {
        const smoke = new Graphics();
        const t = state.elapsedSec;
        const puffCount = this.quality === 'high' ? 4 : 2;
        for (let i = 0; i < puffCount; i++) {
          const phase = (t * 0.8 + i * 0.27) % 1;
          smoke
            .circle(Math.sin(t * 2 + i) * 7, -28 - phase * 38, 6 + phase * 11)
            .fill({ color: 0x1f2937, alpha: (1 - phase) * 0.55 });
        }
        c.addChild(smoke);
      }

      // Faction pennant + crisp Swiss health / build bar
      const barY = b.kind === 'hq' ? -68 : b.kind === 'bunker' || b.kind === 'supply_depot' ? -44 : -60;
      const hudG = new Graphics();
      const hpPct = Math.max(0, b.hp / b.maxHp);
      hudG.rect(-28, barY, 8, 6).fill(col).stroke({ color: 0x111111, width: 1 });
      hudG.rect(-18, barY, 44, 6).fill(0x111111);
      hudG
        .rect(-17, barY + 1, 42 * hpPct, 4)
        .fill(b.team === 'player' ? 0x22c55e : 0xef4444);

      if (b.buildProgress < 1) {
        hudG.rect(-18, barY + 8, 44, 4).fill(0x111111);
        hudG.rect(-17, barY + 9, 42 * b.buildProgress, 2).fill(0xf59e0b);
      } else if (b.queue.length > 0) {
        const q = b.queue[0];
        const prog = 1 - q.remainingSec / q.totalSec;
        hudG.rect(-18, barY + 8, 44, 4).fill(0x111111);
        hudG.rect(-17, barY + 9, 42 * prog, 2).fill(0x38bdf8);
      }
      c.addChild(hudG);
      this.entityLayer.addChild(c);
    }

    // Units
    for (const u of state.units) {
      const ugx = Math.max(0, Math.min(state.width - 1, Math.floor(u.x)));
      const ugy = Math.max(0, Math.min(state.height - 1, Math.floor(u.y)));
      if (u.team === 'enemy' && state.fog[ugy * state.width + ugx] !== 2) continue;

      const iso = gridToIso(u.x, u.y);
      const col = u.team === 'player' ? playerColor : enemyColor;
      const isAir = u.kind === 'air_recon';

      // Motion polish: gentle bob when moving, firing recoil kick, airborne hover
      const isMoving = u.path.length > 0;
      const bobY = isAir
        ? -26 + Math.sin(state.elapsedSec * 3.2 + u.moveBobPhase) * 3.5
        : isMoving
          ? -Math.abs(Math.sin(u.moveBobPhase)) * (u.kind === 'infantry' ? 2.6 : 1.1)
          : 0;
      const recoilPx = u.recoilTimer > 0 ? Math.sin((u.recoilTimer / 0.2) * Math.PI) * 3.5 : 0;
      const recoilX = -Math.cos(u.facing) * recoilPx;
      const recoilY = -Math.sin(u.facing) * recoilPx * 0.5;

      const c = new Container();
      c.x = iso.x;
      c.y = iso.y;
      c.zIndex = isoDepthKey(u.x, u.y) + (isAir ? 40 : 0.4);

      // Ground shadow & selection ring
      const baseG = new Graphics();
      const shadowRx = u.kind === 'medium_tank' || u.kind === 'artillery' ? 24 : 18;
      baseG.ellipse(0, 4, shadowRx, shadowRx * 0.48).fill({ color: 0x000000, alpha: isAir ? 0.22 : 0.36 });
      if (u.selected) {
        baseG.ellipse(0, 2, shadowRx + 5, (shadowRx + 5) * 0.52).stroke({ color: 0xfef08a, width: 2.2 });
      }
      c.addChild(baseG);

      // Isometric WWII Unit Sprite
      const tex = this.unitTextures.get(u.kind);
      const targetW =
        u.kind === 'medium_tank'
          ? 74
          : u.kind === 'air_recon'
            ? 70
            : u.kind === 'artillery'
              ? 68
              : u.kind === 'mechanized'
                ? 66
                : u.kind === 'anti_tank'
                  ? 56
                  : 58;

      if (tex) {
        const sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.72);
        const s = targetW / Math.max(1, tex.width);
        const isoDx = Math.cos(u.facing) - Math.sin(u.facing);
        sp.scale.set(isoDx < 0 ? -s : s, s);
        sp.x = recoilX;
        sp.y = bobY + recoilY;
        c.addChild(sp);
      } else {
        const fb = new Graphics();
        fb.circle(recoilX, -8 + bobY, 10).fill(col).stroke({ color: 0x111111, width: 1.5 });
        c.addChild(fb);
      }

      // Faction pennant, Health bar, Suppression bar, Cover Shield & Veterancy Chevrons
      const barY = isAir ? -56 : u.kind === 'medium_tank' || u.kind === 'artillery' ? -40 : -34;
      const hudG = new Graphics();
      const hpPct = Math.max(0, u.hp / u.maxHp);
      hudG.rect(-19, barY, 6, 5).fill(col).stroke({ color: 0x111111, width: 1 });
      hudG.rect(-12, barY, 30, 5).fill(0x111111);
      hudG
        .rect(-11, barY + 1, 28 * hpPct, 3)
        .fill(u.team === 'player' ? 0x22c55e : 0xef4444);

      // Suppression bar (amber) when suppressed
      if (u.suppression >= 30) {
        hudG.rect(-12, barY + 6, 30, 3).fill(0x111111);
        hudG
          .rect(-11, barY + 6.5, 28 * Math.min(1, u.suppression / 100), 2)
          .fill(u.suppression >= 50 ? 0xf97316 : 0xfacc15);
      }

      // Cover Shield indicator (teal shield next to health bar)
      if (u.inCover) {
        hudG
          .poly([22, barY - 1, 28, barY - 1, 28, barY + 3, 25, barY + 6, 22, barY + 3])
          .fill(0x0ea5e9)
          .stroke({ color: 0x111111, width: 1 });
      }
      c.addChild(hudG);

      // Veterancy stars & control group badge
      if (u.vetRank > 0 || (u.team === 'player' && u.controlGroup)) {
        const labelParts: string[] = [];
        if (u.controlGroup) labelParts.push(`[${u.controlGroup}]`);
        if (u.vetRank > 0) labelParts.push('★'.repeat(u.vetRank));
        const badge = new Text({ text: labelParts.join(' '), style: badgeTextStyle });
        badge.anchor.set(0.5, 1);
        badge.x = 0;
        badge.y = barY - 2;
        c.addChild(badge);
      }

      this.entityLayer.addChild(c);
    }

    // 5. Projectiles (Glowing Tracers + Parabolic Arcing Artillery Shells), Muzzle Flashes & Explosions
    this.fxLayer.clear();

    // Muzzle flashes
    for (const mf of state.muzzleFlashes) {
      const iso = gridToIso(mf.x, mf.y);
      const ratio = mf.life / mf.maxLife;
      const r = 8 * mf.size * ratio;
      this.fxLayer.circle(iso.x, iso.y - 12, r * 1.45).fill({ color: 0xf97316, alpha: ratio * 0.7 });
      this.fxLayer.circle(iso.x, iso.y - 12, r * 0.75).fill({ color: 0xfef9c3, alpha: ratio });
    }

    // Projectiles & Tracers
    for (const p of state.projectiles) {
      const totalDist = Math.max(0.01, Math.hypot(p.targetX - p.fromX, p.targetY - p.fromY));
      const curDist = Math.hypot(p.x - p.fromX, p.y - p.fromY);
      const t = Math.min(1, curDist / totalDist);
      const arcLift = p.isArcing ? Math.sin(t * Math.PI) * 78 : 0;

      const cur = gridToIso(p.x, p.y);
      const from = gridToIso(p.fromX, p.fromY);
      const dx = cur.x - from.x;
      const dy = cur.y - from.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const tailLen = p.isArcing ? 18 : p.weaponKind === 'medium_tank' ? 22 : 14;
      const tx = cur.x - (dx / len) * Math.min(len, tailLen);
      const ty = cur.y - (dy / len) * Math.min(len, tailLen);

      this.fxLayer
        .moveTo(tx, ty - 12 - arcLift * 0.85)
        .lineTo(cur.x, cur.y - 12 - arcLift)
        .stroke({ color: p.color, width: p.isArcing ? 3.2 : p.weaponKind === 'medium_tank' ? 2.8 : 2, alpha: 0.9 });
      this.fxLayer.circle(cur.x, cur.y - 12 - arcLift, p.isArcing ? 3.6 : 2.2).fill(0xffffff);
    }

    // Multi-layer fiery smoke & explosion bursts
    for (const pt of state.particles) {
      const iso = gridToIso(pt.x, pt.y);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const r = Math.max(4, pt.radius * 22);
      this.fxLayer.circle(iso.x, iso.y - 12, r * 1.15).fill({ color: 0x1c1917, alpha: alpha * 0.45 });
      this.fxLayer.circle(iso.x, iso.y - 10, r * 0.85).fill({ color: pt.color, alpha: alpha * 0.72 });
      this.fxLayer.circle(iso.x, iso.y - 8, r * 0.45).fill({ color: 0xfef08a, alpha: alpha * 0.9 });
      this.fxLayer.circle(iso.x, iso.y - 10, r * 1.1).stroke({ color: 0xfb923c, width: 1.5, alpha: alpha * 0.55 });
    }

    // Floating Combat Callouts (+VET I, SUPPRESSED)
    this.calloutLayer.removeChildren();
    for (const fc of state.floatingCallouts) {
      const iso = gridToIso(fc.x, fc.y);
      const ratio = fc.life / fc.maxLife;
      const txt = new Text({
        text: fc.text,
        style: new TextStyle({
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 11,
          fontWeight: '900',
          fill: fc.color,
          stroke: { color: 0x111111, width: 3 },
        }),
      });
      txt.anchor.set(0.5, 1);
      txt.x = iso.x;
      txt.y = iso.y - 42 - (1 - ratio) * 26;
      txt.alpha = Math.min(1, ratio * 1.5);
      this.calloutLayer.addChild(txt);
    }

    // 6. Soft Fog of War
    this.fogLayer.clear();
    for (let gy = 0; gy < state.height; gy++) {
      for (let gx = 0; gx < state.width; gx++) {
        const f = state.fog[gy * state.width + gx];
        if (f === 2) continue;
        const iso = gridToIso(gx, gy);
        this.fogLayer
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
          .fill({ color: 0x05070a, alpha: f === 0 ? 0.84 : 0.4 });
      }
    }

    // 7. Placement Ghost or General Ability Target Reticle
    this.ghostLayer.clear();
    if (state.buildPlacementKind) {
      const ok = canPlaceBuilding(state, 'player', state.buildPlacementKind, this.hoverGrid.x, this.hoverGrid.y);
      const fp = BUILDING_BLUEPRINTS[state.buildPlacementKind].footprint;
      const gCol = ok ? 0x22c55e : 0xef4444;
      for (let dy = 0; dy < fp; dy++) {
        for (let dx = 0; dx < fp; dx++) {
          const iso = gridToIso(this.hoverGrid.x + dx, this.hoverGrid.y + dy);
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
            .fill({ color: gCol, alpha: 0.32 })
            .stroke({ color: gCol, width: 2 });
        }
      }
    } else if (state.abilityTargeting) {
      const iso = gridToIso(this.hoverGrid.x, this.hoverGrid.y);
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
        wp.x += wp.vx * 0.016;
        wp.y += wp.vy * 0.016;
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
    try {
      this.terrainTexture?.destroy(true);
      this.app.destroy(true, { children: true });
    } catch {
      // Ignore if already destroyed
    }
  }
}
