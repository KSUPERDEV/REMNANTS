import { generateMap, isBuildableTerrain, isWalkableTerrain } from './maps';
import { createRng } from './ranking';
import {
  BUILDING_SPECS,
  SIM_DT,
  UNIT_SPECS,
  type BuildingEntity,
  type BuildingType,
  type EntityKind,
  type GameCommand,
  type GameMode,
  type MapData,
  type MapId,
  type PlayerConfig,
  type PlayerState,
  type ProjectileEntity,
  type RecordedCommand,
  type ReplayData,
  type SimEvent,
  type UnitEntity,
  type UnitType,
} from './types';

export interface SimulationOptions {
  mapId: MapId;
  mode: GameMode;
  seed: number;
  players: PlayerConfig[];
  startingCredits?: number;
  recordReplay?: boolean;
  replayCommands?: RecordedCommand[];
}

export class RemnantsSimulation {
  readonly mapId: MapId;
  readonly mode: GameMode;
  readonly seed: number;
  readonly map: MapData;
  private rng: () => number;

  tick = 0;
  nextEntityId = 1;
  players: PlayerState[] = [];
  buildings: BuildingEntity[] = [];
  units: UnitEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  events: SimEvent[] = [];
  recordedCommands: RecordedCommand[] = [];
  readonly recordReplay: boolean;
  private pendingReplayCommands: RecordedCommand[] = [];
  private replayCursor = 0;
  winnerPlayerId: number | null = null;
  winnerTeam: number | null = null;
  gameOver = false;
  hitstopTimer = 0;
  private processedIds = new Set<string>();

  constructor(opts: SimulationOptions) {
    this.mapId = opts.mapId;
    this.mode = opts.mode;
    this.seed = opts.seed;
    this.rng = createRng(opts.seed);
    this.map = generateMap(opts.mapId);
    this.recordReplay = opts.recordReplay ?? true;
    if (opts.replayCommands) {
      this.pendingReplayCommands = [...opts.replayCommands].sort((a, b) => a.tick - b.tick);
    }

    const startCredits = opts.startingCredits ?? 5000;
    for (let i = 0; i < opts.players.length; i++) {
      const cfg = opts.players[i];
      const ps: PlayerState = {
        config: { ...cfg },
        credits: startCredits,
        powerProduced: 0,
        powerUsed: 0,
        defeated: false,
        oreHarvested: 0,
        unitsDestroyed: 0,
        buildingsDestroyed: 0,
        unitsTrained: 0,
        buildQueues: {
          structures: null,
          defense: null,
          infantry: [],
          vehicles: [],
        },
        readyBuilding: null,
        rallyPoint: null,
        aiNextThinkTick: 30 + i * 7,
        aiAttackTick: 480 + i * 40,
      };
      this.players.push(ps);
      this.spawnStarterBase(ps);
    }
    this.recomputePower();
  }

  private spawnStarterBase(ps: PlayerState) {
    const spawn = this.map.spawns[ps.config.spawnIndex % this.map.spawns.length];
    const cx = spawn.x - 1;
    const cy = spawn.y - 1;
    this.createBuilding(ps.config.id, 'cy', cx, cy, true);

    // Starter tactical escort so combat/scouting is immediate
    const mid = this.map.width / 2;
    const dirX = spawn.x < mid ? 1 : -1;
    const dirY = spawn.y < mid ? 1 : -1;
    const baseFrontX = spawn.x + dirX * 3.1;
    const baseFrontY = spawn.y + dirY * 2.1;

    this.createUnit(ps.config.id, 'rifle', baseFrontX, baseFrontY);
    this.createUnit(ps.config.id, 'rifle', baseFrontX + dirX * 0.8, baseFrontY - dirY * 0.4);
    this.createUnit(ps.config.id, 'light_tank', baseFrontX + dirX * 1.4, baseFrontY + dirY * 0.9);
    const harvDock = this.findWalkableAroundBuilding(cx, cy, 3, spawn.x + dirX * 2.5, spawn.y - dirY * 1.4);
    const harv = this.createUnit(ps.config.id, 'harvester', harvDock.x, harvDock.y);
    harv.order = 'harvest';
    ps.rallyPoint = { x: spawn.x + dirX * 5.2, y: spawn.y + dirY * 4.2 };
  }

  private createBuilding(
    playerId: number,
    type: BuildingType,
    tx: number,
    ty: number,
    instant = false
  ): BuildingEntity {
    const spec = BUILDING_SPECS[type];
    const b: BuildingEntity = {
      id: this.nextEntityId++,
      playerId,
      type,
      tx,
      ty,
      size: spec.size,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      turretAngle: 0,
      fireCooldown: 0,
      hitFlash: 0,
      constructAnim: instant ? 1 : 0,
      repairing: false,
    };
    this.buildings.push(b);
    return b;
  }

  private createUnit(playerId: number, type: UnitType, x: number, y: number): UnitEntity {
    const spec = UNIT_SPECS[type];
    const ps = this.getPlayer(playerId);
    let maxHp = spec.maxHp;
    if (type === 'special' && ps?.config.nation === 'iron') {
      maxHp = 1280; // Mammoth heavy armor
    } else if (type === 'special' && ps?.config.nation === 'gti') {
      maxHp = 1080; // Railgun Titan armored mech
    } else if (type === 'special' && ps?.config.nation === 'haavk') {
      maxHp = 860; // Specter agile hover-tank
    }
    const u: UnitEntity = {
      id: this.nextEntityId++,
      playerId,
      type,
      x: Math.max(0.8, Math.min(this.map.width - 0.8, x)),
      y: Math.max(0.8, Math.min(this.map.height - 0.8, y)),
      vx: 0,
      vy: 0,
      angle: 0,
      turretAngle: 0,
      hp: maxHp,
      maxHp,
      targetX: null,
      targetY: null,
      targetEntityId: null,
      targetEntityKind: null,
      order: 'idle',
      fireCooldown: 0,
      oreLoad: 0,
      harvestTimer: 0,
      kills: 0,
      veterancy: 0,
      hitFlash: 0,
      recoil: 0,
      walkPhase: this.rng() * Math.PI * 2,
      stunTicks: 0,
    };
    this.units.push(u);
    if (ps) ps.unitsTrained += 1;
    return u;
  }

  getPlayer(playerId: number): PlayerState | undefined {
    return this.players.find((p) => p.config.id === playerId);
  }

  isEnemy(p1: number, p2: number): boolean {
    if (p1 === p2) return false;
    const a = this.getPlayer(p1);
    const b = this.getPlayer(p2);
    if (!a || !b) return false;
    return a.config.team !== b.config.team;
  }

  hasBuilding(playerId: number, type: BuildingType): boolean {
    return this.buildings.some((b) => b.playerId === playerId && b.type === type && b.hp > 0);
  }

  canBuildBuilding(playerId: number, type: BuildingType): boolean {
    const ps = this.getPlayer(playerId);
    if (!ps || ps.defeated) return false;
    const spec = BUILDING_SPECS[type];
    if (ps.credits < spec.cost) return false;
    for (const req of spec.requires) {
      if (!this.hasBuilding(playerId, req)) return false;
    }
    const queue = ps.buildQueues[spec.category];
    if (queue) return false;
    if (ps.readyBuilding !== null && BUILDING_SPECS[ps.readyBuilding].category === spec.category) {
      return false;
    }
    return true;
  }

  canTrainUnit(playerId: number, type: UnitType): boolean {
    const ps = this.getPlayer(playerId);
    if (!ps || ps.defeated) return false;
    const spec = UNIT_SPECS[type];
    if (ps.credits < spec.cost) return false;
    for (const req of spec.requires) {
      if (!this.hasBuilding(playerId, req)) return false;
    }
    const totalOwned = this.units.filter((u) => u.playerId === playerId).length;
    return totalOwned < 85;
  }

  canPlaceBuilding(playerId: number, type: BuildingType, tx: number, ty: number): boolean {
    if (!Number.isInteger(tx) || !Number.isInteger(ty)) return false;
    const spec = BUILDING_SPECS[type];
    const size = spec.size;
    if (tx < 0 || ty < 0 || tx + size > this.map.width || ty + size > this.map.height) {
      return false;
    }

    // Must be within build radius (8.5 tiles) of any friendly building
    let nearFriendly = false;
    const cx = tx + size / 2;
    const cy = ty + size / 2;
    for (const b of this.buildings) {
      if (b.playerId !== playerId || b.hp <= 0) continue;
      const bcx = b.tx + b.size / 2;
      const bcy = b.ty + b.size / 2;
      if (Math.hypot(cx - bcx, cy - bcy) <= 9.5) {
        nearFriendly = true;
        break;
      }
    }
    if (!nearFriendly) return false;

    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const idx = (ty + dy) * this.map.width + (tx + dx);
        if (!isBuildableTerrain(this.map.terrain[idx])) return false;
      }
    }

    // Check overlap with existing buildings
    for (const b of this.buildings) {
      if (
        tx < b.tx + b.size &&
        tx + size > b.tx &&
        ty < b.ty + b.size &&
        ty + size > b.ty
      ) {
        return false;
      }
    }
    return true;
  }

  private isTileBlockedByBuilding(tx: number, ty: number): boolean {
    for (const b of this.buildings) {
      if (tx >= b.tx && tx < b.tx + b.size && ty >= b.ty && ty < b.ty + b.size) {
        return true;
      }
    }
    return false;
  }

  /** Push any units overlapping a newly constructed building footprint to the nearest edge */
  private pushUnitsOutOfFootprint(tx: number, ty: number, size: number) {
    const cx = tx + size / 2;
    const cy = ty + size / 2;
    const half = size / 2 + 0.65;
    for (const u of this.units) {
      if (u.x >= tx - 0.25 && u.x <= tx + size + 0.25 && u.y >= ty - 0.25 && u.y <= ty + size + 0.25) {
        const dx = u.x - cx;
        const dy = u.y - cy;
        const ang = Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? 0 : Math.atan2(dy, dx);
        const nx = Math.max(0.8, Math.min(this.map.width - 0.8, cx + Math.cos(ang) * half));
        const ny = Math.max(0.8, Math.min(this.map.height - 0.8, cy + Math.sin(ang) * half));
        u.x = nx;
        u.y = ny;
      }
    }
  }

  isWalkable(x: number, y: number): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return false;
    const t = this.map.terrain[ty * this.map.width + tx];
    if (!isWalkableTerrain(t)) return false;
    return !this.isTileBlockedByBuilding(tx, ty);
  }

  private distToBuildingEdge(x: number, y: number, b: BuildingEntity): number {
    const cx = Math.max(b.tx, Math.min(b.tx + b.size, x));
    const cy = Math.max(b.ty, Math.min(b.ty + b.size, y));
    return Math.hypot(x - cx, y - cy);
  }

  private findWalkableAroundBuilding(
    tx: number,
    ty: number,
    size: number,
    fromX?: number,
    fromY?: number
  ): { x: number; y: number } {
    const pad = 0.72;
    const candidates: Array<{ x: number; y: number }> = [];
    // South face first (primary bay exit), then east, west, north
    for (let i = 0; i < size; i++) {
      candidates.push({ x: tx + i + 0.5, y: ty + size + pad });
    }
    for (let i = 0; i < size; i++) {
      candidates.push({ x: tx + size + pad, y: ty + i + 0.5 });
    }
    for (let i = 0; i < size; i++) {
      candidates.push({ x: tx - pad, y: ty + i + 0.5 });
    }
    for (let i = 0; i < size; i++) {
      candidates.push({ x: tx + i + 0.5, y: ty - pad });
    }
    // Corner diagonals as last resort
    candidates.push(
      { x: tx - pad, y: ty + size + pad },
      { x: tx + size + pad, y: ty + size + pad },
      { x: tx - pad, y: ty - pad },
      { x: tx + size + pad, y: ty - pad }
    );

    const walkable = candidates.filter((p) => this.isWalkable(p.x, p.y));
    if (walkable.length === 0) {
      return {
        x: Math.max(0.8, Math.min(this.map.width - 0.8, tx + size / 2)),
        y: Math.max(0.8, Math.min(this.map.height - 0.8, ty + size + pad)),
      };
    }
    if (fromX === undefined || fromY === undefined) {
      return walkable[0];
    }
    let best = walkable[0];
    let bestD = Math.hypot(best.x - fromX, best.y - fromY);
    for (let i = 1; i < walkable.length; i++) {
      const d = Math.hypot(walkable[i].x - fromX, walkable[i].y - fromY);
      if (d < bestD) {
        bestD = d;
        best = walkable[i];
      }
    }
    return best;
  }

  recomputePower() {
    for (const ps of this.players) {
      ps.powerProduced = 0;
      ps.powerUsed = 0;
    }
    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      const ps = this.getPlayer(b.playerId);
      if (!ps) continue;
      const spec = BUILDING_SPECS[b.type];
      if (spec.power >= 0) ps.powerProduced += spec.power;
      else ps.powerUsed += -spec.power;
    }
  }

  getPowerFactor(playerId: number): number {
    const ps = this.getPlayer(playerId);
    if (!ps) return 1;
    if (ps.powerUsed <= ps.powerProduced) return 1;
    return Math.max(0.35, ps.powerProduced / Math.max(1, ps.powerUsed));
  }

  applyCommand(command: GameCommand, commandId?: string): boolean {
    if (commandId) {
      if (this.processedIds.has(commandId)) return false;
      this.processedIds.add(commandId);
      if (this.processedIds.size > 4000) {
        let removeCount = 1000;
        for (const id of this.processedIds) {
          this.processedIds.delete(id);
          if (--removeCount <= 0) break;
        }
      }
    }
    const ps = this.getPlayer(command.playerId);
    if (!ps || ps.defeated || this.gameOver) return false;

    let applied = false;
    switch (command.cmd) {
      case 'queue_building': {
        if (!this.canBuildBuilding(command.playerId, command.buildingType)) return false;
        const spec = BUILDING_SPECS[command.buildingType];
        ps.credits -= spec.cost;
        ps.buildQueues[spec.category] = {
          item: command.buildingType,
          progress: 0,
          total: spec.buildTicks,
        };
        applied = true;
        break;
      }
      case 'cancel_building': {
        const q = ps.buildQueues[command.category];
        if (q) {
          ps.credits += BUILDING_SPECS[q.item].cost;
          ps.buildQueues[command.category] = null;
          applied = true;
        } else if (ps.readyBuilding && BUILDING_SPECS[ps.readyBuilding].category === command.category) {
          ps.credits += BUILDING_SPECS[ps.readyBuilding].cost;
          ps.readyBuilding = null;
          applied = true;
        }
        break;
      }
      case 'place_building': {
        if (ps.readyBuilding !== command.buildingType) return false;
        if (!this.canPlaceBuilding(command.playerId, command.buildingType, command.tx, command.ty)) {
          return false;
        }
        this.createBuilding(command.playerId, command.buildingType, command.tx, command.ty, false);
        ps.readyBuilding = null;
        const spec = BUILDING_SPECS[command.buildingType];
        this.pushUnitsOutOfFootprint(command.tx, command.ty, spec.size);
        this.events.push({
          type: 'building_placed',
          playerId: command.playerId,
          tx: command.tx,
          ty: command.ty,
          size: spec.size,
        });
        if (command.buildingType === 'refinery') {
          const spawnPos = this.findWalkableAroundBuilding(command.tx, command.ty, spec.size);
          const harv = this.createUnit(
            command.playerId,
            'harvester',
            spawnPos.x,
            spawnPos.y
          );
          harv.order = 'harvest';
        }
        this.recomputePower();
        applied = true;
        break;
      }
      case 'sell_building': {
        const idx = this.buildings.findIndex(
          (b) => b.id === command.buildingId && b.playerId === command.playerId
        );
        if (idx === -1) return false;
        const b = this.buildings[idx];
        const refund = Math.round(BUILDING_SPECS[b.type].cost * 0.55);
        ps.credits += refund;
        this.events.push({
          type: 'explosion',
          x: b.tx + b.size / 2,
          y: b.ty + b.size / 2,
          size: 'small',
          weapon: 'sell',
        });
        this.buildings.splice(idx, 1);
        this.recomputePower();
        applied = true;
        break;
      }
      case 'queue_unit': {
        if (!this.canTrainUnit(command.playerId, command.unitType)) return false;
        const spec = UNIT_SPECS[command.unitType];
        ps.credits -= spec.cost;
        const qList = ps.buildQueues[spec.category];
        const existing = qList.find((e) => e.item === command.unitType);
        if (existing) existing.count += 1;
        else qList.push({ item: command.unitType, progress: 0, total: spec.buildTicks, count: 1 });
        applied = true;
        break;
      }
      case 'move_units': {
        const units = this.units.filter(
          (u) => u.playerId === command.playerId && command.unitIds.includes(u.id)
        );
        if (units.length === 0) return false;
        const clickTx = Math.max(0, Math.min(this.map.width - 1, Math.floor(command.x)));
        const clickTy = Math.max(0, Math.min(this.map.height - 1, Math.floor(command.y)));
        const clickedFriendlyRefinery = this.buildings.find(
          (b) =>
            b.playerId === command.playerId &&
            b.type === 'refinery' &&
            b.hp > 0 &&
            clickTx >= b.tx &&
            clickTx < b.tx + b.size &&
            clickTy >= b.ty &&
            clickTy < b.ty + b.size
        );
        const clickedOre = this.map.ore[clickTy * this.map.width + clickTx] > 0;
        const cols = Math.ceil(Math.sqrt(units.length));
        units.forEach((u, i) => {
          u.targetEntityId = null;
          u.targetEntityKind = null;
          if (u.type === 'harvester') {
            if (clickedFriendlyRefinery) {
              u.order = 'return_ore';
              u.targetEntityId = clickedFriendlyRefinery.id;
              u.targetEntityKind = 'building';
              const dock = this.findWalkableAroundBuilding(
                clickedFriendlyRefinery.tx,
                clickedFriendlyRefinery.ty,
                clickedFriendlyRefinery.size,
                u.x,
                u.y
              );
              u.targetX = dock.x;
              u.targetY = dock.y;
              return;
            }
            if (clickedOre) {
              u.order = 'harvest';
              u.targetX = clickTx + 0.5;
              u.targetY = clickTy + 0.5;
              return;
            }
          }
          const row = Math.floor(i / cols);
          const col = i % cols;
          const ox = (col - (cols - 1) / 2) * 1.15;
          const oy = (row - (cols - 1) / 2) * 1.15;
          u.targetX = Math.max(1, Math.min(this.map.width - 1, command.x + ox));
          u.targetY = Math.max(1, Math.min(this.map.height - 1, command.y + oy));
          u.order = command.attackMove && u.type !== 'harvester' ? 'attack_move' : 'move';
        });
        applied = true;
        break;
      }
      case 'attack_target': {
        const units = this.units.filter(
          (u) => u.playerId === command.playerId && command.unitIds.includes(u.id)
        );
        if (units.length === 0) return false;
        const target = this.getEntityPos(command.targetId, command.targetKind);
        if (!target) return false;
        const targetIsEnemy = this.isEnemy(command.playerId, target.playerId);
        let anyIssued = false;
        units.forEach((u) => {
          if (u.type === 'engineer' && command.targetKind === 'building') {
            u.order = 'capture';
            u.targetEntityId = command.targetId;
            u.targetEntityKind = 'building';
            anyIssued = true;
          } else if (u.type !== 'harvester' && u.type !== 'engineer' && targetIsEnemy) {
            u.order = 'attack';
            u.targetEntityId = command.targetId;
            u.targetEntityKind = command.targetKind;
            anyIssued = true;
          }
        });
        applied = anyIssued;
        break;
      }
      case 'stop_units': {
        for (const u of this.units) {
          if (u.playerId === command.playerId && command.unitIds.includes(u.id)) {
            u.order = 'idle';
            u.targetX = null;
            u.targetY = null;
            u.targetEntityId = null;
            u.targetEntityKind = null;
          }
        }
        applied = true;
        break;
      }
      case 'deploy_mcv': {
        const idx = this.units.findIndex(
          (u) => u.id === command.unitId && u.playerId === command.playerId && u.type === 'mcv'
        );
        if (idx === -1) return false;
        const mcv = this.units[idx];
        const tx = Math.max(1, Math.min(this.map.width - 4, Math.floor(mcv.x) - 1));
        const ty = Math.max(1, Math.min(this.map.height - 4, Math.floor(mcv.y) - 1));
        // Allow deploying anywhere free of water/rock/buildings
        let ok = true;
        for (let dy = 0; dy < 3 && ok; dy++) {
          for (let dx = 0; dx < 3 && ok; dx++) {
            const tile = this.map.terrain[(ty + dy) * this.map.width + (tx + dx)];
            if (!isBuildableTerrain(tile) || this.isTileBlockedByBuilding(tx + dx, ty + dy)) {
              ok = false;
            }
          }
        }
        if (!ok) return false;
        this.units.splice(idx, 1);
        this.createBuilding(command.playerId, 'cy', tx, ty, false);
        this.pushUnitsOutOfFootprint(tx, ty, 3);
        this.events.push({ type: 'building_placed', playerId: command.playerId, tx, ty, size: 3 });
        this.recomputePower();
        applied = true;
        break;
      }
      case 'set_rally': {
        ps.rallyPoint = {
          x: Math.max(1, Math.min(this.map.width - 1, command.x)),
          y: Math.max(1, Math.min(this.map.height - 1, command.y)),
        };
        applied = true;
        break;
      }
    }

    if (applied && this.recordReplay && this.recordedCommands.length < 1500) {
      this.recordedCommands.push({ tick: this.tick, command });
    }
    return applied;
  }

  drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  step() {
    if (this.gameOver) return;

    // Replay playback dispatch
    while (
      this.replayCursor < this.pendingReplayCommands.length &&
      this.pendingReplayCommands[this.replayCursor].tick <= this.tick
    ) {
      const rec = this.pendingReplayCommands[this.replayCursor++];
      this.applyCommand(rec.command);
    }

    this.tick += 1;
    this.updateProduction();
    this.updateAI();
    this.updateBuildings();
    this.updateUnits();
    this.updateProjectiles();
    this.cleanupAndCheckVictory();
  }

  private updateProduction() {
    for (const ps of this.players) {
      if (ps.defeated) continue;
      const powerFactor = this.getPowerFactor(ps.config.id);

      // Structures & Defense (hold completed queue at 100% if readyBuilding slot is occupied)
      for (const cat of ['structures', 'defense'] as const) {
        const q = ps.buildQueues[cat];
        if (!q) continue;
        if (q.progress < q.total) {
          q.progress = Math.min(q.total, q.progress + powerFactor);
        }
        if (q.progress >= q.total && ps.readyBuilding === null) {
          ps.readyBuilding = q.item;
          ps.buildQueues[cat] = null;
        }
      }

      // Infantry & Vehicles
      for (const cat of ['infantry', 'vehicles'] as const) {
        const list = ps.buildQueues[cat];
        if (list.length === 0) continue;
        const head = list[0];
        const prodBuilding = this.buildings.find(
          (b) => b.playerId === ps.config.id && b.type === (cat === 'infantry' ? 'barracks' : 'factory')
        );
        if (!prodBuilding) continue;

        head.progress += powerFactor;
        if (head.progress >= head.total) {
          const spawnPos = this.findWalkableAroundBuilding(prodBuilding.tx, prodBuilding.ty, prodBuilding.size);
          const u = this.createUnit(ps.config.id, head.item, spawnPos.x, spawnPos.y);
          if (head.item === 'harvester') {
            u.order = 'harvest';
          } else if (ps.rallyPoint) {
            u.targetX = ps.rallyPoint.x + (this.rng() - 0.5) * 1.8;
            u.targetY = ps.rallyPoint.y + (this.rng() - 0.5) * 1.8;
            u.order = 'attack_move';
          }
          this.events.push({
            type: 'unit_ready',
            playerId: ps.config.id,
            x: u.x,
            y: u.y,
            unitType: u.type,
          });
          head.count -= 1;
          head.progress = 0;
          if (head.count <= 0) list.shift();
        }
      }

      // Passive trickle credits from CY so matches never deadlock
      if (this.tick % 20 === 0 && this.hasBuilding(ps.config.id, 'cy')) {
        ps.credits += 15;
      }
    }
  }

  private updateBuildings() {
    for (const b of this.buildings) {
      if (b.constructAnim < 1) b.constructAnim = Math.min(1, b.constructAnim + 0.14);
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - 1);
      if (b.fireCooldown > 0) b.fireCooldown -= 1;

      const ps = this.getPlayer(b.playerId);
      if (!ps) continue;

      // Repair bay heals nearby friendly vehicles
      if (b.type === 'repair' && this.tick % 10 === 0) {
        const bx = b.tx + b.size / 2;
        const by = b.ty + b.size / 2;
        for (const u of this.units) {
          if (u.playerId === b.playerId && !UNIT_SPECS[u.type].isInfantry && u.hp < u.maxHp) {
            if (Math.hypot(u.x - bx, u.y - by) <= 4.2) {
              u.hp = Math.min(u.maxHp, u.hp + 26);
            }
          }
        }
      }

      // Defense Turrets (Prism Tower / Tesla Coil / Plasma Battery)
      if (b.type === 'turret') {
        const spec = BUILDING_SPECS.turret;
        const lowPower = this.getPowerFactor(b.playerId) < 0.7;
        const bx = b.tx + b.size / 2;
        const by = b.ty + b.size / 2;
        if (!lowPower && b.fireCooldown <= 0 && spec.attackRange && spec.damage) {
          const target = this.findNearestEnemy(b.playerId, bx, by, spec.attackRange);
          if (target) {
            b.turretAngle = Math.atan2(target.y - by, target.x - bx);
            b.fireCooldown = spec.fireCooldown ?? 24;
            const nation = ps.config.nation;
            if (nation === 'alliance') {
              this.firePrismBeam(b.playerId, bx, by, target.id, target.kind, spec.damage, b.id);
            } else if (nation === 'iron') {
              this.fireTeslaArc(b.playerId, bx, by, target.id, target.kind, spec.damage + 10, b.id);
            } else if (nation === 'gti') {
              this.fireRailgunBeam(b.playerId, bx, by, target.id, target.kind, spec.damage + 18, b.id);
            } else if (nation === 'haavk') {
              this.fireIonDisruptor(b.playerId, bx, by, target.id, target.kind, spec.damage + 6, b.id);
            } else {
              this.spawnProjectile(
                b.playerId,
                'shogun',
                bx,
                by,
                target.x,
                target.y,
                target.id,
                target.kind,
                spec.damage + 6,
                1.0,
                b.id
              );
            }
          }
        }
      }
    }
  }

  private updateUnits() {
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      if (u.hitFlash > 0) u.hitFlash -= 1;
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - 0.16);
      if (u.fireCooldown > 0) u.fireCooldown -= 1;
      if (u.stunTicks > 0) {
        u.stunTicks -= 1;
        continue;
      }

      const spec = UNIT_SPECS[u.type];
      const ps = this.getPlayer(u.playerId);

      // Mammoth tank passive auto-repair up to 65% HP
      if (u.type === 'special' && ps?.config.nation === 'iron' && this.tick % 12 === 0) {
        const cap = u.maxHp * 0.65;
        if (u.hp < cap) u.hp = Math.min(cap, u.hp + 10);
      }

      // Harvester economy cycle
      if (u.type === 'harvester') {
        this.updateHarvester(u);
        continue;
      }

      // Engineer capture/repair logic
      if (u.type === 'engineer' && u.order === 'capture' && u.targetEntityId !== null) {
        const b = this.buildings.find((e) => e.id === u.targetEntityId && e.hp > 0);
        if (!b) {
          u.order = 'idle';
        } else {
          const bx = b.tx + b.size / 2;
          const by = b.ty + b.size / 2;
          const dist = Math.hypot(bx - u.x, by - u.y);
          if (dist <= b.size * 0.8 + 0.9) {
            if (!this.isEnemy(u.playerId, b.playerId)) {
              b.hp = b.maxHp;
            } else {
              b.playerId = u.playerId;
              b.hp = Math.max(b.hp, b.maxHp * 0.55);
              this.recomputePower();
              this.events.push({ type: 'capture', playerId: u.playerId, tx: b.tx, ty: b.ty });
            }
            u.hp = 0; // Engineer consumed on capture/repair
            continue;
          } else {
            this.steerToward(u, bx, by, spec.speed);
          }
        }
        continue;
      }

      // Combat target resolution
      let targetPos: { x: number; y: number; id: number; kind: EntityKind; size?: number } | null = null;
      if (u.order === 'attack' && u.targetEntityId !== null && u.targetEntityKind) {
        const existing = this.getEntityPos(u.targetEntityId, u.targetEntityKind);
        if (existing && this.isEnemy(u.playerId, existing.playerId)) {
          targetPos = existing;
        } else {
          u.order = 'idle';
          u.targetEntityId = null;
          u.targetEntityKind = null;
        }
      } else if (u.order === 'idle' || u.order === 'attack_move') {
        if (spec.attackRange > 0) {
          const auto = this.findNearestEnemy(u.playerId, u.x, u.y, spec.attackRange + 2.5);
          if (auto) targetPos = auto;
        }
      }

      if (targetPos && spec.attackRange > 0) {
        const rawDist = Math.hypot(targetPos.x - u.x, targetPos.y - u.y);
        const edgeOffset = targetPos.kind === 'building' ? (targetPos.size ?? 2) * 0.45 : 0;
        const dist = rawDist - edgeOffset;
        if (dist <= spec.attackRange) {
          u.turretAngle = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
          u.vx = 0;
          u.vy = 0;
          if (u.fireCooldown <= 0) {
            this.fireUnitWeapon(u, targetPos.id, targetPos.kind, targetPos.x, targetPos.y);
          }
          continue;
        } else if (u.order === 'attack' || u.order === 'attack_move') {
          this.steerToward(u, targetPos.x, targetPos.y, spec.speed);
          continue;
        }
      }

      // Movement orders
      if ((u.order === 'move' || u.order === 'attack_move') && u.targetX !== null && u.targetY !== null) {
        const dist = Math.hypot(u.targetX - u.x, u.targetY - u.y);
        if (dist <= 0.35) {
          u.order = 'idle';
          u.targetX = null;
          u.targetY = null;
          u.vx = 0;
          u.vy = 0;
        } else {
          this.steerToward(u, u.targetX, u.targetY, spec.speed);
        }
      } else {
        u.vx *= 0.6;
        u.vy *= 0.6;
      }
    }

    // Fast pairwise soft separation so armies fan out cleanly
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const a = this.units[i];
      if (a.hp <= 0) continue;
      const ra = UNIT_SPECS[a.type].radius;
      for (let j = i + 1; j < n; j++) {
        const b = this.units[j];
        if (b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = ra + UNIT_SPECS[b.type].radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.25;
          const nx = dx / d;
          const ny = dy / d;
          const ax = a.x - nx * push;
          const ay = a.y - ny * push;
          const bx = b.x + nx * push;
          const by = b.y + ny * push;
          if (this.isWalkable(ax, ay)) {
            a.x = ax;
            a.y = ay;
          }
          if (this.isWalkable(bx, by)) {
            b.x = bx;
            b.y = by;
          }
        }
      }
    }
  }

  private updateHarvester(u: UnitEntity) {
    const spec = UNIT_SPECS.harvester;
    const ps = this.getPlayer(u.playerId);
    if (!ps) return;

    // Respect explicit player move orders (do not overwrite with auto-harvest)
    if (u.order === 'move') {
      if (u.targetX === null || u.targetY === null) {
        u.vx *= 0.5;
        u.vy *= 0.5;
        return;
      }
      const dist = Math.hypot(u.targetX - u.x, u.targetY - u.y);
      if (dist <= 0.4) {
        u.targetX = null;
        u.targetY = null;
        u.vx = 0;
        u.vy = 0;
      } else {
        this.steerToward(u, u.targetX, u.targetY, spec.speed);
      }
      return;
    }

    if (u.order === 'idle') {
      const ref = this.findNearestFriendlyBuilding(u.playerId, u.x, u.y, 'refinery');
      if (u.oreLoad >= 450 && !ref) {
        // Cargo full and no refinery yet: wait cleanly instead of flip-flopping
        u.targetX = null;
        u.targetY = null;
        u.vx = 0;
        u.vy = 0;
        return;
      }
      if (ref && u.oreLoad >= 400) {
        u.order = 'return_ore';
      } else {
        u.order = 'harvest';
      }
    }

    if (u.order === 'return_ore') {
      let ref: BuildingEntity | null = null;
      if (u.targetEntityKind === 'building' && u.targetEntityId !== null) {
        const chosen = this.buildings.find(
          (b) => b.id === u.targetEntityId && b.playerId === u.playerId && b.type === 'refinery' && b.hp > 0
        );
        if (chosen) ref = chosen;
      }
      if (!ref) {
        ref = this.findNearestFriendlyBuilding(u.playerId, u.x, u.y, 'refinery');
      }
      if (!ref) {
        u.order = 'idle';
        u.targetEntityId = null;
        u.targetEntityKind = null;
        u.targetX = null;
        u.targetY = null;
        u.vx = 0;
        u.vy = 0;
        return;
      }
      const dock = this.findWalkableAroundBuilding(ref.tx, ref.ty, ref.size, u.x, u.y);
      u.targetX = dock.x;
      u.targetY = dock.y;

      const edgeDist = this.distToBuildingEdge(u.x, u.y, ref);
      const dockDist = Math.hypot(dock.x - u.x, dock.y - u.y);
      if (edgeDist <= 1.25 || dockDist <= 1.15) {
        if (u.oreLoad > 0) {
          ps.credits += u.oreLoad;
          ps.oreHarvested += u.oreLoad;
          this.events.push({
            type: 'ore_unload',
            playerId: u.playerId,
            x: ref.tx + ref.size / 2,
            y: ref.ty + ref.size / 2,
            amount: u.oreLoad,
          });
          u.oreLoad = 0;
        }
        u.targetEntityId = null;
        u.targetEntityKind = null;
        u.targetX = null;
        u.targetY = null;
        u.vx = 0;
        u.vy = 0;
        u.order = 'harvest';
      } else {
        this.steerToward(u, dock.x, dock.y, spec.speed);
      }
      return;
    }

    // Harvest ore
    if (u.oreLoad >= 450) {
      const ref = this.findNearestFriendlyBuilding(u.playerId, u.x, u.y, 'refinery');
      u.targetX = null;
      u.targetY = null;
      u.vx = 0;
      u.vy = 0;
      u.order = ref ? 'return_ore' : 'idle';
      return;
    }

    const hasValidOreTarget =
      u.targetX !== null &&
      u.targetY !== null &&
      u.targetX >= 0 &&
      u.targetY >= 0 &&
      u.targetX < this.map.width &&
      u.targetY < this.map.height &&
      this.map.ore[Math.floor(u.targetY) * this.map.width + Math.floor(u.targetX)] > 0;

    if (!hasValidOreTarget) {
      const patch = this.findNearestOre(u.x, u.y, u.playerId, u.id);
      if (!patch) {
        u.targetX = null;
        u.targetY = null;
        u.vx = 0;
        u.vy = 0;
        if (u.oreLoad > 0 && this.findNearestFriendlyBuilding(u.playerId, u.x, u.y, 'refinery')) {
          u.order = 'return_ore';
        } else {
          u.order = 'idle';
        }
        return;
      }
      u.targetX = patch.x + 0.5;
      u.targetY = patch.y + 0.5;
    }

    const d = Math.hypot(u.targetX! - u.x, u.targetY! - u.y);
    if (d <= 1.15) {
      u.vx = 0;
      u.vy = 0;
      u.harvestTimer += 1;
      if (u.harvestTimer >= 12) {
        u.harvestTimer = 0;
        const tx = Math.floor(u.targetX!);
        const ty = Math.floor(u.targetY!);
        const idx = ty * this.map.width + tx;
        const val = this.map.ore[idx];
        if (val > 0) {
          const isGem = val > 1000;
          const remainingGem = isGem ? val - 1000 : val;
          const chunk = Math.min(remainingGem, 100);
          const take = isGem ? Math.round(chunk * 1.6) : chunk;
          const nextRemaining = remainingGem - chunk;
          this.map.ore[idx] = nextRemaining <= 0 ? 0 : isGem ? 1000 + nextRemaining : nextRemaining;
          u.oreLoad = Math.min(450, u.oreLoad + take);
          if (u.oreLoad >= 450) {
            const ref = this.findNearestFriendlyBuilding(u.playerId, u.x, u.y, 'refinery');
            u.targetX = null;
            u.targetY = null;
            u.order = ref ? 'return_ore' : 'idle';
          }
        } else {
          u.targetX = null;
          u.targetY = null;
        }
      }
    } else {
      this.steerToward(u, u.targetX!, u.targetY!, spec.speed);
    }
  }

  private steerToward(u: UnitEntity, tx: number, ty: number, speed: number) {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) return;
    const ps = u.type === 'special' ? this.getPlayer(u.playerId) : undefined;
    const speedBoost = u.type === 'special' && ps?.config.nation === 'haavk' ? 1.28 : 1;
    const step = speed * speedBoost * SIM_DT * (u.veterancy === 2 ? 1.15 : 1);
    const nx = dx / dist;
    const ny = dy / dist;
    const candX = u.x + nx * step;
    const candY = u.y + ny * step;

    let movedX = u.x;
    let movedY = u.y;
    if (this.isWalkable(candX, candY)) {
      movedX = candX;
      movedY = candY;
    } else if (this.isWalkable(candX, u.y)) {
      movedX = candX;
    } else if (this.isWalkable(u.x, candY)) {
      movedY = candY;
    } else {
      // Slide perpendicular around obstacles/water toward bridges
      const p1x = u.x - ny * step;
      const p1y = u.y + nx * step;
      const p2x = u.x + ny * step;
      const p2y = u.y - nx * step;
      if (this.isWalkable(p1x, p1y)) {
        movedX = p1x;
        movedY = p1y;
      } else if (this.isWalkable(p2x, p2y)) {
        movedX = p2x;
        movedY = p2y;
      }
    }

    const mdx = movedX - u.x;
    const mdy = movedY - u.y;
    if (Math.hypot(mdx, mdy) > 0.001) {
      u.angle = Math.atan2(mdy, mdx);
      if (u.order !== 'attack') u.turretAngle = u.angle;
      u.walkPhase += Math.hypot(mdx, mdy) * 7.5;
    }
    u.vx = mdx / SIM_DT;
    u.vy = mdy / SIM_DT;
    u.x = Math.max(0.5, Math.min(this.map.width - 0.5, movedX));
    u.y = Math.max(0.5, Math.min(this.map.height - 0.5, movedY));
  }

  private fireUnitWeapon(
    u: UnitEntity,
    targetId: number,
    targetKind: EntityKind,
    tx: number,
    ty: number
  ) {
    const spec = UNIT_SPECS[u.type];
    const ps = this.getPlayer(u.playerId);
    const dmgBoost = u.veterancy === 2 ? 1.45 : u.veterancy === 1 ? 1.2 : 1;
    const dmg = Math.round(spec.damage * dmgBoost);
    u.fireCooldown = Math.round(spec.fireCooldown * (u.veterancy === 2 ? 0.85 : 1));
    u.recoil = 1;

    const nation = ps?.config.nation ?? 'alliance';

    if (u.type === 'special') {
      if (nation === 'alliance') {
        this.firePrismBeam(u.playerId, u.x, u.y, targetId, targetKind, dmg, u.id);
        return;
      }
      if (nation === 'iron') {
        // Mammoth Tank fires dual cannon + missile volley
        this.spawnProjectile(u.playerId, 'mammoth', u.x, u.y, tx, ty, targetId, targetKind, dmg, 0.9, u.id);
        this.spawnProjectile(
          u.playerId,
          'rocket',
          u.x + 0.15,
          u.y - 0.15,
          tx,
          ty,
          targetId,
          targetKind,
          Math.round(dmg * 0.45),
          0.6,
          u.id
        );
        return;
      }
      if (nation === 'gti') {
        // G.T.I Railgun Titan fires twin armor-piercing railgun shots
        this.fireRailgunBeam(u.playerId, u.x, u.y, targetId, targetKind, Math.round(dmg * 1.15), u.id);
        return;
      }
      if (nation === 'haavk') {
        // HAAVK Specter Hover-Tank fires twin EMP Ion burst
        this.fireIonDisruptor(u.playerId, u.x, u.y, targetId, targetKind, Math.round(dmg * 1.05), u.id);
        return;
      }
      // Dominion Shogun Walker heavy twin plasma mortar
      this.spawnProjectile(u.playerId, 'shogun', u.x, u.y, tx, ty, targetId, targetKind, Math.round(dmg * 1.2), 2.1, u.id);
      return;
    }

    if (spec.weapon === 'tesla') {
      this.fireTeslaArc(u.playerId, u.x, u.y, targetId, targetKind, dmg, u.id);
      return;
    }

    this.spawnProjectile(u.playerId, spec.weapon, u.x, u.y, tx, ty, targetId, targetKind, dmg, spec.splash, u.id);
  }

  private fireRailgunBeam(
    playerId: number,
    sx: number,
    sy: number,
    targetId: number,
    targetKind: EntityKind,
    damage: number,
    sourceId: number
  ) {
    const t = this.getEntityPos(targetId, targetKind);
    if (!t) return;
    this.events.push({ type: 'beam', x1: sx, y1: sy, x2: t.x, y2: t.y, style: 'railgun' });
    this.applyDamage(t.id, t.kind, damage, playerId, sourceId);
    this.events.push({ type: 'explosion', x: t.x, y: t.y, size: 'medium', weapon: 'railgun' });

    // Kinetic pierce hits 1 enemy directly behind the primary target
    const dx = t.x - sx;
    const dy = t.y - sy;
    const len = Math.max(0.01, Math.hypot(dx, dy));
    const nx = dx / len;
    const ny = dy / len;
    for (const u of this.units) {
      if (u.hp <= 0 || u.id === t.id || !this.isEnemy(playerId, u.playerId)) continue;
      const rx = u.x - t.x;
      const ry = u.y - t.y;
      const proj = rx * nx + ry * ny;
      const perp = Math.abs(rx * -ny + ry * nx);
      if (proj > 0.2 && proj <= 3.8 && perp <= 0.85) {
        this.events.push({ type: 'beam', x1: t.x, y1: t.y, x2: u.x, y2: u.y, style: 'railgun' });
        this.applyDamage(u.id, 'unit', Math.round(damage * 0.6), playerId, sourceId);
        break;
      }
    }
  }

  private fireIonDisruptor(
    playerId: number,
    sx: number,
    sy: number,
    targetId: number,
    targetKind: EntityKind,
    damage: number,
    sourceId: number
  ) {
    const t = this.getEntityPos(targetId, targetKind);
    if (!t) return;
    this.events.push({ type: 'beam', x1: sx, y1: sy, x2: t.x, y2: t.y, style: 'ion' });
    this.applySplashDamage(t.x, t.y, 1.35, damage, playerId, sourceId);
    // EMP disruption slows/stuns enemy armor inside pulse radius
    for (const u of this.units) {
      if (u.hp <= 0 || !this.isEnemy(playerId, u.playerId)) continue;
      if (Math.hypot(u.x - t.x, u.y - t.y) <= 1.5) {
        u.stunTicks = Math.max(u.stunTicks, UNIT_SPECS[u.type].isInfantry ? 6 : 12);
      }
    }
    this.events.push({ type: 'explosion', x: t.x, y: t.y, size: 'medium', weapon: 'ion' });
  }

  private firePrismBeam(
    playerId: number,
    sx: number,
    sy: number,
    targetId: number,
    targetKind: EntityKind,
    damage: number,
    sourceId: number
  ) {
    const first = this.getEntityPos(targetId, targetKind);
    if (!first) return;
    this.events.push({ type: 'beam', x1: sx, y1: sy, x2: first.x, y2: first.y, style: 'prism' });
    this.applyDamage(first.id, first.kind, damage, playerId, sourceId);
    this.events.push({ type: 'explosion', x: first.x, y: first.y, size: 'medium', weapon: 'prism' });

    // Chain refraction to up to 2 nearby enemies
    const hitIds = new Set<string>([`${first.kind}:${first.id}`]);
    let prev = first;
    for (let bounce = 0; bounce < 2; bounce++) {
      let next: { x: number; y: number; id: number; kind: EntityKind; playerId: number } | null = null;
      let best = 3.2;
      for (const u of this.units) {
        if (u.hp <= 0 || !this.isEnemy(playerId, u.playerId)) continue;
        if (hitIds.has(`unit:${u.id}`)) continue;
        const d = Math.hypot(u.x - prev.x, u.y - prev.y);
        if (d < best) {
          best = d;
          next = { x: u.x, y: u.y, id: u.id, kind: 'unit', playerId: u.playerId };
        }
      }
      if (!next) break;
      hitIds.add(`${next.kind}:${next.id}`);
      this.events.push({ type: 'beam', x1: prev.x, y1: prev.y, x2: next.x, y2: next.y, style: 'prism' });
      this.applyDamage(next.id, next.kind, Math.round(damage * 0.55), playerId, sourceId);
      prev = next;
    }
  }

  private fireTeslaArc(
    playerId: number,
    sx: number,
    sy: number,
    targetId: number,
    targetKind: EntityKind,
    damage: number,
    sourceId: number
  ) {
    const t = this.getEntityPos(targetId, targetKind);
    if (!t) return;
    this.events.push({ type: 'beam', x1: sx, y1: sy, x2: t.x, y2: t.y, style: 'tesla' });
    this.applyDamage(t.id, t.kind, damage, playerId, sourceId);
    if (t.kind === 'unit') {
      const u = this.units.find((e) => e.id === t.id);
      if (u && !UNIT_SPECS[u.type].isInfantry) u.stunTicks = Math.max(u.stunTicks, 5);
    }
    this.events.push({ type: 'explosion', x: t.x, y: t.y, size: 'small', weapon: 'tesla' });
  }

  private spawnProjectile(
    playerId: number,
    weapon: ProjectileEntity['weapon'],
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    targetEntityId: number | null,
    targetEntityKind: EntityKind | null,
    damage: number,
    splash: number,
    sourceId: number
  ) {
    const dist = Math.hypot(tx - sx, ty - sy);
    const speed = weapon === 'bullet' ? 18 : weapon === 'artillery' || weapon === 'shogun' ? 6.5 : 11;
    const duration = Math.max(4, Math.round((dist / speed) * 20));
    this.events.push({ type: 'muzzle', x: sx, y: sy, angle: Math.atan2(ty - sy, tx - sx), weapon });
    this.projectiles.push({
      id: this.nextEntityId++,
      playerId,
      weapon,
      x: sx,
      y: sy,
      z: 0,
      startX: sx,
      startY: sy,
      targetX: tx,
      targetY: ty,
      targetEntityId,
      targetEntityKind,
      progress: 0,
      duration,
      damage,
      splash,
      sourceId,
    });
  }

  private updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += 1;
      const t = Math.min(1, p.progress / p.duration);
      if (p.targetEntityId && p.targetEntityKind && p.weapon !== 'artillery') {
        const cur = this.getEntityPos(p.targetEntityId, p.targetEntityKind);
        if (cur) {
          p.targetX = cur.x;
          p.targetY = cur.y;
        }
      }
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.y = p.startY + (p.targetY - p.startY) * t;
      p.z =
        p.weapon === 'artillery' || p.weapon === 'shogun'
          ? Math.sin(t * Math.PI) * 3.2
          : p.weapon === 'rocket'
            ? Math.sin(t * Math.PI) * 0.8
            : 0;

      if (t >= 1) {
        if (p.splash > 0.2) {
          this.applySplashDamage(p.targetX, p.targetY, p.splash, p.damage, p.playerId, p.sourceId);
        } else if (p.targetEntityId && p.targetEntityKind) {
          this.applyDamage(p.targetEntityId, p.targetEntityKind, p.damage, p.playerId, p.sourceId);
        }
        const size: 'small' | 'medium' | 'large' =
          p.weapon === 'shogun' || p.weapon === 'artillery'
            ? 'large'
            : p.weapon === 'heavy_cannon' || p.weapon === 'mammoth' || p.weapon === 'rocket'
              ? 'medium'
              : 'small';
        this.events.push({ type: 'explosion', x: p.targetX, y: p.targetY, size, weapon: p.weapon });
        if (size === 'large') this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private applySplashDamage(
    cx: number,
    cy: number,
    radius: number,
    damage: number,
    attackerPlayerId: number,
    sourceId: number
  ) {
    for (const u of this.units) {
      if (u.hp <= 0 || !this.isEnemy(attackerPlayerId, u.playerId)) continue;
      const d = Math.hypot(u.x - cx, u.y - cy);
      if (d <= radius) {
        const mult = 1 - (d / (radius + 0.4)) * 0.55;
        this.applyDamage(u.id, 'unit', Math.round(damage * mult), attackerPlayerId, sourceId);
      }
    }
    for (const b of this.buildings) {
      if (b.hp <= 0 || !this.isEnemy(attackerPlayerId, b.playerId)) continue;
      const bx = b.tx + b.size / 2;
      const by = b.ty + b.size / 2;
      const d = Math.hypot(bx - cx, by - cy) - b.size * 0.45;
      if (d <= radius) {
        this.applyDamage(b.id, 'building', Math.round(damage * 0.9), attackerPlayerId, sourceId);
      }
    }
  }

  private applyDamage(
    targetId: number,
    kind: EntityKind,
    amount: number,
    attackerPlayerId: number,
    sourceId: number
  ) {
    const attacker = this.getPlayer(attackerPlayerId);
    if (kind === 'unit') {
      const u = this.units.find((e) => e.id === targetId && e.hp > 0);
      if (!u) return;
      u.hp -= amount;
      u.hitFlash = 2;
      if (u.hp <= 0) {
        if (attacker) attacker.unitsDestroyed += 1;
        this.awardKill(sourceId);
        this.events.push({
          type: 'explosion',
          x: u.x,
          y: u.y,
          size: UNIT_SPECS[u.type].isInfantry ? 'small' : 'large',
          weapon: u.type,
        });
      }
    } else {
      const b = this.buildings.find((e) => e.id === targetId && e.hp > 0);
      if (!b) return;
      b.hp -= amount;
      b.hitFlash = 2;
      if (b.hp <= 0) {
        if (attacker) attacker.buildingsDestroyed += 1;
        this.awardKill(sourceId);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
        this.events.push({
          type: 'explosion',
          x: b.tx + b.size / 2,
          y: b.ty + b.size / 2,
          size: b.size >= 3 ? 'nuke' : 'large',
          weapon: b.type,
        });
      }
    }
  }

  private awardKill(sourceId: number) {
    const u = this.units.find((e) => e.id === sourceId && e.hp > 0);
    if (!u) return;
    u.kills += 1;
    if (u.kills >= 4) u.veterancy = 2;
    else if (u.kills >= 2) u.veterancy = 1;
  }

  private cleanupAndCheckVictory() {
    this.units = this.units.filter((u) => u.hp > 0);
    const prevBuildings = this.buildings.length;
    this.buildings = this.buildings.filter((b) => b.hp > 0);
    if (this.buildings.length !== prevBuildings) {
      this.recomputePower();
    }

    const aliveTeams = new Set<number>();
    let lastAlivePlayer: PlayerState | null = null;
    for (const ps of this.players) {
      const hasStruct = this.buildings.some((b) => b.playerId === ps.config.id);
      const hasMcv = this.units.some((u) => u.playerId === ps.config.id && u.type === 'mcv');
      if (!hasStruct && !hasMcv) {
        ps.defeated = true;
      } else {
        aliveTeams.add(ps.config.team);
        lastAlivePlayer = ps;
      }
    }

    if (this.players.length > 1 && aliveTeams.size <= 1) {
      this.gameOver = true;
      this.winnerTeam = lastAlivePlayer?.config.team ?? null;
      this.winnerPlayerId = lastAlivePlayer?.config.id ?? null;
    }
  }

  private updateAI() {
    for (const ps of this.players) {
      if (!ps.config.isAI || ps.defeated) continue;
      if (this.tick < ps.aiNextThinkTick) continue;

      const diffDelay =
        ps.config.difficulty === 'hard' ? 18 : ps.config.difficulty === 'normal' ? 30 : 48;
      ps.aiNextThinkTick = this.tick + diffDelay;

      const pid = ps.config.id;
      const cy = this.buildings.find((b) => b.playerId === pid && b.type === 'cy');

      if (cy) {
        // Auto-place ready building near CY
        if (ps.readyBuilding) {
          const bType = ps.readyBuilding;
          for (let r = 2; r <= 8; r++) {
            let placed = false;
            for (let attempt = 0; attempt < 10; attempt++) {
              const tx = Math.floor(cy.tx + (this.rng() - 0.5) * r * 2);
              const ty = Math.floor(cy.ty + (this.rng() - 0.5) * r * 2);
              if (this.canPlaceBuilding(pid, bType, tx, ty)) {
                this.applyCommand({ cmd: 'place_building', playerId: pid, buildingType: bType, tx, ty });
                placed = true;
                break;
              }
            }
            if (placed) break;
          }
        }

        // Build order progression (3 power plants cover full tech + dual turret demand)
        const desiredOrder: BuildingType[] = [
          'power',
          'refinery',
          'barracks',
          'factory',
          'power',
          'radar',
          'turret',
          'power',
          'tech',
          'turret',
        ];
        for (const bt of desiredOrder) {
          const count = this.buildings.filter((b) => b.playerId === pid && b.type === bt).length;
          const limit = bt === 'power' ? 3 : bt === 'turret' ? 2 : 1;
          if (count < limit && this.canBuildBuilding(pid, bt)) {
            this.applyCommand({ cmd: 'queue_building', playerId: pid, buildingType: bt });
            break;
          }
        }
      }

      // Keep army producing
      const harvCount = this.units.filter((u) => u.playerId === pid && u.type === 'harvester').length;
      if (harvCount < 2 && this.canTrainUnit(pid, 'harvester')) {
        this.applyCommand({ cmd: 'queue_unit', playerId: pid, unitType: 'harvester' });
      }
      if (ps.buildQueues.infantry.length === 0) {
        const infPick: UnitType =
          this.hasBuilding(pid, 'radar') && this.rng() < 0.35
            ? 'shock'
            : this.rng() < 0.5
              ? 'rocket'
              : 'rifle';
        if (this.canTrainUnit(pid, infPick)) {
          this.applyCommand({ cmd: 'queue_unit', playerId: pid, unitType: infPick });
        }
      }
      if (ps.buildQueues.vehicles.length === 0 && this.hasBuilding(pid, 'factory')) {
        let vehPick: UnitType = this.rng() < 0.45 ? 'mbt' : 'light_tank';
        if (this.hasBuilding(pid, 'tech') && this.rng() < 0.55) vehPick = 'special';
        else if (this.hasBuilding(pid, 'radar') && this.rng() < 0.25) vehPick = 'artillery';
        if (this.canTrainUnit(pid, vehPick)) {
          this.applyCommand({ cmd: 'queue_unit', playerId: pid, unitType: vehPick });
        }
      }

      // Attack wave coordination
      const combatUnits = this.units.filter(
        (u) => u.playerId === pid && u.type !== 'harvester' && u.type !== 'engineer'
      );
      const waveThreshold =
        ps.config.difficulty === 'hard' ? 6 : ps.config.difficulty === 'normal' ? 8 : 11;
      if (this.tick >= ps.aiAttackTick && combatUnits.length >= waveThreshold) {
        const enemyBuilding = this.buildings.find((b) => this.isEnemy(pid, b.playerId));
        if (enemyBuilding) {
          this.applyCommand({
            cmd: 'move_units',
            playerId: pid,
            unitIds: combatUnits.map((u) => u.id),
            x: enemyBuilding.tx + enemyBuilding.size / 2,
            y: enemyBuilding.ty + enemyBuilding.size / 2,
            attackMove: true,
          });
        }
        ps.aiAttackTick = this.tick + (ps.config.difficulty === 'hard' ? 320 : 480);
      }
    }
  }

  private getEntityPos(
    id: number,
    kind: EntityKind
  ): { x: number; y: number; id: number; kind: EntityKind; playerId: number; size?: number } | null {
    if (kind === 'unit') {
      const u = this.units.find((e) => e.id === id && e.hp > 0);
      return u ? { x: u.x, y: u.y, id: u.id, kind: 'unit', playerId: u.playerId } : null;
    }
    const b = this.buildings.find((e) => e.id === id && e.hp > 0);
    return b
      ? {
          x: b.tx + b.size / 2,
          y: b.ty + b.size / 2,
          id: b.id,
          kind: 'building',
          playerId: b.playerId,
          size: b.size,
        }
      : null;
  }

  private findNearestEnemy(
    playerId: number,
    x: number,
    y: number,
    range: number
  ): { x: number; y: number; id: number; kind: EntityKind; playerId: number; size?: number } | null {
    let best: { x: number; y: number; id: number; kind: EntityKind; playerId: number; size?: number } | null = null;
    let bestDist = range;
    for (const u of this.units) {
      if (u.hp <= 0 || !this.isEnemy(playerId, u.playerId)) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: u.x, y: u.y, id: u.id, kind: 'unit', playerId: u.playerId };
      }
    }
    for (const b of this.buildings) {
      if (b.hp <= 0 || !this.isEnemy(playerId, b.playerId)) continue;
      const bx = b.tx + b.size / 2;
      const by = b.ty + b.size / 2;
      const d = Math.hypot(bx - x, by - y) - b.size * 0.45;
      if (d < bestDist) {
        bestDist = d;
        best = { x: bx, y: by, id: b.id, kind: 'building', playerId: b.playerId, size: b.size };
      }
    }
    return best;
  }

  private findNearestFriendlyBuilding(
    playerId: number,
    x: number,
    y: number,
    type: BuildingType
  ): BuildingEntity | null {
    let best: BuildingEntity | null = null;
    let bestDist = Infinity;
    for (const b of this.buildings) {
      if (b.playerId !== playerId || b.type !== type || b.hp <= 0) continue;
      const d = Math.hypot(b.tx + b.size / 2 - x, b.ty + b.size / 2 - y);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  private findNearestOre(
    x: number,
    y: number,
    playerId?: number,
    excludeUnitId?: number
  ): { x: number; y: number } | null {
    const w = this.map.width;
    const h = this.map.height;
    const claimed = new Set<number>();
    if (playerId !== undefined) {
      for (const other of this.units) {
        if (
          other.id !== excludeUnitId &&
          other.playerId === playerId &&
          other.type === 'harvester' &&
          other.order === 'harvest' &&
          other.targetX !== null &&
          other.targetY !== null
        ) {
          const ctx = Math.floor(other.targetX);
          const cty = Math.floor(other.targetY);
          if (ctx >= 0 && cty >= 0 && ctx < w && cty < h) {
            claimed.add(cty * w + ctx);
          }
        }
      }
    }

    const searchBox = (startX: number, endX: number, startY: number, endY: number) => {
      let best: { x: number; y: number } | null = null;
      let bestScore = Infinity;
      for (let ty = startY; ty <= endY; ty++) {
        for (let tx = startX; tx <= endX; tx++) {
          const idx = ty * w + tx;
          if (this.map.ore[idx] > 0) {
            const penalty = claimed.has(idx) ? 3.5 : 0;
            const score = Math.hypot(tx + 0.5 - x, ty + 0.5 - y) + penalty;
            if (score < bestScore) {
              bestScore = score;
              best = { x: tx, y: ty };
            }
          }
        }
      }
      return best;
    };

    const local = searchBox(
      Math.max(0, Math.floor(x) - 18),
      Math.min(w - 1, Math.floor(x) + 18),
      Math.max(0, Math.floor(y) - 18),
      Math.min(h - 1, Math.floor(y) + 18)
    );
    if (local) return local;
    return searchBox(0, w - 1, 0, h - 1);
  }

  exportReplay(id: string, title: string): ReplayData {
    const winner =
      this.winnerPlayerId !== null ? this.getPlayer(this.winnerPlayerId)?.config.name ?? 'Draw' : 'In Progress';
    return {
      id,
      title,
      mapId: this.mapId,
      mode: this.mode,
      seed: this.seed,
      durationTicks: Math.max(1, this.tick),
      winnerName: winner,
      players: this.players.map((p) => p.config),
      commands: this.recordedCommands.slice(0, 1200),
      createdAt: new Date().toISOString(),
      isPublic: true,
    };
  }
}

/**
 * Serializes replay commands to JSON guaranteed to fit within maxChars
 * without cutting mid-token and corrupting the JSON payload.
 */
export function serializeReplayCommandsSafe(commands: RecordedCommand[], maxChars = 118000): string {
  const full = JSON.stringify(commands);
  if (full.length <= maxChars) return full;
  let lo = 0;
  let hi = commands.length;
  let best = '[]';
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = JSON.stringify(commands.slice(0, mid));
    if (candidate.length <= maxChars) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

