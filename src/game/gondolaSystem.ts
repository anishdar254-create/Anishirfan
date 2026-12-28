import * as THREE from 'three';
import type { SeasonKind, WeatherKind } from './types';
import { groundHeightAt, seededRandom } from './worldMath';
import type { ProceduralTextureSet } from './textures';
import { createCharacterRig, getShopSignMaterial, type CharacterRig } from './models';

export interface GondolaStationDef {
  id: 'gondola_base' | 'gondola_kongdoori' | 'gondola_apharwat';
  name: string;
  altitudeM: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  deckY: number;
}

export interface GondolaCabin {
  id: number;
  phase: 1 | 2;
  color: 'red' | 'yellow';
  t: number; // 0..1 loop parameter: [0..0.5) going UP, [0.5..1) going DOWN
  root: THREE.Group; // Hanger pivot clamped to cable
  bodyPivot: THREE.Group; // Swinging cabin pendulum group
  cabinMeshGroup: THREE.Group;
  lampMat: THREE.MeshStandardMaterial;
  passengerCount: number;
  swingPhase: number;
  swingX: number; // longitudinal pitch swing
  swingZ: number; // lateral roll swing
  bumpKick: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
}

export interface GondolaSystem {
  group: THREE.Group;
  stations: GondolaStationDef[];
  cabins: GondolaCabin[];
  speedPhase1: number; // loop t/sec (full round trip ~88s => 44s one-way)
  speedPhase2: number; // loop t/sec
  update: (dt: number, elapsed: number, weather: WeatherKind, lampGlow: number, px?: number, pz?: number) => void;
  applySeason: (season: SeasonKind) => void;
  getAltitudeM: (phase: 1 | 2, u: number) => number;
  getCabinSeatWorldPos: (cabin: GondolaCabin, outPos: THREE.Vector3) => void;
  findNearestStation: (x: number, z: number, maxDist?: number) => GondolaStationDef | null;
  getExitPosition: (stationId: GondolaStationDef['id']) => { x: number; y: number; z: number; yaw: number };
}

const BASE_X = -338;
const BASE_Z = -228;
const MID_X = -382;
const MID_Z = -274;
const TOP_X = -422;
const TOP_Z = -324;

const LANE_HALF_SEP = 2.65; // Twin cables 5.3m apart
const CABLE_ATTACH_OFFSET_Y = 7.4; // Above station deck
const HANGER_DROP = 2.75; // Cable clamp down to cabin floor center

const PHASE1_TOWER_FRACS = [0.24, 0.5, 0.76];
const PHASE2_TOWER_FRACS = [0.24, 0.5, 0.76];

function makeCableSpanPoints(
  a: THREE.Vector3,
  b: THREE.Vector3,
  sag: number,
  segs = 12,
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    // Natural parabolic catenary sag between towers
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

function buildLatticeTower(
  x: number,
  z: number,
  height: number,
  lineYaw: number,
  steelMat: THREE.Material,
  concreteMat: THREE.Material,
  yellowMat: THREE.Material,
): { group: THREE.Group; pulleyWheels: THREE.Object3D[]; topY: number; rightVec: THREE.Vector3 } {
  const g = new THREE.Group();
  const gy = groundHeightAt(x, z);
  g.position.set(x, gy, z);
  g.rotation.y = lineYaw;

  // Heavy concrete foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 3.6), concreteMat);
  base.position.y = 0.2;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Tapered 4-leg steel truss shaft
  const bw = 1.4;
  const tw = 0.62;
  const bd = 1.25;
  const td = 0.56;
  const legCorners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of legCorners) {
    const p0 = new THREE.Vector3(sx * bw, 1.0, sz * bd);
    const p1 = new THREE.Vector3(sx * tw, height - 0.6, sz * td);
    const len = p0.distanceTo(p1);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, len, 6), steelMat);
    leg.position.lerpVectors(p0, p1, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    leg.castShadow = true;
    g.add(leg);
  }

  // Horizontal bracing rings & X-diagonals
  const tiers = Math.max(3, Math.floor(height / 3.4));
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const y = 1.0 + t * (height - 1.8);
    const w = THREE.MathUtils.lerp(bw, tw, t) * 2;
    const d = THREE.MathUtils.lerp(bd, td, t) * 2;
    const ringX1 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), steelMat);
    ringX1.position.set(0, y, d / 2);
    const ringX2 = ringX1.clone();
    ringX2.position.z = -d / 2;
    const ringZ1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, d), steelMat);
    ringZ1.position.set(w / 2, y, 0);
    const ringZ2 = ringZ1.clone();
    ringZ2.position.x = -w / 2;
    g.add(ringX1, ringX2, ringZ1, ringZ2);
  }

  // Broad upper cross-arm beam & yellow safety catwalk
  const armY = height;
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(LANE_HALF_SEP * 2 + 2.2, 0.55, 1.35), steelMat);
  crossArm.position.set(0, armY, 0);
  crossArm.castShadow = true;
  g.add(crossArm);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(LANE_HALF_SEP * 2 + 2.1, 0.12, 0.08), yellowMat);
  rail.position.set(0, armY + 0.9, 0.62);
  const railBack = rail.clone();
  railBack.position.z = -0.62;
  g.add(rail, railBack);

  // Twin sheave pulley batteries (spinning!)
  const pulleyWheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const holder = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 2.7), steelMat);
    holder.position.set(sx * LANE_HALF_SEP, armY + 0.35, 0);
    g.add(holder);

    for (const pz of [-0.95, -0.32, 0.32, 0.95]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), yellowMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * LANE_HALF_SEP, armY + 0.52, pz);
      g.add(wheel);
      pulleyWheels.push(wheel);
    }
  }

  const rightVec = new THREE.Vector3(Math.cos(lineYaw), 0, -Math.sin(lineYaw));
  return { group: g, pulleyWheels, topY: gy + armY + 0.72, rightVec };
}

function buildDetailedCabin(
  id: number,
  phase: 1 | 2,
  color: 'red' | 'yellow',
  textures: ProceduralTextureSet,
  withPassengers: boolean,
  rng: () => number,
): GondolaCabin {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const paintHex = color === 'red' ? '#c8232c' : '#eab308';
  const accentHex = color === 'red' ? '#7f1d1d' : '#854d0e';
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    roughness: 0.2,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.65, metalness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.2 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 0.84 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.04,
    metalness: 0.14,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.65,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  // 1. Cable Grip Carriage (clamped at y = 0 right on the overhead cable!)
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.72), trimMat);
  grip.position.set(0, 0.08, 0);
  const wheel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), steelMat);
  wheel1.rotation.z = Math.PI / 2;
  wheel1.position.set(0, 0.12, -0.24);
  const wheel2 = wheel1.clone();
  wheel2.position.z = 0.24;
  root.add(grip, wheel1, wheel2);

  // 2. Curved Steel Suspension Hanger Arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0.45, -0.42, 0),
    new THREE.Vector3(0.48, -1.1, 0),
    new THREE.Vector3(0, -1.45, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.075, 8, false), steelMat);
  arm.castShadow = true;
  bodyPivot.add(arm);

  // 3. Gondola Cabin Shell (floor centered at y = -HANGER_DROP - 1.05 relative to cable)
  const cabinMeshGroup = new THREE.Group();
  cabinMeshGroup.position.set(0, -HANGER_DROP, 0);
  bodyPivot.add(cabinMeshGroup);

  const w = 2.08;
  const d = 2.38;
  const h = 2.15;

  // Lower painted hull tub (solid waist height so glass panoramic wrap sits cleanly above)
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(w, 0.78, d), bodyMat);
  lowerHull.position.y = -0.68;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  cabinMeshGroup.add(lowerHull);

  // Rubber bumper skirt & side stripe
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), trimMat);
  skirt.position.y = -1.04;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.12, d + 0.03), accentMat);
  stripe.position.y = -0.42;
  cabinMeshGroup.add(skirt, stripe);

  // Dark interior floor deck
  const floorDeck = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14),
    new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 }),
  );
  floorDeck.position.y = -0.96;
  cabinMeshGroup.add(floorDeck);

  // Interior passenger benches (left & right facing inward) + center vertical grab pole
  for (const sx of [-1, 1]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, d - 0.42), seatMat);
    bench.position.set(sx * 0.68, -0.58, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, d - 0.42), seatMat);
    back.position.set(sx * 0.88, -0.34, 0);
    cabinMeshGroup.add(bench, back);
  }
  const grabPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, h - 0.25, 8), steelMat);
  grabPole.position.set(0, -0.02, 0);
  cabinMeshGroup.add(grabPole);

  // Curved corner mullions framing the panoramic glass windows
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 1.3, 8), trimMat);
      post.position.set(sx * (w / 2 - 0.05), 0.34, sz * (d / 2 - 0.05));
      cabinMeshGroup.add(post);
    }
  }
  // Thin painted upper collar band + aerodynamic beveled roof cap
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.16, d + 0.04), bodyMat);
  topBand.position.y = 1.0;
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.18, d - 0.14), bodyMat);
  roofCap.position.y = 1.15;
  roofCap.castShadow = true;
  const ceilingLamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.65), lampMat);
  ceilingLamp.position.y = 0.91;
  cabinMeshGroup.add(topBand, roofCap, ceilingLamp);

  // Large panoramic reflective glass walls (all 4 sides!)
  const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, 1.24), glassMat);
  glassFront.position.set(0, 0.34, d / 2 - 0.01);
  const glassBack = glassFront.clone();
  glassBack.position.z = -d / 2 + 0.01;
  const glassLeft = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.12, 1.24), glassMat);
  glassLeft.rotation.y = Math.PI / 2;
  glassLeft.position.set(-w / 2 + 0.01, 0.34, 0);
  const glassRight = glassLeft.clone();
  glassRight.position.x = w / 2 - 0.01;
  cabinMeshGroup.add(glassFront, glassBack, glassLeft, glassRight);

  // Authentic Gondola Phase badge plaque on outer doors
  const badgeMat = getShopSignMaterial(
    `GULMARG · P${phase}`,
    color === 'red' ? '#7f1d1d' : '#713f12',
    '#ffffff',
  );
  const badgeL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.24), badgeMat);
  badgeL.rotation.y = -Math.PI / 2;
  badgeL.position.set(-w / 2 - 0.015, -0.72, 0);
  const badgeR = badgeL.clone();
  badgeR.rotation.y = Math.PI / 2;
  badgeR.position.x = w / 2 + 0.015;
  cabinMeshGroup.add(badgeL, badgeR);

  // NPC passengers seated inside!
  let passengerCount = 0;
  if (withPassengers) {
    const jacketColors = ['#1e3a8a', '#991b1b', '#065f46', '#475569', '#92400e', '#581c87'];
    const pCount = 1 + Math.floor(rng() * 3); // 1..3 passengers per occupied cabin
    const seats: [number, number, number][] = [
      [-0.58, -0.52, -0.58],
      [0.58, -0.52, 0.45],
      [-0.58, -0.52, 0.52],
    ];
    for (let i = 0; i < pCount; i++) {
      const [px, py, pz] = seats[i];
      const rig = createCharacterRig(
        {
          name: 'Tourist',
          outfitStyle: rng() > 0.45 ? 'jacket' : 'pheran',
          primaryColor: jacketColors[Math.floor(rng() * jacketColors.length)],
          accentColor: '#d4a373',
          headgear: rng() > 0.4 ? 'woolen' : 'none',
          skinTone: rng() > 0.4 ? '#d3a584' : '#b88360',
        },
        textures,
      );
      rig.root.scale.setScalar(0.84);
      rig.root.position.set(px, py - 0.42, pz);
      rig.root.rotation.y = px < 0 ? Math.PI / 2 : -Math.PI / 2;
      // Seated pose
      rig.leftLeg.rotation.x = -1.35;
      rig.rightLeg.rotation.x = -1.35;
      rig.leftShin.rotation.x = 1.4;
      rig.rightShin.rotation.x = 1.4;
      rig.leftForearm.rotation.x = -0.65;
      rig.rightForearm.rotation.x = -0.65;
      cabinMeshGroup.add(rig.root);
      passengerCount++;
    }
  }

  return {
    id,
    phase,
    color,
    t: 0,
    root,
    bodyPivot,
    cabinMeshGroup,
    lampMat,
    passengerCount,
    swingPhase: rng() * Math.PI * 2,
    swingX: 0,
    swingZ: 0,
    bumpKick: 0,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    yaw: 0,
  };
}

function buildStationBuilding(
  def: GondolaStationDef,
  textures: ProceduralTextureSet,
  roofMatsToUpdate: THREE.MeshStandardMaterial[],
  snowMatsToUpdate: THREE.MeshStandardMaterial[],
  bullwheels: THREE.Object3D[],
  flags: THREE.Mesh[],
  stationNpcs: CharacterRig[],
  rng: () => number,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, def.y, def.z);
  g.rotation.y = def.yaw;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.cobble,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.04,
    roughness: 0.88,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.05,
    roughness: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: def.id === 'gondola_base' ? '#3d524c' : '#e6eef6',
    map: textures.tinRoof,
    bumpMap: textures.roofBump,
    bumpScale: 0.04,
    roughness: 0.56,
    metalness: 0.25,
  });
  roofMatsToUpdate.push(roofMat);

  const snowCapMat = new THREE.MeshStandardMaterial({
    color: '#eef5fc',
    roughness: 0.86,
    metalness: 0.0,
  });
  snowMatsToUpdate.push(snowCapMat);

  const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.78 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  // 1. Heavy stone terrace platform overlooking slope
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(16, 4.4, 15), stoneMat);
  plinth.position.set(0, -1.6, 0);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.24, 14.6), woodMat);
  deck.position.set(0, 0.65, 0);
  deck.receiveShadow = true;
  g.add(deck);

  // 2. Main terminal hall flanks + open cable-bay canopy
  for (const sx of [-1, 1]) {
    const flankWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.2, 11.2), wallMat);
    flankWall.position.set(sx * 5.8, 3.3, -0.6);
    flankWall.castShadow = true;
    flankWall.receiveShadow = true;
    g.add(flankWall);

    // Tall panoramic observation window strip
    const obsGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 6.2), glassMat);
    obsGlass.position.set(sx * 4.2, 3.4, -0.2);
    g.add(obsGlass);
  }

  // Sloped alpine terminal canopy roof
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.45, 13.6), roofMat);
  canopy.position.set(0, 6.2, -0.4);
  canopy.castShadow = true;
  g.add(canopy);
  const roofGable = new THREE.Mesh(new THREE.ConeGeometry(10.8, 2.8, 4), roofMat);
  roofGable.rotation.y = Math.PI / 4;
  roofGable.scale.set(1.08, 1.0, 0.9);
  roofGable.position.set(0, 7.6, -0.4);
  g.add(roofGable);
  // Subtle roof snow layer on Kongdoori & Apharwat Peak
  const snowPatch = new THREE.Mesh(new THREE.ConeGeometry(10.5, 1.2, 4), snowCapMat);
  snowPatch.rotation.y = Math.PI / 4;
  snowPatch.scale.set(1.02, 1.0, 0.86);
  snowPatch.position.set(0, 8.25, -0.4);
  snowPatch.visible = def.id !== 'gondola_base';
  g.add(snowPatch);

  // 3. Large steel bullwheel return gantry inside upper bay
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(LANE_HALF_SEP * 2 + 1.8, 0.65, 2.2), steelMat);
  gantry.position.set(0, CABLE_ATTACH_OFFSET_Y - 1.15, 0);
  g.add(gantry);
  const bullwheel = new THREE.Mesh(new THREE.TorusGeometry(LANE_HALF_SEP, 0.22, 10, 28), yellowMat);
  bullwheel.rotation.x = Math.PI / 2;
  bullwheel.position.set(0, CABLE_ATTACH_OFFSET_Y - 1.38, -2.0);
  g.add(bullwheel);
  bullwheels.push(bullwheel);

  // 4. Painted Kashmiri Gondola Station Signboard
  const signTitle =
    def.id === 'gondola_base'
      ? 'GULMARG GONDOLA · PHASE 1 · 2,650m'
      : def.id === 'gondola_kongdoori'
        ? 'KONGDOORI · 3,080m · P1 & P2'
        : 'APHARWAT PEAK · 3,980m · SUMMIT';
  const signMat = getShopSignMaterial(signTitle, '#7f1d1d', '#fef3c7');
  const signFront = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.35, 0.28), signMat);
  signFront.position.set(0, 6.2, 6.52);
  const signBack = signFront.clone();
  signBack.position.z = -7.32;
  g.add(signFront, signBack);

  // 5. Ticket Counter Booth & Queue Railings
  const booth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 2.1), woodMat);
  booth.position.set(5.4, 2.15, 5.2);
  booth.castShadow = true;
  const boothWin = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), glassMat);
  boothWin.position.set(5.4, 2.45, 6.27);
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.28, 2.6), roofMat);
  boothRoof.position.set(5.4, 3.62, 5.2);
  const ticketSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.52),
    getShopSignMaterial(
      def.id === 'gondola_base' ? 'TICKETS · ₹740 / ₹950' : def.id === 'gondola_kongdoori' ? 'PHASE 2 · ₹950' : 'EXIT & VIEW DECK',
      '#1e293b',
      '#fde047',
    ),
  );
  ticketSign.position.set(5.4, 3.25, 6.29);
  g.add(booth, boothWin, boothRoof, ticketSign);

  // Yellow safety bollards & waiting benches along boarding deck
  for (let i = -2; i <= 2; i++) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 8), yellowMat);
    bol.position.set(i * 1.4, 1.32, 6.3);
    g.add(bol);
  }
  for (const bx of [-5.2, -3.0]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 0.58), woodMat);
    bench.position.set(bx, 1.24, 4.9);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.42), steelMat);
    leg.position.set(bx, 0.96, 4.9);
    g.add(bench, leg);
  }

  // Dramatic Summit Observation Deck & Fluttering Prayer Flags on Apharwat Peak
  if (def.id === 'gondola_apharwat') {
    const railMat = steelMat;
    for (let i = -7; i <= 7; i += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 6), railMat);
      post.position.set(i, 1.32, 7.1);
      g.add(post);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.1, 0.1), railMat);
    topBar.position.set(0, 1.85, 7.1);
    g.add(topBar);

    // Colorful Himalayan mountain flags strung from twin summit masts
    const poleMat = steelMat;
    for (const sx of [-6.8, 6.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 6), poleMat);
      pole.position.set(sx, 3.4, 6.8);
      g.add(pole);
    }
    const flagCols = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#facc15'];
    for (let i = 0; i < 10; i++) {
      const fMat = new THREE.MeshStandardMaterial({
        color: flagCols[i % flagCols.length],
        side: THREE.DoubleSide,
        roughness: 0.85,
      });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6), fMat);
      flag.position.set(-5.6 + i * 1.24, 5.5 - Math.sin((i / 9) * Math.PI) * 0.45, 6.8);
      g.add(flag);
      flags.push(flag);
    }
  }

  // Station NPCs (ticket attendant, safety worker & admiring tourists)
  const npcSpecs: [number, number, number, string, 'jacket' | 'pheran'][] = [
    [5.4, 3.5, Math.PI, '#eab308', 'jacket'], // Ticket attendant / worker
    [-2.4, 5.2, Math.PI * 0.15, '#c8232c', 'jacket'], // Boarding staff
    [-4.8, 3.4, -0.35, '#1e40af', 'jacket'], // Tourist
    [1.8, 4.9, 0.6, '#6d7278', 'pheran'], // Local Kashmiri visitor
  ];
  for (const [nx, nz, nyaw, col, style] of npcSpecs) {
    const rig = createCharacterRig(
      {
        name: 'Visitor',
        outfitStyle: style,
        primaryColor: col,
        accentColor: '#cbd5e1',
        headgear: style === 'pheran' ? 'karakul' : rng() > 0.5 ? 'woolen' : 'none',
        skinTone: '#d3a584',
      },
      textures,
    );
    rig.root.position.set(nx, 0.77, nz);
    rig.root.rotation.y = nyaw;
    g.add(rig.root);
    stationNpcs.push(rig);
  }

  return g;
}

export function createGulmargGondolaSystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
): GondolaSystem {
  const rng = seededRandom(77412);
  const group = new THREE.Group();
  group.name = 'GulmargGondolaSystem';
  scene.add(group);

  const steelMat = new THREE.MeshStandardMaterial({ color: '#3b4754', roughness: 0.46, metalness: 0.78 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#181d24', roughness: 0.5, metalness: 0.75 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#949ca6', roughness: 0.92, metalness: 0.0 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.44, metalness: 0.25 });

  const baseY = groundHeightAt(BASE_X, BASE_Z);
  const midY = groundHeightAt(MID_X, MID_Z);
  const topY = groundHeightAt(TOP_X, TOP_Z);

  const yawP1 = Math.atan2(MID_X - BASE_X, MID_Z - BASE_Z);
  const yawP2 = Math.atan2(TOP_X - MID_X, TOP_Z - MID_Z);

  const stations: GondolaStationDef[] = [
    { id: 'gondola_base', name: 'Gulmarg Phase 1', altitudeM: 2650, x: BASE_X, z: BASE_Z, y: baseY, yaw: yawP1 + Math.PI, deckY: baseY + 0.77 },
    { id: 'gondola_kongdoori', name: 'Kongdoori (Phase 1 / 2)', altitudeM: 3080, x: MID_X, z: MID_Z, y: midY, yaw: yawP1, deckY: midY + 0.77 },
    { id: 'gondola_apharwat', name: 'Apharwat Peak', altitudeM: 3980, x: TOP_X, z: TOP_Z, y: topY, yaw: yawP2, deckY: topY + 0.77 },
  ];

  const roofMats: THREE.MeshStandardMaterial[] = [];
  const snowMats: THREE.MeshStandardMaterial[] = [];
  const bullwheels: THREE.Object3D[] = [];
  const pulleyWheels: THREE.Object3D[] = [];
  const flags: THREE.Mesh[] = [];
  const stationNpcs: CharacterRig[] = [];

  for (const st of stations) {
    const bldg = buildStationBuilding(st, textures, roofMats, snowMats, bullwheels, flags, stationNpcs, rng);
    group.add(bldg);
  }

  // Helper to build one full phase (towers + twin catenary cables + spline curves)
  const buildPhaseLine = (
    pStart: THREE.Vector3,
    pEnd: THREE.Vector3,
    towerFracs: number[],
    yaw: number,
  ) => {
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const supportsUp: THREE.Vector3[] = [];
    const supportsDown: THREE.Vector3[] = [];

    const startUp = pStart.clone().addScaledVector(right, LANE_HALF_SEP);
    const startDn = pStart.clone().addScaledVector(right, -LANE_HALF_SEP);
    supportsUp.push(startUp);
    supportsDown.push(startDn);

    for (const frac of towerFracs) {
      const tx = THREE.MathUtils.lerp(pStart.x, pEnd.x, frac);
      const tz = THREE.MathUtils.lerp(pStart.z, pEnd.z, frac);
      const desiredCableY = THREE.MathUtils.lerp(pStart.y, pEnd.y, frac) + 1.8;
      const gy = groundHeightAt(tx, tz);
      const h = Math.max(9.5, desiredCableY - gy);
      const tower = buildLatticeTower(tx, tz, h, yaw, steelMat, concreteMat, yellowMat);
      group.add(tower.group);
      pulleyWheels.push(...tower.pulleyWheels);

      supportsUp.push(new THREE.Vector3(tx, tower.topY, tz).addScaledVector(right, LANE_HALF_SEP));
      supportsDown.push(new THREE.Vector3(tx, tower.topY, tz).addScaledVector(right, -LANE_HALF_SEP));
    }

    const endUp = pEnd.clone().addScaledVector(right, LANE_HALF_SEP);
    const endDn = pEnd.clone().addScaledVector(right, -LANE_HALF_SEP);
    supportsUp.push(endUp);
    supportsDown.push(endDn);

    const upPts: THREE.Vector3[] = [];
    const downPts: THREE.Vector3[] = [];
    for (let i = 0; i < supportsUp.length - 1; i++) {
      const sag = 0.72;
      const segU = makeCableSpanPoints(supportsUp[i], supportsUp[i + 1], sag, 10);
      const segD = makeCableSpanPoints(supportsDown[i], supportsDown[i + 1], sag, 10);
      if (i > 0) {
        segU.shift();
        segD.shift();
      }
      upPts.push(...segU);
      downPts.push(...segD);

      // Render crisp 3D haul cable tube meshes
      const upTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(segU), 14, 0.055, 6, false),
        cableMat,
      );
      const dnTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(segD), 14, 0.055, 6, false),
        cableMat,
      );
      group.add(upTube, dnTube);
    }

    const upCurve = new THREE.CatmullRomCurve3(upPts);
    const downCurve = new THREE.CatmullRomCurve3(downPts.slice().reverse());
    return { upCurve, downCurve, towerFracs };
  };

  const p1Start = new THREE.Vector3(BASE_X, baseY + CABLE_ATTACH_OFFSET_Y, BASE_Z);
  const p1End = new THREE.Vector3(MID_X, midY + CABLE_ATTACH_OFFSET_Y, MID_Z);
  const p2Start = new THREE.Vector3(MID_X, midY + CABLE_ATTACH_OFFSET_Y, MID_Z);
  const p2End = new THREE.Vector3(TOP_X, topY + CABLE_ATTACH_OFFSET_Y, TOP_Z);

  const line1 = buildPhaseLine(p1Start, p1End, PHASE1_TOWER_FRACS, yawP1);
  const line2 = buildPhaseLine(p2Start, p2End, PHASE2_TOWER_FRACS, yawP2);

  // Create 16 detailed Red & Yellow Gondola Cabins (8 Phase 1 + 8 Phase 2)
  const cabins: GondolaCabin[] = [];
  for (let i = 0; i < 8; i++) {
    const color: 'red' | 'yellow' = i % 2 === 0 ? 'red' : 'yellow';
    const cab = buildDetailedCabin(i, 1, color, textures, i % 3 !== 0, rng);
    cab.t = i / 8;
    group.add(cab.root);
    cabins.push(cab);
  }
  for (let i = 0; i < 8; i++) {
    const color: 'red' | 'yellow' = i % 2 === 0 ? 'yellow' : 'red';
    const cab = buildDetailedCabin(8 + i, 2, color, textures, i % 2 === 0, rng);
    cab.t = i / 8;
    group.add(cab.root);
    cabins.push(cab);
  }

  // Soft Himalayan alpine cloud puffs drifting gracefully around Kongdoori & Apharwat Peak
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#f1f6fc',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const clouds: { mesh: THREE.Group; baseX: number; baseZ: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const cg = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(9 + rng() * 6, 10, 8),
        cloudMat,
      );
      puff.scale.set(1.5, 0.36, 1.15);
      puff.position.set((j - 1) * 9, (rng() - 0.5) * 2.2, (rng() - 0.5) * 4);
      cg.add(puff);
    }
    const cx = -360 - rng() * 95;
    const cz = -240 - rng() * 110;
    const cy = 54 + rng() * 38;
    cg.position.set(cx, cy, cz);
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, baseX: cx, baseZ: cz, speed: 1.6 + rng() * 1.8, phase: rng() * Math.PI * 2 });
  }
  group.add(cloudGroup);

  const speedPhase1 = 1 / 68; // Smooth realistic 34s ride per leg
  const speedPhase2 = 1 / 72; // Slightly longer dramatic summit climb
  const _pt = new THREE.Vector3();

  const positionCabin = (cab: GondolaCabin, dt: number, elapsed: number, windMul: number) => {
    const line = cab.phase === 1 ? line1 : line2;
    const yawBase = cab.phase === 1 ? yawP1 : yawP2;
    const goingUp = cab.t < 0.5;
    const u = goingUp ? cab.t * 2 : (cab.t - 0.5) * 2;
    const curve = goingUp ? line.upCurve : line.downCurve;
    curve.getPoint(THREE.MathUtils.clamp(u, 0, 1), _pt);

    cab.root.position.copy(_pt);
    const cabinYaw = goingUp ? yawBase : yawBase + Math.PI;
    cab.root.rotation.y = cabinYaw;
    cab.worldX = _pt.x;
    cab.worldY = _pt.y - HANGER_DROP;
    cab.worldZ = _pt.z;
    cab.yaw = cabinYaw;

    // Gentle bump kick when rolling across tower sheave pulleys
    const towers = cab.phase === 1 ? PHASE1_TOWER_FRACS : PHASE2_TOWER_FRACS;
    for (const tf of towers) {
      if (Math.abs(u - tf) < 0.014) {
        cab.bumpKick = Math.max(cab.bumpKick, 0.055);
      }
    }
    cab.bumpKick *= Math.exp(-3.2 * dt);

    // Realistic damped pendulum swing (lateral wind roll + longitudinal pitch)
    cab.swingPhase += dt * 1.85;
    const targetZ = Math.sin(cab.swingPhase + cab.id) * 0.045 * windMul + cab.bumpKick * Math.sin(elapsed * 8);
    const targetX = Math.cos(cab.swingPhase * 0.75 + cab.id) * 0.03 * windMul + cab.bumpKick * 0.55;
    cab.swingZ = THREE.MathUtils.damp(cab.swingZ, targetZ, 5, dt);
    cab.swingX = THREE.MathUtils.damp(cab.swingX, targetX, 5, dt);
    cab.bodyPivot.rotation.z = cab.swingZ;
    cab.bodyPivot.rotation.x = cab.swingX;
  };

  // Initialize starting cabin positions
  for (const cab of cabins) {
    positionCabin(cab, 0.016, 0, 1);
  }

  return {
    group,
    stations,
    cabins,
    speedPhase1,
    speedPhase2,
    update: (dt: number, elapsed: number, weather: WeatherKind, lampGlow: number, px?: number, pz?: number) => {
      const windMul = weather === 'snow' ? 2.1 : weather === 'mist' ? 1.35 : weather === 'rain' ? 1.5 : 1.0;

      // Always keep cabin loop phase advancing smoothly
      for (let i = 0; i < cabins.length; i++) {
        const cab = cabins[i];
        const spd = cab.phase === 1 ? speedPhase1 : speedPhase2;
        cab.t = (cab.t + spd * dt) % 1;
      }

      if (px !== undefined && pz !== undefined) {
        const dx = px + 380;
        const dz = pz + 275;
        if (dx * dx + dz * dz > 360 * 360) return;
      }

      // Spin station bullwheels & tower pulley sheaves
      for (let i = 0; i < bullwheels.length; i++) bullwheels[i].rotation.z += dt * 0.85;
      for (let i = 0; i < pulleyWheels.length; i++) pulleyWheels[i].rotation.x += dt * 3.8;

      // Position & swing cabins when near Gulmarg corridor
      for (let i = 0; i < cabins.length; i++) {
        const cab = cabins[i];
        positionCabin(cab, dt, elapsed, windMul);
        cab.lampMat.emissiveIntensity = 0.25 + lampGlow * 1.8;
      }

      // Flutter Himalayan summit flags gently in mountain breeze
      for (let i = 0; i < flags.length; i++) {
        const flag = flags[i];
        flag.rotation.x = Math.sin(elapsed * 4.5 + i * 0.7) * 0.22 * windMul;
        flag.rotation.y = Math.cos(elapsed * 3.1 + i) * 0.14;
      }

      // Subtle living motion for station attendants & admiring tourists
      for (let i = 0; i < stationNpcs.length; i++) {
        const npc = stationNpcs[i];
        npc.head.rotation.y = Math.sin(elapsed * 0.7 + i * 2.1) * 0.25;
        npc.spine.rotation.x = Math.sin(elapsed * 1.8 + i) * 0.015;
      }

      // Drift soft alpine clouds around Apharwat Peak
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.mesh.position.x = c.baseX + Math.sin(elapsed * 0.04 * c.speed + c.phase) * 18;
        c.mesh.position.z = c.baseZ + Math.cos(elapsed * 0.03 * c.speed + c.phase) * 12;
      }
      cloudMat.opacity = weather === 'mist' ? 0.52 : weather === 'snow' ? 0.44 : 0.26;
    },
    applySeason: (season: SeasonKind) => {
      const baseColor = season === 'winter' ? '#e8eff7' : season === 'spring' ? '#3d524c' : '#4a5552';
      if (roofMats[0]) roofMats[0].color.set(baseColor);
      for (const sm of snowMats) {
        sm.color.set(season === 'summer' ? '#e5ecf2' : '#f4f8fc');
      }
    },
    getAltitudeM: (phase: 1 | 2, u: number) => {
      const clamped = THREE.MathUtils.clamp(u, 0, 1);
      return phase === 1
        ? Math.round(THREE.MathUtils.lerp(2650, 3080, clamped))
        : Math.round(THREE.MathUtils.lerp(3080, 3980, clamped));
    },
    getCabinSeatWorldPos: (cabin: GondolaCabin, outPos: THREE.Vector3) => {
      // Place player seated on right passenger bench (floor at worldY - 0.96)
      const rightX = Math.cos(cabin.yaw) * 0.56;
      const rightZ = -Math.sin(cabin.yaw) * 0.56;
      const backX = -Math.sin(cabin.yaw) * 0.35;
      const backZ = -Math.cos(cabin.yaw) * 0.35;
      outPos.set(cabin.worldX + rightX + backX, cabin.worldY - 0.92, cabin.worldZ + rightZ + backZ);
    },
    findNearestStation: (x: number, z: number, maxDist = 9.5) => {
      let best: GondolaStationDef | null = null;
      let bestD = maxDist;
      for (const st of stations) {
        const d = Math.hypot(x - st.x, z - st.z);
        if (d < bestD) {
          bestD = d;
          best = st;
        }
      }
      return best;
    },
    getExitPosition: (stationId) => {
      const st = stations.find((s) => s.id === stationId) ?? stations[0];
      return {
        x: st.x + 2.5,
        y: st.deckY + 0.05,
        z: st.z + 5.6,
        yaw: Math.PI,
      };
    },
  };
}
