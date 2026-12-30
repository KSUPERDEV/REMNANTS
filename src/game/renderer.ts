import { soundEngine } from './audio';
import { createFogGrid, getFogState, updateFogGrid, type VisionSource } from './fog';
import type { RemnantsSimulation } from './simulation';
import {
  BUILDING_SPECS,
  NATIONS,
  TILE_H,
  TILE_W,
  UNIT_SPECS,
  type BuildingEntity,
  type BuildingType,
  type SimEvent,
  type UnitEntity,
} from './types';

interface Particle {
  active: boolean;
  kind: 'fire' | 'smoke' | 'spark' | 'debris' | 'ring';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  maxSize: number;
  life: number;
  maxLife: number;
  color: string;
}

interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  style: 'prism' | 'tesla' | 'plasma' | 'railgun' | 'ion';
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface OrderPulse {
  x: number;
  y: number;
  kind: 'move' | 'attack';
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 1800;
const FOG_SCALE = 0.25;

export class IsometricRenderer {
  private sim: RemnantsSimulation;
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;
  private decalCanvas: HTMLCanvasElement;
  private decalCtx: CanvasRenderingContext2D;
  private minimapBaseCanvas: HTMLCanvasElement;
  private minimapBaseCtx: CanvasRenderingContext2D;
  private minimapFogCanvas: HTMLCanvasElement;
  private minimapFogCtx: CanvasRenderingContext2D;
  private fogCanvas: HTMLCanvasElement;
  private fogCtx: CanvasRenderingContext2D;
  private unitLastTrack = new Map<number, { x: number; y: number }>();
  private oreTiles: Array<{ x: number; y: number; val: number }> = [];
  private waterTiles: Array<{ x: number; y: number }> = [];
  private fogGrid: Uint8Array;
  private lastOreSyncTick = -1;
  private lastFogSyncTick = -1;
  private originX: number;
  private originY: number;

  // Camera in isometric world pixels
  camX = 0;
  camY = 0;
  zoom = 1;
  trauma = 0;

  // Zero-GC pooled particle ring buffer
  private particles: Particle[] = [];
  private particleHead = 0;
  private beams: BeamEffect[] = [];
  private floats: FloatingText[] = [];
  private orderPulses: OrderPulse[] = [];

  // Selection & placement preview state
  selectedUnitIds = new Set<number>();
  selectedBuildingId: number | null = null;
  placementType: BuildingType | null = null;
  hoverTile: { tx: number; ty: number } | null = null;
  dragBox: { x1: number; y1: number; x2: number; y2: number } | null = null;
  activePlayerId = 0;
  revealAll = false;
  private animTime = 0;
  private lastViewportW = 1280;
  private lastViewportH = 720;

  constructor(sim: RemnantsSimulation, activePlayerId = 0, revealAll = false) {
    this.sim = sim;
    this.activePlayerId = activePlayerId;
    this.revealAll = revealAll;
    const size = sim.map.width;
    const worldW = size * TILE_W + 128;
    const worldH = size * TILE_H + 160;
    this.originX = worldW / 2;
    this.originY = 80;
    this.fogGrid = createFogGrid(sim.map.width, sim.map.height);

    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = worldW;
    this.terrainCanvas.height = worldH;
    this.terrainCtx = this.terrainCanvas.getContext('2d')!;

    this.decalCanvas = document.createElement('canvas');
    this.decalCanvas.width = worldW;
    this.decalCanvas.height = worldH;
    this.decalCtx = this.decalCanvas.getContext('2d')!;

    this.minimapBaseCanvas = document.createElement('canvas');
    this.minimapBaseCanvas.width = 220;
    this.minimapBaseCanvas.height = 150;
    this.minimapBaseCtx = this.minimapBaseCanvas.getContext('2d')!;

    this.minimapFogCanvas = document.createElement('canvas');
    this.minimapFogCanvas.width = 220;
    this.minimapFogCanvas.height = 150;
    this.minimapFogCtx = this.minimapFogCanvas.getContext('2d')!;

    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = Math.max(1, Math.ceil(worldW * FOG_SCALE));
    this.fogCanvas.height = Math.max(1, Math.ceil(worldH * FOG_SCALE));
    this.fogCtx = this.fogCanvas.getContext('2d')!;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'fire',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        maxSize: 1,
        life: 0,
        maxLife: 1,
        color: '#fff',
      });
    }

    this.bakeTerrain();
    this.syncFog(true);
    this.focusOnPlayer(this.activePlayerId);
  }

  setSimulation(sim: RemnantsSimulation) {
    this.sim = sim;
    const size = sim.map.width;
    const worldW = size * TILE_W + 128;
    const worldH = size * TILE_H + 160;
    if (this.terrainCanvas.width !== worldW || this.terrainCanvas.height !== worldH) {
      this.terrainCanvas.width = worldW;
      this.terrainCanvas.height = worldH;
      this.decalCanvas.width = worldW;
      this.decalCanvas.height = worldH;
      this.fogCanvas.width = Math.max(1, Math.ceil(worldW * FOG_SCALE));
      this.fogCanvas.height = Math.max(1, Math.ceil(worldH * FOG_SCALE));
      this.originX = worldW / 2;
      this.originY = 80;
    } else {
      this.decalCtx.clearRect(0, 0, this.decalCanvas.width, this.decalCanvas.height);
    }
    this.unitLastTrack.clear();
    this.fogGrid = createFogGrid(sim.map.width, sim.map.height);
    this.beams = [];
    this.floats = [];
    this.orderPulses = [];
    this.lastOreSyncTick = -1;
    this.lastFogSyncTick = -1;
    for (let i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
    this.bakeTerrain();
    this.syncFog(true);
    this.focusOnPlayer(this.activePlayerId);
  }

  addOrderPulse(x: number, y: number, kind: 'move' | 'attack') {
    this.orderPulses.push({ x, y, kind, life: 0.65, maxLife: 0.65 });
    if (this.orderPulses.length > 16) this.orderPulses.shift();
  }

  isTileVisible(x: number, y: number): boolean {
    if (this.revealAll) return true;
    return getFogState(this.fogGrid, this.sim.map.width, this.sim.map.height, x, y) === 2;
  }

  isTileExplored(x: number, y: number): boolean {
    if (this.revealAll) return true;
    return getFogState(this.fogGrid, this.sim.map.width, this.sim.map.height, x, y) >= 1;
  }

  private syncFog(force = false) {
    if (!force && this.lastFogSyncTick === this.sim.tick) return;
    if (!force && this.lastFogSyncTick >= 0 && this.sim.tick - this.lastFogSyncTick < 3) return;
    this.lastFogSyncTick = this.sim.tick;

    if (this.revealAll) {
      const changed = updateFogGrid(this.fogGrid, this.sim.map.width, this.sim.map.height, [], true);
      if (force || changed) {
        this.bakeMinimapFog();
        this.bakeMainFog();
      }
      return;
    }

    const activePs = this.sim.getPlayer(this.activePlayerId);
    const activeTeam = activePs?.config.team ?? 0;
    const sources: VisionSource[] = [];

    for (const b of this.sim.buildings) {
      const bp = this.sim.getPlayer(b.playerId);
      if (bp && bp.config.team === activeTeam && b.hp > 0) {
        sources.push({
          x: b.tx + b.size / 2,
          y: b.ty + b.size / 2,
          radius: BUILDING_SPECS[b.type].vision + 1.2,
        });
      }
    }
    for (const u of this.sim.units) {
      const up = this.sim.getPlayer(u.playerId);
      if (up && up.config.team === activeTeam && u.hp > 0) {
        sources.push({
          x: u.x,
          y: u.y,
          radius: UNIT_SPECS[u.type].vision + 0.8,
        });
      }
    }

    const changed = updateFogGrid(this.fogGrid, this.sim.map.width, this.sim.map.height, sources, false);
    if (force || changed) {
      this.bakeMinimapFog();
      this.bakeMainFog();
    }
  }

  private bakeMainFog() {
    const ctx = this.fogCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);
    if (this.revealAll) return;

    // Solid shroud covering entire world + outer margin so terrain bleed never peeks at map edges
    ctx.fillStyle = '#090b0d';
    ctx.fillRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);

    ctx.setTransform(FOG_SCALE, 0, 0, FOG_SCALE, 0, 0);
    const { width, height } = this.sim.map;
    const grid = this.fogGrid;
    const hw = TILE_W / 2 + 2.5;

    // Pass 1: Punch out explored & visible tiles (batched destination-out)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (grid[rowOff + x] === 0) continue;
        const { px, py } = this.tileToWorldPx(x, y);
        ctx.moveTo(px, py - 1.5);
        ctx.lineTo(px + hw, py + TILE_H / 2);
        ctx.lineTo(px, py + TILE_H + 1.5);
        ctx.lineTo(px - hw, py + TILE_H / 2);
        ctx.closePath();
      }
    }
    ctx.fill();

    // Soft feathered cutout glow around frontier for organic fog transition
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (grid[rowOff + x] === 0) continue;
        const nearDark =
          (x > 0 && grid[rowOff + x - 1] === 0) ||
          (x < width - 1 && grid[rowOff + x + 1] === 0) ||
          (y > 0 && grid[rowOff - width + x] === 0) ||
          (y < height - 1 && grid[rowOff + width + x] === 0);
        if (!nearDark) continue;
        const { px, py } = this.tileToWorldPx(x, y);
        ctx.moveTo(px, py - 1);
        ctx.lineTo(px + hw, py + TILE_H / 2);
        ctx.lineTo(px, py + TILE_H + 1);
        ctx.lineTo(px - hw, py + TILE_H / 2);
        ctx.closePath();
      }
    }
    ctx.stroke();

    // Pass 2: Dim overcast veil over previously explored tiles (state 1)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10, 12, 14, 0.54)';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (grid[rowOff + x] !== 1) continue;
        const { px, py } = this.tileToWorldPx(x, y);
        ctx.moveTo(px, py - 1.5);
        ctx.lineTo(px + hw, py + TILE_H / 2);
        ctx.lineTo(px, py + TILE_H + 1.5);
        ctx.lineTo(px - hw, py + TILE_H / 2);
        ctx.closePath();
      }
    }
    ctx.fill();
  }

  private bakeMinimapFog() {
    const ctx = this.minimapFogCtx;
    const w = this.minimapFogCanvas.width;
    const h = this.minimapFogCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.revealAll) return;

    const { width, height } = this.sim.map;
    const grid = this.fogGrid;
    const sx = w / width;
    const sy = h / height;

    ctx.fillStyle = '#05080b';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (grid[rowOff + x] === 0) {
          ctx.rect(x * sx, y * sy, sx + 0.5, sy + 0.5);
        }
      }
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(5, 8, 12, 0.55)';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (grid[rowOff + x] === 1) {
          ctx.rect(x * sx, y * sy, sx + 0.5, sy + 0.5);
        }
      }
    }
    ctx.fill();
  }

  tileToWorldPx(x: number, y: number): { px: number; py: number } {
    return {
      px: this.originX + (x - y) * (TILE_W / 2),
      py: this.originY + (x + y) * (TILE_H / 2),
    };
  }

  screenToTile(
    sx: number,
    sy: number,
    viewportW: number,
    viewportH: number
  ): { x: number; y: number; tx: number; ty: number } {
    const wx = (sx - viewportW / 2) / this.zoom + this.camX - this.originX;
    const wy = (sy - viewportH / 2) / this.zoom + this.camY - this.originY;
    const x = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
    const y = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
    return { x, y, tx: Math.floor(x), ty: Math.floor(y) };
  }

  /**
   * Inverse of the unit/pulse render point (tileToWorldPx(x, y).py + TILE_H / 2),
   * so clicking/moving targets the exact spot under the mouse cursor.
   */
  screenToGroundTile(
    sx: number,
    sy: number,
    viewportW: number,
    viewportH: number
  ): { x: number; y: number; tx: number; ty: number } {
    const wx = (sx - viewportW / 2) / this.zoom + this.camX - this.originX;
    const wy = (sy - viewportH / 2) / this.zoom + this.camY - this.originY - TILE_H / 2;
    const x = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
    const y = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
    return { x, y, tx: Math.floor(x), ty: Math.floor(y) };
  }

  worldPxToScreen(
    px: number,
    py: number,
    viewportW: number,
    viewportH: number
  ): { sx: number; sy: number } {
    return {
      sx: (px - this.camX) * this.zoom + viewportW / 2,
      sy: (py - this.camY) * this.zoom + viewportH / 2,
    };
  }

  /**
   * Hit-test units in screen space against their actual rendered sprite center
   * (including TILE_H / 2 ground offset and body height), selecting the closest match.
   */
  pickUnitAtScreen(
    sx: number,
    sy: number,
    viewportW: number,
    viewportH: number,
    predicate: (u: UnitEntity) => boolean,
    paddingPx = 10
  ): UnitEntity | null {
    let best: UnitEntity | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const u of this.sim.units) {
      if (!predicate(u)) continue;
      const spec = UNIT_SPECS[u.type];
      const ps = this.sim.getPlayer(u.playerId);
      const isHover = u.type === 'special' && ps?.config.nation === 'haavk';
      const hoverLift = isHover ? 6 : 0;
      const bodyCenterOffset = spec.isInfantry ? 7 : 10 + hoverLift;
      const p = this.tileToWorldPx(u.x, u.y);
      const sp = this.worldPxToScreen(p.px, p.py + TILE_H / 2 - bodyCenterOffset, viewportW, viewportH);
      const rx = (spec.isInfantry ? 13 : 24) * this.zoom + paddingPx;
      const ry = (spec.isInfantry ? 16 : 20) * this.zoom + paddingPx;
      const nx = (sx - sp.sx) / rx;
      const ny = (sy - sp.sy) / ry;
      const normDist = nx * nx + ny * ny;
      if (normDist <= 1 && normDist < bestDist) {
        bestDist = normDist;
        best = u;
      }
    }
    return best;
  }

  /**
   * Hit-test buildings using both footprint diamond and raised structure silhouette.
   */
  pickBuildingAtScreen(
    sx: number,
    sy: number,
    viewportW: number,
    viewportH: number,
    predicate: (b: BuildingEntity) => boolean
  ): BuildingEntity | null {
    const world = this.screenToTile(sx, sy, viewportW, viewportH);
    const ground = this.screenToGroundTile(sx, sy, viewportW, viewportH);
    let best: BuildingEntity | null = null;
    let bestSort = -Infinity;
    for (const b of this.sim.buildings) {
      if (!predicate(b)) continue;
      const inFootprint =
        (world.tx >= b.tx && world.tx < b.tx + b.size && world.ty >= b.ty && world.ty < b.ty + b.size) ||
        (ground.tx >= b.tx && ground.tx < b.tx + b.size && ground.ty >= b.ty && ground.ty < b.ty + b.size);
      let inRoof = false;
      if (!inFootprint) {
        const p = this.tileToWorldPx(b.tx + b.size / 2, b.ty + b.size / 2);
        const sp = this.worldPxToScreen(p.px, p.py - 12, viewportW, viewportH);
        const halfW = (b.size * TILE_W * 0.42) * this.zoom;
        const halfH = (b.size * TILE_H * 0.48 + 18) * this.zoom;
        inRoof = Math.abs(sx - sp.sx) <= halfW && Math.abs(sy - sp.sy) <= halfH;
      }
      if ((inFootprint || inRoof) && b.tx + b.ty + b.size > bestSort) {
        bestSort = b.tx + b.ty + b.size;
        best = b;
      }
    }
    return best;
  }

  focusOnPlayer(playerId: number) {
    const cy =
      this.sim.buildings.find((b) => b.playerId === playerId && b.type === 'cy') ??
      this.sim.buildings.find((b) => b.playerId === playerId);
    if (cy) {
      const mid = this.sim.map.width / 2;
      const pullX = (mid - (cy.tx + cy.size / 2)) * 0.12;
      const pullY = (mid - (cy.ty + cy.size / 2)) * 0.12;
      const p = this.tileToWorldPx(cy.tx + cy.size / 2 + pullX, cy.ty + cy.size / 2 + pullY);
      this.camX = p.px;
      this.camY = p.py;
    } else {
      const mid = this.sim.map.width / 2;
      const p = this.tileToWorldPx(mid, mid);
      this.camX = p.px;
      this.camY = p.py;
    }
  }

  clampCamera() {
    const w = this.sim.map.width;
    const minX = this.originX - w * TILE_W * 0.42;
    const maxX = this.originX + w * TILE_W * 0.42;
    const minY = this.originY + w * TILE_H * 0.1;
    const maxY = this.originY + w * TILE_H * 0.9;
    this.camX = Math.max(minX, Math.min(maxX, this.camX));
    this.camY = Math.max(minY, Math.min(maxY, this.camY));
  }

  private syncOreCache() {
    if (this.lastOreSyncTick === this.sim.tick || (this.lastOreSyncTick >= 0 && this.sim.tick - this.lastOreSyncTick < 15)) {
      return;
    }
    this.lastOreSyncTick = this.sim.tick;
    const { width, height, ore } = this.sim.map;
    const list: Array<{ x: number; y: number; val: number }> = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const v = ore[y * width + x];
        if (v > 0) list.push({ x, y, val: v });
      }
    }
    this.oreTiles = list;
  }

  private bakeMinimapBase() {
    const ctx = this.minimapBaseCtx;
    const map = this.sim.map;
    const w = this.minimapBaseCanvas.width;
    const h = this.minimapBaseCanvas.height;
    const sx = w / map.width;
    const sy = h / map.height;
    ctx.fillStyle = '#0c1117';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const t = map.terrain[y * map.width + x];
        if (t === 'water') ctx.fillStyle = map.meta.palette.water;
        else if (t === 'rock') ctx.fillStyle = map.meta.palette.rock;
        else if (t === 'bridge') ctx.fillStyle = '#cbd5e1';
        else if (t === 'road') ctx.fillStyle = map.meta.palette.road;
        else if (t === 'dirt') ctx.fillStyle = map.meta.palette.dirt;
        else ctx.fillStyle = map.meta.palette.baseA;
        ctx.fillRect(x * sx, y * sy, sx + 0.6, sy + 0.6);
      }
    }
  }

  focusOnTile(tx: number, ty: number) {
    const p = this.tileToWorldPx(tx, ty);
    this.camX = p.px;
    this.camY = p.py;
  }

  private bakeTerrain() {
    const ctx = this.terrainCtx;
    const { width, height, terrain, meta } = this.sim.map;
    const pal = meta.palette;
    ctx.clearRect(0, 0, this.terrainCanvas.width, this.terrainCanvas.height);
    this.waterTiles = [];

    const isRoadLike = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      const tt = terrain[y * width + x];
      return tt === 'road' || tt === 'bridge';
    };

    const hasAdjacentLand = (x: number, y: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
            if (terrain[ny * width + nx] !== 'water') return true;
          }
        }
      }
      return false;
    };

    const isDirt = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      return terrain[y * width + x] === 'dirt';
    };

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const t = terrain[y * width + x];
        const { px, py } = this.tileToWorldPx(x, y);
        const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const nVal = (hash % 100) / 100;

        let fill = nVal > 0.45 ? pal.baseA : pal.baseB;
        if (t === 'dirt') fill = nVal > 0.5 ? pal.dirt : '#574a3b';
        else if (t === 'road') fill = pal.road;
        else if (t === 'water') {
          fill = hasAdjacentLand(x, y) ? pal.water : nVal > 0.42 ? pal.waterDeep : pal.water;
          if (hash % 3 === 0) this.waterTiles.push({ x, y });
        } else if (t === 'bridge') fill = pal.water;
        else if (t === 'rock') fill = pal.rock;

        // Slight bleed (+1.0px) eliminates harsh board-game grid seams
        ctx.beginPath();
        ctx.moveTo(px, py - 0.9);
        ctx.lineTo(px + TILE_W / 2 + 1.1, py + TILE_H / 2);
        ctx.lineTo(px, py + TILE_H + 0.9);
        ctx.lineTo(px - TILE_W / 2 - 1.1, py + TILE_H / 2);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();

        // Soft muddy base transitions & overcast reflective puddles (no hard square edges)
        if (t === 'dirt') {
          const cxT = px;
          const cyT = py + TILE_H / 2;
          // Feathered mud splatter onto adjacent snow/grass edges
          const mg = ctx.createRadialGradient(cxT, cyT, 8, cxT, cyT, 34);
          mg.addColorStop(0, 'rgba(72, 59, 46, 0.52)');
          mg.addColorStop(0.6, 'rgba(84, 70, 55, 0.25)');
          mg.addColorStop(1, 'rgba(84, 70, 55, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(cxT, cyT, 34, 17, 0, 0, Math.PI * 2);
          ctx.fill();

          if (hash % 3 === 0) {
            ctx.fillStyle = 'rgba(46, 37, 29, 0.34)';
            ctx.beginPath();
            ctx.ellipse(cxT + ((hash % 18) - 9), cyT + ((hash % 8) - 4), 10, 4.5, 0.12, 0, Math.PI * 2);
            ctx.fill();
          }
          // Sparse mud puddles reflecting grey overcast sky
          if (hash % 5 === 0) {
            ctx.fillStyle = 'rgba(96, 114, 126, 0.44)';
            ctx.beginPath();
            ctx.ellipse(cxT + ((hash % 12) - 6), cyT + 1, 9, 4, 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(38, 31, 25, 0.48)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          if (!isDirt(x - 1, y) || !isDirt(x, y - 1)) {
            ctx.strokeStyle = meta.theme === 'snow' ? 'rgba(138, 128, 114, 0.42)' : 'rgba(98, 84, 68, 0.28)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2);
            ctx.lineTo(px, py);
            ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2);
            ctx.stroke();
          }
        }

        // Shoreline wet bank & slush rim where water borders land
        if (t === 'water' && hasAdjacentLand(x, y)) {
          const nLand = y > 0 && terrain[(y - 1) * width + x] !== 'water';
          const sLand = y < height - 1 && terrain[(y + 1) * width + x] !== 'water';
          const wLand = x > 0 && terrain[y * width + (x - 1)] !== 'water';
          const eLand = x < width - 1 && terrain[y * width + (x + 1)] !== 'water';
          ctx.strokeStyle = meta.theme === 'snow' ? 'rgba(182, 192, 198, 0.48)' : 'rgba(148, 162, 168, 0.32)';
          ctx.lineWidth = 3;
          if (nLand) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2); ctx.stroke(); }
          if (wLand) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2); ctx.stroke(); }
          if (eLand) { ctx.beginPath(); ctx.moveTo(px + TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke(); }
          if (sLand) { ctx.beginPath(); ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke(); }
        }

        // Sparse organic feathered snowdrifts, slush, and mud thaw patches (no polka-dots!)
        if (meta.theme === 'snow' && (t === 'snow' || t === 'grass')) {
          if (hash % 7 === 0) {
            const dx = ((hash % 18) - 9);
            const dy = 11 + (hash % 8);
            const g = ctx.createRadialGradient(px + dx, py + dy, 2, px + dx, py + dy, 20);
            g.addColorStop(0, 'rgba(228, 232, 234, 0.38)');
            g.addColorStop(1, 'rgba(228, 232, 234, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(px + dx, py + dy, 22, 9, -0.08, 0, Math.PI * 2);
            ctx.fill();
          } else if (hash % 11 === 0) {
            const dx = ((hash % 16) - 8);
            const dy = 12 + (hash % 8);
            const g = ctx.createRadialGradient(px + dx, py + dy, 1, px + dx, py + dy, 16);
            g.addColorStop(0, 'rgba(92, 81, 69, 0.28)');
            g.addColorStop(1, 'rgba(92, 81, 69, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(px + dx, py + dy, 18, 7.5, 0.14, 0, Math.PI * 2);
            ctx.fill();
          } else if (hash % 19 === 0) {
            // Dry winter grass blades poking through thin snow
            ctx.strokeStyle = 'rgba(108, 98, 72, 0.45)';
            ctx.lineWidth = 1;
            const gx = px + ((hash % 16) - 8);
            const gy = py + 12 + (hash % 8);
            ctx.beginPath();
            ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 4);
            ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 3, gy - 5);
            ctx.moveTo(gx + 4, gy + 1); ctx.lineTo(gx + 6, gy - 3);
            ctx.stroke();
          }
        } else if ((meta.theme === 'temperate' || meta.theme === 'highland') && (t === 'grass' || t === 'sand')) {
          if (hash % 5 === 0) {
            const dx = ((hash % 20) - 10);
            const dy = 11 + (hash % 10);
            const g = ctx.createRadialGradient(px + dx, py + dy, 2, px + dx, py + dy, 18);
            g.addColorStop(0, hash % 2 === 0 ? 'rgba(106, 118, 82, 0.2)' : 'rgba(28, 34, 22, 0.18)');
            g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(px + dx, py + dy, 18, 8, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (meta.theme === 'desert' && (t === 'sand' || t === 'grass')) {
          if (hash % 6 === 0) {
            ctx.fillStyle = 'rgba(204, 182, 146, 0.14)';
            ctx.beginPath();
            ctx.ellipse(px + ((hash % 16) - 8), py + 13 + (hash % 6), 14, 3, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (t === 'dirt' && hash % 2 === 0) {
          ctx.fillStyle = 'rgba(24, 20, 16, 0.24)';
          ctx.fillRect(px + (hash % 12) - 6, py + 15 + (hash % 5), 2, 2);
          ctx.fillRect(px + (hash % 9) - 2, py + 11 + (hash % 5), 1.5, 1.5);
        }

        // Wet cracked asphalt military road with muddy shoulders & clean lane markings
        if (t === 'road') {
          const cxT = px;
          const cyT = py + TILE_H / 2;
          const nR = isRoadLike(x, y - 1);
          const sR = isRoadLike(x, y + 1);
          const wR = isRoadLike(x - 1, y);
          const eR = isRoadLike(x + 1, y);

          const mN = { x: px + TILE_W * 0.25, y: py + TILE_H * 0.25 };
          const mS = { x: px - TILE_W * 0.25, y: py + TILE_H * 0.75 };
          const mW = { x: px - TILE_W * 0.25, y: py + TILE_H * 0.25 };
          const mE = { x: px + TILE_W * 0.25, y: py + TILE_H * 0.75 };

          ctx.fillStyle = '#36393c';
          ctx.beginPath();
          ctx.moveTo(px, py - 0.8);
          ctx.lineTo(px + TILE_W / 2 + 1, py + TILE_H / 2);
          ctx.lineTo(px, py + TILE_H + 0.8);
          ctx.lineTo(px - TILE_W / 2 - 1, py + TILE_H / 2);
          ctx.closePath();
          ctx.fill();

          // Dark muddy asphalt curb along non-road borders
          ctx.strokeStyle = 'rgba(54, 46, 38, 0.65)';
          ctx.lineWidth = 2.6;
          if (!nR) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2); ctx.stroke(); }
          if (!wR) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2); ctx.stroke(); }
          if (!eR) { ctx.beginPath(); ctx.moveTo(px + TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke(); }
          if (!sR) { ctx.beginPath(); ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke(); }

          // Subtle wet overcast sheen & tire grime
          if (hash % 3 === 0) {
            ctx.fillStyle = hash % 2 === 0 ? 'rgba(130, 144, 154, 0.08)' : 'rgba(48, 40, 32, 0.18)';
            ctx.beginPath();
            ctx.ellipse(cxT, cyT, 15, 6.5, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Asphalt crack line
          if (hash % 4 === 0) {
            ctx.strokeStyle = 'rgba(12, 14, 16, 0.5)';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(cxT - 9, cyT - 2);
            ctx.lineTo(cxT - 2, cyT + 1);
            ctx.lineTo(cxT + 6, cyT - 1);
            ctx.stroke();
          }

          // Clean faded centerline only on straight highway segments (no cluttered intersection grids)
          const countR = (nR ? 1 : 0) + (sR ? 1 : 0) + (wR ? 1 : 0) + (eR ? 1 : 0);
          if (countR <= 2) {
            ctx.strokeStyle = 'rgba(196, 186, 156, 0.42)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 6]);
            if (nR) { ctx.beginPath(); ctx.moveTo(cxT, cyT); ctx.lineTo(mN.x, mN.y); ctx.stroke(); }
            if (sR) { ctx.beginPath(); ctx.moveTo(cxT, cyT); ctx.lineTo(mS.x, mS.y); ctx.stroke(); }
            if (wR) { ctx.beginPath(); ctx.moveTo(cxT, cyT); ctx.lineTo(mW.x, mW.y); ctx.stroke(); }
            if (eR) { ctx.beginPath(); ctx.moveTo(cxT, cyT); ctx.lineTo(mE.x, mE.y); ctx.stroke(); }
            ctx.setLineDash([]);
          }
        }

        // Reinforced concrete & weathered steel bridge aligned along crossing axis
        if (t === 'bridge') {
          const ewConnected = isRoadLike(x - 1, y) || isRoadLike(x + 1, y);

          ctx.fillStyle = 'rgba(12, 16, 20, 0.45)';
          ctx.beginPath();
          ctx.moveTo(px, py + 7);
          ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2 + 7);
          ctx.lineTo(px, py + TILE_H + 7);
          ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2 + 7);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#53575b';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2);
          ctx.lineTo(px, py + TILE_H);
          ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#2d3135';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(198, 190, 168, 0.52)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          if (ewConnected) {
            ctx.moveTo(px - TILE_W * 0.25, py + TILE_H * 0.25);
            ctx.lineTo(px + TILE_W * 0.25, py + TILE_H * 0.75);
          } else {
            ctx.moveTo(px + TILE_W * 0.25, py + TILE_H * 0.25);
            ctx.lineTo(px - TILE_W * 0.25, py + TILE_H * 0.75);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = '#9aa0a6';
          ctx.lineWidth = 2.6;
          if (ewConnected) {
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px + TILE_W / 2, py + TILE_H / 2); ctx.lineTo(px, py + TILE_H); ctx.stroke();
          }
        }

        // Environmental storytelling on sparse non-spawn/non-ore perimeter tiles:
        // snowy pines, bare winter deciduous trees, and weathered European houses
        const nearSpawn = this.sim.map.spawns.some((sp) => Math.hypot(sp.x - x, sp.y - y) < 8);
        const onBaseGround = t === 'grass' || t === 'snow';
        if (!nearSpawn && this.sim.map.ore[y * width + x] === 0 && onBaseGround) {
          if (hash % 47 === 0) {
            this.drawBakedWinterHouse(ctx, px, py + TILE_H / 2, meta.theme === 'snow', hash % 2 === 0);
          } else if (hash % 23 === 0) {
            if (meta.theme === 'snow' && hash % 46 === 0) {
              this.drawBakedBareTree(ctx, px, py + TILE_H / 2);
            } else {
              this.drawBakedPineCluster(ctx, px, py + TILE_H / 2, meta.theme === 'snow');
            }
          }
        }

        // Weathered rocky ridge cliffs with soft ambient occlusion & strata
        if (t === 'rock') {
          const h = 24 + (hash % 7);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.moveTo(px + 2, py + TILE_H);
          ctx.lineTo(px + TILE_W / 2 + 8, py + TILE_H / 2 + 4);
          ctx.lineTo(px + TILE_W / 2 + 12, py + TILE_H / 2 + 12);
          ctx.lineTo(px + 6, py + TILE_H + 9);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(px, py - h);
          ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2 - h);
          ctx.lineTo(px, py + TILE_H - h);
          ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2 - h);
          ctx.closePath();
          ctx.fillStyle = pal.rockTop;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2 - h);
          ctx.lineTo(px, py + TILE_H - h);
          ctx.lineTo(px, py + TILE_H);
          ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2);
          ctx.closePath();
          ctx.fillStyle = pal.rock;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(px + TILE_W / 2, py + TILE_H / 2 - h);
          ctx.lineTo(px, py + TILE_H - h);
          ctx.lineTo(px, py + TILE_H);
          ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2);
          ctx.closePath();
          ctx.fillStyle = 'rgba(0,0,0,0.44)';
          ctx.fill();

          ctx.strokeStyle = 'rgba(255,255,255,0.1)';
          ctx.beginPath();
          ctx.moveTo(px - TILE_W / 2, py + TILE_H / 2 - h * 0.45);
          ctx.lineTo(px, py + TILE_H - h * 0.45);
          ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2 - h * 0.45);
          ctx.stroke();
        }
      }
    }
    this.bakeMinimapBase();
    this.syncOreCache();
  }

  private drawBakedPineCluster(ctx: CanvasRenderingContext2D, cx: number, cy: number, snowy: boolean) {
    const offsets = [
      [-9, -2, 1.15],
      [8, 1, 1.02],
      [0, -7, 1.32],
    ];
    for (const [ox, oy, s] of offsets) {
      const tx = cx + ox;
      const ty = cy + oy;
      ctx.fillStyle = 'rgba(10,12,14,0.34)';
      ctx.beginPath();
      ctx.ellipse(tx + 5, ty + 3, 7 * s, 3.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#31271e';
      ctx.fillRect(tx - 1.2, ty - 3 * s, 2.4, 5 * s);
      ctx.fillStyle = snowy ? '#2a3931' : '#2c3b26';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 19 * s);
      ctx.lineTo(tx + 7 * s, ty - 3 * s);
      ctx.lineTo(tx - 7 * s, ty - 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = snowy ? '#c9d0d4' : '#3d5134';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 19 * s);
      ctx.lineTo(tx + 4.2 * s, ty - 10 * s);
      ctx.lineTo(tx - 4.2 * s, ty - 10 * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawBakedBareTree(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
    ctx.fillStyle = 'rgba(10,12,14,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx + 6, cy + 2, 10, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#362e26';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 2);
    ctx.lineTo(cx, cy - 18);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9); ctx.lineTo(cx - 9, cy - 17);
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 8, cy - 18);
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx - 5, cy - 23);
    ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 5, cy - 24);
    ctx.stroke();
  }

  private drawBakedWinterHouse(ctx: CanvasRenderingContext2D, cx: number, cy: number, snowy: boolean, brick: boolean) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.28, 1.28);
    // Contact shadow
    ctx.fillStyle = 'rgba(10,12,14,0.34)';
    ctx.beginPath();
    ctx.ellipse(6, 4, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Left wall (sunlit weathered brick/plaster)
    ctx.fillStyle = brick ? '#6d4a3f' : '#858074';
    ctx.beginPath();
    ctx.moveTo(-12, -1);
    ctx.lineTo(0, 5);
    ctx.lineTo(0, -8);
    ctx.lineTo(-12, -14);
    ctx.closePath();
    ctx.fill();
    // Right wall (shaded)
    ctx.fillStyle = brick ? '#452e27' : '#524e46';
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(12, -1);
    ctx.lineTo(12, -14);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
    // Chimney
    ctx.fillStyle = '#483b35';
    ctx.fillRect(4, -22, 3.5, 8);
    // Windows
    ctx.fillStyle = '#1c2226';
    ctx.fillRect(-8, -7, 3, 3.5);
    ctx.fillRect(-4, -5, 3, 3.5);
    ctx.fillRect(4, -6, 3, 3.5);
    // Pitched roof with dirty snow drift
    ctx.fillStyle = snowy ? '#c5cbce' : '#4a433e';
    ctx.beginPath();
    ctx.moveTo(-14, -13);
    ctx.lineTo(0, -22);
    ctx.lineTo(14, -13);
    ctx.lineTo(0, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2d2a28';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  private stampCrater(wx: number, wy: number, radius: number) {
    const { px, py } = this.tileToWorldPx(wx, wy);
    const ctx = this.decalCtx;
    const grad = ctx.createRadialGradient(px, py + TILE_H / 2, 2, px, py + TILE_H / 2, radius);
    grad.addColorStop(0, 'rgba(12, 9, 7, 0.84)');
    grad.addColorStop(0.5, 'rgba(38, 30, 24, 0.48)');
    grad.addColorStop(1, 'rgba(38, 30, 24, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(px, py + TILE_H / 2);
    ctx.scale(1, 0.52);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private spawnParticle(p: Omit<Particle, 'active'>) {
    const slot = this.particles[this.particleHead];
    this.particleHead = (this.particleHead + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.kind = p.kind;
    slot.x = p.x;
    slot.y = p.y;
    slot.z = p.z;
    slot.vx = p.vx;
    slot.vy = p.vy;
    slot.vz = p.vz;
    slot.size = p.size;
    slot.maxSize = p.maxSize;
    slot.life = p.life;
    slot.maxLife = p.maxLife;
    slot.color = p.color;
  }

  private isNearCamera(px: number, py: number, margin = 220): boolean {
    const hw = this.lastViewportW / (2 * this.zoom) + margin;
    const hh = this.lastViewportH / (2 * this.zoom) + margin;
    return Math.abs(px - this.camX) <= hw && Math.abs(py - this.camY) <= hh;
  }

  processEvents(events: SimEvent[], playAudio = true) {
    for (const ev of events) {
      if (ev.type === 'explosion') {
        if (!this.revealAll && !this.isTileVisible(ev.x, ev.y)) continue;
        const { px, py } = this.tileToWorldPx(ev.x, ev.y);
        const nearCam = this.isNearCamera(px, py, 280);
        if (playAudio && nearCam && ev.weapon !== 'sell') soundEngine.playExplosion(ev.size);
        const mult = ev.size === 'nuke' ? 2.4 : ev.size === 'large' ? 1.5 : ev.size === 'medium' ? 1.0 : 0.6;
        if (nearCam) {
          this.trauma = Math.min(1, this.trauma + (ev.size === 'nuke' ? 0.65 : ev.size === 'large' ? 0.3 : 0.08));
        }

        if (ev.size !== 'small') {
          this.stampCrater(ev.x, ev.y, 20 * mult);
        }

        const ringColor =
          ev.weapon === 'prism'
            ? '#9be7ff'
            : ev.weapon === 'tesla'
              ? '#7dd3fc'
              : ev.weapon === 'railgun'
                ? '#6ee7b7'
                : ev.weapon === 'ion'
                  ? '#e879f9'
                  : '#ffd280';

        // Shockwave ring
        this.spawnParticle({
          kind: 'ring',
          x: px,
          y: py + 12,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          size: 6,
          maxSize: 58 * mult,
          life: 0.36,
          maxLife: 0.36,
          color: ringColor,
        });

        // Fireball burst
        const fireCount = Math.round(9 * mult);
        for (let i = 0; i < fireCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = Math.random() * 58 * mult;
          this.spawnParticle({
            kind: 'fire',
            x: px + (Math.random() - 0.5) * 14 * mult,
            y: py + 10 + (Math.random() - 0.5) * 8 * mult,
            z: 2 + Math.random() * 8,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.55,
            vz: 24 + Math.random() * 58 * mult,
            size: (8 + Math.random() * 10) * mult,
            maxSize: 22 * mult,
            life: 0.35 + Math.random() * 0.32,
            maxLife: 0.67,
            color:
              ev.weapon === 'ion'
                ? i % 2 === 0 ? '#f5d0fe' : '#a855f7'
                : ev.weapon === 'railgun'
                  ? i % 2 === 0 ? '#d1fae5' : '#10b981'
                  : i % 3 === 0 ? '#fff6cc' : i % 2 === 0 ? '#ff9f2e' : '#e03e1a',
          });
        }

        // Billowing smoke plume
        const smokeCount = Math.round(6 * mult);
        for (let i = 0; i < smokeCount; i++) {
          this.spawnParticle({
            kind: 'smoke',
            x: px + (Math.random() - 0.5) * 16 * mult,
            y: py + 8 + (Math.random() - 0.5) * 10 * mult,
            z: 6 + Math.random() * 10,
            vx: (Math.random() - 0.5) * 20,
            vy: (Math.random() - 0.5) * 10,
            vz: 24 + Math.random() * 34,
            size: 10 * mult,
            maxSize: 34 * mult,
            life: 0.9 + Math.random() * 0.6,
            maxLife: 1.5,
            color: i % 2 === 0 ? '#23262b' : '#3d424a',
          });
        }

        // Bouncing shrapnel debris
        const debrisCount = Math.round(6 * mult);
        for (let i = 0; i < debrisCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 40 + Math.random() * 90 * mult;
          this.spawnParticle({
            kind: 'debris',
            x: px,
            y: py + 12,
            z: 4,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.55,
            vz: 75 + Math.random() * 110 * mult,
            size: 2.5 + Math.random() * 2.5,
            maxSize: 5,
            life: 0.55 + Math.random() * 0.35,
            maxLife: 0.9,
            color: i % 2 === 0 ? '#ffd166' : '#64748b',
          });
        }
      } else if (ev.type === 'muzzle') {
        if (!this.revealAll && !this.isTileVisible(ev.x, ev.y)) continue;
        const { px, py } = this.tileToWorldPx(ev.x, ev.y);
        if (playAudio && this.isNearCamera(px, py, 160)) soundEngine.playShot(ev.weapon);
        this.spawnParticle({
          kind: 'spark',
          x: px,
          y: py + 8,
          z: 8,
          vx: Math.cos(ev.angle) * 40,
          vy: Math.sin(ev.angle) * 20,
          vz: 12,
          size: 7,
          maxSize: 12,
          life: 0.12,
          maxLife: 0.12,
          color: '#fff4b8',
        });
      } else if (ev.type === 'beam') {
        if (!this.revealAll && !this.isTileVisible(ev.x1, ev.y1) && !this.isTileVisible(ev.x2, ev.y2)) {
          continue;
        }
        const a = this.tileToWorldPx(ev.x1, ev.y1);
        const b = this.tileToWorldPx(ev.x2, ev.y2);
        if (playAudio && (this.isNearCamera(a.px, a.py, 180) || this.isNearCamera(b.px, b.py, 180))) {
          soundEngine.playShot(ev.style);
        }
        this.beams.push({
          x1: a.px,
          y1: a.py,
          x2: b.px,
          y2: b.py + 8,
          style: ev.style,
          life: ev.style === 'railgun' ? 0.34 : 0.28,
          maxLife: ev.style === 'railgun' ? 0.34 : 0.28,
        });
      } else if (ev.type === 'ore_unload') {
        if (ev.playerId === this.activePlayerId) {
          if (playAudio) soundEngine.playOreUnload();
          const { px, py } = this.tileToWorldPx(ev.x, ev.y);
          this.floats.push({
            x: px,
            y: py - 24,
            text: `+$${ev.amount}`,
            color: '#ffd86b',
            life: 1.1,
          });
        }
      } else if (ev.type === 'building_placed') {
        if (playAudio && ev.playerId === this.activePlayerId) soundEngine.playPlace();
      }
    }
  }

  updateFX(dt: number) {
    this.animTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'ring') {
        const prog = 1 - p.life / p.maxLife;
        p.size = 6 + (p.maxSize - 6) * prog;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'debris') {
        p.vz -= 280 * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz *= -0.45;
          p.vx *= 0.65;
          p.vy *= 0.65;
        }
      } else if (p.kind === 'smoke') {
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.size += (p.maxSize - p.size) * dt * 2.2;
      } else if (p.kind === 'fire') {
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }

    // Subtle rising smoke on heavily damaged buildings/vehicles visible to player
    if (Math.random() < dt * 10) {
      for (const b of this.sim.buildings) {
        if (b.hp < b.maxHp * 0.45 && this.isTileVisible(b.tx + b.size / 2, b.ty + b.size / 2) && Math.random() < 0.25) {
          const p = this.tileToWorldPx(b.tx + b.size / 2, b.ty + b.size / 2);
          this.spawnParticle({
            kind: 'smoke',
            x: p.px + (Math.random() - 0.5) * 18,
            y: p.py - 12,
            z: 8,
            vx: (Math.random() - 0.5) * 12,
            vy: -4,
            vz: 24,
            size: 6,
            maxSize: 18,
            life: 0.9,
            maxLife: 0.9,
            color: '#2b2f36',
          });
        }
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    for (let i = this.orderPulses.length - 1; i >= 0; i--) {
      this.orderPulses[i].life -= dt;
      if (this.orderPulses[i].life <= 0) this.orderPulses.splice(i, 1);
    }

    // Stamp persistent muddy twin tread tracks onto decalCanvas as ground vehicles drive
    const ctx = this.decalCtx;
    for (const u of this.sim.units) {
      const spec = UNIT_SPECS[u.type];
      if (spec.isInfantry) continue;
      // HAAVK Specter Hover-Tank floats above terrain and leaves no tread tracks
      if (u.type === 'special' && this.sim.getPlayer(u.playerId)?.config.nation === 'haavk') continue;
      const prev = this.unitLastTrack.get(u.id);
      if (!prev) {
        this.unitLastTrack.set(u.id, { x: u.x, y: u.y });
        continue;
      }
      const dist = Math.hypot(u.x - prev.x, u.y - prev.y);
      if (dist >= 0.24) {
        const a = this.tileToWorldPx(prev.x, prev.y);
        const b = this.tileToWorldPx(u.x, u.y);
        const dx = b.px - a.px;
        const dy = b.py - a.py;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const halfSpread = u.type === 'special' ? 7 : u.type === 'harvester' ? 6 : 5;
        ctx.strokeStyle = 'rgba(64, 50, 36, 0.42)';
        ctx.lineWidth = u.type === 'special' ? 3.8 : 2.8;
        ctx.setLineDash([]);
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(a.px + nx * halfSpread * side, a.py + TILE_H / 2 + ny * halfSpread * side);
          ctx.lineTo(b.px + nx * halfSpread * side, b.py + TILE_H / 2 + ny * halfSpread * side);
          ctx.stroke();
        }
        // Subtle tread-lug cleats down each rut
        ctx.strokeStyle = 'rgba(34, 26, 19, 0.42)';
        ctx.lineWidth = u.type === 'special' ? 2.4 : 1.7;
        ctx.setLineDash([2, 3]);
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(a.px + nx * halfSpread * side, a.py + TILE_H / 2 + ny * halfSpread * side);
          ctx.lineTo(b.px + nx * halfSpread * side, b.py + TILE_H / 2 + ny * halfSpread * side);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        prev.x = u.x;
        prev.y = u.y;
      }
    }
    if (this.unitLastTrack.size > this.sim.units.length + 16) {
      const alive = new Set(this.sim.units.map((u) => u.id));
      for (const id of this.unitLastTrack.keys()) {
        if (!alive.has(id)) this.unitLastTrack.delete(id);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, viewportW: number, viewportH: number) {
    this.lastViewportW = viewportW;
    this.lastViewportH = viewportH;
    this.syncFog();

    ctx.fillStyle = '#090b0d';
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Trauma-squared camera shake
    const shakeAmt = this.trauma * this.trauma * 16;
    const shakeX = (Math.random() - 0.5) * shakeAmt;
    const shakeY = (Math.random() - 0.5) * shakeAmt;

    ctx.save();
    ctx.translate(viewportW / 2 + shakeX, viewportH / 2 + shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    // 1. Viewport-clipped blit of pre-baked terrain + persistent scorch craters
    const halfW = viewportW / (2 * this.zoom) + 64;
    const halfH = viewportH / (2 * this.zoom) + 64;
    const sx = Math.max(0, Math.floor(this.camX - halfW));
    const sy = Math.max(0, Math.floor(this.camY - halfH));
    const sx2 = Math.min(this.terrainCanvas.width, Math.ceil(this.camX + halfW));
    const sy2 = Math.min(this.terrainCanvas.height, Math.ceil(this.camY + halfH));
    const sw = Math.max(1, sx2 - sx);
    const sh = Math.max(1, sy2 - sy);
    ctx.drawImage(this.terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    ctx.drawImage(this.decalCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

    // 2. Animated water shimmer glints inside viewport
    this.drawWaterRipples(ctx, sx, sy, sx2, sy2);

    // 3. Glowing clustered Gold Ore & Gems (only where explored)
    this.drawOre(ctx, sx - 48, sy - 48, sx2 + 48, sy2 + 48);

    // 4. Right-click / touch order pulse rings on terrain
    this.drawOrderPulses(ctx);

    // 5. Dashed tactical unit movement/attack path lines (selected friendly units)
    this.drawOrderLines(ctx);

    // 6. Placement footprint preview
    if (this.placementType && this.hoverTile) {
      this.drawPlacementPreview(ctx, this.placementType, this.hoverTile.tx, this.hoverTile.ty);
    }

    // 7. Viewport-culled & fog-filtered depth-sorted Buildings & Units
    const drawList: Array<{ sortY: number; kind: 'b'; ref: BuildingEntity } | { sortY: number; kind: 'u'; ref: UnitEntity }> = [];
    for (const b of this.sim.buildings) {
      const bcx = b.tx + b.size / 2;
      const bcy = b.ty + b.size / 2;
      if (!this.revealAll && b.playerId !== this.activePlayerId && this.sim.isEnemy(this.activePlayerId, b.playerId) && !this.isTileExplored(bcx, bcy)) {
        continue;
      }
      const bp = this.tileToWorldPx(bcx, bcy);
      if (bp.px < sx - 160 || bp.px > sx2 + 160 || bp.py < sy - 160 || bp.py > sy2 + 160) continue;
      drawList.push({ sortY: b.tx + b.ty + b.size, kind: 'b', ref: b });
    }
    for (const u of this.sim.units) {
      if (!this.revealAll && u.playerId !== this.activePlayerId && this.sim.isEnemy(this.activePlayerId, u.playerId) && !this.isTileVisible(u.x, u.y)) {
        continue;
      }
      const up = this.tileToWorldPx(u.x, u.y);
      if (up.px < sx - 80 || up.px > sx2 + 80 || up.py < sy - 80 || up.py > sy2 + 80) continue;
      drawList.push({ sortY: u.x + u.y + 0.4, kind: 'u', ref: u });
    }
    drawList.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawList) {
      if (item.kind === 'b') this.drawBuilding(ctx, item.ref);
      else this.drawUnit(ctx, item.ref);
    }

    // 8. Projectiles & multi-layered glowing Beams
    this.drawProjectiles(ctx);
    this.drawBeams(ctx);

    // 9. Pooled Particles (Fire / Smoke / Debris / Shockwaves)
    this.drawParticles(ctx);

    // 10. Floating ore credits text
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = '#000';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // 11. Cached quarter-res offscreen 3-State Fog of War (single bilinear-softened blit per frame!)
    if (!this.revealAll) {
      ctx.drawImage(
        this.fogCanvas,
        sx * FOG_SCALE,
        sy * FOG_SCALE,
        sw * FOG_SCALE,
        sh * FOG_SCALE,
        sx,
        sy,
        sw,
        sh
      );
    }

    ctx.restore();

    // 12. Screen-space box selection rectangle
    if (this.dragBox) {
      const x = Math.min(this.dragBox.x1, this.dragBox.x2);
      const y = Math.min(this.dragBox.y1, this.dragBox.y2);
      const w = Math.abs(this.dragBox.x2 - this.dragBox.x1);
      const h = Math.abs(this.dragBox.y2 - this.dragBox.y1);
      ctx.fillStyle = 'rgba(110, 231, 183, 0.14)';
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }
  }

  private drawWaterRipples(ctx: CanvasRenderingContext2D, minX: number, minY: number, maxX: number, maxY: number) {
    ctx.fillStyle = 'rgba(200, 242, 255, 0.22)';
    const t = this.animTime * 2.2;
    for (let i = 0; i < this.waterTiles.length; i++) {
      const wt = this.waterTiles[i];
      const { px, py } = this.tileToWorldPx(wt.x, wt.y);
      if (px < minX || px > maxX || py < minY || py > maxY) continue;
      if (!this.revealAll && !this.isTileExplored(wt.x + 0.5, wt.y + 0.5)) continue;
      const wave = Math.sin(t + wt.x * 0.7 + wt.y * 0.5);
      if (wave > 0.35) {
        const w = 8 + wave * 8;
        ctx.fillRect(px - w / 2, py + TILE_H / 2 + Math.cos(t + wt.x) * 2, w, 1.6);
      }
    }
  }

  private drawOrderPulses(ctx: CanvasRenderingContext2D) {
    for (const p of this.orderPulses) {
      const { px, py } = this.tileToWorldPx(p.x, p.y);
      const prog = 1 - p.life / p.maxLife;
      const alpha = Math.max(0, 1 - prog);
      const rad = 8 + prog * 26;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = p.kind === 'attack' ? '#f87171' : '#34d399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(px, py + TILE_H / 2, rad, rad * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawOrderLines(ctx: CanvasRenderingContext2D) {
    if (this.selectedUnitIds.size === 0) return;
    const dashOffset = -(this.animTime * 36) % 18;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = dashOffset;

    for (const u of this.sim.units) {
      if (!this.selectedUnitIds.has(u.id)) continue;
      if (!this.revealAll && u.playerId !== this.activePlayerId) continue;
      let destX: number | null = null;
      let destY: number | null = null;
      let color = '#34d399';
      let isAttack = false;

      if (u.order === 'attack' && u.targetEntityId !== null && u.targetEntityKind) {
        if (u.targetEntityKind === 'unit') {
          const tu = this.sim.units.find((e) => e.id === u.targetEntityId);
          if (tu) {
            destX = tu.x;
            destY = tu.y;
          }
        } else {
          const tb = this.sim.buildings.find((e) => e.id === u.targetEntityId);
          if (tb) {
            destX = tb.tx + tb.size / 2;
            destY = tb.ty + tb.size / 2;
          }
        }
        color = '#f87171';
        isAttack = true;
      } else if (u.order === 'capture' && u.targetEntityId !== null) {
        const tb = this.sim.buildings.find((e) => e.id === u.targetEntityId);
        if (tb) {
          destX = tb.tx + tb.size / 2;
          destY = tb.ty + tb.size / 2;
        }
        color = '#38bdf8';
      } else if ((u.order === 'move' || u.order === 'attack_move') && u.targetX !== null && u.targetY !== null) {
        destX = u.targetX;
        destY = u.targetY;
        color = u.order === 'attack_move' ? '#f87171' : '#34d399';
        isAttack = u.order === 'attack_move';
      } else if ((u.order === 'harvest' || u.order === 'return_ore') && u.targetX !== null && u.targetY !== null) {
        destX = u.targetX;
        destY = u.targetY;
        color = '#fbbf24';
      }

      if (destX === null || destY === null) continue;
      if (Math.hypot(destX - u.x, destY - u.y) < 0.45) continue;

      const a = this.tileToWorldPx(u.x, u.y);
      const b = this.tileToWorldPx(destX, destY);

      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.moveTo(a.px, a.py + TILE_H / 2 + 1);
      ctx.lineTo(b.px, b.py + TILE_H / 2 + 1);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.px, a.py + TILE_H / 2);
      ctx.lineTo(b.px, b.py + TILE_H / 2);
      ctx.stroke();

      // Endpoint diamond/crosshair marker
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      if (isAttack) {
        ctx.beginPath();
        ctx.ellipse(b.px, b.py + TILE_H / 2, 7, 3.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(b.px, b.py + TILE_H / 2 - 4);
        ctx.lineTo(b.px + 6, b.py + TILE_H / 2);
        ctx.lineTo(b.px, b.py + TILE_H / 2 + 4);
        ctx.lineTo(b.px - 6, b.py + TILE_H / 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }



  private drawOre(ctx: CanvasRenderingContext2D, minX: number, minY: number, maxX: number, maxY: number) {
    this.syncOreCache();
    const pulse = 0.88 + Math.sin(this.animTime * 3.5) * 0.12;
    for (let i = 0; i < this.oreTiles.length; i++) {
      const { x, y, val } = this.oreTiles[i];
      if (!this.revealAll && !this.isTileExplored(x + 0.5, y + 0.5)) continue;
      const { px, py } = this.tileToWorldPx(x, y);
      if (px < minX || px > maxX || py < minY || py > maxY) continue;
      const isGem = val > 1000;
      const density = isGem ? 1 : Math.min(1, val / 650);
      const r = 7 + density * 6;
      const cy = py + TILE_H / 2;

      // Dark rocky host dirt beneath mineral outcrop
      ctx.fillStyle = isGem ? 'rgba(72, 52, 92, 0.36)' : 'rgba(68, 56, 38, 0.42)';
      ctx.beginPath();
      ctx.ellipse(px, cy + 2.5, r + 5, (r + 5) * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tarnished natural gold-amber ore rock cluster (less neon-triangle)
      const offsets = isGem ? [[-5, 2, 0.7], [5, 1, 0.65], [0, -1, 0.96]] : [[-5, 2, 0.68], [4, 2, 0.66], [0, 0, 0.92]];
      for (const [ox, oy, s] of offsets) {
        const cr = r * s;
        ctx.fillStyle = isGem ? `rgba(148, 92, 204, ${0.92 * pulse})` : `rgba(204, 150, 42, ${0.94 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(px + ox - cr * 0.25, cy + oy - cr * 1.05);
        ctx.lineTo(px + ox + cr * 0.45, cy + oy - cr * 0.65);
        ctx.lineTo(px + ox + cr * 0.85, cy + oy + cr * 0.05);
        ctx.lineTo(px + ox + cr * 0.1, cy + oy + cr * 0.46);
        ctx.lineTo(px + ox - cr * 0.82, cy + oy + cr * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isGem ? '#4c1d95' : '#5f3b14';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      ctx.fillStyle = isGem ? '#e9d5ff' : '#edd58e';
      ctx.beginPath();
      ctx.arc(px - 2.5, cy - 3.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPlacementPreview(ctx: CanvasRenderingContext2D, type: BuildingType, tx: number, ty: number) {
    const spec = BUILDING_SPECS[type];
    const ok = this.sim.canPlaceBuilding(this.activePlayerId, type, tx, ty);
    for (let dy = 0; dy < spec.size; dy++) {
      for (let dx = 0; dx < spec.size; dx++) {
        const { px, py } = this.tileToWorldPx(tx + dx, ty + dy);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + TILE_W / 2, py + TILE_H / 2);
        ctx.lineTo(px, py + TILE_H);
        ctx.lineTo(px - TILE_W / 2, py + TILE_H / 2);
        ctx.closePath();
        ctx.fillStyle = ok ? 'rgba(52, 211, 153, 0.36)' : 'rgba(248, 113, 113, 0.42)';
        ctx.strokeStyle = ok ? '#34d399' : '#f87171';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: BuildingEntity) {
    const ps = this.sim.getPlayer(b.playerId);
    const color = ps?.config.color ?? '#888';
    const nation = ps?.config.nation ?? 'alliance';
    const accent = NATIONS[nation].accent;
    const isSel = this.selectedBuildingId === b.id;
    const size = b.size;
    const top = this.tileToWorldPx(b.tx, b.ty);
    const right = this.tileToWorldPx(b.tx + size, b.ty);
    const bottom = this.tileToWorldPx(b.tx + size, b.ty + size);
    const left = this.tileToWorldPx(b.tx, b.ty + size);
    const cx = (left.px + right.px) / 2;
    const cy = (top.py + bottom.py) / 2;

    // Directional ambient drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.moveTo(top.px + 10, top.py + 5);
    ctx.lineTo(right.px + 14, right.py + 7);
    ctx.lineTo(bottom.px + 10, bottom.py + 9);
    ctx.lineTo(left.px + 4, left.py + 5);
    ctx.closePath();
    ctx.fill();

    // Concrete foundation pad with bevel border
    ctx.beginPath();
    ctx.moveTo(top.px, top.py);
    ctx.lineTo(right.px, right.py);
    ctx.lineTo(bottom.px, bottom.py);
    ctx.lineTo(left.px, left.py);
    ctx.closePath();
    ctx.fillStyle = '#4e555e';
    ctx.fill();
    ctx.strokeStyle = isSel ? '#6ee7b7' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = isSel ? 2.8 : 1.2;
    ctx.stroke();

    const heightBase =
      b.type === 'cy'
        ? 44
        : b.type === 'factory'
          ? 36
          : b.type === 'refinery'
            ? 34
            : b.type === 'tech'
              ? 42
              : b.type === 'radar'
                ? 36
                : b.type === 'turret'
                  ? 26
                  : 26;
    const h = heightBase * b.constructAnim;

    const inset = 0.14;
    const iTop = this.tileToWorldPx(b.tx + inset, b.ty + inset);
    const iRight = this.tileToWorldPx(b.tx + size - inset, b.ty + inset);
    const iBottom = this.tileToWorldPx(b.tx + size - inset, b.ty + size - inset);
    const iLeft = this.tileToWorldPx(b.tx + inset, b.ty + size - inset);

    const flash = b.hitFlash > 0;
    // Left wall (weathered overcast concrete)
    ctx.beginPath();
    ctx.moveTo(iLeft.px, iLeft.py - h);
    ctx.lineTo(iBottom.px, iBottom.py - h);
    ctx.lineTo(iBottom.px, iBottom.py);
    ctx.lineTo(iLeft.px, iLeft.py);
    ctx.closePath();
    if (flash) {
      ctx.fillStyle = '#fff';
    } else {
      const lg = ctx.createLinearGradient(iLeft.px, iLeft.py - h, iBottom.px, iBottom.py);
      lg.addColorStop(0, '#a3a7a3');
      lg.addColorStop(0.65, '#7e837e');
      lg.addColorStop(1, '#5d625e');
      ctx.fillStyle = lg;
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Right wall (cool overcast shaded concrete)
    ctx.beginPath();
    ctx.moveTo(iRight.px, iRight.py - h);
    ctx.lineTo(iBottom.px, iBottom.py - h);
    ctx.lineTo(iBottom.px, iBottom.py);
    ctx.lineTo(iRight.px, iRight.py);
    ctx.closePath();
    if (flash) {
      ctx.fillStyle = '#fff';
    } else {
      const rg = ctx.createLinearGradient(iBottom.px, iBottom.py - h, iRight.px, iRight.py);
      rg.addColorStop(0, '#535753');
      rg.addColorStop(1, '#2f3230');
      ctx.fillStyle = rg;
    }
    ctx.fill();
    ctx.stroke();

    // Industrial horizontal armor seam & windows on side walls
    if (!flash && h > 16) {
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.moveTo(iLeft.px, iLeft.py - h * 0.45);
      ctx.lineTo(iBottom.px, iBottom.py - h * 0.45);
      ctx.lineTo(iRight.px, iRight.py - h * 0.45);
      ctx.stroke();
    }

    // Concrete roof deck base
    ctx.beginPath();
    ctx.moveTo(iTop.px, iTop.py - h);
    ctx.lineTo(iRight.px, iRight.py - h);
    ctx.lineTo(iBottom.px, iBottom.py - h);
    ctx.lineTo(iLeft.px, iLeft.py - h);
    ctx.closePath();
    ctx.fillStyle = flash ? '#fff' : '#585c58';
    ctx.fill();

    // Inner faction-colored armored roof plating
    const rInset = 0.28;
    const rTop = this.tileToWorldPx(b.tx + rInset, b.ty + rInset);
    const rRight = this.tileToWorldPx(b.tx + size - rInset, b.ty + rInset);
    const rBottom = this.tileToWorldPx(b.tx + size - rInset, b.ty + size - rInset);
    const rLeft = this.tileToWorldPx(b.tx + rInset, b.ty + size - rInset);
    ctx.beginPath();
    ctx.moveTo(rTop.px, rTop.py - h);
    ctx.lineTo(rRight.px, rRight.py - h);
    ctx.lineTo(rBottom.px, rBottom.py - h);
    ctx.lineTo(rLeft.px, rLeft.py - h);
    ctx.closePath();
    ctx.fillStyle = flash ? '#fff' : color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Metallic roof panel seam
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo((rTop.px + rLeft.px) / 2, (rTop.py + rLeft.py) / 2 - h);
    ctx.lineTo((rRight.px + rBottom.px) / 2, (rRight.py + rBottom.py) / 2 - h);
    ctx.stroke();

    // Realistic modern concrete & steel military structures (no neon glow)
    // Perimeter sandbag barricade rows on command/combat structures
    if (b.type === 'cy' || b.type === 'barracks' || b.type === 'turret') {
      ctx.fillStyle = '#8b7d65';
      ctx.strokeStyle = '#3b3428';
      ctx.lineWidth = 0.7;
      const bagPts =
        b.type === 'cy'
          ? [
              [bottom.px - 20, bottom.py - 8],
              [bottom.px - 10, bottom.py - 3],
              [bottom.px + 2, bottom.py - 3],
              [bottom.px + 12, bottom.py - 8],
              [left.px + 8, left.py + 1],
              [right.px - 18, right.py + 1],
            ]
          : [[bottom.px - 9, bottom.py - 3], [bottom.px + 1, bottom.py - 3]];
      for (const [bx, by] of bagPts) {
        ctx.beginPath();
        ctx.roundRect(bx, by, 10, 4.2, 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (b.type === 'power') {
      // Twin diesel generator stacks & cooling vents
      for (const ox of [-12, 11]) {
        ctx.fillStyle = '#3b4045';
        ctx.fillRect(cx + ox - 6, cy - h - 14, 12, 13);
        ctx.strokeStyle = '#222629';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + ox - 6, cy - h - 14, 12, 13);
        ctx.fillStyle = '#7c5d3a';
        ctx.fillRect(cx + ox - 4, cy - h - 12, 8, 3);
      }
      ctx.fillStyle = '#d4a24e';
      ctx.beginPath();
      ctx.arc(cx, cy - h - 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'cy') {
      // Hardened concrete command bunker + weathered yellow gantry crane + helipad + roof HVAC vents
      ctx.fillStyle = '#353a3e';
      ctx.beginPath();
      ctx.ellipse(cx - 17, cy - h - 1, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(202, 194, 168, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Subtle painted "H" on helipad
      ctx.strokeStyle = 'rgba(218, 210, 186, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 21, cy - h - 3.5); ctx.lineTo(cx - 21, cy - h + 1.5);
      ctx.moveTo(cx - 13, cy - h - 3.5); ctx.lineTo(cx - 13, cy - h + 1.5);
      ctx.moveTo(cx - 21, cy - h - 1); ctx.lineTo(cx - 13, cy - h - 1);
      ctx.stroke();

      // Roof HVAC / blast hatches
      ctx.fillStyle = '#3c4044';
      ctx.fillRect(cx - 6, cy - h + 11, 11, 5.5);
      ctx.fillRect(cx + 9, cy - h + 6, 9, 5);
      ctx.strokeStyle = '#25282b';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx - 6, cy - h + 11, 11, 5.5);
      ctx.strokeRect(cx + 9, cy - h + 6, 9, 5);

      // Armored HQ superstructure with radio mast
      ctx.fillStyle = '#484d52';
      ctx.fillRect(cx + 4, cy - h - 19, 24, 17);
      ctx.strokeStyle = '#24282b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx + 4, cy - h - 19, 24, 17);
      ctx.fillStyle = '#22272c';
      ctx.fillRect(cx + 7, cy - h - 15, 18, 4.5);
      ctx.strokeStyle = '#b4bcc2';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + 22, cy - h - 19);
      ctx.lineTo(cx + 22, cy - h - 35);
      ctx.stroke();
      // Small secondary comms whip antenna
      ctx.strokeStyle = '#8b9399';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + 9, cy - h - 19);
      ctx.lineTo(cx + 9, cy - h - 29);
      ctx.stroke();
      const beaconOn = Math.sin(this.animTime * 4.5) > 0;
      ctx.fillStyle = beaconOn ? '#d97706' : '#573610';
      ctx.beginPath();
      ctx.arc(cx + 22, cy - h - 35, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Weathered industrial crane gantry
      ctx.strokeStyle = '#9f7b2c';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy - h + 3);
      ctx.lineTo(cx + 15, cy - h - 30);
      ctx.stroke();
      ctx.strokeStyle = '#1f2326';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + 15, cy - h - 30);
      ctx.lineTo(cx + 15, cy - h - 12);
      ctx.stroke();

      // Corrugated steel bay door with muted ochre-black hazard framing
      const doorH = 22 * b.constructAnim;
      const doorLx = iLeft.px + (iBottom.px - iLeft.px) * 0.24;
      const doorLy = iLeft.py + (iBottom.py - iLeft.py) * 0.24;
      const doorRx = iLeft.px + (iBottom.px - iLeft.px) * 0.72;
      const doorRy = iLeft.py + (iBottom.py - iLeft.py) * 0.72;
      ctx.fillStyle = '#171b1f';
      ctx.beginPath();
      ctx.moveTo(doorLx, doorLy);
      ctx.lineTo(doorRx, doorRy);
      ctx.lineTo(doorRx, doorRy - doorH);
      ctx.lineTo(doorLx, doorLy - doorH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#967c3e';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Subtle horizontal shutter ribs
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 0.8;
      for (let s = 0.25; s < 0.9; s += 0.22) {
        ctx.beginPath();
        ctx.moveTo(doorLx, doorLy - doorH * s);
        ctx.lineTo(doorRx, doorRy - doorH * s);
        ctx.stroke();
      }
    } else if (b.type === 'refinery') {
      // Rusted cylindrical diesel fuel tanks + mineral chute + brick-iron smokestack
      ctx.fillStyle = '#7c6340';
      ctx.fillRect(cx - 20, cy - h - 16, 17, 15);
      ctx.strokeStyle = '#3d3326';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 20, cy - h - 16, 17, 15);
      // Cylindrical fuel silo
      ctx.fillStyle = '#68645c';
      ctx.beginPath();
      ctx.ellipse(cx + 12, cy - h - 16, 7.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx + 4.5, cy - h - 16, 15, 16);
      ctx.fillStyle = '#8b4d38';
      ctx.fillRect(cx + 4.5, cy - h - 10, 15, 3);
      // Tall smokestack
      ctx.fillStyle = '#2d3135';
      ctx.fillRect(cx + 2, cy - h - 28, 6, 20);
    } else if (b.type === 'barracks') {
      // Camo-tarped roof hatch & muted company pennant
      ctx.fillStyle = '#474f42';
      ctx.fillRect(cx - 14, cy - h - 8, 24, 9);
      ctx.strokeStyle = '#2a2f27';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 14, cy - h - 8, 24, 9);
      ctx.strokeStyle = '#bfc5c9';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + 14, cy - h);
      ctx.lineTo(cx + 14, cy - h - 20);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx + 14, cy - h - 20);
      ctx.lineTo(cx + 24, cy - h - 16);
      ctx.lineTo(cx + 14, cy - h - 13);
      ctx.closePath();
      ctx.fill();
    } else if (b.type === 'factory') {
      // Corrugated steel armored vehicle bay & roof AC ducts
      const doorH = 20 * b.constructAnim;
      const doorLx = iLeft.px + (iBottom.px - iLeft.px) * 0.18;
      const doorLy = iLeft.py + (iBottom.py - iLeft.py) * 0.18;
      const doorRx = iLeft.px + (iBottom.px - iLeft.px) * 0.8;
      const doorRy = iLeft.py + (iBottom.py - iLeft.py) * 0.8;
      ctx.fillStyle = '#181c20';
      ctx.beginPath();
      ctx.moveTo(doorLx, doorLy);
      ctx.lineTo(doorRx, doorRy);
      ctx.lineTo(doorRx, doorRy - doorH);
      ctx.lineTo(doorLx, doorLy - doorH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6c7075';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#3d4145';
      ctx.fillRect(cx - 15, cy - h - 7, 11, 6);
      ctx.fillRect(cx + 2, cy - h - 7, 11, 6);
    } else if (b.type === 'radar') {
      const ang = this.animTime * 1.9;
      ctx.strokeStyle = '#9aa0a6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - h);
      ctx.lineTo(cx, cy - h - 18);
      ctx.lineTo(cx + 5, cy - h);
      ctx.stroke();
      ctx.strokeStyle = '#cfd4d8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy - h - 18, 12, ang, ang + Math.PI * 0.9);
      ctx.stroke();
      ctx.fillStyle = '#3d4145';
      ctx.beginPath();
      ctx.arc(cx, cy - h - 18, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'tech') {
      // Hardened satellite command center with twin parabolic dishes
      ctx.fillStyle = '#3c4146';
      ctx.fillRect(cx - 14, cy - h - 12, 28, 12);
      ctx.strokeStyle = '#24272a';
      ctx.strokeRect(cx - 14, cy - h - 12, 28, 12);
      ctx.strokeStyle = '#cfd4d8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx - 6, cy - h - 16, 7, 0.2, Math.PI * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 7, cy - h - 18, 8, -0.3, Math.PI * 0.75);
      ctx.stroke();
    } else if (b.type === 'turret') {
      // Hardened concrete pillbox bunker + rotating steel cannon
      const dx = Math.cos(b.turretAngle);
      const dy = Math.sin(b.turretAngle) * 0.5;
      ctx.fillStyle = '#4f5255';
      ctx.beginPath();
      ctx.ellipse(cx, cy - h - 6, 11, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#292b2d';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy - h - 9, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2326';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h - 9);
      ctx.lineTo(cx + dx * 18, cy - h - 9 + dy * 18);
      ctx.stroke();
    } else if (b.type === 'repair') {
      ctx.fillStyle = '#bfc5c9';
      ctx.fillRect(cx - 3, cy - h - 9, 6, 16);
      ctx.fillRect(cx - 9, cy - h - 4, 18, 6);
      ctx.fillStyle = '#4f6b47';
      ctx.fillRect(cx - 2, cy - h - 8, 4, 14);
      ctx.fillRect(cx - 8, cy - h - 3, 16, 4);
    }

    // Health bar when damaged or selected
    if (b.hp < b.maxHp || isSel) {
      this.drawHealthBar(ctx, cx, cy - h - 30, size * 22, b.hp / b.maxHp);
    }
  }

  private drawUnit(ctx: CanvasRenderingContext2D, u: UnitEntity) {
    const spec = UNIT_SPECS[u.type];
    const ps = this.sim.getPlayer(u.playerId);
    const color = ps?.config.color ?? '#888';
    const nation = ps?.config.nation ?? 'alliance';
    const accent = NATIONS[nation].accent;
    const isSel = this.selectedUnitIds.has(u.id);
    const { px, py } = this.tileToWorldPx(u.x, u.y);
    const isHover = u.type === 'special' && nation === 'haavk';
    const hoverLift = isHover ? 6 + Math.sin(this.animTime * 5 + u.id) * 2.2 : 0;
    const uy = py + TILE_H / 2 - hoverLift;
    const shadowY = py + TILE_H / 2 + 3;
    const flash = u.hitFlash > 0;

    // Selection ring
    if (isSel) {
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, shadowY - 1, spec.isInfantry ? 10 : 19, spec.isInfantry ? 5 : 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground contact shadow (muted dark tread shadow — no neon glow)
    ctx.fillStyle = isHover ? 'rgba(20, 18, 28, 0.36)' : 'rgba(10, 12, 14, 0.42)';
    ctx.beginPath();
    ctx.ellipse(px, shadowY, spec.isInfantry ? 6 : 16, spec.isInfantry ? 3 : 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (spec.isInfantry) {
      const bob = Math.sin(u.walkPhase) * 2;
      ctx.fillStyle = flash ? '#fff' : color;
      ctx.beginPath();
      ctx.roundRect(px - 4.5, uy - 12 + bob, 9, 12, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = flash ? '#fff' : u.type === 'shock' ? accent : '#f1d1b5';
      ctx.beginPath();
      ctx.arc(px, uy - 15 + bob, 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (u.type === 'rocket') {
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(px - 1, uy - 9 + bob);
        ctx.lineTo(px + 10, uy - 13 + bob);
        ctx.stroke();
      } else if (u.type === 'rifle') {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + 1, uy - 7 + bob);
        ctx.lineTo(px + 8, uy - 8 + bob);
        ctx.stroke();
      }
    } else {
      const scale = u.type === 'special' ? 1.38 : u.type === 'mbt' || u.type === 'harvester' ? 1.14 : 1;
      const w = 13 * scale;
      const h = 8 * scale;
      const recoilOff = u.recoil * 3;
      const dx = Math.cos(u.turretAngle);
      const dy = Math.sin(u.turretAngle) * 0.5;

      // Tracks / hover skirt with depth bevel
      ctx.fillStyle = isHover ? '#2e1065' : '#141920';
      ctx.beginPath();
      ctx.ellipse(px, uy + 1, w + 2.5, h + 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!isHover) {
        // Track tread notches
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px - w + 2, uy + 3);
        ctx.lineTo(px + w - 2, uy + 3);
        ctx.stroke();
      }

      // Armored sloped hull with directional metallic highlight
      const hg = ctx.createLinearGradient(px - w, uy - h - 5, px + w, uy + 2);
      if (flash) {
        hg.addColorStop(0, '#fff');
        hg.addColorStop(1, '#fff');
      } else {
        hg.addColorStop(0, color);
        hg.addColorStop(0.55, color);
        hg.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(px - w, uy - h - 5, w * 2, h + 6, isHover ? 6 : 3);
      ctx.fill();
      ctx.strokeStyle = isHover ? accent : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = isHover ? 1.6 : 0.9;
      ctx.stroke();

      // Glacis bevel stripe
      if (!flash) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(px - w + 3, uy - h - 4, w * 1.4, 2);
      }

      if (u.type === 'harvester' && u.oreLoad > 0) {
        const fillW = (u.oreLoad / 450) * (w * 1.4);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(px - w * 0.7, uy - h - 7, fillW, 6);
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(px - w * 0.7, uy - h - 7, w * 1.4, 6);
      } else if (u.type !== 'mcv') {
        // Turret dome with specular rim
        const tx = px - dx * recoilOff;
        const ty = uy - h - 6 - dy * recoilOff;
        ctx.fillStyle = flash ? '#fff' : accent;
        ctx.beginPath();
        ctx.arc(tx, ty, 5.8 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.65)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        if (!flash) {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.arc(tx - 1.5, ty - 1.8, 2 * scale, 0, Math.PI * 2);
          ctx.fill();
        }

        // Twin barrels for Mammoth, Shogun, G.T.I Railgun Titan, HAAVK Specter
        const isTwin = u.type === 'special' && nation !== 'alliance';
        const barrelLen = nation === 'gti' && u.type === 'special' ? 23 * scale : 17 * scale;
        ctx.strokeStyle = u.type === 'special' && nation === 'gti' ? '#d1fae5' : '#0f172a';
        ctx.lineWidth = u.type === 'special' ? 3.2 : 2.6;
        if (isTwin) {
          const perpX = -dy * 4;
          const perpY = dx * 2;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(tx + perpX * side, ty + perpY * side);
            ctx.lineTo(tx + perpX * side + dx * barrelLen, ty + perpY * side + dy * barrelLen);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + dx * barrelLen, ty + dy * barrelLen);
          ctx.stroke();
        }
      }
    }

    // Veterancy chevrons
    if (u.veterancy > 0) {
      ctx.fillStyle = u.veterancy === 2 ? '#fde047' : '#cbd5e1';
      ctx.fillRect(px - 3, uy - 24, 6, 3);
    }

    if (u.hp < u.maxHp || isSel) {
      this.drawHealthBar(ctx, px, uy - (spec.isInfantry ? 22 : 25), spec.isInfantry ? 18 : 30, u.hp / u.maxHp);
    }
  }

  private drawHealthBar(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number, ratio: number) {
    const r = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(cx - w / 2, y, w, 4.5);
    ctx.fillStyle = r > 0.55 ? '#34d399' : r > 0.25 ? '#fbbf24' : '#ef4444';
    ctx.fillRect(cx - w / 2 + 1, y + 1, Math.max(0, (w - 2) * r), 2.5);
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D) {
    for (const p of this.sim.projectiles) {
      if (!this.revealAll && !this.isTileVisible(p.x, p.y)) continue;
      const { px, py } = this.tileToWorldPx(p.x, p.y);
      const y = py + TILE_H / 2 - p.z * 28;
      if (p.weapon === 'shogun') {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(px, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(px, y, 9.5, 0, Math.PI * 2);
        ctx.globalAlpha = 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.weapon === 'artillery' || p.weapon === 'rocket') {
        ctx.fillStyle = '#ff9f43';
        ctx.beginPath();
        ctx.arc(px, y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fff5c2';
        ctx.beginPath();
        ctx.arc(px, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D) {
    for (const b of this.beams) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (b.style === 'prism') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 7 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else if (b.style === 'railgun') {
        // Piercing emerald kinetic rail beam with shock halo
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 8 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (b.style === 'ion') {
        // Electric violet-magenta HAAVK ion disruptor lance
        ctx.strokeStyle = '#c026d3';
        ctx.lineWidth = 8 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.strokeStyle = '#fdf4ff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (b.style === 'plasma') {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 6 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Jagged Tesla lightning arc
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        const segs = 6;
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          ctx.lineTo(
            b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 18,
            b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 14
          );
        }
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.kind === 'smoke' ? alpha * 0.65 : alpha;

      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * alpha + 1;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  renderMinimap(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const map = this.sim.map;
    const sx = w / map.width;
    const sy = h / map.height;
    ctx.drawImage(this.minimapBaseCanvas, 0, 0, w, h);

    // Draw cached ore dots (only explored)
    for (let i = 0; i < this.oreTiles.length; i++) {
      const ot = this.oreTiles[i];
      if (!this.revealAll && !this.isTileExplored(ot.x + 0.5, ot.y + 0.5)) continue;
      ctx.fillStyle = ot.val > 1000 ? '#d8b4fe' : '#facc15';
      ctx.fillRect(ot.x * sx, ot.y * sy, Math.max(2, sx + 0.4), Math.max(2, sy + 0.4));
    }

    for (const b of this.sim.buildings) {
      const bcx = b.tx + b.size / 2;
      const bcy = b.ty + b.size / 2;
      if (!this.revealAll && b.playerId !== this.activePlayerId && this.sim.isEnemy(this.activePlayerId, b.playerId) && !this.isTileExplored(bcx, bcy)) {
        continue;
      }
      ctx.fillStyle = this.sim.getPlayer(b.playerId)?.config.color ?? '#fff';
      ctx.fillRect(b.tx * sx, b.ty * sy, Math.max(4, b.size * sx), Math.max(4, b.size * sy));
    }
    for (const u of this.sim.units) {
      if (!this.revealAll && u.playerId !== this.activePlayerId && this.sim.isEnemy(this.activePlayerId, u.playerId) && !this.isTileVisible(u.x, u.y)) {
        continue;
      }
      ctx.fillStyle = this.sim.getPlayer(u.playerId)?.config.color ?? '#fff';
      ctx.fillRect(u.x * sx - 1.5, u.y * sy - 1.5, 3, 3);
    }

    // Cached Fog of War overlay on radar minimap (1 draw call)
    if (!this.revealAll) {
      ctx.drawImage(this.minimapFogCanvas, 0, 0, w, h);
    }

    // Current camera viewport box scaled by zoom & viewport size
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 1.2;
    const cx = Math.max(0, Math.min(w, (((this.camX - this.originX) / (TILE_W / 2) + (this.camY - this.originY) / (TILE_H / 2)) / 2) * sx));
    const cy = Math.max(0, Math.min(h, (((this.camY - this.originY) / (TILE_H / 2) - (this.camX - this.originX) / (TILE_W / 2)) / 2) * sy));
    const spanW = Math.max(12, Math.min(w, (this.lastViewportW / this.zoom / TILE_W) * sx * 1.15));
    const spanH = Math.max(8, Math.min(h, (this.lastViewportH / this.zoom / TILE_H) * sy * 0.6));
    ctx.strokeRect(
      Math.max(1, Math.min(w - spanW - 1, cx - spanW / 2)),
      Math.max(1, Math.min(h - spanH - 1, cy - spanH / 2)),
      spanW,
      spanH
    );
  }
}
