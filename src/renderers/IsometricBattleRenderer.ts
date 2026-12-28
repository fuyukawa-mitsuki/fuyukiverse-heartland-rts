import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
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
  TacticalState,
  TileKind,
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
  plains: { ground: 0x3f6236, groundAlt: 0x395a31, road: 0x786d5f, rock: 0x57534e, forest: 0x1e4620 },
  urban: { ground: 0x4b5563, groundAlt: 0x434d5b, road: 0x2d3748, rock: 0x64748b, forest: 0x374151 },
  desert: { ground: 0xb68d52, groundAlt: 0xa88048, road: 0x8b6c42, rock: 0x7c5e3c, forest: 0x6b7038 },
  steppe: { ground: 0x737d3e, groundAlt: 0x677036, road: 0x7c6f59, rock: 0x5c574f, forest: 0x455a2b },
  mountain: { ground: 0x545d66, groundAlt: 0x4a525b, road: 0x6b635b, rock: 0x374151, forest: 0x284330 },
  jungle: { ground: 0x22543d, groundAlt: 0x1d4935, road: 0x6b5842, rock: 0x4a5568, forest: 0x143826 },
  snow: { ground: 0xcbd5e1, groundAlt: 0xbfd0e0, road: 0x7a869a, rock: 0x64748b, forest: 0x3b5958 },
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
    await this.app.init({
      resizeTo: mountEl,
      backgroundColor: 0x090d14,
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

    // Center camera over the Player HQ (gx=7, gy=31)
    const startIso = gridToIso(9, 30);
    this.worldContainer.scale.set(0.85);
    this.worldContainer.x = mountEl.clientWidth / 2 - startIso.x * 0.85;
    this.worldContainer.y = mountEl.clientHeight / 2 - startIso.y * 0.85;

    this.bakeTerrain(initialState);
    this.attachControls(mountEl);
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
        let fill = (x + y) % 2 === 0 ? pal.ground : pal.groundAlt;
        if (tile === 'road') fill = pal.road;
        else if (tile === 'rock') fill = pal.rock;
        else if (tile === 'forest') fill = pal.forest;
        else if (tile === 'ruins') fill = 0x334155;
        else if (tile === 'resource_node') fill = 0xd97706;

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
          .stroke({ color: 0x000000, width: 0.6, alpha: 0.18 });

        // Draw simple elevated rock/forest/resource props
        if (tile === 'rock' || tile === 'ruins') {
          g.poly([
            iso.x,
            iso.y - 18,
            iso.x + 14,
            iso.y - 2,
            iso.x,
            iso.y + 8,
            iso.x - 14,
            iso.y - 2,
          ]).fill({ color: tile === 'ruins' ? 0x64748b : 0x475569 });
        } else if (tile === 'forest') {
          g.circle(iso.x, iso.y - 8, 9).fill({ color: 0x166534, alpha: 0.92 });
          g.circle(iso.x + 6, iso.y - 4, 7).fill({ color: 0x14532d, alpha: 0.92 });
        } else if (tile === 'resource_node') {
          g.circle(iso.x, iso.y, 8).fill({ color: 0xfbbf24, alpha: 0.95 }).stroke({ color: 0x78350f, width: 2 });
        }
      }
    }
    this.terrainBaked = true;
  }

  private touchMode: 'select' | 'order' | 'pan' = 'select';
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  public setTouchMode(mode: 'select' | 'order' | 'pan'): void {
    this.touchMode = mode;
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.worldContainer.scale.x;
    const newScale = Math.max(0.42, Math.min(1.65, oldScale * factor));
    const ratio = newScale / oldScale;
    this.worldContainer.scale.set(newScale);
    this.worldContainer.x = cx - (cx - this.worldContainer.x) * ratio;
    this.worldContainer.y = cy - (cy - this.worldContainer.y) * ratio;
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
    this.mountEl = mountEl;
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

      // 2-finger pinch-to-zoom on touchscreens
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
        const newScale = Math.max(0.42, Math.min(1.65, this.pinchStartScale * (dist / this.pinchStartDist)));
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
      const newScale = Math.max(0.42, Math.min(1.65, oldScale * factor));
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

    // WASD / Arrow camera pan
    const panSpeed = 12;
    if (this.keysDown.has('w') || this.keysDown.has('arrowup')) this.worldContainer.y += panSpeed;
    if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) this.worldContainer.y -= panSpeed;
    if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) this.worldContainer.x += panSpeed;
    if (this.keysDown.has('d') || this.keysDown.has('arrowright')) this.worldContainer.x -= panSpeed;

    // 1. Victory Points
    this.vpLayer.removeChildren();
    const vpStyle = new TextStyle({ fontSize: 10, fill: 0xffffff, fontWeight: '700' });
    for (const vp of state.victoryPoints) {
      const iso = gridToIso(vp.gx, vp.gy);
      const g = new Graphics();
      const color = vp.owner === 'player' ? 0x3b82f6 : vp.owner === 'enemy' ? 0xef4444 : 0xfbbf24;
      g.ellipse(iso.x, iso.y, 26, 13).fill({ color, alpha: 0.25 }).stroke({ color, width: 2 });
      // Flagpole
      g.moveTo(iso.x, iso.y).lineTo(iso.x, iso.y - 28).stroke({ color: 0xf8fafc, width: 2 });
      g.poly([iso.x, iso.y - 28, iso.x + 14, iso.y - 22, iso.x, iso.y - 16]).fill({ color });
      const txt = new Text({ text: 'VP', style: vpStyle });
      txt.anchor.set(0.5, 0.5);
      txt.x = iso.x;
      txt.y = iso.y;
      this.vpLayer.addChild(g, txt);
    }

    // 2. Depth-sorted isometric Buildings & Units
    this.entityLayer.removeChildren();

    for (const b of state.buildings) {
      const fogVal = state.fog[b.gy * state.width + b.gx];
      if (b.team === 'enemy' && fogVal === 0) continue;

      const bp = BUILDING_BLUEPRINTS[b.kind];
      const iso = gridToIso(b.gx + (bp.footprint - 1) * 0.5, b.gy + (bp.footprint - 1) * 0.5);
      const color = FACTIONS[b.factionId].hexColor;
      const g = new Graphics();
      g.zIndex = isoDepthKey(b.gx, b.gy, 10);

      const hw = bp.footprint === 2 ? 42 : 24;
      const hh = bp.footprint === 2 ? 21 : 12;
      const tall = b.kind === 'hq' ? 32 : b.kind === 'bunker' ? 14 : 22;

      if (b.selected) {
        g.ellipse(iso.x, iso.y + 2, hw + 6, hh + 4).stroke({ color: 0xfef08a, width: 2.5 });
      }

      // Isometric 3D extruded prism (left face, right face, roof)
      g.poly([iso.x - hw, iso.y, iso.x, iso.y + hh, iso.x, iso.y + hh - tall, iso.x - hw, iso.y - tall])
        .fill({ color: 0x1e293b })
        .stroke({ color: 0x0f172a, width: 1 });
      g.poly([iso.x, iso.y + hh, iso.x + hw, iso.y, iso.x + hw, iso.y - tall, iso.x, iso.y + hh - tall])
        .fill({ color: 0x334155 })
        .stroke({ color: 0x0f172a, width: 1 });
      g.poly([
        iso.x,
        iso.y - hh - tall,
        iso.x + hw,
        iso.y - tall,
        iso.x,
        iso.y + hh - tall,
        iso.x - hw,
        iso.y - tall,
      ])
        .fill({ color })
        .stroke({ color: 0xf8fafc, width: 1.2, alpha: 0.7 });

      // Health bar
      const hpRatio = Math.max(0, b.hp / b.maxHp);
      g.rect(iso.x - 22, iso.y - tall - hh - 10, 44, 5).fill({ color: 0x0f172a });
      g.rect(iso.x - 21, iso.y - tall - hh - 9, 42 * hpRatio, 3).fill({
        color: b.team === 'player' ? 0x22c55e : 0xef4444,
      });

      this.entityLayer.addChild(g);
    }

    for (const u of state.units) {
      const gx = Math.max(0, Math.min(state.width - 1, Math.round(u.x)));
      const gy = Math.max(0, Math.min(state.height - 1, Math.round(u.y)));
      if (u.team === 'enemy' && state.fog[gy * state.width + gx] < 2) continue;

      const iso = gridToIso(u.x, u.y);
      const color = FACTIONS[u.factionId].hexColor;
      const g = new Graphics();
      g.zIndex = isoDepthKey(u.x, u.y, u.kind === 'air_recon' ? 60 : 20);

      if (u.selected) {
        g.ellipse(iso.x, iso.y + 2, 16, 8).stroke({ color: 0xfef08a, width: 2 });
      }

      // Distinct silhouettes by unit class
      if (u.kind === 'medium_tank') {
        g.roundRect(iso.x - 13, iso.y - 10, 26, 13, 3).fill({ color }).stroke({ color: 0x0f172a, width: 1.5 });
        g.circle(iso.x, iso.y - 8, 6).fill({ color: 0x1e293b }).stroke({ color: 0xf8fafc, width: 1 });
        g.moveTo(iso.x, iso.y - 8)
          .lineTo(iso.x + Math.cos(u.facing) * 16, iso.y - 8 + Math.sin(u.facing) * 8)
          .stroke({ color: 0xe2e8f0, width: 2.5 });
      } else if (u.kind === 'mechanized') {
        g.roundRect(iso.x - 11, iso.y - 8, 22, 10, 3).fill({ color }).stroke({ color: 0xfbbf24, width: 1.2 });
      } else if (u.kind === 'artillery') {
        g.circle(iso.x, iso.y - 4, 8).fill({ color }).stroke({ color: 0x0f172a, width: 1.5 });
        g.moveTo(iso.x, iso.y - 6)
          .lineTo(iso.x + Math.cos(u.facing) * 18, iso.y - 14)
          .stroke({ color: 0xf97316, width: 3 });
      } else if (u.kind === 'air_recon') {
        // Elevated aircraft + ground shadow
        g.ellipse(iso.x, iso.y + 2, 10, 5).fill({ color: 0x000000, alpha: 0.35 });
        g.poly([iso.x, iso.y - 34, iso.x + 14, iso.y - 24, iso.x, iso.y - 26, iso.x - 14, iso.y - 24])
          .fill({ color })
          .stroke({ color: 0xffffff, width: 1.2 });
      } else {
        // Infantry / Anti-tank squad (3 soldiers)
        const offsets = [
          [-5, -2],
          [5, -2],
          [0, 3],
        ];
        for (const [ox, oy] of offsets) {
          g.circle(iso.x + ox, iso.y + oy - 6, 4.2)
            .fill({ color })
            .stroke({ color: u.kind === 'anti_tank' ? 0xfbbf24 : 0x0f172a, width: 1 });
        }
      }

      // Health bar
      const hpRatio = Math.max(0, u.hp / u.maxHp);
      const barY = u.kind === 'air_recon' ? iso.y - 42 : iso.y - 20;
      g.rect(iso.x - 12, barY, 24, 4).fill({ color: 0x0f172a });
      g.rect(iso.x - 11, barY + 1, 22 * hpRatio, 2).fill({
        color: u.team === 'player' ? 0x22c55e : 0xef4444,
      });

      this.entityLayer.addChild(g);
    }

    // 3. Projectiles & Explosions
    this.fxLayer.clear();
    for (const p of state.projectiles) {
      const iso = gridToIso(p.x, p.y);
      this.fxLayer.circle(iso.x, iso.y - 10, 3.2).fill({ color: p.color });
    }
    for (const pt of state.particles) {
      const iso = gridToIso(pt.x, pt.y);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      this.fxLayer
        .ellipse(iso.x, iso.y - 6, pt.radius * 26, pt.radius * 13)
        .fill({ color: pt.color, alpha: alpha * 0.45 })
        .stroke({ color: 0xfef08a, width: 1.5, alpha });
    }

    // 4. Fog of War overlay (sampled cleanly per tile)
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
          .fill({ color: 0x05080f, alpha: f === 0 ? 0.84 : 0.42 });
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
