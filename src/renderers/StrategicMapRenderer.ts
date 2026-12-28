import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { FACTIONS } from '../data/factions';
import { WORLD_PROVINCES, ProvinceTemplate } from '../data/worldMap';
import {
  getProjectedProvincePositions,
  MAP_HEIGHT,
  MAP_WIDTH,
  renderHDWorldMapToCanvas,
} from '../data/geoProjection';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';
import { areProvincesConnected } from '../engine/strategic/strategicEngine';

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
  private linkLayer: Graphics;
  private provinceLayer: Container;
  private armyLayer: Container;
  private labelLayer: Container;

  private callbacks: StrategicRendererCallbacks;
  private projectedPositions: Map<string, { x: number; y: number }>;
  private lastBakedKey = '';

  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
  private worldStart = { x: 0, y: 0 };
  private dragMoved = false;
  private destroyed = false;

  private selectedArmyId: string | null = null;
  private provinceNodes = new Map<string, { g: Graphics; tpl: ProvinceTemplate; pos: { x: number; y: number } }>();

  constructor(callbacks: StrategicRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = MAP_WIDTH;
    this.mapCanvas.height = MAP_HEIGHT;
    this.linkLayer = new Graphics();
    this.provinceLayer = new Container();
    this.armyLayer = new Container();
    this.labelLayer = new Container();
    this.projectedPositions = getProjectedProvincePositions();
  }

  async init(mountEl: HTMLElement): Promise<void> {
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

    this.worldContainer.addChild(
      this.mapSprite,
      this.linkLayer,
      this.provinceLayer,
      this.armyLayer,
      this.labelLayer
    );
    this.app.stage.addChild(this.worldContainer);

    // Fit 3200x1640 HD map cleanly inside viewport
    const scale = Math.min(mountEl.clientWidth / MAP_WIDTH, mountEl.clientHeight / MAP_HEIGHT) * 1.02;
    this.worldContainer.scale.set(Math.max(0.32, Math.min(1.0, scale)));
    this.worldContainer.x = (mountEl.clientWidth - MAP_WIDTH * this.worldContainer.scale.x) / 2;
    this.worldContainer.y = (mountEl.clientHeight - MAP_HEIGHT * this.worldContainer.scale.y) / 2;

    this.drawConnections();
    this.setupProvinces();
    this.attachPointerControls(mountEl);
  }

  private drawConnections(): void {
    const g = this.linkLayer;
    g.clear();
    const drawn = new Set<string>();

    for (const p of WORLD_PROVINCES) {
      const from = this.projectedPositions.get(p.id);
      if (!from) continue;

      for (const nid of p.neighbors) {
        const key = p.id < nid ? `${p.id}|${nid}` : `${nid}|${p.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const to = this.projectedPositions.get(nid);
        if (!to) continue;
        g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0x111111, width: 1.4, alpha: 0.25 });
      }
      for (const sid of p.seaLinks ?? []) {
        const key = p.id < sid ? `sea:${p.id}|${sid}` : `sea:${sid}|${p.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const to = this.projectedPositions.get(sid);
        if (!to) continue;
        if (Math.abs(from.x - to.x) > 1900) continue;
        g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0x1b3b6f, width: 1.3, alpha: 0.28 });
      }
    }
  }

  private setupProvinces(): void {
    this.provinceLayer.removeChildren();
    this.labelLayer.removeChildren();
    this.provinceNodes.clear();

    const labelStyle = new TextStyle({
      fontFamily: 'Inter, Helvetica Neue, Noto Sans Thai, sans-serif',
      fontSize: 16,
      fill: 0x111111,
      stroke: { color: 0xf4f2ec, width: 4 },
      fontWeight: '700',
      letterSpacing: 0.8,
    });

    for (const tpl of WORLD_PROVINCES) {
      const pos = this.projectedPositions.get(tpl.id) ?? { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
      const g = new Graphics();
      g.eventMode = 'static';
      g.cursor = 'pointer';
      g.x = pos.x;
      g.y = pos.y;
      g.on('pointerup', () => {
        if (this.dragMoved) return;
        if (this.selectedArmyId) {
          this.callbacks.onOrderArmyMove(this.selectedArmyId, tpl.id);
        }
        this.callbacks.onSelectProvince(tpl.id);
      });
      this.provinceLayer.addChild(g);
      this.provinceNodes.set(tpl.id, { g, tpl, pos });

      const lbl = new Text({
        text: tpl.name.en.split('(')[0].trim().toUpperCase(),
        style: labelStyle,
      });
      lbl.anchor.set(0.5, 0);
      lbl.x = pos.x;
      lbl.y = pos.y + 18;
      lbl.label = tpl.id;
      this.labelLayer.addChild(lbl);
    }
  }

  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private mountEl: HTMLElement | null = null;

  public zoomBy(factor: number): void {
    if (this.destroyed || !this.mountEl) return;
    const cx = this.mountEl.clientWidth / 2;
    const cy = this.mountEl.clientHeight / 2;
    const oldScale = this.worldContainer.scale.x;
    const newScale = Math.max(0.28, Math.min(2.6, oldScale * factor));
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

  private attachPointerControls(mountEl: HTMLElement): void {
    this.mountEl = mountEl;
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
        const newScale = Math.max(0.28, Math.min(2.6, this.pinchStartScale * (dist / this.pinchStartDist)));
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
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchStartDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = mountEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const oldScale = this.worldContainer.scale.x;
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const newScale = Math.max(0.28, Math.min(2.6, oldScale * factor));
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
    lang: Language
  ): void {
    if (this.destroyed) return;
    this.selectedArmyId = selectedArmyId;

    // Re-bake HD 50m Natural Earth vector map only when ownership, mode, or selection changes
    const ownerSig = Object.values(state.provinces)
      .map((p) => p.owner)
      .join(',');
    const bakeKey = `${mapMode}|${selectedProvinceId ?? ''}|${ownerSig}`;
    if (bakeKey !== this.lastBakedKey && this.mapTexture) {
      this.lastBakedKey = bakeKey;
      renderHDWorldMapToCanvas(this.mapCanvas, state, mapMode, selectedProvinceId);
      this.mapTexture.source.update();
    }

    const selectedArmy = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId) : null;

    // 1. Swiss geometric province markers
    for (const [pid, { g, tpl }] of this.provinceNodes.entries()) {
      const prov = state.provinces[pid];
      if (!prov) continue;
      g.clear();

      const isSelected = pid === selectedProvinceId;
      const isReachable =
        selectedArmy &&
        selectedArmy.provinceId !== pid &&
        areProvincesConnected(selectedArmy.provinceId, pid);

      // Generous invisible hit area for effortless clicking
      g.circle(0, 0, 24).fill({ color: 0x000000, alpha: 0.001 });

      const size = tpl.isCapital ? 13 : 9;
      if (isSelected) {
        g.rect(-size - 6, -size - 6, (size + 6) * 2, (size + 6) * 2).stroke({
          color: 0xd92b2b,
          width: 3.5,
        });
      } else if (isReachable) {
        g.rect(-size - 5, -size - 5, (size + 5) * 2, (size + 5) * 2).stroke({
          color: 0x1b3b6f,
          width: 3,
        });
      }

      g.rect(-size, -size, size * 2, size * 2)
        .fill({ color: tpl.isCapital ? 0x111111 : 0xf4f2ec })
        .stroke({ color: 0x111111, width: 2.2 });

      if (tpl.isCapital) {
        g.rect(-4, -4, 8, 8).fill({ color: 0xd92b2b });
      } else {
        g.rect(-3.5, -3.5, 7, 7).fill({ color: FACTIONS[prov.owner].hexColor });
      }
    }

    // Update labels
    for (const child of this.labelLayer.children) {
      if (child instanceof Text) {
        const tpl = WORLD_PROVINCES.find((p) => p.id === child.label);
        if (tpl) {
          const raw = lang === 'th' ? tpl.name.th : tpl.name.en;
          const short = raw.split('(')[0].trim();
          child.text = tpl.isCapital ? short.toUpperCase().slice(0, 16) : short.toUpperCase().slice(0, 12);
        }
      }
    }

    // 2. Swiss NATO-style geometric army counters
    this.armyLayer.removeChildren();
    const badgeStyle = new TextStyle({
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 15,
      fill: 0x111111,
      fontWeight: '700',
    });

    for (const army of state.armies) {
      const from = this.projectedPositions.get(army.provinceId);
      if (!from) continue;

      let ax = from.x;
      let ay = from.y - 26;

      if (army.targetProvinceId) {
        const to = this.projectedPositions.get(army.targetProvinceId);
        if (to) {
          const arrow = new Graphics();
          arrow
            .moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({
              color: army.factionId === state.playerFaction ? 0xd92b2b : 0x111111,
              width: 3.5,
              alpha: 0.9,
            });
          this.armyLayer.addChild(arrow);

          ax = from.x + (to.x - from.x) * army.moveProgress;
          ay = from.y + (to.y - from.y) * army.moveProgress - 26;
        }
      }

      const totalDivs = army.infantry + army.armor + army.artillery + army.airSupport;
      const isSelected = army.id === selectedArmyId;
      const isPlayer = army.factionId === state.playerFaction;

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
      // Crisp Swiss rectangular military chit with left color strip
      bg.rect(-26, -13, 52, 26)
        .fill({ color: 0xfafaf7 })
        .stroke({ color: isSelected ? 0xd92b2b : 0x111111, width: isSelected ? 3.5 : 2 });
      bg.rect(-26, -13, 10, 26).fill({ color: FACTIONS[army.factionId].hexColor });

      const txt = new Text({ text: `${totalDivs}`, style: badgeStyle });
      txt.anchor.set(0.5, 0.5);
      txt.x = 5;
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
