import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { FACTIONS } from '../data/factions';
import {
  findNearestProvinceAtWorld,
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
} from '../data/worldMap';
import { MAP_HEIGHT, MAP_WIDTH, renderHDWorldMapToCanvas } from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';

export type StrategicMapMode = 'political' | 'bloc' | 'resource';

export interface StrategicRendererCallbacks {
  onSelectProvince: (provinceId: string) => void;
  onSelectArmy: (armyId: string | null) => void;
  onOrderArmyMove: (armyId: string, targetProvinceId: string) => void;
}

export class StrategicMapRenderer {
  private app: Application;
  private worldContainer: Container;
  private mapCanvas: HTMLCanvasElement;
  private mapTexture: Texture | null = null;
  private mapSprite: Sprite | null = null;
  private armyLayer: Container;
  private labelLayer: Container;

  private callbacks: StrategicRendererCallbacks;
  private lastBakedKey = '';

  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
  private worldStart = { x: 0, y: 0 };
  private dragMoved = false;
  private destroyed = false;

  private selectedArmyId: string | null = null;

  constructor(callbacks: StrategicRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = MAP_WIDTH;
    this.mapCanvas.height = MAP_HEIGHT;
    this.armyLayer = new Container();
    this.labelLayer = new Container();
  }

  async init(mountEl: HTMLElement): Promise<void> {
    this.mountEl = mountEl;
    await this.app.init({
      resizeTo: mountEl,
      backgroundColor: 0xdce3eb,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    if (this.destroyed) return;

    mountEl.innerHTML = '';
    mountEl.appendChild(this.app.canvas);

    this.mapTexture = Texture.from(this.mapCanvas);
    this.mapSprite = new Sprite(this.mapTexture);
    this.mapSprite.width = MAP_WIDTH;
    this.mapSprite.height = MAP_HEIGHT;

    this.worldContainer.addChild(this.mapSprite, this.armyLayer, this.labelLayer);
    this.app.stage.addChild(this.worldContainer);

    this.resetView();
    this.buildCapitalLabels();
    this.attachPointerControls(mountEl);
  }

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.worldContainer.scale.x;
    const newScale = Math.max(0.28, Math.min(3.2, oldScale * factor));
    const ratio = newScale / oldScale;
    this.worldContainer.scale.set(newScale);
    this.worldContainer.x = cx - (cx - this.worldContainer.x) * ratio;
    this.worldContainer.y = cy - (cy - this.worldContainer.y) * ratio;
  }

  public resetView(): void {
    if (this.destroyed || !this.mountEl) return;
    const scale = Math.min(this.mountEl.clientWidth / MAP_WIDTH, this.mountEl.clientHeight / MAP_HEIGHT) * 1.02;
    this.worldContainer.scale.set(Math.max(0.28, Math.min(1.0, scale)));
    this.worldContainer.x = (this.mountEl.clientWidth - MAP_WIDTH * this.worldContainer.scale.x) / 2;
    this.worldContainer.y = (this.mountEl.clientHeight - MAP_HEIGHT * this.worldContainer.scale.y) / 2;
  }

  private buildCapitalLabels(): void {
    this.labelLayer.removeChildren();
    const labelStyle = new TextStyle({
      fontFamily: 'Helvetica Neue, Inter, Noto Sans Thai, sans-serif',
      fontSize: 15,
      fill: 0x111111,
      stroke: { color: 0xfafaf7, width: 4 },
      fontWeight: '800',
      letterSpacing: 0.7,
    });

    for (const tpl of WORLD_PROVINCES) {
      if (!tpl.isCapital) continue;
      const lbl = new Text({
        text: tpl.name.en.toUpperCase(),
        style: labelStyle,
      });
      lbl.anchor.set(0.5, 0);
      lbl.x = tpl.x;
      lbl.y = tpl.y + 11;
      this.labelLayer.addChild(lbl);
    }
  }

  private attachPointerControls(mountEl: HTMLElement): void {
    const canvas = this.app.canvas;
    canvas.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.worldStart = { x: this.worldContainer.x, y: this.worldContainer.y };
      } else if (this.activePointers.size === 2) {
        this.isDragging = false;
        this.dragMoved = true;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartScale = this.worldContainer.scale.x;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = mountEl.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;

        const oldScale = this.worldContainer.scale.x;
        const newScale = Math.max(0.28, Math.min(3.2, this.pinchStartScale * (dist / this.pinchStartDist)));
        const ratio = newScale / oldScale;
        this.worldContainer.scale.set(newScale);
        this.worldContainer.x = midX - (midX - this.worldContainer.x) * ratio;
        this.worldContainer.y = midY - (midY - this.worldContainer.y) * ratio;
        this.dragMoved = true;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 8) this.dragMoved = true;
      this.worldContainer.x = this.worldStart.x + dx;
      this.worldContainer.y = this.worldStart.y + dy;
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasSingleTap = this.activePointers.size === 1 && !this.dragMoved;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;

      if (wasSingleTap) {
        const rect = mountEl.getBoundingClientRect();
        const wx = (e.clientX - rect.left - this.worldContainer.x) / this.worldContainer.scale.x;
        const wy = (e.clientY - rect.top - this.worldContainer.y) / this.worldContainer.scale.y;
        const hit = findNearestProvinceAtWorld(wx, wy, 36);
        if (hit) {
          if (this.selectedArmyId) {
            this.callbacks.onOrderArmyMove(this.selectedArmyId, hit.id);
          }
          this.callbacks.onSelectProvince(hit.id);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = mountEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const oldScale = this.worldContainer.scale.x;
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const newScale = Math.max(0.28, Math.min(3.2, oldScale * factor));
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

  public syncState(
    state: StrategicState,
    selectedProvinceId: string | null,
    selectedArmyId: string | null,
    mapMode: StrategicMapMode,
    _lang: Language
  ): void {
    if (this.destroyed) return;
    this.selectedArmyId = selectedArmyId;

    const selectedArmy = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId) : null;
    const reachableIds = new Set<string>();
    if (selectedArmy) {
      const fromTpl = PROVINCE_BY_ID.get(selectedArmy.provinceId);
      if (fromTpl) {
        for (const nid of fromTpl.neighbors) reachableIds.add(nid);
        for (const sid of fromTpl.seaLinks) reachableIds.add(sid);
      }
    }

    // Re-bake HD 50m canvas only when map ownership, mode, selection, or reachable highlights change
    let ownerHash = 0;
    let idx = 1;
    for (const p of WORLD_PROVINCES) {
      const own = state.provinces[p.id]?.owner ?? '';
      ownerHash = (ownerHash * 31 + own.charCodeAt(0) + (own.charCodeAt(1) || 0) * idx++) | 0;
    }
    const bakeKey = `${mapMode}|${selectedProvinceId ?? ''}|${selectedArmyId ?? ''}|${ownerHash}`;
    if (bakeKey !== this.lastBakedKey && this.mapTexture) {
      this.lastBakedKey = bakeKey;
      renderHDWorldMapToCanvas(this.mapCanvas, state, mapMode, selectedProvinceId, reachableIds);
      this.mapTexture.source.update();
    }

    // Render crisp Swiss NATO army counters
    this.armyLayer.removeChildren();
    const badgeStyle = new TextStyle({
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 13,
      fill: 0x111111,
      fontWeight: '800',
    });

    for (const army of state.armies) {
      const from = PROVINCE_BY_ID.get(army.provinceId);
      if (!from) continue;

      let ax = from.x;
      let ay = from.y - 20;

      if (army.targetProvinceId) {
        const to = PROVINCE_BY_ID.get(army.targetProvinceId);
        if (to) {
          const arrow = new Graphics();
          arrow
            .moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({
              color: army.factionId === state.playerFaction ? 0xd92b2b : 0x111111,
              width: 3,
              alpha: 0.9,
            });
          this.armyLayer.addChild(arrow);

          ax = from.x + (to.x - from.x) * army.moveProgress;
          ay = from.y + (to.y - from.y) * army.moveProgress - 20;
        }
      }

      const totalDivs = army.infantry + army.armor + army.artillery + army.airSupport;
      const isSelected = army.id === selectedArmyId;
      const isPlayer = army.factionId === state.playerFaction;
      const fac = FACTIONS[army.factionId];

      const token = new Container();
      token.x = ax;
      token.y = ay;
      token.eventMode = 'static';
      token.cursor = 'pointer';
      token.on('pointerup', (e) => {
        e.stopPropagation();
        if (this.dragMoved) return;
        this.callbacks.onSelectProvince(army.provinceId);
        this.callbacks.onSelectArmy(isPlayer ? army.id : null);
      });

      const bg = new Graphics();
      bg.rect(-22, -11, 44, 22)
        .fill({ color: 0xfafaf7 })
        .stroke({ color: isSelected ? 0xd92b2b : 0x111111, width: isSelected ? 3.2 : 1.8 });
      bg.rect(-22, -11, 8, 22).fill({ color: fac?.hexColor ?? 0x64748b });

      const txt = new Text({ text: `${totalDivs}`, style: badgeStyle });
      txt.anchor.set(0.5, 0.5);
      txt.x = 4;
      token.addChild(bg, txt);
      this.armyLayer.addChild(token);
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
