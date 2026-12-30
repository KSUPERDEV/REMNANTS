export type NationId = 'alliance' | 'iron' | 'dominion' | 'gti' | 'haavk';
export type MapId =
  | 'iron_crossing'
  | 'red_dunes'
  | 'frostbite_bay'
  | 'emerald_ring'
  | 'obsidian_strait';
export type FpsLimit = 15 | 30 | 60 | 120;
export type GameMode = 'skirmish' | '1v1' | '2v2' | 'ffa4' | 'ffa8' | 'custom';
export type Difficulty = 'easy' | 'normal' | 'hard';

export type BuildingType =
  | 'cy'
  | 'power'
  | 'refinery'
  | 'barracks'
  | 'factory'
  | 'radar'
  | 'tech'
  | 'turret'
  | 'repair';

export type UnitType =
  | 'harvester'
  | 'engineer'
  | 'rifle'
  | 'rocket'
  | 'shock'
  | 'light_tank'
  | 'mbt'
  | 'artillery'
  | 'special'
  | 'mcv';

export type EntityKind = 'building' | 'unit';
export type BuildCategory = 'structures' | 'defense' | 'infantry' | 'vehicles';

export type TileTerrain =
  | 'grass'
  | 'dirt'
  | 'road'
  | 'sand'
  | 'snow'
  | 'basalt'
  | 'water'
  | 'bridge'
  | 'rock';

export interface NationSpec {
  id: NationId;
  name: string;
  nameTh: string;
  color: string;
  accent: string;
  emblemPath: string;
  specialty: string;
  specialUnitName: string;
  specialUnitNameTh: string;
  specialUnitDesc: string;
  turretName: string;
}

export const NATIONS: Record<NationId, NationSpec> = {
  alliance: {
    id: 'alliance',
    name: 'Alliance',
    nameTh: 'พันธมิตร',
    color: '#3f688a',
    accent: '#8cb2cf',
    emblemPath: '/src/assets/images/faction_alliance_1798400491325.jpg',
    specialty: 'Precision optics & chained solar beams',
    specialUnitName: 'Prism Tank',
    specialUnitNameTh: 'รถถังปริซึม',
    specialUnitDesc: 'ยิงลำแสงโซลาร์สะท้อนต่อเนื่องสูงสุด 3 เป้าหมาย',
    turretName: 'Prism Tower',
  },
  iron: {
    id: 'iron',
    name: 'Iron Front',
    nameTh: 'แนวรบเหล็ก',
    color: '#8f342d',
    accent: '#c97b6d',
    emblemPath: '/src/assets/images/faction_iron_1798400493684.jpg',
    specialty: 'Heavy armor, Tesla arcs & twin cannons',
    specialUnitName: 'Mammoth Tank',
    specialUnitNameTh: 'รถถังแมมมอธ',
    specialUnitDesc: 'เกราะหนาสุดขีด ปืนคู่+จรวด พร้อมซ่อมแซมตัวเอง',
    turretName: 'Tesla Coil',
  },
  dominion: {
    id: 'dominion',
    name: 'Dominion',
    nameTh: 'โดมิเนียน',
    color: '#9c7d3c',
    accent: '#d6ba78',
    emblemPath: '/src/assets/images/faction_dominion_1798400492338.jpg',
    specialty: 'Heavy plasma artillery & strike walkers',
    specialUnitName: 'Shogun Walker',
    specialUnitNameTh: 'หุ่นโชกุน',
    specialUnitDesc: 'หุ่นรบปืนใหญ่พลาสม่าคู่ แรงระเบิดวงกว้างทำลายฐาน',
    turretName: 'Plasma Battery',
  },
  gti: {
    id: 'gti',
    name: 'G.T.I',
    nameTh: 'G.T.I',
    color: '#4e6b43',
    accent: '#98b88a',
    emblemPath: '/src/assets/images/faction_gti_1798401964112.jpg',
    specialty: 'Kinetic railguns & long-range armor piercing',
    specialUnitName: 'Railgun Titan',
    specialUnitNameTh: 'หุ่นไททันเรลกัน',
    specialUnitDesc: 'หุ่นรบปืนคู่เรลกันความเร็วสูง เจาะเกราะระยะไกลและทะลุเป้าหมาย',
    turretName: 'Railgun Tower',
  },
  haavk: {
    id: 'haavk',
    name: 'HAAVK',
    nameTh: 'HAAVK',
    color: '#5f4d73',
    accent: '#ad94c4',
    emblemPath: '/src/assets/images/faction_haavk_1798401963935.jpg',
    specialty: 'Stealth aerospace, ion beams & EMP disruption',
    specialUnitName: 'Specter Hover-Tank',
    specialUnitNameTh: 'สเปกเตอร์โฮเวอร์',
    specialUnitDesc: 'รถถังลอยตัวปืนใหญ่ไอออนความเร็วสูง ยิงคลื่น EMP หยุดยูนิตศัตรู',
    turretName: 'Ion Disruptor',
  },
};

export const ALL_NATIONS: NationId[] = ['alliance', 'iron', 'dominion', 'gti', 'haavk'];

export const PLAYER_COLORS: readonly string[] = [
  '#4f6b47', // P1 Olive Drab
  '#8f342d', // P2 Oxide Crimson
  '#3f688a', // P3 Tactical Steel Blue
  '#9c7d3c', // P4 Desert Ochre
  '#5f4d73', // P5 Slate Plum
  '#3f7075', // P6 Maritime Teal
  '#945430', // P7 Burnt Rust
  '#636b70', // P8 Gunmetal Grey
];

export interface BuildingSpec {
  type: BuildingType;
  name: string;
  nameTh: string;
  role: string;
  category: 'structures' | 'defense';
  cost: number;
  buildTicks: number;
  maxHp: number;
  size: number; // footprint in tiles (e.g. 2 = 2x2)
  power: number; // positive produces, negative consumes
  requires: BuildingType[];
  vision: number;
  attackRange?: number;
  damage?: number;
  fireCooldown?: number;
  splash?: number;
  hotkey: string;
}

export const BUILDING_SPECS: Record<BuildingType, BuildingSpec> = {
  cy: {
    type: 'cy',
    name: 'Con. Yard',
    nameTh: 'ฐานบัญชาการ',
    role: 'Core HQ · Base Radius',
    category: 'structures',
    cost: 3000,
    buildTicks: 100,
    maxHp: 1800,
    size: 3,
    power: 20,
    requires: [],
    vision: 9,
    hotkey: 'Q',
  },
  power: {
    type: 'power',
    name: 'Power Plant',
    nameTh: 'โรงไฟฟ้า',
    role: '+120 Power Output',
    category: 'structures',
    cost: 600,
    buildTicks: 48,
    maxHp: 650,
    size: 2,
    power: 120,
    requires: ['cy'],
    vision: 5,
    hotkey: '1',
  },
  refinery: {
    type: 'refinery',
    name: 'Ore Refinery',
    nameTh: 'โรงกลั่นแร่',
    role: '+Harvester · Economy',
    category: 'structures',
    cost: 1400,
    buildTicks: 72,
    maxHp: 950,
    size: 3,
    power: -40,
    requires: ['power'],
    vision: 6,
    hotkey: '2',
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    nameTh: 'ค่ายทหาร',
    role: 'Trains Infantry',
    category: 'structures',
    cost: 500,
    buildTicks: 44,
    maxHp: 600,
    size: 2,
    power: -25,
    requires: ['power'],
    vision: 6,
    hotkey: '3',
  },
  factory: {
    type: 'factory',
    name: 'War Factory',
    nameTh: 'โรงงานรถถัง',
    role: 'Builds Armor & Tanks',
    category: 'structures',
    cost: 1800,
    buildTicks: 84,
    maxHp: 1250,
    size: 3,
    power: -55,
    requires: ['refinery', 'barracks'],
    vision: 7,
    hotkey: '4',
  },
  radar: {
    type: 'radar',
    name: 'Radar Dome',
    nameTh: 'สถานีเรดาร์',
    role: 'Live Radar · Tier 2',
    category: 'structures',
    cost: 1000,
    buildTicks: 64,
    maxHp: 750,
    size: 2,
    power: -50,
    requires: ['refinery'],
    vision: 12,
    hotkey: '5',
  },
  tech: {
    type: 'tech',
    name: 'Tech Center',
    nameTh: 'ศูนย์เทคโนโลยี',
    role: 'Unlocks Special Unit',
    category: 'structures',
    cost: 2000,
    buildTicks: 96,
    maxHp: 850,
    size: 2,
    power: -90,
    requires: ['radar', 'factory'],
    vision: 7,
    hotkey: '6',
  },
  turret: {
    type: 'turret',
    name: 'Defense Turret',
    nameTh: 'ป้อมปืนป้องกัน',
    role: 'Long-Range Base Defense',
    category: 'defense',
    cost: 900,
    buildTicks: 54,
    maxHp: 780,
    size: 1,
    power: -45,
    requires: ['barracks'],
    vision: 8,
    attackRange: 6.8,
    damage: 78,
    fireCooldown: 24,
    splash: 0.7,
    hotkey: '7',
  },
  repair: {
    type: 'repair',
    name: 'Repair Bay',
    nameTh: 'อู่ซ่อมรถถัง',
    role: 'Auto-Repairs Nearby Armor',
    category: 'defense',
    cost: 800,
    buildTicks: 52,
    maxHp: 700,
    size: 2,
    power: -35,
    requires: ['factory'],
    vision: 5,
    hotkey: '8',
  },
};

export interface UnitSpec {
  type: UnitType;
  name: string;
  nameTh: string;
  role: string;
  category: 'infantry' | 'vehicles';
  isInfantry: boolean;
  cost: number;
  buildTicks: number;
  maxHp: number;
  speed: number; // tiles per second
  attackRange: number;
  damage: number;
  fireCooldown: number; // simulation ticks (20Hz)
  splash: number;
  armor: 'light' | 'heavy';
  weapon: 'bullet' | 'rocket' | 'tesla' | 'cannon' | 'heavy_cannon' | 'artillery' | 'prism' | 'mammoth' | 'shogun' | 'railgun' | 'ion' | 'none';
  requires: BuildingType[];
  vision: number;
  hotkey: string;
  radius: number;
}

export const UNIT_SPECS: Record<UnitType, UnitSpec> = {
  rifle: {
    type: 'rifle',
    name: 'Rifle Squad',
    nameTh: 'พลปืนไรเฟิล',
    role: 'Anti-Infantry · Fast',
    category: 'infantry',
    isInfantry: true,
    cost: 150,
    buildTicks: 22,
    maxHp: 110,
    speed: 2.2,
    attackRange: 3.6,
    damage: 14,
    fireCooldown: 10,
    splash: 0,
    armor: 'light',
    weapon: 'bullet',
    requires: ['barracks'],
    vision: 5,
    hotkey: '1',
    radius: 0.24,
  },
  rocket: {
    type: 'rocket',
    name: 'Rocket Trooper',
    nameTh: 'พลจรวด',
    role: 'Anti-Armor · Range',
    category: 'infantry',
    isInfantry: true,
    cost: 300,
    buildTicks: 28,
    maxHp: 120,
    speed: 1.9,
    attackRange: 4.9,
    damage: 36,
    fireCooldown: 24,
    splash: 0.4,
    armor: 'light',
    weapon: 'rocket',
    requires: ['barracks'],
    vision: 6,
    hotkey: '2',
    radius: 0.25,
  },
  shock: {
    type: 'shock',
    name: 'Shock Trooper',
    nameTh: 'หน่วยจู่โจมพิเศษ',
    role: 'Arc / Plasma · Mid-Range',
    category: 'infantry',
    isInfantry: true,
    cost: 480,
    buildTicks: 38,
    maxHp: 195,
    speed: 2.0,
    attackRange: 4.1,
    damage: 54,
    fireCooldown: 22,
    splash: 0.35,
    armor: 'light',
    weapon: 'tesla',
    requires: ['barracks', 'radar'],
    vision: 5.5,
    hotkey: '3',
    radius: 0.28,
  },
  engineer: {
    type: 'engineer',
    name: 'Engineer',
    nameTh: 'วิศวกร',
    role: 'Repairs / Captures Buildings',
    category: 'infantry',
    isInfantry: true,
    cost: 400,
    buildTicks: 32,
    maxHp: 85,
    speed: 2.0,
    attackRange: 0,
    damage: 0,
    fireCooldown: 40,
    splash: 0,
    armor: 'light',
    weapon: 'none',
    requires: ['barracks'],
    vision: 4.5,
    hotkey: '4',
    radius: 0.24,
  },
  harvester: {
    type: 'harvester',
    name: 'Harvester',
    nameTh: 'รถเก็บแร่',
    role: 'Mines Ore & Gems',
    category: 'vehicles',
    isInfantry: false,
    cost: 900,
    buildTicks: 54,
    maxHp: 780,
    speed: 1.75,
    attackRange: 0,
    damage: 0,
    fireCooldown: 20,
    splash: 0,
    armor: 'heavy',
    weapon: 'none',
    requires: ['factory', 'refinery'],
    vision: 4.5,
    hotkey: '1',
    radius: 0.44,
  },
  light_tank: {
    type: 'light_tank',
    name: 'Striker Tank',
    nameTh: 'รถถังเบา',
    role: 'Fast Scout · Skirmish',
    category: 'vehicles',
    isInfantry: false,
    cost: 600,
    buildTicks: 40,
    maxHp: 340,
    speed: 3.15,
    attackRange: 4.6,
    damage: 34,
    fireCooldown: 16,
    splash: 0.3,
    armor: 'heavy',
    weapon: 'cannon',
    requires: ['factory'],
    vision: 6.5,
    hotkey: '2',
    radius: 0.36,
  },
  mbt: {
    type: 'mbt',
    name: 'Main Battle Tank',
    nameTh: 'รถถังหลัก',
    role: 'Armored Frontline',
    category: 'vehicles',
    isInfantry: false,
    cost: 850,
    buildTicks: 52,
    maxHp: 560,
    speed: 2.35,
    attackRange: 5.1,
    damage: 58,
    fireCooldown: 22,
    splash: 0.45,
    armor: 'heavy',
    weapon: 'heavy_cannon',
    requires: ['factory'],
    vision: 6.5,
    hotkey: '3',
    radius: 0.42,
  },
  artillery: {
    type: 'artillery',
    name: 'V3 Artillery',
    nameTh: 'ปืนใหญ่อัตตาจร',
    role: 'Long-Range Siege Splash',
    category: 'vehicles',
    isInfantry: false,
    cost: 1100,
    buildTicks: 62,
    maxHp: 320,
    speed: 1.7,
    attackRange: 8.6,
    damage: 118,
    fireCooldown: 52,
    splash: 1.65,
    armor: 'light',
    weapon: 'artillery',
    requires: ['factory', 'radar'],
    vision: 7,
    hotkey: '4',
    radius: 0.4,
  },
  special: {
    type: 'special',
    name: 'Special Unit',
    nameTh: 'ยูนิตพิเศษประจำชาติ',
    role: 'Nation Super-Heavy',
    category: 'vehicles',
    isInfantry: false,
    cost: 1650,
    buildTicks: 82,
    maxHp: 940,
    speed: 2.05,
    attackRange: 6.8,
    damage: 132,
    fireCooldown: 34,
    splash: 1.3,
    armor: 'heavy',
    weapon: 'prism',
    requires: ['factory', 'tech'],
    vision: 8,
    hotkey: '5',
    radius: 0.48,
  },
  mcv: {
    type: 'mcv',
    name: 'MCV',
    nameTh: 'รถฐานบัญชาการ',
    role: 'Deploys into Con. Yard',
    category: 'vehicles',
    isInfantry: false,
    cost: 2200,
    buildTicks: 90,
    maxHp: 1100,
    speed: 1.35,
    attackRange: 0,
    damage: 0,
    fireCooldown: 40,
    splash: 0,
    armor: 'heavy',
    weapon: 'none',
    requires: ['factory', 'tech'],
    vision: 6,
    hotkey: '6',
    radius: 0.5,
  },
};

export interface PlayerConfig {
  id: number;
  uid?: string;
  name: string;
  nation: NationId;
  color: string;
  team: number;
  isAI: boolean;
  difficulty: Difficulty;
  spawnIndex: number;
}

export interface PlayerState {
  config: PlayerConfig;
  credits: number;
  powerProduced: number;
  powerUsed: number;
  defeated: boolean;
  oreHarvested: number;
  unitsDestroyed: number;
  buildingsDestroyed: number;
  unitsTrained: number;
  buildQueues: {
    structures: { item: BuildingType; progress: number; total: number } | null;
    defense: { item: BuildingType; progress: number; total: number } | null;
    infantry: { item: UnitType; progress: number; total: number; count: number }[];
    vehicles: { item: UnitType; progress: number; total: number; count: number }[];
  };
  readyBuilding: BuildingType | null;
  rallyPoint: { x: number; y: number } | null;
  aiNextThinkTick: number;
  aiAttackTick: number;
}

export interface BuildingEntity {
  id: number;
  playerId: number;
  type: BuildingType;
  tx: number;
  ty: number;
  size: number;
  hp: number;
  maxHp: number;
  turretAngle: number;
  fireCooldown: number;
  hitFlash: number;
  constructAnim: number; // 0..1 pop-in
  repairing: boolean;
}

export interface UnitEntity {
  id: number;
  playerId: number;
  type: UnitType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  turretAngle: number;
  hp: number;
  maxHp: number;
  targetX: number | null;
  targetY: number | null;
  targetEntityId: number | null;
  targetEntityKind: EntityKind | null;
  order: 'idle' | 'move' | 'attack_move' | 'attack' | 'harvest' | 'return_ore' | 'capture';
  fireCooldown: number;
  oreLoad: number;
  harvestTimer: number;
  kills: number;
  veterancy: 0 | 1 | 2;
  hitFlash: number;
  recoil: number;
  walkPhase: number;
  stunTicks: number;
}

export interface ProjectileEntity {
  id: number;
  playerId: number;
  weapon: UnitSpec['weapon'];
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetEntityId: number | null;
  targetEntityKind: EntityKind | null;
  progress: number;
  duration: number;
  damage: number;
  splash: number;
  sourceId: number;
}

export type SimEvent =
  | {
      type: 'explosion';
      x: number;
      y: number;
      size: 'small' | 'medium' | 'large' | 'nuke';
      weapon: string;
    }
  | {
      type: 'muzzle';
      x: number;
      y: number;
      angle: number;
      weapon: string;
    }
  | {
      type: 'beam';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      style: 'prism' | 'tesla' | 'plasma' | 'railgun' | 'ion';
    }
  | {
      type: 'ore_unload';
      playerId: number;
      x: number;
      y: number;
      amount: number;
    }
  | {
      type: 'building_placed';
      playerId: number;
      tx: number;
      ty: number;
      size: number;
    }
  | {
      type: 'unit_ready';
      playerId: number;
      x: number;
      y: number;
      unitType: UnitType;
    }
  | {
      type: 'capture';
      playerId: number;
      tx: number;
      ty: number;
    };

export type GameCommand =
  | {
      cmd: 'queue_building';
      playerId: number;
      buildingType: BuildingType;
    }
  | {
      cmd: 'cancel_building';
      playerId: number;
      category: 'structures' | 'defense';
    }
  | {
      cmd: 'place_building';
      playerId: number;
      buildingType: BuildingType;
      tx: number;
      ty: number;
    }
  | {
      cmd: 'sell_building';
      playerId: number;
      buildingId: number;
    }
  | {
      cmd: 'queue_unit';
      playerId: number;
      unitType: UnitType;
    }
  | {
      cmd: 'move_units';
      playerId: number;
      unitIds: number[];
      x: number;
      y: number;
      attackMove?: boolean;
    }
  | {
      cmd: 'attack_target';
      playerId: number;
      unitIds: number[];
      targetId: number;
      targetKind: EntityKind;
    }
  | {
      cmd: 'stop_units';
      playerId: number;
      unitIds: number[];
    }
  | {
      cmd: 'deploy_mcv';
      playerId: number;
      unitId: number;
    }
  | {
      cmd: 'set_rally';
      playerId: number;
      x: number;
      y: number;
    };

export interface RecordedCommand {
  tick: number;
  command: GameCommand;
}

export interface ReplayData {
  id: string;
  title: string;
  mapId: MapId;
  mode: GameMode;
  seed: number;
  durationTicks: number;
  winnerName: string;
  players: PlayerConfig[];
  commands: RecordedCommand[];
  createdAt: string;
  isPublic?: boolean;
  ownerUid?: string;
}

export interface MapMeta {
  id: MapId;
  name: string;
  nameTh: string;
  theme: 'temperate' | 'desert' | 'snow' | 'highland' | 'volcanic';
  description: string;
  maxPlayers: number;
  size: number;
  palette: {
    baseA: string;
    baseB: string;
    dirt: string;
    road: string;
    water: string;
    waterDeep: string;
    rock: string;
    rockTop: string;
    bridge: string;
  };
}

export interface MapData {
  meta: MapMeta;
  width: number;
  height: number;
  terrain: TileTerrain[];
  ore: Uint16Array; // 0 = empty, 1..900 gold ore, 1001..2000 gem ore
  spawns: { x: number; y: number }[];
}

export const SIM_TICK_RATE = 20; // 20 Hz deterministic tick
export const SIM_DT = 1 / SIM_TICK_RATE;
export const TILE_W = 64;
export const TILE_H = 32;
