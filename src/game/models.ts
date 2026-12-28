import * as THREE from 'three';
import type { CharacterCustomization, VehicleKind } from './types';
import { VEHICLE_SPECS } from './types';
import type { ProceduralTextureSet } from './textures';
import {
  attachProceduralLandChassisDetails,
  buildProceduralAutoRickshaw,
  buildProceduralSpeedboat,
  buildProceduralTwoWheeler,
  buildProceduralWheel,
  disposeProceduralVehicleCaches,
} from './proceduralVehicles';

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.Material>();

function getSharedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = sharedGeoCache.get(key);
  if (!g) {
    g = factory();
    sharedGeoCache.set(key, g);
  }
  return g;
}

function getSharedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  let m = sharedMatCache.get(key) as T | undefined;
  if (!m) {
    m = factory();
    sharedMatCache.set(key, m);
  }
  return m;
}

function getUnitBoxGeo(): THREE.BufferGeometry {
  return getSharedGeo('unit_box', () => new THREE.BoxGeometry(1, 1, 1));
}

function getUnitCone4Geo(): THREE.BufferGeometry {
  return getSharedGeo('unit_cone_4', () => new THREE.ConeGeometry(1, 1, 4));
}

export function disposeSharedModelCaches(): void {
  disposeProceduralVehicleCaches();
  sharedGeoCache.forEach((g) => g.dispose());
  sharedGeoCache.clear();
  sharedMatCache.forEach((m) => {
    const std = m as THREE.MeshStandardMaterial;
    std.map?.dispose();
    std.bumpMap?.dispose();
    std.emissiveMap?.dispose();
    std.roughnessMap?.dispose();
    m.dispose();
  });
  sharedMatCache.clear();
  signMatCache.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
  signMatCache.clear();
  plateMatCache.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
  plateMatCache.clear();
  liveryMatCache.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
  liveryMatCache.clear();
  truckArtCache.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
  truckArtCache.clear();
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  spine: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  skirtGroup: THREE.Group;
  shawlFront: THREE.Object3D;
  shawlBack: THREE.Object3D;
  leftEyelid?: THREE.Object3D;
  rightEyelid?: THREE.Object3D;
  leftBrow?: THREE.Object3D;
  rightBrow?: THREE.Object3D;
  upperLip?: THREE.Object3D;
  lowerLip?: THREE.Object3D;
  mouthInterior?: THREE.Object3D;
  hairPhysics?: THREE.Group;
  micGroup?: THREE.Group;
  cameraRig?: THREE.Group;
  tallyMat?: THREE.MeshStandardMaterial;
  leftShoe?: THREE.Group;
  rightShoe?: THREE.Group;
  prayerCap?: THREE.Group;
  kangri?: {
    group: THREE.Group;
    emberMat: THREE.MeshStandardMaterial;
    emberLight?: THREE.PointLight;
    smokePuffs: THREE.Mesh[];
  };
  lodLowGroup?: THREE.Group;
  applyCustomization: (c: CharacterCustomization) => void;
}

/**
 * Generates a closed tubular garment shell (pheran torso/skirt) with smooth sinusoidal
 * vertical drapery folds & subtle organic wrinkles baked into vertices and normals.
 */
function createDrapedGarmentGeometry(
  radialSegs: number,
  heightSegs: number,
  profile: (t: number) => { y: number; rx: number; rz: number; foldAmp: number },
  foldCount: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs; // 0 = bottom, 1 = top
    const { y, rx, rz, foldAmp } = profile(t);
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      // Primary soft cloth drapery pleats + secondary finer wrinkle harmonic
      const pleat =
        Math.sin(theta * foldCount + t * 0.9) * foldAmp +
        Math.sin(theta * (foldCount * 2 - 1) - t * 2.2) * (foldAmp * 0.36);
      const px = Math.cos(theta) * (rx + pleat);
      const pz = Math.sin(theta) * (rz + pleat * 0.85);
      positions.push(px, y, pz);
      uvs.push(u, 1 - t);
    }
  }

  const row = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an anatomical sculpted human head with realistic cranium, cheekbones,
 * brow ridge, tapered jaw, and rounded chin (single seamless smooth surface).
 */
function createSculptedHeadGeometry(segU: number, segV: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.118, segU, segV);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Base adult male head proportions (oval cranium, slightly elongated vertically)
    x *= 0.86;
    y *= 1.12;
    z *= 0.99;

    // Normalize y in [-0.132, 0.132]
    const ny = y / 0.132;

    // Slightly wider parietal cranium & temples, narrower tapered jaw
    if (ny > 0.1) {
      const crownW = 1.0 + Math.sin(Math.min(1, ny) * Math.PI) * 0.08;
      x *= crownW;
      // Subtle occipital fullness at back of skull
      if (z < 0) z *= 1.06;
    } else {
      // Lower face taper toward jawline & chin
      const jawT = Math.min(1, Math.abs(ny + 0.1) / 0.95);
      const taper = 1.0 - jawT * 0.34;
      x *= taper;
      // Pull chin subtly forward and flatten cheeks slightly
      if (z > 0) {
        z *= 0.98 + (1.0 - Math.abs(ny + 0.65)) * 0.1;
      } else {
        // Taper neck-back under skull base
        z *= 1.0 - jawT * 0.38;
      }
    }

    // Subtle brow ridge & zygomatic cheekbones on front of face (+Z)
    if (z > 0.03) {
      const frontMask = Math.min(1, (z - 0.03) / 0.08);
      // Brow ridge
      const brow = Math.exp(-Math.pow((ny - 0.22) / 0.14, 2)) * Math.exp(-Math.pow(x / 0.08, 2));
      z += brow * 0.01 * frontMask;
      // Slight eye-socket recess
      const socket =
        Math.exp(-Math.pow((ny - 0.08) / 0.12, 2)) *
        (Math.exp(-Math.pow((x - 0.036) / 0.025, 2)) + Math.exp(-Math.pow((x + 0.036) / 0.025, 2)));
      z -= socket * 0.011 * frontMask;
      // Cheekbones
      const cheek =
        Math.exp(-Math.pow((ny + 0.12) / 0.18, 2)) *
        (Math.exp(-Math.pow((x - 0.056) / 0.03, 2)) + Math.exp(-Math.pow((x + 0.056) / 0.03, 2)));
      x += Math.sign(x) * cheek * 0.008 * frontMask;
      z += cheek * 0.009 * frontMask;
      // Defined chin projection
      const chinProj = Math.exp(-Math.pow((ny + 0.86) / 0.2, 2)) * Math.exp(-Math.pow(x / 0.038, 2));
      z += chinProj * 0.014 * frontMask;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createKangriProp(textures?: ProceduralTextureSet, addLight = false) {
  const group = new THREE.Group();
  group.name = 'KashmiriKangri';

  const willowMat = new THREE.MeshStandardMaterial({
    color: '#c99356',
    map: textures?.willowWeave ?? null,
    bumpMap: textures?.willowWeaveBump ?? null,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const rimWillowMat = new THREE.MeshStandardMaterial({
    color: '#9c6835',
    bumpMap: textures?.willowWeaveBump ?? null,
    bumpScale: 0.028,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: '#7c4028',
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#b88f46',
    roughness: 0.34,
    metalness: 0.82,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#2c1812',
    map: textures?.charcoalEmber ?? null,
    emissive: new THREE.Color('#ff5a14'),
    emissiveMap: textures?.charcoalEmber ?? null,
    emissiveIntensity: 1.65,
    roughness: 0.9,
    metalness: 0.0,
  });

  // 1. Handmade bulbous woven-willow outer basket (kaend)
  const basketPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.105, 0.045),
    new THREE.Vector2(0.118, 0.115),
    new THREE.Vector2(0.104, 0.175),
    new THREE.Vector2(0.088, 0.215),
    new THREE.Vector2(0.098, 0.232),
  ];
  const basket = new THREE.Mesh(new THREE.LatheGeometry(basketPts, 24), willowMat);
  basket.castShadow = true;
  basket.receiveShadow = true;
  group.add(basket);

  // Braided upper & lower willow collar rings
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.012, 8, 24), rimWillowMat);
  rimTop.rotation.x = Math.PI / 2;
  rimTop.position.y = 0.232;
  const rimBase = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.01, 6, 20), rimWillowMat);
  rimBase.rotation.x = Math.PI / 2;
  rimBase.position.y = 0.012;
  group.add(rimTop, rimBase);

  // 2. Inner earthen terracotta fire pot (kundal) visible inside basket opening
  const potPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.04),
    new THREE.Vector2(0.056, 0.045),
    new THREE.Vector2(0.082, 0.11),
    new THREE.Vector2(0.072, 0.205),
    new THREE.Vector2(0.084, 0.228),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 20), terracottaMat);
  group.add(pot);

  // 3. Glowing charcoal bed & individual charred ember lumps inside the kundal
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(0.074, 16), emberMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.y = 0.212;
  group.add(emberBed);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rad = i % 2 === 0 ? 0.036 : 0.018;
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.014, 0), emberMat);
    lump.position.set(Math.cos(a) * rad, 0.218 + (i % 2) * 0.008, Math.sin(a) * rad);
    lump.rotation.set(i * 0.7, i * 1.1, 0);
    group.add(lump);
  }

  // 4. Twin arched woven willow carrying hoop handles (for hands to grip naturally!)
  for (const sx of [-1, 1]) {
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.095, 0.19, -0.055),
      new THREE.Vector3(sx * 0.138, 0.275, -0.025),
      new THREE.Vector3(sx * 0.145, 0.295, 0.0),
      new THREE.Vector3(sx * 0.138, 0.275, 0.025),
      new THREE.Vector3(sx * 0.095, 0.19, 0.055),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.0095, 6, false), rimWillowMat);
    handle.castShadow = true;
    group.add(handle);
  }

  // 5. Four structural willow ribs wrapping up the sides
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ca * 0.072, 0.015, sa * 0.072),
      new THREE.Vector3(ca * 0.123, 0.115, sa * 0.123),
      new THREE.Vector3(ca * 0.098, 0.23, sa * 0.098),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 8, 0.0065, 5, false), rimWillowMat));
  }

  // 6. Hanging delicate brass chumti (traditional small charcoal spoon)
  const spoonStem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 6), brassMat);
  spoonStem.position.set(0.118, 0.15, 0.045);
  spoonStem.rotation.z = -0.22;
  const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), brassMat);
  spoonBowl.scale.set(1.0, 0.38, 1.35);
  spoonBowl.position.set(0.132, 0.094, 0.045);
  group.add(spoonStem, spoonBowl);

  // 7. Soft warm glowing ember light illuminating elder's hands, beard & wool pheran
  let emberLight: THREE.PointLight | undefined;
  if (addLight) {
    emberLight = new THREE.PointLight('#ff6a1f', 1.35, 3.2, 2);
    emberLight.position.set(0, 0.31, 0.02);
    group.add(emberLight);
  }

  // 8. Natural gentle rising smoke wisps above glowing charcoal
  const smokePuffs: THREE.Mesh[] = [];
  if (textures?.smokeWisp) {
    for (let i = 0; i < 5; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        map: textures.smokeWisp,
        color: '#e5e9f0',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), sMat);
      puff.position.set(0, 0.26 + i * 0.09, 0);
      puff.userData.phase = i * 1.25;
      group.add(puff);
      smokePuffs.push(puff);
    }
  }

  return { group, emberMat, emberLight, smokePuffs };
}

export function createCharacterRig(
  custom: CharacterCustomization,
  textures?: ProceduralTextureSet,
  options?: {
    isHero?: boolean;
    isElderKangri?: boolean;
    isChild?: boolean;
    hasKangriLight?: boolean;
    hasExpressiveFace?: boolean;
    reporterChannel?: string;
    reporterChannelColor?: string;
    uniformRole?:
      | 'police'
      | 'traffic_police'
      | 'tourist'
      | 'woman'
      | 'student'
      | 'teacher'
      | 'soldier'
      | 'worker'
      | 'engineer'
      | 'athlete'
      | 'referee'
      | 'rail_staff'
      | 'tte'
      | 'vendor'
      | 'reporter_male'
      | 'reporter_female'
      | 'cameraman'
      | 'imam'
      | 'worshipper';
  },
): CharacterRig {
  const isHero = options?.isHero ?? false;
  const isElderKangri = options?.isElderKangri ?? false;
  const isChild = options?.isChild ?? false;
  const uniformRole = options?.uniformRole;
  const hasExpressiveFace =
    isHero ||
    (options?.hasExpressiveFace ?? false) ||
    uniformRole === 'reporter_male' ||
    uniformRole === 'reporter_female' ||
    uniformRole === 'imam';
  const isDetailed = isHero || isElderKangri || uniformRole === 'imam';
  const root = new THREE.Group();
  root.name = isElderKangri
    ? 'KashmiriElderNPC'
    : isChild
      ? 'KashmiriChildNPC'
      : uniformRole === 'police'
        ? 'JKPoliceOfficer'
        : uniformRole === 'traffic_police'
          ? 'TrafficPoliceOfficer'
          : uniformRole === 'woman'
            ? 'KashmiriWomanNPC'
            : uniformRole === 'soldier'
              ? 'KashmirArmySoldier'
              : uniformRole === 'worker' || uniformRole === 'engineer'
                ? 'KashmirConstructionCrew'
                : uniformRole === 'reporter_male' || uniformRole === 'reporter_female'
                  ? 'KashmirTVReporter'
                  : uniformRole === 'cameraman'
                    ? 'KashmirBroadcastCameraman'
                    : 'CharacterRoot';
  if (isChild) root.scale.setScalar(0.72);

  const body = new THREE.Group();
  body.name = 'Hips';
  root.add(body);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.86, 0); // Pelvis / waist pivot
  body.add(spine);

  // Photorealistic PBR materials (subsurface skin sheen & pore roughness across all characters)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: custom.skinTone,
    map: isElderKangri ? (textures?.elderSkin ?? textures?.faceSkin ?? null) : (textures?.faceSkin ?? null),
    bumpMap: isElderKangri ? (textures?.elderSkinBump ?? textures?.faceSkinBump ?? null) : (textures?.faceSkinBump ?? textures?.faceSkin ?? null),
    bumpScale: isElderKangri ? 0.015 : 0.009,
    roughnessMap: isElderKangri ? null : (textures?.faceSkinRoughness ?? null),
    roughness: isElderKangri ? 0.72 : 0.6,
    metalness: 0.0,
    sheen: isDetailed ? 0.36 : 0.22,
    sheenRoughness: 0.66,
    sheenColor: new THREE.Color('#e8997e'),
  });

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: custom.primaryColor,
    map: textures?.woolPheranAlbedo ?? null,
    bumpMap: textures?.woolPheranBump ?? textures?.fabricWeave ?? null,
    bumpScale: isDetailed ? (isElderKangri ? 0.042 : 0.036) : 0.03,
    roughness: isDetailed ? 0.94 : 0.92,
    metalness: 0.0,
    sheen: isDetailed ? (isElderKangri ? 0.78 : 0.72) : 0.36,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color('#c8ccd2'),
    side: THREE.DoubleSide,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: custom.accentColor,
    bumpMap: textures?.woolPheranBump ?? textures?.fabricWeave ?? null,
    bumpScale: 0.026,
    roughness: 0.8,
    metalness: 0.04,
  });

  const shawlMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: textures?.kashmiriShawl ?? textures?.woolPheranAlbedo ?? null,
    bumpMap: textures?.kashmiriShawlBump ?? textures?.woolPheranBump ?? null,
    bumpScale: 0.032,
    roughness: 0.9,
    metalness: 0.02,
    sheen: isDetailed ? 0.58 : 0.28,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#c8ced8'),
    side: THREE.DoubleSide,
  });

  const fringeMat = getSharedMat('char_shawl_fringe', () =>
    new THREE.MeshStandardMaterial({
      color: '#17191d',
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const stitchMat = getSharedMat('char_stitch', () =>
    new THREE.MeshStandardMaterial({
      color: '#1b1d22',
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const pantsMat = getSharedMat('char_pants', () =>
    new THREE.MeshStandardMaterial({
      color: '#1e2025',
      map: textures?.trouserFabric ?? null,
      bumpMap: textures?.fabricWeave ?? null,
      bumpScale: 0.022,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const shoeMat = getSharedMat(isHero ? 'char_sneaker_hero' : 'char_shoe', () =>
    isHero
      ? new THREE.MeshStandardMaterial({
          color: '#d4d8de',
          bumpMap: textures?.fabricWeave ?? null,
          bumpScale: 0.012,
          roughness: 0.72,
          metalness: 0.02,
        })
      : new THREE.MeshStandardMaterial({
          color: '#231914',
          map: textures?.leatherShoe ?? null,
          bumpMap: textures?.leatherShoe ?? null,
          bumpScale: 0.015,
          roughness: 0.44,
          metalness: 0.08,
        }),
  );
  const soleMat = getSharedMat(isHero ? 'char_sneaker_sole' : 'char_sole', () =>
    new THREE.MeshStandardMaterial({
      color: isHero ? '#eceff2' : '#111214',
      roughness: isHero ? 0.62 : 0.92,
      metalness: 0.0,
    }),
  );
  const shoeAccentMat = getSharedMat('char_sneaker_accent', () =>
    new THREE.MeshStandardMaterial({ color: '#555b65', roughness: 0.78, metalness: 0.04 }),
  );
  const nailMat = getSharedMat('char_nail', () =>
    new THREE.MeshPhysicalMaterial({
      color: '#e6c5b3',
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
  );

  const hairMat = getSharedMat(isElderKangri ? (isDetailed ? 'char_hair_elder_det' : 'char_hair_elder') : (isDetailed ? 'char_hair_det' : 'char_hair'), () =>
    new THREE.MeshPhysicalMaterial({
      color: isElderKangri ? '#46413d' : '#171311',
      map: textures?.hairStrand ?? null,
      bumpMap: textures?.hairStrandBump ?? null,
      bumpScale: 0.024,
      roughness: 0.62,
      metalness: 0.05,
      sheen: isDetailed ? 0.5 : 0.2,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color(isElderKangri ? '#8b8681' : '#3a322c'),
    }),
  );
  const browMat = getSharedMat(isElderKangri ? 'char_brow_elder' : 'char_brow', () =>
    new THREE.MeshStandardMaterial({
      color: isElderKangri ? '#524d49' : '#181310',
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const stubbleMat = getSharedMat(isHero ? 'char_stubble_hero' : 'char_stubble_npc', () =>
    new THREE.MeshStandardMaterial({
      color: '#2a211c',
      bumpMap: textures?.hairStrandBump ?? null,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: isHero ? 0.44 : 0.3,
    }),
  );
  const capMat = getSharedMat('char_cap', () =>
    new THREE.MeshStandardMaterial({
      color: '#201c19',
      bumpMap: textures?.fabricWeave ?? null,
      bumpScale: 0.048,
      roughness: 0.88,
      metalness: 0.03,
    }),
  );
  const scleraMat = getSharedMat('char_sclera', () => new THREE.MeshStandardMaterial({ color: '#edeae4', roughness: 0.22, metalness: 0.0 }));
  const irisMat = getSharedMat('char_iris_pbr', () =>
    new THREE.MeshStandardMaterial({ map: textures?.eyeIris ?? null, color: '#ffffff', roughness: 0.14, metalness: 0.05 }),
  );
  const corneaMat = getSharedMat('char_cornea', () =>
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.03,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 1.6,
    }),
  );
  const lipUpperMat = getSharedMat('char_lip_upper', () => new THREE.MeshStandardMaterial({ color: '#9c6256', roughness: 0.62, metalness: 0.0 }));
  const lipLowerMat = getSharedMat('char_lip_lower', () => new THREE.MeshStandardMaterial({ color: '#aa6d60', roughness: 0.54, metalness: 0.0 }));
  const innerNostrilMat = getSharedMat('char_nostril', () => new THREE.MeshStandardMaterial({ color: '#472a20', roughness: 0.92 }));

  // Soft ground contact shadow beneath shoes
  if (textures?.contactShadow) {
    const contact = new THREE.Mesh(
      getSharedGeo('char_contact_plane', () => new THREE.PlaneGeometry(0.76, 0.72)),
      getSharedMat('char_contact_mat', () =>
        new THREE.MeshBasicMaterial({
          map: textures.contactShadow,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      ),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.015;
    root.add(contact);
  }

  // --- Torso: Draped Kashmiri Wool Pheran with real 3D vertical cloth folds ---
  const torsoSegR = isHero ? 32 : 16;
  const torsoSegH = isHero ? 14 : 7;
  const torsoGeo = getSharedGeo(isHero ? 'char_torso_hero' : 'char_torso_crowd', () =>
    createDrapedGarmentGeometry(
      torsoSegR,
      torsoSegH,
      (t) => {
        // Relative to spine origin (y = 0.86 in world) -> covers y = 0.86 to 1.46
        const y = t * 0.6;
        const chestBulge = Math.sin(t * Math.PI) * 0.025;
        const rx = 0.195 + t * 0.032 + chestBulge;
        const rz = 0.132 + t * 0.008 + Math.sin(t * Math.PI) * 0.022;
        const foldAmp = isHero ? (1 - t * 0.6) * 0.012 : (1 - t * 0.6) * 0.006;
        return { y, rx, rz, foldAmp };
      },
      7,
    ),
  );
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.name = 'Chest';
  torso.castShadow = true;
  torso.receiveShadow = true;
  spine.add(torso);

  // Rounded trapezius & natural shoulder cap slope
  const shoulderGeo = getSharedGeo(isHero ? 'char_shoulder_hero' : 'char_shoulder_crowd', () =>
    new THREE.CapsuleGeometry(0.088, 0.29, 6, isHero ? 16 : 10),
  );
  const shoulders = new THREE.Mesh(shoulderGeo, primaryMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.set(0, 0.565, -0.005);
  shoulders.scale.set(0.95, 1.0, 1.15);
  shoulders.castShadow = true;
  shoulders.receiveShadow = true;
  spine.add(shoulders);

  // Refined neckline stand-collar, V-placket with double stitching & subtle buttons
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 10, isHero ? 24 : 14), primaryMat);
  collar.rotation.x = Math.PI / 2 + 0.16;
  collar.position.set(0, 0.625, 0.008);
  spine.add(collar);

  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.006, 6, isHero ? 24 : 14), accentMat);
  collarTrim.rotation.x = Math.PI / 2 + 0.16;
  collarTrim.position.set(0, 0.635, 0.012);
  spine.add(collarTrim);

  // Front kurta/pheran inner undershirt peek + stitched placket & tiny buttons
  const innerNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.08, 12), stitchMat);
  innerNeck.position.set(0, 0.59, 0.042);
  innerNeck.scale.set(0.75, 1, 0.55);
  spine.add(innerNeck);

  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.23, 0.016), accentMat);
  placket.position.set(0, 0.495, 0.152);
  spine.add(placket);

  if (isHero) {
    // Dark inner crew-neck shirt visible inside the pheran slit collar (matching reference photo)
    const innerTeeMat = getSharedMat('char_inner_tee_black', () =>
      new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.92, metalness: 0.0 }),
    );
    const innerNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.06, 18), innerTeeMat);
    innerNeck.position.set(0, 0.566, 0.012);
    spine.add(innerNeck);

    // Double stitching strips along placket & 3 subtle tonal cloth buttons
    for (const sx of [-0.014, 0.014]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.228, 0.019), stitchMat);
      seam.position.set(sx, 0.495, 0.152);
      spine.add(seam);
    }
    const btnGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10);
    btnGeo.rotateX(Math.PI / 2);
    for (const by of [0.545, 0.485, 0.425]) {
      const btn = new THREE.Mesh(btnGeo, stitchMat);
      btn.position.set(0, by, 0.163);
      spine.add(btn);
    }
  }

  // Side Kashmiri pocket welt flaps (classic pheran front hand-warmer pockets)
  for (const sx of [-1, 1]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.115, 0.068), accentMat);
    pocket.position.set(sx * 0.205, 0.17, 0.055);
    pocket.rotation.z = sx * -0.08;
    spine.add(pocket);
  }

  // Traditional Kashmiri Patterned Shawl (looped neck collar + dual hanging front drapes + knotted fringe tassels)
  const shawl = new THREE.Group();
  shawl.name = 'KashmiriShawl';

  const shawlNeckLoop = new THREE.Mesh(
    getSharedGeo('char_shawl_neckloop', () => {
      const g = new THREE.TorusGeometry(0.145, 0.048, isHero ? 12 : 8, isHero ? 26 : 16);
      g.rotateX(Math.PI / 2 + 0.22);
      g.scale(1.06, 0.86, 1.05);
      return g;
    }),
    shawlMat,
  );
  shawlNeckLoop.position.set(0, 0.562, 0.008);
  shawlNeckLoop.castShadow = true;
  shawl.add(shawlNeckLoop);

  const shawlFront = new THREE.Group();
  shawlFront.name = 'ShawlFrontDrapes';
  shawlFront.position.set(0, 0.53, 0.148);

  const panelGeo = getSharedGeo('char_shawl_panel', () => {
    const g = new THREE.BoxGeometry(0.098, 0.42, 0.024, 1, 8, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = (0.21 - py) / 0.42; // 0 top .. 1 bottom
      const wave = Math.sin(t * Math.PI * 1.35) * 0.014;
      pos.setZ(i, pos.getZ(i) + wave);
      pos.setX(i, pos.getX(i) * (0.94 + t * 0.12));
    }
    g.computeVertexNormals();
    return g;
  });

  const leftPanel = new THREE.Mesh(panelGeo, shawlMat);
  leftPanel.position.set(-0.096, -0.19, 0.008);
  leftPanel.rotation.z = 0.06;
  leftPanel.rotation.y = 0.16;
  leftPanel.castShadow = true;
  shawlFront.add(leftPanel);

  const rightPanel = new THREE.Mesh(panelGeo, shawlMat);
  rightPanel.position.set(0.094, -0.225, 0.014);
  rightPanel.scale.y = 1.14;
  rightPanel.rotation.z = -0.05;
  rightPanel.rotation.y = -0.16;
  rightPanel.castShadow = true;
  shawlFront.add(rightPanel);

  // Knotted black fringe tassels along the bottom edge of both front shawl drapes
  if (isDetailed) {
    const tasselGeo = getSharedGeo('char_shawl_tassel', () => new THREE.CylinderGeometry(0.0032, 0.0046, 0.055, 5));
    for (const sidePanel of [
      { x: -0.096, y: -0.425, z: 0.008, rotZ: 0.06 },
      { x: 0.094, y: -0.488, z: 0.014, rotZ: -0.05 },
    ]) {
      for (let ti = 0; ti < 7; ti++) {
        const tx = sidePanel.x + ((ti / 6) - 0.5) * 0.086;
        const tassel = new THREE.Mesh(tasselGeo, fringeMat);
        tassel.position.set(tx, sidePanel.y, sidePanel.z + Math.sin(ti * 1.4) * 0.004);
        tassel.rotation.z = sidePanel.rotZ + (ti - 3) * 0.025;
        shawlFront.add(tassel);
      }
    }
  }
  shawl.add(shawlFront);

  const shawlBackGeo = getSharedGeo('char_shawl_back_v2', () => {
    const g = new THREE.CylinderGeometry(0.118, 0.132, 0.14, 12, 1, true, Math.PI * 0.68, Math.PI * 0.64);
    g.scale(1.08, 1.0, 0.88);
    return g;
  });
  const shawlBack = new THREE.Mesh(shawlBackGeo, shawlMat);
  shawlBack.position.set(0, 0.515, -0.055);
  shawlBack.rotation.x = 0.12;
  shawl.add(shawlBack);
  spine.add(shawl);

  // --- Long Knee-Length Draped Wool Pheran Skirt (pivot at waist y=0.86 for secondary cloth sway!) ---
  const skirtGroup = new THREE.Group();
  skirtGroup.name = 'PheranSkirt';
  skirtGroup.position.set(0, 0.86, 0);
  body.add(skirtGroup);

  const skirtGeo = getSharedGeo(
    `char_skirt_${isDetailed ? 'd' : 'c'}_${isElderKangri ? 'e' : 's'}`,
    () =>
      createDrapedGarmentGeometry(
        isDetailed ? 34 : 16,
        isDetailed ? 14 : 6,
        (t) => {
          const bottomY = isElderKangri ? -0.51 : -0.46;
          const y = bottomY + t * (0.02 - bottomY);
          const flare = 1 - t;
          const rx = (isElderKangri ? 0.215 : 0.2) + flare * (isElderKangri ? 0.085 : 0.072);
          const rz = (isElderKangri ? 0.145 : 0.135) + flare * (isElderKangri ? 0.078 : 0.068);
          const foldAmp = isDetailed ? 0.009 + flare * 0.024 : 0.005 + flare * 0.01;
          return { y, rx, rz, foldAmp };
        },
        isDetailed ? 10 : 7,
      ),
  );
  const skirtMesh = new THREE.Mesh(skirtGeo, primaryMat);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  skirtGroup.add(skirtMesh);

  // Stitched dark charcoal hem border band at bottom of pheran
  const skirtHemGeo = getSharedGeo(
    `char_skirthem_${isDetailed ? 'd' : 'c'}_${isElderKangri ? 'e' : 's'}`,
    () =>
      createDrapedGarmentGeometry(
        isDetailed ? 34 : 16,
        2,
        (t) => {
          const base = isElderKangri ? -0.518 : -0.468;
          const y = base + t * 0.032;
          return {
            y,
            rx: isElderKangri ? 0.3 : 0.273,
            rz: isElderKangri ? 0.224 : 0.204,
            foldAmp: isDetailed ? 0.028 : 0.014,
          };
        },
        isDetailed ? 10 : 7,
      ),
  );
  const skirtHem = new THREE.Mesh(skirtHemGeo, accentMat);
  skirtGroup.add(skirtHem);

  // --- Neck & Anatomically Sculpted Realistic Kashmiri Male Head (adult 1:7.6 ratio) ---
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.62, 0.004);
  spine.add(neck);

  // Contoured muscular neck with subtle sternocleidomastoid taper + Adam's apple
  const neckMesh = new THREE.Mesh(
    getSharedGeo(isHero ? 'char_neck_h' : 'char_neck_c', () => new THREE.CylinderGeometry(0.056, 0.068, 0.115, isHero ? 18 : 10)),
    skinMat,
  );
  neckMesh.position.set(0, 0.045, -0.004);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  if (isHero) {
    const adamsApple = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), skinMat);
    adamsApple.position.set(0, 0.046, 0.052);
    adamsApple.scale.set(0.85, 1.0, 0.65);
    neck.add(adamsApple);
  }

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.155, 0.006); // World head center y ≈ 1.635, crown top ≈ 1.77m
  neck.add(head);

  const craniumGeo = getSharedGeo(isDetailed ? 'char_head_det' : 'char_head_crowd', () =>
    createSculptedHeadGeometry(isDetailed ? 32 : 18, isDetailed ? 24 : 14),
  );
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  head.add(cranium);

  // Sculpted ears (outer helix + subtle inner concha shadow + lobe)
  const earOuterGeo = getSharedGeo('char_ear_outer', () => new THREE.SphereGeometry(0.025, 10, 8));
  for (const sx of [-1, 1]) {
    const earGroup = new THREE.Group();
    earGroup.position.set(sx * 0.097, -0.006, -0.01);
    earGroup.rotation.y = sx * -0.18;
    const earOuter = new THREE.Mesh(earOuterGeo, skinMat);
    earOuter.scale.set(0.36, 1.18, 0.72);
    earGroup.add(earOuter);
    if (isHero) {
      const concha = new THREE.Mesh(
        getSharedGeo('char_ear_concha', () => new THREE.SphereGeometry(0.012, 8, 6)),
        getSharedMat('char_ear_concha_mat', () => new THREE.MeshStandardMaterial({ color: '#9f7058', roughness: 0.72 })),
      );
      concha.position.set(sx * 0.007, 0.002, -0.002);
      concha.scale.set(0.28, 0.9, 0.62);
      const lobe = new THREE.Mesh(getSharedGeo('char_ear_lobe', () => new THREE.SphereGeometry(0.01, 8, 6)), skinMat);
      lobe.position.set(0, -0.026, -0.002);
      lobe.scale.set(0.5, 0.85, 0.75);
      earGroup.add(concha, lobe);
    }
    head.add(earGroup);
  }

  // Sculpted realistic Kashmiri nose (straight high bridge, rounded tip, nostril alae, subtle nostrils)
  const noseBridge = new THREE.Mesh(
    getSharedGeo(isHero ? 'char_nose_bridge_h' : 'char_nose_bridge_c', () => new THREE.CylinderGeometry(0.0095, 0.0155, 0.056, isHero ? 12 : 8)),
    skinMat,
  );
  noseBridge.position.set(0, 0.0, 0.114);
  noseBridge.rotation.x = -0.24;
  noseBridge.scale.set(0.95, 1, 1.15);
  const noseTip = new THREE.Mesh(
    getSharedGeo(isHero ? 'char_nose_tip_h' : 'char_nose_tip_c', () => new THREE.SphereGeometry(0.015, isHero ? 12 : 8, 8)),
    skinMat,
  );
  noseTip.position.set(0, -0.026, 0.125);
  noseTip.scale.set(1.06, 0.8, 0.92);
  head.add(noseBridge, noseTip);

  if (isHero) {
    for (const sx of [-1, 1]) {
      const ala = new THREE.Mesh(getSharedGeo('char_nose_ala', () => new THREE.SphereGeometry(0.0095, 8, 6)), skinMat);
      ala.position.set(sx * 0.0125, -0.031, 0.114);
      ala.scale.set(0.95, 0.72, 0.92);
      const nostril = new THREE.Mesh(getSharedGeo('char_nostril_geo', () => new THREE.SphereGeometry(0.0042, 6, 4)), innerNostrilMat);
      nostril.position.set(sx * 0.0082, -0.035, 0.118);
      nostril.scale.set(1.0, 0.52, 0.85);
      head.add(ala, nostril);
    }
  }

  // Realistic layered lips (cupid's bow upper lip + fuller natural lower lip)
  const upperLipGeo = getSharedGeo('char_upper_lip', () => {
    const g = new THREE.CapsuleGeometry(0.0052, 0.028, 4, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const upperLip = new THREE.Mesh(upperLipGeo, lipUpperMat);
  upperLip.position.set(0, -0.057, 0.104);
  upperLip.scale.set(1.0, 0.95, 0.85);

  const lowerLipGeo = getSharedGeo('char_lower_lip', () => {
    const g = new THREE.CapsuleGeometry(0.0064, 0.024, 4, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const lowerLip = new THREE.Mesh(lowerLipGeo, lipLowerMat);
  lowerLip.position.set(0, -0.068, 0.102);
  lowerLip.scale.set(1.0, 0.95, 0.88);
  head.add(upperLip, lowerLip);

  // Realistic shaded inner mouth cavity revealed dynamically during lip-sync speech
  const mouthInterior = new THREE.Mesh(
    getSharedGeo('char_mouth_int', () => new THREE.SphereGeometry(0.014, 8, 6)),
    getSharedMat('char_mouth_int_mat', () => new THREE.MeshStandardMaterial({ color: '#240c0b', roughness: 0.96, metalness: 0.0 })),
  );
  mouthInterior.position.set(0, -0.0628, 0.1);
  mouthInterior.scale.set(1.35, 0.01, 0.45);
  head.add(mouthInterior);

  if (isChild) {
    head.scale.setScalar(1.16);
  }

  if (isHero) {
    // Subtle dark mouth line crease between lips
    const mouthLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.0022, 0.008),
      new THREE.MeshStandardMaterial({ color: '#4c2620', roughness: 0.9 }),
    );
    mouthLine.position.set(0, -0.0625, 0.106);
    head.add(mouthLine);
  }

  // Fine natural facial hair / light stubble — OR full natural salt-and-pepper Kashmiri beard on elders!
  if (isElderKangri) {
    const beardMat = new THREE.MeshPhysicalMaterial({
      color: '#5a544f',
      map: textures?.hairStrand ?? null,
      bumpMap: textures?.hairStrandBump ?? null,
      bumpScale: 0.032,
      roughness: 0.86,
      metalness: 0.02,
      sheen: 0.45,
      sheenColor: new THREE.Color('#a8a29c'),
    });
    const whiteStreakMat = new THREE.MeshStandardMaterial({
      color: '#9c9690',
      bumpMap: textures?.hairStrandBump ?? null,
      bumpScale: 0.028,
      roughness: 0.88,
    });

    // Main sculpted contoured beard base hugging chin & jaw seamlessly
    const beardBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.104, 22, 16, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.46),
      beardMat,
    );
    beardBase.position.set(0, -0.02, 0.022);
    beardBase.scale.set(0.86, 1.15, 0.99);
    beardBase.castShadow = true;
    head.add(beardBase);

    // Natural layered tapered beard locks for realistic organic texture silhouette
    for (let i = -5; i <= 5; i++) {
      const f = i / 5;
      const sx = f * 0.072;
      const len = 0.068 + (1 - Math.abs(f)) * 0.052;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, -0.048, 0.095 - Math.abs(f) * 0.048),
        new THREE.Vector3(sx * 1.02, -0.08 - len * 0.42, 0.092 - Math.abs(f) * 0.046),
        new THREE.Vector3(sx * 0.72, -0.088 - len * 0.85, 0.068 - Math.abs(f) * 0.04),
      ]);
      const mat = i % 3 === 0 ? whiteStreakMat : beardMat;
      const tuft = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 8, 0.011 + (1 - Math.abs(f)) * 0.005, 6, false),
        mat,
      );
      head.add(tuft);
    }

    // Thick natural trimmed moustache framing upper lip
    for (const sx of [-1, 1]) {
      const mCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.047, 0.112),
        new THREE.Vector3(sx * 0.026, -0.051, 0.106),
        new THREE.Vector3(sx * 0.048, -0.064, 0.091),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(mCurve, 8, 0.0085, 6, false), beardMat));
    }
  } else if (isHero || isDetailed) {
    // Well-groomed short full dark Kashmiri beard & connected mustache matching reference turnaround
    const groomedBeardMat = getSharedMat('char_beard_groomed', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#171412',
        map: textures?.hairStrand ?? null,
        bumpMap: textures?.hairStrandBump ?? null,
        bumpScale: 0.026,
        roughness: 0.84,
        metalness: 0.02,
        sheen: 0.36,
        sheenColor: new THREE.Color('#3b332d'),
      }),
    );

    const beardShell = new THREE.Mesh(
      getSharedGeo('char_beard_shell_groomed', () =>
        new THREE.SphereGeometry(0.098, 22, 16, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.44),
      ),
      groomedBeardMat,
    );
    beardShell.position.set(0, -0.017, 0.018);
    beardShell.scale.set(0.855, 1.085, 0.995);
    head.add(beardShell);

    // Sculpted jaw-side cheek beard contours tapering into sideburns
    for (const sx of [-1, 1]) {
      const cheekCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.091, 0.012, 0.014),
        new THREE.Vector3(sx * 0.082, -0.032, 0.048),
        new THREE.Vector3(sx * 0.048, -0.072, 0.086),
        new THREE.Vector3(0, -0.092, 0.096),
      ]);
      const jawLine = new THREE.Mesh(
        getSharedGeo(sx < 0 ? 'char_jawline_l' : 'char_jawline_r', () => new THREE.TubeGeometry(cheekCurve, 10, 0.014, 6, false)),
        groomedBeardMat,
      );
      head.add(jawLine);
    }

    // Soul patch / chin connector below lower lip
    const chinFill = new THREE.Mesh(
      getSharedGeo('char_chin_fill', () => new THREE.SphereGeometry(0.022, 10, 8)),
      groomedBeardMat,
    );
    chinFill.position.set(0, -0.088, 0.094);
    chinFill.scale.set(1.25, 0.72, 0.72);
    head.add(chinFill);

    // Connected natural trimmed mustache framing upper lip
    for (const sx of [-1, 1]) {
      const mCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.045, 0.111),
        new THREE.Vector3(sx * 0.024, -0.049, 0.106),
        new THREE.Vector3(sx * 0.045, -0.062, 0.092),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(mCurve, 8, 0.0072, 6, false), groomedBeardMat));
    }
  } else {
    const jawStubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 10, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.42),
      stubbleMat,
    );
    jawStubble.position.set(0, -0.015, 0.016);
    jawStubble.scale.set(0.84, 1.06, 0.98);
    head.add(jawStubble);

    const mustache = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.009, 0.012),
      stubbleMat,
    );
    mustache.position.set(0, -0.047, 0.107);
    mustache.rotation.x = -0.15;
    head.add(mustache);
  }

  // Realistic deep-set optical eyes + fibrous iris + glossy cornea + animated eyelids + thick natural eyebrows
  let leftEyelid: THREE.Object3D | undefined;
  let rightEyelid: THREE.Object3D | undefined;
  let leftBrow: THREE.Object3D | undefined;
  let rightBrow: THREE.Object3D | undefined;

  const scleraGeo = getSharedGeo(isHero ? 'char_sclera_h' : 'char_sclera_c', () => new THREE.SphereGeometry(0.0145, isHero ? 14 : 8, isHero ? 12 : 8));
  const irisGeo = getSharedGeo(isHero ? 'char_iris_h' : 'char_iris_c', () => new THREE.CircleGeometry(0.0074, isHero ? 16 : 10));
  const lidGeo = getSharedGeo('char_lid_geo', () => new THREE.SphereGeometry(0.0156, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.44));
  const lashGeo = getSharedGeo('char_lash_geo', () => new THREE.TorusGeometry(0.0128, 0.0015, 4, 10, Math.PI * 0.7));
  const lowerLidGeo = getSharedGeo('char_lowerlid_geo', () => new THREE.TorusGeometry(0.013, 0.0022, 4, 10, Math.PI * 0.68));
  const browInnerGeo = getSharedGeo('char_brow_inner', () => new THREE.BoxGeometry(0.018, 0.0078, 0.012));
  const browOuterGeo = getSharedGeo('char_brow_outer', () => new THREE.BoxGeometry(0.021, 0.006, 0.011));
  const browSimpleGeo = getSharedGeo('char_brow_simple', () => new THREE.BoxGeometry(0.036, 0.0075, 0.012));

  for (const sx of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sx * 0.034, 0.018, 0.094);

    // Sclera
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.12, 0.72, 0.65);
    eyeGroup.add(sclera);

    // Fibrous hazel-brown iris disc + optical cornea catchlight across all characters
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.0096);
    eyeGroup.add(iris);

    const cornea = new THREE.Mesh(
      getSharedGeo('char_cornea_geo', () => new THREE.SphereGeometry(0.0082, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      corneaMat,
    );
    cornea.rotation.x = Math.PI / 2;
    cornea.position.set(0, 0, 0.0068);
    eyeGroup.add(cornea);

    // Animated upper eyelid (rotates down smoothly during natural blinking across all NPCs!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.001, 0.001);
    const lidMesh = new THREE.Mesh(lidGeo, skinMat);
    lidMesh.scale.set(1.15, 0.78, 0.74);
    lidMesh.rotation.x = 0.05;
    lidPivot.add(lidMesh);
    if (hasExpressiveFace) {
      const lash = new THREE.Mesh(lashGeo, browMat);
      lash.rotation.z = Math.PI * 0.15;
      lash.rotation.x = 0.42;
      lash.position.set(0, 0.0068, 0.0088);
      lidPivot.add(lash);

      const lowerLid = new THREE.Mesh(lowerLidGeo, skinMat);
      lowerLid.rotation.z = Math.PI + Math.PI * 0.16;
      lowerLid.position.set(0, -0.001, 0.0055);
      eyeGroup.add(lowerLid);
    }

    // Start open
    lidPivot.rotation.x = -0.82;
    eyeGroup.add(lidPivot);
    if (sx < 0) leftEyelid = lidPivot;
    else rightEyelid = lidPivot;

    head.add(eyeGroup);

    // Thick arched natural Kashmiri eyebrow (composite multi-tuft contour on expressive faces)
    const browGroup = new THREE.Group();
    browGroup.position.set(sx * 0.034, 0.044, 0.102);
    if (hasExpressiveFace) {
      const inner = new THREE.Mesh(browInnerGeo, browMat);
      inner.position.set(sx * -0.008, -0.001, 0.001);
      inner.rotation.z = sx * 0.12;
      const outer = new THREE.Mesh(browOuterGeo, browMat);
      outer.position.set(sx * 0.009, 0.001, -0.003);
      outer.rotation.z = sx * -0.18;
      outer.rotation.y = sx * -0.25;
      browGroup.add(inner, outer);
    } else {
      const brow = new THREE.Mesh(browSimpleGeo, browMat);
      brow.rotation.z = sx * -0.08;
      browGroup.add(brow);
    }
    head.add(browGroup);
    if (sx < 0) leftBrow = browGroup;
    else rightBrow = browGroup;
  }

  // --- Realistic Layered Black Hair with Individual Strand Locks ---
  const hairBase = new THREE.Mesh(
    new THREE.SphereGeometry(0.123, isHero ? 24 : 14, isHero ? 16 : 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairBase.position.set(0, 0.016, -0.01);
  hairBase.scale.set(0.89, 1.07, 1.03);
  hairBase.castShadow = true;
  head.add(hairBase);

  const hairNape = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.072, 0.11, isHero ? 16 : 10, 1, false, Math.PI * 0.55, Math.PI * 0.9),
    hairMat,
  );
  hairNape.position.set(0, -0.025, -0.018);
  hairNape.rotation.y = Math.PI;
  head.add(hairNape);

  for (const sx of [-1, 1]) {
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.028), hairMat);
    sideburn.position.set(sx * 0.094, -0.002, 0.012);
    sideburn.rotation.y = sx * 0.16;
    head.add(sideburn);
  }

  // Individual voluminous wavy jet-black hair locks (matches front, side & back turnaround views!)
  let hairPhysics: THREE.Group | undefined;
  if (isHero) {
    hairPhysics = new THREE.Group();
    hairPhysics.name = 'HairLocks';
    const strandCount = 34;
    for (let i = 0; i < strandCount; i++) {
      const f = i / (strandCount - 1);
      const side = (f - 0.5) * 2; // -1..1 across crown
      const startX = side * 0.088;
      const startZ = 0.082 - Math.abs(side) * 0.044;
      const waveOffset = Math.sin(i * 1.9) * 0.014;
      const arch = 0.144 + Math.cos(side * Math.PI * 0.5) * 0.03 + ((i % 3) - 1) * 0.007;
      const sweepSide = side * 0.032 + 0.014 + waveOffset;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(startX, 0.072, startZ),
        new THREE.Vector3(startX + sweepSide * 0.45, arch, 0.04),
        new THREE.Vector3(startX + sweepSide * 0.85, arch - 0.012, -0.044),
        new THREE.Vector3(startX * 0.9 + sweepSide * 0.42, 0.03 - (i % 4) * 0.014, -0.126),
      ]);
      const radius = 0.0105 + (i % 3) * 0.0032;
      const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, radius, 5, false), hairMat);
      lock.castShadow = false;
      hairPhysics.add(lock);
    }
    // Thick wavy front curls framing forehead softly (matching close-up reference)
    for (let i = 0; i < 10; i++) {
      const wX = -0.074 + i * 0.0165;
      const curlDrop = 0.068 + (i % 3) * 0.008;
      const wCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(wX, 0.104, 0.064),
        new THREE.Vector3(wX + (i % 2 === 0 ? 0.014 : -0.012), 0.102, 0.1),
        new THREE.Vector3(wX + (i % 2 === 0 ? 0.024 : -0.02), curlDrop, 0.098),
      ]);
      hairPhysics.add(new THREE.Mesh(new THREE.TubeGeometry(wCurve, 6, 0.0095, 5, false), hairMat));
    }
    // Textured nape & side-temple wave volume for side/back silhouette
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const sCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.088, 0.082 - k * 0.016, 0.018 - k * 0.024),
          new THREE.Vector3(sx * 0.112, 0.056 - k * 0.02, -0.008 - k * 0.026),
          new THREE.Vector3(sx * 0.096, 0.014 - k * 0.022, -0.044 - k * 0.024),
        ]);
        hairPhysics.add(new THREE.Mesh(new THREE.TubeGeometry(sCurve, 6, 0.011, 5, false), hairMat));
      }
    }
    head.add(hairPhysics);
  }

  // --- Traditional Headgear Options (Karakul, Woolen Cap, Turban) ---
  const karakul = new THREE.Group();
  const kBody = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.124, 0.11, 18), capMat);
  kBody.position.set(0, 0.098, -0.01);
  kBody.scale.set(0.92, 1.0, 1.06);
  kBody.castShadow = true;
  const kTop = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.1, 0.022, 18), capMat);
  kTop.position.set(0, 0.158, -0.01);
  kTop.scale.set(0.92, 1.0, 1.06);
  karakul.add(kBody, kTop);
  head.add(karakul);

  const woolenCap = new THREE.Group();
  const wDome = new THREE.Mesh(new THREE.SphereGeometry(0.129, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), accentMat);
  wDome.position.set(0, 0.032, -0.01);
  wDome.scale.set(0.91, 1.0, 1.02);
  const wCuff = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.02, 8, 20), accentMat);
  wCuff.rotation.x = Math.PI / 2;
  wCuff.position.set(0, 0.038, -0.008);
  wCuff.scale.set(0.91, 1.02, 1.0);
  woolenCap.add(wDome, wCuff);
  head.add(woolenCap);

  const turban = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const fold = new THREE.Mesh(new THREE.TorusGeometry(0.124 - i * 0.008, 0.034, 10, 22), accentMat);
    fold.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.08 : -0.08);
    fold.position.set(0, 0.068 + i * 0.034, -0.01);
    fold.scale.set(0.95, 1.05, 1.0);
    turban.add(fold);
  }
  head.add(turban);

  // --- Police Officer / Traffic Police Peaked Cap & Uniform Accents ---
  if (uniformRole === 'police' || uniformRole === 'traffic_police') {
    const isTraffic = uniformRole === 'traffic_police';
    const capBodyMat = new THREE.MeshStandardMaterial({
      color: isTraffic ? '#f8fafc' : '#9c8353',
      roughness: 0.65,
    });
    const visorMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.2 });
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.28, metalness: 0.85 });

    const pCap = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.112, 0.088, 16), capBodyMat);
    crown.position.set(0, 0.095, -0.005);
    crown.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.026, 16), new THREE.MeshStandardMaterial({ color: isTraffic ? '#1e3a8a' : '#7f1d1d' }));
    band.position.set(0, 0.06, -0.005);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.085), visorMat);
    visor.position.set(0, 0.048, 0.105);
    visor.rotation.x = 0.2;
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.012), badgeMat);
    badge.position.set(0, 0.088, 0.116);
    pCap.add(crown, band, visor, badge);
    head.add(pCap);

    // Duty belt + reflective safety vest for Traffic Police
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.055, 14), visorMat);
    belt.position.set(0, 0.02, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.02), badgeMat);
    buckle.position.set(0, 0.02, 0.172);
    spine.add(belt, buckle);

    if (isTraffic) {
      const vestMat = new THREE.MeshStandardMaterial({ color: '#bef264', emissive: '#84cc16', emissiveIntensity: 0.18, roughness: 0.55 });
      const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.178, 0.34, 14), vestMat);
      vest.position.set(0, 0.28, 0);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.186, 0.184, 0.045, 14), new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#cbd5e1', emissiveIntensity: 0.15 }));
      stripe.position.set(0, 0.22, 0);
      spine.add(vest, stripe);
    } else {
      // Shoulder epaulets & brass buttons for J&K Police
      for (const sx of [-0.19, 0.19]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.06), visorMat);
        ep.position.set(sx, 0.57, 0);
        spine.add(ep);
      }
      const radio = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.028), visorMat);
      radio.position.set(-0.145, 0.38, 0.15);
      spine.add(radio);
    }
  } else if (uniformRole === 'woman') {
    // Traditional Kashmiri woman headscarf (dupatta/taranga-inspired drape) & authentic Tilla embroidered pheran trim
    const scarfMat = new THREE.MeshStandardMaterial({
      color: custom.accentColor,
      bumpMap: textures?.woolPheranBump ?? textures?.fabricWeave ?? null,
      bumpScale: 0.022,
      roughness: 0.76,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const scarfCrown = new THREE.Mesh(
      getSharedGeo('woman_scarf_crown', () => new THREE.SphereGeometry(0.146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      scarfMat,
    );
    scarfCrown.position.set(0, 0.048, -0.012);
    scarfCrown.rotation.x = -0.16;
    scarfCrown.castShadow = true;
    const scarfWrap = new THREE.Mesh(
      getSharedGeo('woman_scarf_wrap', () => new THREE.CylinderGeometry(0.132, 0.168, 0.16, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5)),
      scarfMat,
    );
    scarfWrap.position.set(0, -0.04, -0.02);
    const scarfBackDrape = new THREE.Mesh(
      getSharedGeo('woman_scarf_back', () => new THREE.CylinderGeometry(0.12, 0.14, 0.34, 10, 1, true, Math.PI * 0.72, Math.PI * 0.56)),
      scarfMat,
    );
    scarfBackDrape.position.set(0, -0.18, -0.03);
    scarfBackDrape.rotation.x = 0.14;
    head.add(scarfCrown, scarfWrap, scarfBackDrape);

    const dupattaShoulder = new THREE.Mesh(
      getSharedGeo('woman_dupatta_shoulder', () => new THREE.TorusGeometry(0.185, 0.038, 8, 18)),
      scarfMat,
    );
    dupattaShoulder.rotation.x = Math.PI / 2;
    dupattaShoulder.position.set(0, 0.56, 0);
    const dupattaFront = new THREE.Mesh(
      getSharedGeo('woman_dupatta_front', () => {
        const g = new THREE.CylinderGeometry(0.055, 0.068, 0.37, 8);
        g.scale(1.0, 1.0, 0.32);
        return g;
      }),
      scarfMat,
    );
    dupattaFront.position.set(0.08, 0.38, 0.165);
    dupattaFront.rotation.z = -0.18;
    spine.add(dupattaShoulder, dupattaFront);

    // Authentic Kashmiri gold & crimson Tilla embroidery border on pheran placket & sleeves
    const tillaMat = getSharedMat('woman_tilla_trim', () =>
      new THREE.MeshStandardMaterial({
        color: '#f2d388',
        map: textures?.tillaBorder ?? null,
        roughness: 0.42,
        metalness: 0.38,
      }),
    );
    const tillaTrim = new THREE.Mesh(
      getSharedGeo('woman_tilla_placket', () => new THREE.BoxGeometry(0.052, 0.28, 0.016)),
      tillaMat,
    );
    tillaTrim.position.set(0, 0.36, 0.168);
    spine.add(tillaTrim);
  } else if (uniformRole === 'student') {
    const tieMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.6 });
    const packMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.78 });
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.018), tieMat);
    tie.position.set(0, 0.43, 0.17);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), packMat);
    bag.position.set(0, 0.32, -0.2);
    bag.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 }));
    pocket.position.set(0, 0.26, -0.28);
    spine.add(tie, bag, pocket);
  } else if (uniformRole === 'teacher') {
    const tieMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 });
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.016), tieMat);
    tie.position.set(0, 0.42, 0.17);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.014), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }));
    badge.position.set(0.08, 0.46, 0.17);
    spine.add(tie, badge);
  } else if (uniformRole === 'soldier') {
    const helmetMat = new THREE.MeshStandardMaterial({ color: '#3d4c31', roughness: 0.78, metalness: 0.1 });
    const gearMat = new THREE.MeshStandardMaterial({ color: '#2b3624', roughness: 0.85 });
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
    helmet.position.set(0, 0.042, -0.008);
    helmet.castShadow = true;
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.149, 0.151, 0.028, 14), gearMat);
    strap.position.set(0, 0.05, -0.008);
    head.add(helmet, strap);
    const tacVest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.24), gearMat);
    tacVest.position.set(0, 0.34, 0.01);
    tacVest.castShadow = true;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.13), helmetMat);
    pack.position.set(0, 0.34, -0.18);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.182, 0.06, 12), gearMat);
    belt.position.set(0, 0.04, 0);
    spine.add(tacVest, pack, belt);
  } else if (uniformRole === 'worker' || uniformRole === 'engineer') {
    const isEng = uniformRole === 'engineer';
    const hatMat = new THREE.MeshStandardMaterial({ color: isEng ? '#f8fafc' : '#facc15', roughness: 0.35, metalness: 0.1 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    dome.position.set(0, 0.052, 0);
    dome.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.02, 16), hatMat);
    brim.position.set(0, 0.05, 0.015);
    head.add(dome, brim);
    const vestMat = new THREE.MeshStandardMaterial({
      color: isEng ? '#bef264' : '#f97316',
      emissive: isEng ? '#65a30d' : '#ea580c',
      emissiveIntensity: 0.14,
      roughness: 0.58,
    });
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.18, 0.36, 14), vestMat);
    vest.position.set(0, 0.3, 0);
    const refStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.186, 0.05, 14), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.35 }));
    refStripe.position.set(0, 0.24, 0);
    spine.add(vest, refStripe);
  } else if (uniformRole === 'athlete' || uniformRole === 'referee') {
    const isRef = uniformRole === 'referee';
    const jerseyStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.184, 0.18, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: isRef ? '#0f172a' : '#f8fafc', roughness: 0.65 }),
    );
    jerseyStripe.position.set(0, 0.36, 0);
    spine.add(jerseyStripe);
  } else if (uniformRole === 'rail_staff' || uniformRole === 'tte') {
    const isTte = uniformRole === 'tte';
    const coatMat = new THREE.MeshStandardMaterial({
      color: isTte ? '#111827' : '#1e3a8a',
      roughness: 0.62,
      metalness: 0.08,
    });
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.186, 0.42, 14), coatMat);
    coat.position.set(0, 0.31, 0);
    coat.castShadow = true;
    const redTie = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.24, 0.016),
      new THREE.MeshStandardMaterial({ color: isTte ? '#b91c1c' : '#f59e0b', roughness: 0.55 }),
    );
    redTie.position.set(0, 0.43, 0.17);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.04, 0.014),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.55 }),
    );
    badge.position.set(-0.085, 0.45, 0.17);
    spine.add(coat, redTie, badge);
    if (isTte) {
      const capMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
      const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.138, 0.065, 16), capMat);
      capCrown.position.set(0, 0.082, 0.004);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.014, 0.08),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 }),
      );
      visor.position.set(0, 0.056, 0.11);
      head.add(capCrown, visor);
    }
  } else if (uniformRole === 'vendor') {
    const vestMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.78 });
    const waistcoat = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.182, 0.34, 14), vestMat);
    waistcoat.position.set(0, 0.3, 0);
    const shawl = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.38, 0.03),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 }),
    );
    shawl.position.set(-0.1, 0.36, 0.14);
    spine.add(waistcoat, shawl);
  } else if (uniformRole === 'reporter_male' || uniformRole === 'reporter_female') {
    const isFemaleRep = uniformRole === 'reporter_female';
    const jacketMat = new THREE.MeshStandardMaterial({
      color: isFemaleRep ? '#1e293b' : '#0f172a',
      roughness: 0.65,
      metalness: 0.06,
    });
    const blazer = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.194, 0.44, 14), jacketMat);
    blazer.position.set(0, 0.31, 0);
    blazer.castShadow = true;
    spine.add(blazer);

    // Warm winter journalist scarf + Press ID lanyard badge
    const scarfMat = new THREE.MeshStandardMaterial({
      color: options?.reporterChannelColor || (isFemaleRep ? '#b91c1c' : '#1d4ed8'),
      roughness: 0.75,
    });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.034, 8, 18), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.565, 0.01);
    const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.24, 0.008), scarfMat);
    lanyard.position.set(0, 0.42, 0.178);
    const pressBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.095, 0.062),
      getShopSignMaterial('PRESS TV', '#f8fafc', '#dc2626'),
    );
    pressBadge.position.set(0, 0.28, 0.184);
    spine.add(scarf, lanyard, pressBadge);

    if (isFemaleRep) {
      // Draped Kashmiri shawl/dupatta over head/shoulders for female news correspondent
      const dupattaMat = new THREE.MeshStandardMaterial({
        color: custom.accentColor,
        roughness: 0.78,
        side: THREE.DoubleSide,
      });
      const headWrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.144, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        dupattaMat,
      );
      headWrap.position.set(0, 0.045, -0.018);
      headWrap.rotation.x = -0.24;
      const drapeBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.028), dupattaMat);
      drapeBack.position.set(0, -0.15, -0.125);
      drapeBack.rotation.x = 0.18;
      head.add(headWrap, drapeBack);

      const shoulderDrape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.024), dupattaMat);
      shoulderDrape.position.set(-0.11, 0.38, 0.165);
      shoulderDrape.rotation.z = 0.14;
      spine.add(shoulderDrape);
    }
  } else if (uniformRole === 'cameraman') {
    const vestMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.75 });
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.188, 0.4, 14), vestMat);
    vest.position.set(0, 0.31, 0);
    vest.castShadow = true;
    const pressBack = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.1),
      getShopSignMaterial('TV CREW', '#0f172a', '#facc15'),
    );
    pressBack.position.set(0, 0.38, -0.195);
    pressBack.rotation.y = Math.PI;
    const pressFront = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.055),
      getShopSignMaterial('CAM OPS', '#0f172a', '#facc15'),
    );
    pressFront.position.set(-0.085, 0.43, 0.195);
    spine.add(vest, pressBack, pressFront);

    // Broadcast communications headset on head
    const bandMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4, metalness: 0.4 });
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.01, 6, 16, Math.PI), bandMat);
    headband.position.set(0, 0.04, 0);
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10), bandMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(-0.115, 0.005, 0);
    head.add(headband, earCup);
  } else if (uniformRole === 'imam') {
    // Dignified Kashmiri Imam: crisp white Jubbah shawl, embroidered collar & Amamah white turban over gold-trimmed kufi
    const whiteCloth = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.72, metalness: 0.02 });
    const goldTrim = new THREE.MeshStandardMaterial({ color: '#c89b3c', roughness: 0.38, metalness: 0.55 });
    const topiMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.116, 0.068, 16), whiteCloth);
    topiMesh.position.set(0, 0.088, -0.008);
    const amamah1 = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.036, 10, 22), whiteCloth);
    amamah1.rotation.x = Math.PI / 2 + 0.06;
    amamah1.position.set(0, 0.066, -0.008);
    const amamah2 = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.032, 10, 22), whiteCloth);
    amamah2.rotation.x = Math.PI / 2 - 0.06;
    amamah2.position.set(0, 0.098, -0.01);
    const amamahGold = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.012, 8, 18), goldTrim);
    amamahGold.rotation.x = Math.PI / 2;
    amamahGold.position.set(0, 0.118, -0.01);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.018), whiteCloth);
    tail.position.set(-0.07, -0.04, -0.11);
    tail.rotation.x = 0.12;
    head.add(topiMesh, amamah1, amamah2, amamahGold, tail);

    // Dignified trimmed silver-dark beard on Imam
    const imamBeard = new THREE.Mesh(
      new THREE.SphereGeometry(0.094, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.92 }),
    );
    imamBeard.position.set(0, -0.03, 0.014);
    imamBeard.scale.set(0.95, 1.05, 0.9);
    head.add(imamBeard);

    // White Kashmiri shawl over shoulders
    const imamShawl = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.04, 8, 18), whiteCloth);
    imamShawl.rotation.x = Math.PI / 2;
    imamShawl.position.set(0, 0.55, 0);
    const imamPanel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.024), whiteCloth);
    imamPanel.position.set(0.11, 0.34, 0.165);
    const imamGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.028, 0.026), goldTrim);
    imamGoldTrim.position.set(0.11, 0.145, 0.165);
    spine.add(imamShawl, imamPanel, imamGoldTrim);
  } else if (uniformRole === 'worshipper') {
    // Traditional Kashmiri male worshipper: knitted white/gold prayer skullcap (Topi) & modest pheran vest
    const topiMat = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.8 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#9c7c38', roughness: 0.55 });
    const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.116, 0.072, 16), topiMat);
    capBody.position.set(0, 0.088, -0.008);
    capBody.scale.set(0.92, 1.0, 1.04);
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), topiMat);
    capTop.position.set(0, 0.102, -0.008);
    capTop.scale.set(0.92, 0.55, 1.04);
    const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.113, 0.008, 6, 16), bandMat);
    capRim.rotation.x = Math.PI / 2;
    capRim.position.set(0, 0.058, -0.008);
    capRim.scale.set(0.92, 1.04, 1.0);
    head.add(capBody, capTop, capRim);
  }

  // --- Articulated Arms with Wide Kashmiri Pheran Sleeves, Elbows & Detailed Hands (fingers + nails on hero) ---
  const makeArm = (side: number) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = side < 0 ? 'LeftUpperArm' : 'RightUpperArm';
    shoulderPivot.position.set(side * 0.238, 0.545, 0);

    // Upper sleeve (relaxed generous wool drape)
    const upperSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.068, 0.28, isHero ? 16 : 10),
      primaryMat,
    );
    upperSleeve.position.y = -0.14;
    upperSleeve.castShadow = true;
    upperSleeve.receiveShadow = true;
    shoulderPivot.add(upperSleeve);

    // Articulated forearm pivot at elbow
    const forearmPivot = new THREE.Group();
    forearmPivot.name = side < 0 ? 'LeftForeArm' : 'RightForeArm';
    forearmPivot.position.set(0, -0.28, 0);
    shoulderPivot.add(forearmPivot);

    const elbowFold = new THREE.Mesh(new THREE.SphereGeometry(0.068, isHero ? 12 : 8, 8), primaryMat);
    elbowFold.scale.set(0.98, 0.92, 1.05);
    forearmPivot.add(elbowFold);

    // Authentic slightly flared Kashmiri pheran sleeve cuff
    const forearmSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.067, 0.074, 0.24, isHero ? 16 : 10),
      primaryMat,
    );
    forearmSleeve.position.set(0, -0.12, 0);
    forearmSleeve.castShadow = true;
    forearmPivot.add(forearmSleeve);

    const cuffTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0745, 0.0755, 0.022, isHero ? 16 : 10),
      accentMat,
    );
    cuffTrim.position.set(0, -0.232, 0);
    forearmPivot.add(cuffTrim);

    // Hand group (wrist + palm + thumb + 4 fingers + fingernails on hero)
    const handGroup = new THREE.Group();
    handGroup.name = side < 0 ? 'LeftHand' : 'RightHand';
    handGroup.position.set(0, -0.255, 0);
    forearmPivot.add(handGroup);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.035, 10), skinMat);
    wrist.position.y = -0.005;
    handGroup.add(wrist);

    // Classic dark sports wristwatch on left wrist (matching reference sheet)
    if (isHero && side === -1) {
      const watchStrap = new THREE.Mesh(
        getSharedGeo('char_watch_strap', () => new THREE.CylinderGeometry(0.0335, 0.0335, 0.018, 14)),
        getSharedMat('char_watch_strap_mat', () => new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.52, metalness: 0.15 })),
      );
      watchStrap.position.set(0, 0.002, 0);
      const watchCase = new THREE.Mesh(
        getSharedGeo('char_watch_case', () => new THREE.CylinderGeometry(0.017, 0.017, 0.011, 14)),
        getSharedMat('char_watch_case_mat', () => new THREE.MeshStandardMaterial({ color: '#1f2329', roughness: 0.28, metalness: 0.78 })),
      );
      watchCase.rotation.z = Math.PI / 2;
      watchCase.position.set(-0.031, 0.002, 0.006);
      const watchDial = new THREE.Mesh(
        getSharedGeo('char_watch_dial', () => new THREE.CircleGeometry(0.013, 12)),
        getSharedMat('char_watch_dial_mat', () => new THREE.MeshStandardMaterial({ color: '#262b34', roughness: 0.14, metalness: 0.45 })),
      );
      watchDial.rotation.y = -Math.PI / 2;
      watchDial.position.set(-0.037, 0.002, 0.006);
      handGroup.add(watchStrap, watchCase, watchDial);
    }

    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.066, 0.072, 0.028),
      skinMat,
    );
    palm.position.set(0, -0.052, 0);
    palm.scale.set(0.92, 1.0, 0.9);
    palm.castShadow = true;
    handGroup.add(palm);

    if (isDetailed) {
      // Soft anatomical palm contour cushion & knuckles
      const palmRound = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.032, 4, 10), skinMat);
      palmRound.position.set(0, -0.048, 0);
      palmRound.scale.set(1.12, 1.0, 0.56);
      handGroup.add(palmRound);

      // Articulated natural thumb (2 phalanges + fingernail)
      const thumb = new THREE.Group();
      thumb.position.set(side * -0.033, -0.045, 0.008);
      thumb.rotation.z = side * -0.58;
      thumb.rotation.x = 0.28;
      const th1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 6), skinMat);
      th1.position.y = -0.015;
      const th2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0074, 0.018, 4, 6), skinMat);
      th2.position.set(0, -0.038, 0.004);
      th2.rotation.x = 0.16;
      const thNail = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.009, 0.003), nailMat);
      thNail.position.set(0, -0.046, 0.0105);
      thumb.add(th1, th2, thNail);
      handGroup.add(thumb);

      // 4 distinct realistic curved fingers (index, middle, ring, pinky) + keratin fingernails
      const fingerSpecs = [
        { x: -0.024 * side, len: 0.056, r: 0.0076 }, // Index
        { x: -0.008 * side, len: 0.062, r: 0.0078 }, // Middle
        { x: 0.008 * side, len: 0.057, r: 0.0074 },  // Ring
        { x: 0.023 * side, len: 0.045, r: 0.0064 },  // Pinky
      ];
      for (const f of fingerSpecs) {
        const fg = new THREE.Group();
        fg.position.set(f.x, -0.082, 0.002);
        fg.rotation.x = isElderKangri ? 0.58 : 0.16; // Gently curled around Kangri willow handles!
        const p1 = new THREE.Mesh(new THREE.CapsuleGeometry(f.r, f.len * 0.45, 4, 6), skinMat);
        p1.position.y = -f.len * 0.25;
        const p2 = new THREE.Mesh(new THREE.CapsuleGeometry(f.r * 0.86, f.len * 0.4, 4, 6), skinMat);
        p2.position.set(0, -f.len * 0.65, 0.005);
        p2.rotation.x = 0.2;
        const nail = new THREE.Mesh(new THREE.BoxGeometry(f.r * 1.15, 0.008, 0.0026), nailMat);
        nail.position.set(0, -f.len * 0.84, 0.001);
        nail.rotation.x = 0.2;
        fg.add(p1, p2, nail);
        handGroup.add(fg);
      }
    } else {
      // Lightweight sculpted mitten hand + thumb for crowd NPC mobile FPS
      const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.036, 4, 8), skinMat);
      fingers.position.set(0, -0.095, 0.003);
      fingers.scale.set(1.1, 1.0, 0.56);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.022, 4, 6), skinMat);
      thumb.position.set(side * -0.026, -0.055, 0.014);
      thumb.rotation.z = side * -0.45;
      handGroup.add(fingers, thumb);
    }

    spine.add(shoulderPivot);
    return { shoulderPivot, forearmPivot };
  };
  const leftArmBuilt = makeArm(-1);
  const rightArmBuilt = makeArm(1);

  // --- Articulated Legs with Traditional Kashmiri Trousers & Realistic Calfskin Leather Shoes ---
  const makeLeg = (side: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.name = side < 0 ? 'LeftUpLeg' : 'RightUpLeg';
    hipPivot.position.set(side * 0.104, 0.86, 0);
    body.add(hipPivot);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.072, 0.39, isHero ? 16 : 10),
      pantsMat,
    );
    thigh.position.y = -0.195;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    // Knee / shin pivot for realistic stride bend & sitting!
    const shinPivot = new THREE.Group();
    shinPivot.name = side < 0 ? 'LeftLeg' : 'RightLeg';
    shinPivot.position.set(0, -0.39, 0);
    hipPivot.add(shinPivot);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.07, isHero ? 12 : 8, 8), pantsMat);
    shinPivot.add(knee);

    // Relaxed Kashmiri shalwar/trouser lower leg tapering at ankle
    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.052, 0.38, isHero ? 16 : 10),
      pantsMat,
    );
    calf.position.y = -0.19;
    calf.castShadow = true;
    shinPivot.add(calf);

    // Natural ankle hem cuff fold
    const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 14), pantsMat);
    ankleCuff.rotation.x = Math.PI / 2;
    ankleCuff.position.y = -0.375;
    shinPivot.add(ankleCuff);

    // Detailed Calfskin Leather Shoe (flush with ground y=0 at rest: 0.86 - 0.39 - 0.435 - 0.035 = 0.00)
    const shoeGroup = new THREE.Group();
    shoeGroup.name = side < 0 ? 'LeftFoot' : 'RightFoot';
    shoeGroup.position.set(0, -0.422, 0.038);

    const shoeBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.125, 6, isHero ? 14 : 8), shoeMat);
    shoeBody.rotation.x = Math.PI / 2;
    shoeBody.scale.set(1.04, 1.0, 0.68);
    shoeBody.castShadow = true;
    shoeGroup.add(shoeBody);

    if (isHero) {
      // Modern light-grey & white sneaker tongue, dark lace bars & grey heel counter
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.022, 0.064), soleMat);
      tongue.position.set(0, 0.026, 0.014);
      tongue.rotation.x = 0.32;
      shoeGroup.add(tongue);
      const heelCup = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.032, 0.052), shoeAccentMat);
      heelCup.position.set(0, -0.006, -0.072);
      shoeGroup.add(heelCup);
      for (const lz of [0.008, 0.024, 0.04]) {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.005, 0.007), shoeAccentMat);
        lace.position.set(0, 0.025 + (0.04 - lz) * 0.25, lz);
        shoeGroup.add(lace);
      }
      const welt = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.007, 0.228), shoeAccentMat);
      welt.position.set(0, -0.022, 0.002);
      shoeGroup.add(welt);
    }

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.022, 0.225), soleMat);
    sole.position.set(0, -0.034, 0.002);
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.068), isHero ? shoeAccentMat : soleMat);
    heel.position.set(0, -0.036, -0.072);
    shoeGroup.add(sole, heel);

    shinPivot.add(shoeGroup);
    return { hipPivot, shinPivot, shoeGroup };
  };
  const leftLegBuilt = makeLeg(-1);
  const rightLegBuilt = makeLeg(1);

  const applyCustomization = (c: CharacterCustomization) => {
    primaryMat.color.set(c.primaryColor);
    accentMat.color.set(c.accentColor);
    skinMat.color.set(c.skinTone);
    skirtGroup.visible = c.outfitStyle === 'pheran' || c.outfitStyle === 'kurta';
    skirtGroup.scale.y = c.outfitStyle === 'pheran' ? 1.0 : 0.54;
    skirtGroup.position.y = 0.86;
    // Signature black/charcoal pheran and kurta always showcase the patterned Kashmiri shawl!
    const showShawl = c.outfitStyle === 'pheran' || c.outfitStyle === 'kurta';
    shawl.visible = showShawl;
    shawlFront.visible = showShawl;
    shawlBack.visible = showShawl;
    collar.visible = c.outfitStyle !== 'jacket';
    collarTrim.visible = c.outfitStyle !== 'jacket';
    placket.visible = c.outfitStyle !== 'jacket';
    karakul.visible = !uniformRole && c.headgear === 'karakul';
    woolenCap.visible = !uniformRole && c.headgear === 'woolen';
    turban.visible = !uniformRole && c.headgear === 'turban';
    prayerCapGroup.visible = false;
    if (hairPhysics) {
      hairPhysics.visible = !uniformRole && c.headgear === 'none';
    }
  };
  // Optional standalone prayer cap toggleable on hero/NPCs when entering mosque
  const prayerCapGroup = new THREE.Group();
  const pCapBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.114, 0.118, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.78 }),
  );
  pCapBody.position.set(0, 0.09, -0.008);
  pCapBody.scale.set(0.92, 1.0, 1.04);
  prayerCapGroup.add(pCapBody);
  prayerCapGroup.visible = false;
  head.add(prayerCapGroup);

  // Authentic Kashmiri Kangri held snugly in both hands in front of the warm woollen pheran
  let kangri: CharacterRig['kangri'];
  if (isElderKangri) {
    kangri = createKangriProp(textures, options?.hasKangriLight ?? false);
    kangri.group.position.set(0, 0.075, 0.295);
    spine.add(kangri.group);
    // Natural warm winter two-handed holding posture gripping the willow handles
    leftArmBuilt.shoulderPivot.rotation.set(-0.34, 0.22, -0.18);
    rightArmBuilt.shoulderPivot.rotation.set(-0.34, -0.22, 0.18);
    leftArmBuilt.forearmPivot.rotation.set(-1.12, 0.28, 0);
    rightArmBuilt.forearmPivot.rotation.set(-1.12, -0.28, 0);
  }

  // --- Broadcast Props for Kashmiri TV Reporters & ENG Cameramen ---
  let micGroup: THREE.Group | undefined;
  let cameraRig: THREE.Group | undefined;
  let tallyMat: THREE.MeshStandardMaterial | undefined;

  if (uniformRole === 'reporter_male' || uniformRole === 'reporter_female') {
    const channelLabel = options?.reporterChannel || 'KASHMIR LIVE';
    const channelBg = options?.reporterChannelColor || '#b91c1c';

    micGroup = new THREE.Group();
    micGroup.position.set(0, -0.065, 0.035);
    micGroup.rotation.x = -0.35;

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.012, 0.19, 10),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4, metalness: 0.6 }),
    );
    handle.position.set(0, 0.04, 0.02);
    handle.rotation.x = Math.PI * 0.38;

    const micHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.92 }),
    );
    micHead.position.set(0, 0.095, 0.11);

    // Branded 4-sided TV channel mic flag
    const flagMat = getShopSignMaterial(channelLabel, channelBg, '#ffffff');
    const flagBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.056, 0.068),
      [flagMat, flagMat, new THREE.MeshStandardMaterial({ color: channelBg }), new THREE.MeshStandardMaterial({ color: channelBg }), flagMat, flagMat],
    );
    flagBox.position.set(0, 0.068, 0.066);
    flagBox.rotation.x = Math.PI * 0.38;

    micGroup.add(handle, flagBox, micHead);
    // Attach directly to RightForeArm hand socket
    const rightHandObj = rightArmBuilt.forearmPivot.getObjectByName('RightHand');
    if (rightHandObj) {
      rightHandObj.add(micGroup);
    } else {
      rightArmBuilt.forearmPivot.add(micGroup);
    }
    // Natural reporting pose with microphone raised slightly
    rightArmBuilt.shoulderPivot.rotation.set(-0.52, 0, 0.08);
    rightArmBuilt.forearmPivot.rotation.set(-1.15, 0, 0);
  } else if (uniformRole === 'cameraman') {
    cameraRig = new THREE.Group();
    cameraRig.position.set(0.18, 0.64, 0.08);

    const camBodyMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.45, metalness: 0.5 });
    const chromeLensMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.25, metalness: 0.85 });
    const glassLensMat = new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.2, clearcoat: 1 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.44), camBodyMat);
    chassis.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.28), camBodyMat);
    handle.position.set(0, 0.13, 0.02);
    const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.22, 14), camBodyMat);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, 0.0, 0.29);
    const focusRing = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.036, 14), chromeLensMat);
    focusRing.rotation.x = Math.PI / 2;
    focusRing.position.set(0, 0.0, 0.27);
    const matteBox = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.145, 0.07), camBodyMat);
    matteBox.position.set(0, 0.0, 0.41);
    const lensGlass = new THREE.Mesh(new THREE.CircleGeometry(0.054, 14), glassLensMat);
    lensGlass.position.set(0, 0.0, 0.448);

    // Side flip-out LCD monitor + glowing ON AIR tally lamp
    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.075),
      getSharedMat('cam_lcd_pbr', () =>
        new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#38bdf8', emissiveIntensity: 0.75, roughness: 0.18 }),
      ),
    );
    lcdScreen.position.set(-0.14, 0.02, 0.04);
    lcdScreen.rotation.y = Math.PI;
    tallyMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const tallyLed = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.032), tallyMat);
    tallyLed.position.set(0, 0.145, 0.14);

    cameraRig.add(chassis, handle, lensBarrel, focusRing, matteBox, lensGlass, lcdScreen, tallyLed);
    spine.add(cameraRig);
    // Arms hold broadcast camera steady on shoulder
    rightArmBuilt.shoulderPivot.rotation.set(-0.62, 0, -0.06);
    rightArmBuilt.forearmPivot.rotation.set(-1.32, 0, 0);
    leftArmBuilt.shoulderPivot.rotation.set(-0.58, 0.25, 0.08);
    leftArmBuilt.forearmPivot.rotation.set(-1.18, 0.35, 0);
  }

  // Lightweight 3-mesh low-poly fallback proxy for distant NPCs (slashes draw & vertex cost by ~95%)
  let lodLowGroup: THREE.Group | undefined;
  if (!isHero) {
    lodLowGroup = new THREE.Group();
    lodLowGroup.name = 'CharacterLodLow';
    const lowBody = new THREE.Mesh(
      getSharedGeo('char_lod_pheran', () => new THREE.CylinderGeometry(0.19, 0.27, 1.38, 7)),
      primaryMat,
    );
    lowBody.position.y = 0.74;
    const lowLegs = new THREE.Mesh(
      getSharedGeo('char_lod_legs', () => new THREE.CylinderGeometry(0.14, 0.11, 0.34, 6)),
      pantsMat,
    );
    lowLegs.position.y = 0.17;
    const lowHead = new THREE.Mesh(
      getSharedGeo('char_lod_head', () => new THREE.SphereGeometry(0.125, 7, 6)),
      skinMat,
    );
    lowHead.position.y = 1.56;
    const lowCap = new THREE.Mesh(
      getSharedGeo('char_lod_cap', () => new THREE.SphereGeometry(0.132, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      custom.headgear !== 'none' ? capMat : hairMat,
    );
    lowCap.position.y = 1.57;
    lodLowGroup.add(lowLegs, lowBody, lowHead, lowCap);
    lodLowGroup.visible = false;
    root.add(lodLowGroup);
  }

  applyCustomization(custom);

  return {
    root,
    body,
    spine,
    neck,
    head,
    leftArm: leftArmBuilt.shoulderPivot,
    rightArm: rightArmBuilt.shoulderPivot,
    leftForearm: leftArmBuilt.forearmPivot,
    rightForearm: rightArmBuilt.forearmPivot,
    leftLeg: leftLegBuilt.hipPivot,
    rightLeg: rightLegBuilt.hipPivot,
    leftShin: leftLegBuilt.shinPivot,
    rightShin: rightLegBuilt.shinPivot,
    skirtGroup,
    shawlFront,
    shawlBack,
    leftEyelid,
    rightEyelid,
    leftBrow,
    rightBrow,
    upperLip,
    lowerLip,
    mouthInterior,
    hairPhysics,
    micGroup,
    cameraRig,
    tallyMat,
    leftShoe: leftLegBuilt.shoeGroup,
    rightShoe: rightLegBuilt.shoeGroup,
    prayerCap: prayerCapGroup,
    kangri,
    lodLowGroup,
    applyCustomization,
  };
}

export interface VehicleVisual {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  wheels: THREE.Object3D[];
  headlights: THREE.Mesh[];
  taillights: THREE.Mesh[];
  lightBeams: THREE.Mesh[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  propeller?: THREE.Object3D;
  steeringWheel?: THREE.Object3D;
  windows?: THREE.Mesh[];
  brakeLights?: THREE.Mesh[];
  reverseLights?: THREE.Mesh[];
  indicators?: { left: THREE.Mesh[]; right: THREE.Mesh[] };
  wipers?: THREE.Object3D[];
  exhaustPuffs?: THREE.Mesh[];
  exhaustPos?: THREE.Vector3;
  driverFigure?: THREE.Group;
  passengers?: THREE.Group[];
  passengerDoor?: THREE.Object3D;
  doors?: { left?: THREE.Group; right?: THREE.Group };
  cargoGroup?: THREE.Group;
  vibrationMesh?: THREE.Object3D;
}

function makeSculptedSideBodyGeo(
  key: string,
  pts: Array<[number, number]>,
  width: number,
  bevel = 0.04,
): THREE.BufferGeometry {
  return getSharedGeo(key, () => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      s.lineTo(pts[i][0], pts[i][1]);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: width - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.75,
      bevelSegments: 2,
      curveSegments: 8,
    });
    g.translate(0, 0, -(width - bevel * 2) * 0.5);
    g.rotateY(-Math.PI / 2); // Shape X -> +Z (front), Shape Y -> +Y (up), Depth -> X (width)
    g.computeVertexNormals();
    return g;
  });
}

function makeCarDoorsAndWindows(
  parent: THREE.Group,
  bodyMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  chromeMat: THREE.Material,
  windows: THREE.Mesh[],
  cfg: {
    halfW: number;
    hingeZ: number;
    doorLen: number;
    sillY: number;
    beltH: number;
    glassH: number;
    pillarSlope?: number;
  },
): { left: THREE.Group; right: THREE.Group } {
  const makeSide = (sx: -1 | 1) => {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(sx * cfg.halfW, cfg.sillY, cfg.hingeZ);
    const doorCenterZ = -cfg.doorLen * 0.5;

    // Lower painted door skin
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, cfg.beltH, cfg.doorLen),
      bodyMat,
    );
    panel.position.set(0, cfg.beltH * 0.5, doorCenterZ);
    panel.castShadow = true;
    doorPivot.add(panel);

    // Side protective moulding & chrome door handle
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.05, cfg.doorLen * 0.92), trimMat);
    strip.position.set(sx * 0.008, cfg.beltH * 0.42, doorCenterZ);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.038, 0.16), chromeMat);
    handle.position.set(sx * 0.038, cfg.beltH * 0.84, -cfg.doorLen * 0.78);
    doorPivot.add(strip, handle);

    // Upper window frame pillars (A-pillar slant + B-pillar vertical + top header)
    const frameH = cfg.glassH;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, frameH, 0.06), trimMat);
    bPillar.position.set(0, cfg.beltH + frameH * 0.5, -cfg.doorLen + 0.03);
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, frameH * 1.06, 0.06), trimMat);
    aPillar.position.set(0, cfg.beltH + frameH * 0.5, -0.07);
    aPillar.rotation.x = cfg.pillarSlope ?? -0.26;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, cfg.doorLen * 0.84), trimMat);
    topRail.position.set(0, cfg.beltH + frameH, -cfg.doorLen * 0.55);
    doorPivot.add(bPillar, aPillar, topRail);

    // Animated sliding window glass pane inside door slot
    const winGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, frameH * 0.9, cfg.doorLen * 0.82),
      glassMat,
    );
    const restY = cfg.beltH + frameH * 0.46;
    winGlass.position.set(0, restY, -cfg.doorLen * 0.53);
    winGlass.userData.baseY = restY;
    winGlass.userData.maxDrop = cfg.beltH * 0.78;
    doorPivot.add(winGlass);
    windows.push(winGlass);

    parent.add(doorPivot);
    return doorPivot;
  };
  return { left: makeSide(-1), right: makeSide(1) };
}

function makeWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  return buildProceduralWheel(radius, width, tireMat, rimMat);
}

function makeCockpitDash(parent: THREE.Group, width: number, y: number, z: number): THREE.Object3D {
  const dashMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.72, metalness: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#78808c', roughness: 0.35, metalness: 0.75 });
  const dialMat = getSharedMat('veh_dash_dial_pbr', () =>
    new THREE.MeshStandardMaterial({ color: '#0c4a6e', emissive: '#38bdf8', emissiveIntensity: 0.72, roughness: 0.2 }),
  );

  const dash = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, 0.38), dashMat);
  dash.position.set(0, y, z);
  parent.add(dash);

  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.04), dialMat);
  gauge.position.set(-width * 0.22, y + 0.06, z - 0.18);
  parent.add(gauge);

  const wheel = new THREE.Group();
  wheel.position.set(-width * 0.22, y + 0.11, z - 0.26);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 10, 22), dashMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), trimMat);
  wheel.add(rim, spoke);
  wheel.rotation.x = 0.25;
  parent.add(wheel);

  return wheel;
}

const truckArtCache = new Map<string, THREE.MeshStandardMaterial>();

export function getIndianTruckArtMaterial(
  type: 'horn_ok' | 'dekho' | 'permit' | 'crown' | 'chevrons' | 'bus_jksrtc' | 'bus_route' | 'apples',
  label?: string,
): THREE.MeshStandardMaterial {
  const key = `${type}_${label ?? ''}`;
  const hit = truckArtCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  if (type === 'horn_ok') {
    const grad = ctx.createLinearGradient(0, 0, 512, 128);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.5, '#fef08a');
    grad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 488, 104);

    for (const sx of [38, 474]) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(sx, 64, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(sx, 78, 12, 0, Math.PI);
      ctx.fill();
    }

    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 38px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HORN', 130, 64);
    ctx.fillText('PLEASE', 380, 64);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(256, 64, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Impact, sans-serif';
    ctx.fillText('OK', 256, 64);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('★ USE DIPPER AT NIGHT ★', 256, 112);
  } else if (type === 'dekho') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DEKHO MAGAR PYAAR SE', 256, 44);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('BURA MAT DEKHO · BURA MAT SUNO', 256, 84);
  } else if (type === 'permit') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALL INDIA GOODS PERMIT', 256, 36);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('J&K · KASHMIR TO KANYAKUMARI', 256, 68);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('SPEED 40 KM/H', 256, 100);
  } else if (type === 'crown') {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label ?? 'KASHMIR EXPRESS', 256, 54);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('★ MAA KA AASHIRWAD ★', 256, 96);
  } else if (type === 'chevrons') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    for (let x = -64; x < 576; x += 48) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 28, 0);
      ctx.lineTo(x - 14, 128);
      ctx.lineTo(x - 42, 128);
      ctx.closePath();
      ctx.fill();
    }
  } else if (type === 'bus_jksrtc') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 112, 512, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JKSRTC · VALLEY COACH', 256, 50);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('SRINAGAR · BARAMULLA · GULMARG', 256, 88);
  } else if (type === 'bus_route') {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label ?? 'SRINAGAR ⇌ GULMARG', 256, 46);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('VIA LAL CHOWK · KUNZER · TANGMARG', 256, 86);
  } else if (type === 'apples') {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ KASHMIRI DELICIOUS APPLES ★', 256, 48);
    ctx.fillStyle = '#86efac';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('SOPORE & SHOPAIN ORCHARDS', 256, 88);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.1 });
  truckArtCache.set(key, mat);
  return mat;
}

function makeSeatedDriverFigure(pheranColor = '#3b4252', capColor = '#1e293b'): THREE.Group {
  const g = new THREE.Group();
  const pheranMat = getSharedMat(`driver_cloth_${pheranColor}`, () => new THREE.MeshStandardMaterial({ color: pheranColor, roughness: 0.85 }));
  const skinMat = getSharedMat('driver_skin', () => new THREE.MeshStandardMaterial({ color: '#d7aa8d', roughness: 0.58 }));
  const capMat = getSharedMat(`driver_cap_${capColor}`, () => new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.86 }));
  const hairMat = getSharedMat('driver_hair', () => new THREE.MeshStandardMaterial({ color: '#171311', roughness: 0.72 }));

  const torso = new THREE.Mesh(
    getSharedGeo('driver_torso', () => new THREE.CapsuleGeometry(0.16, 0.26, 4, 10)),
    pheranMat,
  );
  torso.position.set(0, 0.36, 0);
  torso.scale.set(1.18, 1.0, 0.82);

  const neck = new THREE.Mesh(
    getSharedGeo('driver_neck', () => new THREE.CylinderGeometry(0.048, 0.058, 0.08, 8)),
    skinMat,
  );
  neck.position.set(0, 0.58, 0.01);

  const head = new THREE.Mesh(
    getSharedGeo('driver_head', () => createSculptedHeadGeometry(14, 10)),
    skinMat,
  );
  head.position.set(0, 0.7, 0.02);
  head.scale.setScalar(0.88);

  const hair = new THREE.Mesh(
    getSharedGeo('driver_hair_cap', () => new THREE.SphereGeometry(0.108, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    hairMat,
  );
  hair.position.set(0, 0.715, 0.01);

  const cap = new THREE.Mesh(
    getSharedGeo('driver_cap_geo', () => new THREE.CylinderGeometry(0.095, 0.112, 0.075, 12)),
    capMat,
  );
  cap.position.set(0, 0.77, 0.01);

  const armGeo = getSharedGeo('driver_arm', () => new THREE.CapsuleGeometry(0.044, 0.22, 4, 8));
  const armL = new THREE.Mesh(armGeo, pheranMat);
  armL.position.set(-0.16, 0.38, 0.16);
  armL.rotation.x = 0.65;
  const armR = new THREE.Mesh(armGeo, pheranMat);
  armR.position.set(0.16, 0.38, 0.16);
  armR.rotation.x = 0.65;

  g.add(torso, neck, head, hair, cap, armL, armR);
  return g;
}

function makeSeatedPassengerFigure(color: string, capKind: 'karakul' | 'shawl' | 'none'): THREE.Group {
  const g = new THREE.Group();
  const clothMat = getSharedMat(`pass_cloth_${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.86 }));
  const skinMat = getSharedMat('driver_skin', () => new THREE.MeshStandardMaterial({ color: '#d7aa8d', roughness: 0.58 }));
  const torso = new THREE.Mesh(
    getSharedGeo('pass_torso', () => new THREE.CapsuleGeometry(0.15, 0.24, 4, 10)),
    clothMat,
  );
  torso.position.set(0, 0.32, 0);
  torso.scale.set(1.15, 1.0, 0.8);
  const head = new THREE.Mesh(
    getSharedGeo('driver_head', () => createSculptedHeadGeometry(14, 10)),
    skinMat,
  );
  head.position.set(0, 0.62, 0.01);
  head.scale.setScalar(0.84);

  if (capKind === 'karakul') {
    const cap = new THREE.Mesh(
      getSharedGeo('pass_karakul', () => new THREE.CylinderGeometry(0.092, 0.108, 0.072, 10)),
      getSharedMat('pass_karakul_mat', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })),
    );
    cap.position.set(0, 0.69, 0.005);
    g.add(cap);
  } else if (capKind === 'shawl') {
    const shawlMat = getSharedMat('pass_shawl_mat', () => new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.86 }));
    const shawl = new THREE.Mesh(
      getSharedGeo('pass_shawl', () => new THREE.TorusGeometry(0.155, 0.036, 6, 14)),
      shawlMat,
    );
    shawl.rotation.x = Math.PI / 2;
    shawl.position.set(0, 0.48, 0);
    g.add(shawl);
  }
  g.add(torso, head);
  return g;
}

function makeExhaustSmokePuffs(parent: THREE.Group, pos: THREE.Vector3, textures?: ProceduralTextureSet): THREE.Mesh[] {
  const puffs: THREE.Mesh[] = [];
  const smokeGeo = getSharedGeo('exhaust_puff_geo', () => new THREE.SphereGeometry(0.13, 6, 5));
  for (let i = 0; i < 5; i++) {
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#64748b',
      map: textures?.smokeWisp ?? null,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const p = new THREE.Mesh(smokeGeo, smokeMat);
    p.position.copy(pos);
    p.scale.setScalar(0.7 + i * 0.35);
    p.position.y += i * 0.14;
    p.position.z -= i * 0.18;
    p.userData = { phase: i * 0.2, basePos: pos.clone() };
    parent.add(p);
    puffs.push(p);
  }
  return puffs;
}

function makeAppleCratesCargo(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#854d0e', roughness: 0.85 });
  const appleMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.25, metalness: 0.08 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 });

  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -2; iz <= 1; iz++) {
      const cx = ix * 0.65;
      const cz = iz * 0.72;

      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.66), woodMat);
      crate.position.set(cx, 0.17, cz);
      crate.castShadow = true;
      g.add(crate);

      for (let ax = -1; ax <= 1; ax++) {
        for (let az = -1; az <= 1; az++) {
          const apple = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), appleMat);
          apple.position.set(cx + ax * 0.16, 0.36, cz + az * 0.18);
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.035), leafMat);
          leaf.position.set(cx + ax * 0.16, 0.425, cz + az * 0.18);
          g.add(apple, leaf);
        }
      }
    }
  }

  const tarpMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.92 });
  const tarp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.2), tarpMat);
  tarp.position.set(0, 0.48, -0.9);
  g.add(tarp);
  return g;
}

function makeTimberLogsCargo(): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: '#543d2b', roughness: 0.94 });
  const ringMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.88 });
  const chainMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.85 });

  const logLen = 4.4;
  const logGeo = new THREE.CylinderGeometry(0.24, 0.24, logLen, 12);
  const ringGeo = new THREE.CylinderGeometry(0.22, 0.22, logLen + 0.02, 12);

  for (let i = -1; i <= 1; i++) {
    const log = new THREE.Mesh(logGeo, barkMat);
    log.rotation.x = Math.PI / 2;
    log.position.set(i * 0.52, 0.26, 0);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(i * 0.52, 0.26, 0);
    g.add(log, ring);
  }
  for (let i = -0.5; i <= 0.5; i += 1.0) {
    const log = new THREE.Mesh(logGeo, barkMat);
    log.rotation.x = Math.PI / 2;
    log.position.set(i * 0.52, 0.64, 0);
    g.add(log);
  }
  const topLog = new THREE.Mesh(logGeo, barkMat);
  topLog.rotation.x = Math.PI / 2;
  topLog.position.set(0, 1.02, 0);
  g.add(topLog);

  for (const sz of [-1.4, 0, 1.4]) {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 6, 16, Math.PI), chainMat);
    chain.rotation.y = Math.PI / 2;
    chain.position.set(0, 0.3, sz);
    g.add(chain);
  }
  return g;
}

function makeVegetablesAndCementCargo(): THREE.Group {
  const g = new THREE.Group();
  const burlapMat = new THREE.MeshStandardMaterial({ color: '#b48a58', roughness: 0.95 });
  const cementMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5 });

  for (let ix = -1; ix <= 1; ix += 2) {
    for (let iz = -2; iz <= 2; iz++) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.48, 8), burlapMat);
      sack.position.set(ix * 0.55, 0.24, iz * 0.55);
      sack.rotation.z = ix * 0.08;
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 8), strapMat);
      tie.rotation.x = Math.PI / 2;
      tie.position.set(ix * 0.55, 0.46, iz * 0.55);
      g.add(sack, tie);
    }
  }

  for (let layer = 0; layer < 3; layer++) {
    for (let iz = -1; iz <= 1; iz++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.72), cementMat);
      bag.position.set(0, 0.09 + layer * 0.17, iz * 0.78);
      g.add(bag);
    }
  }
  return g;
}

export function createVehicleVisual(
  kind: VehicleKind,
  paintHex: string | undefined,
  textures: ProceduralTextureSet,
): VehicleVisual {
  const spec = VEHICLE_SPECS[kind];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintHex ?? spec.defaultColor,
    roughness: kind === 'shikara' ? 0.48 : 0.18,
    metalness: kind === 'shikara' ? 0.08 : 0.62,
    clearcoat: kind === 'shikara' ? 0.3 : 1.0,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.35,
  });

  const trimMat = getSharedMat('veh_trim', () => new THREE.MeshStandardMaterial({ color: '#1a1e24', roughness: 0.62, metalness: 0.3 }));
  const chromeMat = getSharedMat('veh_chrome', () => new THREE.MeshStandardMaterial({ color: '#e5e9f0', roughness: 0.15, metalness: 0.95, envMapIntensity: 1.45 }));
  const tireMat = getSharedMat('veh_tire_tread', () =>
    new THREE.MeshStandardMaterial({
      color: '#17191d',
      bumpMap: textures.tireTread,
      bumpScale: 0.048,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const glassMat = getSharedMat('veh_glass', () =>
    new THREE.MeshPhysicalMaterial({
      color: '#93c5fd',
      roughness: 0.04,
      metalness: 0.16,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      envMapIntensity: 1.65,
    }),
  );
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffebb0', emissiveIntensity: 0.6, roughness: 0.14 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 0.55, roughness: 0.2 });
  const seatMat = getSharedMat('veh_seat', () => new THREE.MeshStandardMaterial({ color: '#3b322b', roughness: 0.88, metalness: 0.0 }));
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fff1c1',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const wheels: THREE.Object3D[] = [];
  const headlights: THREE.Mesh[] = [];
  const taillights: THREE.Mesh[] = [];
  const lightBeams: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const reverseLights: THREE.Mesh[] = [];
  const indicators = { left: [] as THREE.Mesh[], right: [] as THREE.Mesh[] };
  const windows: THREE.Mesh[] = [];
  const wipers: THREE.Object3D[] = [];
  const exhaustPuffs: THREE.Mesh[] = [];
  let exhaustPos: THREE.Vector3 | undefined;
  let driverFigure: THREE.Group | undefined;
  const passengers: THREE.Group[] = [];
  let passengerDoor: THREE.Object3D | undefined;
  let doors: { left?: THREE.Group; right?: THREE.Group } | undefined;
  let cargoGroup: THREE.Group | undefined;
  let vibrationMesh: THREE.Object3D | undefined;
  let steeringWheel: THREE.Object3D | undefined;
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;
  let mainRotor: THREE.Object3D | undefined;
  let tailRotor: THREE.Object3D | undefined;
  let propeller: THREE.Object3D | undefined;

  const isCommercial =
    kind === 'sumo' ||
    kind === 'auto' ||
    kind === 'kashmir_taxi' ||
    kind === 'bus' ||
    kind === 'truck' ||
    kind === 'tata_407' ||
    kind === 'tata_709' ||
    kind === 'ashok_leyland' ||
    kind === 'old_tata_bus' ||
    kind === 'ashok_leyland_bus';
  const plateNum = `JK 01 ${String.fromCharCode(65 + (kind.charCodeAt(0) % 18))}${String.fromCharCode(65 + (kind.length % 20))} ${1200 + ((kind.charCodeAt(0) * 137 + kind.length * 419) % 8600)}`;
  const plateMat = getJkPlateMaterial(plateNum, isCommercial);

  // Soft contact shadow directly under vehicle
  const shadow = new THREE.Mesh(
    getSharedGeo(`veh_shadow_${spec.width.toFixed(1)}_${spec.length.toFixed(1)}`, () => new THREE.PlaneGeometry(spec.width * 1.5, spec.length * 1.4)),
    getSharedMat('veh_shadow_mat', () => new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.62 })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  if (spec.domain === 'land') group.add(shadow);

  const addLights = (halfW: number, y: number, zFront: number, zBack: number) => {
    const vehHeadMat = headMat.clone();
    const vehTailMat = tailMat.clone();
    const vehBeamMat = beamMat.clone();
    const vehBrakeMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#dc2626', emissiveIntensity: 0.1, roughness: 0.2 });
    const vehRevMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#f8fafc', emissiveIntensity: 0.1, roughness: 0.2 });
    const vehIndLeftMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.25, roughness: 0.22 });
    const vehIndRightMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.25, roughness: 0.22 });

    const hlBezelGeo = getSharedGeo('hl_bezel_geo', () => new THREE.BoxGeometry(0.32, 0.2, 0.06));
    const hlBulbGeo = getSharedGeo('hl_bulb_geo', () => new THREE.BoxGeometry(0.24, 0.13, 0.05));
    const hlLensGeo = getSharedGeo('hl_lens_geo', () => new THREE.BoxGeometry(0.3, 0.18, 0.025));
    const beamConeGeo = getSharedGeo('hl_beam_cone', () => {
      const g = new THREE.ConeGeometry(1.8, 12.5, 10, 1, true);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const tlGeo = getSharedGeo('tl_box_geo', () => new THREE.BoxGeometry(0.3, 0.17, 0.09));
    const blGeo = getSharedGeo('bl_box_geo', () => new THREE.BoxGeometry(0.24, 0.12, 0.08));
    const rlGeo = getSharedGeo('rl_box_geo', () => new THREE.BoxGeometry(0.2, 0.1, 0.08));
    const indGeo = getSharedGeo('ind_box_geo', () => new THREE.BoxGeometry(0.11, 0.11, 0.08));

    for (const sx of [-1, 1]) {
      const bezel = new THREE.Mesh(hlBezelGeo, trimMat);
      bezel.position.set(sx * halfW, y, zFront - 0.015);
      const hl = new THREE.Mesh(hlBulbGeo, vehHeadMat);
      hl.position.set(sx * halfW, y, zFront + 0.01);
      const hlLens = new THREE.Mesh(hlLensGeo, glassMat);
      hlLens.position.set(sx * halfW, y, zFront + 0.032);
      group.add(bezel, hl, hlLens);
      headlights.push(hl);

      // Soft additive volumetric headlight cone (illuminates automatically at dusk/night)
      const cone = new THREE.Mesh(beamConeGeo, vehBeamMat);
      cone.position.set(sx * halfW, y - 0.18, zFront + 6.4);
      cone.renderOrder = 5;
      group.add(cone);
      lightBeams.push(cone);

      const tl = new THREE.Mesh(tlGeo, vehTailMat);
      tl.position.set(sx * halfW, y + 0.05, zBack);
      group.add(tl);
      taillights.push(tl);

      const bl = new THREE.Mesh(blGeo, vehBrakeMat);
      bl.position.set(sx * (halfW * 0.65), y + 0.05, zBack);
      group.add(bl);
      brakeLights.push(bl);

      const rl = new THREE.Mesh(rlGeo, vehRevMat);
      rl.position.set(sx * (halfW * 0.3), y - 0.06, zBack);
      group.add(rl);
      reverseLights.push(rl);

      // Amber turn indicator lenses at front & rear corners
      const indMat = sx < 0 ? vehIndLeftMat : vehIndRightMat;
      const indF = new THREE.Mesh(indGeo, indMat);
      indF.position.set(sx * (halfW + 0.2), y - 0.01, zFront - 0.01);
      const indB = new THREE.Mesh(indGeo, indMat);
      indB.position.set(sx * (halfW + 0.2), y + 0.05, zBack + 0.01);
      group.add(indF, indB);
      if (sx < 0) indicators.left.push(indF, indB);
      else indicators.right.push(indF, indB);
    }
    // Side wing mirrors for realistic vehicle silhouette with turn-signal strip
    if (spec.width >= 1.5) {
      const mirGeo = getSharedGeo('veh_mir_geo', () => new THREE.BoxGeometry(0.2, 0.13, 0.11));
      const mirIndGeo = getSharedGeo('veh_mir_ind_geo', () => new THREE.BoxGeometry(0.08, 0.032, 0.115));
      const plateGeo = getSharedGeo('veh_plate_geo', () => new THREE.BoxGeometry(0.52, 0.13, 0.04));
      for (const sx of [-1, 1]) {
        const mir = new THREE.Mesh(mirGeo, trimMat);
        mir.position.set(sx * (halfW + 0.34), y + 0.56, zFront - 1.05);
        const mirInd = new THREE.Mesh(mirIndGeo, sx < 0 ? vehIndLeftMat : vehIndRightMat);
        mirInd.position.set(sx * (halfW + 0.4), y + 0.55, zFront - 1.05);
        group.add(mir, mirInd);
      }
      const plateF = new THREE.Mesh(plateGeo, plateMat);
      plateF.position.set(0, y - 0.28, zFront + 0.04);
      const plateB = new THREE.Mesh(plateGeo, plateMat);
      plateB.position.set(0, y - 0.28, zBack - 0.04);
      group.add(plateF, plateB);
    }
  };

  if (
    kind === 'sumo' ||
    kind === 'police' ||
    kind === 'police_scorpio' ||
    kind === 'police_bolero'
  ) {
    const isPol = kind !== 'sumo';
    const isScorpio = kind === 'police_scorpio';
    const isBolero = kind === 'police_bolero';
    const chassisLen = isScorpio ? 4.55 : isBolero ? 4.2 : 4.4;
    const chassisW = isScorpio ? 1.96 : isBolero ? 1.84 : 1.88;
    const halfL = chassisLen * 0.5;
    const cabinH = isScorpio ? 1.86 : 1.78;

    const suvBodyGroup = new THREE.Group();
    const suvProfile: Array<[number, number]> = [
      [-halfL + 0.08, 0.44],
      [halfL - 0.12, 0.44],
      [halfL, 0.58],
      [halfL - 0.06, 1.12],
      [1.08, 1.18],
      [0.72, cabinH],
      [-halfL + 0.2, cabinH - 0.04],
      [-halfL, 1.12],
    ];
    const sculptedShell = new THREE.Mesh(
      makeSculptedSideBodyGeo(`suv_shell_${kind}`, suvProfile, chassisW, 0.045),
      bodyMat,
    );
    sculptedShell.castShadow = true;
    sculptedShell.receiveShadow = true;
    suvBodyGroup.add(sculptedShell);

    // Flared black wheel-arch fenders & side running step boards
    for (const sx of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 1.85), trimMat);
      board.position.set(sx * (chassisW * 0.5 + 0.02), 0.36, 0);
      suvBodyGroup.add(board);
      for (const wz of [1.38, -1.38]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 6, 14, Math.PI), trimMat);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(sx * (chassisW * 0.5), 0.44, wz);
        suvBodyGroup.add(arch);
      }
    }

    if (isPol) {
      const liveryMat = getPoliceLiveryMaterial('J&K POLICE');
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(chassisW + 0.04, 0.24, chassisLen * 0.92),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.35, metalness: 0.3 }),
      );
      stripe.position.set(0, 0.84, 0);
      const redLine = new THREE.Mesh(
        new THREE.BoxGeometry(chassisW + 0.05, 0.08, chassisLen * 0.92),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
      );
      redLine.position.set(0, 0.98, 0);
      suvBodyGroup.add(stripe, redLine);

      const decalGeo = new THREE.PlaneGeometry(1.75, 0.36);
      for (const sx of [-1, 1]) {
        const dec = new THREE.Mesh(decalGeo, liveryMat);
        dec.position.set(sx * (chassisW * 0.5 + 0.03), 0.84, -0.05);
        dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        suvBodyGroup.add(dec);
      }

      if (isScorpio || isBolero) {
        const bull = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.5, 0.12), trimMat);
        bull.position.set(0, 0.72, halfL + 0.12);
        suvBodyGroup.add(bull);
      }

      const barY = cabinH + 0.08;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 0.3), trimMat);
      bar.position.set(0, barY, 0.28);
      suvBodyGroup.add(bar);
      sirenRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.16, 0.25),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.9 }),
      );
      sirenRed.position.set(-0.34, barY + 0.02, 0.28);
      sirenBlue = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.16, 0.25),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 }),
      );
      sirenBlue.position.set(0.34, barY + 0.02, 0.28);
      suvBodyGroup.add(sirenRed, sirenBlue);
    } else {
      // Classic Kashmiri Sumo luggage rack on roof
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 2.2), chromeMat);
      rack.position.set(0, cabinH + 0.06, -0.55);
      suvBodyGroup.add(rack);
    }

    // Sloped front windshield, rear glass, and rear-quarter glass
    const wind = new THREE.Mesh(new THREE.BoxGeometry(chassisW - 0.24, 0.62, 0.07), glassMat);
    wind.position.set(0, 1.46, 0.94);
    wind.rotation.x = -0.42;
    const rearQuarter = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.02, 0.46, 1.5), glassMat);
    rearQuarter.position.set(0, 1.46, -1.05);
    const backWind = new THREE.Mesh(new THREE.BoxGeometry(chassisW - 0.34, 0.48, 0.06), glassMat);
    backWind.position.set(0, 1.44, -halfL + 0.08);
    backWind.rotation.x = 0.22;
    suvBodyGroup.add(wind, rearQuarter, backWind);

    // Chrome multi-slat front grille & sculpted front/rear bumpers
    const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.32, 0.06), trimMat);
    grilleBack.position.set(0, 0.86, halfL - 0.02);
    suvBodyGroup.add(grilleBack);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.032, 0.07), chromeMat);
      slat.position.set(0, 0.76 + (s + 2) * 0.055, halfL - 0.01);
      suvBodyGroup.add(slat);
    }
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.04, 0.22, 0.22), trimMat);
    frontBumper.position.set(0, 0.48, halfL + 0.04);
    const backBumper = frontBumper.clone();
    backBumper.position.z = -halfL - 0.04;
    suvBodyGroup.add(frontBumper, backBumper);

    const spare = makeWheel(0.38, 0.22, tireMat, chromeMat);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.04, -halfL - 0.12);
    suvBodyGroup.add(spare);

    for (const sx of [-0.42, 0.42]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.56, 0.52), seatMat);
      seat.position.set(sx, 1.12, 0.25);
      suvBodyGroup.add(seat);
    }
    steeringWheel = makeCockpitDash(suvBodyGroup, chassisW - 0.32, 1.16, 0.88);

    // Working opening front doors + sliding side windows
    doors = makeCarDoorsAndWindows(suvBodyGroup, bodyMat, glassMat, trimMat, chromeMat, windows, {
      halfW: chassisW * 0.5 + 0.01,
      hingeZ: 0.9,
      doorLen: 1.02,
      sillY: 0.52,
      beltH: 0.64,
      glassH: 0.54,
      pillarSlope: -0.34,
    });

    // Exhaust pipe, undercarriage rails, axles, differential & smoke puffs
    exhaustPos = new THREE.Vector3(0.68, 0.32, -halfL - 0.08);
    attachProceduralLandChassisDetails(group, {
      width: chassisW,
      length: chassisLen,
      frontAxleZ: 1.38,
      rearAxleZ: -1.38,
      wheelRadius: 0.42,
      exhaustPos,
      hasAntenna: true,
      antennaPos: [0, cabinH, -0.4],
    });
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = suvBodyGroup;
    group.add(suvBodyGroup);

    const wPos = [
      [-0.96, 0.42, 1.38], [0.96, 0.42, 1.38],
      [-0.96, 0.42, -1.38], [0.96, 0.42, -1.38],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.42, 0.28, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.68, 0.82, halfL + 0.01, -halfL - 0.01);
  } else if (kind === 'kashmir_taxi') {
    // Classic Vintage Black & Yellow-Top Srinagar City Taxi (Ambassador / Premier Heritage Silhouette)
    const len = 4.18;
    const wid = 1.72;
    const taxiBody = new THREE.Group();
    const yellowRoofMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const lowerProfile: Array<[number, number]> = [
      [-1.98, 0.42],
      [1.96, 0.42],
      [2.05, 0.62],
      [1.95, 1.06],
      [0.88, 1.12],
      [0.64, 1.14],
      [-1.35, 1.12],
      [-1.98, 0.96],
    ];
    const lowerBody = new THREE.Mesh(
      makeSculptedSideBodyGeo('taxi_lower_body', lowerProfile, wid, 0.045),
      bodyMat,
    );
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    taxiBody.add(lowerBody);

    // Rounded iconic yellow roof cap
    const roofProfile: Array<[number, number]> = [
      [-1.18, 1.1],
      [0.68, 1.1],
      [0.4, 1.56],
      [-0.78, 1.56],
    ];
    const yellowRoof = new THREE.Mesh(
      makeSculptedSideBodyGeo('taxi_roof_cap', roofProfile, wid - 0.16, 0.04),
      yellowRoofMat,
    );
    yellowRoof.castShadow = true;
    taxiBody.add(yellowRoof);

    // Classic yellow taxi waist band + illuminated "TAXI" roof sign
    const waistBand = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.03, 0.11, 3.65), yellowRoofMat);
    waistBand.position.set(0, 0.88, -0.02);
    const taxiTopSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.2),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.15 }),
    );
    taxiTopSign.position.set(0, 1.66, 0.12);
    const taxiText = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.12),
      getShopSignMaterial('TAXI · JK01', '#eab308', '#111827'),
    );
    taxiText.position.set(0, 1.66, 0.225);
    const taxiTextB = taxiText.clone();
    taxiTextB.position.z = 0.015;
    taxiTextB.rotation.y = Math.PI;
    taxiBody.add(waistBand, taxiTopSign, taxiText, taxiTextB);

    // Chrome bumpers, vertical grille louvers & curved front/rear windshields
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.08), chromeMat);
    grille.position.set(0, 0.78, 2.02);
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.1, 0.16, 0.2), chromeMat);
    fBumper.position.set(0, 0.44, 2.08);
    const bBumper = fBumper.clone();
    bBumper.position.z = -2.06;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.28, 0.48, 0.07), glassMat);
    wind.position.set(0, 1.32, 0.6);
    wind.rotation.x = -0.34;
    const backWind = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.32, 0.44, 0.06), glassMat);
    backWind.position.set(0, 1.32, -1.04);
    backWind.rotation.x = 0.48;
    taxiBody.add(grille, fBumper, bBumper, wind, backWind);

    // Opening front doors & sliding windows + seated taxi driver
    doors = makeCarDoorsAndWindows(taxiBody, bodyMat, glassMat, trimMat, chromeMat, windows, {
      halfW: wid * 0.5 + 0.01,
      hingeZ: 0.66,
      doorLen: 0.96,
      sillY: 0.48,
      beltH: 0.62,
      glassH: 0.44,
      pillarSlope: -0.3,
    });
    driverFigure = makeSeatedDriverFigure('#334155', '#0f172a');
    driverFigure.position.set(-0.36, 0.74, 0.06);
    taxiBody.add(driverFigure);
    steeringWheel = makeCockpitDash(taxiBody, wid - 0.28, 1.04, 0.58);

    exhaustPos = new THREE.Vector3(0.54, 0.28, -2.04);
    attachProceduralLandChassisDetails(group, {
      width: wid,
      length: len,
      frontAxleZ: 1.34,
      rearAxleZ: -1.3,
      wheelRadius: 0.35,
      exhaustPos,
      hasAntenna: false,
    });
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = taxiBody;
    group.add(taxiBody);

    [
      [-wid * 0.52, 0.35, 1.34], [wid * 0.52, 0.35, 1.34],
      [-wid * 0.52, 0.35, -1.3], [wid * 0.52, 0.35, -1.3],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.35, 0.22, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(wid * 0.34, 0.76, len * 0.49, -len * 0.49);
  } else if (kind === 'thar' || kind === 'police_thar') {
    const isPolThar = kind === 'police_thar';
    const tharProfile: Array<[number, number]> = [
      [-1.9, 0.52],
      [1.86, 0.52],
      [1.92, 0.78],
      [1.88, 1.24],
      [0.48, 1.32],
      [0.36, 1.22],
      [-1.88, 1.22],
    ];
    const body = new THREE.Mesh(
      makeSculptedSideBodyGeo('thar_sculpt_body', tharProfile, 1.72, 0.04),
      bodyMat,
    );
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const hardtopProfile: Array<[number, number]> = [
      [-1.72, 1.2],
      [0.32, 1.2],
      [0.14, 1.84],
      [-1.64, 1.84],
    ];
    const hardtop = new THREE.Mesh(
      makeSculptedSideBodyGeo('thar_sculpt_hardtop', hardtopProfile, 1.62, 0.035),
      trimMat,
    );
    hardtop.castShadow = true;
    group.add(hardtop);

    // Flared rugged wheel-arch fenders
    for (const sx of [-1, 1]) {
      for (const wz of [1.28, -1.28]) {
        const arch = new THREE.Mesh(
          getSharedGeo('thar_arch', () => new THREE.TorusGeometry(0.5, 0.085, 6, 14, Math.PI)),
          trimMat,
        );
        arch.rotation.y = Math.PI / 2;
        arch.position.set(sx * 0.89, 0.52, wz);
        group.add(arch);
      }
    }

    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.56, 0.07), glassMat);
    wind.position.set(0, 1.52, 0.36);
    wind.rotation.x = -0.22;
    group.add(wind);

    if (isPolThar) {
      const liveryMat = getPoliceLiveryMaterial('POLICE 4X4');
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.76, 0.2, 3.65),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.38 }),
      );
      stripe.position.set(0, 0.88, 0);
      group.add(stripe);
      for (const sx of [-1, 1]) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.32), liveryMat);
        dec.position.set(sx * 0.9, 0.88, -0.15);
        dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(dec);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.11, 0.26), trimMat);
      bar.position.set(0, 1.92, 0.02);
      sirenRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.15, 0.22),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.9 }),
      );
      sirenRed.position.set(-0.32, 1.94, 0.02);
      sirenBlue = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.15, 0.22),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 }),
      );
      sirenBlue.position.set(0.32, 1.94, 0.02);
      group.add(bar, sirenRed, sirenBlue);
    }

    // Iconic 7-slat Thar grille + side running boards + front/rear rugged bumpers
    const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.06), new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.9 }));
    grilleBack.position.set(0, 1.05, 1.92);
    group.add(grilleBack);
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.36, 0.075), trimMat);
      slat.position.set(i * 0.145, 1.05, 1.935);
      group.add(slat);
    }
    for (const sx of [-1, 1]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 1.75), trimMat);
      step.position.set(sx * 0.93, 0.48, 0.0);
      group.add(step);
    }
    const tBumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.24), trimMat);
    tBumperF.position.set(0, 0.58, 1.94);
    const tBumperB = tBumperF.clone();
    tBumperB.position.z = -1.94;
    group.add(tBumperF, tBumperB);

    const spare = makeWheel(0.45, 0.28, tireMat, chromeMat);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.15, -2.06);
    group.add(spare);

    // Opening off-road doors + sliding windows
    doors = makeCarDoorsAndWindows(group, bodyMat, glassMat, trimMat, chromeMat, windows, {
      halfW: 0.88,
      hingeZ: 0.46,
      doorLen: 0.94,
      sillY: 0.58,
      beltH: 0.62,
      glassH: 0.5,
      pillarSlope: -0.14,
    });
    exhaustPos = new THREE.Vector3(0.68, 0.36, -1.96);
    attachProceduralLandChassisDetails(group, {
      width: 1.84,
      length: 3.88,
      frontAxleZ: 1.28,
      rearAxleZ: -1.28,
      wheelRadius: 0.48,
      exhaustPos,
      hasAntenna: true,
      antennaPos: [0.52, 1.72, 0.42],
    });
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = body;

    steeringWheel = makeCockpitDash(group, 1.46, 1.22, 0.62);

    [
      [-0.95, 0.48, 1.28], [0.95, 0.48, 1.28],
      [-0.95, 0.48, -1.28], [0.95, 0.48, -1.28],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.48, 0.34, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.56, 1.04, 1.93, -1.93);
  } else if (kind === 'police_gypsy') {
    // Classic high-altitude J&K Police Gypsy with sculpted chassis + open roll-cage canopy
    const gypsyProfile: Array<[number, number]> = [
      [-1.88, 0.42],
      [1.84, 0.42],
      [1.9, 0.68],
      [1.84, 1.04],
      [0.64, 1.08],
      [0.52, 0.98],
      [-1.86, 0.98],
    ];
    const body = new THREE.Mesh(
      makeSculptedSideBodyGeo('gypsy_sculpt_body', gypsyProfile, 1.6, 0.035),
      bodyMat,
    );
    body.castShadow = true;
    group.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.16, 3.66), new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.38 }));
    stripe.position.set(0, 0.74, 0);
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 3.66), new THREE.MeshStandardMaterial({ color: '#dc2626' }));
    redStripe.position.set(0, 0.85, 0);
    group.add(stripe, redStripe);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 0.07), glassMat);
    wind.position.set(0, 1.28, 0.58);
    wind.rotation.x = -0.18;
    group.add(wind);
    // White roll cage + canvas canopy top
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 2.25), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }));
    topCap.position.set(0, 1.66, -0.58);
    topCap.castShadow = true;
    group.add(topCap);
    for (const sx of [-0.72, 0.72]) {
      for (const sz of [0.46, -1.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), trimMat);
        post.position.set(sx, 1.32, sz);
        group.add(post);
      }
    }
    const liveryMat = getPoliceLiveryMaterial('JK POLICE GYPSY');
    for (const sx of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), liveryMat);
      dec.position.set(sx * 0.83, 0.74, -0.1);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(dec);
    }
    sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.9 }));
    sirenRed.position.set(-0.28, 1.78, 0.18);
    sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 }));
    sirenBlue.position.set(0.28, 1.78, 0.18);
    group.add(sirenRed, sirenBlue);
    const spare = makeWheel(0.36, 0.22, tireMat, chromeMat);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 0.96, -1.96);
    group.add(spare);
    steeringWheel = makeCockpitDash(group, 1.36, 1.08, 0.56);
    [
      [-0.84, 0.39, 1.24], [0.84, 0.39, 1.24],
      [-0.84, 0.39, -1.24], [0.84, 0.39, -1.24],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.39, 0.24, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.56, 0.82, 1.92, -1.92);
  } else if (kind === 'police_van') {
    // Rapid-response J&K Police Emergency Van
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.82, 5.25), bodyMat);
    box.position.set(0, 1.42, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.28, 5.18), new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.35 }));
    stripe.position.set(0, 1.05, 0);
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(2.17, 0.1, 5.18), new THREE.MeshStandardMaterial({ color: '#dc2626' }));
    redStripe.position.set(0, 1.26, 0);
    group.add(stripe, redStripe);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.72, 0.08), glassMat);
    wind.position.set(0, 1.72, 2.63);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 3.8), glassMat);
    sideGlass.position.set(0, 1.76, -0.2);
    group.add(wind, sideGlass);
    const liveryMat = getPoliceLiveryMaterial('EMERGENCY · 112');
    for (const sx of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.42), liveryMat);
      dec.position.set(sx * 1.1, 1.05, -0.1);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(dec);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.32), trimMat);
    bar.position.set(0, 2.4, 1.65);
    sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.28), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.0 }));
    sirenRed.position.set(-0.42, 2.42, 1.65);
    sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.28), new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 }));
    sirenBlue.position.set(0.42, 2.42, 1.65);
    group.add(bar, sirenRed, sirenBlue);
    steeringWheel = makeCockpitDash(group, 1.78, 1.32, 2.02);
    [
      [-1.08, 0.44, 1.65], [1.08, 0.44, 1.65],
      [-1.08, 0.44, -1.65], [1.08, 0.44, -1.65],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.44, 0.28, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.76, 0.88, 2.64, -2.64);
  } else if (kind === 'bus') {
    // Authentic JKSRTC Srinagar-Gulmarg passenger bus
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.15, 8.4), bodyMat);
    lowerBody.position.set(0, 1.05, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    group.add(lowerBody);

    const creamMat = new THREE.MeshStandardMaterial({ color: '#f1ede4', roughness: 0.35, metalness: 0.18 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4, metalness: 0.25 });
    const upperCabin = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.45, 8.32), creamMat);
    upperCabin.position.set(0, 2.32, 0);
    upperCabin.castShadow = true;
    group.add(upperCabin);

    const beltStripe = new THREE.Mesh(new THREE.BoxGeometry(2.51, 0.22, 8.42), stripeMat);
    beltStripe.position.set(0, 1.56, 0);
    group.add(beltStripe);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.18, 8.36), creamMat);
    roof.position.set(0, 3.1, 0);
    group.add(roof);

    // Roof luggage carrier
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 4.8), chromeMat);
    rack.position.set(0, 3.28, -0.5);
    group.add(rack);

    // Wide panoramic windshield & passenger side windows
    const frontWind = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.1, 0.08), glassMat);
    frontWind.position.set(0, 2.28, 4.18);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.92, 7.2), glassMat);
    sideGlass.position.set(0, 2.34, -0.15);
    group.add(frontWind, sideGlass);

    // Destination LED sign: SRINAGAR - GULMARG
    const destMat = getShopSignMaterial('SRINAGAR · GULMARG', '#0f172a', '#fbbf24');
    const destSign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.34), destMat);
    destSign.position.set(0, 2.92, 4.21);
    group.add(destSign);

    const bBumperF = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.26, 0.24), trimMat);
    bBumperF.position.set(0, 0.56, 4.24);
    const bBumperB = bBumperF.clone();
    bBumperB.position.z = -4.24;
    group.add(bBumperF, bBumperB);

    steeringWheel = makeCockpitDash(group, 2.1, 1.85, 3.72);
    // Pivoted front passenger boarding door on left curb side
    const busDoorPivot = new THREE.Group();
    busDoorPivot.position.set(-1.25, 0.56, 3.45);
    const busDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.92), bodyMat);
    busDoorPanel.position.set(0, 1.08, -0.46);
    const busDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.05, 0.72), glassMat);
    busDoorGlass.position.set(0, 1.5, -0.46);
    busDoorPivot.add(busDoorPanel, busDoorGlass);
    group.add(busDoorPivot);
    passengerDoor = busDoorPivot;

    exhaustPos = new THREE.Vector3(0.95, 0.45, -4.22);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = lowerBody;

    const wPos = [
      [-1.24, 0.52, 2.65], [1.24, 0.52, 2.65],
      [-1.24, 0.52, -2.2], [1.24, 0.52, -2.2],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.52, 0.32, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.88, 0.94, 4.24, -4.24);
  } else if (kind === 'truck') {
    // Classic Kashmiri mountain cargo truck (painted cab + slatted timber bed + tarpaulin)
    const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#7c4d2b', roughness: 0.86 });
    const tarpMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.92, metalness: 0.02 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 7.6), trimMat);
    chassis.position.set(0, 0.72, 0);
    group.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.98, 2.25), bodyMat);
    cab.position.set(0, 1.86, 2.55);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.6), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 }));
    crown.position.set(0, 2.98, 3.35);
    const goodsSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.05, 0.32),
      getShopSignMaterial('J&K CARRIER', '#7f1d1d', '#fef08a'),
    );
    goodsSign.position.set(0, 2.98, 3.66);
    group.add(crown, goodsSign);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.85, 0.08), glassMat);
    wind.position.set(0, 2.18, 3.68);
    group.add(wind);

    const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.45, 5.15), woodMat);
    cargoBed.position.set(0, 1.65, -1.25);
    cargoBed.castShadow = true;
    cargoBed.receiveShadow = true;
    group.add(cargoBed);

    const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.92, 5.12), tarpMat);
    tarp.position.set(0, 2.75, -1.25);
    tarp.castShadow = true;
    group.add(tarp);

    const tBumperF = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.28, 0.26), chromeMat);
    tBumperF.position.set(0, 0.64, 3.74);
    const tBumperB = tBumperF.clone();
    tBumperB.position.z = -3.86;
    group.add(tBumperF, tBumperB);

    steeringWheel = makeCockpitDash(group, 1.98, 1.82, 3.22);
    doors = makeCarDoorsAndWindows(group, bodyMat, glassMat, trimMat, chromeMat, windows, {
      halfW: 1.21,
      hingeZ: 3.38,
      doorLen: 1.05,
      sillY: 0.92,
      beltH: 0.92,
      glassH: 0.72,
      pillarSlope: -0.05,
    });
    exhaustPos = new THREE.Vector3(0.95, 0.48, -3.75);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = cab;

    const wPos = [
      [-1.2, 0.52, 2.48], [1.2, 0.52, 2.48],
      [-1.2, 0.52, -1.85], [1.2, 0.52, -1.85],
      [-1.2, 0.52, -3.0], [1.2, 0.52, -3.0],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.52, 0.34, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.84, 1.0, 3.76, -3.88);
  } else if (kind === 'school_bus') {
    // Classic Yellow Kashmiri School Bus
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.38, 8.0), bodyMat);
    body.position.set(0, 1.66, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const blackStripe = new THREE.Mesh(new THREE.BoxGeometry(2.47, 0.22, 8.04), trimMat);
    blackStripe.position.set(0, 1.48, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.16, 7.92), new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.45 }));
    roof.position.set(0, 2.9, 0);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.96, 0.08), glassMat);
    wind.position.set(0, 2.18, 4.01);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.8, 6.7), glassMat);
    sideGlass.position.set(0, 2.18, -0.15);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.34),
      getShopSignMaterial('SCHOOL BUS', '#0f172a', '#facc15'),
    );
    signBoard.position.set(0, 2.74, 4.03);
    group.add(blackStripe, roof, wind, sideGlass, signBoard);
    for (const sx of [-1, 1]) {
      const sideSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 0.36),
        getShopSignMaterial('KASHMIR SCHOOL BUS', '#0f172a', '#facc15'),
      );
      sideSign.position.set(sx * 1.24, 1.48, 0);
      sideSign.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sideSign);
    }
    const sBumperF = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.24, 0.22), trimMat);
    sBumperF.position.set(0, 0.56, 4.06);
    const sBumperB = sBumperF.clone();
    sBumperB.position.z = -4.06;
    group.add(sBumperF, sBumperB);
    steeringWheel = makeCockpitDash(group, 2.02, 1.82, 3.55);
    const sDoorPivot = new THREE.Group();
    sDoorPivot.position.set(-1.22, 0.54, 3.32);
    const sDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.88), bodyMat);
    sDoorPanel.position.set(0, 1.05, -0.44);
    const sDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.68), glassMat);
    sDoorGlass.position.set(0, 1.46, -0.44);
    sDoorPivot.add(sDoorPanel, sDoorGlass);
    group.add(sDoorPivot);
    passengerDoor = sDoorPivot;
    exhaustPos = new THREE.Vector3(0.92, 0.44, -4.02);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = body;
    [
      [-1.2, 0.5, 2.55], [1.2, 0.5, 2.55],
      [-1.2, 0.5, -2.15], [1.2, 0.5, -2.15],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.5, 0.3, tireMat, trimMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.84, 0.9, 4.04, -4.04);
  } else if (kind === 'news_van') {
    // Kashmiri Television OB Broadcast Van with satellite uplink dish & mast
    const newsBody = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.78, 5.15), bodyMat);
    newsBody.position.set(0, 1.38, 0);
    newsBody.castShadow = true;
    newsBody.receiveShadow = true;
    group.add(newsBody);

    const redStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.12, 0.24, 5.1),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
    );
    redStripe.position.set(0, 1.02, 0);
    const navyStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.11, 0.14, 5.1),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.4 }),
    );
    navyStripe.position.set(0, 1.24, 0);
    group.add(redStripe, navyStripe);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.08), glassMat);
    wind.position.set(0, 1.68, 2.58);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.54, 1.25), glassMat);
    sideGlass.position.set(0, 1.72, 1.55);
    group.add(wind, sideGlass);

    const sideBanner = getShopSignMaterial('KASHMIR LIVE · HD NEWS', '#991b1b', '#ffffff');
    for (const sx of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.44), sideBanner);
      dec.position.set(sx * 1.07, 1.52, -0.55);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(dec);
    }
    const frontBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.24),
      getShopSignMaterial('PRESS · OB VAN', '#0f172a', '#f8fafc'),
    );
    frontBanner.position.set(0, 2.15, 2.59);
    group.add(frontBanner);

    // Rooftop satellite uplink dish & mast antenna
    const dishBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 12), trimMat);
    dishBase.position.set(0, 2.37, -0.8);
    const dishBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.35, side: THREE.DoubleSide }),
    );
    dishBowl.position.set(0, 2.75, -0.85);
    dishBowl.rotation.x = 0.65;
    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.46, 8), chromeMat);
    feedHorn.position.set(0, 2.95, -0.62);
    feedHorn.rotation.x = -0.35;
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.45, 8), chromeMat);
    mastPole.position.set(0.62, 2.98, -1.75);
    const strobeBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 1.5 }),
    );
    strobeBeacon.position.set(0, 2.36, 1.65);
    group.add(dishBase, dishBowl, feedHorn, mastPole, strobeBeacon);

    steeringWheel = makeCockpitDash(group, 1.76, 1.28, 1.98);
    [
      [-1.06, 0.44, 1.62], [1.06, 0.44, 1.62],
      [-1.06, 0.44, -1.62], [1.06, 0.44, -1.62],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.44, 0.28, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.74, 0.86, 2.6, -2.6);
  } else if (kind === 'army_truck') {
    // Olive Drab 6x6 Army Stallion Transport Truck
    const oliveMat = new THREE.MeshStandardMaterial({ color: paintHex ?? '#4b5b3b', roughness: 0.78, metalness: 0.18 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: '#39462d', roughness: 0.92 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.4, 7.2), trimMat);
    chassis.position.set(0, 0.74, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.86, 2.2), oliveMat);
    cab.position.set(0, 1.82, 2.35);
    cab.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.76, 0.08), glassMat);
    wind.position.set(0, 2.15, 3.46);
    const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.1, 4.8), oliveMat);
    cargoBed.position.set(0, 1.5, -1.25);
    cargoBed.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.18, 4.75), canvasMat);
    canopy.position.set(0, 2.52, -1.25);
    canopy.castShadow = true;
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.34),
      getShopSignMaterial('GARRISON TRANSPORT', '#27311f', '#fde68a'),
    );
    signBoard.position.set(0, 2.55, 3.48);
    group.add(chassis, cab, wind, cargoBed, canopy, signBoard);
    steeringWheel = makeCockpitDash(group, 1.95, 1.78, 2.95);
    [
      [-1.18, 0.52, 2.35], [1.18, 0.52, 2.35],
      [-1.18, 0.52, -1.65], [1.18, 0.52, -1.65],
      [-1.18, 0.52, -2.85], [1.18, 0.52, -2.85],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.52, 0.34, tireMat, oliveMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.84, 0.98, 3.5, -3.65);
  } else if (kind === 'army_jeep') {
    // Army 4x4 Patrol Jeep
    const oliveMat = new THREE.MeshStandardMaterial({ color: paintHex ?? '#465438', roughness: 0.72, metalness: 0.16 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.68, 3.92), oliveMat);
    body.position.set(0, 0.84, 0);
    body.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 2.3), new THREE.MeshStandardMaterial({ color: '#333f28', roughness: 0.9 }));
    canopy.position.set(0, 1.72, -0.58);
    canopy.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 0.08), glassMat);
    wind.position.set(0, 1.42, 0.68);
    wind.rotation.x = -0.14;
    group.add(body, canopy, wind);
    for (const sx of [-0.78, 0.78]) {
      for (const sz of [0.52, -1.64]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.76, 6), trimMat);
        post.position.set(sx, 1.38, sz);
        group.add(post);
      }
    }
    const jerry = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.16), new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.8 }));
    jerry.position.set(-0.52, 0.95, -2.02);
    const spare = makeWheel(0.38, 0.22, tireMat, oliveMat);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0.25, 0.98, -2.04);
    group.add(jerry, spare);
    steeringWheel = makeCockpitDash(group, 1.45, 1.15, 0.62);
    [
      [-0.9, 0.44, 1.25], [0.9, 0.44, 1.25],
      [-0.9, 0.44, -1.25], [0.9, 0.44, -1.25],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.44, 0.28, tireMat, oliveMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.58, 0.92, 1.98, -1.98);
  } else if (kind === 'construction_truck') {
    // Yellow Construction Tipper Truck loaded with valley gravel/sand
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 7.0), trimMat);
    chassis.position.set(0, 0.72, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.95, 2.1), bodyMat);
    cab.position.set(0, 1.84, 2.35);
    cab.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.82, 0.08), glassMat);
    wind.position.set(0, 2.15, 3.42);
    const tipper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.32, 4.45), new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.48, metalness: 0.35 }));
    tipper.position.set(0, 1.62, -1.15);
    tipper.castShadow = true;
    const sandLoad = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 4), new THREE.MeshStandardMaterial({ color: '#c2a678', roughness: 0.96 }));
    sandLoad.rotation.y = Math.PI / 4;
    sandLoad.scale.set(1, 1, 1.65);
    sandLoad.position.set(0, 2.35, -1.15);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 1.5 }),
    );
    beacon.position.set(0, 2.92, 2.35);
    group.add(chassis, cab, wind, tipper, sandLoad, beacon);
    steeringWheel = makeCockpitDash(group, 1.95, 1.82, 2.95);
    [
      [-1.18, 0.52, 2.32], [1.18, 0.52, 2.32],
      [-1.18, 0.52, -1.55], [1.18, 0.52, -1.55],
      [-1.18, 0.52, -2.72], [1.18, 0.52, -2.72],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.52, 0.34, tireMat, trimMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.84, 0.98, 3.45, -3.45);
  } else if (kind === 'construction_loader') {
    // Yellow Articulated Wheel Loader with Front Steel Bucket
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.85, 3.4), bodyMat);
    chassis.position.set(0, 1.05, -0.35);
    chassis.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.28, 1.48), bodyMat);
    cab.position.set(0, 2.05, -0.2);
    cab.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.95, 1.38), glassMat);
    wind.position.set(0, 2.08, -0.18);
    const armMat = trimMat;
    for (const sx of [-0.72, 0.72]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 1.85), armMat);
      arm.position.set(sx, 1.12, 1.35);
      arm.rotation.x = 0.25;
      group.add(arm);
    }
    const bucket = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 0.92), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.65 }));
    bucket.position.set(0, 0.75, 2.25);
    bucket.rotation.x = -0.18;
    bucket.castShadow = true;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 1.5 }),
    );
    beacon.position.set(0, 2.8, -0.2);
    group.add(chassis, cab, wind, bucket, beacon);
    steeringWheel = makeCockpitDash(group, 1.2, 1.72, 0.32);
    [
      [-1.08, 0.58, 0.88], [1.08, 0.58, 0.88],
      [-1.08, 0.58, -1.25], [1.08, 0.58, -1.25],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.58, 0.38, tireMat, bodyMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.62, 1.35, 1.38, -2.05);
  } else if (kind === 'alto' || kind === 'wagonr') {
    const isWagon = kind === 'wagonr';
    const len = isWagon ? 3.66 : 3.52;
    const wid = isWagon ? 1.64 : 1.56;
    const halfL = len * 0.5;
    const roofY = isWagon ? 1.68 : 1.44;
    const carBody = new THREE.Group();

    const profilePts: Array<[number, number]> = isWagon
      ? [
          [-halfL + 0.08, 0.34],
          [halfL - 0.1, 0.34],
          [halfL, 0.48],
          [halfL - 0.06, 0.9],
          [1.08, 0.96],
          [0.64, roofY],
          [-halfL + 0.14, roofY - 0.04],
          [-halfL, 0.92],
        ]
      : [
          [-halfL + 0.08, 0.34],
          [halfL - 0.1, 0.34],
          [halfL, 0.46],
          [halfL - 0.08, 0.84],
          [0.95, 0.92],
          [0.36, roofY],
          [-halfL + 0.38, roofY - 0.03],
          [-halfL, 0.88],
        ];
    const shell = new THREE.Mesh(
      makeSculptedSideBodyGeo(`hatch_${kind}`, profilePts, wid, 0.04),
      bodyMat,
    );
    shell.castShadow = true;
    shell.receiveShadow = true;
    carBody.add(shell);

    // Chrome front grille & aerodynamic bumper air dam
    const grille = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.56, 0.18, 0.07), trimMat);
    grille.position.set(0, 0.64, halfL - 0.02);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.52, 0.035, 0.08), chromeMat);
    grilleBar.position.set(0, 0.68, halfL - 0.01);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.24, roofY - 0.98, 0.06), glassMat);
    wind.position.set(0, 0.94 + (roofY - 0.94) * 0.46, isWagon ? 0.86 : 0.66);
    wind.rotation.x = isWagon ? -0.44 : -0.68;
    const backWind = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.28, roofY - 1.0, 0.06), glassMat);
    backWind.position.set(0, 0.94 + (roofY - 0.94) * 0.46, -halfL + 0.16);
    backWind.rotation.x = isWagon ? 0.2 : 0.52;
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.04, 0.18, 0.18), trimMat);
    bumperF.position.set(0, 0.4, halfL + 0.02);
    const bumperB = bumperF.clone();
    bumperB.position.z = -halfL - 0.02;
    carBody.add(grille, grilleBar, wind, backWind, bumperF, bumperB);

    // Opening front doors & sliding windows + driver
    doors = makeCarDoorsAndWindows(carBody, bodyMat, glassMat, trimMat, chromeMat, windows, {
      halfW: wid * 0.5 + 0.01,
      hingeZ: 0.72,
      doorLen: 0.9,
      sillY: 0.42,
      beltH: 0.52,
      glassH: roofY - 1.0,
      pillarSlope: isWagon ? -0.3 : -0.42,
    });
    driverFigure = makeSeatedDriverFigure('#1e293b', '#0f172a');
    driverFigure.position.set(-0.34, 0.66, 0.04);
    carBody.add(driverFigure);
    steeringWheel = makeCockpitDash(carBody, wid - 0.26, 0.94, 0.65);

    exhaustPos = new THREE.Vector3(0.46, 0.24, -halfL - 0.05);
    attachProceduralLandChassisDetails(group, {
      width: wid,
      length: len,
      frontAxleZ: len * 0.34,
      rearAxleZ: -len * 0.34,
      wheelRadius: 0.34,
      exhaustPos,
      hasAntenna: true,
      antennaPos: [0, roofY, 0.15],
    });
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = carBody;
    group.add(carBody);

    [
      [-wid * 0.52, 0.34, len * 0.34], [wid * 0.52, 0.34, len * 0.34],
      [-wid * 0.52, 0.34, -len * 0.34], [wid * 0.52, 0.34, -len * 0.34],
    ].forEach(([x, y, z]) => {
      const w = makeWheel(0.34, 0.22, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(wid * 0.34, 0.66, halfL + 0.01, -halfL - 0.01);
  } else if (kind === 'auto') {
    const built = buildProceduralAutoRickshaw(bodyMat, trimMat, chromeMat, glassMat, seatMat);
    wipers.push(built.wiper);
    steeringWheel = built.steeringBar;
    headlights.push(built.headlightMesh);

    exhaustPos = new THREE.Vector3(-0.42, 0.28, -1.24);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = built.autoGroup;
    group.add(built.autoGroup);

    const fw = makeWheel(0.26, 0.16, tireMat, chromeMat);
    fw.position.set(0, 0.26, 1.12);
    const bl = makeWheel(0.26, 0.16, tireMat, chromeMat);
    bl.position.set(-0.62, 0.26, -0.82);
    const br = makeWheel(0.26, 0.16, tireMat, chromeMat);
    br.position.set(0.62, 0.26, -0.82);
    group.add(fw, bl, br);
    wheels.push(fw, bl, br);

    addLights(0.48, 0.58, 1.38, -1.24);
  } else if (kind === 'bike' || kind === 'scooter') {
    const isScooter = kind === 'scooter';
    const built = buildProceduralTwoWheeler(isScooter, bodyMat, trimMat, chromeMat, glassMat, seatMat);
    steeringWheel = built.steeringBar;
    headlights.push(built.headlightMesh);
    taillights.push(built.taillightMesh);
    exhaustPos = built.exhaustPos;
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));
    vibrationMesh = built.bodyGroup;
    group.add(built.bodyGroup);

    const rW = isScooter ? 0.24 : 0.34;
    const fw = makeWheel(rW, isScooter ? 0.12 : 0.11, tireMat, chromeMat);
    fw.position.set(0, rW, isScooter ? 0.72 : 0.84);
    const bw = makeWheel(rW, isScooter ? 0.13 : 0.14, tireMat, chromeMat);
    bw.position.set(0, rW, isScooter ? -0.68 : -0.78);
    group.add(fw, bw);
    wheels.push(fw, bw);
  } else if (kind === 'shikara') {
    const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.75, metalness: 0.05 });
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, 2.8);
    hullShape.quadraticCurveTo(0.85, 1.2, 0.8, -1.6);
    hullShape.quadraticCurveTo(0.65, -2.5, 0, -2.85);
    hullShape.quadraticCurveTo(-0.65, -2.5, -0.8, -1.6);
    hullShape.quadraticCurveTo(-0.85, 1.2, 0, 2.8);

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.52, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 2 });
    hullGeo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, woodMat);
    hull.position.y = 0.42;
    hull.castShadow = true;
    group.add(hull);

    // Ornate carved canopy roof
    const canopyMat = new THREE.MeshStandardMaterial({ color: paintHex ?? '#8c2d2d', roughness: 0.72, metalness: 0.04 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.4, metalness: 0.65 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 2.45), canopyMat);
    canopy.position.set(0, 1.56, 0.08);
    canopy.castShadow = true;
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 2.49), goldMat);
    fringe.position.set(0, 1.48, 0.08);
    group.add(canopy, fringe);

    for (const sx of [-0.62, 0.62]) {
      for (const sz of [-0.95, 0.08, 1.1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), goldMat);
        pole.position.set(sx, 0.96, sz);
        group.add(pole);
      }
    }

    // Crimson cushioned deck bed
    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.24, 1.8),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.9 }),
    );
    cushion.position.set(0, 0.46, 0.18);
    group.add(cushion);

    // Hanging bow lantern
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.0 }),
    );
    lantern.position.set(0, 1.38, 1.25);
    group.add(lantern);
    headlights.push(lantern);
  } else if (kind === 'speedboat') {
    const woodDeckMat = getSharedMat('pv_boat_teak', () =>
      new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#a16207', roughness: 0.62, metalness: 0.06 }),
    );
    const built = buildProceduralSpeedboat(bodyMat, chromeMat, glassMat, seatMat, woodDeckMat);
    group.add(built.hullGroup);
    propeller = built.propeller;
    steeringWheel = built.steeringWheel;
    headlights.push(built.headlightMesh);
  } else if (kind === 'helicopter') {
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.38, 3.4), bodyMat);
    fuse.position.set(0, 1.42, 0.15);
    fuse.castShadow = true;
    group.add(fuse);

    const noseGlass = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), glassMat);
    noseGlass.scale.set(0.98, 0.78, 1.05);
    noseGlass.position.set(0, 1.36, 1.72);
    group.add(noseGlass);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 3.8), bodyMat);
    boom.position.set(0, 1.56, -3.2);
    boom.castShadow = true;
    group.add(boom);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.68), bodyMat);
    fin.position.set(0, 1.98, -4.92);
    group.add(fin);

    // Landing skids
    for (const sx of [-1.02, 1.02]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.1, 8), trimMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.12, 0.25);
      const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.92, 6), trimMat);
      strutF.position.set(sx * 0.82, 0.55, 0.9);
      strutF.rotation.z = sx > 0 ? 0.35 : -0.35;
      const strutB = strutF.clone();
      strutB.position.z = -0.65;
      group.add(skid, strutF, strutB);
    }

    // Main rotor
    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.38, 0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.42, 10), trimMat);
    mainRotor.add(mast);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.05, 0.24), trimMat);
      blade.position.y = 0.2;
      blade.rotation.y = (i * Math.PI) / 2;
      blade.castShadow = true;
      mainRotor.add(blade);
    }
    group.add(mainRotor);

    // Tail rotor
    tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 2.02, -4.95);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.32, 0.14), trimMat);
    const tb2 = tb.clone();
    tb2.rotation.x = Math.PI / 2;
    tailRotor.add(tb, tb2);
    group.add(tailRotor);

    steeringWheel = makeCockpitDash(group, 1.5, 1.26, 1.48);
  } else if (kind === 'tata_407') {
    // Iconic Vintage Tata 407 Light Commercial Vehicle (Apple Hauler)
    const cabW = 2.08;
    const cabH = 1.72;
    const cabL = 1.95;
    const cabY = 1.48;
    const cabZ = 1.35;

    // Main steel cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), bodyMat);
    cab.position.set(0, cabY, cabZ);
    cab.castShadow = true;
    cab.receiveShadow = true;

    // Curved snub-nose engine hood with classic Tata grille
    const hood = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.88, 0.72, 0.95), bodyMat);
    hood.position.set(0, 0.98, cabZ + cabL * 0.5 + 0.38);
    hood.castShadow = true;

    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(cabW * 0.78, 0.32, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
    );
    grille.position.set(0, 0.96, cabZ + cabL * 0.5 + 0.88);
    const tataLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 12), chromeMat);
    tataLogo.rotation.x = Math.PI / 2;
    tataLogo.position.set(0, 0.98, cabZ + cabL * 0.5 + 0.93);
    group.add(cab, hood, grille, tataLogo);

    // Split windscreen with rubber center bead & wipers
    const windL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 0.06), glassMat);
    windL.position.set(-0.46, cabY + 0.32, cabZ + cabL * 0.5 + 0.02);
    windL.rotation.x = -0.12;
    const windR = windL.clone();
    windR.position.x = 0.46;
    const wiperL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.35, 0.04), trimMat);
    wiperL.position.set(-0.46, cabY + 0.22, cabZ + cabL * 0.5 + 0.06);
    wiperL.rotation.z = 0.25;
    const wiperR = wiperL.clone();
    wiperR.position.x = 0.46;
    group.add(windL, windR, wiperL, wiperR);
    windows.push(windL, windR);
    wipers.push(wiperL, wiperR);

    // Weathered timber slatted cargo body with Sopore apples banner
    const bedW = 2.12;
    const bedL = 3.35;
    const bedPlatform = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.28, bedL), trimMat);
    bedPlatform.position.set(0, 0.82, -1.05);
    const bedWallMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#0369a1', roughness: 0.85 });
    const sideGates = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.04, 0.88, bedL), bedWallMat);
    sideGates.position.set(0, 1.25, -1.05);
    sideGates.castShadow = true;
    group.add(bedPlatform, sideGates);

    // Side painted apple banner boards
    const appleBannerMat = getIndianTruckArtMaterial('apples');
    for (const sx of [-1, 1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.38), appleBannerMat);
      banner.position.set(sx * (bedW * 0.5 + 0.03), 1.25, -1.05);
      banner.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(banner);
    }

    // Rear tailgate with painted safety chevrons & number plate
    const tailgate = new THREE.Mesh(new THREE.PlaneGeometry(bedW * 0.92, 0.45), getIndianTruckArtMaterial('chevrons'));
    tailgate.position.set(0, 1.15, -1.05 - bedL * 0.5 - 0.02);
    tailgate.rotation.y = Math.PI;
    group.add(tailgate);

    // Cargo load: crates of fresh red Kashmiri apples
    cargoGroup = makeAppleCratesCargo(textures);
    cargoGroup.position.set(0, 0.96, -1.05);
    group.add(cargoGroup);

    // Heavy vertical diesel exhaust pipe with puffing smoke
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.35, 8), trimMat);
    exhaustPipe.position.set(0.92, 1.82, 0.32);
    const exhaustCap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.25, 8), chromeMat);
    exhaustCap.position.set(0.92, 2.52, 0.26);
    exhaustCap.rotation.x = -0.45;
    group.add(exhaustPipe, exhaustCap);
    exhaustPos = new THREE.Vector3(0.92, 2.62, 0.22);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));

    // Seated Kashmiri truck driver
    driverFigure = makeSeatedDriverFigure('#0284c7', '#1e293b');
    driverFigure.position.set(-0.48, 1.05, 1.3);
    group.add(driverFigure);

    steeringWheel = makeCockpitDash(group, 1.76, 1.32, 1.78);

    // Heavy-duty weathered commercial wheels
    const wPos = [
      [-1.02, 0.46, 1.65], [1.02, 0.46, 1.65],
      [-1.02, 0.46, -1.45], [1.02, 0.46, -1.45],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.46, 0.28, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.72, 0.88, 2.68, -2.75);
  } else if (kind === 'tata_709') {
    // Old Tata 709 Flatbed Heavy Mountain Cargo Truck
    const cabW = 2.28;
    const cabH = 1.85;
    const cabL = 2.1;
    const cabY = 1.62;
    const cabZ = 1.95;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), bodyMat);
    cab.position.set(0, cabY, cabZ);
    cab.castShadow = true;
    cab.receiveShadow = true;

    // High painted wooden visor crown with "MAA KA AASHIRWAD"
    const crown = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.06, 0.42, 0.52), getIndianTruckArtMaterial('crown', 'KASHMIR GOODS EXPRESS'));
    crown.position.set(0, cabY + cabH * 0.5 + 0.2, cabZ + 0.82);
    group.add(cab, crown);

    // Split windshield & wipers
    const wind = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.26, 0.72, 0.06), glassMat);
    wind.position.set(0, cabY + 0.35, cabZ + cabL * 0.5 + 0.02);
    const wiper1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.38, 0.04), trimMat);
    wiper1.position.set(-0.48, cabY + 0.22, cabZ + cabL * 0.5 + 0.06);
    wiper1.rotation.z = 0.22;
    const wiper2 = wiper1.clone();
    wiper2.position.x = 0.48;
    group.add(wind, wiper1, wiper2);
    windows.push(wind);
    wipers.push(wiper1, wiper2);

    // Flatbed cargo platform with drop-down wooden side gates
    const bedW = 2.38;
    const bedL = 4.45;
    const bedMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#78350f', roughness: 0.88 });
    const bedPlatform = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.32, bedL), trimMat);
    bedPlatform.position.set(0, 0.86, -1.15);
    const bedSides = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.04, 0.92, bedL), bedMat);
    bedSides.position.set(0, 1.32, -1.15);
    bedSides.castShadow = true;
    group.add(bedPlatform, bedSides);

    // Heavy mountain cargo: pine timber logs + burlap sacks + cement
    const logs = makeTimberLogsCargo();
    logs.position.set(0, 1.05, -1.15);
    const sacks = makeVegetablesAndCementCargo();
    sacks.position.set(0, 1.05, -1.95);
    cargoGroup = new THREE.Group();
    cargoGroup.add(logs, sacks);
    group.add(cargoGroup);

    // Hanging nimbu-mirchi lucky charm under front bumper
    const talisman = new THREE.Group();
    const lemon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: '#facc15' }));
    talisman.add(lemon);
    for (let c = 0; c < 5; c++) {
      const chilli = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 5), new THREE.MeshStandardMaterial({ color: '#16a34a' }));
      chilli.position.set((c - 2) * 0.03, -0.07, 0);
      chilli.rotation.x = Math.PI;
      talisman.add(chilli);
    }
    talisman.position.set(0, 0.45, cabZ + cabL * 0.5 + 0.15);
    group.add(talisman);

    // Rear tailgate with truck permit & chevrons
    const tailgate = new THREE.Mesh(new THREE.PlaneGeometry(bedW * 0.94, 0.52), getIndianTruckArtMaterial('permit'));
    tailgate.position.set(0, 1.25, -1.15 - bedL * 0.5 - 0.02);
    tailgate.rotation.y = Math.PI;
    group.add(tailgate);

    // Underbody diesel exhaust stack
    exhaustPos = new THREE.Vector3(1.1, 0.46, -2.75);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));

    // Seated driver figure & dash
    driverFigure = makeSeatedDriverFigure('#ea580c', '#334155');
    driverFigure.position.set(-0.55, 1.25, 1.85);
    group.add(driverFigure);
    steeringWheel = makeCockpitDash(group, 1.95, 1.55, 2.65);

    // 6 heavy wheels with dual rear tires
    const wPos = [
      [-1.14, 0.5, 2.15], [1.14, 0.5, 2.15],
      [-1.16, 0.5, -1.45], [1.16, 0.5, -1.45],
      [-1.16, 0.5, -2.55], [1.16, 0.5, -2.55],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.5, 0.32, tireMat, trimMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.82, 0.95, 3.12, -3.42);
  } else if (kind === 'ashok_leyland') {
    // Legendary 10-Wheeler Ashok Leyland Comet Heavy Mountain Cargo Carrier
    const cabW = 2.45;
    const cabH = 1.92;
    const cabL = 2.15;
    const cabY = 1.82;
    const cabZ = 2.05;

    // Curved Leyland Comet front bonnet
    const hood = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.92, 0.95, 1.55), bodyMat);
    hood.position.set(0, 1.24, cabZ + cabL * 0.5 + 0.68);
    hood.castShadow = true;

    // Cast Leyland emblem & chrome horizontal louvre radiator grille
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(cabW * 0.82, 0.62, 0.08),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65 }),
    );
    grille.position.set(0, 1.24, cabZ + cabL * 0.5 + 1.48);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 14), chromeMat);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 1.32, cabZ + cabL * 0.5 + 1.54);
    group.add(hood, grille, emblem);

    // Cab body
    const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), bodyMat);
    cab.position.set(0, cabY, cabZ);
    cab.castShadow = true;
    cab.receiveShadow = true;

    // High painted cab visor crown & rooftop luggage gallery
    const crownMat = getIndianTruckArtMaterial('crown', 'J&K MOUNTAIN KING');
    const crown = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.08, 0.48, 0.68), crownMat);
    crown.position.set(0, cabY + cabH * 0.5 + 0.24, cabZ + 0.85);
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.88, 0.24, 1.2), chromeMat);
    roofRack.position.set(0, cabY + cabH * 0.5 + 0.55, cabZ);
    const spareRoof = makeWheel(0.48, 0.28, tireMat, chromeMat);
    spareRoof.rotation.x = Math.PI / 2;
    spareRoof.position.set(0, cabY + cabH * 0.5 + 0.72, cabZ);
    group.add(cab, crown, roofRack, spareRoof);

    // Split windscreen with wipers
    const wind = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.25, 0.82, 0.08), glassMat);
    wind.position.set(0, cabY + 0.38, cabZ + cabL * 0.5 + 0.04);
    const wiper1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), chromeMat);
    wiper1.position.set(-0.52, cabY + 0.25, cabZ + cabL * 0.5 + 0.08);
    wiper1.rotation.z = 0.25;
    const wiper2 = wiper1.clone();
    wiper2.position.x = 0.52;
    group.add(wind, wiper1, wiper2);
    windows.push(wind);
    wipers.push(wiper1, wiper2);

    // High slatted timber cargo body with authentic Indian Truck Art
    const bedW = 2.55;
    const bedL = 5.6;
    const bedPlatform = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.36, bedL), trimMat);
    bedPlatform.position.set(0, 0.92, -1.45);
    const bedSides = new THREE.Mesh(
      new THREE.BoxGeometry(bedW + 0.04, 1.65, bedL),
      new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#991b1b', roughness: 0.86 }),
    );
    bedSides.position.set(0, 1.78, -1.45);
    bedSides.castShadow = true;
    group.add(bedPlatform, bedSides);

    // Side truck art banners: "ALL INDIA GOODS PERMIT"
    const permitMat = getIndianTruckArtMaterial('permit');
    for (const sx of [-1, 1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.65), permitMat);
      banner.position.set(sx * (bedW * 0.5 + 0.03), 1.78, -1.45);
      banner.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(banner);
    }

    // Iconic Rear Tailgate: "HORN OK PLEASE" & "DEKHO MAGAR PYAAR SE"
    const hornOkMat = getIndianTruckArtMaterial('horn_ok');
    const hornOkBoard = new THREE.Mesh(new THREE.PlaneGeometry(bedW * 0.94, 0.68), hornOkMat);
    hornOkBoard.position.set(0, 2.05, -1.45 - bedL * 0.5 - 0.02);
    hornOkBoard.rotation.y = Math.PI;
    const dekhoMat = getIndianTruckArtMaterial('dekho');
    const dekhoBoard = new THREE.Mesh(new THREE.PlaneGeometry(bedW * 0.94, 0.52), dekhoMat);
    dekhoBoard.position.set(0, 1.35, -1.45 - bedL * 0.5 - 0.02);
    dekhoBoard.rotation.y = Math.PI;
    group.add(hornOkBoard, dekhoBoard);

    // Cargo load inside
    cargoGroup = makeTimberLogsCargo();
    cargoGroup.position.set(0, 1.15, -1.45);
    group.add(cargoGroup);

    // Vertical chrome exhaust stack with perforated heat guard
    const exhaustStack = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.2, 10), chromeMat);
    exhaustStack.position.set(-1.18, 2.75, 0.55);
    const heatGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.2, 10, 1, true), trimMat);
    heatGuard.position.set(-1.18, 2.25, 0.55);
    group.add(exhaustStack, heatGuard);
    exhaustPos = new THREE.Vector3(-1.18, 3.88, 0.55);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));

    // Seated driver figure & dashboard
    driverFigure = makeSeatedDriverFigure('#b91c1c', '#15803d');
    driverFigure.position.set(-0.68, 1.65, 1.65);
    group.add(driverFigure);
    steeringWheel = makeCockpitDash(group, 2.15, 1.78, 2.85);

    // 10 Heavy wheels across 3 axles (Front steer + Tandem dual rear)
    const wPos = [
      [-1.24, 0.54, 2.65], [1.24, 0.54, 2.65],
      [-1.24, 0.54, -1.55], [1.24, 0.54, -1.55],
      [-1.24, 0.54, -2.75], [1.24, 0.54, -2.75],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.54, 0.36, tireMat, trimMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.88, 1.05, 3.92, -4.28);
  } else if (kind === 'old_tata_bus') {
    // Vintage 1980s Tata 1210 Bonnet Valley Route Bus
    const busW = 2.55;
    const busH = 2.15;
    const busL = 7.4;
    const busY = 1.95;
    const busZ = -0.45;

    // Curved front bonnet hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.95, 1.75), bodyMat);
    hood.position.set(0, 1.18, 3.15);
    hood.castShadow = true;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.65, 0.08), chromeMat);
    grille.position.set(0, 1.18, 4.04);
    group.add(hood, grille);

    // Passenger cabin body (heritage green & cream)
    const cabinMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.45 });
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(busW, 0.92, busL), bodyMat);
    lowerBody.position.set(0, 1.25, busZ);
    lowerBody.castShadow = true;
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(busW - 0.08, busH - 0.85, busL), cabinMat);
    upperBody.position.set(0, 2.28, busZ);
    upperBody.castShadow = true;
    const waistStripe = new THREE.Mesh(
      new THREE.BoxGeometry(busW + 0.04, 0.16, busL + 0.04),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
    );
    waistStripe.position.set(0, 1.68, busZ);
    group.add(lowerBody, upperBody, waistStripe);

    // Split front windshield with dual wipers
    const frontWind = new THREE.Mesh(new THREE.BoxGeometry(busW - 0.35, 0.85, 0.08), glassMat);
    frontWind.position.set(0, 2.25, 2.32);
    frontWind.rotation.x = -0.15;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(busW + 0.02, 0.68, busL - 1.2), glassMat);
    sideGlass.position.set(0, 2.28, busZ - 0.2);
    group.add(frontWind, sideGlass);
    windows.push(frontWind, sideGlass);

    // Route board on top of windshield: "SRINAGAR ⇌ GULMARG"
    const routeBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.32), getIndianTruckArtMaterial('bus_route', 'SRINAGAR ⇌ GULMARG'));
    routeBoard.position.set(0, 2.85, 2.28);
    group.add(routeBoard);

    // Side coach livery: "JKSRTC · VALLEY COACH"
    const sideLivery = getIndianTruckArtMaterial('bus_jksrtc');
    for (const sx of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.42), sideLivery);
      dec.position.set(sx * (busW * 0.5 + 0.03), 1.25, busZ);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(dec);
    }

    // Rooftop luggage carrier with travel trunks, bedding & kangri baskets
    const rackMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.8 });
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(busW * 0.86, 0.35, 5.2), rackMat);
    roofRack.position.set(0, 3.12, busZ - 0.5);
    group.add(roofRack);

    // Trunks & kangri baskets on roof
    const trunkColors = ['#991b1b', '#1e40af', '#475569', '#ca8a04'];
    for (let i = 0; i < 4; i++) {
      const trunk = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.32, 0.52),
        new THREE.MeshStandardMaterial({ color: trunkColors[i % trunkColors.length], roughness: 0.5, metalness: 0.4 }),
      );
      trunk.position.set((i % 2 === 0 ? -0.42 : 0.42), 3.32, busZ - 1.6 + i * 0.85);
      group.add(trunk);
    }
    const kangri = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.95 }),
    );
    kangri.position.set(0, 3.35, busZ + 1.2);
    group.add(kangri);

    // Rear access ladder
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.85, 0.08), chromeMat);
    ladder.position.set(0.95, 2.1, busZ - busL * 0.5 - 0.04);
    group.add(ladder);

    // Interior driver and passengers
    driverFigure = makeSeatedDriverFigure('#15803d', '#1e293b');
    driverFigure.position.set(-0.68, 1.45, 1.65);
    group.add(driverFigure);

    const passengerColors = ['#991b1b', '#1e3a8a', '#3f6212', '#78350f'];
    for (let p = 0; p < 4; p++) {
      const pass = makeSeatedPassengerFigure(passengerColors[p], p % 2 === 0 ? 'karakul' : 'shawl');
      pass.position.set((p % 2 === 0 ? 0.65 : -0.65), 1.45, busZ + 0.8 - p * 0.95);
      group.add(pass);
      passengers.push(pass);
    }

    steeringWheel = makeCockpitDash(group, 2.1, 1.65, 2.1);
    const oldTataDoor = new THREE.Group();
    oldTataDoor.position.set(-1.28, 0.78, 2.18);
    const otPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.95, 0.86), bodyMat);
    otPanel.position.set(0, 0.98, -0.43);
    const otGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.66), glassMat);
    otGlass.position.set(0, 1.42, -0.43);
    oldTataDoor.add(otPanel, otGlass);
    group.add(oldTataDoor);
    passengerDoor = oldTataDoor;
    vibrationMesh = lowerBody;

    // Exhaust pipe at rear
    exhaustPos = new THREE.Vector3(0.92, 0.45, busZ - busL * 0.5 - 0.1);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));

    // Wheels: 6 wheels
    const wPos = [
      [-1.24, 0.52, 2.55], [1.24, 0.52, 2.55],
      [-1.24, 0.52, -2.15], [1.24, 0.52, -2.15],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.52, 0.32, tireMat, chromeMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.84, 0.98, 4.08, busZ - busL * 0.5 - 0.04);
  } else if (kind === 'ashok_leyland_bus') {
    // Vintage Ashok Leyland Viking Passenger Route Bus
    const busW = 2.6;
    const busH = 2.25;
    const busL = 8.8;
    const busY = 2.05;
    const busZ = -0.25;

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(busW, 1.05, busL), bodyMat);
    lowerBody.position.set(0, 1.28, busZ);
    lowerBody.castShadow = true;
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(busW - 0.08, busH - 0.8, busL), whiteMat);
    upperBody.position.set(0, 2.38, busZ);
    upperBody.castShadow = true;
    const waistStripe = new THREE.Mesh(
      new THREE.BoxGeometry(busW + 0.04, 0.18, busL + 0.04),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.4 }),
    );
    waistStripe.position.set(0, 1.76, busZ);
    group.add(lowerBody, upperBody, waistStripe);

    // Split dual front windshield with dual wipers
    const frontWind = new THREE.Mesh(new THREE.BoxGeometry(busW - 0.28, 0.95, 0.08), glassMat);
    frontWind.position.set(0, 2.32, busZ + busL * 0.5 + 0.02);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(busW + 0.02, 0.72, busL - 1.2), glassMat);
    sideGlass.position.set(0, 2.38, busZ - 0.2);
    group.add(frontWind, sideGlass);
    windows.push(frontWind, sideGlass);

    // Front illuminated route board
    const routeBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.34), getIndianTruckArtMaterial('bus_route', 'SRINAGAR ⇌ GULMARG'));
    routeBoard.position.set(0, 2.95, busZ + busL * 0.5 + 0.06);
    group.add(routeBoard);

    // Side coach livery: "JKSRTC · VALLEY COACH"
    const sideLivery = getIndianTruckArtMaterial('bus_jksrtc');
    for (const sx of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.44), sideLivery);
      dec.position.set(sx * (busW * 0.5 + 0.03), 1.28, busZ);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(dec);
    }

    // Roof luggage cage
    const rackMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.7 });
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(busW * 0.88, 0.35, 5.8), rackMat);
    roofRack.position.set(0, 3.25, busZ - 0.4);
    group.add(roofRack);

    // Interior driver & seated passengers
    driverFigure = makeSeatedDriverFigure('#d97706', '#1e293b');
    driverFigure.position.set(-0.72, 1.55, busZ + busL * 0.5 - 1.15);
    group.add(driverFigure);

    const passengerColors = ['#b91c1c', '#0369a1', '#15803d', '#6d28d9'];
    for (let p = 0; p < 4; p++) {
      const pass = makeSeatedPassengerFigure(passengerColors[p], p % 2 === 0 ? 'karakul' : 'shawl');
      pass.position.set((p % 2 === 0 ? 0.7 : -0.7), 1.55, busZ + 1.2 - p * 1.1);
      group.add(pass);
      passengers.push(pass);
    }

    steeringWheel = makeCockpitDash(group, 2.2, 1.75, busZ + busL * 0.5 - 0.85);
    const ashokDoor = new THREE.Group();
    ashokDoor.position.set(-1.31, 0.76, busZ + busL * 0.5 - 0.65);
    const akPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.02, 0.9), bodyMat);
    akPanel.position.set(0, 1.0, -0.45);
    const akGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.7), glassMat);
    akGlass.position.set(0, 1.48, -0.45);
    ashokDoor.add(akPanel, akGlass);
    group.add(ashokDoor);
    passengerDoor = ashokDoor;
    vibrationMesh = lowerBody;

    // Exhaust pipe with smoke puffs
    exhaustPos = new THREE.Vector3(0.96, 0.48, busZ - busL * 0.5 - 0.1);
    exhaustPuffs.push(...makeExhaustSmokePuffs(group, exhaustPos, textures));

    // Wheels: 6 wheels
    const wPos = [
      [-1.26, 0.54, busZ + 2.65], [1.26, 0.54, busZ + 2.65],
      [-1.26, 0.54, busZ - 2.45], [1.26, 0.54, busZ - 2.45],
    ];
    wPos.forEach(([x, y, z]) => {
      const w = makeWheel(0.54, 0.34, tireMat, trimMat);
      w.position.set(x, y, z);
      group.add(w);
      wheels.push(w);
    });
    addLights(0.88, 1.02, busZ + busL * 0.5 + 0.04, busZ - busL * 0.5 - 0.04);
  }

  return {
    group,
    bodyMat,
    wheels,
    headlights,
    taillights,
    lightBeams,
    sirenRed,
    sirenBlue,
    mainRotor,
    tailRotor,
    propeller,
    steeringWheel,
    windows,
    brakeLights,
    reverseLights,
    indicators,
    wipers,
    exhaustPuffs,
    exhaustPos,
    driverFigure,
    passengers,
    passengerDoor,
    doors,
    cargoGroup,
    vibrationMesh,
  };
}

const plateMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getJkPlateMaterial(text: string, commercial: boolean): THREE.MeshStandardMaterial {
  const key = `${text}_${commercial ? 'c' : 'p'}`;
  const hit = plateMatCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = commercial ? '#facc15' : '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(5, 5, 22, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 16, 48);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(text, 140, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.1 });
  plateMatCache.set(key, mat);
  return mat;
}

const liveryMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getPoliceLiveryMaterial(label: string): THREE.MeshStandardMaterial {
  const hit = liveryMatCache.get(label);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 82, 512, 14);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 62);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.15 });
  liveryMatCache.set(label, mat);
  return mat;
}

const signMatCache = new Map<string, THREE.MeshStandardMaterial>();
export function getShopSignMaterial(label: string, bgHex = '#1f3644', textHex = '#f5e1a4'): THREE.MeshStandardMaterial {
  const key = `${label}_${bgHex}_${textHex}`;
  const hit = signMatCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = textHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = textHex;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.08 });
  signMatCache.set(key, mat);
  return mat;
}

// Kashmiri traditional timber-lattice or brick masonry building with pitched tin roof
export function createKashmiriHouse(
  w: number,
  h: number,
  d: number,
  textures: ProceduralTextureSet,
  wallMat: THREE.MeshStandardMaterial,
  roofColor = '#4d5d56',
  options?: { shopfront?: boolean; waterTank?: boolean; awningTint?: string; signText?: string },
): THREE.Group {
  const g = new THREE.Group();
  const unitBox = getUnitBoxGeo();
  const baseMat = getSharedMat('house_base', () => new THREE.MeshStandardMaterial({ color: '#6b645c', roughness: 0.94, metalness: 0.02 }));
  const dampMat = getSharedMat('house_damp', () => new THREE.MeshStandardMaterial({ color: '#45403b', roughness: 0.96 }));
  const trimStoneMat = getSharedMat('house_trim', () => new THREE.MeshStandardMaterial({ color: '#b4a591', roughness: 0.85 }));
  const woodMat = getSharedMat('house_wood', () => new THREE.MeshStandardMaterial({ color: '#4b2f1c', roughness: 0.82 }));
  const darkWoodMat = getSharedMat('house_darkwood', () => new THREE.MeshStandardMaterial({ color: '#2f1d12', roughness: 0.78 }));
  const shopGlassMat = getSharedMat('house_glass', () =>
    new THREE.MeshPhysicalMaterial({
      color: '#cbd5e1',
      map: textures.windowReflect,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
    }),
  );
  const shutterMat = getSharedMat('house_shutter', () => new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.58, metalness: 0.55 }));

  // Dressed stone foundation plinth & damp-course trim
  const base = new THREE.Mesh(unitBox, baseMat);
  base.scale.set(w + 0.42, 0.95, d + 0.42);
  base.position.y = 0.475;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const plinthLip = new THREE.Mesh(unitBox, dampMat);
  plinthLip.scale.set(w + 0.52, 0.16, d + 0.52);
  plinthLip.position.y = 0.98;
  g.add(plinthLip);

  // Main facade block
  const main = new THREE.Mesh(unitBox, wallMat);
  main.scale.set(w, h, d);
  main.position.y = 1.0 + h * 0.5;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  // Corner timber/stone quoins & horizontal string courses
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const quoin = new THREE.Mesh(unitBox, darkWoodMat);
      quoin.scale.set(0.32, h, 0.32);
      quoin.position.set(sx * (w * 0.5 - 0.04), 1.0 + h * 0.5, sz * (d * 0.5 - 0.04));
      g.add(quoin);
    }
  }
  const midCourse = new THREE.Mesh(unitBox, trimStoneMat);
  midCourse.scale.set(w + 0.24, 0.24, d + 0.24);
  midCourse.position.y = 1.0 + h * 0.44;
  g.add(midCourse);

  const topFrieze = new THREE.Mesh(unitBox, darkWoodMat);
  topFrieze.scale.set(w + 0.32, 0.32, d + 0.32);
  topFrieze.position.y = 1.0 + h - 0.12;
  g.add(topFrieze);

  // Ground-floor commercial shop bays with awnings & steel shutters
  if (options?.shopfront) {
    const bays = Math.max(2, Math.floor(w / 4.2));
    const bayW = (w - 1.2) / bays;
    const awningTint = options.awningTint ?? '#d6c8b6';
    const awningMat = getSharedMat(`awning_${awningTint}`, () =>
      new THREE.MeshStandardMaterial({
        map: textures.shopAwning,
        color: awningTint,
        roughness: 0.85,
      }),
    );
    for (let i = 0; i < bays; i++) {
      const bx = -w * 0.5 + 0.6 + bayW * (i + 0.5);
      const recess = new THREE.Mesh(unitBox, shopGlassMat);
      recess.scale.set(bayW * 0.78, 2.55, 0.18);
      recess.position.set(bx, 2.32, d * 0.5 + 0.04);
      g.add(recess);

      const shutterBox = new THREE.Mesh(unitBox, shutterMat);
      shutterBox.scale.set(bayW * 0.84, 0.38, 0.28);
      shutterBox.position.set(bx, 3.68, d * 0.5 + 0.12);
      g.add(shutterBox);

      const mullion = new THREE.Mesh(unitBox, darkWoodMat);
      mullion.scale.set(0.1, 2.55, 0.22);
      mullion.position.set(bx, 2.32, d * 0.5 + 0.08);
      g.add(mullion);
    }
    const signMat = options.signText
      ? getShopSignMaterial(options.signText, options.awningTint ? '#1c3342' : '#3b2419', '#f6e1a2')
      : getSharedMat(`plain_sign_${options.awningTint ? 'b' : 'a'}`, () =>
          new THREE.MeshStandardMaterial({ color: options.awningTint ? '#1f3644' : '#3b2419', roughness: 0.6 }),
        );
    const signboard = new THREE.Mesh(unitBox, signMat);
    signboard.scale.set(w * 0.9, 0.72, 0.22);
    signboard.position.set(0, 4.18, d * 0.5 + 0.14);
    g.add(signboard);

    const awning = new THREE.Mesh(unitBox, awningMat);
    awning.scale.set(w * 0.92, 0.09, 1.55);
    awning.position.set(0, 3.55, d * 0.5 + 0.75);
    awning.rotation.x = 0.26;
    awning.castShadow = true;
    g.add(awning);
  } else {
    // Ground-floor paneled deodar entrance door & stone stoop
    const door = new THREE.Mesh(unitBox, darkWoodMat);
    door.scale.set(1.45, 2.35, 0.18);
    door.position.set(0, 2.18, d * 0.5 + 0.04);
    const doorFrame = new THREE.Mesh(unitBox, trimStoneMat);
    doorFrame.scale.set(1.75, 2.55, 0.24);
    doorFrame.position.set(0, 2.24, d * 0.5 + 0.01);
    const step = new THREE.Mesh(unitBox, baseMat);
    step.scale.set(2.2, 0.36, 0.9);
    step.position.set(0, 0.18, d * 0.5 + 0.52);
    g.add(doorFrame, door, step);
  }

  // Carved projecting Kashmiri dub wooden balcony with vertical balusters & corbels
  const balcW = Math.min(w * 0.68, w - 1.4);
  const balcY = 1.0 + h * 0.52;
  const balcFloor = new THREE.Mesh(unitBox, darkWoodMat);
  balcFloor.scale.set(balcW, 0.18, 1.32);
  balcFloor.position.set(0, balcY - 0.55, d * 0.5 + 0.62);
  balcFloor.castShadow = true;
  g.add(balcFloor);

  const railTop = new THREE.Mesh(unitBox, woodMat);
  railTop.scale.set(balcW, 0.1, 0.14);
  railTop.position.set(0, balcY + 0.36, d * 0.5 + 1.2);
  g.add(railTop);

  const spindleCount = Math.max(4, Math.floor(balcW / 0.55));
  for (let i = 0; i <= spindleCount; i++) {
    const sx = -balcW * 0.46 + (i / spindleCount) * balcW * 0.92;
    const spindle = new THREE.Mesh(unitBox, woodMat);
    spindle.scale.set(0.08, 0.85, 0.08);
    spindle.position.set(sx, balcY - 0.08, d * 0.5 + 1.2);
    g.add(spindle);
  }

  // Support brackets (corbels) under balcony
  for (const bx of [-balcW * 0.38, 0, balcW * 0.38]) {
    const corbel = new THREE.Mesh(unitBox, darkWoodMat);
    corbel.scale.set(0.22, 0.6, 0.95);
    corbel.position.set(bx, balcY - 0.88, d * 0.5 + 0.42);
    corbel.rotation.x = 0.35;
    g.add(corbel);
  }

  // Balcony upper posts & sloped wooden rain hood
  const postGeo = getSharedGeo('house_post', () => new THREE.CylinderGeometry(0.075, 0.085, 2.2, 6));
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, darkWoodMat);
    post.position.set(sx * (balcW * 0.47), balcY + 0.55, d * 0.5 + 1.18);
    g.add(post);
  }
  const hood = new THREE.Mesh(unitBox, darkWoodMat);
  hood.scale.set(balcW + 0.5, 0.16, 1.6);
  hood.position.set(0, balcY + 1.72, d * 0.5 + 0.72);
  hood.rotation.x = 0.18;
  g.add(hood);

  // Steep overhanging pitched CGI tin roof with soffit eaves & ridge cap
  const roofMat = getSharedMat(`roof_${roofColor}`, () =>
    new THREE.MeshStandardMaterial({
      color: roofColor,
      map: textures.tinRoof,
      bumpMap: textures.roofBump,
      bumpScale: 0.11,
      roughness: 0.46,
      metalness: 0.44,
    }),
  );
  const roofH = Math.min(4.9, Math.max(2.6, Math.min(w, d) * 0.42));
  const eaves = new THREE.Mesh(unitBox, darkWoodMat);
  eaves.scale.set(w + 1.25, 0.24, d + 1.25);
  eaves.position.y = 1.0 + h + 0.08;
  eaves.castShadow = true;
  g.add(eaves);

  const roofRadius = Math.max(w, d) * 0.83;
  const roof = new THREE.Mesh(getUnitCone4Geo(), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(roofRadius * ((w + 0.9) / Math.max(w, d)), roofH, roofRadius * ((d + 0.9) / Math.max(w, d)));
  roof.position.y = 1.0 + h + roofH * 0.5 + 0.12;
  roof.castShadow = true;
  g.add(roof);

  // Brick chimney with dressed stone cap
  const chim = new THREE.Mesh(unitBox, baseMat);
  chim.scale.set(0.76, 2.3, 0.76);
  chim.position.set(w * 0.26, 1.0 + h + roofH * 0.58, -d * 0.2);
  const chimCap = new THREE.Mesh(unitBox, trimStoneMat);
  chimCap.scale.set(0.98, 0.18, 0.98);
  chimCap.position.set(w * 0.26, 1.0 + h + roofH * 0.58 + 1.2, -d * 0.2);
  g.add(chim, chimCap);

  // Optional rooftop water tank (authentic Srinagar skyline detail)
  if (options?.waterTank) {
    const tankMat = getSharedMat('house_tank_mat', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.52, metalness: 0.12 }));
    const tank = new THREE.Mesh(getSharedGeo('house_tank_geo', () => new THREE.CylinderGeometry(0.58, 0.58, 1.05, 14)), tankMat);
    tank.position.set(-w * 0.26, 1.0 + h + roofH * 0.38, -d * 0.24);
    g.add(tank);
  }

  return g;
}

// Lal Chowk Ghanta Ghar Clock Tower centerpiece (photorealistic dressed sandstone & live 3D clock hands)
export function createGhantaGhar(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#8f867a',
    map: textures.weatheredConcrete,
    bumpMap: textures.weatheredConcreteBump,
    bumpScale: 0.1,
    roughness: 0.9,
    metalness: 0.04,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#d4c3ab',
    map: textures.weatheredConcrete,
    bumpMap: textures.weatheredConcreteBump,
    bumpScale: 0.08,
    roughness: 0.78,
    metalness: 0.02,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.14,
    roughness: 0.86,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c8a14d', roughness: 0.28, metalness: 0.88 });
  const handMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.35, metalness: 0.45 });
  const secHandMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.35, metalness: 0.3 });
  const archVoidMat = new THREE.MeshStandardMaterial({ color: '#171310', roughness: 0.96 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.clockDial,
    emissive: '#f5d78c',
    emissiveMap: textures.clockDial,
    emissiveIntensity: 0.32,
    roughness: 0.35,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#2d6150',
    map: textures.tinRoof,
    bumpMap: textures.roofBump,
    bumpScale: 0.14,
    roughness: 0.42,
    metalness: 0.52,
  });

  // 1. Stepped octagonal/tiered granite plinth & corner bollards
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.55, 12.4), graniteMat);
  step1.position.y = 0.275;
  step1.receiveShadow = true;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.65, 10.4), stoneMat);
  step2.position.y = 0.875;
  step2.receiveShadow = true;
  const step3 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.65, 8.2), graniteMat);
  step3.position.y = 1.525;
  step3.receiveShadow = true;
  g.add(step1, step2, step3);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.05, 10), timberMat);
      bollard.position.set(sx * 5.6, 0.9, sz * 5.6);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), brassMat);
      cap.position.set(sx * 5.6, 1.48, sz * 5.6);
      g.add(bollard, cap);
    }
  }

  // 2. Arched brick colonnade base tier
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(6.3, 10.6, 6.3), brickMat);
  tier1.position.y = 7.15;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  g.add(tier1);

  // Corner stone pilasters
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.75, 10.9, 0.75), stoneMat);
      pilaster.position.set(sx * 3.02, 7.15, sz * 3.02);
      g.add(pilaster);
    }
  }

  // Deeply recessed arched portals & brass heritage plaques on all 4 facades
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.sin(a) * 3.16, 4.3, Math.cos(a) * 3.16);
    archGroup.rotation.y = a;

    const voidRect = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.6, 0.22), archVoidMat);
    const voidTop = new THREE.Mesh(new THREE.CircleGeometry(1.175, 16, 0, Math.PI), archVoidMat);
    voidTop.position.set(0, 1.8, 0.12);
    const surround = new THREE.Mesh(new THREE.BoxGeometry(2.9, 4.1, 0.14), stoneMat);
    surround.position.set(0, 0.2, -0.02);
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.26), stoneMat);
    keystone.position.set(0, 2.95, 0.08);
    // Upper recessed lancet window
    const upWin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.1, 0.16), archVoidMat);
    upWin.position.set(0, 5.2, 0.04);
    const upSill = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, 0.3), stoneMat);
    upSill.position.set(0, 4.1, 0.08);
    // Brass plaque reading GHANTA GHAR LAL CHOWK
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.05, 0.34),
      getShopSignMaterial('GHANTA GHAR · LAL CHOWK', '#2b1d12', '#e8c468'),
    );
    plaque.position.set(0, 3.62, 0.16);

    archGroup.add(surround, voidRect, voidTop, keystone, upWin, upSill, plaque);
    g.add(archGroup);
  }

  // Projecting horizontal string-course cornice separating tiers
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.62, 7.35), stoneMat);
  midBelt.position.y = 12.6;
  const midShadow = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.3, 6.85), timberMat);
  midShadow.position.y = 12.18;
  g.add(midBelt, midShadow);

  // 3. Upper dressed stone clock chamber
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(5.35, 6.6, 5.35), stoneMat);
  tier2.position.y = 16.15;
  tier2.castShadow = true;
  tier2.receiveShadow = true;
  g.add(tier2);

  // 4 authentic Roman-numeral clock faces with live 3D rotating hour/minute/second hands
  const hourHands: THREE.Object3D[] = [];
  const minuteHands: THREE.Object3D[] = [];
  const secondHands: THREE.Object3D[] = [];

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const dialGroup = new THREE.Group();
    dialGroup.position.set(Math.sin(angle) * 2.71, 16.25, Math.cos(angle) * 2.71);
    dialGroup.rotation.y = angle;

    const stoneFrame = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.18, 10, 28), stoneMat);
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.075, 10, 28), brassMat);
    brassRing.position.z = 0.06;
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.48, 28), faceMat);
    face.position.z = 0.04;

    const hPivot = new THREE.Group();
    hPivot.position.z = 0.07;
    const hMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.82, 0.03), handMat);
    hMesh.position.y = 0.32;
    hPivot.add(hMesh);

    const mPivot = new THREE.Group();
    mPivot.position.z = 0.09;
    const mMesh = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.15, 0.025), handMat);
    mMesh.position.y = 0.46;
    mPivot.add(mMesh);

    const sPivot = new THREE.Group();
    sPivot.position.z = 0.11;
    const sMesh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.24, 0.015), secHandMat);
    sMesh.position.y = 0.48;
    sPivot.add(sMesh);

    const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), brassMat);
    centerPin.rotation.x = Math.PI / 2;
    centerPin.position.z = 0.09;

    hourHands.push(hPivot);
    minuteHands.push(mPivot);
    secondHands.push(sPivot);

    dialGroup.add(stoneFrame, brassRing, face, hPivot, mPivot, sPivot, centerPin);
    g.add(dialGroup);
  }
  g.userData.clockHands = { hours: hourHands, minutes: minuteHands, seconds: secondHands };

  // 4. Carved Kashmiri timber projecting khatamband eaves balcony + diagonal brackets + railings
  const galleryDeck = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.42, 7.1), timberMat);
  galleryDeck.position.y = 19.45;
  galleryDeck.castShadow = true;
  g.add(galleryDeck);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 0.14), timberMat);
    rail.position.set(Math.sin(a) * 3.45, 19.85, Math.cos(a) * 3.45);
    rail.rotation.y = a;
    g.add(rail);
    for (const off of [-1.8, 0, 1.8]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.24), timberMat);
      strut.position.set(Math.sin(a) * 2.95 + Math.cos(a) * off, 18.85, Math.cos(a) * 2.95 - Math.sin(a) * off);
      strut.rotation.y = a;
      strut.rotation.x = 0.46;
      g.add(strut);
    }
  }

  const galleryTop = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.46, 6.3), stoneMat);
  galleryTop.position.y = 19.86;
  g.add(galleryTop);

  // 5. Steep tiered weathered copper-green spire + brass kalash finial + flag mast
  const spireBase = new THREE.Mesh(new THREE.ConeGeometry(4.55, 6.4, 4), roofMat);
  spireBase.rotation.y = Math.PI / 4;
  spireBase.position.y = 23.2;
  spireBase.castShadow = true;
  g.add(spireBase);

  const spireUpper = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.6, 8), roofMat);
  spireUpper.position.y = 27.1;
  spireUpper.castShadow = true;
  g.add(spireUpper);

  const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), brassMat);
  kalash.position.y = 28.9;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 3.4, 8), brassMat);
  mast.position.y = 30.8;
  g.add(kalash, mast);

  return g;
}

// Iconic White Marble Hazratbal Shrine overlooking Dal Lake
export function createHazratbalShrine(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ map: textures.marble, bumpMap: textures.weatheredConcreteBump, bumpScale: 0.04, roughness: 0.34, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d8d0c3', roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.22, metalness: 0.92 });
  const archMat = new THREE.MeshPhysicalMaterial({ color: '#a5bdd4', map: textures.windowReflect, roughness: 0.1, clearcoat: 1.0, metalness: 0.2 });

  // Courtyard terrace with steps
  const court = new THREE.Mesh(new THREE.BoxGeometry(44, 1.4, 34), marbleMat);
  court.position.y = 0.7;
  court.receiveShadow = true;
  g.add(court);

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(44.4, 0.5, 0.6), trimMat);
  parapet.position.set(0, 1.6, 16.8);
  g.add(parapet);

  // Main sanctuary hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(24, 9.5, 16), marbleMat);
  hall.position.set(0, 6.1, -3);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  const hallCornice = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.7, 17.2), trimMat);
  hallCornice.position.set(0, 10.9, -3);
  g.add(hallCornice);

  // Recessed arched openings facing Dal Lake (+Z)
  for (let i = -2; i <= 2; i++) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.55, 5.7, 0.22), trimMat);
    frame.position.set(i * 4.4, 4.25, 5.02);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(2.95, 4.9, 0.36), archMat);
    arch.position.set(i * 4.4, 4.05, 5.08);
    g.add(frame, arch);
  }

  // Drum & central white marble onion dome
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 3.2, 28), marbleMat);
  drum.position.set(0, 12.2, -3);
  g.add(drum);

  const drumRing = new THREE.Mesh(new THREE.TorusGeometry(5.85, 0.22, 8, 28), goldMat);
  drumRing.rotation.x = Math.PI / 2;
  drumRing.position.set(0, 13.7, -3);
  g.add(drumRing);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(5.65, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.64), marbleMat);
  dome.position.set(0, 13.5, -3);
  dome.scale.set(1, 1.2, 1);
  dome.castShadow = true;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.28, 3.4, 10), goldMat);
  finial.position.set(0, 21.4, -3);
  g.add(finial);

  // Slender Minaret
  const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 24, 20), marbleMat);
  minaret.position.set(15.5, 13.0, 2.5);
  minaret.castShadow = true;
  g.add(minaret);

  const minBalc = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.65, 0.85, 20), marbleMat);
  minBalc.position.set(15.5, 21.5, 2.5);
  g.add(minBalc);

  const minDome = new THREE.Mesh(new THREE.SphereGeometry(1.22, 20, 14), marbleMat);
  minDome.position.set(15.5, 25.0, 2.5);
  minDome.scale.set(1, 1.38, 1);
  const minFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.4, 8), goldMat);
  minFinial.position.set(15.5, 27.1, 2.5);
  g.add(minDome, minFinial);

  return g;
}

// Traditional Dal Lake wooden Houseboat
export function createHouseboat(textures: ProceduralTextureSet, windowMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#3e2717', roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', map: textures.tinRoof, bumpMap: textures.roofBump, bumpScale: 0.09, roughness: 0.62 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.5, 16.5), hullMat);
  hull.position.y = 0.25;
  hull.castShadow = true;
  g.add(hull);

  const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 13.2), woodMat);
  body.position.set(0, 2.55, -0.4);
  body.castShadow = true;
  g.add(body);

  // Carved framed windows
  for (let i = -2; i <= 2; i++) {
    for (const sx of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.48, 1.62), hullMat);
      frame.position.set(sx * 2.81, 2.6, i * 2.4 - 0.4);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.22), windowMat);
      win.position.set(sx * 2.88, 2.6, i * 2.4 - 0.4);
      win.rotation.y = sx * Math.PI / 2;
      g.add(frame, win);
    }
  }

  // Front veranda porch posts & carved railing
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 2.8), woodMat);
  deck.position.set(0, 1.12, 6.9);
  g.add(deck);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.1, 0.14), hullMat);
  rail.position.set(0, 1.92, 8.15);
  g.add(rail);
  for (const sx of [-2.4, 2.4]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.1, 8), hullMat);
    p.position.set(sx, 2.65, 7.6);
    g.add(p);
  }

  // Upper sun deck & pitched roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.75, 2.5, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.86, 1, 2.08);
  roof.position.set(0, 5.15, 0.2);
  roof.castShadow = true;
  g.add(roof);

  return g;
}

// Kashmiri Market Shop Stall with striped awning & carpet display
export function createMarketStall(textures: ProceduralTextureSet, awningTint = '#ffffff'): THREE.Group {
  const g = new THREE.Group();
  const woodMat = getSharedMat('stall_wood', () => new THREE.MeshStandardMaterial({ color: '#4f3320', roughness: 0.85 }));
  const awningMat = getSharedMat(`stall_awning_${awningTint}`, () =>
    new THREE.MeshStandardMaterial({ map: textures.shopAwning, color: awningTint, roughness: 0.82 }),
  );
  const carpetMat = getSharedMat('stall_carpet', () => new THREE.MeshStandardMaterial({ map: textures.carpet, roughness: 0.9 }));

  const counter = new THREE.Mesh(getSharedGeo('stall_counter', () => new THREE.BoxGeometry(5.2, 1.1, 1.4)), woodMat);
  counter.position.set(0, 0.55, 0);
  counter.castShadow = true;
  g.add(counter);

  const postGeo = getSharedGeo('stall_post', () => new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8));
  for (const sx of [-2.4, 2.4]) {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(sx, 1.6, 0.5);
    g.add(post);
  }

  const awning = new THREE.Mesh(getSharedGeo('stall_awning_box', () => new THREE.BoxGeometry(5.6, 0.14, 2.7)), awningMat);
  awning.position.set(0, 2.95, 0.2);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  g.add(awning);

  const rugGeo = getSharedGeo('stall_rug', () => new THREE.PlaneGeometry(1.7, 2.2));
  const rug = new THREE.Mesh(rugGeo, carpetMat);
  rug.position.set(-1.3, 1.75, -0.82);
  g.add(rug);

  const rug2 = new THREE.Mesh(rugGeo, carpetMat);
  rug2.position.set(1.3, 1.75, -0.82);
  g.add(rug2);

  return g;
}

// Mughal Garden Baradari Pavilion (Nishat & Shalimar)
export function createMughalPavilion(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = getSharedMat('pavilion_stone', () => new THREE.MeshStandardMaterial({ map: textures.marble, color: '#e6dfd5', roughness: 0.6 }));
  const darkMat = getSharedMat('pavilion_dark', () => new THREE.MeshStandardMaterial({ color: '#2b211c', roughness: 0.72 }));
  const roofMat = getSharedMat('pavilion_roof', () =>
    new THREE.MeshStandardMaterial({ color: '#384a42', map: textures.tinRoof, bumpMap: textures.roofBump, bumpScale: 0.09, roughness: 0.48 }),
  );

  const base = new THREE.Mesh(getSharedGeo('pavilion_base', () => new THREE.BoxGeometry(12, 1.0, 9)), stoneMat);
  base.position.y = 0.5;
  base.receiveShadow = true;
  g.add(base);

  const colGeo = getSharedGeo('pavilion_col', () => new THREE.CylinderGeometry(0.32, 0.36, 4.6, 12));
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      if (ix === 0 && iz === 0) continue;
      const col = new THREE.Mesh(colGeo, darkMat);
      col.position.set(ix * 4.5, 3.3, iz * 3.1);
      col.castShadow = true;
      g.add(col);
    }
  }

  const cornice = new THREE.Mesh(getSharedGeo('pavilion_cornice', () => new THREE.BoxGeometry(13.4, 0.65, 10.4)), stoneMat);
  cornice.position.y = 5.9;
  g.add(cornice);

  const roof = new THREE.Mesh(getSharedGeo('pavilion_roof_cone', () => new THREE.ConeGeometry(8.6, 3.2, 4)), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.85);
  roof.position.y = 7.8;
  roof.castShadow = true;
  g.add(roof);

  return g;
}

// Gulmarg Alpine Ski Chalet / Pahalgam Log Cottage
export function createAlpineChalet(textures: ProceduralTextureSet, snowCap = true): THREE.Group {
  const g = new THREE.Group();
  const logMat = getSharedMat('chalet_log', () => new THREE.MeshStandardMaterial({ map: textures.woodDeck, color: '#9c714d', roughness: 0.86 }));
  const stoneMat = getSharedMat('chalet_stone', () => new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.94 }));
  const trimMat = getSharedMat('chalet_trim', () => new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 }));
  const roofMat = getSharedMat(snowCap ? 'chalet_roof_snow' : 'chalet_roof_tin', () =>
    new THREE.MeshStandardMaterial({
      color: snowCap ? '#f1f5f9' : '#3d4f49',
      map: snowCap ? null : textures.tinRoof,
      bumpMap: snowCap ? null : textures.roofBump,
      bumpScale: 0.1,
      roughness: snowCap ? 0.86 : 0.48,
      metalness: snowCap ? 0.0 : 0.38,
    }),
  );
  const winMat = getSharedMat('chalet_win_mat', () =>
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      map: textures.windowReflect,
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.25,
    }),
  );

  const base = new THREE.Mesh(getSharedGeo('chalet_base', () => new THREE.BoxGeometry(9.6, 1.4, 7.6)), stoneMat);
  base.position.y = 0.7;
  base.receiveShadow = true;
  g.add(base);

  const cabin = new THREE.Mesh(getSharedGeo('chalet_cabin', () => new THREE.BoxGeometry(9.0, 4.2, 7.0)), logMat);
  cabin.position.y = 3.5;
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  g.add(cabin);

  const eaves = new THREE.Mesh(getSharedGeo('chalet_eaves', () => new THREE.BoxGeometry(10.2, 0.25, 8.2)), trimMat);
  eaves.position.y = 5.6;
  g.add(eaves);

  const roof = new THREE.Mesh(getSharedGeo('chalet_roof_cone', () => new THREE.ConeGeometry(7.35, 4.7, 4)), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.1, 1, 0.88);
  roof.position.y = 7.9;
  roof.castShadow = true;
  g.add(roof);

  // Framed cabin window with mullions
  const wFrame = new THREE.Mesh(getSharedGeo('chalet_wframe', () => new THREE.BoxGeometry(2.7, 1.8, 0.16)), trimMat);
  wFrame.position.set(0, 3.6, 3.5);
  const win = new THREE.Mesh(getSharedGeo('chalet_win_plane', () => new THREE.PlaneGeometry(2.4, 1.5)), winMat);
  win.position.set(0, 3.6, 3.6);
  const mulV = new THREE.Mesh(getSharedGeo('chalet_mulv', () => new THREE.BoxGeometry(0.1, 1.5, 0.2)), trimMat);
  mulV.position.set(0, 3.6, 3.58);
  g.add(wFrame, win, mulV);

  return g;
}
