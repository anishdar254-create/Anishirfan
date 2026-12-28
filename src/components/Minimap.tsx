import { memo, useEffect, useRef } from 'react';
import { WORLD_HALF_SIZE, type MinimapEntity, type SeasonKind } from '../game/types';
import {
  RAIL_CORRIDOR_HALF_LEN,
  RAIL_TRACK_Z,
  ROAD_SEGMENTS,
  SATELLITE_FOOTPRINTS,
  dalLakeMask,
  fbm,
  groundHeightAt,
} from '../game/worldMath';

export type MapRenderMode = 'map' | 'satellite';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  mode: MapRenderMode;
  season: SeasonKind;
  onClick: () => void;
}

const MAP_SIZE = 320;
const SAT_SIZE = 512;
const cachedCanvases: Record<string, HTMLCanvasElement> = {};

function renderFlatMapCanvas(season: SeasonKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MAP_SIZE;
  c.height = MAP_SIZE;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(MAP_SIZE, MAP_SIZE);
  const d = img.data;

  for (let py = 0; py < MAP_SIZE; py++) {
    const wz = ((py / MAP_SIZE) * 2 - 1) * WORLD_HALF_SIZE;
    for (let px = 0; px < MAP_SIZE; px++) {
      const wx = ((px / MAP_SIZE) * 2 - 1) * WORLD_HALF_SIZE;
      const idx = (py * MAP_SIZE + px) * 4;
      const lake = dalLakeMask(wx, wz);
      const h = groundHeightAt(wx, wz);
      if (lake > 0.35 || h < -0.1) {
        d[idx] = season === 'summer' ? 24 : 28;
        d[idx + 1] = season === 'summer' ? 116 : 92;
        d[idx + 2] = season === 'summer' ? 132 : 116;
      } else if (season === 'spring') {
        if (h > 50) {
          d[idx] = 212;
          d[idx + 1] = 220;
          d[idx + 2] = 228;
        } else if (h > 14) {
          d[idx] = 58;
          d[idx + 1] = 124;
          d[idx + 2] = 58;
        } else {
          d[idx] = 54;
          d[idx + 1] = 114;
          d[idx + 2] = 52;
        }
      } else if (season === 'summer') {
        if (h > 54) {
          d[idx] = 200;
          d[idx + 1] = 210;
          d[idx + 2] = 220;
        } else if (h > 14) {
          d[idx] = 48;
          d[idx + 1] = 106;
          d[idx + 2] = 48;
        } else {
          d[idx] = 48;
          d[idx + 1] = 94;
          d[idx + 2] = 44;
        }
      } else if (season === 'winter') {
        if (h > 6) {
          d[idx] = 210;
          d[idx + 1] = 220;
          d[idx + 2] = 232;
        } else {
          d[idx] = 166;
          d[idx + 1] = 178;
          d[idx + 2] = 192;
        }
      } else if (wx < -240 && wz < -130 && h > 11) {
        d[idx] = 198;
        d[idx + 1] = 210;
        d[idx + 2] = 222;
      } else if (h > 36) {
        d[idx] = 175;
        d[idx + 1] = 185;
        d[idx + 2] = 195;
      } else if (h > 14) {
        d[idx] = 68;
        d[idx + 1] = 88;
        d[idx + 2] = 62;
      } else {
        d[idx] = 44;
        d[idx + 1] = 66;
        d[idx + 2] = 46;
      }
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (v: number) => ((v / WORLD_HALF_SIZE + 1) * 0.5) * MAP_SIZE;
  ctx.lineCap = 'round';
  for (const s of ROAD_SEGMENTS) {
    ctx.strokeStyle =
      s.surface === 'asphalt' ? '#cbd5e1' : s.surface === 'cobble' ? '#d6c3a5' : '#a88f70';
    ctx.lineWidth = s.surface === 'asphalt' ? 4.2 : 2.8;
    ctx.beginPath();
    ctx.moveTo(toPx(s.x1), toPx(s.z1));
    ctx.lineTo(toPx(s.x2), toPx(s.z2));
    ctx.stroke();
  }

  // Nawgam Broad-Gauge Railway Corridor
  const rx1 = toPx(-RAIL_CORRIDOR_HALF_LEN);
  const rx2 = toPx(RAIL_CORRIDOR_HALF_LEN);
  const rTop = toPx(RAIL_TRACK_Z[0] - 4);
  const rBot = toPx(RAIL_TRACK_Z[RAIL_TRACK_Z.length - 1] + 4);
  ctx.fillStyle = '#475569';
  ctx.fillRect(rx1, rTop, rx2 - rx1, rBot - rTop);
  for (const tz of RAIL_TRACK_Z) {
    const py = toPx(tz);
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([2, 2.5]);
    ctx.beginPath();
    ctx.moveTo(rx1, py);
    ctx.lineTo(rx2, py);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(rx1, py - 0.8);
    ctx.lineTo(rx2, py - 0.8);
    ctx.moveTo(rx1, py + 0.8);
    ctx.lineTo(rx2, py + 0.8);
    ctx.stroke();
  }

  return c;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function renderSatelliteCanvas(season: SeasonKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SAT_SIZE;
  c.height = SAT_SIZE;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(SAT_SIZE, SAT_SIZE);
  const d = img.data;

  // Crisp morning solar direction for Himalayan terrain relief hillshading
  const lx = -0.6;
  const ly = 0.72;
  const lz = -0.35;
  const lLen = Math.hypot(lx, ly, lz);
  const nlx = lx / lLen;
  const nly = ly / lLen;
  const nlz = lz / lLen;

  for (let py = 0; py < SAT_SIZE; py++) {
    const wz = ((py / SAT_SIZE) * 2 - 1) * WORLD_HALF_SIZE;
    for (let px = 0; px < SAT_SIZE; px++) {
      const wx = ((px / SAT_SIZE) * 2 - 1) * WORLD_HALF_SIZE;
      const idx = (py * SAT_SIZE + px) * 4;

      const lake = dalLakeMask(wx, wz);
      const h = groundHeightAt(wx, wz);

      // Finite-difference slope normal for satellite relief
      const e = 2.0;
      const hL = groundHeightAt(wx - e, wz);
      const hR = groundHeightAt(wx + e, wz);
      const hD = groundHeightAt(wx, wz - e);
      const hU = groundHeightAt(wx, wz + e);
      const nx = hL - hR;
      const ny = 2 * e;
      const nz = hD - hU;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const unx = nx / nLen;
      const uny = ny / nLen;
      const unz = nz / nLen;

      const ndotl = Math.max(0.18, unx * nlx + uny * nly + unz * nlz);
      const shade = 0.56 + 0.62 * ndotl;

      const macro = fbm(wx * 0.018 + 3.1, wz * 0.018 - 2.4, 3);
      const micro = fbm(wx * 0.095 - 5.2, wz * 0.095 + 1.8, 2);

      let r = 0;
      let g = 0;
      let b = 0;

      if (lake > 0.32 || h < -0.1) {
        // Bathymetric Dal Lake turquoise/emerald aerial water
        const depth = Math.min(1, lake);
        const ripple = Math.sin(wx * 0.45 + wz * 0.3) * 0.04 + (micro - 0.5) * 0.08;
        if (season === 'summer') {
          r = 30 * (1 - depth) + 14 * depth + ripple * 40;
          g = 138 * (1 - depth) + 84 * depth + ripple * 55;
          b = 138 * (1 - depth) + 92 * depth + ripple * 60;
        } else if (season === 'winter') {
          r = 44 * (1 - depth) + 22 * depth + ripple * 30;
          g = 86 * (1 - depth) + 46 * depth + ripple * 35;
          b = 104 * (1 - depth) + 64 * depth + ripple * 40;
        } else {
          r = 26 * (1 - depth) + 12 * depth + ripple * 40;
          g = 112 * (1 - depth) + 64 * depth + ripple * 55;
          b = 118 * (1 - depth) + 78 * depth + ripple * 60;
        }

        // Subtle lotus pad clusters near Char Chinar
        const islandDist = Math.hypot(wx - 48, wz + 28);
        if (season !== 'winter' && islandDist > 16 && islandDist < 42 && micro > 0.62) {
          r += 16;
          g += 28;
          b -= 14;
        }
      } else if (h < 1.15) {
        // Sandy gravel shoreline & reed banks
        r = (season === 'winter' ? 148 : 118 + micro * 22) * shade;
        g = (season === 'winter' ? 156 : 115 + micro * 20) * shade;
        b = (season === 'winter' ? 168 : 92 + micro * 16) * shade;
      } else {
        // Aerial land cover biomes
        const inGulmargSnow = season !== 'summer' && wx < -252 && wz < -148 && h > 11.2;
        const inTangmargForest = Math.hypot(wx + 292, wz + 170) < 62;
        const inKunzerFields = Math.hypot(wx + 248, wz + 116) < 58;
        const inPahalgamForest = Math.hypot(wx - 305, wz - 190) < 92;

        if (season === 'winter') {
          const snow = Math.min(1, ((h - 1.5) / 8.5 + (macro - 0.35) * 0.45) * (uny > 0.66 ? 1 : 0.48));
          const fr = 64 + micro * 20;
          const fg = 78 + micro * 20;
          const fb = 84 + micro * 18;
          r = (fr * (1 - snow) + 226 * snow) * (0.72 + 0.38 * ndotl);
          g = (fg * (1 - snow) + 233 * snow) * (0.72 + 0.38 * ndotl);
          b = (fb * (1 - snow) + 242 * snow) * (0.78 + 0.34 * ndotl);
        } else if (inGulmargSnow) {
          const snow = Math.min(1, ((h - 10.2) / 7.5 + (macro - 0.35) * 0.5) * (uny > 0.7 ? 1 : 0.5));
          const fr = 48 + micro * 22;
          const fg = 74 + micro * 24;
          const fb = 48 + micro * 16;
          r = (fr * (1 - snow) + (222 + micro * 20) * snow) * (0.72 + 0.38 * ndotl);
          g = (fg * (1 - snow) + (229 + micro * 18) * snow) * (0.72 + 0.38 * ndotl);
          b = (fb * (1 - snow) + (238 + micro * 14) * snow) * (0.76 + 0.36 * ndotl);
        } else if (h > (season === 'summer' ? 54 : 38)) {
          // High Himalayan rock & glacier snow ridges
          const thresh = season === 'summer' ? 52 : 36;
          const snow = Math.min(1, ((h - thresh) / 26) * (0.45 + 0.65 * uny) + (macro - 0.45) * 0.35);
          const rr = 82 + micro * 28;
          const rg = 85 + micro * 26;
          const rb = 92 + micro * 24;
          r = (rr * (1 - snow) + 232 * snow) * (0.68 + 0.44 * ndotl);
          g = (rg * (1 - snow) + 238 * snow) * (0.68 + 0.44 * ndotl);
          b = (rb * (1 - snow) + 246 * snow) * (0.74 + 0.42 * ndotl);
        } else if (h > 20 || inTangmargForest || inPahalgamForest) {
          // Conifer deodar pine forest canopy carpet
          const canopy = micro * 26 + macro * 18;
          r = (season === 'summer' ? 28 + canopy * 0.68 : 34 + canopy * 0.7) * shade;
          g = (season === 'summer' ? 84 + canopy * 1.1 : 66 + canopy * 1.05) * shade;
          b = (season === 'summer' ? 38 + canopy * 0.5 : 42 + canopy * 0.55) * shade;
        } else if (inKunzerFields) {
          // Terraced foothill paddy/mustard fields around Kunzer
          const patch = ((Math.floor(wx / 14) + Math.floor(wz / 14)) % 3) * 0.14;
          r = (season === 'summer' ? 58 + patch * 42 + micro * 22 : 66 + patch * 45 + micro * 24) * shade;
          g = (season === 'summer' ? 118 + patch * 32 + micro * 26 : 96 + patch * 28 + micro * 26) * shade;
          b = (season === 'summer' ? 46 + micro * 12 : 52 + micro * 14) * shade;
        } else if (season === 'spring') {
          r = (52 + macro * 28 + micro * 20) * shade;
          g = (128 + macro * 28 + micro * 22) * shade;
          b = (46 + macro * 12 + micro * 12) * shade;
        } else if (season === 'summer') {
          // Lush sun-drenched summer meadows & emerald orchards
          r = (48 + macro * 26 + micro * 20) * shade;
          g = (114 + macro * 28 + micro * 24) * shade;
          b = (40 + macro * 10 + micro * 12) * shade;
        } else {
          // Srinagar valley meadows & orchards with subtle autumn chinar warmth
          const chinar = macro > 0.66 && micro > 0.58 ? 1 : 0;
          r = (58 + macro * 26 + micro * 22 + chinar * 34) * shade;
          g = (88 + macro * 24 + micro * 22 - chinar * 14) * shade;
          b = (48 + macro * 10 + micro * 14 - chinar * 12) * shade;
        }
      }

      d[idx] = clampByte(r);
      d[idx + 1] = clampByte(g);
      d[idx + 2] = clampByte(b);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (v: number) => ((v / WORLD_HALF_SIZE + 1) * 0.5) * SAT_SIZE;
  const pxPerMeter = SAT_SIZE / (WORLD_HALF_SIZE * 2);

  // Stone plazas (Lal Chowk & Tangmarg taxi stand)
  ctx.fillStyle = '#9aa0a6';
  ctx.beginPath();
  ctx.arc(toPx(-150), toPx(108), 19 * pxPerMeter, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a0988c';
  ctx.beginPath();
  ctx.arc(toPx(-290), toPx(-168), 16 * pxPerMeter, 0, Math.PI * 2);
  ctx.fill();

  // Mughal Garden water pools (Nishat & Shalimar)
  ctx.fillStyle = '#1b8599';
  ctx.fillRect(toPx(196 - 22), toPx(-42 - 3), 44 * pxPerMeter, 6 * pxPerMeter);
  ctx.fillRect(toPx(192 - 22), toPx(-188 - 3), 44 * pxPerMeter, 6 * pxPerMeter);

  // Road network with gravel shoulders, realistic asphalt & dashed lane markings
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of ROAD_SEGMENTS) {
    const w = Math.max(2.6, s.width * pxPerMeter);
    ctx.strokeStyle = s.surface === 'dirt' ? 'rgba(92,76,58,0.65)' : 'rgba(130,126,114,0.58)';
    ctx.lineWidth = w + 2.2;
    ctx.beginPath();
    ctx.moveTo(toPx(s.x1), toPx(s.z1));
    ctx.lineTo(toPx(s.x2), toPx(s.z2));
    ctx.stroke();

    ctx.strokeStyle =
      s.surface === 'asphalt' ? '#363d46' : s.surface === 'cobble' ? '#8c806f' : '#9c8467';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(toPx(s.x1), toPx(s.z1));
    ctx.lineTo(toPx(s.x2), toPx(s.z2));
    ctx.stroke();

    if (s.surface === 'asphalt') {
      ctx.save();
      ctx.strokeStyle = 'rgba(241,245,249,0.55)';
      ctx.lineWidth = 0.85;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toPx(s.x1), toPx(s.z1));
      ctx.lineTo(toPx(s.x2), toPx(s.z2));
      ctx.stroke();
      ctx.restore();
    }
  }

  // Nawgam Railway Ballast Bed, Sleepers & Steel Rails
  const satRx1 = toPx(-RAIL_CORRIDOR_HALF_LEN);
  const satRx2 = toPx(RAIL_CORRIDOR_HALF_LEN);
  const satTop = toPx(RAIL_TRACK_Z[0] - 4.2);
  const satBot = toPx(RAIL_TRACK_Z[RAIL_TRACK_Z.length - 1] + 4.2);
  ctx.fillStyle = '#44403c';
  ctx.fillRect(satRx1, satTop, satRx2 - satRx1, satBot - satTop);
  for (const tz of RAIL_TRACK_Z) {
    const py = toPx(tz);
    ctx.save();
    ctx.strokeStyle = 'rgba(120,113,108,0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([1.6, 2.4]);
    ctx.beginPath();
    ctx.moveTo(satRx1, py);
    ctx.lineTo(satRx2, py);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(satRx1, py - 0.9);
    ctx.lineTo(satRx2, py - 0.9);
    ctx.moveTo(satRx1, py + 0.9);
    ctx.lineTo(satRx2, py + 0.9);
    ctx.stroke();
  }

  // Helipads (Boulevard, Gulmarg, Sonamarg)
  [
    [112, 126],
    [-325, -220],
    [310, -295],
  ].forEach(([hx, hz]) => {
    ctx.fillStyle = '#3c4654';
    ctx.beginPath();
    ctx.arc(toPx(hx), toPx(hz), 8.2 * pxPerMeter, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(toPx(hx), toPx(hz), 6.0 * pxPerMeter, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Aerial building roofs with soft directional shadows
  for (const fp of SATELLITE_FOOTPRINTS) {
    const bx = toPx(fp.x);
    const bz = toPx(fp.z);
    const bw = Math.max(3, fp.w * pxPerMeter);
    const bd = Math.max(2.5, fp.d * pxPerMeter);

    ctx.save();
    ctx.translate(bx, bz);
    ctx.rotate(-fp.yaw);

    // Shadow cast SE
    ctx.fillStyle = 'rgba(10,16,22,0.45)';
    ctx.fillRect(-bw * 0.5 + 1.8, -bd * 0.5 + 1.8, bw, bd);

    // Roof base
    ctx.fillStyle = fp.color;
    ctx.fillRect(-bw * 0.5, -bd * 0.5, bw, bd);

    // Subtle ridge line highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.45, 0);
    ctx.lineTo(bw * 0.45, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Soft translucent cloud wisps only near high corner ridges (towns stay crystal clear)
  const clouds = [
    [350, -340, 82, 0.28],
    [390, -280, 62, 0.2],
    [-390, 290, 74, 0.22],
    [380, 310, 68, 0.2],
  ];
  for (const [cx, cz, cr, op] of clouds) {
    const gx = toPx(cx);
    const gy = toPx(cz);
    const gr = cr * pxPerMeter;
    const grad = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
    grad.addColorStop(0, `rgba(255,255,255,${op})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

export function getWorldMapCanvas(
  mode: MapRenderMode = 'map',
  season: SeasonKind = 'summer',
): HTMLCanvasElement {
  const key = `${mode}_${season}`;
  if (cachedCanvases[key]) return cachedCanvases[key];
  const built = mode === 'satellite' ? renderSatelliteCanvas(season) : renderFlatMapCanvas(season);
  cachedCanvases[key] = built;
  return built;
}

export const Minimap = memo(function Minimap({ playerX, playerZ, playerYaw, entities, mode, season, onClick }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDrawRef = useRef<string>('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gps = entities.find((e) => e.kind === 'gps');
    const obj = entities.find((e) => e.kind === 'objective');
    const sig = `${Math.round(playerX)}|${Math.round(playerZ)}|${Math.round(playerYaw * 36)}|${mode}|${season}|${entities.length}|${gps ? `${Math.round(gps.x)},${Math.round(gps.z)}` : ''}|${obj ? `${Math.round(obj.x)},${Math.round(obj.z)}` : ''}`;
    if (lastDrawRef.current === sig) return;
    lastDrawRef.current = sig;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const base = getWorldMapCanvas(mode, season);
    const baseSize = base.width;
    const w = canvas.width;
    const h = canvas.height;
    const viewRange = 165; // meters visible from center to edge

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d151f';
    ctx.fillRect(0, 0, w, h);

    const srcPerMeter = baseSize / (WORLD_HALF_SIZE * 2);
    const sx = (playerX + WORLD_HALF_SIZE) * srcPerMeter - viewRange * srcPerMeter;
    const sy = (playerZ + WORLD_HALF_SIZE) * srcPerMeter - viewRange * srcPerMeter;
    const sw = viewRange * 2 * srcPerMeter;
    ctx.drawImage(base, sx, sy, sw, sw, 0, 0, w, h);

    const toLocal = (wx: number, wz: number): [number, number] => [
      w / 2 + ((wx - playerX) / viewRange) * (w / 2),
      h / 2 + ((wz - playerZ) / viewRange) * (h / 2),
    ];

    for (const e of entities) {
      const [lx, ly] = toLocal(e.x, e.z);
      if (e.kind === 'gps') {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.lineTo(lx, ly);
        ctx.stroke();
        ctx.restore();
        if (lx >= -8 && lx <= w + 8 && ly >= -8 && ly <= h + 8) {
          ctx.beginPath();
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.6;
          ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        continue;
      }
      if (lx < -8 || lx > w + 8 || ly < -8 || ly > h + 8) continue;
      ctx.beginPath();
      if (e.kind === 'objective') {
        ctx.fillStyle = '#fbbf24';
        ctx.arc(lx, ly, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (e.kind === 'police_station') {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(lx - 5, ly - 5, 10, 10);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(lx - 5, ly - 5, 10, 3.2);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(lx - 5, ly - 5, 10, 10);
      } else if (e.kind === 'fuel') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(lx - 4, ly - 4, 8, 8);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(lx - 4, ly - 4, 8, 8);
      } else if (e.kind === 'police') {
        ctx.fillStyle = '#ef4444';
        ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'garage') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(lx - 4, ly - 4, 8, 8);
      } else if (e.kind === 'shop' || e.kind === 'bakery' || e.kind === 'grocery' || e.kind === 'medical' || e.kind === 'mobile') {
        ctx.fillStyle =
          e.kind === 'medical' ? '#10b981' : e.kind === 'bakery' ? '#fb923c' : e.kind === 'mobile' ? '#60a5fa' : '#f59e0b';
        ctx.fillRect(lx - 3.5, ly - 3.5, 7, 7);
        if (e.kind === 'medical') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.strokeRect(lx - 3.5, ly - 3.5, 7, 7);
        }
      } else if (e.kind === 'kahwa') {
        ctx.fillStyle = '#34d399';
        ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'restaurant') {
        ctx.fillStyle = '#f472b6';
        ctx.arc(lx, ly, 4.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (e.kind === 'safehouse' || e.kind === 'house') {
        ctx.fillStyle = e.kind === 'house' ? '#e879f9' : '#c084fc';
        ctx.fillRect(lx - 3.5, ly - 3.5, 7, 7);
      } else if (e.kind === 'hotel' || e.kind === 'motel') {
        ctx.fillStyle = e.kind === 'hotel' ? '#facc15' : '#fb7185';
        ctx.fillRect(lx - 4.5, ly - 4.5, 9, 9);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(lx - 4.5, ly - 4.5, 9, 9);
      } else if (e.kind === 'gondola') {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.moveTo(lx, ly - 5.2);
        ctx.lineTo(lx + 4.8, ly);
        ctx.lineTo(lx, ly + 5.2);
        ctx.lineTo(lx - 4.8, ly);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.kind === 'mission') {
        ctx.fillStyle = '#facc15';
        ctx.moveTo(lx, ly - 5);
        ctx.lineTo(lx + 4.5, ly + 3.5);
        ctx.lineTo(lx - 4.5, ly + 3.5);
        ctx.closePath();
        ctx.fill();
      } else if (e.kind === 'heli') {
        ctx.fillStyle = '#fb923c';
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'school') {
        ctx.fillStyle = '#a3e635';
        ctx.fillRect(lx - 4, ly - 4, 8, 8);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(lx - 4, ly - 4, 8, 8);
      } else if (e.kind === 'sports') {
        ctx.fillStyle = '#22d3ee';
        ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (e.kind === 'army_camp') {
        ctx.fillStyle = '#65a30d';
        ctx.fillRect(lx - 4.5, ly - 4.5, 9, 9);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(lx - 4.5, ly - 4.5, 9, 9);
      } else if (e.kind === 'construction') {
        ctx.fillStyle = '#fb923c';
        ctx.moveTo(lx, ly - 4.5);
        ctx.lineTo(lx + 4.5, ly + 4);
        ctx.lineTo(lx - 4.5, ly + 4);
        ctx.closePath();
        ctx.fill();
      } else if (e.kind === 'railway') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx - 5, ly - 5, 10, 10);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(lx - 5, ly - 5, 10, 10);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(lx - 3, ly - 1, 6, 2);
      } else if (e.kind === 'boat') {
        ctx.fillStyle = '#67e8f9';
        ctx.arc(lx, ly, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(226,232,240,0.75)';
        ctx.arc(lx, ly, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [playerX, playerZ, playerYaw, entities, mode, season]);

  return (
    <button
      onClick={onClick}
      title="Open full Kashmir map (M)"
      className="group relative block overflow-hidden rounded-full border-2 border-amber-300/65 bg-[#0b1117]/95 shadow-2xl ring-2 ring-black/50 transition hover:border-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400"
    >
      <canvas ref={canvasRef} width={156} height={156} className="block h-[112px] w-[112px] rounded-full sm:h-[138px] sm:w-[138px]" />
      <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-1.5 py-0.5 text-[8px] font-bold tracking-widest text-amber-300">
        N
      </span>
      <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/65 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-white/90">
        {mode === 'satellite' ? 'GPS · SAT' : 'GPS · MAP'}
      </span>
    </button>
  );
});
