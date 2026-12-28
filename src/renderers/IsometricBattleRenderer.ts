import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { FACTIONS } from '../data/factions';
import { BiomeType } from '../data/worldMap';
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
  TileKind,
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

const BIOME_PALETTE: Record<
  BiomeType,
  { ground: number; groundAlt: number; road: number; rock: number; forest: number }
> = {
  plains: { ground: 0x4b5d3b, groundAlt: 0x445535, road: 0x6f624d, rock: 0x57534e, forest: 0x263d22 },
  urban: { ground: 0x555b56, groundAlt: 0x4d534e, road: 0x3b3f42, rock: 0x63666a, forest: 0x354233 },
  desert: { ground: 0xb69560, groundAlt: 0xa98854, road: 0x8a6d43, rock: 0x7c5e3c, forest: 0x6b7038 },
  steppe: { ground: 0x6d7042, groundAlt: 0x63663b, road: 0x78684e, rock: 0x5c574f, forest: 0x3e4d28 },
  mountain: { ground: 0x5a5e5a, groundAlt: 0x505450, road: 0x6b6052, rock: 0x3e4246, forest: 0x2a3f2d },
  jungle: { ground: 0x2d4e34, groundAlt: 0x27452e, road: 0x6b563c, rock: 0x4a504e, forest: 0x1a3520 },
  snow: { ground: 0xbac4ce, groundAlt: 0xb0bbc6, road: 0x6f7680, rock: 0x646e78, forest: 0x364d4b },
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

export class IsometricBattleRenderer {
  private app: Application;
  private worldContainer: Container;
  private terrainLayer: Graphics;
  private vpLayer: Container;
  private entityLayer: Container;
  private fxLayer: Graphics;
  private fogLayer: Graphics;
  private ghostLayer: Graphics;
  private selectionBoxLayer: Graphics;

  private bldTextures = new Map<BuildingKind, Texture>();
  private unitTextures = new Map<UnitKind, Texture>();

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

  private touchMode: 'select' | 'order' | 'pan' = 'select';
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  constructor(callbacks: IsometricRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.terrainLayer = new Graphics();
    this.vpLayer = new Container();
    this.entityLayer = new Container();
    this.entityLayer.sortableChildren = true;
    this.fxLayer = new Graphics();
    this.fogLayer = new Graphics();
    this.ghostLayer = new Graphics();
    this.selectionBoxLayer = new Graphics();
  }

  async init(mountEl: HTMLElement, initialState: TacticalState): Promise<void> {
    this.latestState = initialState;
    this.mountEl = mountEl;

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
      this.vpLayer,
      this.entityLayer,
      this.fxLayer,
      this.fogLayer,
      this.ghostLayer
    );
    this.app.stage.addChild(this.worldContainer, this.selectionBoxLayer);

    // Center camera over Player HQ
    const startIso = gridToIso(9, 30);
    this.worldContainer.scale.set(0.92);
    this.worldContainer.x = mountEl.clientWidth / 2 - startIso.x * 0.92;
    this.worldContainer.y = mountEl.clientHeight / 2 - startIso.y * 0.92;

    this.bakeTerrain(initialState);
    this.attachControls(mountEl);

    // Preload all 12 isometric WWII building & unit PNG sprites asynchronously
    await this.loadSprites();
  }

  private async loadSprites(): Promise<void> {
    const bldEntries = Object.entries(BUILDING_SPRITE_URLS) as [BuildingKind, string][];
    const unitEntries = Object.entries(UNIT_SPRITE_URLS) as [UnitKind, string][];

    await Promise.all([
      ...bldEntries.map(async ([kind, url]) => {
        try {
          const tex = await Assets.load<Texture>(url);
          if (!this.destroyed && tex) this.bldTextures.set(kind, tex);
        } catch {
          // Graceful fallback handled in render()
        }
      }),
      ...unitEntries.map(async ([kind, url]) => {
        try {
          const tex = await Assets.load<Texture>(url);
          if (!this.destroyed && tex) this.unitTextures.set(kind, tex);
        } catch {
          // Graceful fallback handled in render()
        }
      }),
    ]);
  }

  public setTouchMode(mode: 'select' | 'order' | 'pan'): void {
    this.touchMode = mode;
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.worldContainer.scale.x;
    const newScale = Math.max(0.45, Math.min(1.85, oldScale * factor));
    const ratio = newScale / oldScale;
    this.worldContainer.scale.set(newScale);
    this.worldContainer.x = cx - (cx - this.worldContainer.x) * ratio;
    this.worldContainer.y = cy - (cy - this.worldContainer.y) * ratio;
  }

  public centerOnGrid(gx: number, gy: number): void {
    if (this.destroyed) return;
    const iso = gridToIso(gx, gy);
    const s = this.worldContainer.scale.x;
    this.worldContainer.x = this.app.screen.width / 2 - iso.x * s;
    this.worldContainer.y = this.app.screen.height / 2 - iso.y * s;
  }

  private screenToGrid(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - this.worldContainer.x) / this.worldContainer.scale.x;
    const wy = (sy - this.worldContainer.y) / this.worldContainer.scale.y;
    return isoToGrid(wx, wy);
  }

  private bakeTerrain(state: TacticalState): void {
    const g = this.terrainLayer;
    g.clear();
    const pal = BIOME_PALETTE[state.config.biome];

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile: TileKind = state.tiles[y * state.width + x];
        const iso = gridToIso(x, y);
        const checker = (x + y) % 2 === 0;
        let fill = checker ? pal.ground : pal.groundAlt;
        if (tile === 'road') fill = pal.road;
        else if (tile === 'rock') fill = pal.rock;
        else if (tile === 'forest') fill = pal.forest;
        else if (tile === 'ruins') fill = 0x3b4046;
        else if (tile === 'resource_node') fill = 0x8b6b32;

        g.poly([
          iso.x,
          iso.y - HALF_TILE_H,
          iso.x + HALF_TILE_W,
          iso.y,
          iso.x,
          iso.y + HALF_TILE_H,
          iso.x - HALF_TILE_W,
          iso.y,
        ])
          .fill({ color: fill })
          .stroke({ color: 0x000000, width: 0.5, alpha: 0.14 });

        // Mud/grass organic detail patches
        if (tile === 'ground' && ((x * 17 + y * 31) % 7 === 0)) {
          g.ellipse(iso.x + ((x % 3) - 1) * 6, iso.y, 10, 4).fill({ color: 0x2b2419, alpha: 0.16 });
        }

        // Detailed obstacles & resource depots
        if (tile === 'rock' || tile === 'ruins') {
          g.ellipse(iso.x, iso.y + 4, 16, 7).fill({ color: 0x000000, alpha: 0.25 });
          g.poly([
            iso.x - 14,
            iso.y + 2,
            iso.x - 6,
            iso.y - 16,
            iso.x + 6,
            iso.y - 12,
            iso.x + 15,
            iso.y + 3,
            iso.x,
            iso.y + 9,
          ])
            .fill({ color: tile === 'ruins' ? 0x6b6964 : 0x52524e })
            .stroke({ color: 0x1f201e, width: 1 });
        } else if (tile === 'forest') {
          g.ellipse(iso.x, iso.y + 3, 15, 7).fill({ color: 0x000000, alpha: 0.28 });
          g.rect(iso.x - 2, iso.y - 10, 4, 11).fill({ color: 0x3e2d1e });
          g.circle(iso.x - 5, iso.y - 12, 9).fill({ color: 0x1f3a1c });
          g.circle(iso.x + 6, iso.y - 10, 8).fill({ color: 0x183016 });
          g.circle(iso.x, iso.y - 17, 9).fill({ color: 0x2a4d24 });
        } else if (tile === 'resource_node') {
          // Stacked fuel drums & supply crates marker
          g.ellipse(iso.x, iso.y + 2, 16, 8).fill({ color: 0xf59e0b, alpha: 0.28 }).stroke({ color: 0xfbbf24, width: 1.5 });
          g.rect(iso.x - 8, iso.y - 6, 8, 8).fill({ color: 0x8b6234 }).stroke({ color: 0x111111, width: 1 });
          g.rect(iso.x + 1, iso.y - 5, 7, 9).fill({ color: 0xb91c1c }).stroke({ color: 0x111111, width: 1 });
        }
      }
    }
    this.terrainBaked = true;
  }

  private issueOrderAt(gPos: { x: number; y: number }): void {
    if (!this.latestState) return;
    const enemyUnit = this.latestState.units.find(
      (u) => u.team === 'enemy' && Math.hypot(u.x - gPos.x, u.y - gPos.y) < 1.5
    );
    if (enemyUnit) {
      this.callbacks.onRightClickEnemy(enemyUnit.id);
      return;
    }
    const enemyBld = this.latestState.buildings.find(
      (b) => b.team === 'enemy' && Math.hypot(b.gx + 0.5 - gPos.x, b.gy + 0.5 - gPos.y) < 2.0
    );
    if (enemyBld) {
      this.callbacks.onRightClickEnemy(enemyBld.id);
      return;
    }
    this.callbacks.onRightClickGround(gPos.x, gPos.y);
  }

  private attachControls(mountEl: HTMLElement): void {
    const canvas = this.app.canvas;
    canvas.style.touchAction = 'none';

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    canvas.addEventListener('contextmenu', onContextMenu);

    const onKeyDown = (e: KeyboardEvent) => this.keysDown.add(e.key.toLowerCase());
    const onKeyUp = (e: KeyboardEvent) => this.keysDown.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onPointerDown = (e: PointerEvent) => {
      if (!this.latestState) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        this.isBoxSelecting = false;
        this.isPanning = false;
        this.selectionBoxLayer.clear();
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartScale = this.worldContainer.scale.x;
        return;
      }

      const gPos = this.screenToGrid(e.clientX, e.clientY);
      const gx = Math.floor(gPos.x);
      const gy = Math.floor(gPos.y);

      if (e.button === 1 || (e.button === 0 && e.shiftKey) || (e.button === 0 && this.touchMode === 'pan')) {
        this.isPanning = true;
        this.panStart = { x: e.clientX, y: e.clientY };
        this.worldStart = { x: this.worldContainer.x, y: this.worldContainer.y };
        return;
      }

      if (e.button === 0) {
        if (this.latestState.abilityTargeting) {
          this.callbacks.onAbilityTargetClick(gPos.x, gPos.y);
          return;
        }
        if (this.latestState.buildPlacementKind) {
          this.callbacks.onPlaceBuildingClick(gx, gy);
          return;
        }
        if (this.touchMode === 'order') {
          this.issueOrderAt(gPos);
          return;
        }
        const rect = canvas.getBoundingClientRect();
        this.isBoxSelecting = true;
        this.boxStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        this.boxCurrent = { ...this.boxStart };
      }

      if (e.button === 2) {
        this.issueOrderAt(gPos);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = mountEl.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const oldScale = this.worldContainer.scale.x;
        const newScale = Math.max(0.45, Math.min(1.85, this.pinchStartScale * (dist / this.pinchStartDist)));
        const ratio = newScale / oldScale;
        this.worldContainer.scale.set(newScale);
        this.worldContainer.x = midX - (midX - this.worldContainer.x) * ratio;
        this.worldContainer.y = midY - (midY - this.worldContainer.y) * ratio;
        return;
      }

      const gPos = this.screenToGrid(e.clientX, e.clientY);
      this.hoverGrid = { x: Math.floor(gPos.x), y: Math.floor(gPos.y) };

      if (this.isPanning) {
        this.worldContainer.x = this.worldStart.x + (e.clientX - this.panStart.x);
        this.worldContainer.y = this.worldStart.y + (e.clientY - this.panStart.y);
      } else if (this.isBoxSelecting) {
        const rect = canvas.getBoundingClientRect();
        this.boxCurrent = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;

      if (this.isPanning) {
        this.isPanning = false;
        return;
      }
      if (!this.isBoxSelecting || !this.latestState) return;
      this.isBoxSelecting = false;
      this.selectionBoxLayer.clear();

      const dx = Math.abs(this.boxCurrent.x - this.boxStart.x);
      const dy = Math.abs(this.boxCurrent.y - this.boxStart.y);

      if (dx < 10 && dy < 10) {
        const gPos = this.screenToGrid(e.clientX, e.clientY);
        const clickedUnit = this.latestState.units.find(
          (u) => u.team === 'player' && Math.hypot(u.x - gPos.x, u.y - gPos.y) < 1.5
        );
        if (clickedUnit) {
          this.callbacks.onSelectEntities([clickedUnit.id], null);
          return;
        }
        const clickedBld = this.latestState.buildings.find(
          (b) => b.team === 'player' && Math.hypot(b.gx + 0.5 - gPos.x, b.gy + 0.5 - gPos.y) < 1.8
        );
        if (clickedBld) {
          this.callbacks.onSelectEntities([], clickedBld.id);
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
          const sx = iso.x * this.worldContainer.scale.x + this.worldContainer.x;
          const sy = iso.y * this.worldContainer.scale.y + this.worldContainer.y;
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
      const oldScale = this.worldContainer.scale.x;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newScale = Math.max(0.45, Math.min(1.85, oldScale * factor));
      const ratio = newScale / oldScale;
      this.worldContainer.scale.set(newScale);
      this.worldContainer.x = mx - (mx - this.worldContainer.x) * ratio;
      this.worldContainer.y = my - (my - this.worldContainer.y) * ratio;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
  }

  public render(state: TacticalState): void {
    if (this.destroyed) return;
    this.latestState = state;
    if (!this.terrainBaked) this.bakeTerrain(state);

    const panSpeed = 12;
    if (this.keysDown.has('w') || this.keysDown.has('arrowup')) this.worldContainer.y += panSpeed;
    if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) this.worldContainer.y -= panSpeed;
    if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) this.worldContainer.x += panSpeed;
    if (this.keysDown.has('d') || this.keysDown.has('arrowright')) this.worldContainer.x -= panSpeed;

    // 1. Victory Points
    this.vpLayer.removeChildren();
    const vpStyle = new TextStyle({ fontSize: 10, fill: 0xffffff, fontWeight: '800' });
    for (const vp of state.victoryPoints) {
      const iso = gridToIso(vp.gx, vp.gy);
      const g = new Graphics();
      const color = vp.owner === 'player' ? 0x1b3b6f : vp.owner === 'enemy' ? 0xd92b2b : 0xf59e0b;
      g.ellipse(iso.x, iso.y, 28, 14).fill({ color, alpha: 0.28 }).stroke({ color, width: 2.2 });
      g.moveTo(iso.x, iso.y).lineTo(iso.x, iso.y - 32).stroke({ color: 0xfafaf7, width: 2.2 });
      g.poly([iso.x, iso.y - 32, iso.x + 16, iso.y - 26, iso.x, iso.y - 20]).fill({ color });
      const txt = new Text({ text: 'VP', style: vpStyle });
      txt.anchor.set(0.5, 0.5);
      txt.x = iso.x;
      txt.y = iso.y;
      this.vpLayer.addChild(g, txt);
    }

    // 2. Depth-sorted REAL ISOMETRIC SPRITE Buildings & Units
    this.entityLayer.removeChildren();

    for (const b of state.buildings) {
      const fogVal = state.fog[b.gy * state.width + b.gx];
      if (b.team === 'enemy' && fogVal === 0) continue;

      const bp = BUILDING_BLUEPRINTS[b.kind];
      const iso = gridToIso(b.gx + (bp.footprint - 1) * 0.5, b.gy + (bp.footprint - 1) * 0.5);
      const facColor = FACTIONS[b.factionId]?.hexColor ?? 0xd92b2b;

      const node = new Container();
      node.x = iso.x;
      node.y = iso.y;
      node.zIndex = isoDepthKey(b.gx, b.gy, 10);

      const under = new Graphics();
      const shadowRx = bp.footprint === 2 ? 54 : 34;
      const shadowRy = bp.footprint === 2 ? 26 : 16;
      under.ellipse(0, 4, shadowRx, shadowRy).fill({ color: 0x000000, alpha: 0.34 });
      if (b.selected) {
        under.ellipse(0, 4, shadowRx + 6, shadowRy + 4).stroke({ color: 0xfef08a, width: 2.8 });
      }
      node.addChild(under);

      const tex = this.bldTextures.get(b.kind);
      const targetW = bp.footprint === 2 ? 136 : 86;
      let topY = -64;

      if (tex) {
        const sp = new Sprite(tex);
        const scale = targetW / Math.max(1, tex.width);
        sp.scale.set(scale);
        sp.anchor.set(0.5, 0.72);
        sp.y = 14;
        node.addChild(sp);
        topY = -Math.round(tex.height * scale * 0.62);
      } else {
        const fallback = new Graphics();
        fallback.rect(-28, -28, 56, 32).fill({ color: facColor }).stroke({ color: 0x111111, width: 2 });
        node.addChild(fallback);
      }

      // Faction pennant & crisp HP bar
      const hud = new Graphics();
      const hpRatio = Math.max(0, b.hp / b.maxHp);
      hud.rect(-26, topY - 12, 8, 7).fill({ color: facColor }).stroke({ color: 0x111111, width: 1 });
      hud.rect(-17, topY - 11, 44, 5).fill({ color: 0x111111 });
      hud.rect(-16, topY - 10, 42 * hpRatio, 3).fill({
        color: b.team === 'player' ? 0x22c55e : 0xef4444,
      });
      node.addChild(hud);

      this.entityLayer.addChild(node);
    }

    for (const u of state.units) {
      const gx = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
      const gy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
      if (u.team === 'enemy' && state.fog[gy * state.width + gx] < 2) continue;

      const iso = gridToIso(u.x, u.y);
      const facColor = FACTIONS[u.factionId]?.hexColor ?? 0xd92b2b;

      const node = new Container();
      node.x = iso.x;
      node.y = iso.y;
      node.zIndex = isoDepthKey(u.x, u.y, u.kind === 'air_recon' ? 60 : 20);

      const under = new Graphics();
      const ringRx = u.kind === 'medium_tank' || u.kind === 'artillery' ? 24 : 19;
      const ringRy = u.kind === 'medium_tank' || u.kind === 'artillery' ? 12 : 10;

      // Ground contact shadow + faction tactical ring
      under.ellipse(0, 4, ringRx, ringRy).fill({ color: 0x000000, alpha: 0.32 });
      under.ellipse(0, 4, ringRx, ringRy).stroke({
        color: u.selected ? 0xfef08a : facColor,
        width: u.selected ? 2.6 : 1.5,
        alpha: u.selected ? 1 : 0.78,
      });
      node.addChild(under);

      const tex = this.unitTextures.get(u.kind);
      const targetW =
        u.kind === 'medium_tank'
          ? 70
          : u.kind === 'mechanized' || u.kind === 'artillery' || u.kind === 'air_recon'
            ? 64
            : 58;

      let barY = -36;
      if (tex) {
        const sp = new Sprite(tex);
        const scale = targetW / Math.max(1, tex.width);
        // Flip sprite horizontally based on isometric travel/aim direction
        const isoVx = Math.cos(u.facing) - Math.sin(u.facing);
        const flipX = isoVx < -0.05 ? -1 : 1;
        sp.scale.set(scale * flipX, scale);
        sp.anchor.set(0.5, 0.75);
        sp.y = u.kind === 'air_recon' ? -34 : 6;
        node.addChild(sp);
        barY = u.kind === 'air_recon' ? -72 : -Math.round(tex.height * scale * 0.72);
      } else {
        const fb = new Graphics();
        fb.circle(0, -6, 8).fill({ color: facColor });
        node.addChild(fb);
      }

      // Crisp HP bar with faction chip
      const hud = new Graphics();
      const hpRatio = Math.max(0, u.hp / u.maxHp);
      hud.rect(-18, barY - 6, 5, 5).fill({ color: facColor }).stroke({ color: 0x111111, width: 1 });
      hud.rect(-12, barY - 6, 26, 5).fill({ color: 0x111111 });
      hud.rect(-11, barY - 5, 24 * hpRatio, 3).fill({
        color: u.team === 'player' ? 0x22c55e : 0xef4444,
      });
      node.addChild(hud);

      this.entityLayer.addChild(node);
    }

    // 3. Projectiles & Gritty Multi-Layer Fire/Smoke Explosions
    this.fxLayer.clear();
    for (const p of state.projectiles) {
      const iso = gridToIso(p.x, p.y);
      const fromIso = gridToIso(p.fromX, p.fromY);
      const dx = iso.x - fromIso.x;
      const dy = iso.y - fromIso.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const tx = iso.x - (dx / len) * 14;
      const ty = iso.y - (dy / len) * 14;
      this.fxLayer.moveTo(tx, ty - 14).lineTo(iso.x, iso.y - 14).stroke({ color: 0xfef08a, width: 2.2 });
      this.fxLayer.circle(iso.x, iso.y - 14, 3).fill({ color: p.color });
    }
    for (const pt of state.particles) {
      const iso = gridToIso(pt.x, pt.y);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      // Outer dark smoke cloud
      this.fxLayer
        .ellipse(iso.x, iso.y - 12, pt.radius * 28, pt.radius * 18)
        .fill({ color: 0x1f1c1a, alpha: alpha * 0.55 });
      // Fiery orange core
      this.fxLayer
        .ellipse(iso.x, iso.y - 10, pt.radius * 18, pt.radius * 12)
        .fill({ color: 0xf97316, alpha: alpha * 0.8 });
      // Bright yellow-white flash
      this.fxLayer
        .circle(iso.x, iso.y - 10, pt.radius * 8)
        .fill({ color: 0xfef08a, alpha: alpha * 0.9 });
    }

    // 4. Fog of War overlay
    this.fogLayer.clear();
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const f = state.fog[y * state.width + x];
        if (f === 2) continue;
        const iso = gridToIso(x, y);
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
          .fill({ color: 0x070a0f, alpha: f === 0 ? 0.84 : 0.42 });
      }
    }

    // 5. Building placement / Ability target ghost preview
    this.ghostLayer.clear();
    if (state.buildPlacementKind) {
      const bp = BUILDING_BLUEPRINTS[state.buildPlacementKind];
      const valid = canPlaceBuilding(state, 'player', state.buildPlacementKind, this.hoverGrid.x, this.hoverGrid.y);
      const col = valid ? 0x22c55e : 0xef4444;
      for (let dy = 0; dy < bp.footprint; dy++) {
        for (let dx = 0; dx < bp.footprint; dx++) {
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
            .fill({ color: col, alpha: 0.4 })
            .stroke({ color: col, width: 2 });
        }
      }
    } else if (state.abilityTargeting) {
      const iso = gridToIso(this.hoverGrid.x, this.hoverGrid.y);
      this.ghostLayer
        .ellipse(iso.x, iso.y, 120, 60)
        .fill({ color: 0xf97316, alpha: 0.22 })
        .stroke({ color: 0xf97316, width: 2.5 });
    }

    // 6. Drag selection box
    this.selectionBoxLayer.clear();
    if (this.isBoxSelecting) {
      const x = Math.min(this.boxStart.x, this.boxCurrent.x);
      const y = Math.min(this.boxStart.y, this.boxCurrent.y);
      const w = Math.abs(this.boxCurrent.x - this.boxStart.x);
      const h = Math.abs(this.boxCurrent.y - this.boxStart.y);
      this.selectionBoxLayer
        .rect(x, y, w, h)
        .fill({ color: 0x38bdf8, alpha: 0.16 })
        .stroke({ color: 0x38bdf8, width: 1.5 });
    }
  }

  public destroy(): void {
    this.destroyed = true;
    try {
      this.app.destroy(true, { children: true });
    } catch {
      // Ignore double destroy
    }
  }
}
