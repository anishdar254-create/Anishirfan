import * as THREE from 'three';
import type { SeasonKind, VehicleKind } from './types';
import type { ProceduralTextureSet } from './textures';
import type { ColliderBox } from './worldMath';
import type { NpcDialogueCategory, NpcVoicePersona } from './koshurDialogue';

export interface KunzerNpcSpec {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wanderRadius: number;
  pheranHex: string;
  accentHex: string;
  headgear: 'karakul' | 'woolen' | 'turban' | 'none';
  isWoman?: boolean;
  isElder?: boolean;
  hasKangri?: boolean;
  role: 'talk' | 'shop' | 'stroll';
  persona: NpcVoicePersona;
  category: NpcDialogueCategory;
  greeting: string;
}

export interface KunzerVehicleSpawn {
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  color: string;
}

export interface KunzerTownSystem {
  npcs: KunzerNpcSpec[];
  vehicleSpawns: KunzerVehicleSpawn[];
  applySeason: (season: SeasonKind) => void;
}

function makeSignTexture(title: string, subtitle: string, bg: string, fg: string, border = '#facc15'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  // Subtle weathered grain
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 65; i++) {
    ctx.fillRect((i * 73) % 512, (i * 37) % 128, 18, 2);
  }
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(title, 256, 48);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(subtitle, 256, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildKunzerTown(
  parentChunk: THREE.Group,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  wallNightMat: THREE.MeshStandardMaterial,
  lampBulbMat: THREE.MeshStandardMaterial,
  groundHeightAt: (x: number, z: number) => number,
): KunzerTownSystem {
  const snowCaps: THREE.Object3D[] = [];
  const root = new THREE.Group();
  root.name = 'KunzerBaramullaTown';
  parentChunk.add(root);

  // Shared PBR Materials
  const brickMat = new THREE.MeshStandardMaterial({
    color: '#c9886b',
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.08,
    roughness: 0.88,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: '#dfd5c3',
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.06,
    roughness: 0.86,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: '#4e331f',
    map: textures.woodDeck,
    roughness: 0.78,
  });
  const woodLightMat = new THREE.MeshStandardMaterial({
    color: '#7c5334',
    map: textures.woodDeck,
    roughness: 0.74,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#9c9e9a',
    map: textures.mossStone,
    bumpMap: textures.weatheredConcreteBump,
    bumpScale: 0.07,
    roughness: 0.9,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#94989d',
    bumpMap: textures.weatheredConcreteBump,
    bumpScale: 0.06,
    roughness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#9ec5df',
    map: textures.windowReflect,
    roughness: 0.09,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: '#5a6570',
    map: textures.tinRoof,
    bumpMap: textures.roofBump,
    bumpScale: 0.06,
    roughness: 0.56,
    metalness: 0.45,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#d47c4a',
    map: textures.copperHammered,
    roughness: 0.26,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a13d',
    roughness: 0.24,
    metalness: 0.9,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#edf2f7',
    roughness: 0.88,
    metalness: 0.0,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    emissive: '#f97316',
    emissiveIntensity: 1.25,
    roughness: 0.45,
  });
  const wuduWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#1b6d7c',
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  });

  const makeRoofMat = (hex: string) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      map: textures.tinRoof,
      bumpMap: textures.roofBump,
      bumpScale: 0.09,
      roughness: 0.52,
      metalness: 0.34,
    });

  const addBoxCollider = (x: number, z: number, w: number, d: number, yaw: number, height: number) => {
    const c = Math.abs(Math.cos(yaw));
    const s = Math.abs(Math.sin(yaw));
    const hx = (w * c + d * s) * 0.5;
    const hz = (w * s + d * c) * 0.5;
    colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, height });
  };

  // Helper: Realistic Kashmiri multi-storey commercial shopfront with pitched roof & winter snow cap
  const buildMarketShop = (cfg: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    yaw: number;
    title: string;
    subtitle: string;
    signBg: string;
    signFg: string;
    roofHex: string;
    awningHex: string;
    useBrick?: boolean;
  }) => {
    const g = new THREE.Group();
    const baseY = groundHeightAt(cfg.x, cfg.z);
    g.position.set(cfg.x, baseY, cfg.z);
    g.rotation.y = cfg.yaw;

    // Raised footpath / concrete plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 1.4, 0.38, cfg.d + 2.2), concreteMat);
    plinth.position.set(0, 0.19, 0.4);
    plinth.receiveShadow = true;
    g.add(plinth);

    // Main building body
    const wallMat = cfg.useBrick ? brickMat : plasterMat;
    const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), wallMat);
    body.position.set(0, cfg.h * 0.5 + 0.25, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Deodar timber seismic tie beams (traditional Kashmiri taq/dhajji-dewari detail)
    for (const by of [3.5, cfg.h - 0.15]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.16, 0.2, cfg.d + 0.16), woodDarkMat);
      beam.position.set(0, by + 0.2, 0);
      g.add(beam);
    }

    // Ground floor shopfront bays (open glazed display + half-rolled steel shutter)
    const bays = Math.max(2, Math.round(cfg.w / 3.8));
    const bayW = (cfg.w - 1.2) / bays;
    for (let i = 0; i < bays; i++) {
      const bx = -cfg.w * 0.5 + 0.6 + bayW * (i + 0.5);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.24, 2.75, 0.18), woodDarkMat);
      frame.position.set(bx, 1.72, cfg.d * 0.5 + 0.03);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.48, 2.45, 0.12), i % 2 === 0 ? glassMat : wallNightMat);
      glass.position.set(bx, 1.66, cfg.d * 0.5 + 0.08);
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.42, 0.58, 0.14), shutterMat);
      shutter.position.set(bx, 2.76, cfg.d * 0.5 + 0.12);
      g.add(frame, glass, shutter);
    }

    // Striped shopfront awning projecting over footpath
    const awningMat = new THREE.MeshStandardMaterial({
      color: cfg.awningHex,
      map: textures.shopAwning,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.3, 0.12, 1.85), awningMat);
    awning.position.set(0, 3.25, cfg.d * 0.5 + 0.85);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    g.add(awning);

    // High-resolution custom Kashmiri signboard
    const signTex = makeSignTexture(cfg.title, cfg.subtitle, cfg.signBg, cfg.signFg);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(cfg.w - 0.6, 7.6), 1.3, 0.16),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.46 }),
    );
    sign.position.set(0, 4.15, cfg.d * 0.5 + 0.14);
    g.add(sign);

    // Upper storey Pinjrakari timber windows & small carved balcony
    if (cfg.h >= 6.8) {
      const winCount = Math.max(2, Math.floor(cfg.w / 3.4));
      for (let i = 0; i < winCount; i++) {
        const wx = -((winCount - 1) * 1.45) + i * 2.9;
        const wf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.16), woodDarkMat);
        wf.position.set(wx, 5.85, cfg.d * 0.5 + 0.04);
        const wp = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.18, 0.1), glassMat);
        wp.position.set(wx, 5.85, cfg.d * 0.5 + 0.08);
        g.add(wf, wp);
      }
      const balcDeck = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.62, 0.18, 1.1), woodLightMat);
      balcDeck.position.set(0, 5.05, cfg.d * 0.5 + 0.55);
      const balcRail = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.62, 0.12, 0.12), woodDarkMat);
      balcRail.position.set(0, 5.85, cfg.d * 0.5 + 1.04);
      g.add(balcDeck, balcRail);
    }

    // Pitched corrugated Kashmiri tin roof
    const roofH = 2.65;
    const roofGeo = new THREE.ConeGeometry(1, 1, 4);
    const roof = new THREE.Mesh(roofGeo, makeRoofMat(cfg.roofHex));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((cfg.w + 1.4) * 0.72, roofH, (cfg.d + 1.4) * 0.72);
    roof.position.set(0, cfg.h + 0.25 + roofH * 0.5, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Winter snow-covered rooftop cap (shown automatically in winter season)
    const snowCap = new THREE.Mesh(roofGeo, snowMat);
    snowCap.rotation.y = Math.PI / 4;
    snowCap.scale.set((cfg.w + 1.55) * 0.73, roofH * 0.96, (cfg.d + 1.55) * 0.73);
    snowCap.position.set(0, cfg.h + 0.4 + roofH * 0.52, 0);
    snowCap.visible = false;
    g.add(snowCap);
    snowCaps.push(snowCap);

    // Subtle warm storefront lamp bulb
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampBulbMat);
    bulb.position.set(0, 3.05, cfg.d * 0.5 + 1.35);
    g.add(bulb);

    root.add(g);
    addBoxCollider(cfg.x, cfg.z, cfg.w, cfg.d, cfg.yaw, baseY + cfg.h + 2);
  };

  // Helper: Traditional Kashmiri Village House with brick lower storey, carved timber upper storey & winter snow cap
  const buildVillageHome = (x: number, z: number, w: number, h: number, d: number, yaw: number, roofHex: string) => {
    const g = new THREE.Group();
    const baseY = groundHeightAt(x, z);
    g.position.set(x, baseY, z);
    g.rotation.y = yaw;

    const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.7, d + 0.8), stoneMat);
    stoneBase.position.y = 0.35;
    stoneBase.receiveShadow = true;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.52, d), brickMat);
    lower.position.y = 0.7 + h * 0.26;
    lower.castShadow = true;
    lower.receiveShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, h * 0.48, d + 0.45), plasterMat);
    upper.position.y = 0.7 + h * 0.76;
    upper.castShadow = true;
    upper.receiveShadow = true;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.22, d + 0.7), woodDarkMat);
    belt.position.y = 0.7 + h * 0.52;
    g.add(stoneBase, lower, upper, belt);

    // Carved windows on front
    for (const wx of [-w * 0.26, w * 0.26]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 0.16), woodDarkMat);
      f.position.set(wx, 0.7 + h * 0.76, d * 0.5 + 0.24);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.0, 0.1), glassMat);
      gl.position.set(wx, 0.7 + h * 0.76, d * 0.5 + 0.28);
      g.add(f, gl);
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.2, 0.16), woodDarkMat);
    door.position.set(0, 1.8, d * 0.5 + 0.04);
    g.add(door);

    const roofGeo = new THREE.ConeGeometry(1, 1, 4);
    const roofH = 2.9;
    const roof = new THREE.Mesh(roofGeo, makeRoofMat(roofHex));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((w + 1.8) * 0.72, roofH, (d + 1.8) * 0.72);
    roof.position.y = 0.7 + h + roofH * 0.5;
    roof.castShadow = true;
    g.add(roof);

    const snowCap = new THREE.Mesh(roofGeo, snowMat);
    snowCap.rotation.y = Math.PI / 4;
    snowCap.scale.set((w + 1.95) * 0.73, roofH * 0.96, (d + 1.95) * 0.73);
    snowCap.position.y = 0.85 + h + roofH * 0.52;
    snowCap.visible = false;
    g.add(snowCap);
    snowCaps.push(snowCap);

    // Traditional brick chimney
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), brickMat);
    chim.position.set(w * 0.25, 0.7 + h + roofH * 0.65, -d * 0.15);
    g.add(chim);

    root.add(g);
    addBoxCollider(x, z, w, d, yaw, baseY + h + 2);
  };

  // =========================================================================
  // 1. KUNZER MAIN MARKET COMMERCIAL BUILDINGS (Safely outside road lanes)
  // =========================================================================
  buildMarketShop({
    x: -234, z: -83, w: 9.8, h: 7.4, d: 6.4, yaw: -Math.PI * 0.22,
    title: 'KUNZER SUPER KIRYANA', subtitle: 'GROCERY · RICE · SPICES · DAILY NEEDS',
    signBg: '#14532d', signFg: '#fef08a', roofHex: '#4f626e', awningHex: '#f5f0e1', useBrick: true,
  });
  buildMarketShop({
    x: -224, z: -72, w: 8.6, h: 7.0, d: 6.2, yaw: -Math.PI * 0.22,
    title: 'KANDUR BAKERY & TANDOOR', subtitle: 'FRESH LAVASA · GIRDA · KULCHA · SHEERMAL',
    signBg: '#7c2d12', signFg: '#fde68a', roofHex: '#6e5245', awningHex: '#fde68a', useBrick: true,
  });
  buildMarketShop({
    x: -277, z: -135, w: 10.2, h: 7.6, d: 6.6, yaw: Math.PI * 0.78,
    title: 'WAZWAN & NOON CHAI HOUSE', subtitle: 'MASALA ROTI · ROGAN JOSH · SAMOVAR CHAI',
    signBg: '#7f1d1d', signFg: '#fef08a', roofHex: '#4c5f58', awningHex: '#f5d0b5', useBrick: false,
  });
  buildMarketShop({
    x: -286, z: -146, w: 8.4, h: 7.0, d: 6.2, yaw: Math.PI * 0.78,
    title: 'CHINAR PHARMACY & CLINIC', subtitle: 'MEDICINES · FIRST AID · 24H CHEMIST',
    signBg: '#0c4a6e', signFg: '#e0f2fe', roofHex: '#475569', awningHex: '#dbeafe', useBrick: false,
  });
  buildMarketShop({
    x: -269, z: -91, w: 8.2, h: 7.2, d: 5.8, yaw: Math.PI * 0.28,
    title: 'BARAMULLA DRY FRUITS', subtitle: 'APPLES · WALNUTS · SAFFRON · HONEY',
    signBg: '#3b2416', signFg: '#facc15', roofHex: '#5c4b3f', awningHex: '#fcd34d', useBrick: true,
  });
  buildMarketShop({
    x: -261, z: -76, w: 8.8, h: 7.2, d: 6.0, yaw: Math.PI * 0.56,
    title: 'AL-NOOR PHERAN & CLOTHS', subtitle: 'KASHMIRI WOOLLENS · SHAWLS · TAILORING',
    signBg: '#312e81', signFg: '#fef08a', roofHex: '#435563', awningHex: '#e2e8f0', useBrick: true,
  });

  // =========================================================================
  // 2. STREET VENDORS (Noon Chai Samovar, Masala Roti & Fresh Baramulla Apples)
  // =========================================================================
  const buildSamovarTeaStall = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    const y = groundHeightAt(x, z);
    g.position.set(x, y, z);
    g.rotation.y = yaw;

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.2), woodDarkMat);
    counter.position.set(0, 0.5, 0);
    counter.castShadow = true;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.08, 1.25), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.85 }));
    cloth.position.set(0, 1.02, 0);

    // Hammered Copper Kashmiri Samovar Urn
    const samBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.16, 12), brassMat);
    samBase.position.set(-0.6, 1.14, 0.05);
    const samBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.52, 14), copperMat);
    samBody.position.set(-0.6, 1.46, 0.05);
    const samDome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), copperMat);
    samDome.position.set(-0.6, 1.72, 0.05);
    const samChimney = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.28, 8), emberMat);
    samChimney.position.set(-0.6, 1.9, 0.05);

    // Brass Noon Chai pyalas (cups) & kettle
    for (let i = 0; i < 4; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.045, 0.08, 8), brassMat);
      cup.position.set(0.15 + i * 0.24, 1.1, 0.15);
      g.add(cup);
    }

    // Overhead awning poles + signboard
    for (const sx of [-1.45, 1.45]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 6), woodDarkMat);
      post.position.set(sx, 1.28, 0.4);
      g.add(post);
    }
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.1, 1.9),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', map: textures.shopAwning, roughness: 0.85 }),
    );
    awning.position.set(0, 2.52, 0.1);
    awning.rotation.x = 0.22;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.52, 0.08),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('NOON CHAI & KAHWA', 'HOT SAMOVAR TEA · ₹15', '#7f1d1d', '#fde68a'),
        roughness: 0.5,
      }),
    );
    banner.position.set(0, 2.48, 1.0);

    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.1, 1.95), snowMat);
    snowTop.position.set(0, 2.62, 0.1);
    snowTop.rotation.x = 0.22;
    snowTop.visible = false;
    snowCaps.push(snowTop);

    g.add(counter, cloth, samBase, samBody, samDome, samChimney, awning, banner, snowTop);
    root.add(g);
    addBoxCollider(x, z, 3.3, 1.4, yaw, y + 2.6);
  };

  const buildMasalaRotiStall = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    const y = groundHeightAt(x, z);
    g.position.set(x, y, z);
    g.rotation.y = yaw;

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.25), woodLightMat);
    counter.position.set(0, 0.5, 0);
    counter.castShadow = true;

    // Glowing clay tandoor hearth + tawa griddle
    const tawa = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.42, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#1e242b', roughness: 0.42, metalness: 0.72 }),
    );
    tawa.position.set(-0.75, 1.06, 0);
    const fireRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 6, 16), emberMat);
    fireRing.rotation.x = Math.PI / 2;
    fireRing.position.set(-0.75, 1.04, 0);

    // Golden stacks of Masala Roti, Lavasa & Girda bread
    const breadMat = new THREE.MeshStandardMaterial({ color: '#c48543', roughness: 0.9 });
    const spiceMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.88 });
    for (let i = 0; i < 6; i++) {
      const roti = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.045, 10), i % 2 === 0 ? breadMat : spiceMat);
      roti.position.set(0.25 + (i % 3) * 0.46, 1.04 + Math.floor(i / 3) * 0.06, 0.05);
      g.add(roti);
    }

    for (const sx of [-1.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), woodDarkMat);
      post.position.set(sx, 1.25, 0.42);
      g.add(post);
    }
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.1, 1.9),
      new THREE.MeshStandardMaterial({ color: '#fef08a', map: textures.shopAwning, roughness: 0.85 }),
    );
    awning.position.set(0, 2.48, 0.1);
    awning.rotation.x = 0.2;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.52, 0.08),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('MASALA ROTI & KANDUR', 'FRESH KASHMIRI STREET FOOD', '#7c2d12', '#fef08a'),
        roughness: 0.5,
      }),
    );
    banner.position.set(0, 2.44, 1.0);

    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.1, 1.95), snowMat);
    snowTop.position.set(0, 2.58, 0.1);
    snowTop.rotation.x = 0.2;
    snowTop.visible = false;
    snowCaps.push(snowTop);

    g.add(counter, tawa, fireRing, awning, banner, snowTop);
    root.add(g);
    addBoxCollider(x, z, 3.5, 1.4, yaw, y + 2.5);
  };

  const buildAppleCart = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    const y = groundHeightAt(x, z);
    g.position.set(x, y, z);
    g.rotation.y = yaw;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 1.25), woodLightMat);
    bed.position.y = 0.78;
    bed.castShadow = true;
    g.add(bed);
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#2b2623', roughness: 0.88 });
    for (const [wx, wz] of [[-0.95, 0.65], [0.95, 0.65], [-0.95, -0.65], [0.95, -0.65]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.38, wz);
      g.add(w);
    }
    const crateMat = new THREE.MeshStandardMaterial({ color: '#8f6542', roughness: 0.9 });
    const redAppleMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.42 });
    const goldAppleMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.45 });
    const appleGeo = new THREE.SphereGeometry(0.08, 6, 5);
    for (let c = -1; c <= 1; c++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.95), crateMat);
      crate.position.set(c * 0.74, 0.98, 0);
      g.add(crate);
      for (let a = 0; a < 9; a++) {
        const apple = new THREE.Mesh(appleGeo, c === 0 ? goldAppleMat : redAppleMat);
        apple.position.set(
          c * 0.74 + ((a % 3) - 1) * 0.18,
          1.12,
          (Math.floor(a / 3) - 1) * 0.24,
        );
        g.add(apple);
      }
    }
    root.add(g);
    addBoxCollider(x, z, 2.5, 1.4, yaw, y + 1.4);
  };

  buildSamovarTeaStall(-242, -94, -Math.PI * 0.22);
  buildMasalaRotiStall(-258, -132, Math.PI * 0.78);
  buildAppleCart(-235, -120, Math.PI * 0.28);

  // =========================================================================
  // 3. KUNZER LOCAL BUS STAND SHELTER
  // =========================================================================
  {
    const bx = -256;
    const bz = -87;
    const byaw = Math.PI * 0.52;
    const by = groundHeightAt(bx, bz);
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = byaw;

    const pad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 3.4), concreteMat);
    pad.position.y = 0.14;
    pad.receiveShadow = true;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.7, 0.2), plasterMat);
    backWall.position.set(0, 1.48, -1.35);
    backWall.castShadow = true;
    const sideMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.45, metalness: 0.65 });
    for (const sx of [-3.3, 3.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.85, 0.18), sideMat);
      post.position.set(sx, 1.55, 1.2);
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 2.5), glassMat);
      sidePanel.position.set(sx, 1.4, -0.05);
      bg.add(post, sidePanel);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.18, 3.6), makeRoofMat('#1e3a5f'));
    roof.position.set(0, 2.95, 0);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.14, 3.65), snowMat);
    snowCap.position.set(0, 3.1, 0);
    snowCap.rotation.x = 0.08;
    snowCap.visible = false;
    snowCaps.push(snowCap);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 0.6), woodLightMat);
    bench.position.set(0, 0.62, -0.78);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.85, 0.14),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('KUNZER BUS STAND', 'TANGMARG · BARAMULLA · SRINAGAR', '#1d4ed8', '#ffffff'),
        roughness: 0.45,
      }),
    );
    signBoard.position.set(0, 3.45, 1.55);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampBulbMat);
    bulb.position.set(0, 2.74, 0.2);

    bg.add(pad, backWall, roof, snowCap, bench, signBoard, bulb);
    root.add(bg);
    addBoxCollider(bx, bz, 6.8, 1.4, byaw, by + 3.0);
  }

  // =========================================================================
  // 4. KUNZER JAMIA MASJID & SURROUNDING RESIDENTIAL VILLAGE HOMES
  // =========================================================================
  {
    const mx = -286;
    const mz = -84;
    const my = groundHeightAt(mx, mz);
    const mg = new THREE.Group();
    mg.position.set(mx, my, mz);

    // Moss-stone courtyard platform
    const court = new THREE.Mesh(new THREE.BoxGeometry(20, 0.28, 20), stoneMat);
    court.position.y = 0.14;
    court.receiveShadow = true;
    mg.add(court);

    // Low perimeter brick walls leaving wide east entrance
    const wallH = 1.6;
    const wN = new THREE.Mesh(new THREE.BoxGeometry(20, wallH, 0.45), brickMat);
    wN.position.set(0, 0.28 + wallH * 0.5, -9.8);
    const wS = new THREE.Mesh(new THREE.BoxGeometry(20, wallH, 0.45), brickMat);
    wS.position.set(0, 0.28 + wallH * 0.5, 9.8);
    const wW = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallH, 20), brickMat);
    wW.position.set(-9.8, 0.28 + wallH * 0.5, 0);
    const wE1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallH, 6.5), brickMat);
    wE1.position.set(9.8, 0.28 + wallH * 0.5, -6.6);
    const wE2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallH, 6.5), brickMat);
    wE2.position.set(9.8, 0.28 + wallH * 0.5, 6.6);
    mg.add(wN, wS, wW, wE1, wE2);

    // Main Entrance Gateway Arch + Signboard
    const gateSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.95, 5.2),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('JAMIA MASJID KUNZER', 'BARAMULLA · KASHMIR HERITAGE MOSQUE', '#14532d', '#facc15'),
        roughness: 0.48,
      }),
    );
    gateSign.position.set(9.85, 3.65, 0);
    for (const gz of [-2.4, 2.4]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.9, 0.7), brickMat);
      gp.position.set(9.8, 1.95, gz);
      gp.castShadow = true;
      mg.add(gp);
    }
    const gLintel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 5.6), woodDarkMat);
    gLintel.position.set(9.8, 4.15, 0);
    mg.add(gLintel, gateSign);

    // Main Kashmiri Prayer Hall (West Sanctuary)
    const hall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.4, 14.2), brickMat);
    hall.position.set(-4.0, 2.95, 0);
    hall.castShadow = true;
    hall.receiveShadow = true;
    mg.add(hall);

    // Carved Pinjrakari wood facade arches & warm windows facing courtyard
    for (const az of [-4.2, 0, 4.2]) {
      const archF = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 2.5), woodDarkMat);
      archF.position.set(1.26, 2.0, az);
      const archG = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.9, 2.0), glassMat);
      archG.position.set(1.3, 1.95, az);
      mg.add(archF, archG);
    }

    // Traditional multi-tiered Kashmiri pyramid roof + spire + brass kalash finial
    const rMat = makeRoofMat('#375148');
    const tier1Geo = new THREE.ConeGeometry(1, 1, 4);
    const tier1 = new THREE.Mesh(tier1Geo, rMat);
    tier1.rotation.y = Math.PI / 4;
    tier1.scale.set(9.2, 3.1, 11.8);
    tier1.position.set(-4.0, 7.15, 0);
    tier1.castShadow = true;
    const lanternNeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 3.2), woodLightMat);
    lanternNeck.position.set(-4.0, 8.9, 0);
    const tier2 = new THREE.Mesh(tier1Geo, rMat);
    tier2.rotation.y = Math.PI / 4;
    tier2.scale.set(3.4, 3.2, 3.4);
    tier2.position.set(-4.0, 11.2, 0);
    tier2.castShadow = true;
    const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), brassMat);
    kalash.position.set(-4.0, 13.0, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 2.0, 8), brassMat);
    mast.position.set(-4.0, 14.0, 0);
    mg.add(tier1, lanternNeck, tier2, kalash, mast);

    // Winter snow caps on both pyramid tiers
    const s1 = new THREE.Mesh(tier1Geo, snowMat);
    s1.rotation.y = Math.PI / 4;
    s1.scale.set(9.35, 2.95, 11.95);
    s1.position.set(-4.0, 7.3, 0);
    s1.visible = false;
    const s2 = new THREE.Mesh(tier1Geo, snowMat);
    s2.rotation.y = Math.PI / 4;
    s2.scale.set(3.5, 3.05, 3.5);
    s2.position.set(-4.0, 11.32, 0);
    s2.visible = false;
    mg.add(s1, s2);
    snowCaps.push(s1, s2);

    // Courtyard Wudu Ablution Basin
    const basin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.72, 3.6), stoneMat);
    basin.position.set(5.0, 0.62, 0);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), wuduWaterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(5.0, 0.99, 0);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.9, 8), stoneMat);
    sp.position.set(5.0, 1.05, 0);
    mg.add(basin, water, sp);

    // Courtyard hanging lanterns
    for (const [lx, lz] of [[3.0, -6.5], [3.0, 6.5], [8.5, -2.5], [8.5, 2.5]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.9, 6), woodDarkMat);
      post.position.set(lx, 1.7, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lampBulbMat);
      bulb.position.set(lx, 3.22, lz);
      mg.add(post, bulb);
    }

    root.add(mg);
    addBoxCollider(mx - 4.0, mz, 10.6, 14.2, 0, my + 8.0);
  }

  // Surrounding Traditional Kashmiri Residential Village Homes
  buildVillageHome(-304, -72, 10.0, 7.2, 8.2, 0.12, '#5a6b73');
  buildVillageHome(-273, -63, 9.6, 7.0, 7.8, 0.65, '#6e4e40');
  buildVillageHome(-306, -98, 10.4, 7.4, 8.0, -0.18, '#4a6056');

  // =========================================================================
  // 5. KASHMIRI APPLE ORCHARDS & GREEN TERRACED FIELDS (Instanced, Zero Lag)
  // =========================================================================
  const orchardSpots: { x: number; y: number; z: number; s: number }[] = [];
  // Orchard 1: West of Kunzer Jamia Masjid (Baramulla Apple Belt)
  for (let gx = 0; gx < 5; gx++) {
    for (let gz = 0; gz < 3; gz++) {
      const ox = -316 - gx * 8.2 + (gz % 2) * 2.5;
      const oz = -96 + gz * 8.4;
      orchardSpots.push({ x: ox, y: groundHeightAt(ox, oz), z: oz, s: 0.9 + ((gx + gz) % 3) * 0.14 });
    }
  }
  // Orchard 2: North-East hillside slope near Chinar Valley School
  for (let gx = 0; gx < 4; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      const ox = -266 + gx * 8.6;
      const oz = -168 - gz * 8.8;
      orchardSpots.push({ x: ox, y: groundHeightAt(ox, oz), z: oz, s: 0.92 + (gx % 2) * 0.16 });
    }
  }

  // Low terraced green field pads under orchards
  const fieldMat = new THREE.MeshStandardMaterial({ color: '#3b6f37', roughness: 0.94 });
  const fieldPads: THREE.Mesh[] = [];
  for (const [fx, fz, fw, fd] of [[-332, -88, 42, 24], [-253, -172, 34, 18]]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.18, fd), fieldMat);
    pad.position.set(fx, groundHeightAt(fx, fz) + 0.02, fz);
    pad.receiveShadow = true;
    root.add(pad);
    fieldPads.push(pad);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.3, 7);
  trunkGeo.translate(0, 1.15, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, bumpMap: textures.bark, bumpScale: 0.07, roughness: 0.94 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, orchardSpots.length);

  const canopyGeo = new THREE.DodecahedronGeometry(2.15, 1);
  canopyGeo.scale(1.18, 0.85, 1.12);
  canopyGeo.translate(0, 3.1, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#3c7a38',
    map: textures.chinarLeaves,
    alphaTest: 0.26,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, orchardSpots.length);
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  // Instanced Crimson Kashmiri Apples hanging on each orchard tree
  const applesPerTree = 5;
  const appleGeo = new THREE.SphereGeometry(0.16, 6, 5);
  const appleMat = new THREE.MeshStandardMaterial({ color: '#c41e24', roughness: 0.36 });
  const appleInst = new THREE.InstancedMesh(appleGeo, appleMat, orchardSpots.length * applesPerTree);

  const dummy = new THREE.Object3D();
  orchardSpots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.05, p.z);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    canopyInst.setMatrixAt(idx, dummy.matrix);

    for (let a = 0; a < applesPerTree; a++) {
      const ang = (a / applesPerTree) * Math.PI * 2 + idx * 0.4;
      dummy.position.set(
        p.x + Math.cos(ang) * 1.55 * p.s,
        p.y + (2.45 + (a % 2) * 0.6) * p.s,
        p.z + Math.sin(ang) * 1.55 * p.s,
      );
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      appleInst.setMatrixAt(idx * applesPerTree + a, dummy.matrix);
    }
  });
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  appleInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst, appleInst);

  // Seasonal Adaptation (Winter snow-covered rooftops & orchard seasonal colors)
  const applySeason = (season: SeasonKind) => {
    const isWinter = season === 'winter';
    for (let i = 0; i < snowCaps.length; i++) {
      snowCaps[i].visible = isWinter;
    }
    if (season === 'spring') {
      canopyMat.color.set('#e59ab4'); // Pink-white Kashmiri apple blossoms
      appleInst.visible = false;
      fieldMat.color.set('#4d873e');
    } else if (season === 'summer') {
      canopyMat.color.set('#387834');
      appleInst.visible = true;
      appleMat.color.set('#be2424');
      fieldMat.color.set('#3b6f37');
    } else if (season === 'autumn') {
      canopyMat.color.set('#b8742a');
      appleInst.visible = true;
      appleMat.color.set('#9f1212');
      fieldMat.color.set('#7a723c');
    } else {
      canopyMat.color.set('#d5e0ec'); // Snow-dusted orchard canopy
      appleInst.visible = false;
      fieldMat.color.set('#dce6f0');
    }
  };
  applySeason('summer');

  // Authentic Kunzer Living NPCs (all wearing traditional Kashmiri Pheran!)
  const npcs: KunzerNpcSpec[] = [
    {
      id: 'kunzer_vendor_chai', name: 'Ghulam Nabi (Samovar)',
      x: -240.5, y: groundHeightAt(-240.5, -93.2), z: -93.2, yaw: -Math.PI * 0.22,
      wanderRadius: 1.5, pheranHex: '#4b5563', accentHex: '#7c2d12', headgear: 'karakul',
      isElder: true, hasKangri: true, role: 'talk', persona: 'elder', category: 'market',
      greeting: 'Assalam-u-Alaikum! Hot pink Noon Chai straight from the copper samovar—warm up!',
    },
    {
      id: 'kunzer_vendor_roti', name: 'Fayaz Kandur',
      x: -257.2, y: groundHeightAt(-257.2, -130.5), z: -130.5, yaw: Math.PI * 0.78,
      wanderRadius: 1.6, pheranHex: '#5c4b3f', accentHex: '#92400e', headgear: 'woolen',
      role: 'talk', persona: 'man', category: 'market',
      greeting: 'Fresh Masala Roti, Girda & hot Lavasa straight off the tandoor—try one!',
    },
    {
      id: 'kunzer_vendor_apple', name: 'Bashir Orchardwala',
      x: -234.2, y: groundHeightAt(-234.2, -119.5), z: -119.5, yaw: Math.PI * 0.28,
      wanderRadius: 2.0, pheranHex: '#3f5141', accentHex: '#b91c1c', headgear: 'woolen',
      role: 'talk', persona: 'man', category: 'market',
      greeting: 'Sweet Baramulla Delicious apples picked this morning from our Kunzer orchard!',
    },
    {
      id: 'kunzer_shopper_w1', name: 'Zooni Begum',
      x: -237.5, y: groundHeightAt(-237.5, -88.2), z: -88.2, yaw: 0.4,
      wanderRadius: 5.0, pheranHex: '#6b1d34', accentHex: '#fde68a', headgear: 'none',
      isWoman: true, role: 'shop', persona: 'woman', category: 'market',
      greeting: 'Adaab! Kunzer Bazaar gets lively every morning—heading home past Jamia Masjid.',
    },
    {
      id: 'kunzer_shopper_w2', name: 'Mehbooba Bano',
      x: -263.5, y: groundHeightAt(-263.5, -84.0), z: -84.0, yaw: 1.1,
      wanderRadius: 4.5, pheranHex: '#1f4e5f', accentHex: '#f59e0b', headgear: 'none',
      isWoman: true, role: 'stroll', persona: 'woman', category: 'village',
      greeting: 'Waiting for the Baramulla bus near Kunzer Stand—the weather feels crisp today!',
    },
    {
      id: 'kunzer_bus_commuter', name: 'Tariq Ahmad',
      x: -255.0, y: groundHeightAt(-255.0, -86.2), z: -86.2, yaw: 1.4,
      wanderRadius: 2.8, pheranHex: '#334155', accentHex: '#475569', headgear: 'woolen',
      role: 'talk', persona: 'man', category: 'street',
      greeting: 'This road connects straight through Kunzer to Tangmarg, Gulmarg and Baramulla.',
    },
    {
      id: 'kunzer_masjid_elder', name: 'Haji Abdul Rashid',
      x: -279.0, y: groundHeightAt(-279.0, -84.0), z: -84.0, yaw: Math.PI * 0.5,
      wanderRadius: 3.5, pheranHex: '#4f3828', accentHex: '#362d28', headgear: 'turban',
      isElder: true, hasKangri: true, role: 'stroll', persona: 'elder', category: 'village',
      greeting: 'Assalam-u-Alaikum! Welcome to Kunzer Jamia Masjid—may peace fill your journey.',
    },
    {
      id: 'kunzer_orchard_keeper', name: 'Mohammad Yousuf',
      x: -312.0, y: groundHeightAt(-312.0, -90.0), z: -90.0, yaw: -0.6,
      wanderRadius: 6.5, pheranHex: '#485947', accentHex: '#3b2416', headgear: 'karakul',
      role: 'stroll', persona: 'elder', category: 'village',
      greeting: 'In spring these orchards bloom pink, and in winter snow blankets every rooftop in Kunzer!',
    },
  ];

  // Safely parked local vehicles around Kunzer Market, Bus Stand & Jamia Masjid
  const vehicleSpawns: KunzerVehicleSpawn[] = [
    { id: 'kun_bus_stand_bus', kind: 'old_tata_bus', x: -252.5, z: -92.0, yaw: 0.25, color: '#1e40af' },
    { id: 'kun_market_sumo', kind: 'sumo', x: -241.0, z: -85.5, yaw: -Math.PI * 0.22, color: '#f1f5f9' },
    { id: 'kun_market_auto', kind: 'auto', x: -262.0, z: -91.0, yaw: Math.PI * 0.28, color: '#eab308' },
    { id: 'kun_market_bike', kind: 'bike', x: -231.5, z: -88.5, yaw: -Math.PI * 0.22, color: '#9e2a2b' },
    { id: 'kun_masjid_taxi', kind: 'kashmir_taxi', x: -272.5, z: -82.0, yaw: 0.18, color: '#16191f' },
  ];

  return {
    npcs,
    vehicleSpawns,
    applySeason,
  };
}
