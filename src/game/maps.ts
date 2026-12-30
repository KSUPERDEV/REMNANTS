import type { MapData, MapId, MapMeta, TileTerrain } from './types';

export const MAP_SIZE = 60;

export const MAP_LIST: MapMeta[] = [
  {
    id: 'iron_crossing',
    name: 'Iron Crossing',
    nameTh: 'สะพานเหล็ก',
    theme: 'snow',
    description: 'Muddy European winter crossing with concrete bridges and wet cracked asphalt.',
    maxPlayers: 8,
    size: MAP_SIZE,
    palette: {
      baseA: '#c6cbcd', // Dirty overcast snow
      baseB: '#c0c5c7', // Subtle compacted slush drift
      dirt: '#5c4e3e', // Churned European mud
      road: '#383b3f', // Wet cracked asphalt
      water: '#435159', // Overcast slate river
      waterDeep: '#2b353b',
      rock: '#4a4e50', // Weathered concrete/slate rock
      rockTop: '#767b7c',
      bridge: '#585b5e',
    },
  },
  {
    id: 'red_dunes',
    name: 'Red Dunes',
    nameTh: 'ทะเลทรายเพลิง',
    theme: 'desert',
    description: 'Arid ochre canyon plateau with weathered military highways.',
    maxPlayers: 8,
    size: MAP_SIZE,
    palette: {
      baseA: '#9b8768',
      baseB: '#958264',
      dirt: '#6f5a40',
      road: '#4b4741',
      water: '#446364',
      waterDeep: '#2d4546',
      rock: '#635140',
      rockTop: '#856e57',
      bridge: '#666057',
    },
  },
  {
    id: 'frostbite_bay',
    name: 'Frostbite Bay',
    nameTh: 'อ่าวน้ำแข็ง',
    theme: 'snow',
    description: 'Deep winter archipelago with frozen causeways and mud-tracked outposts.',
    maxPlayers: 8,
    size: MAP_SIZE,
    palette: {
      baseA: '#cfd5da',
      baseB: '#c8cfd5',
      dirt: '#5d554c',
      road: '#373c42',
      water: '#3d515f',
      waterDeep: '#283640',
      rock: '#4d565e',
      rockTop: '#848e96',
      bridge: '#5b6168',
    },
  },
  {
    id: 'emerald_ring',
    name: 'Emerald Ring',
    nameTh: 'วงแหวนมรกต',
    theme: 'highland',
    description: 'Overcast Central European pine valley with mud roads and stone bridges.',
    maxPlayers: 8,
    size: MAP_SIZE,
    palette: {
      baseA: '#546148',
      baseB: '#4a563f',
      dirt: '#5c4e3e',
      road: '#3d4042',
      water: '#3e5356',
      waterDeep: '#29383a',
      rock: '#474c48',
      rockTop: '#6a706b',
      bridge: '#585c59',
    },
  },
  {
    id: 'obsidian_strait',
    name: 'Obsidian Strait',
    nameTh: 'ช่องแคบหินอัคนี',
    theme: 'volcanic',
    description: 'Scorched industrial strait with charred concrete bridges and ash ridges.',
    maxPlayers: 8,
    size: MAP_SIZE,
    palette: {
      baseA: '#4d4a46',
      baseB: '#43403c',
      dirt: '#574a3e',
      road: '#333538',
      water: '#34464f',
      waterDeep: '#212e34',
      rock: '#312e2c',
      rockTop: '#57524e',
      bridge: '#4e5255',
    },
  },
];

export function getMapMeta(mapId: MapId): MapMeta {
  return MAP_LIST.find((m) => m.id === mapId) ?? MAP_LIST[0];
}

function getBaseTerrain(theme: MapMeta['theme']): TileTerrain {
  switch (theme) {
    case 'desert':
      return 'sand';
    case 'snow':
      return 'snow';
    case 'volcanic':
      return 'basalt';
    default:
      return 'grass';
  }
}

/** 8 symmetrically distributed perimeter spawn points on a 60x60 map */
function buildSymmetricSpawns(size: number): { x: number; y: number }[] {
  const m = 8;
  const c = Math.floor(size / 2);
  return [
    { x: m, y: size - m }, // 0 SW (primary player)
    { x: size - m, y: m }, // 1 NE (primary rival in 1v1)
    { x: m, y: m }, // 2 NW
    { x: size - m, y: size - m }, // 3 SE
    { x: c, y: size - m }, // 4 S
    { x: c, y: m }, // 5 N
    { x: m, y: c }, // 6 W
    { x: size - m, y: c }, // 7 E
  ];
}

function setTile(terrain: TileTerrain[], w: number, x: number, y: number, t: TileTerrain) {
  if (x < 0 || y < 0 || x >= w || y >= w) return;
  terrain[y * w + x] = t;
}

function paintDisk(
  terrain: TileTerrain[],
  w: number,
  cx: number,
  cy: number,
  radius: number,
  t: TileTerrain
) {
  const r2 = radius * radius;
  for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      if (dx * dx + dy * dy <= r2) {
        setTile(terrain, w, cx + dx, cy + dy, t);
      }
    }
  }
}

function paintOrePatch(
  terrain: TileTerrain[],
  ore: Uint16Array,
  w: number,
  cx: number,
  cy: number,
  radius: number,
  isGem: boolean
) {
  const r2 = radius * radius;
  for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 1 || ty < 1 || tx >= w - 1 || ty >= w - 1) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const idx = ty * w + tx;
        const cur = terrain[idx];
        if (cur === 'water' || cur === 'rock' || cur === 'bridge') continue;
        ore[idx] = isGem ? 1400 : 650;
      }
    }
  }
}

export function generateMap(mapId: MapId): MapData {
  const meta = getMapMeta(mapId);
  const size = meta.size;
  const base = getBaseTerrain(meta.theme);
  const terrain: TileTerrain[] = new Array(size * size).fill(base);
  const ore = new Uint16Array(size * size);
  const spawns = buildSymmetricSpawns(size);
  const mid = Math.floor(size / 2);

  if (mapId === 'iron_crossing') {
    // Diagonal river across the center with 3 steel bridges
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dist = Math.abs(x + y - (size - 1));
        if (dist <= 2) setTile(terrain, size, x, y, 'water');
        else if (dist === 3) setTile(terrain, size, x, y, 'dirt');
      }
    }
    // 3 bridges
    const bridgeCenters = [
      { x: mid, y: mid },
      { x: 14, y: size - 15 },
      { x: size - 15, y: 14 },
    ];
    for (const bc of bridgeCenters) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (Math.abs(dx - dy) <= 1) {
            setTile(terrain, size, bc.x + dx, bc.y + dy, 'bridge');
          }
        }
      }
    }
    // Cross roads
    for (let i = 6; i < size - 6; i++) {
      if (terrain[mid * size + i] !== 'water') setTile(terrain, size, i, mid, 'road');
      if (terrain[i * size + mid] !== 'water') setTile(terrain, size, mid, i, 'road');
    }
    // Central rocks flanking mid bridge
    paintDisk(terrain, size, 22, 22, 2.2, 'rock');
    paintDisk(terrain, size, 37, 37, 2.2, 'rock');
    // Central gems
    paintOrePatch(terrain, ore, size, mid - 7, mid + 6, 2.8, true);
    paintOrePatch(terrain, ore, size, mid + 6, mid - 7, 2.8, true);
  } else if (mapId === 'red_dunes') {
    // Canyon ridges forming tactical lanes
    paintDisk(terrain, size, 21, 18, 3.2, 'rock');
    paintDisk(terrain, size, 38, 41, 3.2, 'rock');
    paintDisk(terrain, size, 18, 38, 2.8, 'rock');
    paintDisk(terrain, size, 41, 21, 2.8, 'rock');
    // Oasis pools
    paintDisk(terrain, size, 14, mid, 2.3, 'water');
    paintDisk(terrain, size, size - 14, mid, 2.3, 'water');
    // Central dirt crossroads & rich gem plateau
    paintDisk(terrain, size, mid, mid, 8, 'dirt');
    paintOrePatch(terrain, ore, size, mid, mid, 3.6, true);
    paintOrePatch(terrain, ore, size, mid, 16, 2.6, false);
    paintOrePatch(terrain, ore, size, mid, size - 16, 2.6, false);
  } else if (mapId === 'frostbite_bay') {
    // Frozen cross channels leaving a central island and 4 outer bays
    for (let i = 0; i < size; i++) {
      const w = Math.abs(i - mid);
      if (w >= 9) {
        setTile(terrain, size, mid, i, 'water');
        setTile(terrain, size, mid - 1, i, 'water');
        setTile(terrain, size, mid + 1, i, 'water');
        setTile(terrain, size, i, mid, 'water');
        setTile(terrain, size, i, mid - 1, 'water');
        setTile(terrain, size, i, mid + 1, 'water');
      }
    }
    // Bridges across each channel
    for (const pos of [12, 22, 37, 47]) {
      for (let d = -2; d <= 2; d++) {
        for (let k = -1; k <= 1; k++) {
          setTile(terrain, size, mid + d, pos + k, 'bridge');
          setTile(terrain, size, pos + k, mid + d, 'bridge');
        }
      }
    }
    paintDisk(terrain, size, mid, mid, 5.5, 'road');
    paintOrePatch(terrain, ore, size, mid, mid, 3.5, true);
  } else if (mapId === 'emerald_ring') {
    // Circular ore belt + inner pond with 4 bridges
    paintDisk(terrain, size, mid, mid, 5.5, 'water');
    paintDisk(terrain, size, mid, mid, 2.4, 'grass');
    for (let k = -1; k <= 1; k++) {
      for (let d = -6; d <= 6; d++) {
        setTile(terrain, size, mid + d, mid + k, 'bridge');
        setTile(terrain, size, mid + k, mid + d, 'bridge');
      }
    }
    // Ring road
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dist = Math.hypot(x - mid, y - mid);
        if (dist >= 16 && dist <= 18) setTile(terrain, size, x, y, 'road');
        if (dist >= 11 && dist <= 13 && (x + y) % 2 === 0 && terrain[y * size + x] !== 'water' && terrain[y * size + x] !== 'rock' && terrain[y * size + x] !== 'bridge') {
          ore[y * size + x] = dist < 12 ? 1200 : 650;
        }
      }
    }
    paintOrePatch(terrain, ore, size, mid, mid, 2.1, true);
    paintDisk(terrain, size, 17, 17, 2.3, 'rock');
    paintDisk(terrain, size, 42, 42, 2.3, 'rock');
    paintDisk(terrain, size, 17, 42, 2.3, 'rock');
    paintDisk(terrain, size, 42, 17, 2.3, 'rock');
  } else {
    // obsidian_strait: vertical basalt straits dividing East & West with center island
    for (let y = 0; y < size; y++) {
      for (let x = mid - 5; x <= mid + 5; x++) {
        const distCenter = Math.hypot(x - mid, y - mid);
        if (distCenter > 7.5) {
          setTile(terrain, size, x, y, 'water');
        }
      }
    }
    // 4 heavy bridges connecting East/West flanks
    for (const by of [10, 20, 39, 49]) {
      for (let x = mid - 6; x <= mid + 6; x++) {
        for (let dy = -1; dy <= 1; dy++) {
          setTile(terrain, size, x, by + dy, 'bridge');
        }
      }
    }
    paintDisk(terrain, size, mid, mid, 6.8, 'dirt');
    paintOrePatch(terrain, ore, size, mid, mid, 3.6, true);
    paintDisk(terrain, size, 18, 22, 2.4, 'rock');
    paintDisk(terrain, size, 41, 37, 2.4, 'rock');
  }

  // Clear flat base aprons & guarantee starter gold ore near every single spawn (1–8 players)
  for (const sp of spawns) {
    paintDisk(terrain, size, sp.x, sp.y, 6, meta.theme === 'temperate' ? 'dirt' : base);
    // Erase rocks/water inside spawn zone
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const tx = sp.x + dx;
        const ty = sp.y + dy;
        if (tx >= 0 && ty >= 0 && tx < size && ty < size) {
          const cur = terrain[ty * size + tx];
          if (cur === 'water' || cur === 'rock') {
            terrain[ty * size + tx] = base;
          }
        }
      }
    }
    // Guarantee clean ore field offset away from central water channels/straits
    const ox = sp.x === mid ? (sp.y < mid ? -8 : 8) : sp.x < mid ? 6 : -6;
    const oy = sp.y === mid ? (sp.x < mid ? -6 : 6) : sp.y < mid ? 4 : -4;
    // Clear small dry apron under the guaranteed starter ore patch on strait/channel maps
    paintDisk(terrain, size, sp.x + ox, sp.y + oy, 2.8, meta.theme === 'temperate' ? 'dirt' : base);
    paintOrePatch(terrain, ore, size, sp.x + ox, sp.y + oy, 2.8, false);
    // Keep exact CY & starting units area free of ore
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tx = sp.x + dx;
        const ty = sp.y + dy;
        if (tx >= 0 && ty >= 0 && tx < size && ty < size) {
          ore[ty * size + tx] = 0;
        }
      }
    }
  }

  return { meta, width: size, height: size, terrain, ore, spawns };
}

export function isWalkableTerrain(t: TileTerrain): boolean {
  return Boolean(t) && t !== 'water' && t !== 'rock';
}

export function isBuildableTerrain(t: TileTerrain): boolean {
  return Boolean(t) && t !== 'water' && t !== 'rock' && t !== 'bridge';
}
