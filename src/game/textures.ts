import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  kashmirWall: THREE.CanvasTexture;
  kashmirWallNight: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  brickFacade: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  tinRoof: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  marble: THREE.CanvasTexture;
  woodDeck: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  shopAwning: THREE.CanvasTexture;
  carpet: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  clockDial: THREE.CanvasTexture;
  faceSkin: THREE.CanvasTexture;
  faceSkinBump: THREE.CanvasTexture;
  faceSkinRoughness: THREE.CanvasTexture;
  eyeIris: THREE.CanvasTexture;
  hairStrand: THREE.CanvasTexture;
  hairStrandBump: THREE.CanvasTexture;
  woolPheranAlbedo: THREE.CanvasTexture;
  woolPheranBump: THREE.CanvasTexture;
  kashmiriShawl: THREE.CanvasTexture;
  kashmiriShawlBump: THREE.CanvasTexture;
  trouserFabric: THREE.CanvasTexture;
  leatherShoe: THREE.CanvasTexture;
  fabricWeave: THREE.CanvasTexture;
  elderSkin: THREE.CanvasTexture;
  elderSkinBump: THREE.CanvasTexture;
  willowWeave: THREE.CanvasTexture;
  willowWeaveBump: THREE.CanvasTexture;
  charcoalEmber: THREE.CanvasTexture;
  smokeWisp: THREE.CanvasTexture;
  prayerCarpet: THREE.CanvasTexture;
  weatheredConcrete: THREE.CanvasTexture;
  weatheredConcreteBump: THREE.CanvasTexture;
  mossStone: THREE.CanvasTexture;
  namdaCarpet: THREE.CanvasTexture;
  copperHammered: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  pineNeedles: THREE.CanvasTexture;
  chinarLeaves: THREE.CanvasTexture;
  tillaBorder: THREE.CanvasTexture;
  windowReflect: THREE.CanvasTexture;
  snowFlake: THREE.CanvasTexture;
  setAnisotropy: (anisotropy: number) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));

  // 1. 1024x1024 Photorealistic Asphalt + Bump (mineral aggregate, hairline tar cracks, worn tire tracks, granite kerbs)
  const [ac, actx] = makeCanvas(1024, 1024);
  const [abc, abctx] = makeCanvas(1024, 1024);
  actx.fillStyle = '#292d33';
  actx.fillRect(0, 0, 1024, 1024);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 1024, 1024);

  // Subtle dark rubber tire wear tracks
  for (const tx of [240, 784]) {
    const g = actx.createLinearGradient(tx - 115, 0, tx + 115, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(10,12,16,0.48)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = g;
    actx.fillRect(tx - 115, 0, 230, 1024);
  }
  // Fine stone aggregate speckle
  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 30 + Math.floor(Math.random() * 44);
    const sz = Math.random() > 0.86 ? 3 : 1.75;
    actx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    actx.fillRect(x, y, sz, sz);
    const b = 90 + Math.floor(Math.random() * 82);
    abctx.fillStyle = `rgb(${b},${b},${b})`;
    abctx.fillRect(x, y, sz, sz);
  }
  // Subtle sealed asphalt cracks
  actx.strokeStyle = 'rgba(14,16,20,0.55)';
  abctx.strokeStyle = '#383838';
  for (let i = 0; i < 8; i++) {
    let cx = 120 + Math.random() * 784;
    let cy = Math.random() * 1024;
    actx.lineWidth = 1.6;
    abctx.lineWidth = 2.2;
    actx.beginPath();
    abctx.beginPath();
    actx.moveTo(cx, cy);
    abctx.moveTo(cx, cy);
    for (let s = 0; s < 7; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += 18 + Math.random() * 34;
      actx.lineTo(cx, cy);
      abctx.lineTo(cx, cy);
    }
    actx.stroke();
    abctx.stroke();
  }
  // Granite stone kerbs & gutters along both edges
  for (let y = 0; y < 1024; y += 64) {
    const s = 140 + ((y / 64) % 2) * 18;
    actx.fillStyle = `rgb(${s},${s - 3},${s - 7})`;
    actx.fillRect(0, y, 44, 60);
    actx.fillRect(980, y, 44, 60);
    actx.fillStyle = 'rgba(0,0,0,0.28)';
    actx.fillRect(44, y, 12, 64);
    actx.fillRect(968, y, 12, 64);
    actx.fillStyle = '#1b1e23';
    actx.fillRect(0, y + 60, 44, 4);
    actx.fillRect(980, y + 60, 44, 4);
  }
  // Crisp weathered white edge lines & dashed amber centerline
  actx.fillStyle = 'rgba(232, 236, 240, 0.72)';
  actx.fillRect(62, 0, 14, 1024);
  actx.fillRect(948, 0, 14, 1024);
  actx.fillStyle = 'rgba(229, 189, 83, 0.88)';
  for (let y = 36; y < 1024; y += 256) {
    actx.fillRect(496, y, 32, 130);
  }
  const asphalt = configureTex(ac, 1, 1, aniso, true);
  const asphaltBump = configureTex(abc, 1, 1, aniso, false);

  // 2. Detailed Granite Cobblestone / Footpath Paving 512x512 + Bump
  const [cc, cctx] = makeCanvas(512, 512);
  const [cbc, cbctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#332f2b';
  cctx.fillRect(0, 0, 512, 512);
  cbctx.fillStyle = '#202020';
  cbctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 24; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 18; col++) {
      const shade = 86 + Math.floor(Math.random() * 54);
      const warm = Math.floor(Math.random() * 14);
      const sx = col * 32 + off + 3;
      const sy = row * 21.3 + 3;
      cctx.fillStyle = `rgb(${shade + warm},${shade + warm * 0.45},${shade - 4})`;
      cctx.fillRect(sx, sy, 26, 15.5);
      cctx.fillStyle = 'rgba(255,255,255,0.1)';
      cctx.fillRect(sx, sy, 26, 2.5);
      cctx.fillStyle = 'rgba(0,0,0,0.18)';
      cctx.fillRect(sx, sy + 13, 26, 2.5);
      cbctx.fillStyle = `rgb(${195 + Math.floor(Math.random() * 48)},${195},${195})`;
      cbctx.fillRect(sx, sy, 26, 15.5);
    }
  }
  const cobble = configureTex(cc, 1, 1, aniso, true);
  const cobbleBump = configureTex(cbc, 1, 1, aniso, false);

  // 3. Mountain dirt / gravel track
  const [dc, dctx] = makeCanvas(512, 512);
  dctx.fillStyle = '#6c5c47';
  dctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const s = 66 + Math.floor(Math.random() * 64);
    dctx.fillStyle = `rgba(${s + 18},${s + 8},${s - 8},0.65)`;
    dctx.fillRect(Math.random() * 512, Math.random() * 512, 3.2, 2.4);
  }
  const dirt = configureTex(dc, 1, 1, aniso, true);

  // 4. Photorealistic Traditional Kashmiri Timber-Lattice Wall (Dhajji Dewari + Pinjrakari + Weathering)
  const buildWall = (lit: boolean): [HTMLCanvasElement, HTMLCanvasElement] => {
    const [wc, wctx] = makeCanvas(1024, 1024);
    const [wbc, wbctx] = makeCanvas(1024, 1024);
    wctx.fillStyle = '#cbbca4';
    wctx.fillRect(0, 0, 1024, 1024);
    wbctx.fillStyle = '#909090';
    wbctx.fillRect(0, 0, 1024, 1024);

    // Subtle lime plaster grain + faint rain streaks
    for (let i = 0; i < 16000; i++) {
      const a = Math.random() * 0.095;
      wctx.fillStyle = Math.random() > 0.5 ? `rgba(255,250,240,${a})` : `rgba(74,56,40,${a})`;
      wctx.fillRect(Math.random() * 1024, Math.random() * 1024, 4.5, 4.5);
    }
    const baseDamp = wctx.createLinearGradient(0, 760, 0, 1024);
    baseDamp.addColorStop(0, 'rgba(42,32,24,0)');
    baseDamp.addColorStop(1, 'rgba(42,32,24,0.34)');
    wctx.fillStyle = baseDamp;
    wctx.fillRect(0, 760, 1024, 264);

    // Seasoned dark deodar timber beams with wood grain
    wctx.fillStyle = '#472c1b';
    wbctx.fillStyle = '#e5e5e5';
    for (let y = 0; y <= 1024; y += 256) {
      wctx.fillRect(0, y, 1024, 28);
      wbctx.fillRect(0, y, 1024, 28);
      wctx.fillStyle = 'rgba(0,0,0,0.28)';
      wctx.fillRect(0, y + 28, 1024, 6);
      wctx.fillStyle = '#472c1b';
    }
    for (let x = 0; x <= 1024; x += 256) {
      wctx.fillRect(x, 0, 28, 1024);
      wbctx.fillRect(x, 0, 28, 1024);
    }

    // Diagonal bracing
    wctx.strokeStyle = '#563621';
    wctx.lineWidth = 18;
    wbctx.strokeStyle = '#dcdcdc';
    wbctx.lineWidth = 18;
    const drawBrace = (x1: number, y1: number, x2: number, y2: number) => {
      wctx.beginPath(); wctx.moveTo(x1, y1); wctx.lineTo(x2, y2); wctx.stroke();
      wbctx.beginPath(); wbctx.moveTo(x1, y1); wbctx.lineTo(x2, y2); wbctx.stroke();
    };
    drawBrace(16, 16, 256, 256);
    drawBrace(768, 272, 1008, 512);
    drawBrace(256, 784, 512, 1024);

    // Subtle red brick infill bay accent
    for (let row = 0; row < 12; row++) {
      const off = (row % 2) * 16;
      for (let col = 0; col < 7; col++) {
        wctx.fillStyle = `rgba(${132 + Math.floor(Math.random() * 26)},${74 + Math.floor(Math.random() * 14)},56,0.55)`;
        wctx.fillRect(544 + col * 32 + off, 548 + row * 17, 28, 13);
      }
    }

    // Detailed recessed Pinjrakari windows with outer shutters & carved lintel
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const wx = 86 + col * 512;
        const wy = 92 + row * 512;
        // Shadow recess
        wctx.fillStyle = 'rgba(0,0,0,0.42)';
        wctx.fillRect(wx - 22, wy - 12, 220, 298);
        // Timber frame
        wctx.fillStyle = '#361f12';
        wctx.fillRect(wx - 16, wy - 16, 208, 288);
        wbctx.fillStyle = '#323232';
        wbctx.fillRect(wx - 16, wy - 16, 208, 288);
        // Glass interior gradient
        const wg = wctx.createLinearGradient(wx, wy, wx + 40, wy + 256);
        if (lit) {
          wg.addColorStop(0, '#ffe399');
          wg.addColorStop(1, '#e89d3a');
        } else {
          wg.addColorStop(0, '#44607d');
          wg.addColorStop(0.55, '#1d2d3d');
          wg.addColorStop(1, '#101822');
        }
        wctx.fillStyle = wg;
        wctx.fillRect(wx, wy, 176, 256);
        // Subtle window glass sky reflection slash
        if (!lit) {
          wctx.fillStyle = 'rgba(200,226,255,0.14)';
          wctx.beginPath();
          wctx.moveTo(wx, wy + 100);
          wctx.lineTo(wx + 120, wy);
          wctx.lineTo(wx + 165, wy);
          wctx.lineTo(wx, wy + 150);
          wctx.closePath();
          wctx.fill();
        }
        // Lattice grid + diamond crossbar
        wctx.strokeStyle = '#4e311e';
        wctx.lineWidth = 7;
        for (let lx = 44; lx < 176; lx += 44) {
          wctx.beginPath(); wctx.moveTo(wx + lx, wy); wctx.lineTo(wx + lx, wy + 256); wctx.stroke();
        }
        for (let ly = 64; ly < 256; ly += 64) {
          wctx.beginPath(); wctx.moveTo(wx, wy + ly); wctx.lineTo(wx + 176, wy + ly); wctx.stroke();
        }
        // Carved stone/timber sill & arched pediment
        wctx.fillStyle = '#5e3c24';
        wctx.fillRect(wx - 28, wy - 32, 232, 20);
        wctx.fillStyle = '#8b8378';
        wctx.fillRect(wx - 24, wy + 266, 224, 18);
      }
    }
    return [wc, wbc];
  };
  const [wallDayC, wallBumpC] = buildWall(false);
  const [wallNightC] = buildWall(true);
  const kashmirWall = configureTex(wallDayC, 1, 1, aniso, true);
  const kashmirWallNight = configureTex(wallNightC, 1, 1, aniso, true);
  const wallBump = configureTex(wallBumpC, 1, 1, aniso, false);

  // 5. 1024x1024 Lal Chowk Brick Masonry + Matching Bump Map + Detailed Multi-Pane Arched Windows
  const [bc, bctx] = makeCanvas(1024, 1024);
  const [bbc, bbctx] = makeCanvas(1024, 1024);
  bctx.fillStyle = '#7e756b'; // mortar bed
  bctx.fillRect(0, 0, 1024, 1024);
  bbctx.fillStyle = '#404040';
  bbctx.fillRect(0, 0, 1024, 1024);

  for (let row = 0; row < 44; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col < 18; col++) {
      const s = Math.floor((Math.random() - 0.5) * 34);
      const r = 148 + s;
      const g = 82 + Math.floor(s * 0.55);
      const b = 62 + Math.floor(s * 0.45);
      const bx = col * 64 + off + 3;
      const by = row * 23.3 + 3;
      bctx.fillStyle = `rgb(${r},${g},${b})`;
      bctx.fillRect(bx, by, 58, 18);
      bctx.fillStyle = 'rgba(255,255,255,0.06)';
      bctx.fillRect(bx, by, 58, 3);
      const bv = 175 + Math.floor(Math.random() * 55);
      bbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bbctx.fillRect(bx, by, 58, 18);
    }
  }
  // Subtle stone string courses
  for (const sy of [310, 650]) {
    bctx.fillStyle = '#b9afa0';
    bctx.fillRect(0, sy, 1024, 24);
    bctx.fillStyle = 'rgba(0,0,0,0.28)';
    bctx.fillRect(0, sy + 24, 1024, 8);
  }
  // Recessed heritage Lal Chowk windows with glass reflections
  for (const wy of [90, 410, 740]) {
    for (let i = 0; i < 3; i++) {
      const wx = 74 + i * 324;
      bctx.fillStyle = '#dfd1bc';
      bctx.fillRect(wx - 16, wy - 16, 224, 200);
      const wg = bctx.createLinearGradient(wx, wy, wx, wy + 168);
      wg.addColorStop(0, '#36506e');
      wg.addColorStop(1, '#141d28');
      bctx.fillStyle = wg;
      bctx.fillRect(wx, wy, 192, 168);
      bctx.strokeStyle = '#dfd1bc';
      bctx.lineWidth = 6;
      bctx.beginPath();
      bctx.moveTo(wx + 96, wy);
      bctx.lineTo(wx + 96, wy + 168);
      bctx.moveTo(wx, wy + 84);
      bctx.lineTo(wx + 192, wy + 84);
      bctx.stroke();
      bbctx.fillStyle = '#303030';
      bbctx.fillRect(wx, wy, 192, 168);
    }
  }
  const brickFacade = configureTex(bc, 1, 1, aniso, true);
  const brickBump = configureTex(bbc, 1, 1, aniso, false);

  // 6. Corrugated CGI Pitched Tin Roof + Weathered Streaks & Bump
  const [tc, tctx] = makeCanvas(512, 512);
  const [tbc, tbctx] = makeCanvas(512, 512);
  tctx.fillStyle = '#4a5a54';
  tctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 12) {
    tctx.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.28)';
    tctx.fillRect(x, 0, 6, 512);
    tbctx.fillStyle = x % 24 === 0 ? '#e0e0e0' : '#2c2c2c';
    tbctx.fillRect(x, 0, 6, 512);
  }
  for (let i = 0; i < 65; i++) {
    tctx.fillStyle = 'rgba(30,26,20,0.08)';
    tctx.fillRect(Math.random() * 512, 0, 8 + Math.random() * 14, 180 + Math.random() * 332);
  }
  const tinRoof = configureTex(tc, 2, 2, aniso, true);
  const roofBump = configureTex(tbc, 2, 2, aniso, false);

  // 7. White Hazratbal Marble
  const [mc, mctx] = makeCanvas(512, 512);
  mctx.fillStyle = '#ece9e2';
  mctx.fillRect(0, 0, 512, 512);
  mctx.strokeStyle = '#cbc6ba';
  mctx.lineWidth = 2.5;
  for (let i = 0; i <= 512; i += 128) {
    mctx.beginPath(); mctx.moveTo(i, 0); mctx.lineTo(i, 512); mctx.stroke();
    mctx.beginPath(); mctx.moveTo(0, i); mctx.lineTo(512, i); mctx.stroke();
  }
  mctx.strokeStyle = 'rgba(130,138,148,0.22)';
  mctx.lineWidth = 4;
  for (let i = 0; i < 14; i++) {
    mctx.beginPath();
    mctx.moveTo(Math.random() * 512, Math.random() * 512);
    mctx.quadraticCurveTo(Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512);
    mctx.stroke();
  }
  const marble = configureTex(mc, 2, 2, aniso, true);

  // 8. Seasoned Deodar Wood Planks
  const [wdc, wdctx] = makeCanvas(512, 512);
  wdctx.fillStyle = '#624129';
  wdctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 48) {
    const shade = 80 + Math.floor(Math.random() * 36);
    wdctx.fillStyle = `rgb(${shade + 22},${shade - 2},${shade - 24})`;
    wdctx.fillRect(0, y + 2, 512, 44);
    wdctx.fillStyle = 'rgba(24,14,6,0.5)';
    wdctx.fillRect(0, y, 512, 3);
    for (let g = 0; g < 12; g++) {
      wdctx.fillStyle = 'rgba(34,18,8,0.14)';
      wdctx.fillRect(0, y + Math.random() * 44, 512, 1.8);
    }
  }
  const woodDeck = configureTex(wdc, 2, 2, aniso, true);

  // 9. Terrain Micro-Detail Bump Texture
  const [tdc, tdctx] = makeCanvas(512, 512);
  tdctx.fillStyle = '#808080';
  tdctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 28000; i++) {
    const v = 56 + Math.floor(Math.random() * 144);
    tdctx.fillStyle = `rgb(${v},${v},${v})`;
    tdctx.fillRect(Math.random() * 512, Math.random() * 512, 2.5, 2.5);
  }
  const terrainDetail = configureTex(tdc, 48, 48, aniso, false);

  // 10. Striped Kashmiri Market Awning
  const [awc, awctx] = makeCanvas(256, 128);
  for (let x = 0; x < 256; x += 32) {
    awctx.fillStyle = (x / 32) % 2 === 0 ? '#962628' : '#efe3cd';
    awctx.fillRect(x, 0, 32, 128);
  }
  awctx.fillStyle = '#cfa02a';
  awctx.fillRect(0, 112, 256, 16);
  const shopAwning = configureTex(awc, 1, 1, aniso, true);

  // 11. Kashmiri Carpet Motif
  const [cpc, cpctx] = makeCanvas(256, 256);
  cpctx.fillStyle = '#781b24';
  cpctx.fillRect(0, 0, 256, 256);
  cpctx.strokeStyle = '#d9b566';
  cpctx.lineWidth = 10;
  cpctx.strokeRect(14, 14, 228, 228);
  cpctx.strokeStyle = '#1d3759';
  cpctx.lineWidth = 6;
  cpctx.strokeRect(32, 32, 192, 192);
  cpctx.fillStyle = '#e5c171';
  cpctx.beginPath();
  cpctx.moveTo(128, 56);
  cpctx.lineTo(188, 128);
  cpctx.lineTo(128, 200);
  cpctx.lineTo(68, 128);
  cpctx.closePath();
  cpctx.fill();
  const carpet = configureTex(cpc, 1, 1, aniso, true);

  // 12. Soft Radial Contact Shadow Decal
  const [sc, sctx] = makeCanvas(128, 128);
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 13. Realistic Furrowed Deodar / Chinar Tree Bark
  const [bkc, bkctx] = makeCanvas(256, 512);
  bkctx.fillStyle = '#473628';
  bkctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const w = 2 + Math.random() * 6;
    const dark = Math.random() > 0.4;
    bkctx.fillStyle = dark ? 'rgba(28,19,12,0.55)' : 'rgba(112,92,72,0.42)';
    bkctx.fillRect(x, Math.random() * 512, w, 24 + Math.random() * 65);
  }
  const bark = configureTex(bkc, 1, 2, aniso, true);

  // 14. Authentic Lal Chowk Ghanta Ghar Roman-Numeral Clock Dial
  const [cdc, cdctx] = makeCanvas(512, 512);
  cdctx.fillStyle = '#f5eedc';
  cdctx.beginPath();
  cdctx.arc(256, 256, 250, 0, Math.PI * 2);
  cdctx.fill();
  cdctx.strokeStyle = '#33281d';
  cdctx.lineWidth = 22;
  cdctx.stroke();
  cdctx.strokeStyle = '#b88f3d';
  cdctx.lineWidth = 6;
  cdctx.beginPath();
  cdctx.arc(256, 256, 224, 0, Math.PI * 2);
  cdctx.stroke();
  // Minute ticks
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const r0 = i % 5 === 0 ? 194 : 208;
    cdctx.strokeStyle = '#1f1c18';
    cdctx.lineWidth = i % 5 === 0 ? 6 : 2.5;
    cdctx.beginPath();
    cdctx.moveTo(256 + Math.sin(a) * r0, 256 - Math.cos(a) * r0);
    cdctx.lineTo(256 + Math.sin(a) * 218, 256 - Math.cos(a) * 218);
    cdctx.stroke();
  }
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  cdctx.fillStyle = '#1a1714';
  cdctx.font = '700 44px Georgia, serif';
  cdctx.textAlign = 'center';
  cdctx.textBaseline = 'middle';
  romans.forEach((rn, i) => {
    const a = (i / 12) * Math.PI * 2;
    cdctx.fillText(rn, 256 + Math.sin(a) * 160, 256 - Math.cos(a) * 160);
  });
  // Brass center bezel stud (3D hour/minute/second hands render on top)
  cdctx.fillStyle = '#b88f3d';
  cdctx.beginPath(); cdctx.arc(256, 256, 14, 0, Math.PI * 2); cdctx.fill();
  cdctx.strokeStyle = '#33281d';
  cdctx.lineWidth = 3;
  cdctx.stroke();
  const clockDial = new THREE.CanvasTexture(cdc);
  clockDial.colorSpace = THREE.SRGBColorSpace;
  clockDial.anisotropy = aniso;

  // 15. High-Detail Natural Human Skin Albedo + Pore Bump + Oil-Zone Roughness (1024x1024)
  // Note: sphere UVs map center face near u=0.5 (or u=0.25 depending on rotation), so we generate seamless micro-skin
  // with subtle realistic pores, tiny freckle/imperfection variation, warm subsurface flush, and fine capillary grain.
  const [skc, skctx] = makeCanvas(1024, 1024);
  const [skbc, skbctx] = makeCanvas(1024, 1024);
  const [skrc, skrctx] = makeCanvas(512, 512);
  skctx.fillStyle = '#f2e8df';
  skctx.fillRect(0, 0, 1024, 1024);
  skbctx.fillStyle = '#828282';
  skbctx.fillRect(0, 0, 1024, 1024);
  skrctx.fillStyle = '#8f8f8f'; // ~0.56 baseline roughness
  skrctx.fillRect(0, 0, 512, 512);

  // Subtle multi-tone mottled dermis warmth (prevents plastic uniform look)
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const r = 10 + Math.random() * 34;
    const warm = Math.random() > 0.45;
    skctx.fillStyle = warm ? 'rgba(206, 146, 122, 0.045)' : 'rgba(248, 224, 206, 0.05)';
    skctx.beginPath();
    skctx.arc(x, y, r, 0, Math.PI * 2);
    skctx.fill();
  }
  // Fine realistic skin pores & micro-grain bump
  for (let i = 0; i < 48000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const tone = Math.random() > 0.5 ? 222 + Math.floor(Math.random() * 28) : 204 + Math.floor(Math.random() * 22);
    skctx.fillStyle = `rgba(${tone},${tone - 12},${tone - 18},0.35)`;
    const sz = Math.random() > 0.85 ? 2.4 : 1.5;
    skctx.fillRect(x, y, sz, sz);
    const bv = Math.random() > 0.7 ? 96 : 118 + Math.floor(Math.random() * 36);
    skbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    skbctx.fillRect(x, y, sz, sz);
  }
  // Delicate natural skin freckles / micro-moles (very subtle)
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    skctx.fillStyle = 'rgba(130, 88, 66, 0.24)';
    skctx.beginPath();
    skctx.arc(x, y, 0.9 + Math.random() * 1.4, 0, Math.PI * 2);
    skctx.fill();
  }
  // Roughness micro-variation (skin oils / dry micro-patches)
  for (let i = 0; i < 8000; i++) {
    const v = 122 + Math.floor(Math.random() * 58);
    skrctx.fillStyle = `rgb(${v},${v},${v})`;
    skrctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const faceSkin = configureTex(skc, 1, 1, aniso, true);
  const faceSkinBump = configureTex(skbc, 1, 1, aniso, false);
  const faceSkinRoughness = configureTex(skrc, 1, 1, aniso, false);

  // 16. Photorealistic Kashmiri Eye Iris Texture (512x512 radial hazel-brown fibers + limbal ring + pupil)
  const [eic, eictx] = makeCanvas(512, 512);
  eictx.fillStyle = '#090706';
  eictx.fillRect(0, 0, 512, 512);
  const irisGrad = eictx.createRadialGradient(256, 256, 56, 256, 256, 244);
  irisGrad.addColorStop(0, '#070504');
  irisGrad.addColorStop(0.24, '#070504');
  irisGrad.addColorStop(0.32, '#5c3c22');
  irisGrad.addColorStop(0.58, '#4a321d');
  irisGrad.addColorStop(0.82, '#2d1c10');
  irisGrad.addColorStop(0.95, '#110c09');
  irisGrad.addColorStop(1, '#090706');
  eictx.fillStyle = irisGrad;
  eictx.beginPath();
  eictx.arc(256, 256, 246, 0, Math.PI * 2);
  eictx.fill();
  // Fibrous radial iris striations
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * Math.PI * 2 + (Math.random() - 0.5) * 0.03;
    const rIn = 78 + Math.random() * 14;
    const rOut = 205 + Math.random() * 28;
    const bright = Math.random() > 0.45;
    eictx.strokeStyle = bright ? 'rgba(138, 96, 54, 0.36)' : 'rgba(26, 15, 9, 0.42)';
    eictx.lineWidth = 1.2 + Math.random() * 1.8;
    eictx.beginPath();
    eictx.moveTo(256 + Math.cos(a) * rIn, 256 + Math.sin(a) * rIn);
    eictx.lineTo(256 + Math.cos(a) * rOut, 256 + Math.sin(a) * rOut);
    eictx.stroke();
  }
  // Sharp dark pupil center
  eictx.fillStyle = '#040406';
  eictx.beginPath();
  eictx.arc(256, 256, 76, 0, Math.PI * 2);
  eictx.fill();
  const eyeIris = new THREE.CanvasTexture(eic);
  eyeIris.colorSpace = THREE.SRGBColorSpace;
  eyeIris.anisotropy = aniso;

  // 17. Anisotropic Individual Black Hair Strand Texture + Bump (512x512)
  const [hsc, hsctx] = makeCanvas(512, 512);
  const [hsbc, hsbctx] = makeCanvas(512, 512);
  hsctx.fillStyle = '#12100e';
  hsctx.fillRect(0, 0, 512, 512);
  hsbctx.fillStyle = '#585858';
  hsbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const w = 0.8 + Math.random() * 1.9;
    const shade = 12 + Math.floor(Math.random() * 44);
    hsctx.strokeStyle = `rgb(${shade + 4},${shade + 2},${shade})`;
    hsctx.lineWidth = w;
    hsctx.beginPath();
    hsctx.moveTo(x, 0);
    const wave = (Math.random() - 0.5) * 14;
    hsctx.bezierCurveTo(x + wave, 170, x - wave, 340, x + wave * 0.5, 512);
    hsctx.stroke();
    const bv = 90 + Math.floor(Math.random() * 145);
    hsbctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    hsbctx.lineWidth = w;
    hsbctx.beginPath();
    hsbctx.moveTo(x, 0);
    hsbctx.bezierCurveTo(x + wave, 170, x - wave, 340, x + wave * 0.5, 512);
    hsbctx.stroke();
  }
  const hairStrand = configureTex(hsc, 2, 1, aniso, true);
  const hairStrandBump = configureTex(hsbc, 2, 1, aniso, false);

  // 18. Authentic Kashmiri Grey Wool Pheran Albedo + Matching Weave & Fold Bump (1024x1024)
  // Neutral mid-light grey base so MeshPhysicalMaterial.color multiplies cleanly for both hero grey pheran & custom colors.
  const [wpc, wpctx] = makeCanvas(1024, 1024);
  const [wpbc, wpbctx] = makeCanvas(1024, 1024);
  wpctx.fillStyle = '#dadce0';
  wpctx.fillRect(0, 0, 1024, 1024);
  wpbctx.fillStyle = '#808080';
  wpbctx.fillRect(0, 0, 1024, 1024);

  // Fine heathered Kashmiri tweed/wool twill fibers
  for (let y = 0; y < 1024; y += 4) {
    for (let x = 0; x < 1024; x += 4) {
      const twill = ((x + y) % 16) < 8;
      const n = Math.floor((Math.random() - 0.5) * 26);
      const base = (twill ? 228 : 204) + n;
      wpctx.fillStyle = `rgb(${base},${base + 1},${base + 3})`;
      wpctx.fillRect(x, y, 4, 4);
      const bv = (twill ? 156 : 104) + Math.floor((Math.random() - 0.5) * 32);
      wpbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      wpbctx.fillRect(x, y, 4, 4);
    }
  }
  // Subtle stray wool slubs/fuzz fibers for ultra-tactile realism
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const l = 5 + Math.random() * 11;
    const a = Math.random() * Math.PI;
    wpctx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(70,74,82,0.18)';
    wpctx.lineWidth = 1;
    wpctx.beginPath();
    wpctx.moveTo(x, y);
    wpctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    wpctx.stroke();
  }
  // Subtle vertical cloth drapery shading bands
  for (let f = 0; f < 10; f++) {
    const fx = (f / 10) * 1024;
    const fg = wpctx.createLinearGradient(fx, 0, fx + 102, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0)');
    fg.addColorStop(0.5, 'rgba(0,0,0,0.08)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    wpctx.fillStyle = fg;
    wpctx.fillRect(fx, 0, 102, 1024);
  }
  // Fine horizontal stitched hem seam near bottom edge
  wpctx.strokeStyle = 'rgba(42,46,54,0.42)';
  wpctx.setLineDash([7, 5]);
  wpctx.lineWidth = 2.5;
  wpctx.beginPath();
  wpctx.moveTo(0, 962);
  wpctx.lineTo(1024, 962);
  wpctx.moveTo(0, 976);
  wpctx.lineTo(1024, 976);
  wpctx.stroke();
  wpctx.setLineDash([]);
  const woolPheranAlbedo = configureTex(wpc, 2, 2, aniso, true);
  const woolPheranBump = configureTex(wpbc, 2, 2, aniso, false);

  // 18b. Traditional Black & Silver-Grey Kashmiri Patterned Kani Shawl (512x1024) + Bump
  const [ksc, ksctx] = makeCanvas(512, 1024);
  const [ksbc, ksbctx] = makeCanvas(512, 1024);
  ksctx.fillStyle = '#181a1e';
  ksctx.fillRect(0, 0, 512, 1024);
  ksbctx.fillStyle = '#747474';
  ksbctx.fillRect(0, 0, 512, 1024);

  // Fine woven wool crosshatch background
  for (let y = 0; y < 1024; y += 3) {
    for (let x = 0; x < 512; x += 3) {
      const twill = ((x + y) % 12) < 6;
      const n = Math.floor((Math.random() - 0.5) * 18);
      const base = (twill ? 32 : 22) + n;
      ksctx.fillStyle = `rgb(${base},${base + 1},${base + 3})`;
      ksctx.fillRect(x, y, 3, 3);
      const bv = (twill ? 142 : 108) + Math.floor((Math.random() - 0.5) * 20);
      ksbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      ksbctx.fillRect(x, y, 3, 3);
    }
  }

  // Subtle vertical selvedge border strips on left and right edges
  for (const sx of [16, 488]) {
    ksctx.fillStyle = 'rgba(205,210,218,0.48)';
    ksctx.fillRect(sx, 0, 8, 1024);
    ksbctx.fillStyle = '#c8c8c8';
    ksbctx.fillRect(sx, 0, 8, 1024);
  }

  // Horizontal Kashmiri Kani geometric & paisley-vine woven bands
  const bandYs = [84, 172, 268, 364, 468, 572, 676, 780, 888];
  for (let bi = 0; bi < bandYs.length; bi++) {
    const by = bandYs[bi];
    const thick = bi % 2 === 0 ? 52 : 34;

    // Outer thin ash-silver pinstripe borders
    ksctx.fillStyle = 'rgba(218,223,230,0.72)';
    ksctx.fillRect(28, by - thick / 2, 456, 4);
    ksctx.fillRect(28, by + thick / 2 - 4, 456, 4);
    ksctx.fillStyle = 'rgba(130,136,146,0.42)';
    ksctx.fillRect(28, by - thick / 2 + 7, 456, 2);
    ksctx.fillRect(28, by + thick / 2 - 9, 456, 2);

    ksbctx.fillStyle = '#d6d6d6';
    ksbctx.fillRect(28, by - thick / 2, 456, 4);
    ksbctx.fillRect(28, by + thick / 2 - 4, 456, 4);

    // Repeating diamond/paisley (buteh) jacquard motifs along band
    const motifs = bi % 2 === 0 ? 7 : 10;
    const step = 432 / motifs;
    for (let m = 0; m < motifs; m++) {
      const mx = 40 + (m + 0.5) * step;
      if (bi % 2 === 0) {
        // Stylized silver-grey paisley teardrop + floral center
        ksctx.strokeStyle = 'rgba(220,224,232,0.82)';
        ksctx.lineWidth = 2.4;
        ksctx.beginPath();
        ksctx.ellipse(mx, by, step * 0.24, thick * 0.28, -0.35, 0, Math.PI * 2);
        ksctx.stroke();
        ksctx.fillStyle = 'rgba(165,172,182,0.6)';
        ksctx.beginPath();
        ksctx.arc(mx - 2, by + 2, 5.2, 0, Math.PI * 2);
        ksctx.fill();
        ksctx.fillStyle = 'rgba(24,26,30,0.9)';
        ksctx.beginPath();
        ksctx.arc(mx - 2, by + 2, 2.2, 0, Math.PI * 2);
        ksctx.fill();

        ksbctx.strokeStyle = '#ececec';
        ksbctx.lineWidth = 3;
        ksbctx.beginPath();
        ksbctx.ellipse(mx, by, step * 0.24, thick * 0.28, -0.35, 0, Math.PI * 2);
        ksbctx.stroke();
      } else {
        // Delicate diamond chevron weave
        ksctx.fillStyle = 'rgba(195,200,210,0.72)';
        ksctx.beginPath();
        ksctx.moveTo(mx, by - 9);
        ksctx.lineTo(mx + 10, by);
        ksctx.lineTo(mx, by + 9);
        ksctx.lineTo(mx - 10, by);
        ksctx.closePath();
        ksctx.fill();
        ksctx.fillStyle = '#181a1e';
        ksctx.beginPath();
        ksctx.arc(mx, by, 3, 0, Math.PI * 2);
        ksctx.fill();

        ksbctx.fillStyle = '#dfdfdf';
        ksbctx.fillRect(mx - 6, by - 6, 12, 12);
      }
    }
  }
  const kashmiriShawl = configureTex(ksc, 1, 2, aniso, true);
  const kashmiriShawlBump = configureTex(ksbc, 1, 2, aniso, false);

  // 19. Traditional Kashmiri Trouser Cotton-Wool Twill Texture (512x512)
  const [trc, trctx] = makeCanvas(512, 512);
  trctx.fillStyle = '#2d3138';
  trctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    for (let x = 0; x < 512; x += 3) {
      const alt = ((x + y) % 9) < 4 ? 10 : -8;
      const n = Math.floor((Math.random() - 0.5) * 14);
      const r = 44 + alt + n;
      const g = 47 + alt + n;
      const b = 54 + alt + n;
      trctx.fillStyle = `rgb(${r},${g},${b})`;
      trctx.fillRect(x, y, 3, 3);
    }
  }
  const trouserFabric = configureTex(trc, 2, 2, aniso, true);

  // 20. Grained Calfskin Leather Shoe Texture (512x512)
  const [lsc, lsctx] = makeCanvas(512, 512);
  lsctx.fillStyle = '#1f1814';
  lsctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 22 + Math.floor(Math.random() * 24);
    lsctx.fillStyle = `rgba(${v + 12},${v + 4},${v - 2},0.55)`;
    lsctx.fillRect(Math.random() * 512, Math.random() * 512, 2.2, 2.2);
  }
  // Subtle leather crease highlights
  lsctx.strokeStyle = 'rgba(255,228,200,0.08)';
  lsctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const sy = Math.random() * 512;
    lsctx.beginPath();
    lsctx.moveTo(0, sy);
    lsctx.quadraticCurveTo(256, sy + (Math.random() - 0.5) * 26, 512, sy);
    lsctx.stroke();
  }
  const leatherShoe = configureTex(lsc, 1, 1, aniso, true);

  // 21. Woven Kashmiri Fabric Micro-Bump (kept for caps/accents/back-compat)
  const [fwc, fwctx] = makeCanvas(256, 256);
  fwctx.fillStyle = '#808080';
  fwctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    fwctx.fillStyle = y % 8 === 0 ? '#9c9c9c' : '#686868';
    fwctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    fwctx.fillStyle = x % 8 === 0 ? 'rgba(220,220,220,0.28)' : 'rgba(40,40,40,0.28)';
    fwctx.fillRect(x, 0, 2, 256);
  }
  const fabricWeave = configureTex(fwc, 3, 3, aniso, false);

  // 22. Weathered Mature Kashmiri Elder Skin (Age 45-65: pores, crow's feet, wrinkles, winter cheek blush)
  const [esc, esctx] = makeCanvas(512, 512);
  const [esbc, esbctx] = makeCanvas(512, 512);
  esctx.fillStyle = '#cf9e7e';
  esctx.fillRect(0, 0, 512, 512);
  esbctx.fillStyle = '#808080';
  esbctx.fillRect(0, 0, 512, 512);

  // Subtle warm subsurface tone patches & weathered sun/cold blush
  for (let i = 0; i < 420; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const r = 8 + Math.random() * 24;
    const warm = Math.random() > 0.45;
    const grad = esctx.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, warm ? 'rgba(176,110,82,0.1)' : 'rgba(222,188,162,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    esctx.fillStyle = grad;
    esctx.beginPath();
    esctx.arc(px, py, r, 0, Math.PI * 2);
    esctx.fill();
  }
  // Fine winter rosy cheek warmth across mid-face band
  const cheekGrad = esctx.createRadialGradient(256, 260, 20, 256, 260, 170);
  cheekGrad.addColorStop(0, 'rgba(182,92,76,0.18)');
  cheekGrad.addColorStop(1, 'rgba(0,0,0,0)');
  esctx.fillStyle = cheekGrad;
  esctx.fillRect(0, 120, 512, 260);

  // High-frequency pores & fine skin grain
  for (let i = 0; i < 6500; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const a = 0.04 + Math.random() * 0.08;
    esctx.fillStyle = Math.random() > 0.5 ? `rgba(110,72,54,${a})` : `rgba(235,204,180,${a * 0.7})`;
    esctx.fillRect(px, py, 1.3, 1.3);
    esbctx.fillStyle = Math.random() > 0.5 ? '#666666' : '#949494';
    esbctx.fillRect(px, py, 1.3, 1.3);
  }
  // Natural forehead creases & mature expression lines
  esctx.strokeStyle = 'rgba(104,64,46,0.28)';
  esbctx.strokeStyle = '#4c4c4c';
  for (let w = 0; w < 4; w++) {
    const wy = 112 + w * 18;
    esctx.lineWidth = 1.6 + Math.random() * 0.8;
    esbctx.lineWidth = 2.0;
    esctx.beginPath();
    esbctx.beginPath();
    esctx.moveTo(118, wy);
    esbctx.moveTo(118, wy);
    for (let x = 118; x <= 394; x += 28) {
      const jitter = Math.sin(x * 0.04 + w) * 3.5;
      esctx.lineTo(x, wy + jitter);
      esbctx.lineTo(x, wy + jitter);
    }
    esctx.stroke();
    esbctx.stroke();
  }
  // Delicate eye-corner crow's feet & fine age lines
  for (let side = -1; side <= 1; side += 2) {
    for (let l = 0; l < 5; l++) {
      const sx = 256 + side * 124;
      const sy = 212 + (l - 2) * 8;
      esctx.lineWidth = 1.2;
      esbctx.lineWidth = 1.5;
      esctx.beginPath();
      esbctx.beginPath();
      esctx.moveTo(sx, sy);
      esbctx.moveTo(sx, sy);
      esctx.lineTo(sx + side * (22 + Math.random() * 14), sy + (l - 2) * 5);
      esbctx.lineTo(sx + side * (22 + Math.random() * 14), sy + (l - 2) * 5);
      esctx.stroke();
      esbctx.stroke();
    }
  }
  const elderSkin = configureTex(esc, 1, 1, aniso, true);
  const elderSkinBump = configureTex(esbc, 1, 1, aniso, false);

  // 23. Handmade Kashmiri Willow-Woven Basketry (Kangri outer kaend)
  const [wwc, wwctx] = makeCanvas(512, 512);
  const [wwbc, wwbctx] = makeCanvas(512, 512);
  wwctx.fillStyle = '#3b2412'; // Deep woven crevice shadow
  wwctx.fillRect(0, 0, 512, 512);
  wwbctx.fillStyle = '#202020';
  wwbctx.fillRect(0, 0, 512, 512);

  // Vertical warp reeds
  const reedW = 16;
  for (let x = 0; x < 512; x += reedW) {
    const shade = 128 + Math.floor((Math.random() - 0.5) * 32);
    wwctx.fillStyle = `rgb(${shade + 22},${Math.floor(shade * 0.72)},${Math.floor(shade * 0.38)})`;
    wwctx.fillRect(x + 2, 0, reedW - 4, 512);
    wwbctx.fillStyle = '#909090';
    wwbctx.fillRect(x + 2, 0, reedW - 4, 512);
  }
  // Horizontal woven willow weft strips (alternating over/under cross-hatch!)
  const weftH = 14;
  for (let row = 0; row * weftH < 512; row++) {
    const y = row * weftH;
    for (let col = 0; col * reedW < 512; col++) {
      const x = col * reedW;
      const isOver = (row + col) % 2 === 0;
      if (!isOver) continue;
      const hueVar = Math.floor((Math.random() - 0.5) * 28);
      const grad = wwctx.createLinearGradient(x, y, x, y + weftH);
      grad.addColorStop(0, `rgb(${120 + hueVar},${78 + Math.floor(hueVar * 0.6)},${38})`);
      grad.addColorStop(0.5, `rgb(${182 + hueVar},${128 + Math.floor(hueVar * 0.6)},${68})`);
      grad.addColorStop(1, `rgb(${96 + hueVar},${62 + Math.floor(hueVar * 0.5)},${28})`);
      wwctx.fillStyle = grad;
      wwctx.fillRect(x - 1, y + 1, reedW + 2, weftH - 2);

      // Matching plump curved height profile in bump map
      const bg = wwbctx.createLinearGradient(x, y, x, y + weftH);
      bg.addColorStop(0, '#555555');
      bg.addColorStop(0.5, '#f0f0f0');
      bg.addColorStop(1, '#555555');
      wwbctx.fillStyle = bg;
      wwbctx.fillRect(x - 1, y + 1, reedW + 2, weftH - 2);
    }
  }
  const willowWeave = configureTex(wwc, 2, 2, aniso, true);
  const willowWeaveBump = configureTex(wwbc, 2, 2, aniso, false);

  // 24. Glowing Charcoal & Ash Ember Bed (inside Kangri earthen kundal)
  const [cec, cectx] = makeCanvas(256, 256);
  cectx.fillStyle = '#1b1817';
  cectx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 8 + Math.random() * 18;
    const hot = Math.random() > 0.35;
    const grad = cectx.createRadialGradient(px, py, 1, px, py, r);
    if (hot) {
      grad.addColorStop(0, 'rgba(255,196,74,0.95)');
      grad.addColorStop(0.35, 'rgba(245,84,18,0.88)');
      grad.addColorStop(0.75, 'rgba(92,24,10,0.65)');
      grad.addColorStop(1, 'rgba(20,16,16,0)');
    } else {
      grad.addColorStop(0, 'rgba(130,126,122,0.55)');
      grad.addColorStop(1, 'rgba(26,22,22,0)');
    }
    cectx.fillStyle = grad;
    cectx.beginPath();
    cectx.arc(px, py, r, 0, Math.PI * 2);
    cectx.fill();
  }
  const charcoalEmber = configureTex(cec, 1, 1, aniso, true);

  // 25. Soft Feathered Natural Smoke Wisp (drifting above glowing Kangri)
  const [smc, smctx] = makeCanvas(128, 128);
  const sg = smctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  sg.addColorStop(0, 'rgba(232,235,240,0.52)');
  sg.addColorStop(0.45, 'rgba(216,222,230,0.22)');
  sg.addColorStop(1, 'rgba(210,218,228,0)');
  smctx.fillStyle = sg;
  smctx.fillRect(0, 0, 128, 128);
  const smokeWisp = configureTex(smc, 1, 1, aniso, true);

  // 26. Kashmiri Mosque Saff Prayer Carpet (512x512 with row mihrab arches & gold trim)
  const [pcc, pcctx] = makeCanvas(512, 512);
  pcctx.fillStyle = '#6f1d24';
  pcctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const shade = Math.random() > 0.5 ? 'rgba(148,44,48,0.16)' : 'rgba(54,10,14,0.18)';
    pcctx.fillStyle = shade;
    pcctx.fillRect(Math.random() * 512, Math.random() * 512, 2.5, 2.5);
  }
  // 2 horizontal Saff rows across the tile
  for (let row = 0; row < 2; row++) {
    const y0 = row * 256;
    // Gold-emerald prayer line divider
    pcctx.fillStyle = '#d4a84f';
    pcctx.fillRect(0, y0, 512, 8);
    pcctx.fillStyle = '#184b36';
    pcctx.fillRect(0, y0 + 8, 512, 14);
    pcctx.fillStyle = '#c89b44';
    pcctx.fillRect(0, y0 + 22, 512, 4);
    // Individual musalla arch outlines (4 per row)
    for (let col = 0; col < 4; col++) {
      const cx = col * 128 + 64;
      pcctx.strokeStyle = '#d4a84f';
      pcctx.lineWidth = 3;
      pcctx.beginPath();
      pcctx.moveTo(cx - 52, y0 + 244);
      pcctx.lineTo(cx - 52, y0 + 96);
      pcctx.quadraticCurveTo(cx, y0 + 36, cx + 52, y0 + 96);
      pcctx.lineTo(cx + 52, y0 + 244);
      pcctx.closePath();
      pcctx.stroke();
      pcctx.strokeStyle = 'rgba(24,75,54,0.72)';
      pcctx.lineWidth = 5;
      pcctx.strokeRect(cx - 44, y0 + 104, 88, 130);
    }
  }
  const prayerCarpet = configureTex(pcc, 3, 4, aniso, true);

  // 27. Weathered Sandstone & Dressed Stonework (for Ghanta Ghar & heritage buildings)
  const [wcc, wcctx] = makeCanvas(512, 512);
  const [wcbc, wcbctx] = makeCanvas(512, 512);
  wcctx.fillStyle = '#b99f81';
  wcctx.fillRect(0, 0, 512, 512);
  wcbctx.fillStyle = '#808080';
  wcbctx.fillRect(0, 0, 512, 512);
  const stoneRows = 8;
  const stoneH = 512 / stoneRows;
  for (let r = 0; r < stoneRows; r++) {
    const y = r * stoneH;
    const cols = 4;
    const w = 512 / cols;
    const off = (r % 2) * (w * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * w + off;
      const v = 162 + Math.floor((Math.random() - 0.5) * 28);
      wcctx.fillStyle = `rgb(${v + 18},${v + 2},${v - 16})`;
      wcctx.fillRect(x + 2, y + 2, w - 4, stoneH - 4);
      wcbctx.fillStyle = `rgb(${128 + Math.floor((Math.random() - 0.5) * 26)},${128},${128})`;
      wcbctx.fillRect(x + 2, y + 2, w - 4, stoneH - 4);
      // Mortar joint
      wcctx.strokeStyle = 'rgba(72,62,52,0.52)';
      wcctx.lineWidth = 3;
      wcctx.strokeRect(x + 1.5, y + 1.5, w - 3, stoneH - 3);
      wcbctx.strokeStyle = '#363636';
      wcbctx.lineWidth = 3;
      wcbctx.strokeRect(x + 1.5, y + 1.5, w - 3, stoneH - 3);
    }
  }
  // Rainwater streaks & mineral pitting
  for (let i = 0; i < 42; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 380;
    const len = 40 + Math.random() * 140;
    const sg2 = wcctx.createLinearGradient(sx, sy, sx, sy + len);
    sg2.addColorStop(0, 'rgba(64,56,46,0.22)');
    sg2.addColorStop(1, 'rgba(64,56,46,0)');
    wcctx.fillStyle = sg2;
    wcctx.fillRect(sx, sy, 4 + Math.random() * 10, len);
  }
  for (let i = 0; i < 9000; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    wcctx.fillStyle = Math.random() > 0.5 ? 'rgba(48,40,34,0.14)' : 'rgba(240,224,202,0.14)';
    wcctx.fillRect(px, py, 2, 2);
    wcbctx.fillStyle = Math.random() > 0.5 ? '#686868' : '#9c9c9c';
    wcbctx.fillRect(px, py, 2, 2);
  }
  const weatheredConcrete = configureTex(wcc, 2, 3, aniso, true);
  const weatheredConcreteBump = configureTex(wcbc, 2, 3, aniso, false);

  // 28. Courtyard Mossy Stone Paving (Jamia Masjid courtyard & pathways)
  const [msc, msctx] = makeCanvas(512, 512);
  msctx.fillStyle = '#5c584e';
  msctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const x = c * (512 / 6);
      const y = r * (512 / 6);
      const v = 132 + Math.floor((Math.random() - 0.5) * 24);
      msctx.fillStyle = `rgb(${v + 8},${v + 4},${v - 4})`;
      msctx.fillRect(x + 3, y + 3, 512 / 6 - 6, 512 / 6 - 6);
    }
  }
  for (let i = 0; i < 220; i++) {
    msctx.fillStyle = 'rgba(66,94,54,0.16)';
    msctx.beginPath();
    msctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 14, 0, Math.PI * 2);
    msctx.fill();
  }
  const mossStone = configureTex(msc, 5, 5, aniso, true);

  // 29. Namda Embroidered Felt Carpet (Traditional Kashmiri wool felt with chain-stitch Chinar motifs)
  const [nc, nctx] = makeCanvas(512, 512);
  nctx.fillStyle = '#e7dcc8';
  nctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    nctx.fillStyle = i % 2 === 0 ? 'rgba(182,164,136,0.16)' : 'rgba(252,246,236,0.18)';
    nctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2);
  }
  nctx.strokeStyle = '#7f1d1d';
  nctx.lineWidth = 18;
  nctx.strokeRect(20, 20, 472, 472);
  nctx.strokeStyle = '#1e4620';
  nctx.lineWidth = 6;
  nctx.strokeRect(38, 38, 436, 436);
  nctx.strokeStyle = '#b45309';
  nctx.lineWidth = 4;
  nctx.strokeRect(52, 52, 408, 408);
  const drawFloralMotif = (mx: number, my: number, r: number) => {
    nctx.save();
    nctx.translate(mx, my);
    for (let p = 0; p < 6; p++) {
      nctx.rotate(Math.PI / 3);
      nctx.fillStyle = p % 2 === 0 ? '#991b1b' : '#b45309';
      nctx.beginPath();
      nctx.ellipse(0, -r * 0.55, r * 0.24, r * 0.48, 0, 0, Math.PI * 2);
      nctx.fill();
      nctx.strokeStyle = '#1e4620';
      nctx.lineWidth = 2;
      nctx.stroke();
    }
    nctx.fillStyle = '#d97706';
    nctx.beginPath();
    nctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    nctx.fill();
    nctx.restore();
  };
  drawFloralMotif(256, 256, 68);
  drawFloralMotif(132, 132, 34);
  drawFloralMotif(380, 132, 34);
  drawFloralMotif(132, 380, 34);
  drawFloralMotif(380, 380, 34);
  const namdaCarpet = configureTex(nc, 1, 1, aniso, true);

  // 30. Hammered Kashmiri Copper (Samovar, Trami & Degchi utensils)
  const [copC, copCtx] = makeCanvas(256, 256);
  copCtx.fillStyle = '#b85c2d';
  copCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const rad = 4 + Math.random() * 9;
    copCtx.fillStyle = i % 3 === 0 ? 'rgba(246,184,126,0.22)' : 'rgba(92,38,14,0.2)';
    copCtx.beginPath();
    copCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    copCtx.fill();
  }
  const copperHammered = configureTex(copC, 2, 2, aniso, true);

  // 31. Radial Vehicle Tire Tread Bump (deep sipes, chevron lugs & drainage channels)
  let tireTread: THREE.CanvasTexture;
  {
    const [ttc, ttctx] = makeCanvas(512, 512);
    ttctx.fillStyle = '#303030';
    ttctx.fillRect(0, 0, 512, 512);
    // Longitudinal circumferential water channels
    for (const gx of [128, 240, 272, 384]) {
      ttctx.fillStyle = '#181818';
      ttctx.fillRect(gx - 10, 0, 20, 512);
    }
    // Raised tread blocks & chevron sipes
    for (let y = 0; y < 512; y += 32) {
      ttctx.fillStyle = '#d4d4d4';
      ttctx.fillRect(28, y + 3, 84, 23);
      ttctx.fillRect(142, y + 4, 84, 22);
      ttctx.fillRect(286, y + 4, 84, 22);
      ttctx.fillRect(400, y + 3, 84, 23);
      // Angled fine traction sipes
      ttctx.strokeStyle = '#3b3b3b';
      ttctx.lineWidth = 3;
      ttctx.beginPath();
      ttctx.moveTo(28, y + 14);
      ttctx.lineTo(112, y + 20);
      ttctx.moveTo(484, y + 14);
      ttctx.lineTo(400, y + 20);
      ttctx.stroke();
    }
    tireTread = configureTex(ttc, 3, 1, aniso, false);
  }

  // 32. Himalayan Deodar Cedar Pine Needles Cutout (512x512 RGBA transparent sprays)
  let pineNeedles: THREE.CanvasTexture;
  {
    const [pnc, pnctx] = makeCanvas(512, 512);
    pnctx.clearRect(0, 0, 512, 512);
    // Dense needle sprays so alphaTest creates crisp evergreen bough silhouettes
    for (let i = 0; i < 1650; i++) {
      const cx = Math.random() * 512;
      const cy = Math.random() * 512;
      const len = 18 + Math.random() * 26;
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
      const shade = 160 + Math.floor(Math.random() * 90);
      pnctx.strokeStyle = `rgba(${Math.floor(shade * 0.85)},${shade},${Math.floor(shade * 0.86)},0.96)`;
      pnctx.lineWidth = 2.2 + Math.random() * 1.8;
      pnctx.beginPath();
      pnctx.moveTo(cx, cy);
      pnctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      pnctx.stroke();
    }
    // Woody twig centers
    for (let i = 0; i < 24; i++) {
      const tx = Math.random() * 512;
      const ty = Math.random() * 512;
      pnctx.strokeStyle = 'rgba(78, 52, 32, 0.88)';
      pnctx.lineWidth = 4;
      pnctx.beginPath();
      pnctx.moveTo(tx, ty);
      pnctx.lineTo(tx + (Math.random() - 0.5) * 90, ty + (Math.random() - 0.5) * 90);
      pnctx.stroke();
    }
    pineNeedles = configureTex(pnc, 2, 2, aniso, true);
  }

  // 33. Kashmiri Chinar Palmate Leaf Canopy Cutout (512x512 RGBA transparent clusters)
  let chinarLeaves: THREE.CanvasTexture;
  {
    const [clc, clctx] = makeCanvas(512, 512);
    clctx.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const lx = Math.random() * 512;
      const ly = Math.random() * 512;
      const sz = 14 + Math.random() * 18;
      const rot = Math.random() * Math.PI * 2;
      const v = 178 + Math.floor(Math.random() * 72);
      clctx.save();
      clctx.translate(lx, ly);
      clctx.rotate(rot);
      clctx.fillStyle = `rgba(${v},${v},${Math.floor(v * 0.96)},0.96)`;
      // 5-lobed palmate Chinar silhouette
      for (let lobe = -2; lobe <= 2; lobe++) {
        clctx.save();
        clctx.rotate(lobe * 0.54);
        clctx.beginPath();
        clctx.moveTo(0, 0);
        clctx.quadraticCurveTo(sz * 0.28, -sz * 0.55, 0, -sz * (lobe === 0 ? 1.05 : 0.84));
        clctx.quadraticCurveTo(-sz * 0.28, -sz * 0.55, 0, 0);
        clctx.fill();
        clctx.restore();
      }
      clctx.strokeStyle = 'rgba(0,0,0,0.22)';
      clctx.lineWidth = 1.2;
      clctx.beginPath();
      clctx.moveTo(0, 0);
      clctx.lineTo(0, -sz * 0.82);
      clctx.stroke();
      clctx.restore();
    }
    chinarLeaves = configureTex(clc, 2, 2, aniso, true);
  }

  // 34. Kashmiri Gold & Crimson Tilla / Sozni Pheran Border Embroidery (512x256)
  let tillaBorder: THREE.CanvasTexture;
  {
    const [tlc, tlctx] = makeCanvas(512, 256);
    tlctx.fillStyle = '#311a1d';
    tlctx.fillRect(0, 0, 512, 256);
    // Gold woven band
    tlctx.fillStyle = '#c89b3c';
    tlctx.fillRect(0, 14, 512, 16);
    tlctx.fillRect(0, 226, 512, 16);
    tlctx.fillStyle = '#8e242a';
    tlctx.fillRect(0, 42, 512, 172);
    // Repeating Paisley / Chinar gold stitch medallions
    for (let x = 32; x < 512; x += 64) {
      tlctx.strokeStyle = '#e8c167';
      tlctx.lineWidth = 4;
      tlctx.beginPath();
      tlctx.moveTo(x, 66);
      tlctx.bezierCurveTo(x + 26, 98, x + 22, 162, x, 190);
      tlctx.bezierCurveTo(x - 22, 162, x - 26, 98, x, 66);
      tlctx.stroke();
      tlctx.fillStyle = '#f3d27d';
      tlctx.beginPath();
      tlctx.arc(x, 128, 7, 0, Math.PI * 2);
      tlctx.fill();
    }
    tillaBorder = configureTex(tlc, 2, 1, aniso, true);
  }

  // 35. Architectural Window Glass Reflection + Curtained Interior Depth (256x256)
  let windowReflect: THREE.CanvasTexture;
  {
    const [wrc, wrctx] = makeCanvas(256, 256);
    const g = wrctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#5a7ea1');
    g.addColorStop(0.45, '#25394f');
    g.addColorStop(1, '#101822');
    wrctx.fillStyle = g;
    wrctx.fillRect(0, 0, 256, 256);
    // Faint warm room drapery silhouette behind glass
    wrctx.fillStyle = 'rgba(210, 175, 130, 0.12)';
    wrctx.fillRect(18, 22, 58, 210);
    wrctx.fillRect(180, 22, 58, 210);
    // Diagonal atmospheric reflection
    wrctx.fillStyle = 'rgba(220, 238, 255, 0.18)';
    wrctx.beginPath();
    wrctx.moveTo(0, 130);
    wrctx.lineTo(155, 0);
    wrctx.lineTo(205, 0);
    wrctx.lineTo(0, 185);
    wrctx.closePath();
    wrctx.fill();
    windowReflect = configureTex(wrc, 1, 1, aniso, true);
  }

  // 36. Soft Radial Crystalline Snowflake Sprite (128x128)
  let snowFlake: THREE.CanvasTexture;
  {
    const [sfc, sfctx] = makeCanvas(128, 128);
    const g = sfctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(235,245,255,0.85)');
    g.addColorStop(0.75, 'rgba(210,230,255,0.22)');
    g.addColorStop(1, 'rgba(210,230,255,0)');
    sfctx.fillStyle = g;
    sfctx.fillRect(0, 0, 128, 128);
    snowFlake = new THREE.CanvasTexture(sfc);
    snowFlake.colorSpace = THREE.SRGBColorSpace;
  }

  return {
    asphalt,
    asphaltBump,
    cobble,
    cobbleBump,
    dirt,
    kashmirWall,
    kashmirWallNight,
    wallBump,
    brickFacade,
    brickBump,
    tinRoof,
    roofBump,
    marble,
    woodDeck,
    terrainDetail,
    shopAwning,
    carpet,
    contactShadow,
    bark,
    clockDial,
    faceSkin,
    faceSkinBump,
    faceSkinRoughness,
    eyeIris,
    hairStrand,
    hairStrandBump,
    woolPheranAlbedo,
    woolPheranBump,
    kashmiriShawl,
    kashmiriShawlBump,
    trouserFabric,
    leatherShoe,
    fabricWeave,
    elderSkin,
    elderSkinBump,
    willowWeave,
    willowWeaveBump,
    charcoalEmber,
    smokeWisp,
    prayerCarpet,
    weatheredConcrete,
    weatheredConcreteBump,
    mossStone,
    namdaCarpet,
    copperHammered,
    tireTread,
    pineNeedles,
    chinarLeaves,
    tillaBorder,
    windowReflect,
    snowFlake,
    setAnisotropy: (nextAniso: number) => {
      const clamped = Math.min(aniso, Math.max(1, nextAniso));
      const allTex: THREE.CanvasTexture[] = [
        asphalt, asphaltBump, cobble, cobbleBump, dirt, kashmirWall, kashmirWallNight, wallBump,
        brickFacade, brickBump, tinRoof, roofBump, marble, woodDeck, terrainDetail, shopAwning,
        carpet, contactShadow, bark, clockDial, faceSkin, faceSkinBump, faceSkinRoughness,
        eyeIris, hairStrand, hairStrandBump, woolPheranAlbedo, woolPheranBump, kashmiriShawl, kashmiriShawlBump, trouserFabric,
        leatherShoe, fabricWeave, elderSkin, elderSkinBump, willowWeave, willowWeaveBump,
        charcoalEmber, smokeWisp, prayerCarpet, weatheredConcrete, weatheredConcreteBump, mossStone,
        namdaCarpet, copperHammered, tireTread, pineNeedles, chinarLeaves, tillaBorder, windowReflect,
      ];
      for (let i = 0; i < allTex.length; i++) {
        if (allTex[i].anisotropy !== clamped) {
          allTex[i].anisotropy = clamped;
          allTex[i].needsUpdate = true;
        }
      }
    },
    dispose: () => {
      asphalt.dispose();
      asphaltBump.dispose();
      cobble.dispose();
      cobbleBump.dispose();
      dirt.dispose();
      kashmirWall.dispose();
      kashmirWallNight.dispose();
      wallBump.dispose();
      brickFacade.dispose();
      brickBump.dispose();
      tinRoof.dispose();
      roofBump.dispose();
      marble.dispose();
      woodDeck.dispose();
      terrainDetail.dispose();
      shopAwning.dispose();
      carpet.dispose();
      contactShadow.dispose();
      bark.dispose();
      clockDial.dispose();
      faceSkin.dispose();
      faceSkinBump.dispose();
      faceSkinRoughness.dispose();
      eyeIris.dispose();
      hairStrand.dispose();
      hairStrandBump.dispose();
      woolPheranAlbedo.dispose();
      woolPheranBump.dispose();
      kashmiriShawl.dispose();
      kashmiriShawlBump.dispose();
      trouserFabric.dispose();
      leatherShoe.dispose();
      fabricWeave.dispose();
      elderSkin.dispose();
      elderSkinBump.dispose();
      willowWeave.dispose();
      willowWeaveBump.dispose();
      charcoalEmber.dispose();
      smokeWisp.dispose();
      prayerCarpet.dispose();
      weatheredConcrete.dispose();
      weatheredConcreteBump.dispose();
      mossStone.dispose();
      namdaCarpet.dispose();
      copperHammered.dispose();
      tireTread.dispose();
      pineNeedles.dispose();
      chinarLeaves.dispose();
      tillaBorder.dispose();
      windowReflect.dispose();
      snowFlake.dispose();
    },
  };
}
