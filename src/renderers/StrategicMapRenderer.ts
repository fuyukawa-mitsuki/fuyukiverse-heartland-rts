import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import { BLOCS, FACTIONS } from '../data/factions';
import { WORLD_PROVINCES, ProvinceTemplate } from '../data/worldMap';
import { Language } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';
import { areProvincesConnected } from '../engine/strategic/strategicEngine';

export type StrategicMapMode = 'political' | 'bloc' | 'resource';

export interface StrategicRendererCallbacks {
  onSelectProvince: (provinceId: string) => void;
  onSelectArmy: (armyId: string | null) => void;
  onOrderArmyMove: (armyId: string, targetProvinceId: string) => void;
}

/**
 * Stylized continent backdrop silhouettes in 1600x860 world coordinates
 */
const CONTINENT_SHAPES: number[][] = [
  // North America
  [70, 140, 290, 120, 420, 200, 390, 380, 280, 450, 210, 440, 150, 320, 90, 230],
  // South America
  [370, 490, 500, 520, 540, 640, 460, 780, 400, 740, 360, 580],
  // Europe
  [640, 140, 880, 120, 920, 320, 860, 405, 760, 400, 640, 395, 650, 240],
  // Africa
  [635, 425, 895, 435, 975, 560, 885, 770, 785, 750, 695, 595, 625, 495],
  // Eurasia / Russia / Asia
  [890, 125, 1420, 155, 1410, 350, 1370, 535, 1250, 600, 1140, 535, 1020, 550, 920, 450, 890, 280],
  // Japan Archipelago
  [1430, 330, 1495, 365, 1475, 430, 1420, 415],
  // Australia
  [1365, 645, 1525, 645, 1530, 760, 1380, 755],
];

export class StrategicMapRenderer {
  private app: Application;
  private worldContainer: Container;
  private bgLayer: Graphics;
  private linkLayer: Graphics;
  private provinceLayer: Container;
  private armyLayer: Container;
  private labelLayer: Container;

  private callbacks: StrategicRendererCallbacks;
  private selectedProvinceId: string | null = null;
  private selectedArmyId: string | null = null;
  private mapMode: StrategicMapMode = 'political';
  private lang: Language = 'en';

  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
  private worldStart = { x: 0, y: 0 };
  private dragMoved = false;
  private destroyed = false;

  private provinceNodes = new Map<string, { g: Graphics; tpl: ProvinceTemplate }>();

  constructor(callbacks: StrategicRendererCallbacks) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.worldContainer = new Container();
    this.bgLayer = new Graphics();
    this.linkLayer = new Graphics();
    this.provinceLayer = new Container();
    this.armyLayer = new Container();
    this.labelLayer = new Container();
  }

  async init(mountEl: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: mountEl,
      backgroundColor: 0x0b1626,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    if (this.destroyed) return;

    mountEl.innerHTML = '';
    mountEl.appendChild(this.app.canvas);

    this.worldContainer.addChild(
      this.bgLayer,
      this.linkLayer,
      this.provinceLayer,
      this.armyLayer,
      this.labelLayer
    );
    this.app.stage.addChild(this.worldContainer);

    // Fit map cleanly centered
    const scale = Math.min(mountEl.clientWidth / 1600, mountEl.clientHeight / 860) * 0.96;
    this.worldContainer.scale.set(Math.max(0.55, Math.min(1.15, scale)));
    this.worldContainer.x = (mountEl.clientWidth - 1600 * this.worldContainer.scale.x) / 2;
    this.worldContainer.y = (mountEl.clientHeight - 860 * this.worldContainer.scale.y) / 2;

    this.drawBackdrop();
    this.drawConnections();
    this.setupProvinces();
    this.attachPointerControls(mountEl);
  }

  private drawBackdrop(): void {
    const g = this.bgLayer;
    g.clear();

    // Ocean gradient backdrop & lat/lon graticule
    g.rect(0, 0, 1600, 860).fill({ color: 0x0c1a2e });

    // Graticule grid
    for (let x = 0; x <= 1600; x += 100) {
      g.moveTo(x, 0).lineTo(x, 860).stroke({ color: 0x1b3250, width: 1, alpha: 0.45 });
    }
    for (let y = 0; y <= 860; y += 100) {
      g.moveTo(0, y).lineTo(1600, y).stroke({ color: 0x1b3250, width: 1, alpha: 0.45 });
    }

    // Stylized landmass silhouettes
    for (const poly of CONTINENT_SHAPES) {
      g.poly(poly).fill({ color: 0x172434, alpha: 0.92 }).stroke({ color: 0x2d4a6c, width: 2, alpha: 0.7 });
    }
  }

  private drawConnections(): void {
    const g = this.linkLayer;
    g.clear();
    const drawn = new Set<string>();

    for (const p of WORLD_PROVINCES) {
      for (const nid of p.neighbors) {
        const key = p.id < nid ? `${p.id}|${nid}` : `${nid}|${p.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const target = WORLD_PROVINCES.find((x) => x.id === nid);
        if (!target) continue;
        g.moveTo(p.x, p.y).lineTo(target.x, target.y).stroke({ color: 0x475569, width: 1.8, alpha: 0.6 });
      }
      for (const sid of p.seaLinks ?? []) {
        const key = p.id < sid ? `sea:${p.id}|${sid}` : `sea:${sid}|${p.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const target = WORLD_PROVINCES.find((x) => x.id === sid);
        if (!target) continue;
        // Skip wrap-around visual clutter if across the whole canvas
        if (Math.abs(p.x - target.x) > 1050) continue;
        g.moveTo(p.x, p.y).lineTo(target.x, target.y).stroke({ color: 0x38bdf8, width: 1.2, alpha: 0.3 });
      }
    }
  }

  private setupProvinces(): void {
    this.provinceLayer.removeChildren();
    this.labelLayer.removeChildren();
    this.provinceNodes.clear();

    const labelStyle = new TextStyle({
      fontFamily: 'Inter, Noto Sans Thai, sans-serif',
      fontSize: 10,
      fill: 0xe2e8f0,
      stroke: { color: 0x090d16, width: 3 },
      fontWeight: '600',
    });

    for (const tpl of WORLD_PROVINCES) {
      const g = new Graphics();
      g.eventMode = 'static';
      g.cursor = 'pointer';
      g.x = tpl.x;
      g.y = tpl.y;
      g.on('pointerup', () => {
        if (this.dragMoved) return;
        if (this.selectedArmyId) {
          this.callbacks.onOrderArmyMove(this.selectedArmyId, tpl.id);
        }
        this.callbacks.onSelectProvince(tpl.id);
      });
      this.provinceLayer.addChild(g);
      this.provinceNodes.set(tpl.id, { g, tpl });

      const lbl = new Text({
        text: tpl.isCapital ? `★ ${tpl.name.en.split('(')[0].trim()}` : tpl.name.en.split(' ')[0],
        style: labelStyle,
      });
      lbl.anchor.set(0.5, 0);
      lbl.x = tpl.x;
      lbl.y = tpl.y + tpl.radius * 0.68;
      lbl.label = tpl.id;
      this.labelLayer.addChild(lbl);
    }
  }

  private attachPointerControls(mountEl: HTMLElement): void {
    const canvas = this.app.canvas;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStart = { x: e.clientX, y: e.clientY };
      this.worldStart = { x: this.worldContainer.x, y: this.worldContainer.y };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
      this.worldContainer.x = this.worldStart.x + dx;
      this.worldContainer.y = this.worldStart.y + dy;
    };

    const onPointerUp = () => {
      this.isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = mountEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const oldScale = this.worldContainer.scale.x;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const newScale = Math.max(0.45, Math.min(2.2, oldScale * factor));
      const ratio = newScale / oldScale;

      this.worldContainer.scale.set(newScale);
      this.worldContainer.x = mx - (mx - this.worldContainer.x) * ratio;
      this.worldContainer.y = my - (my - this.worldContainer.y) * ratio;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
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
    this.selectedProvinceId = selectedProvinceId;
    this.selectedArmyId = selectedArmyId;
    this.mapMode = mapMode;
    this.lang = lang;

    const selectedArmy = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId) : null;

    // 1. Update province hex/circle colors & selection highlights
    for (const [pid, { g, tpl }] of this.provinceNodes.entries()) {
      const prov = state.provinces[pid];
      if (!prov) continue;
      g.clear();

      let fillColor = FACTIONS[prov.owner].hexColor;
      if (mapMode === 'bloc') {
        const blocId = state.factions[prov.owner].blocId;
        fillColor = BLOCS[blocId].hexColor;
      } else if (mapMode === 'resource') {
        const score = prov.baseIndustry + prov.baseOil * 1.4;
        fillColor = score >= 32 ? 0xf59e0b : score >= 22 ? 0x10b981 : 0x334155;
      }

      const isSelected = pid === selectedProvinceId;
      const isReachable =
        selectedArmy &&
        selectedArmy.provinceId !== pid &&
        areProvincesConnected(selectedArmy.provinceId, pid);

      // Draw hexagonal territory token
      const r = tpl.radius * 0.72;
      const hexPts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        hexPts.push(Math.cos(a) * r, Math.sin(a) * r);
      }

      g.poly(hexPts)
        .fill({ color: fillColor, alpha: isSelected ? 0.96 : 0.8 })
        .stroke({
          color: isSelected ? 0xfef08a : isReachable ? 0x38bdf8 : 0x0f172a,
          width: isSelected ? 3.2 : isReachable ? 2.4 : 1.5,
        });

      // Capital gold ring
      if (tpl.isCapital) {
        g.circle(0, 0, r * 0.35).fill({ color: 0xfbbf24, alpha: 0.95 });
      }
    }

    // Update province labels for language
    for (const child of this.labelLayer.children) {
      if (child instanceof Text) {
        const tpl = WORLD_PROVINCES.find((p) => p.id === child.label);
        if (tpl) {
          const raw = lang === 'th' ? tpl.name.th : tpl.name.en;
          const short = raw.split('(')[0].trim();
          child.text = tpl.isCapital ? `★ ${short.slice(0, 14)}` : short.slice(0, 11);
        }
      }
    }

    // 2. Render armies & movement vectors
    this.armyLayer.removeChildren();
    const badgeStyle = new TextStyle({
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 10,
      fill: 0xffffff,
      fontWeight: '700',
    });

    for (const army of state.armies) {
      const fromTpl = WORLD_PROVINCES.find((p) => p.id === army.provinceId);
      if (!fromTpl) continue;

      let ax = fromTpl.x;
      let ay = fromTpl.y - 10;

      if (army.targetProvinceId) {
        const toTpl = WORLD_PROVINCES.find((p) => p.id === army.targetProvinceId);
        if (toTpl) {
          // Draw animated march arrow
          const arrow = new Graphics();
          arrow
            .moveTo(fromTpl.x, fromTpl.y)
            .lineTo(toTpl.x, toTpl.y)
            .stroke({
              color: army.factionId === state.playerFaction ? 0xfbbf24 : 0xef4444,
              width: 2.5,
              alpha: 0.85,
            });
          this.armyLayer.addChild(arrow);

          ax = fromTpl.x + (toTpl.x - fromTpl.x) * army.moveProgress;
          ay = fromTpl.y + (toTpl.y - fromTpl.y) * army.moveProgress - 10;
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
      bg.roundRect(-16, -9, 32, 18, 4)
        .fill({ color: FACTIONS[army.factionId].hexColor, alpha: 0.96 })
        .stroke({
          color: isSelected ? 0xfef08a : isPlayer ? 0xf8fafc : 0x0f172a,
          width: isSelected ? 2.5 : 1.4,
        });

      const txt = new Text({ text: `${totalDivs}`, style: badgeStyle });
      txt.anchor.set(0.5, 0.5);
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
