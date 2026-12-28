import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import {
  groundHeightAt,
  RAIL_CORRIDOR_HALF_LEN,
  RAIL_CROSSING_X,
  RAIL_TRACK_Z,
  registerWalkableDeck,
  registerWalkableRamp,
  type ColliderBox,
} from './worldMath';
import type { NpcDialogueCategory, NpcVoicePersona } from './koshurDialogue';
import type { TrainRideHud, VehicleKind } from './types';
import { createKashmiriHouse } from './models';

export interface RailwayDoor {
  id: string;
  label: string;
  buildingId: string;
  buildingName: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  pivot: THREE.Group;
  collider: ColliderBox;
  isOpen: boolean;
  openFactor: number;
  closedAngle: number;
  openAngle: number;
}

export interface RailwayBuilding {
  id: string;
  name: string;
  x: number;
  z: number;
  baseY: number;
  yaw: number;
  cos: number;
  sin: number;
  halfW: number;
  halfD: number;
  maxY: number;
  roofGroup: THREE.Group;
  detailGroup: THREE.Group;
}

export interface RailwayPointAction {
  id: string;
  kind: 'ticket' | 'kahwa';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  targetId: string;
}

export interface RailwayNpcSpec {
  id: string;
  name: string;
  zoneId: string;
  persona: NpcVoicePersona;
  category: NpcDialogueCategory;
  uniformRole?: 'rail_staff' | 'tte' | 'vendor' | 'police' | 'woman';
  x: number;
  y: number;
  z: number;
  yaw: number;
  wanderRadius: number;
  shirtHex: string;
  isWoman?: boolean;
  isElder?: boolean;
}

export interface RailwayVehicleSpawn {
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  color?: string;
}

export type TrainPhase = 'approaching' | 'dwelling' | 'departing';

export interface TrainCoachRef {
  coachIndex: number;
  localZOffset: number; // local X along track (train faces +X or -X)
  leftDoors: THREE.Mesh[];
  rightDoors: THREE.Mesh[];
}

export interface KashmirTrainInstance {
  id: string;
  name: string;
  routeLabel: string;
  platform: 1 | 2;
  trackZ: number;
  direction: 1 | -1; // +1 = Eastbound (-420 -> +420), -1 = Westbound (+420 -> -420)
  root: THREE.Group;
  posX: number;
  speed: number; // m/s signed magnitude (>=0)
  phase: TrainPhase;
  dwellTimer: number;
  doorOpen: number; // 0..1
  announcedApproach: boolean;
  announcedDepart: boolean;
  wheels: THREE.Object3D[];
  coaches: TrainCoachRef[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  interiorLightMat: THREE.MeshStandardMaterial;
}

export interface RailwaySystem {
  doors: RailwayDoor[];
  buildings: RailwayBuilding[];
  actionPoints: RailwayPointAction[];
  npcs: RailwayNpcSpec[];
  vehicleSpawns: RailwayVehicleSpawn[];
  trains: KashmirTrainInstance[];
  isCrossingClosed: () => boolean;
  getBoardableTrainNear: (
    px: number,
    py: number,
    pz: number,
  ) => { train: KashmirTrainInstance; coachNumber: number; dist: number } | null;
  getSeatedWorldPosition: (
    trainId: string,
    coachNumber: number,
    outPos: THREE.Vector3,
    outLookDir: THREE.Vector3,
  ) => void;
  getAlightPosition: (trainId: string, coachNumber: number, outPos: THREE.Vector3) => void;
  getTrainRideHud: (trainId: string, coachNumber: number) => TrainRideHud | null;
  update: (
    dt: number,
    timeOfDay: number,
    onStationEvent?: (evt: { type: 'horn' | 'arrive' | 'depart'; trainName: string; platform: 1 | 2 }) => void,
    elapsed?: number,
    px?: number,
    pz?: number,
  ) => void;
}

function makeStationSignTexture(
  primaryText: string,
  secondaryText: string,
  bgColor = '#facc15',
  fgColor = '#111827',
  borderColor = '#1f2937',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(primaryText, 256, 76);
  ctx.font = '600 32px sans-serif';
  ctx.fillText(secondaryText, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLedBoardTexture(line1: string, line2: string, accent = '#f59e0b'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 30px monospace';
  ctx.fillText(line1, 256, 52);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(line2, 256, 98);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function redrawLedBoard(tex: THREE.CanvasTexture, line1: string, line2: string, accent = '#fbbf24') {
  const canvas = tex.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 29px monospace';
  ctx.fillText(line1, 256, 52);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 25px monospace';
  ctx.fillText(line2, 256, 98);
  tex.needsUpdate = true;
}

export function createNawgamRailwaySystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
): RailwaySystem {
  const group = new THREE.Group();
  group.name = 'NawgamRailwayStation';
  scene.add(group);

  const doors: RailwayDoor[] = [];
  const buildings: RailwayBuilding[] = [];
  const actionPoints: RailwayPointAction[] = [];
  const npcs: RailwayNpcSpec[] = [];
  const vehicleSpawns: RailwayVehicleSpawn[] = [];

  const stationCX = -95;
  const stationCZ = 288;
  const baseY = groundHeightAt(stationCX, stationCZ); // ~2.20m
  const platY = baseY + 0.65;

  const pushCollider = (minX: number, maxX: number, minZ: number, maxZ: number, height: number, minY?: number) => {
    const c: ColliderBox = { minX, maxX, minZ, maxZ, height, minY };
    colliders.push(c);
    return c;
  };

  // Shared PBR Materials (realistic Kashmiri brick, cedar wood, weathered concrete, steel, tin)
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.14,
    color: '#c97a63',
    roughness: 0.86,
  });
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    color: '#e5ddd0',
    roughness: 0.88,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: '#9e978b',
    roughness: 0.84,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeck,
    color: '#6b4226',
    roughness: 0.78,
  });
  const roofTinMat = new THREE.MeshStandardMaterial({
    color: '#235347', // Classic Kashmiri deep heritage green sloped tin roof
    roughness: 0.56,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });
  const platformSlabMat = new THREE.MeshStandardMaterial({
    map: textures.cobble,
    color: '#9ca3af',
    roughness: 0.9,
  });
  const asphaltApronMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.84,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.42,
    metalness: 0.72,
  });
  const lightSteelMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.38,
    metalness: 0.65,
  });
  const yellowSafetyMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.7,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#cde7f5',
    transparent: true,
    opacity: 0.44,
    roughness: 0.08,
    metalness: 0.1,
  });
  const warmLightStripMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // =========================================================================
  // 1. FORECOURT & TAXI/AUTO PARKING PLAZA
  // =========================================================================
  const forecourtApron = new THREE.Mesh(new THREE.BoxGeometry(58, 0.22, 24), asphaltApronMat);
  forecourtApron.position.set(stationCX, baseY + 0.04, 270);
  forecourtApron.receiveShadow = true;
  group.add(forecourtApron);

  // Parking bay white stripes
  const lineMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 });
  for (let i = 0; i < 6; i++) {
    const lx = stationCX - 22 + i * 4.4;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 4.6), lineMat);
    stripe.position.set(lx, baseY + 0.16, 265);
    group.add(stripe);
  }

  // Flagpole outside station forecourt
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8.5, 10), lightSteelMat);
  flagPole.position.set(stationCX + 19, baseY + 4.25, 277);
  flagPole.castShadow = true;
  const flagBanner = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.3, 0.05),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7 }),
  );
  flagBanner.position.set(stationCX + 20.2, baseY + 7.7, 277);
  group.add(flagPole, flagBanner);

  // =========================================================================
  // 2. MAIN NOWGAM RAILWAY STATION BUILDING (ENTERABLE CONCOURSE, TICKET HALL, WAITING ROOMS)
  // =========================================================================
  const bHalfW = 17;
  const bHalfD = 7;
  const wallH = 5.4;
  const wallT = 0.45;
  const buildingRoot = new THREE.Group();
  buildingRoot.position.set(stationCX, baseY, stationCZ);
  group.add(buildingRoot);

  const roofGroup = new THREE.Group();
  const detailGroup = new THREE.Group();
  buildingRoot.add(roofGroup, detailGroup);

  // Station Floor Slab
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(bHalfW * 2, 0.28, bHalfD * 2),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 }),
  );
  floorMesh.position.set(0, 0.09, 0);
  floorMesh.receiveShadow = true;
  buildingRoot.add(floorMesh);

  registerWalkableDeck({
    x: stationCX,
    z: stationCZ,
    hw: bHalfW + 0.4,
    hd: bHalfD + 0.4,
    cos: 1,
    sin: 0,
    topY: baseY + 0.23,
  });

  // Helper to add structural walls (local coords relative to stationCX, baseY, stationCZ)
  const addStationWall = (lx: number, lz: number, w: number, h: number, d: number, mat: THREE.Material = brickMat, withCol = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(lx, h * 0.5 + 0.18, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    buildingRoot.add(m);
    if (withCol) {
      pushCollider(
        stationCX + lx - w * 0.5,
        stationCX + lx + w * 0.5,
        stationCZ + lz - d * 0.5,
        stationCZ + lz + d * 0.5,
        baseY + h + 0.4,
        baseY,
      );
    }
    return m;
  };

  // Side walls (East & West)
  addStationWall(-bHalfW + wallT * 0.5, 0, wallT, wallH, bHalfD * 2, brickMat);
  addStationWall(bHalfW - wallT * 0.5, 0, wallT, wallH, bHalfD * 2, brickMat);

  // North Wall (Forecourt side, lz = -bHalfD) with central 3.6m Entrance Doorway
  addStationWall(-9.4, -bHalfD + wallT * 0.5, 15.2, wallH, wallT, brickMat);
  addStationWall(9.4, -bHalfD + wallT * 0.5, 15.2, wallH, wallT, brickMat);
  addStationWall(0, -bHalfD + wallT * 0.5, 3.6, 2.1, wallT, stoneTrimMat, false); // Transom above entrance
  const transomN = buildingRoot.children[buildingRoot.children.length - 1] as THREE.Mesh;
  transomN.position.y = wallH - 1.05 + 0.18;

  // South Wall (Platform 1 side, lz = +bHalfD) with central 3.6m Platform Exit Doorway
  addStationWall(-9.4, bHalfD - wallT * 0.5, 15.2, wallH, wallT, brickMat);
  addStationWall(9.4, bHalfD - wallT * 0.5, 15.2, wallH, wallT, brickMat);
  addStationWall(0, bHalfD - wallT * 0.5, 3.6, 2.1, wallT, stoneTrimMat, false);
  const transomS = buildingRoot.children[buildingRoot.children.length - 1] as THREE.Mesh;
  transomS.position.y = wallH - 1.05 + 0.18;

  // Window openings visuals along North & South walls
  for (const lz of [-bHalfD - 0.04, bHalfD + 0.04]) {
    for (const wx of [-12.5, -6.5, 6.5, 12.5]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.2), woodMat);
      frame.position.set(wx, 2.55, lz);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 0.08), glassMat);
      pane.position.set(wx, 2.55, lz);
      buildingRoot.add(frame, pane);
    }
  }

  // Hinged Entrance Doors (Front North Door & Platform 1 South Door)
  const addStationDoor = (id: string, label: string, lx: number, lz: number, openAngle: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx - 1.7, 0.23, lz);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.12), woodMat);
    doorLeaf.position.set(1.7, 1.6, 0);
    const glassWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.6, 0.14), glassMat);
    glassWin.position.set(1.7, 2.0, 0);
    pivot.add(doorLeaf, glassWin);
    // Start open by default so player/NPCs can walk right through freely, toggleable via E!
    pivot.rotation.y = openAngle;
    buildingRoot.add(pivot);

    const col = pushCollider(
      stationCX + lx - 1.7,
      stationCX + lx + 1.7,
      stationCZ + lz - 0.25,
      stationCZ + lz + 0.25,
      baseY + 3.4,
      baseY,
    );
    col.disabled = true;

    doors.push({
      id,
      label,
      buildingId: 'nowgam_station_building',
      buildingName: 'Nowgam Railway Station',
      worldX: stationCX + lx,
      worldY: baseY + 1.6,
      worldZ: stationCZ + lz,
      pivot,
      collider: col,
      isOpen: true,
      openFactor: 1,
      closedAngle: 0,
      openAngle,
    });
  };
  addStationDoor('nowgam_front_door', 'Station Forecourt Door', 0, -bHalfD + 0.22, -Math.PI * 0.48);
  addStationDoor('nowgam_plat_door', 'Platform 1 Exit Door', 0, bHalfD - 0.22, Math.PI * 0.48);

  // Portico Entrance (North side, lz = -9.6..-7)
  const porticoSlab = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.24, 4.4), stoneTrimMat);
  porticoSlab.position.set(0, 0.12, -bHalfD - 2.1);
  porticoSlab.receiveShadow = true;
  buildingRoot.add(porticoSlab);
  for (const px of [-4.4, -2.1, 2.1, 4.4]) {
    const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.8, 12), stoneTrimMat);
    colMesh.position.set(px, 2.64, -bHalfD - 3.6);
    colMesh.castShadow = true;
    buildingRoot.add(colMesh);
  }
  const porticoHeader = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.35, 4.6), wallPlasterMat);
  porticoHeader.position.set(0, 5.4, -bHalfD - 2.1);
  porticoHeader.castShadow = true;
  buildingRoot.add(porticoHeader);

  // Main Facade Signboard "NOWGAM RAILWAY STATION / نوگام"
  const mainSignTex = makeStationSignTexture('NOWGAM  نوگام', 'NORTHERN RAILWAY · SRINAGAR', '#facc15', '#111827', '#1e293b');
  const mainSignMat = new THREE.MeshStandardMaterial({ map: mainSignTex, roughness: 0.42 });
  const mainSign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.25, 0.18), mainSignMat);
  mainSign.position.set(0, 5.45, -bHalfD - 4.45);
  buildingRoot.add(mainSign);

  // Sloped Kashmiri Heritage Gable Roof (placed inside roofGroup so entering hides roof cleanly!)
  const roofPitchL = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.28, 9.2), roofTinMat);
  roofPitchL.position.set(0, wallH + 1.55, -4.1);
  roofPitchL.rotation.x = Math.PI * 0.17;
  roofPitchL.castShadow = true;
  const roofPitchR = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.28, 9.2), roofTinMat);
  roofPitchR.position.set(0, wallH + 1.55, 4.1);
  roofPitchR.rotation.x = -Math.PI * 0.17;
  roofPitchR.castShadow = true;
  const gableFillW = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), wallPlasterMat);
  gableFillW.rotation.y = Math.PI / 4;
  gableFillW.scale.set(0.06, 1, 1.38);
  gableFillW.position.set(-bHalfW + 0.25, wallH + 1.15, 0);
  const gableFillE = gableFillW.clone();
  gableFillE.position.x = bHalfW - 0.25;
  roofGroup.add(roofPitchL, roofPitchR, gableFillW, gableFillE);

  // Interior Rooms & Partition Walls (with wide open doorways so player walks through!)
  // West Wing = Waiting Room (lx = -17..-5.5), Center = Concourse & Ticket Counter (lx = -5.5..+5.5), East Wing = Station Master & Facilities (+5.5..+17)
  addStationWall(-5.5, -4.4, 0.28, wallH - 0.3, 5.2, wallPlasterMat);
  addStationWall(-5.5, 4.4, 0.28, wallH - 0.3, 5.2, wallPlasterMat);
  addStationWall(5.5, -4.4, 0.28, wallH - 0.3, 5.2, wallPlasterMat);
  addStationWall(5.5, 4.4, 0.28, wallH - 0.3, 5.2, wallPlasterMat);

  // Ticket Booking Counter inside Center Hall (against West/North-West partition, leaving center corridor wide open!)
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 1.25), woodMat);
  counterBase.position.set(-2.8, 0.8, -3.2);
  counterBase.castShadow = true;
  const counterGlass = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.08), glassMat);
  counterGlass.position.set(-2.8, 1.95, -2.62);
  const counterSignTex = makeStationSignTexture('TICKET COUNTER', 'BUDGAM ₹40 · BARAMULLA ₹90 · BANIHAL ₹120', '#1e293b', '#facc15', '#f59e0b');
  const counterSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.68, 0.12),
    new THREE.MeshStandardMaterial({ map: counterSignTex, emissive: '#fbbf24', emissiveIntensity: 0.18 }),
  );
  counterSign.position.set(-2.8, 2.85, -2.62);
  // 2 Monitors on counter
  for (const mx of [-3.6, -2.0]) {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.06), steelMat);
    mon.position.set(mx, 1.56, -3.15);
    detailGroup.add(mon);
  }
  detailGroup.add(counterBase, counterGlass, counterSign);
  pushCollider(stationCX - 5.0, stationCX - 0.6, stationCZ - 3.9, stationCZ - 2.5, baseY + 2.4, baseY);

  // Register Interactive Ticket Counter Point Action
  actionPoints.push({
    id: 'nowgam_ticket_counter',
    kind: 'ticket',
    label: 'Buy Kashmir Valley Train Ticket (Budgam / Baramulla / Banihal)',
    x: stationCX - 2.8,
    y: baseY + 0.25,
    z: stationCZ - 1.4,
    radius: 3.1,
    targetId: 'nowgam_ticket_counter',
  });

  // Waiting Room Benches (West Wing, lx = -14.5..-7.5)
  for (const bz of [-3.6, 0.2, 3.8]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.65), lightSteelMat);
    benchSeat.position.set(-11.2, 0.68, bz);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.52, 0.1), lightSteelMat);
    benchBack.position.set(-11.2, 1.0, bz - 0.28);
    detailGroup.add(benchSeat, benchBack);
    pushCollider(stationCX - 14.0, stationCX - 8.4, stationCZ + bz - 0.36, stationCZ + bz + 0.36, baseY + 1.2, baseY);
  }
  const waitSignTex = makeStationSignTexture('WAITING ROOM', 'PASSENGER LOUNGE · विश्राम कक्ष', '#1e3a8a', '#f8fafc', '#93c5fd');
  const waitSign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 0.1), new THREE.MeshStandardMaterial({ map: waitSignTex }));
  waitSign.position.set(-5.65, 3.6, 0);
  waitSign.rotation.y = Math.PI / 2;
  detailGroup.add(waitSign);

  // Station Master Desk + Drinking Water Kiosk + Restroom signage (East Wing)
  const smDesk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.1), woodMat);
  smDesk.position.set(11.5, 0.68, -2.5);
  detailGroup.add(smDesk);
  pushCollider(stationCX + 10.2, stationCX + 12.8, stationCZ - 3.05, stationCZ - 1.95, baseY + 1.2, baseY);

  const waterCooler = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 0.9), lightSteelMat);
  waterCooler.position.set(11.2, 0.9, 4.4);
  const waterSignTex = makeStationSignTexture('DRINKING WATER', 'WASHROOMS & RESTROOMS →', '#0369a1', '#ffffff', '#bae6fd');
  const waterSign = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 0.1), new THREE.MeshStandardMaterial({ map: waterSignTex }));
  waterSign.position.set(11.2, 2.35, 4.85);
  detailGroup.add(waterCooler, waterSign);

  // Ceiling Interior Light Strips
  for (const lx of [-11, 0, 11]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.32), warmLightStripMat);
    strip.position.set(lx, wallH - 0.1, 0);
    detailGroup.add(strip);
  }

  buildings.push({
    id: 'nowgam_station_building',
    name: 'Nowgam Railway Station',
    x: stationCX,
    z: stationCZ,
    baseY,
    yaw: 0,
    cos: 1,
    sin: 0,
    halfW: bHalfW,
    halfD: bHalfD,
    maxY: baseY + wallH + 3.2,
    roofGroup,
    detailGroup,
  });

  // =========================================================================
  // 3. PLATFORMS 1 & 2, SHELTERS, CLOCKS, LED BOARDS, CCTV & FOOT-OVERBRIDGE
  // =========================================================================
  const platLen = 112; // x = -151 .. -39
  const plat1CZ = 304; // z = 298 .. 310 (track 1 at 316)
  const plat2CZ = 342; // z = 337 .. 347 (track 3 at 332)

  // Live Clock Hand References & LED Textures
  const clockMinuteHands: THREE.Object3D[] = [];
  const clockHourHands: THREE.Object3D[] = [];
  const ledP1Tex = makeLedBoardTexture('74621 BARAMULLA - BANIHAL', 'PF 1 · ARRIVING ON TIME');
  const ledP2Tex = makeLedBoardTexture('74624 BANIHAL - BARAMULLA', 'PF 2 · SCHEDULED SERVICE');

  const createStationClock = (x: number, y: number, z: number) => {
    const clk = new THREE.Group();
    clk.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.24, 20), steelMat);
    body.rotation.x = Math.PI / 2;
    const dialMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e2e8f0', emissiveIntensity: 0.2 });
    const dial1 = new THREE.Mesh(new THREE.CircleGeometry(0.39, 20), dialMat);
    dial1.position.z = 0.13;
    const dial2 = new THREE.Mesh(new THREE.CircleGeometry(0.39, 20), dialMat);
    dial2.rotation.y = Math.PI;
    dial2.position.z = -0.13;
    clk.add(body, dial1, dial2);

    const handMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.29), handMat);
    hourHand.geometry.translate(0, 0.08, 0);
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.31, 0.3), handMat);
    minHand.geometry.translate(0, 0.12, 0);
    clk.add(hourHand, minHand);
    clockHourHands.push(hourHand);
    clockMinuteHands.push(minHand);
    group.add(clk);
  };

  const createCctvCamera = (x: number, y: number, z: number, yaw = 0) => {
    const cam = new THREE.Group();
    cam.position.set(x, y, z);
    cam.rotation.y = yaw;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.45), lightSteelMat);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.32), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
    body.position.set(0, -0.08, 0.24);
    body.rotation.x = 0.35;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), steelMat);
    lens.rotation.x = Math.PI / 2 + 0.35;
    lens.position.set(0, -0.13, 0.39);
    cam.add(arm, body, lens);
    group.add(cam);
  };

  const createNowgamBoard = (x: number, z: number, yaw = 0) => {
    const board = new THREE.Group();
    board.position.set(x, platY, z);
    board.rotation.y = yaw;
    for (const px of [-1.7, 1.7]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.8, 8), steelMat);
      post.position.set(px, 1.4, 0);
      post.castShadow = true;
      board.add(post);
    }
    const tex = makeStationSignTexture('NOWGAM   نوگام', 'नौगाम · ELEV 1587m', '#facc15', '#111827', '#1e293b');
    const face = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 0.14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
    face.position.set(0, 2.35, 0);
    face.castShadow = true;
    board.add(face);
    group.add(board);
  };

  const buildPlatform = (
    platNum: 1 | 2,
    cz: number,
    widthD: number,
    edgeZOffset: number,
    ledTex: THREE.CanvasTexture,
  ) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(platLen, 0.72, widthD), platformSlabMat);
    slab.position.set(stationCX, baseY + 0.29, cz);
    slab.receiveShadow = true;
    group.add(slab);

    // Yellow Tactile Edge Strip facing track
    const strip = new THREE.Mesh(new THREE.BoxGeometry(platLen - 0.6, 0.04, 0.48), yellowSafetyMat);
    strip.position.set(stationCX, platY + 0.01, cz + edgeZOffset);
    group.add(strip);

    registerWalkableDeck({
      x: stationCX,
      z: cz,
      hw: platLen * 0.5,
      hd: widthD * 0.5,
      cos: 1,
      sin: 0,
      topY: platY,
    });

    // Gentle Access Ramps at East & West ends of platform (4m wide sloped ramp along X -> use rotated WalkableRamp)
    for (const dir of [-1, 1]) {
      const rx = stationCX + dir * (platLen * 0.5 + 2.2);
      const rampGeo = new THREE.BoxGeometry(4.6, 0.68, widthD * 0.55);
      const rampMesh = new THREE.Mesh(rampGeo, platformSlabMat);
      rampMesh.position.set(rx, baseY + 0.18, cz);
      rampMesh.rotation.z = dir * -0.14;
      rampMesh.receiveShadow = true;
      group.add(rampMesh);
      registerWalkableRamp({
        x: rx,
        z: cz,
        hw: widthD * 0.28,
        hd: 2.3,
        cos: 0,
        sin: dir,
        yStart: baseY,
        yEnd: platY,
      });
    }

    // Platform Shelters (2 bays on Platform 1, 1 large central bay on Platform 2)
    const shelterXs = platNum === 1 ? [-118, -72] : [-95];
    for (const sx of shelterXs) {
      for (const cxOff of [-9, 0, 9]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.1, 10), steelMat);
        col.position.set(sx + cxOff, platY + 2.05, cz);
        col.castShadow = true;
        group.add(col);
      }
      const roofL = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 3.6), roofTinMat);
      roofL.position.set(sx, platY + 4.25, cz - 1.55);
      roofL.rotation.x = 0.18;
      roofL.castShadow = true;
      const roofR = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 3.6), roofTinMat);
      roofR.position.set(sx, platY + 4.25, cz + 1.55);
      roofR.rotation.x = -0.18;
      roofR.castShadow = true;
      const tube = new THREE.Mesh(new THREE.BoxGeometry(18, 0.08, 0.24), warmLightStripMat);
      tube.position.set(sx, platY + 3.92, cz);
      group.add(roofL, roofR, tube);

      // Platform Steel Benches under shelter
      for (const bxOff of [-5, 5]) {
        const bSeat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.58), lightSteelMat);
        bSeat.position.set(sx + bxOff, platY + 0.48, cz);
        const bBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.08), lightSteelMat);
        bBack.position.set(sx + bxOff, platY + 0.78, cz - (platNum === 1 ? 0.25 : -0.25));
        group.add(bSeat, bBack);
      }
    }

    // Yellow "NOWGAM / نوگام" boards at both ends
    createNowgamBoard(stationCX - 46, cz, 0);
    createNowgamBoard(stationCX + 46, cz, 0);

    // Live LED Display Board & Hanging Station Clock & CCTV
    const ledBox = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.05, 0.24),
      new THREE.MeshStandardMaterial({ map: ledTex, emissive: '#ffffff', emissiveMap: ledTex, emissiveIntensity: 0.55 }),
    );
    ledBox.position.set(stationCX - 18, platY + 3.25, cz);
    group.add(ledBox);

    const pBadgeTex = makeStationSignTexture(`PLATFORM ${platNum}`, platNum === 1 ? 'TO BANIHAL / QAZIGUND' : 'TO BARAMULLA / BUDGAM', '#1e293b', '#f8fafc', '#facc15');
    const pBadge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.75, 0.18), new THREE.MeshStandardMaterial({ map: pBadgeTex }));
    pBadge.position.set(stationCX + 2, platY + 3.35, cz);
    group.add(pBadge);

    createStationClock(stationCX - 2, platY + 3.35, cz);
    createCctvCamera(stationCX - 26, platY + 3.7, cz, platNum === 1 ? 0.5 : -2.6);
    createCctvCamera(stationCX + 22, platY + 3.7, cz, platNum === 1 ? -0.5 : 2.6);
  };

  buildPlatform(1, plat1CZ, 12, 5.4, ledP1Tex);
  buildPlatform(2, plat2CZ, 10, -4.4, ledP2Tex);

  // Concourse -> Platform 1 transition ramp (baseY + 0.23 -> platY = baseY + 0.65)
  const concRamp = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 3.2), platformSlabMat);
  concRamp.position.set(stationCX, baseY + 0.32, 296.6);
  concRamp.rotation.x = -0.14;
  group.add(concRamp);
  registerWalkableRamp({
    x: stationCX,
    z: 296.6,
    hw: 2.5,
    hd: 1.6,
    cos: 1,
    sin: 0,
    yStart: baseY + 0.23,
    yEnd: platY,
  });

  // Platform 1 Kahwa & Chai Kiosk Stall (x = -126, z = 301.5)
  const stallBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 2.0), woodMat);
  stallBase.position.set(-126, platY + 0.55, 301.5);
  stallBase.castShadow = true;
  const stallRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 2.4), roofTinMat);
  stallRoof.position.set(-126, platY + 2.65, 301.5);
  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-0.85, 0.85]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), steelMat);
      p.position.set(-126 + sx, platY + 1.3, 301.5 + sz);
      group.add(p);
    }
  }
  const samovar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.16, 0.68, 12),
    new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.78, roughness: 0.25 }),
  );
  samovar.position.set(-126, platY + 1.45, 301.5);
  const teaSignTex = makeStationSignTexture('KASHMIRI KAHWA & CHAI', 'HOT SAFFRON KAHWA · ₹60', '#9a3412', '#fef3c7', '#f59e0b');
  const teaSign = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.1), new THREE.MeshStandardMaterial({ map: teaSignTex }));
  teaSign.position.set(-126, platY + 2.38, 302.55);
  group.add(stallBase, stallRoof, samovar, teaSign);
  pushCollider(-127.6, -124.4, 300.5, 302.5, platY + 2.6, platY);

  actionPoints.push({
    id: 'nowgam_platform_kahwa',
    kind: 'kahwa',
    label: 'Drink Steaming Kashmiri Kahwa & Noon Chai (₹60)',
    x: -126,
    y: platY,
    z: 303.6,
    radius: 2.8,
    targetId: 'kahwa_lal',
  });

  // Foot-Overbridge (FOB) spanning Platform 1 -> Platform 2 above all 3 tracks & OHE (x = -56)
  const fobX = -56;
  const fobDeckY = baseY + 6.45;
  const fobSpan = 34; // z = 307 .. 341
  const fobBridge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.34, fobSpan), lightSteelMat);
  fobBridge.position.set(fobX, fobDeckY - 0.17, 324);
  fobBridge.castShadow = true;
  fobBridge.receiveShadow = true;
  group.add(fobBridge);
  for (const sx of [-1.7, 1.7]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, fobSpan), steelMat);
    rail.position.set(fobX + sx, fobDeckY + 0.58, 324);
    group.add(rail);
  }
  const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, fobSpan), roofTinMat);
  fobRoof.position.set(fobX, fobDeckY + 2.65, 324);
  group.add(fobRoof);
  registerWalkableDeck({ x: fobX, z: 324, hw: 1.8, hd: fobSpan * 0.5, cos: 1, sin: 0, topY: fobDeckY });

  // Support towers + Walkable Stairs connecting Platform 1 (z = 301..307) & Platform 2 (z = 341..347)
  const buildFobStair = (zStartPlat: number, zTopBridge: number, dirZ: 1 | -1) => {
    const zMid = (zStartPlat + zTopBridge) * 0.5;
    const horizLen = Math.abs(zTopBridge - zStartPlat);
    const rise = fobDeckY - platY;
    const diagLen = Math.hypot(horizLen, rise);
    const stairSlab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, diagLen), lightSteelMat);
    stairSlab.position.set(fobX, (platY + fobDeckY) * 0.5 - 0.12, zMid);
    stairSlab.rotation.x = dirZ > 0 ? -Math.atan2(rise, horizLen) : Math.atan2(rise, horizLen);
    stairSlab.castShadow = true;
    group.add(stairSlab);

    for (const sx of [-1.6, 1.6]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, fobDeckY - baseY + 0.4, 0.28), steelMat);
      col.position.set(fobX + sx, (baseY + fobDeckY) * 0.5, zTopBridge);
      col.castShadow = true;
      group.add(col);
    }

    registerWalkableRamp({
      x: fobX,
      z: zMid,
      hw: 1.6,
      hd: horizLen * 0.5,
      cos: 1,
      sin: 0,
      yStart: dirZ > 0 ? platY : fobDeckY,
      yEnd: dirZ > 0 ? fobDeckY : platY,
    });
  };
  buildFobStair(300.5, 307.2, 1);  // Platform 1 south climb up to FOB
  buildFobStair(340.8, 347.5, -1); // Platform 2 north descent/climb

  // =========================================================================
  // 4. 3 BROAD-GAUGE TRACKS (INSTANCED SLEEPERS + STEEL RAILS + OHE + SIGNALS)
  // =========================================================================
  const trackTotalLen = RAIL_CORRIDOR_HALF_LEN * 2; // 920m
  const ballastMat = new THREE.MeshStandardMaterial({
    map: textures.dirt,
    color: '#6b7280',
    roughness: 0.96,
  });
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.88,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.26,
    metalness: 0.88,
  });
  const copperWireMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.4,
    metalness: 0.82,
  });

  // Ballast beds & Continuous Steel Rails for all 3 tracks
  const sleeperPositions: { x: number; z: number }[] = [];
  const sleeperStep = 1.45;
  for (const tz of RAIL_TRACK_Z) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(trackTotalLen, 0.26, 3.6), ballastMat);
    bed.position.set(0, baseY + 0.08, tz);
    bed.receiveShadow = true;
    group.add(bed);

    for (const rz of [-0.84, 0.84]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(trackTotalLen, 0.14, 0.1), railMat);
      rail.position.set(0, baseY + 0.29, tz + rz);
      rail.receiveShadow = true;
      group.add(rail);
    }

    for (let sx = -RAIL_CORRIDOR_HALF_LEN + 2; sx <= RAIL_CORRIDOR_HALF_LEN - 2; sx += sleeperStep) {
      sleeperPositions.push({ x: sx, z: tz });
    }
  }

  // Instanced Concrete Sleepers across all 3 tracks (1 draw call!)
  if (sleeperPositions.length > 0) {
    const slGeo = new THREE.BoxGeometry(0.28, 0.12, 2.55);
    const slInst = new THREE.InstancedMesh(slGeo, sleeperMat, sleeperPositions.length);
    const dummy = new THREE.Object3D();
    sleeperPositions.forEach((sp, i) => {
      dummy.position.set(sp.x, baseY + 0.19, sp.z);
      dummy.updateMatrix();
      slInst.setMatrixAt(i, dummy.matrix);
    });
    slInst.computeBoundingSphere();
    slInst.receiveShadow = true;
    group.add(slInst);
  }

  // Overhead Electrification (OHE) Masts (InstancedMesh) & Catenary Wires
  const oheXs: number[] = [];
  for (let mx = -448; mx <= 448; mx += 32) {
    // Keep away from level crossing roadway at x = -20
    if (Math.abs(mx - RAIL_CROSSING_X) < 10) continue;
    oheXs.push(mx);
  }
  if (oheXs.length > 0) {
    const mastGeo = new THREE.BoxGeometry(0.24, 6.4, 0.24);
    const mastInst = new THREE.InstancedMesh(mastGeo, lightSteelMat, oheXs.length * 2);
    const portalGeo = new THREE.BoxGeometry(0.2, 0.22, 22);
    const portalInst = new THREE.InstancedMesh(portalGeo, lightSteelMat, oheXs.length);
    const dummy = new THREE.Object3D();
    oheXs.forEach((mx, i) => {
      // North & South portals flanking the 3 tracks (z = 313 and z = 335)
      dummy.position.set(mx, baseY + 3.2, 312.8);
      dummy.updateMatrix();
      mastInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(mx, baseY + 3.2, 335.2);
      dummy.updateMatrix();
      mastInst.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.set(mx, baseY + 6.1, 324);
      dummy.updateMatrix();
      portalInst.setMatrixAt(i, dummy.matrix);
    });
    mastInst.castShadow = true;
    mastInst.computeBoundingSphere();
    portalInst.computeBoundingSphere();
    group.add(mastInst, portalInst);
  }

  // Overhead Contact & Catenary Messenger Wires over each track
  for (const tz of RAIL_TRACK_Z) {
    const contactWire = new THREE.Mesh(new THREE.BoxGeometry(trackTotalLen, 0.035, 0.035), copperWireMat);
    contactWire.position.set(0, baseY + 5.35, tz);
    const messengerWire = new THREE.Mesh(new THREE.BoxGeometry(trackTotalLen, 0.03, 0.03), copperWireMat);
    messengerWire.position.set(0, baseY + 5.95, tz);
    group.add(contactWire, messengerWire);
  }

  // Color-Light 3-Aspect Railway Signals (Track 1 East & Track 3 West)
  const makeRailSignal = (x: number, z: number, facingYaw: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, baseY, z);
    sg.rotation.y = facingYaw;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.6, 8), lightSteelMat);
    post.position.y = 2.3;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, 0.35), steelMat);
    head.position.y = 4.65;
    const redMat = new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#ef4444', emissiveIntensity: 0.15 });
    const yelMat = new THREE.MeshStandardMaterial({ color: '#422006', emissive: '#facc15', emissiveIntensity: 0.15 });
    const grnMat = new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#22c55e', emissiveIntensity: 1.6 });
    const redL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), redMat);
    redL.position.set(0, 5.02, 0.18);
    const yelL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), yelMat);
    yelL.position.set(0, 4.65, 0.18);
    const grnL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), grnMat);
    grnL.position.set(0, 4.28, 0.18);
    sg.add(post, head, redL, yelL, grnL);
    group.add(sg);
    return { redMat, yelMat, grnMat };
  };
  const sigP1East = makeRailSignal(-34, 313.2, -Math.PI / 2);
  const sigP2West = makeRailSignal(-156, 334.8, Math.PI / 2);

  // =========================================================================
  // 5. ANIMATED RAILWAY LEVEL CROSSING AT x = -20 (x = RAIL_CROSSING_X)
  // =========================================================================
  const crossingApron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.25, 25), asphaltApronMat);
  crossingApron.position.set(RAIL_CROSSING_X, baseY + 0.18, 324);
  crossingApron.receiveShadow = true;
  group.add(crossingApron);

  // Gateman Cabin
  const gateCabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.0, 3.2), wallPlasterMat);
  gateCabin.position.set(RAIL_CROSSING_X + 8.5, baseY + 1.5, 310);
  gateCabin.castShadow = true;
  const gateRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.25, 3.8), roofTinMat);
  gateRoof.position.set(RAIL_CROSSING_X + 8.5, baseY + 3.12, 310);
  group.add(gateCabin, gateRoof);
  pushCollider(RAIL_CROSSING_X + 6.8, RAIL_CROSSING_X + 10.2, 308.4, 311.6, baseY + 3.3, baseY);

  // Dual Animated Boom Barriers (North z=311.2, South z=336.8)
  const makeBoomGate = (gx: number, gz: number, dirX: 1 | -1) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, 0.45), yellowSafetyMat);
    post.position.set(gx, baseY + 0.68, gz);
    const armPivot = new THREE.Group();
    armPivot.position.set(gx, baseY + 1.15, gz);
    const segLen = 1.4;
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 0.13, 0.1),
        new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#dc2626' : '#f8fafc', roughness: 0.4 }),
      );
      seg.position.set(dirX * (s * segLen + segLen * 0.5), 0, 0);
      seg.castShadow = true;
      armPivot.add(seg);
    }
    const warnLampMat = new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#ef4444', emissiveIntensity: 0.2 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), warnLampMat);
    lamp.position.set(gx, baseY + 1.65, gz);
    group.add(post, armPivot, lamp);

    const col = pushCollider(
      RAIL_CROSSING_X - 4.5,
      RAIL_CROSSING_X + 4.5,
      gz - 0.3,
      gz + 0.3,
      baseY + 1.8,
      baseY,
    );
    col.disabled = true;
    return { armPivot, dirX, warnLampMat, collider: col };
  };
  const boomNorth = makeBoomGate(RAIL_CROSSING_X - 4.6, 311.2, 1);
  const boomSouth = makeBoomGate(RAIL_CROSSING_X + 4.6, 336.8, -1);
  let crossingFactor = 0; // 0 = open (raised), 1 = closed (horizontal)

  // =========================================================================
  // 6. REALISTIC KASHMIR VALLEY INDIAN RAILWAYS TRAINS (LOCO + 3 WALK-IN COACHES)
  // =========================================================================
  const buildKashmirTrain = (
    id: string,
    name: string,
    routeLabel: string,
    platform: 1 | 2,
    trackZ: number,
    direction: 1 | -1,
    initialX: number,
  ): KashmirTrainInstance => {
    const root = new THREE.Group();
    root.position.set(initialX, baseY + 0.36, trackZ);
    // Direction +1 travels +X, Direction -1 rotates PI around Y so front still faces +localX -> -worldX
    root.rotation.y = direction === 1 ? 0 : Math.PI;
    group.add(root);

    const creamMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.38, metalness: 0.12 });
    const maroonMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.42, metalness: 0.18 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.45 });
    const roofGreyMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.58, metalness: 0.3 });
    const bogieMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.65 });
    const seatBlueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.78 });
    const floorInnerMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 });
    const coachGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#bfe3f7',
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.12,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef08a',
      emissiveIntensity: 2.2,
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 1.4,
    });
    const interiorLightMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fde68a',
      emissiveIntensity: 1.0,
    });

    const wheels: THREE.Object3D[] = [];
    const coaches: TrainCoachRef[] = [];

    // Helper: Bogie with 4 flanged steel wheels
    const addBogie = (parent: THREE.Group, lx: number) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.05), bogieMat);
      frame.position.set(lx, 0.44, 0);
      parent.add(frame);
      for (const wx of [-0.9, 0.9]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.92, 14), bogieMat);
        axle.rotation.x = Math.PI / 2;
        axle.position.set(lx + wx, 0.42, 0);
        parent.add(axle);
        wheels.push(axle);
      }
    };

    // Lead Driving Motor Cab / DEMU Power Car (front at local X = +24 .. +10.5, length = 13.5m)
    const locoGroup = new THREE.Group();
    const locoCenter = 17.5;
    locoGroup.position.x = locoCenter;
    root.add(locoGroup);
    addBogie(locoGroup, -4.1);
    addBogie(locoGroup, 4.1);

    const locoLower = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.25, 2.95), maroonMat);
    locoLower.position.set(0, 1.38, 0);
    locoLower.castShadow = true;
    const locoUpper = new THREE.Mesh(new THREE.BoxGeometry(13.0, 1.75, 2.9), creamMat);
    locoUpper.position.set(-0.1, 2.86, 0);
    locoUpper.castShadow = true;
    const locoStripe = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.16, 2.98), goldMat);
    locoStripe.position.set(0, 2.02, 0);
    const locoRoof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.34, 2.7), roofGreyMat);
    locoRoof.position.set(-0.1, 3.85, 0);
    const snowPlow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 2.75), goldMat);
    snowPlow.position.set(6.45, 0.45, 0);
    snowPlow.rotation.z = -0.35;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 2.3), coachGlassMat);
    windshield.position.set(6.42, 2.9, 0);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.9), headlightMat);
    headlight.position.set(6.62, 1.65, 0);
    const topLight = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.24, 0.45), headlightMat);
    topLight.position.set(6.4, 3.65, 0);
    const locoSignTex = makeStationSignTexture('KASHMIR RAIL', 'BARAMULLA ↔ BANIHAL', '#7f1d1d', '#fef3c7', '#eab308');
    const locoNamePlate = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.56, 3.02), new THREE.MeshStandardMaterial({ map: locoSignTex }));
    locoNamePlate.position.set(0.5, 2.85, 0);
    locoGroup.add(locoLower, locoUpper, locoStripe, locoRoof, snowPlow, windshield, headlight, topLight, locoNamePlate);

    // Roof AC / Pantograph details
    const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.4), steelMat);
    pantoBase.position.set(-1.5, 4.08, 0);
    const pantoArm1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), steelMat);
    pantoArm1.position.set(-1.5, 4.55, 0);
    pantoArm1.rotation.z = 0.55;
    const pantoHead = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.5), lightSteelMat);
    pantoHead.position.set(-1.1, 4.95, 0);
    locoGroup.add(pantoBase, pantoArm1, pantoHead);

    // 3 Detailed Walk-In Passenger Coaches (centered at local X = +2.8, -11.4, -25.6)
    const coachLength = 13.6;
    const coachCenters = [2.8, -11.4, -25.6];
    coachCenters.forEach((cx, idx) => {
      const cGroup = new THREE.Group();
      cGroup.position.x = cx;
      root.add(cGroup);

      addBogie(cGroup, -4.4);
      addBogie(cGroup, 4.4);

      // Accordion Gangway Connector to previous car
      const bellow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 1.85), bogieMat);
      bellow.position.set(coachLength * 0.5 + 0.3, 2.25, 0);
      cGroup.add(bellow);

      // Interior Chassis & Walk-In Floor
      const floor = new THREE.Mesh(new THREE.BoxGeometry(coachLength, 0.24, 2.9), floorInnerMat);
      floor.position.set(0, 0.88, 0);
      floor.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(coachLength, 0.32, 2.92), roofGreyMat);
      roof.position.set(0, 3.85, 0);
      roof.castShadow = true;
      const ceilLight = new THREE.Mesh(new THREE.BoxGeometry(coachLength - 1.2, 0.07, 0.35), interiorLightMat);
      ceilLight.position.set(0, 3.66, 0);
      cGroup.add(floor, roof, ceilLight);

      // Lower Side Skirt Walls + Upper Header Wall + End Bulkheads
      for (const sz of [-1.42, 1.42]) {
        const lowerSide = new THREE.Mesh(new THREE.BoxGeometry(coachLength, 1.15, 0.1), maroonMat);
        lowerSide.position.set(0, 1.45, sz);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(coachLength, 0.14, 0.12), goldMat);
        stripe.position.set(0, 2.02, sz);
        const upperHeader = new THREE.Mesh(new THREE.BoxGeometry(coachLength, 0.58, 0.1), creamMat);
        upperHeader.position.set(0, 3.45, sz);
        cGroup.add(lowerSide, stripe, upperHeader);

        // Pillars framing 6 clear panoramic window bays + 2 entry doorways
        for (let px = -coachLength * 0.5 + 0.2; px <= coachLength * 0.5 - 0.1; px += 1.65) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.25, 0.11), creamMat);
          pillar.position.set(px, 2.58, sz);
          cGroup.add(pillar);
        }
        // Panoramic tinted glass panels
        const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.12, 0.04), coachGlassMat);
        windowStrip.position.set(0, 2.6, sz);
        cGroup.add(windowStrip);
      }

      // End walls + tail marker on last coach
      const endFront = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 2.8), maroonMat);
      endFront.position.set(coachLength * 0.5 - 0.08, 2.3, 0);
      const endBack = endFront.clone();
      endBack.position.x = -coachLength * 0.5 + 0.08;
      cGroup.add(endFront, endBack);
      if (idx === coachCenters.length - 1) {
        const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.55), taillightMat);
        tailLamp.position.set(-coachLength * 0.5 - 0.02, 1.7, 0);
        cGroup.add(tailLamp);
      }

      // Sliding Entry Doors (2 per side per coach: near +4.8 and -4.8)
      const leftDoors: THREE.Mesh[] = [];
      const rightDoors: THREE.Mesh[] = [];
      for (const dx of [-5.2, 5.2]) {
        const lDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 0.12), maroonMat);
        lDoor.position.set(dx, 2.05, -1.42);
        const rDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 0.12), maroonMat);
        rDoor.position.set(dx, 2.05, 1.42);
        cGroup.add(lDoor, rDoor);
        leftDoors.push(lDoor);
        rightDoors.push(rDoor);
      }

      // Interior Facing Blue Bench Seats along both sides of central aisle
      for (let sx = -4.0; sx <= 4.0; sx += 2.0) {
        for (const sz of [-0.95, 0.95]) {
          const seatBench = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.85), seatBlueMat);
          seatBench.position.set(sx, 1.2, sz);
          const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.85), seatBlueMat);
          seatBack.position.set(sx - 0.34, 1.65, sz);
          cGroup.add(seatBench, seatBack);
        }
      }

      coaches.push({
        coachIndex: idx + 1,
        localZOffset: cx,
        leftDoors,
        rightDoors,
      });
    });

    return {
      id,
      name,
      routeLabel,
      platform,
      trackZ,
      direction,
      root,
      posX: initialX,
      speed: 14,
      phase: 'approaching',
      dwellTimer: 0,
      doorOpen: 0,
      announcedApproach: false,
      announcedDepart: false,
      wheels,
      coaches,
      headlightMat,
      taillightMat,
      interiorLightMat,
    };
  };

  // Start Train 1 close to station (-185 -> approaching Platform 1 nicely!) & Train 2 at +215
  const trains: KashmirTrainInstance[] = [
    buildKashmirTrain(
      'train_baramulla_banihal',
      '74621 Baramulla–Banihal DEMU',
      'Baramulla → Nowgam → Banihal',
      1,
      RAIL_TRACK_Z[0],
      1,
      -185,
    ),
    buildKashmirTrain(
      'train_banihal_baramulla',
      '74624 Banihal–Baramulla Express',
      'Banihal → Nowgam → Baramulla',
      2,
      RAIL_TRACK_Z[2],
      -1,
      215,
    ),
  ];

  // =========================================================================
  // 7. NAWGAM SURROUNDING SHOPS, KASHMIRI HOUSES, NPCS & VEHICLES
  // =========================================================================
  const wallNightMat = new THREE.MeshStandardMaterial({
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.14,
    roughness: 0.84,
  });

  const addSurroundingHouse = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    roofHex: string,
    shopfront = false,
    signText?: string,
  ) => {
    const obj = createKashmiriHouse(w, h, d, textures, wallNightMat, roofHex, {
      shopfront,
      waterTank: true,
      signText,
    });
    const y = groundHeightAt(x, z);
    obj.position.set(x, y, z);
    obj.rotation.y = yaw;
    group.add(obj);
    pushCollider(x - w * 0.5, x + w * 0.5, z - d * 0.5, z + d * 0.5, y + h + 3, y);
  };

  addSurroundingHouse(-148, 244, 13, 8.0, 9, 0, '#6b4e42', true, 'NOWGAM BAKERY & CHAI');
  addSurroundingHouse(-124, 244, 12, 7.6, 9, 0, '#4d6572', true, 'STATION KIRYANA');
  addSurroundingHouse(-58, 244, 12, 8.2, 9, 0, '#5c7166', false);
  addSurroundingHouse(-42, 274, 12, 7.6, 9, 0, '#755648', false);
  addSurroundingHouse(-120, 384, 12, 8.0, 9, Math.PI, '#6e5246', false);
  addSurroundingHouse(-75, 384, 12, 8.2, 9, Math.PI, '#50645b', false);

  // Chinar Trees framing Nawgam Forecourt
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#3b7d35', roughness: 0.88 });
  [
    [-126, 266],
    [-64, 266],
    [-34, 294],
    [-154, 290],
  ].forEach(([tx, tz]) => {
    const ty = groundHeightAt(tx, tz);
    const tTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 4.6, 8), trunkMat);
    tTrunk.position.set(tx, ty + 2.3, tz);
    tTrunk.castShadow = true;
    const tCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), canopyMat);
    tCrown.position.set(tx, ty + 5.6, tz);
    tCrown.castShadow = true;
    group.add(tTrunk, tCrown);
    pushCollider(tx - 0.5, tx + 0.5, tz - 0.5, tz + 0.5, ty + 5, ty);
  });

  // Nawgam Railway NPCs (Station Master, Booking Clerk, TTE, RPF Security, Kahwa Vendor, Passengers)
  const addNpc = (
    id: string,
    name: string,
    persona: NpcVoicePersona,
    uniformRole: RailwayNpcSpec['uniformRole'],
    x: number,
    y: number,
    z: number,
    yaw: number,
    wanderRadius: number,
    shirtHex: string,
    extra?: { isWoman?: boolean; isElder?: boolean },
  ) => {
    npcs.push({
      id,
      name,
      zoneId: 'zone_nowgam_railway',
      persona,
      category: 'railway',
      uniformRole,
      x,
      y,
      z,
      yaw,
      wanderRadius,
      shirtHex,
      isWoman: extra?.isWoman,
      isElder: extra?.isElder,
    });
  };

  addNpc('rw_npc_clerk', 'Clerk Bilal', 'rail_staff', 'rail_staff', stationCX - 2.8, baseY + 0.23, stationCZ - 3.9, 0, 0.8, '#1e3a8a');
  addNpc('rw_npc_sm', 'SM Abdul Majid', 'rail_staff', 'rail_staff', stationCX + 9.2, baseY + 0.23, stationCZ - 1.2, -1.2, 2.2, '#1e3a8a');
  addNpc('rw_npc_tte', 'TTE Shabir', 'rail_staff', 'tte', stationCX - 8, platY, plat1CZ + 1.5, 0.3, 9.0, '#111827');
  addNpc('rw_npc_rpf', 'RPF Insp. Tariq', 'police', 'police', stationCX + 12, platY, plat1CZ - 2.0, -0.4, 7.5, '#1e293b');
  addNpc('rw_npc_chai', 'Kahwa Wala Latif', 'vendor', 'vendor', -124.2, platY, 303.6, 0.8, 3.2, '#9a3412');
  addNpc('rw_npc_cleaner', 'Fayaz Cleaner', 'man', 'rail_staff', stationCX + 4, baseY + 0.23, stationCZ + 1.2, 2.2, 5.5, '#1d4ed8');
  addNpc('rw_npc_pass1', 'Aamir Passenger', 'man', undefined, stationCX - 18, platY, plat1CZ + 2.2, 0.1, 6.0, '#6d7278');
  addNpc('rw_npc_pass2', 'Saima Passenger', 'woman', 'woman', stationCX - 11.5, baseY + 0.23, stationCZ + 1.8, -0.3, 3.0, '#6e2833', { isWoman: true });
  addNpc('rw_npc_pass3', 'Ghulam Elder', 'elder', undefined, stationCX + 18, platY, plat1CZ + 1.2, 0.5, 5.0, '#2f3339', { isElder: true });
  addNpc('rw_npc_pass4', 'Mehreen Traveler', 'woman', 'woman', stationCX - 10, platY, plat2CZ - 1.2, Math.PI, 7.0, '#2c3e5e', { isWoman: true });
  addNpc('rw_npc_pass5', 'Tariq Commuter', 'man', undefined, stationCX + 14, platY, plat2CZ - 0.8, -2.5, 8.0, '#8c4427');
  addNpc('rw_npc_fore1', 'Ustad Rafiq', 'driver', undefined, stationCX - 12, baseY + 0.15, 274, 1.4, 4.5, '#2f4b3c');
  addNpc('rw_npc_cross1', 'Zahid Pedestrian', 'man', undefined, RAIL_CROSSING_X + 6, baseY + 0.15, 304, Math.PI, 6.0, '#4b5563');

  // Parked Forecourt Autos, Sumo Taxis & Passenger Car
  vehicleSpawns.push(
    { id: 'nowgam_auto_1', kind: 'auto', x: stationCX - 19, z: 266, yaw: 0.2, color: '#eab308' },
    { id: 'nowgam_auto_2', kind: 'auto', x: stationCX - 14.5, z: 266, yaw: 0.15, color: '#16a34a' },
    { id: 'nowgam_sumo_1', kind: 'sumo', x: stationCX - 10, z: 266, yaw: 0, color: '#f8fafc' },
    { id: 'nowgam_sumo_2', kind: 'sumo', x: stationCX + 16, z: 266, yaw: -0.2, color: '#cbd5e1' },
    { id: 'nowgam_alto_1', kind: 'alto', x: stationCX + 21, z: 266, yaw: -0.1, color: '#b91c1c' },
  );

  // =========================================================================
  // 8. LIVE UPDATE: TRAIN SCHEDULE, DOORS, CROSSING GATES, SIGNALS, CLOCKS & LEDS
  // =========================================================================
  const stationStopX = stationCX; // -95
  let lastLedRefresh = 0;

  const update = (
    dt: number,
    timeOfDay: number,
    onStationEvent?: (evt: { type: 'horn' | 'arrive' | 'depart'; trainName: string; platform: 1 | 2 }) => void,
    elapsed?: number,
    px?: number,
    pz?: number,
  ) => {
    const clampedDt = Math.min(dt, 0.08);
    const nightFactor = timeOfDay >= 18.2 || timeOfDay < 6.0 ? 1 : 0;
    const nearCorridor =
      px === undefined || pz === undefined || (Math.abs(pz - 305) < 290);

    // Update live Station Clocks
    const hrs = timeOfDay % 12;
    const mins = (timeOfDay - Math.floor(timeOfDay)) * 60;
    const hAngle = -(hrs / 12) * Math.PI * 2;
    const mAngle = -(mins / 60) * Math.PI * 2;
    for (let i = 0; i < clockHourHands.length; i++) {
      clockHourHands[i].rotation.z = hAngle;
      clockMinuteHands[i].rotation.z = mAngle;
    }

    let crossingNeedsClose = false;

    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i];
      tr.headlightMat.emissiveIntensity = nightFactor ? 3.2 : 1.7;
      tr.interiorLightMat.emissiveIntensity = nightFactor ? 1.8 : 0.7;

      const distToStation = (stationStopX - tr.posX) * tr.direction; // positive while approaching station

      if (tr.phase === 'approaching') {
        if (distToStation > 75) {
          tr.speed = THREE.MathUtils.lerp(tr.speed, 19.5, clampedDt * 1.2);
          if (!tr.announcedApproach && distToStation < 165) {
            tr.announcedApproach = true;
            onStationEvent?.({ type: 'horn', trainName: tr.name, platform: tr.platform });
          }
        } else if (distToStation > 1.2) {
          // Smooth realistic braking down to 1.8 m/s before platform halt
          const targetSpd = Math.max(1.8, Math.sqrt(distToStation) * 2.25);
          tr.speed = THREE.MathUtils.lerp(tr.speed, targetSpd, clampedDt * 2.5);
        } else {
          // Halted squarely at Nowgam Platform!
          tr.posX = stationStopX;
          tr.speed = 0;
          tr.phase = 'dwelling';
          tr.dwellTimer = 20.0;
          onStationEvent?.({ type: 'arrive', trainName: tr.name, platform: tr.platform });
        }
        tr.doorOpen = THREE.MathUtils.lerp(tr.doorOpen, 0, clampedDt * 4);
      } else if (tr.phase === 'dwelling') {
        tr.speed = 0;
        tr.doorOpen = THREE.MathUtils.lerp(tr.doorOpen, 1, clampedDt * 3.5);
        tr.dwellTimer -= clampedDt;
        if (tr.dwellTimer <= 2.2 && !tr.announcedDepart) {
          tr.announcedDepart = true;
          onStationEvent?.({ type: 'depart', trainName: tr.name, platform: tr.platform });
        }
        if (tr.dwellTimer <= 0) {
          tr.phase = 'departing';
        }
      } else {
        // Departing: close doors first, then accelerate out along the valley corridor
        tr.doorOpen = THREE.MathUtils.lerp(tr.doorOpen, 0, clampedDt * 5);
        if (tr.doorOpen < 0.15) {
          tr.speed = Math.min(22, tr.speed + clampedDt * 4.2);
        }
        if (Math.abs(tr.posX) > 435) {
          // Loop seamlessly back from far end of Kashmir corridor
          tr.posX = -tr.direction * 425;
          tr.speed = 18;
          tr.phase = 'approaching';
          tr.announcedApproach = false;
          tr.announcedDepart = false;
        }
      }

      // Advance train along track
      tr.posX += tr.direction * tr.speed * clampedDt;
      tr.root.position.x = tr.posX;

      // Rotate bogie wheels & slide coach doors only when player is near rail corridor
      const nearTrain =
        px === undefined ||
        pz === undefined ||
        (Math.abs(px - tr.posX) < 240 && Math.abs(pz - tr.trackZ) < 220);
      if (nearTrain) {
        const wheelSpin = (tr.speed * clampedDt) / 0.42;
        for (let w = 0; w < tr.wheels.length; w++) {
          tr.wheels[w].rotation.y -= wheelSpin;
        }
        const slide = tr.doorOpen * 0.72;
        for (let c = 0; c < tr.coaches.length; c++) {
          const ch = tr.coaches[c];
          ch.leftDoors[0].position.x = -5.2 - slide;
          ch.leftDoors[1].position.x = 5.2 + slide;
          ch.rightDoors[0].position.x = -5.2 - slide;
          ch.rightDoors[1].position.x = 5.2 + slide;
        }
      }

      // Check if train is near Level Crossing (x = -20)
      if (Math.abs(tr.posX - RAIL_CROSSING_X) < 120 && tr.speed > 0.4) {
        crossingNeedsClose = true;
      }
    }

    // Animate Level Crossing Boom Gates & Warning Lamps
    const targetCross = crossingNeedsClose ? 1 : 0;
    crossingFactor = THREE.MathUtils.lerp(crossingFactor, targetCross, clampedDt * 3.2);
    const raiseAngle = (1 - crossingFactor) * (Math.PI * 0.42);
    boomNorth.armPivot.rotation.z = raiseAngle;
    boomSouth.armPivot.rotation.z = -raiseAngle;
    const closedSolid = crossingFactor > 0.45;
    boomNorth.collider.disabled = !closedSolid;
    boomSouth.collider.disabled = !closedSolid;

    const flashPhase = elapsed !== undefined ? elapsed * 12 : performance.now() * 0.012;
    const flash = crossingNeedsClose ? (Math.sin(flashPhase) > 0 ? 2.4 : 0.2) : 0.1;
    boomNorth.warnLampMat.emissiveIntensity = flash;
    boomSouth.warnLampMat.emissiveIntensity = flash;

    // Update Color-Light Railway Signals
    const t1 = trains[0];
    const t2 = trains[1];
    const setSignalAspect = (sig: typeof sigP1East, phase: TrainPhase, posDist: number) => {
      const red = phase === 'dwelling' || posDist < 40;
      const yel = !red && phase === 'approaching';
      const grn = !red && !yel;
      sig.redMat.emissiveIntensity = red ? 2.2 : 0.1;
      sig.yelMat.emissiveIntensity = yel ? 2.0 : 0.1;
      sig.grnMat.emissiveIntensity = grn ? 2.0 : 0.1;
    };
    setSignalAspect(sigP1East, t1.phase, Math.abs(t1.posX - stationStopX));
    setSignalAspect(sigP2West, t2.phase, Math.abs(t2.posX - stationStopX));

    // Periodically refresh LED Departure Boards only when near station
    lastLedRefresh += clampedDt;
    if (nearCorridor && lastLedRefresh >= 1.0) {
      lastLedRefresh = 0;
      const fmtStatus = (tr: KashmirTrainInstance) => {
        if (tr.phase === 'dwelling') return `PF ${tr.platform} · BOARDING (${Math.ceil(tr.dwellTimer)}s)`;
        if (tr.phase === 'approaching') {
          const dist = Math.max(0, Math.round(Math.abs(stationStopX - tr.posX)));
          return dist < 160 ? `PF ${tr.platform} · ARRIVING (${dist}m)` : `PF ${tr.platform} · ON TIME`;
        }
        return `PF ${tr.platform} · DEPARTED`;
      };
      redrawLedBoard(ledP1Tex, '74621 BARAMULLA - BANIHAL', fmtStatus(t1));
      redrawLedBoard(ledP2Tex, '74624 BANIHAL - BARAMULLA', fmtStatus(t2));
    }
  };

  const getBoardableTrainNear = (px: number, py: number, pz: number) => {
    let best: { train: KashmirTrainInstance; coachNumber: number; dist: number } | null = null;
    if (Math.abs(py - baseY) > 3.2) return null;
    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i];
      if (tr.speed > 5.0) continue; // Only board stopped or slowly rolling train
      if (Math.abs(pz - tr.trackZ) > 3.6) continue;
      for (let c = 0; c < tr.coaches.length; c++) {
        const ch = tr.coaches[c];
        const worldCoachX = tr.posX + tr.direction * ch.localZOffset;
        const d = Math.hypot(px - worldCoachX, pz - tr.trackZ);
        if (d < 7.2 && (!best || d < best.dist)) {
          best = { train: tr, coachNumber: ch.coachIndex, dist: d };
        }
      }
    }
    return best;
  };

  const getSeatedWorldPosition = (
    trainId: string,
    coachNumber: number,
    outPos: THREE.Vector3,
    outLookDir: THREE.Vector3,
  ) => {
    const tr = trains.find((t) => t.id === trainId) ?? trains[0];
    const ch = tr.coaches[Math.max(0, Math.min(tr.coaches.length - 1, coachNumber - 1))];
    const worldCoachX = tr.posX + tr.direction * ch.localZOffset;
    // Window seat inside Coach facing out the North side window toward Nowgam Station & Zabarwan peaks
    outPos.set(worldCoachX, baseY + 2.38, tr.trackZ - 0.85);
    outLookDir.set(tr.direction * 0.85, 0.04, -0.52).normalize();
  };

  const getAlightPosition = (trainId: string, coachNumber: number, outPos: THREE.Vector3) => {
    const tr = trains.find((t) => t.id === trainId) ?? trains[0];
    const ch = tr.coaches[Math.max(0, Math.min(tr.coaches.length - 1, coachNumber - 1))];
    const worldCoachX = tr.posX + tr.direction * ch.localZOffset;
    // Step safely onto nearest platform side or track apron
    const safeZ = tr.platform === 1 ? tr.trackZ - 3.6 : tr.trackZ + 3.6;
    const clampedX = THREE.MathUtils.clamp(worldCoachX, -410, 410);
    outPos.set(clampedX, groundHeightAt(clampedX, safeZ) + 0.65, safeZ);
  };

  const getTrainRideHud = (trainId: string, coachNumber: number): TrainRideHud | null => {
    const tr = trains.find((t) => t.id === trainId);
    if (!tr) return null;
    const statusText =
      tr.phase === 'dwelling'
        ? `Halted at Nowgam PF ${tr.platform} (${Math.ceil(tr.dwellTimer)}s)`
        : tr.phase === 'approaching'
          ? 'Approaching Nowgam Station'
          : 'Cruising Kashmir Rail Corridor';
    return {
      trainId: tr.id,
      trainName: tr.name,
      routeLabel: tr.routeLabel,
      platform: tr.platform,
      coachNumber,
      speedKmh: Math.round(tr.speed * 3.6),
      statusText,
      passengerCount: 18 + ((coachNumber * 7) % 14),
    };
  };

  return {
    doors,
    buildings,
    actionPoints,
    npcs,
    vehicleSpawns,
    trains,
    isCrossingClosed: () => crossingFactor > 0.45,
    getBoardableTrainNear,
    getSeatedWorldPosition,
    getAlightPosition,
    getTrainRideHud,
    update,
  };
}
