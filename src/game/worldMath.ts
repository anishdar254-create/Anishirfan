import { WORLD_HALF_SIZE } from './types';

// Simple deterministic hash noise (zero external deps, identical across terrain/physics/minimap)
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  surface: 'asphalt' | 'cobble' | 'dirt';
}

// Primary connected Srinagar & Valley road network
export const ROAD_SEGMENTS: RoadSegment[] = [
  // Residency Road & Lal Chowk to Dal Gate
  { x1: -205, z1: 108, x2: -150, z2: 108, width: 12, surface: 'asphalt' },
  { x1: -150, z1: 108, x2: -32, z2: 100, width: 13, surface: 'asphalt' },
  // Boulevard Road hugging south/east Dal Lake shore
  { x1: -32, z1: 100, x2: 52, z2: 106, width: 12, surface: 'asphalt' },
  { x1: 52, z1: 106, x2: 128, z2: 104, width: 12, surface: 'asphalt' },
  { x1: 128, z1: 104, x2: 162, z2: 42, width: 11, surface: 'asphalt' },
  { x1: 162, z1: 42, x2: 168, z2: -42, width: 11, surface: 'asphalt' },
  { x1: 168, z1: -42, x2: 164, z2: -128, width: 11, surface: 'asphalt' },
  { x1: 164, z1: -128, x2: 160, z2: -195, width: 11, surface: 'asphalt' },
  // North shore road from Shalimar to Hazratbal
  { x1: 160, z1: -195, x2: 75, z2: -212, width: 10, surface: 'asphalt' },
  { x1: 75, z1: -212, x2: -24, z2: -196, width: 11, surface: 'asphalt' },
  { x1: -24, z1: -196, x2: -115, z2: -155, width: 10, surface: 'asphalt' },
  // West connector: Hazratbal -> Old Srinagar -> Lal Chowk
  { x1: -115, z1: -155, x2: -195, z2: -62, width: 10, surface: 'asphalt' },
  { x1: -195, z1: -62, x2: -206, z2: 15, width: 9.5, surface: 'cobble' },
  { x1: -206, z1: 15, x2: -176, z2: 68, width: 10, surface: 'asphalt' },
  { x1: -176, z1: 68, x2: -150, z2: 108, width: 11, surface: 'asphalt' },
  // Old Srinagar cross lanes
  { x1: -232, z1: -28, x2: -165, z2: -28, width: 7.5, surface: 'cobble' },
  { x1: -205, z1: -60, x2: -205, z2: 12, width: 7.5, surface: 'cobble' },
  // Srinagar–Kunzer–Tangmarg–Gulmarg Highway corridor
  { x1: -195, z1: -62, x2: -248, z2: -116, width: 10.5, surface: 'asphalt' },
  { x1: -248, z1: -116, x2: -290, z2: -168, width: 10.5, surface: 'asphalt' },
  { x1: -290, z1: -168, x2: -325, z2: -220, width: 10, surface: 'dirt' },
  // Kunzer & Tangmarg local bazaar spurs
  { x1: -264, z1: -102, x2: -232, z2: -128, width: 7.5, surface: 'cobble' },
  { x1: -306, z1: -156, x2: -274, z2: -180, width: 8, surface: 'cobble' },
  // Rajbagh residential avenues connecting Lal Chowk, Dal Gate & Boulevard
  { x1: -150, z1: 108, x2: -116, z2: 162, width: 10.5, surface: 'asphalt' },
  { x1: -116, z1: 162, x2: -46, z2: 162, width: 10.5, surface: 'asphalt' },
  { x1: -46, z1: 162, x2: -32, z2: 100, width: 10.5, surface: 'asphalt' },
  { x1: -46, z1: 162, x2: 52, z2: 106, width: 9.5, surface: 'asphalt' },
  { x1: -98, z1: 136, x2: -52, z2: 188, width: 8.0, surface: 'cobble' },
  // NH-1 Srinagar–Magam–Pattan–Baramulla–Sopore–Handwara Valley Highway
  { x1: -150, z1: 108, x2: -214, z2: 84, width: 11, surface: 'asphalt' },
  { x1: -214, z1: 84, x2: -276, z2: 54, width: 11, surface: 'asphalt' },
  { x1: -276, z1: 54, x2: -362, z2: 12, width: 11, surface: 'asphalt' },
  { x1: -362, z1: 12, x2: -452, z2: -16, width: 11, surface: 'asphalt' },
  { x1: -452, z1: -16, x2: -462, z2: -114, width: 10.5, surface: 'asphalt' },
  { x1: -462, z1: -114, x2: -492, z2: -206, width: 10, surface: 'asphalt' },
  // Cross-valley links (Magam–Kunzer & Sopore–Kunzer Apple Highway)
  { x1: -276, z1: 54, x2: -248, z2: -116, width: 9.5, surface: 'asphalt' },
  { x1: -462, z1: -114, x2: -248, z2: -116, width: 9.5, surface: 'asphalt' },
  { x1: -362, z1: 12, x2: -290, z2: -168, width: 8.5, surface: 'dirt' },
  // Pahalgam valley road
  { x1: 128, z1: 104, x2: 196, z2: 136, width: 9, surface: 'dirt' },
  { x1: 196, z1: 136, x2: 256, z2: 162, width: 9, surface: 'dirt' },
  { x1: 256, z1: 162, x2: 305, z2: 190, width: 10, surface: 'dirt' },
  // Sonamarg mountain pass road
  { x1: 160, z1: -195, x2: 222, z2: -238, width: 8.5, surface: 'dirt' },
  { x1: 222, z1: -238, x2: 274, z2: -268, width: 8.5, surface: 'dirt' },
  { x1: 274, z1: -268, x2: 310, z2: -295, width: 10, surface: 'dirt' },
  // Access roads for Schools, Stadiums, Army Camps & Construction Sites
  { x1: -116, z1: 162, x2: -118, z2: 204, width: 8.5, surface: 'asphalt' }, // Govt Higher Secondary School Srinagar
  { x1: -150, z1: 108, x2: -148, z2: 186, width: 9.0, surface: 'asphalt' }, // Bakshi Football Stadium
  { x1: 52, z1: 106, x2: 92, z2: 148, width: 8.5, surface: 'asphalt' },    // Kashmir Degree College & Basketball Court
  { x1: 162, z1: 42, x2: 196, z2: 62, width: 9.0, surface: 'asphalt' },     // Sher-i-Kashmir Cricket Stadium
  { x1: 75, z1: -212, x2: 112, z2: -222, width: 9.0, surface: 'asphalt' },  // Chinar Ridge Army Camp
  { x1: -248, z1: -116, x2: -222, z2: -158, width: 8.0, surface: 'asphalt' }, // Chinar Valley Private School
  { x1: -325, z1: -220, x2: -368, z2: -196, width: 8.5, surface: 'dirt' },  // Apharwat Alpine Army Garrison
  { x1: -452, z1: -16, x2: -418, z2: -42, width: 8.0, surface: 'asphalt' }, // Baramulla Basketball Court
  // Nawgam (Nowgam) Railway Station, Forecourt & Level Crossing Road Network
  { x1: -116, z1: 162, x2: -95, z2: 256, width: 10.0, surface: 'asphalt' }, // Rajbagh–Nawgam Station Approach
  { x1: -195, z1: 256, x2: 12, z2: 256, width: 10.0, surface: 'asphalt' },  // Nawgam Bazaar & Station Front Road
  { x1: -116, z1: 256, x2: -95, z2: 274, width: 11.5, surface: 'asphalt' }, // Station Forecourt Entry Drive
  { x1: -95, z1: 274, x2: -74, z2: 256, width: 11.5, surface: 'asphalt' },  // Station Forecourt Exit Drive
  { x1: -20, z1: 256, x2: -20, z2: 392, width: 9.5, surface: 'asphalt' },   // Nawgam Level Crossing Gate Road
  { x1: -20, z1: 372, x2: -175, z2: 372, width: 8.5, surface: 'asphalt' },  // South Nawgam Residential Lane
  // Budgam Highway Link & Central Town Bazaar Road
  { x1: -195, z1: 256, x2: -288, z2: 256, width: 10.0, surface: 'asphalt' },
  { x1: -276, z1: 256, x2: -276, z2: 54, width: 9.5, surface: 'asphalt' },
  // Player's Traditional Kashmiri Heritage House driveway spur
  { x1: 10, z1: 130, x2: 10, z2: 156, width: 7.5, surface: 'cobble' },
];

export const RAIL_TRACK_Z = [316, 324, 332] as const;
export const RAIL_CORRIDOR_HALF_LEN = 460;
export const RAIL_CROSSING_X = -20;
export const NOWGAM_STATION_POS = { x: -95, z: 288 } as const;

export function distToSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return Math.hypot(px - cx, pz - cz);
}

export function closestRoadSurface(x: number, z: number): { dist: number; segment: RoadSegment } {
  let bestDist = Infinity;
  let bestSeg = ROAD_SEGMENTS[0];
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
    if (d - s.width * 0.5 < bestDist - bestSeg.width * 0.5) {
      bestDist = d;
      bestSeg = s;
    }
  }
  return { dist: bestDist, segment: bestSeg };
}

// Smoothstep helper
function sstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Dal Lake organic basin mask: returns 1.0 in deep center, 0.0 on shore/land
export function dalLakeMask(x: number, z: number): number {
  // Primary Dal Lake ellipse centered near (28, -28)
  const dx = (x - 28) / 118;
  const dz = (z + 28) / 112;
  const lobe1 = Math.sqrt(dx * dx + dz * dz);

  // Northern lobe toward Hazratbal
  const dx2 = (x + 28) / 62;
  const dz2 = (z + 98) / 56;
  const lobe2 = Math.sqrt(dx2 * dx2 + dz2 * dz2);

  // Southern arm reaching Dal Gate
  const dx3 = (x + 28) / 48;
  const dz3 = (z - 38) / 46;
  const lobe3 = Math.sqrt(dx3 * dx3 + dz3 * dz3);

  // Subtle organic shoreline wobble
  const wobble = (fbm(x * 0.015 + 7.3, z * 0.015 - 3.1, 3) - 0.5) * 0.22;
  const minDist = Math.min(lobe1, lobe2, lobe3) + wobble;

  // Exclude Char Chinar central island near (48, -28)
  const islandDist = Math.hypot((x - 48) / 15, (z + 28) / 13);
  const islandCut = sstep(0.65, 1.15, islandDist);

  return (1 - sstep(0.76, 1.02, minDist)) * islandCut;
}

export function isOnCharChinarIsland(x: number, z: number): boolean {
  return Math.hypot((x - 48) / 14, (z + 28) / 12) < 1;
}

// Base height without road flattening (used to blend roads smoothly into hills)
function rawTerrainHeight(x: number, z: number): number {
  const n = fbm(x * 0.006 + 11.2, z * 0.006 + 4.7, 4);
  const nFine = fbm(x * 0.025, z * 0.025, 2);

  // Flat gentle valley floor around Srinagar/Dal Lake
  let h = 2.0 + (n - 0.45) * 3.0;

  // Dal Lake carving
  const lake = dalLakeMask(x, z);
  if (lake > 0.001) {
    h = h * (1 - lake) + -3.8 * lake;
  }

  // Char Chinar island rises softly above water
  const island = 1 - sstep(0.45, 1.08, Math.hypot((x - 48) / 15, (z + 28) / 13));
  if (island > 0.001) {
    h = Math.max(h, island * 2.1 - 0.3);
  }

  // Flat pads for key districts/landmarks
  const flatten = (cx: number, cz: number, inner: number, outer: number, targetH: number) => {
    const d = Math.hypot(x - cx, z - cz);
    const w = 1 - sstep(inner, outer, d);
    h = h * (1 - w) + targetH * w;
  };

  flatten(-150, 108, 42, 68, 2.2); // Lal Chowk
  flatten(-32, 96, 22, 42, 1.9); // Dal Gate
  flatten(-205, -28, 38, 62, 2.3); // Old Srinagar
  flatten(75, 106, 24, 52, 2.1); // Boulevard
  flatten(128, 104, 18, 36, 2.2); // Boulevard East
  flatten(-24, -182, 28, 52, 2.0); // Hazratbal
  flatten(196, -42, 30, 56, 4.2); // Nishat Garden terrace
  flatten(192, -188, 30, 56, 4.2); // Shalimar Bagh terrace
  flatten(-248, -116, 22, 42, 5.2); // Kunzer market town pad
  flatten(-290, -168, 22, 42, 10.4); // Tangmarg pine gateway pad
  flatten(-78, 162, 40, 66, 2.2); // Rajbagh residential & hotel district
  flatten(10, 168, 24, 38, 2.2); // Player's Traditional Kashmiri Heritage House pad
  flatten(-230, -134, 15, 28, 5.2); // Kunzer Police Station terrace
  flatten(-308, -176, 15, 28, 10.4); // Tangmarg Police Station terrace
  flatten(-272, -148, 13, 24, 9.2); // Tangmarg Petrol Pump apron
  flatten(-276, 54, 28, 52, 2.8); // Magam market hub
  flatten(-362, 12, 30, 56, 3.2); // Pattan NH-1 town
  flatten(-452, -16, 40, 68, 3.4); // Baramulla Jhelum valley city
  flatten(-462, -114, 34, 62, 4.0); // Sopore Apple Town
  flatten(-492, -206, 32, 58, 6.4); // Handwara northern pine valley
  flatten(-432, -4, 15, 26, 3.4); // Baramulla Police Station pad
  flatten(-442, -124, 15, 26, 4.0); // Sopore Police Station pad
  // Schools, Stadiums, Army Camps & Construction Site level pads
  flatten(-118, 204, 24, 42, 2.2);   // Govt Higher Secondary School Srinagar
  flatten(-222, -158, 22, 38, 5.4);  // Chinar Valley Public School (Kunzer–Tangmarg)
  flatten(92, 148, 24, 42, 2.2);     // Kashmir Degree College & Basketball Court
  flatten(-148, 186, 30, 50, 2.2);   // Bakshi Football Stadium
  flatten(196, 62, 34, 56, 2.4);     // Sher-i-Kashmir Cricket Stadium
  flatten(-418, -42, 16, 30, 3.4);   // Baramulla Basketball Court
  flatten(112, -222, 28, 48, 3.2);   // Chinar Ridge Army Camp
  flatten(-368, -196, 24, 42, 18.5); // Apharwat Alpine Army Garrison
  flatten(-186, 78, 14, 26, 2.2);    // Lal Chowk Tower Construction Site
  flatten(-38, 184, 14, 26, 2.2);    // Rajbagh Annex Construction Site
  flatten(-214, -98, 13, 24, 4.8);   // Kunzer Plaza Construction Site
  flatten(-264, -178, 13, 24, 9.8);  // Tangmarg Overpass Construction Site
  flatten(-356, -214, 14, 26, 18.5); // Gulmarg Lodge Construction Site
  // Nawgam Railway Station, Forecourt, Level Crossing & Neighborhood
  flatten(-95, 292, 68, 98, 2.2);
  flatten(-20, 310, 34, 58, 2.2);
  flatten(-145, 368, 34, 58, 2.2);
  flatten(-276, 256, 30, 54, 2.2); // Budgam railway & broadcast town pad
  if (Math.abs(x) < 478) {
    const rx = 1 - sstep(446, 478, Math.abs(x));
    const rz = 1 - sstep(13, 26, Math.abs(z - 324));
    const rw = rx * rz;
    if (rw > 0.001) {
      h = h * (1 - rw) + 2.2 * rw;
    }
  }

  // Mountain zones inside playable world
  const addPeakPlateau = (cx: number, cz: number, inner: number, outer: number, targetH: number) => {
    const d = Math.hypot(x - cx, z - cz);
    const w = 1 - sstep(inner, outer, d);
    if (w > 0.001) {
      const hillH = targetH + (nFine - 0.5) * 1.4;
      h = h * (1 - w) + Math.max(h, hillH) * w;
    }
  };

  // Gulmarg alpine snow plateau (NW)
  addPeakPlateau(-325, -220, 42, 130, 18.5);
  // Kongdoori Phase 1 mid-station terrace (3,080 m)
  flatten(-382, -274, 17, 36, 44.0);
  // Apharwat Peak Phase 2 summit terrace (3,980 m)
  flatten(-422, -324, 18, 38, 78.0);
  // Pahalgam pine meadow (SE)
  addPeakPlateau(305, 190, 40, 130, 13.0);
  // Sonamarg glacial valley plateau (NE)
  addPeakPlateau(310, -295, 42, 140, 21.5);

  // Subtle Zabarwan / Pir Panjal mountain rim framing the entire horizon
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rimStart = 505;
  if (edgeDist > rimStart) {
    const rimT = sstep(rimStart, WORLD_HALF_SIZE + 260, edgeDist);
    const ridgeNoise = 0.55 + 0.7 * fbm(x * 0.0085 + 2.1, z * 0.0085 - 5.4, 4);
    const sharpPeak = Math.pow(Math.abs(Math.sin(x * 0.011 + z * 0.007) * Math.cos(z * 0.013 - x * 0.006)), 0.7);
    const mountainH = rimT * rimT * (145 * ridgeNoise + 75 * sharpPeak);
    h += mountainH;
  }

  // Extra dramatic distant peak cluster behind Nishat/Shalimar (Zabarwan Range)
  const zab = 1 - sstep(60, 260, Math.hypot((x - 410) * 0.85, (z + 90) * 0.55));
  h += zab * (48 + nFine * 18);

  // Dramatic snow-covered Apharwat Range towering behind Gulmarg Gondola
  const gulRidge = 1 - sstep(60, 240, Math.hypot((x + 475) * 0.72, (z + 365) * 0.7));
  h += gulRidge * (96 + nFine * 28);

  // Keep Kongdoori, Apharwat & Gulmarg Police Station pads crisp and level after ridge additions
  flatten(-338, -228, 12, 22, 18.5);
  flatten(-298, -222, 15, 26, 18.5);
  flatten(-382, -274, 13, 24, 44.0);
  flatten(-422, -324, 14, 26, 78.0);
  flatten(-368, -196, 24, 38, 18.5);
  flatten(-356, -214, 14, 24, 18.5);

  return h;
}

export function groundHeightAt(x: number, z: number): number {
  let h = rawTerrainHeight(x, z);
  // Keep roads smooth and flush with gentle height transition
  const { dist, segment } = closestRoadSurface(x, z);
  if (dist < segment.width * 0.5 + 3.5) {
    const edgeW = 1 - sstep(segment.width * 0.45, segment.width * 0.5 + 3.5, dist);
    if (h < 1.35) {
      h = h * (1 - edgeW) + 1.55 * edgeW;
    }
  }
  return h;
}

export function groundNormalAt(x: number, z: number): [number, number, number] {
  const e = 1.2;
  const hL = groundHeightAt(x - e, z);
  const hR = groundHeightAt(x + e, z);
  const hD = groundHeightAt(x, z - e);
  const hU = groundHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function isWaterAt(x: number, z: number): boolean {
  return groundHeightAt(x, z) < -0.15;
}

const WOODEN_PIERS: readonly { x: number; z: number; hw: number; hd: number; cos: number; sin: number; topY: number }[] = [
  { x: -32, z: 74, hw: 4.1, hd: 14.1, cos: 1, sin: 0, topY: 0.725 },
  { x: -18, z: -124, hw: 4.1, hd: 11.1, cos: 1, sin: 0, topY: 0.725 },
  { x: 78, z: 86, hw: 3.1, hd: 9.1, cos: Math.cos(-0.2), sin: Math.sin(-0.2), topY: 0.725 },
];

export interface WalkableDeck {
  x: number;
  z: number;
  hw: number;
  hd: number;
  cos: number;
  sin: number;
  topY: number;
}

export interface WalkableRamp {
  x: number;
  z: number;
  hw: number;
  hd: number;
  cos: number;
  sin: number;
  yStart: number; // at local z = -hd
  yEnd: number;   // at local z = +hd
}

export interface DynamicPlatform {
  x: number;
  z: number;
  hw: number;
  hd: number;
  cos: number;
  sin: number;
  getTopY: () => number;
  isActive?: () => boolean;
}

const INTERIOR_DECKS: WalkableDeck[] = [];
const INTERIOR_RAMPS: WalkableRamp[] = [];
const DYNAMIC_PLATFORMS: DynamicPlatform[] = [];

export function clearInteriorWalkables(): void {
  INTERIOR_DECKS.length = 0;
  INTERIOR_RAMPS.length = 0;
  DYNAMIC_PLATFORMS.length = 0;
}

export function registerWalkableDeck(deck: WalkableDeck): void {
  INTERIOR_DECKS.push(deck);
}

export function registerWalkableRamp(ramp: WalkableRamp): void {
  INTERIOR_RAMPS.push(ramp);
}

export function registerDynamicPlatform(platform: DynamicPlatform): void {
  DYNAMIC_PLATFORMS.push(platform);
}

export function walkableSurfaceHeightAt(x: number, z: number, currentY?: number): number {
  let h = groundHeightAt(x, z);
  for (let i = 0; i < WOODEN_PIERS.length; i++) {
    const p = WOODEN_PIERS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const lx = dx * p.cos - dz * p.sin;
    const lz = dx * p.sin + dz * p.cos;
    if (Math.abs(lx) <= p.hw && Math.abs(lz) <= p.hd) {
      if (p.topY > h) h = p.topY;
    }
  }
  for (let i = 0; i < INTERIOR_DECKS.length; i++) {
    const d = INTERIOR_DECKS[i];
    const dx = x - d.x;
    const dz = z - d.z;
    const lx = dx * d.cos - dz * d.sin;
    const lz = dx * d.sin + dz * d.cos;
    if (Math.abs(lx) <= d.hw && Math.abs(lz) <= d.hd) {
      if (currentY === undefined || currentY >= d.topY - 1.35) {
        if (d.topY > h) h = d.topY;
      }
    }
  }
  for (let i = 0; i < INTERIOR_RAMPS.length; i++) {
    const r = INTERIOR_RAMPS[i];
    const dx = x - r.x;
    const dz = z - r.z;
    const lx = dx * r.cos - dz * r.sin;
    const lz = dx * r.sin + dz * r.cos;
    if (Math.abs(lx) <= r.hw && Math.abs(lz) <= r.hd) {
      const t = Math.max(0, Math.min(1, (lz + r.hd) / (2 * r.hd || 1)));
      const rampY = r.yStart + (r.yEnd - r.yStart) * t;
      if (currentY === undefined || (currentY >= rampY - 1.45 && currentY <= rampY + 1.85)) {
        if (rampY > h) h = rampY;
      }
    }
  }
  for (let i = 0; i < DYNAMIC_PLATFORMS.length; i++) {
    const dp = DYNAMIC_PLATFORMS[i];
    if (dp.isActive && !dp.isActive()) continue;
    const dx = x - dp.x;
    const dz = z - dp.z;
    const lx = dx * dp.cos - dz * dp.sin;
    const lz = dx * dp.sin + dz * dp.cos;
    if (Math.abs(lx) <= dp.hw && Math.abs(lz) <= dp.hd) {
      const topY = dp.getTopY();
      if (currentY === undefined || Math.abs(currentY - topY) <= 1.85) {
        if (topY > h) h = topY;
      }
    }
  }
  return h;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  minY?: number;
  disabled?: boolean;
}

export class SpatialColliderGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<number, number[]>();
  private colliders: ColliderBox[] = [];
  private seenEpoch: Int32Array = new Int32Array(0);
  private epoch = 1;
  private readonly queryResult: ColliderBox[] = [];

  constructor(cellSize = 32) {
    this.cellSize = cellSize;
  }

  build(colliders: ColliderBox[]) {
    this.colliders = colliders;
    this.cells.clear();
    if (this.seenEpoch.length < colliders.length) {
      this.seenEpoch = new Int32Array(colliders.length);
    } else {
      this.seenEpoch.fill(0);
    }
    this.epoch = 1;

    const cs = this.cellSize;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const cx0 = Math.floor(b.minX / cs);
      const cx1 = Math.floor(b.maxX / cs);
      const cz0 = Math.floor(b.minZ / cs);
      const cz1 = Math.floor(b.maxZ / cs);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const key = (cx + 512) * 1024 + (cz + 512);
          let arr = this.cells.get(key);
          if (!arr) {
            arr = [];
            this.cells.set(key, arr);
          }
          arr.push(i);
        }
      }
    }
  }

  query(x: number, z: number, radius: number): ColliderBox[] {
    const res = this.queryResult;
    res.length = 0;
    const cs = this.cellSize;
    const cx0 = Math.floor((x - radius) / cs);
    const cx1 = Math.floor((x + radius) / cs);
    const cz0 = Math.floor((z - radius) / cs);
    const cz1 = Math.floor((z + radius) / cs);
    let ep = ++this.epoch;
    if (ep >= 0x7ffffff0) {
      this.seenEpoch.fill(0);
      ep = this.epoch = 1;
    }

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = (cx + 512) * 1024 + (cz + 512);
        const arr = this.cells.get(key);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const idx = arr[k];
          if (this.seenEpoch[idx] !== ep) {
            this.seenEpoch[idx] = ep;
            res.push(this.colliders[idx]);
          }
        }
      }
    }
    return res;
  }
}

export interface BuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  yaw: number;
  color: string;
}

export const SATELLITE_FOOTPRINTS: BuildingFootprint[] = [
  // Lal Chowk & Residency Road
  { x: -122, z: 130, w: 14, d: 10, yaw: 0, color: '#5f6f68' },
  { x: -142, z: 136, w: 13, d: 10, yaw: 0, color: '#785046' },
  { x: -166, z: 134, w: 15, d: 11, yaw: 0, color: '#4d6572' },
  { x: -188, z: 128, w: 16, d: 12, yaw: Math.PI / 2, color: '#50645b' },
  { x: -116, z: 84, w: 14, d: 10, yaw: 0, color: '#775e4e' },
  { x: -166, z: 82, w: 13, d: 10, yaw: 0, color: '#61746d' },
  { x: -92, z: 124, w: 13, d: 10, yaw: 0, color: '#7a584d' },
  { x: -70, z: 122, w: 12, d: 9, yaw: 0, color: '#4b6874' },
  { x: -16, z: 124, w: 14, d: 11, yaw: 0, color: '#5b6676' },
  { x: 22, z: 124, w: 15, d: 11, yaw: 0, color: '#735547' },
  { x: 58, z: 126, w: 14, d: 10, yaw: 0, color: '#4f7165' },
  { x: 94, z: 124, w: 16, d: 11, yaw: 0, color: '#775d4c' },
  // Old Srinagar
  { x: -222, z: -46, w: 10, d: 9, yaw: 0.1, color: '#715145' },
  { x: -224, z: -10, w: 11, d: 9.5, yaw: -0.08, color: '#5b7267' },
  { x: -186, z: -42, w: 10, d: 9, yaw: 0, color: '#755648' },
  { x: -182, z: 4, w: 11, d: 9, yaw: -Math.PI / 2, color: '#5c7166' },
  { x: -220, z: 14, w: 10, d: 9, yaw: 0, color: '#6e5246' },
  { x: -178, z: -68, w: 12, d: 10, yaw: 0.25, color: '#5a6e63' },
  { x: -218, z: -72, w: 11, d: 10, yaw: -0.2, color: '#725549' },
  // Kunzer Market Town
  { x: -234, z: -100, w: 12, d: 9, yaw: 0.78, color: '#6d4e42' },
  { x: -264, z: -110, w: 11, d: 9, yaw: -0.78, color: '#4c6d63' },
  { x: -234, z: -130, w: 13, d: 9.5, yaw: -0.78, color: '#5a6c75' },
  { x: -260, z: -134, w: 11, d: 8.5, yaw: 0.78, color: '#785848' },
  { x: -228, z: -118, w: 10, d: 8, yaw: 0.72, color: '#63736a' },
  // Tangmarg Pine Gateway Town
  { x: -274, z: -154, w: 13, d: 10, yaw: 0.78, color: '#516270' },
  { x: -306, z: -162, w: 12, d: 9, yaw: -0.78, color: '#6c4f41' },
  { x: -276, z: -182, w: 12, d: 9.5, yaw: -0.78, color: '#48685c' },
  { x: -304, z: -186, w: 11, d: 8.5, yaw: 0.78, color: '#7a5244' },
  { x: -292, z: -146, w: 11, d: 8.5, yaw: 0.68, color: '#5d6c64' },
  // Rajbagh Residential Buildings, Hotels & Police Station
  { x: -78, z: 150, w: 16, d: 11, yaw: 0, color: '#1e3a5f' }, // Rajbagh PS
  { x: -102, z: 146, w: 14, d: 10, yaw: 0, color: '#745447' },
  { x: -108, z: 178, w: 15, d: 11, yaw: 0, color: '#536874' },
  { x: -82, z: 184, w: 16, d: 11, yaw: 0, color: '#4d6f63' },
  { x: -58, z: 180, w: 13, d: 10, yaw: 0, color: '#7c5c4a' },
  { x: -52, z: 162, w: 13, d: 9, yaw: 0, color: '#ca8a04' }, // Rajbagh Fuel Station
  // Police Station Outposts
  { x: -230, z: -134, w: 14, d: 10, yaw: -0.7, color: '#1e3a5f' },
  { x: -308, z: -176, w: 14, d: 10, yaw: 2.45, color: '#1e3a5f' },
  { x: -298, z: -222, w: 14, d: 10, yaw: 2.45, color: '#1e3a5f' },
  { x: -432, z: -4, w: 14, d: 10, yaw: 1.57, color: '#1e3a5f' },
  { x: -442, z: -124, w: 14, d: 10, yaw: 1.57, color: '#1e3a5f' },
  // Magam, Pattan, Baramulla, Sopore & Handwara valley towns
  { x: -262, z: 44, w: 12, d: 9, yaw: 0.4, color: '#755648' },
  { x: -292, z: 62, w: 13, d: 10, yaw: -0.3, color: '#5c7166' },
  { x: -348, z: 0, w: 13, d: 10, yaw: 0.2, color: '#6b4e42' },
  { x: -376, z: 24, w: 12, d: 9, yaw: 0.1, color: '#4d6572' },
  { x: -468, z: -26, w: 15, d: 11, yaw: 0, color: '#7a5244' },
  { x: -446, z: -38, w: 14, d: 10, yaw: 0.1, color: '#50645b' },
  { x: -474, z: -108, w: 14, d: 10, yaw: 0, color: '#785046' },
  { x: -454, z: -96, w: 12, d: 9, yaw: 0, color: '#5d6c64' },
  { x: -482, z: -196, w: 13, d: 9, yaw: 0.4, color: '#4f7165' },
  { x: -504, z: -214, w: 12, d: 9, yaw: -0.2, color: '#6c4f41' },
  // Hazratbal Shrine
  { x: -24, z: -178, w: 26, d: 18, yaw: 0, color: '#e6eaef' },
  // Mughal Garden Pavilions
  { x: 214, z: -42, w: 11, d: 8, yaw: 0, color: '#d8ccb8' },
  { x: 210, z: -188, w: 11, d: 8, yaw: 0, color: '#d8ccb8' },
  // Gulmarg Alpine Chalets
  { x: -308, z: -206, w: 9, d: 7, yaw: 0.4, color: '#d6dee8' },
  { x: -342, z: -238, w: 9, d: 7, yaw: -0.3, color: '#d6dee8' },
  { x: -346, z: -202, w: 9, d: 7, yaw: 0.9, color: '#d6dee8' },
  // Pahalgam Cottages
  { x: 305, z: 174, w: 9, d: 7, yaw: -0.5, color: '#7a4f38' },
  { x: 328, z: 204, w: 9, d: 7, yaw: 0.6, color: '#7a4f38' },
  { x: 286, z: 212, w: 9, d: 7, yaw: 0.2, color: '#7a4f38' },
  // Sonamarg Chalets
  { x: 326, z: -310, w: 9, d: 7, yaw: -0.8, color: '#dce4ec' },
  { x: 292, z: -314, w: 9, d: 7, yaw: 0.3, color: '#dce4ec' },
  // Schools & College Campuses
  { x: -118, z: 204, w: 24, d: 14, yaw: 0, color: '#9a3412' },
  { x: -222, z: -158, w: 22, d: 13, yaw: -0.22, color: '#1d4ed8' },
  { x: 92, z: 148, w: 24, d: 14, yaw: Math.PI, color: '#7c2d12' },
  // Sports Stadiums & Courts
  { x: -148, z: 186, w: 48, d: 34, yaw: 0, color: '#15803d' },
  { x: 196, z: 62, w: 54, d: 54, yaw: 0, color: '#166534' },
  { x: 76, z: 148, w: 18, d: 12, yaw: 0, color: '#c2410c' },
  { x: -418, z: -42, w: 18, d: 12, yaw: 0, color: '#c2410c' },
  // Fictional Kashmir Army Camps
  { x: 112, z: -222, w: 42, d: 34, yaw: 0, color: '#3f5232' },
  { x: -368, z: -196, w: 36, d: 30, yaw: -0.4, color: '#445536' },
  // Active Construction Sites
  { x: -186, z: 78, w: 16, d: 14, yaw: 0, color: '#ca8a04' },
  { x: -38, z: 184, w: 15, d: 13, yaw: 0, color: '#ca8a04' },
  { x: -214, z: -98, w: 14, d: 12, yaw: 0.7, color: '#d97706' },
  { x: -264, z: -178, w: 14, d: 12, yaw: -0.7, color: '#eab308' },
  { x: -356, z: -214, w: 15, d: 12, yaw: 0.2, color: '#d97706' },
  // Nawgam (Nowgam) Railway Station Complex & Surroundings
  { x: -95, z: 288, w: 34, d: 14, yaw: 0, color: '#8f3f32' },    // Main Nawgam Station Building
  { x: -95, z: 306, w: 112, d: 10, yaw: 0, color: '#94a3b8' },  // Platform 1
  { x: -95, z: 342, w: 112, d: 10, yaw: 0, color: '#94a3b8' },  // Platform 2
  { x: -148, z: 244, w: 13, d: 9, yaw: 0, color: '#6b4e42' },   // Nawgam Station Bazaar Shop
  { x: -124, z: 244, w: 12, d: 9, yaw: 0, color: '#4d6572' },   // Nawgam General Store
  { x: -58, z: 244, w: 12, d: 9, yaw: 0, color: '#5c7166' },    // Nawgam Kashmiri House
  { x: -42, z: 274, w: 12, d: 9, yaw: 0, color: '#755648' },    // Railway Quarters / House
  { x: -120, z: 384, w: 12, d: 9, yaw: 0, color: '#6e5246' },   // South Nawgam House 1
  { x: -75, z: 384, w: 12, d: 9, yaw: 0, color: '#50645b' },    // South Nawgam House 2
  { x: -292, z: 242, w: 13, d: 9, yaw: 0, color: '#6d4e42' },   // Budgam Bazaar Complex
  { x: -260, z: 242, w: 12, d: 9, yaw: 0, color: '#4d6572' },   // Budgam Town Hall & Shops
];

export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
