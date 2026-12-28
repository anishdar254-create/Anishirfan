import * as THREE from 'three';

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

export function fbm(x: number, z: number, octaves = 5): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

export function ridgedFbm(x: number, z: number, octaves = 4): number {
  let v = 0;
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(smoothNoise(x * freq, z * freq) * 2 - 1);
    v += amp * n * n;
    freq *= 2.12;
    amp *= 0.5;
  }
  return v;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function sstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Convert geographic lat/lon to equirectangular canvas pixels
function llToPx(lat: number, lon: number, w: number, h: number): [number, number] {
  return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
}

// Key simplified geographic landmass polygons [lon, lat] for crisp satellite Earth from space
const LAND_POLYGONS: { pts: [number, number][]; fill: string }[] = [
  // Eurasia (broad accurate silhouette centered around Asia & India)
  {
    pts: [
      [-10, 36], [-9, 43], [-2, 48], [6, 53], [14, 55], [22, 60], [28, 69],
      [42, 70], [60, 72], [85, 74], [115, 73], [145, 70], [170, 66], [162, 56],
      [142, 52], [135, 42], [126, 36], [120, 31], [116, 22], [108, 17], [104, 10],
      [101, 2], [97, 8], [94, 16], [90, 22], [87, 21], [82, 16], [79, 9], [77, 8],
      [74, 15], [72, 22], [67, 25], [60, 25], [56, 27], [50, 30], [44, 29], [36, 32],
      [35, 36], [27, 36], [24, 38], [19, 41], [14, 44], [8, 43], [3, 41], [-5, 36],
    ],
    fill: '#3c5e3a',
  },
  // Sri Lanka
  { pts: [[79.7, 9.8], [81.6, 7.6], [80.7, 5.9], [79.8, 7.2]], fill: '#356035' },
  // Arabian Peninsula
  {
    pts: [[35, 30], [42, 29], [48, 30], [56, 25], [59, 22], [53, 16], [44, 12.6], [39, 20], [34.5, 28]],
    fill: '#b89a6a',
  },
  // Africa (eastern & northern visible on Indian hemisphere)
  {
    pts: [
      [-17, 15], [-16, 28], [-6, 36], [10, 37], [20, 32], [32, 31], [38, 22], [43, 12],
      [51, 11], [41, -3], [40, -14], [35, -24], [28, -33], [18, -34], [14, -22],
      [11, -6], [9, 4], [2, 6], [-8, 5], [-15, 11],
    ],
    fill: '#7d804c',
  },
  // Madagascar
  { pts: [[44, -25], [47, -25], [50, -13], [48, -12], [44, -18]], fill: '#4f6d3d' },
  // Sumatra / Java / Borneo hints
  { pts: [[95, 5], [104, -5], [102, -6], [95, 3]], fill: '#2c5b32' },
  { pts: [[105, -6], [114, -8], [114, -7], [105, -5]], fill: '#2c5b32' },
  { pts: [[109, 1], [118, 6], [119, -2], [112, -3]], fill: '#2c5b32' },
  // Australia (edge)
  {
    pts: [[114, -22], [128, -14], [142, -11], [153, -26], [148, -38], [132, -32], [115, -34]],
    fill: '#9e6b44',
  },
  // Greenland & Americas subtle back-hemisphere silhouettes
  { pts: [[-52, 60], [-22, 72], [-28, 82], [-58, 76]], fill: '#dbe4ec' },
  {
    pts: [[-125, 48], [-115, 32], [-95, 29], [-80, 26], [-72, 42], [-60, 48], [-82, 60], [-125, 58]],
    fill: '#486642',
  },
  {
    pts: [[-80, 10], [-60, 8], [-35, -8], [-44, -24], [-62, -40], [-70, -54], [-76, -34], [-81, -4]],
    fill: '#3c6139',
  },
];

// Create crisp satellite Earth textures (albedo + clouds + bump)
export function createEarthTextures(): {
  albedo: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  dispose: () => void;
} {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Deep realistic ocean bathymetry gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
  oceanGrad.addColorStop(0, '#102e4a');
  oceanGrad.addColorStop(0.22, '#0b325c');
  oceanGrad.addColorStop(0.5, '#073c6b');
  oceanGrad.addColorStop(0.78, '#0b325c');
  oceanGrad.addColorStop(1, '#183652');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle continental shelf turquoise halos around coasts
  ctx.save();
  ctx.shadowColor = '#1e7898';
  ctx.shadowBlur = 24;
  for (const poly of LAND_POLYGONS) {
    ctx.beginPath();
    poly.pts.forEach(([lon, lat], idx) => {
      const [x, y] = llToPx(lat, lon, W, H);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = poly.fill;
    ctx.fill();
  }
  ctx.restore();

  // Regional biome coloration overlays (India plains, Thar desert, Tibetan plateau, Himalayas, Sahara)
  const addBiomeBlob = (lat: number, lon: number, rxDeg: number, ryDeg: number, inner: string) => {
    const [cx, cy] = llToPx(lat, lon, W, H);
    const rx = (rxDeg / 360) * W;
    const ry = (ryDeg / 180) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Sahara & Middle East arid golden belts
  addBiomeBlob(23, 18, 28, 12, 'rgba(196,164,108,0.88)');
  addBiomeBlob(26, 48, 18, 10, 'rgba(198,166,112,0.82)');
  // Thar Desert (NW India / Pakistan)
  addBiomeBlob(26.5, 70.5, 6.5, 5.5, 'rgba(194,162,102,0.75)');
  // Fertile Indo-Gangetic Plains & South India greens
  addBiomeBlob(25, 81, 10, 7, 'rgba(54,112,52,0.75)');
  addBiomeBlob(15, 76, 6, 8, 'rgba(42,96,44,0.68)');
  // Tibetan Plateau dry ochre highland
  addBiomeBlob(33, 88, 14, 7, 'rgba(148,132,102,0.82)');
  // Snow-capped Himalayan Arc & Karakoram / Kashmir
  addBiomeBlob(34.5, 74.8, 5.2, 2.8, 'rgba(232,240,248,0.92)');
  addBiomeBlob(31.5, 80.5, 6.5, 2.6, 'rgba(235,242,248,0.9)');
  addBiomeBlob(28.5, 87.5, 7.5, 2.4, 'rgba(235,242,248,0.88)');
  addBiomeBlob(36.0, 75.5, 4.5, 2.5, 'rgba(240,246,252,0.94)');
  // Lush Kashmir Valley emerald pocket nested inside the snow ring
  addBiomeBlob(34.08, 74.75, 1.3, 0.9, 'rgba(52,118,54,0.88)');
  // Polar ice caps
  const arctic = ctx.createLinearGradient(0, 0, 0, H * 0.14);
  arctic.addColorStop(0, 'rgba(226,236,246,0.96)');
  arctic.addColorStop(1, 'rgba(226,236,246,0)');
  ctx.fillStyle = arctic;
  ctx.fillRect(0, 0, W, H * 0.14);
  const ant = ctx.createLinearGradient(0, H * 0.85, 0, H);
  ant.addColorStop(0, 'rgba(226,236,246,0)');
  ant.addColorStop(1, 'rgba(226,236,246,0.98)');
  ctx.fillStyle = ant;
  ctx.fillRect(0, H * 0.85, W, H * 0.15);

  // Subtle satellite micro-grain noise + relief bump texture
  const bumpC = document.createElement('canvas');
  bumpC.width = 1024;
  bumpC.height = 512;
  const bCtx = bumpC.getContext('2d')!;
  const bImg = bCtx.createImageData(1024, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const i = (y * 1024 + x) * 4;
      const n = fbm(x * 0.045, y * 0.045, 3);
      const val = clampByte(n * 255);
      bImg.data[i] = val;
      bImg.data[i + 1] = val;
      bImg.data[i + 2] = val;
      bImg.data[i + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);

  // Soft swirling satellite cloud deck
  const cloudC = document.createElement('canvas');
  cloudC.width = 1024;
  cloudC.height = 512;
  const clCtx = cloudC.getContext('2d')!;
  const clImg = clCtx.createImageData(1024, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const i = (y * 1024 + x) * 4;
      const w = fbm(x * 0.015 + 3.2, y * 0.025 - 1.4, 4);
      const swirl = fbm(x * 0.032 + w * 2.2, y * 0.038 - w * 1.4, 3);
      const alpha = sstep(0.52, 0.8, swirl);
      clImg.data[i] = 248;
      clImg.data[i + 1] = 251;
      clImg.data[i + 2] = 255;
      clImg.data[i + 3] = clampByte(alpha * 210);
    }
  }
  clCtx.putImageData(clImg, 0, 0);

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;

  const clouds = new THREE.CanvasTexture(cloudC);
  clouds.colorSpace = THREE.SRGBColorSpace;

  const bump = new THREE.CanvasTexture(bumpC);

  return {
    albedo,
    clouds,
    bump,
    dispose: () => {
      albedo.dispose();
      clouds.dispose();
      bump.dispose();
    },
  };
}

// --- REGIONAL BARAMULLA / KUNZER / TANGMARG 3D TERRAIN & SATELLITE ORTHOPHOTO ---
// Real geographic orientation: East (+X) = Srinagar Valley floor, West (-X) = Tangmarg foothills & Pir Panjal snow peaks!
export const CINEMATIC_TERRAIN_SIZE = 720;
export const KUNZER_POS: [number, number] = [96, 18]; // East foothill agricultural town
export const TANGMARG_POS: [number, number] = [-74, -22]; // West pine gateway climbing toward Gulmarg

// Winding river path (Ferozepur Nallah flowing down from Pir Panjal past Tangmarg & Kunzer)
export function riverCenterZ(x: number): number {
  return (
    Math.sin(x * 0.0115 + 0.6) * 44 +
    Math.sin(x * 0.029 - 1.1) * 16 -
    18
  );
}

// Srinagar -> Kunzer -> Tangmarg -> Gulmarg highway centerline
export function highwayCenterZ(x: number): number {
  return (
    18 - (x - 96) * 0.24 +
    Math.sin(x * 0.015 + 0.2) * 14 +
    Math.sin(x * 0.032 - 0.8) * 6
  );
}

export function regionalHeightAt(x: number, z: number): number {
  const nMacro = fbm(x * 0.0045 + 4.1, z * 0.0045 - 2.3, 4);
  const nRidged = ridgedFbm(x * 0.0075 - 1.8, z * 0.0075 + 3.7, 4);
  const nFine = fbm(x * 0.03, z * 0.03, 3);

  // Base slope rises dramatically from flat Kashmir valley floor (East, +X) toward Pir Panjal peaks (West, -X)
  const westRise = sstep(115, -260, x);
  const northRidge = sstep(-85, -310, z);
  const southRidge = sstep(110, 320, z);

  let h = 3.0 + (nMacro - 0.4) * 5.0;

  // Dramatic Himalayan mountain amphitheater cradling Tangmarg & Gulmarg
  h += westRise * westRise * (78 + nRidged * 86 + nFine * 9);
  h += northRidge * northRidge * (46 + nRidged * 68);
  h += southRidge * southRidge * (54 + nRidged * 72);

  // Iconic Apharwat / Gulmarg peak cluster towering SW behind Tangmarg
  const apharwat = 1 - sstep(40, 220, Math.hypot((x + 255) * 0.9, (z - 10) * 0.75));
  h += apharwat * (68 + nRidged * 54);

  // Secondary Zabarwan ridge silhouette on far NE horizon
  const eastRim = sstep(220, 360, x);
  h += eastRim * eastRim * (32 + nRidged * 42);

  // Flatten gentle terraced plateau for Kunzer village
  const kunDist = Math.hypot(x - KUNZER_POS[0], z - KUNZER_POS[1]);
  const kunW = 1 - sstep(34, 76, kunDist);
  h = h * (1 - kunW) + (5.2 + (nFine - 0.5) * 1.1) * kunW;

  // Flatten pine-ringed foothill shelf for Tangmarg town
  const tangDist = Math.hypot(x - TANGMARG_POS[0], z - TANGMARG_POS[1]);
  const tangW = 1 - sstep(28, 66, tangDist);
  h = h * (1 - tangW) + (15.5 + (nFine - 0.5) * 1.4) * tangW;

  // Carve meandering Ferozepur Nallah river channel smoothly across the valley
  const rz = riverCenterZ(x);
  const rDist = Math.abs(z - rz);
  const rWidth = 10 + 4 * smoothNoise(x * 0.02, 4.2);
  if (rDist < rWidth + 16 && x > -210) {
    const rw = 1 - sstep(rWidth * 0.45, rWidth + 16, rDist);
    const riverBed = 0.6 + Math.max(0, (-x + 120) * 0.02);
    h = h * (1 - rw) + riverBed * rw;
  }

  // Smooth the highway bed subtly
  const hz = highwayCenterZ(x);
  const hDist = Math.abs(z - hz);
  if (hDist < 9.5 && x > -190 && x < 310) {
    const hw = 1 - sstep(3.2, 9.5, hDist);
    const target = Math.max(4.6, h * 0.96);
    h = h * (1 - hw * 0.45) + target * (hw * 0.45);
  }

  return h;
}

export function createKashmirSatelliteTexture(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  dispose: () => void;
} {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const d = img.data;

  const bumpC = document.createElement('canvas');
  bumpC.width = 512;
  bumpC.height = 512;
  const bCtx = bumpC.getContext('2d')!;
  const bImg = bCtx.createImageData(512, 512);

  for (let py = 0; py < S; py++) {
    const wz = (py / S - 0.5) * CINEMATIC_TERRAIN_SIZE;
    for (let px = 0; px < S; px++) {
      const wx = (px / S - 0.5) * CINEMATIC_TERRAIN_SIZE;
      const idx = (py * S + px) * 4;

      const h = regionalHeightAt(wx, wz);
      const e = 2.6;
      const hL = regionalHeightAt(wx - e, wz);
      const hR = regionalHeightAt(wx + e, wz);
      const hD = regionalHeightAt(wx, wz - e);
      const hU = regionalHeightAt(wx, wz + e);
      const nx = hL - hR;
      const ny = 2 * e;
      const nz = hD - hU;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const uny = ny / nLen;

      // Subtle baked ambient-occlusion valley shadow + crisp solar tinting
      const ndotl = Math.max(0.28, (nx / nLen) * -0.58 + uny * 0.72 + (nz / nLen) * -0.38);
      const micro = fbm(wx * 0.085 + 2.1, wz * 0.085 - 3.7, 3);
      const macro = fbm(wx * 0.015 - 1.4, wz * 0.015 + 5.2, 3);

      const rz = riverCenterZ(wx);
      const rDist = Math.abs(wz - rz);
      const hz = highwayCenterZ(wx);
      const hDist = Math.abs(wz - hz);

      let r = 0;
      let g = 0;
      let b = 0;

      if (rDist < 7.2 && wx > -205) {
        // Turquoise glacial river water & cobble bar banks
        const core = 1 - sstep(2.8, 7.2, rDist);
        r = 112 * (1 - core) + 28 * core + micro * 16;
        g = 112 * (1 - core) + 98 * core + micro * 18;
        b = 98 * (1 - core) + 114 * core + micro * 18;
      } else if (rDist < 13.5 && wx > -205) {
        // Gravel riverbanks & willow edges
        r = 98 + micro * 28;
        g = 104 + micro * 26;
        b = 82 + micro * 20;
      } else if (h > 62) {
        // High Pir Panjal granite cliffs & glacier snow ridges
        const snow = Math.min(1, sstep(58, 92, h) * (0.38 + 0.68 * uny) + (macro - 0.42) * 0.32);
        const rr = 82 + micro * 26;
        const rg = 84 + micro * 24;
        const rb = 90 + micro * 22;
        r = rr * (1 - snow) + (236 + micro * 14) * snow;
        g = rg * (1 - snow) + (242 + micro * 12) * snow;
        b = rb * (1 - snow) + (250 + micro * 5) * snow;
      } else if (h > 21 || Math.hypot(wx - TANGMARG_POS[0], wz - TANGMARG_POS[1]) < 62) {
        // Dense emerald Deodar pine forests enveloping Tangmarg foothills
        const pineShade = 0.72 + 0.42 * micro;
        r = (28 + macro * 18) * pineShade;
        g = (72 + macro * 26) * pineShade;
        b = (36 + macro * 12) * pineShade;
      } else {
        // Patchwork Kashmir agricultural fields (paddy, mustard, orchards around Kunzer!)
        const rotX = wx * 0.94 + wz * 0.34;
        const rotZ = -wx * 0.34 + wz * 0.94;
        const cell = hash2(Math.floor(rotX / 22), Math.floor(rotZ / 16));
        const edgeX = Math.abs(((rotX % 22) + 22) % 22);
        const edgeZ = Math.abs(((rotZ % 16) + 16) % 16);
        const hedge = edgeX < 1.3 || edgeZ < 1.1 ? 0.72 : 1.0;

        if (cell > 0.78) {
          // Sunlit golden mustard / wheat plot
          r = (118 + micro * 24) * hedge;
          g = (128 + micro * 22) * hedge;
          b = (56 + micro * 12) * hedge;
        } else if (cell > 0.38) {
          // Lush emerald paddy terrace
          r = (52 + micro * 20) * hedge;
          g = (108 + micro * 26) * hedge;
          b = (44 + micro * 12) * hedge;
        } else {
          // Deep orchard green / walnut groves
          r = (42 + micro * 18) * hedge;
          g = (88 + micro * 24) * hedge;
          b = (38 + micro * 10) * hedge;
        }
      }

      // Soft satellite asphalt highway ribbon
      if (hDist < 3.6 && wx > -185 && wx < 310) {
        const edge = 1 - sstep(2.2, 3.6, hDist);
        r = r * (1 - edge) + 64 * edge;
        g = g * (1 - edge) + 68 * edge;
        b = b * (1 - edge) + 74 * edge;
      } else if (hDist < 5.0 && wx > -185 && wx < 310) {
        const shoulder = 1 - sstep(3.6, 5.0, hDist);
        r = r * (1 - shoulder * 0.5) + 124 * (shoulder * 0.5);
        g = g * (1 - shoulder * 0.5) + 116 * (shoulder * 0.5);
        b = b * (1 - shoulder * 0.5) + 98 * (shoulder * 0.5);
      }

      const shade = 0.74 + 0.34 * ndotl;
      d[idx] = clampByte(r * shade);
      d[idx + 1] = clampByte(g * shade);
      d[idx + 2] = clampByte(b * shade);
      d[idx + 3] = 255;

      if (px % 2 === 0 && py % 2 === 0) {
        const bi = ((py >> 1) * 512 + (px >> 1)) * 4;
        const bv = clampByte(micro * 200 + 25);
        bImg.data[bi] = bv;
        bImg.data[bi + 1] = bv;
        bImg.data[bi + 2] = bv;
        bImg.data[bi + 3] = 255;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Subtle white highway centerline stripe drawn crisp on canvas
  ctx.save();
  ctx.strokeStyle = 'rgba(241,245,249,0.58)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  for (let wx = -180; wx <= 300; wx += 4) {
    const wz = highwayCenterZ(wx);
    const sx = (wx / CINEMATIC_TERRAIN_SIZE + 0.5) * S;
    const sy = (wz / CINEMATIC_TERRAIN_SIZE + 0.5) * S;
    if (wx === -180) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpC);

  return {
    albedo,
    bump,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
    },
  };
}
