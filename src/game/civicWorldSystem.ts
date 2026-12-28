import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import {
  groundHeightAt,
  registerWalkableDeck,
  type ColliderBox,
} from './worldMath';
import type { NpcDialogueCategory, NpcVoicePersona } from './koshurDialogue';
import type { VehicleKind } from './types';

export type CivicUniformRole =
  | 'student'
  | 'teacher'
  | 'soldier'
  | 'worker'
  | 'engineer'
  | 'athlete'
  | 'referee'
  | 'woman'
  | 'imam'
  | 'worshipper';

export interface CivicNpcSpec {
  id: string;
  name: string;
  zoneId: string;
  persona: NpcVoicePersona;
  category: NpcDialogueCategory;
  uniformRole: CivicUniformRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wanderRadius: number;
  shirtHex: string;
  isWoman?: boolean;
  isChild?: boolean;
  isElder?: boolean;
}

export interface CivicVehicleSpawn {
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  color?: string;
}

export interface CivicDoor {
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

export interface CivicBuilding {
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

export interface ArmyGate {
  id: string;
  label: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  armPivot: THREE.Group;
  collider: ColliderBox;
  isOpen: boolean;
  openFactor: number;
}

export interface SchoolBell {
  id: string;
  label: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  bellGroup: THREE.Group;
  ringTimer: number;
}

export interface CivicPointAction {
  id: string;
  kind: 'bell' | 'gate' | 'school' | 'sports' | 'army_camp' | 'construction' | 'mosque';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  targetId: string;
  sportType?: 'football' | 'cricket' | 'basketball';
  missionId?: string;
}

export interface SportArenaDef {
  id: string;
  sport: 'football' | 'cricket' | 'basketball';
  venueName: string;
  cx: number;
  cy: number;
  cz: number;
  yaw: number;
  radius: number;
  ballMesh: THREE.Mesh;
  keeperMesh?: THREE.Object3D;
  bowlerGroup?: THREE.Group;
  stumpsGroup?: THREE.Group;
  hoops?: [number, number, number][];
  goalHalfW: number;
  goalHalfZ: number;
  updateScoreboard: (pScore: number, oScore: number, clockText: string, status: string) => void;
}

export interface CivicWorldSystem {
  buildings: CivicBuilding[];
  doors: CivicDoor[];
  gates: ArmyGate[];
  bells: SchoolBell[];
  points: CivicPointAction[];
  sportsArenas: SportArenaDef[];
  npcs: CivicNpcSpec[];
  vehicleSpawns: CivicVehicleSpawn[];
  findBuildingAt: (wx: number, wy: number, wz: number) => CivicBuilding | null;
  toggleDoor: (doorId: string) => CivicDoor | null;
  toggleGate: (gateId: string) => ArmyGate | null;
  ringBell: (bellId: string) => SchoolBell | null;
  update: (dt: number, elapsed: number, px: number, py: number, pz: number, lampGlow: number) => void;
}

function localToWorld(
  cx: number,
  cz: number,
  yaw: number,
  lx: number,
  lz: number,
): [number, number] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos];
}

function addWallBoxCollider(
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  yaw: number,
  lx: number,
  lz: number,
  w: number,
  d: number,
  minY: number,
  maxY: number,
): ColliderBox {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const angled = Math.abs(Math.sin(yaw * 2)) > 0.14 && Math.max(w, d) > 0.9;
  if (!angled) {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    const hw = (Math.abs(w * cos) + Math.abs(d * sin)) * 0.5;
    const hd = (Math.abs(w * sin) + Math.abs(d * cos)) * 0.5;
    const box: ColliderBox = {
      minX: wx - hw,
      maxX: wx + hw,
      minZ: wz - hd,
      maxZ: wz + hd,
      minY,
      height: maxY,
    };
    colliders.push(box);
    return box;
  }

  const alongX = w >= d;
  const length = alongX ? w : d;
  const thick = alongX ? d : w;
  const segCount = Math.max(2, Math.ceil(length / 0.65));
  const segLen = length / segCount;
  let firstBox!: ColliderBox;

  for (let i = 0; i < segCount; i++) {
    const offset = -length * 0.5 + (i + 0.5) * segLen;
    const sx = lx + (alongX ? offset : 0);
    const sz = lz + (alongX ? 0 : offset);
    const wx = cx + sx * cos + sz * sin;
    const wz = cz - sx * sin + sz * cos;
    const sw = alongX ? segLen : thick;
    const sd = alongX ? thick : segLen;
    const hw = (Math.abs(sw * cos) + Math.abs(sd * sin)) * 0.5;
    const hd = (Math.abs(sw * sin) + Math.abs(sd * cos)) * 0.5;
    const box: ColliderBox = {
      minX: wx - hw,
      maxX: wx + hw,
      minZ: wz - hd,
      maxZ: wz + hd,
      minY,
      height: maxY,
    };
    colliders.push(box);
    if (i === 0) firstBox = box;
  }
  return firstBox;
}

const civicSignCache = new Map<string, THREE.CanvasTexture>();

function makeBannerTex(
  title: string,
  subtitle: string,
  bg: string,
  accent: string,
  fg = '#ffffff',
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${bg}|${accent}|${fg}`;
  const hit = civicSignCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 11);
  ctx.fillRect(0, 117, 512, 11);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 16, 492, 96);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = title.length > 24 ? 'bold 26px sans-serif' : 'bold 33px sans-serif';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(subtitle, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  civicSignCache.set(key, tex);
  return tex;
}

export function createKashmirCivicWorldSystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
): CivicWorldSystem {
  const buildings: CivicBuilding[] = [];
  const doors: CivicDoor[] = [];
  const gates: ArmyGate[] = [];
  const bells: SchoolBell[] = [];
  const points: CivicPointAction[] = [];
  const sportsArenas: SportArenaDef[] = [];
  const npcs: CivicNpcSpec[] = [];
  const vehicleSpawns: CivicVehicleSpawn[] = [];

  const animatedCranes: { jibPivot: THREE.Group; cx: number; cz: number; speed: number; phase: number }[] = [];
  const animatedMixers: { drum: THREE.Group; cx: number; cz: number }[] = [];
  const animatedFloodlights: { bulbMat: THREE.MeshStandardMaterial; cx: number; cz: number }[] = [];
  const animatedBeacons: { mat: THREE.MeshStandardMaterial; phase: number }[] = [];
  const animatedWaterJets: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; mode: 'arc' | 'stream'; cx: number; cz: number }[] = [];
  const animatedLampMats: THREE.MeshStandardMaterial[] = [];
  const civicPointLight = new THREE.PointLight('#fff0cc', 1.3, 24, 1.4);
  civicPointLight.visible = false;
  scene.add(civicPointLight);

  // Shared PBR Materials
  const creamWallMat = new THREE.MeshStandardMaterial({ color: '#ede7da', map: textures.kashmirWall, roughness: 0.85 });
  const brickWallMat = new THREE.MeshStandardMaterial({ color: '#c9886b', map: textures.brickFacade, bumpMap: textures.brickBump, bumpScale: 0.08, roughness: 0.88 });
  const innerWallMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.84 });
  const slateFloorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: textures.marble, roughness: 0.42 });
  const woodFloorMat = new THREE.MeshStandardMaterial({ color: '#7c5334', map: textures.woodDeck, roughness: 0.78 });
  const woodTrimMat = new THREE.MeshStandardMaterial({ color: '#5c3b22', map: textures.woodDeck, roughness: 0.72 });
  const deskWoodMat = new THREE.MeshStandardMaterial({ color: '#a47148', map: textures.woodDeck, roughness: 0.65 });
  const metalDarkMat = new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.45, metalness: 0.76 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d49b38', roughness: 0.28, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#bae6fd', map: textures.windowReflect, roughness: 0.08, metalness: 0.2, clearcoat: 1.0, clearcoatRoughness: 0.08, transparent: true, opacity: 0.56 });
  const armyOliveMat = new THREE.MeshStandardMaterial({ color: '#4d5d3d', roughness: 0.84 });
  const armySandMat = new THREE.MeshStandardMaterial({ color: '#9c8b68', roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#949aa3', bumpMap: textures.weatheredConcreteBump, bumpScale: 0.07, roughness: 0.9 });
  const asphaltCourtMat = new THREE.MeshStandardMaterial({ color: '#2a3441', roughness: 0.84 });
  const turfGreenMat = new THREE.MeshStandardMaterial({ color: '#2d7a3e', roughness: 0.9 });
  const turfAltMat = new THREE.MeshStandardMaterial({ color: '#256b35', roughness: 0.9 });
  const chalkMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75 });
  const safetyOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });
  const craneYellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.75 });

  const addWall = (
    parent: THREE.Group,
    cx: number,
    cz: number,
    yaw: number,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    baseY: number,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    addWallBoxCollider(colliders, cx, cz, yaw, lx, lz, w, d, baseY + ly - h * 0.5, baseY + ly + h * 0.5);
  };

  const addDoorWall = (
    b: CivicBuilding,
    parent: THREE.Group,
    axis: 'x' | 'z',
    fixedCoord: number,
    spanStart: number,
    spanEnd: number,
    doorCenter: number,
    doorWidth: number,
    floorLocalY: number,
    wallHeight: number,
    doorHeight: number,
    mat: THREE.Material,
    doorSpec: { id: string; label: string; startOpen: boolean; isGlass?: boolean },
  ) => {
    const thick = 0.26;
    const minY = b.baseY + floorLocalY;
    const leftLen = doorCenter - doorWidth * 0.5 - spanStart;
    const rightLen = spanEnd - (doorCenter + doorWidth * 0.5);
    if (leftLen > 0.08) {
      const lc = spanStart + leftLen * 0.5;
      addWall(
        parent,
        b.x,
        b.z,
        b.yaw,
        axis === 'x' ? lc : fixedCoord,
        floorLocalY + wallHeight * 0.5,
        axis === 'x' ? fixedCoord : lc,
        axis === 'x' ? leftLen : thick,
        wallHeight,
        axis === 'x' ? thick : leftLen,
        mat,
        b.baseY,
      );
    }
    if (rightLen > 0.08) {
      const rc = doorCenter + doorWidth * 0.5 + rightLen * 0.5;
      addWall(
        parent,
        b.x,
        b.z,
        b.yaw,
        axis === 'x' ? rc : fixedCoord,
        floorLocalY + wallHeight * 0.5,
        axis === 'x' ? fixedCoord : rc,
        axis === 'x' ? rightLen : thick,
        wallHeight,
        axis === 'x' ? thick : rightLen,
        mat,
        b.baseY,
      );
    }
    const lintelH = wallHeight - doorHeight;
    if (lintelH > 0.05) {
      addWall(
        parent,
        b.x,
        b.z,
        b.yaw,
        axis === 'x' ? doorCenter : fixedCoord,
        floorLocalY + doorHeight + lintelH * 0.5,
        axis === 'x' ? fixedCoord : doorCenter,
        axis === 'x' ? doorWidth : thick,
        lintelH,
        axis === 'x' ? thick : doorWidth,
        mat,
        b.baseY,
      );
    }

    const pivot = new THREE.Group();
    const hingePos = doorCenter - doorWidth * 0.5 + 0.04;
    pivot.position.set(axis === 'x' ? hingePos : fixedCoord, floorLocalY, axis === 'x' ? fixedCoord : hingePos);

    const leafW = doorWidth - 0.08;
    const leafGeo = axis === 'x'
      ? new THREE.BoxGeometry(leafW, doorHeight - 0.04, 0.08)
      : new THREE.BoxGeometry(0.08, doorHeight - 0.04, leafW);
    const leaf = new THREE.Mesh(leafGeo, doorSpec.isGlass ? glassMat : deskWoodMat);
    leaf.position.set(axis === 'x' ? leafW * 0.5 : 0, doorHeight * 0.5, axis === 'x' ? 0 : leafW * 0.5);
    pivot.add(leaf);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), brassMat);
    handle.position.set(axis === 'x' ? leafW - 0.18 : 0, 1.05, axis === 'x' ? 0 : leafW - 0.18);
    pivot.add(handle);

    const openAngle = -1.48;
    pivot.rotation.y = doorSpec.startOpen ? openAngle : 0;
    parent.add(pivot);

    const dcx = axis === 'x' ? doorCenter : fixedCoord;
    const dcz = axis === 'x' ? fixedCoord : doorCenter;
    const doorCollider = addWallBoxCollider(
      colliders,
      b.x,
      b.z,
      b.yaw,
      dcx,
      dcz,
      axis === 'x' ? doorWidth : 0.14,
      axis === 'x' ? 0.14 : doorWidth,
      minY,
      minY + doorHeight,
    );
    doorCollider.disabled = doorSpec.startOpen;

    const [wx, wz] = localToWorld(b.x, b.z, b.yaw, dcx, dcz);
    doors.push({
      id: doorSpec.id,
      label: doorSpec.label,
      buildingId: b.id,
      buildingName: b.name,
      worldX: wx,
      worldY: minY + 1.0,
      worldZ: wz,
      pivot,
      collider: doorCollider,
      isOpen: doorSpec.startOpen,
      openFactor: doorSpec.startOpen ? 1 : 0,
      closedAngle: 0,
      openAngle,
    });
  };

  // ============================================================================
  // 1. ENTERABLE SCHOOLS & COLLEGES (3 CAMPUSES)
  // ============================================================================
  const buildSchoolCampus = (cfg: {
    id: string;
    name: string;
    subtitle: string;
    cx: number;
    cz: number;
    yaw: number;
    roofColor: string;
    isCollege?: boolean;
    busPos: [number, number, number];
  }) => {
    const baseY = groundHeightAt(cfg.cx, cfg.cz);
    const root = new THREE.Group();
    root.position.set(cfg.cx, baseY, cfg.cz);
    root.rotation.y = cfg.yaw;
    scene.add(root);

    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(roofGroup, detailGroup);

    const w = cfg.isCollege ? 18 : 16;
    const d = cfg.isCollege ? 12 : 10.5;
    const wallH = 3.8;
    const b: CivicBuilding = {
      id: cfg.id,
      name: cfg.name,
      x: cfg.cx,
      z: cfg.cz,
      baseY,
      yaw: cfg.yaw,
      cos: Math.cos(cfg.yaw),
      sin: Math.sin(cfg.yaw),
      halfW: w * 0.5,
      halfD: d * 0.5,
      maxY: baseY + wallH + 2.8,
      roofGroup,
      detailGroup,
    };
    buildings.push(b);

    // Foundation slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.36, d + 1.2), concreteMat);
    slab.position.set(0, 0.14, 0);
    slab.receiveShadow = true;
    root.add(slab);
    registerWalkableDeck({
      x: cfg.cx,
      z: cfg.cz,
      hw: (w + 1.0) * 0.5,
      hd: (d + 1.0) * 0.5,
      cos: Math.cos(cfg.yaw),
      sin: Math.sin(cfg.yaw),
      topY: baseY + 0.32,
    });

    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.08, d - 0.3), slateFloorMat);
    floorMesh.position.set(0, 0.34, 0);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    const extMat = cfg.isCollege ? brickWallMat : creamWallMat;
    // Back, Left, Right exterior walls
    addWall(root, cfg.cx, cfg.cz, cfg.yaw, 0, 0.32 + wallH * 0.5, -d * 0.5, w, wallH, 0.28, extMat, baseY);
    addWall(root, cfg.cx, cfg.cz, cfg.yaw, -w * 0.5, 0.32 + wallH * 0.5, 0, 0.28, wallH, d, extMat, baseY);
    addWall(root, cfg.cx, cfg.cz, cfg.yaw, w * 0.5, 0.32 + wallH * 0.5, 0, 0.28, wallH, d, extMat, baseY);

    // Front wall with interactive main school entrance door
    addDoorWall(b, root, 'x', d * 0.5, -w * 0.5, w * 0.5, 0, 2.2, 0.32, wallH, 2.65, extMat, {
      id: `${cfg.id}_main_door`,
      label: `${cfg.name} Main Door`,
      startOpen: true,
      isGlass: cfg.isCollege,
    });

    // Fascia signboard on front portico
    const signTex = makeBannerTex(
      cfg.name.toUpperCase(),
      cfg.subtitle,
      cfg.isCollege ? '#1e3a8a' : '#14532d',
      '#facc15',
    );
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.68, 1.05, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }),
    );
    signBoard.position.set(0, wallH - 0.15, d * 0.5 + 0.16);
    root.add(signBoard);

    // Interior partition walls creating Classroom (Left), Hall/Corridor (Center), Lab + Library + Principal (Right)
    addDoorWall(b, root, 'z', -1.8, -d * 0.5 + 0.2, d * 0.5 - 2.4, -1.2, 1.4, 0.32, wallH, 2.3, innerWallMat, {
      id: `${cfg.id}_class_door`,
      label: 'Classroom Door',
      startOpen: true,
    });
    addDoorWall(b, root, 'z', 2.0, -d * 0.5 + 0.2, d * 0.5 - 2.4, -1.2, 1.4, 0.32, wallH, 2.3, innerWallMat, {
      id: `${cfg.id}_lab_door`,
      label: 'Science Lab & Library Door',
      startOpen: true,
    });

    // Roof (pitched Kashmiri gable roof, hidden automatically when walking inside)
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.24, d + 0.8), woodTrimMat);
    roofBase.position.set(0, 0.32 + wallH + 0.12, 0);
    const roofRidge = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.5, 4),
      new THREE.MeshStandardMaterial({ color: cfg.roofColor, roughness: 0.62 }),
    );
    roofRidge.position.set(0, 0.32 + wallH + 1.45, 0);
    roofRidge.rotation.y = Math.PI / 4;
    roofRidge.scale.set(1.0, 1.0, d / w);
    roofGroup.add(roofBase, roofRidge);

    // --- Classroom Furniture (Desks, Blackboard, Illuminated Smart Board, Teacher Podium) ---
    const boardGreenMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.72 });
    const smartMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#38bdf8',
      emissiveIntensity: 0.38,
      roughness: 0.22,
    });
    const blackboard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.08), boardGreenMat);
    blackboard.position.set(-w * 0.28 - 0.6, 2.1, -d * 0.5 + 0.22);
    const smartBoard = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 0.07), smartMat);
    smartBoard.position.set(-w * 0.5 + 0.22, 2.1, -1.6);
    smartBoard.rotation.y = Math.PI / 2;
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.6), deskWoodMat);
    podium.position.set(-w * 0.32, 0.85, -d * 0.5 + 1.25);
    detailGroup.add(blackboard, smartBoard, podium);

    // 6 student desks + chairs (2 rows x 3 columns)
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const dx = -w * 0.42 + col * 1.65 + 0.7;
        const dz = -1.2 + row * 1.9;
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.56), deskWoodMat);
        deskTop.position.set(dx, 1.08, dz);
        const deskBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.42), metalDarkMat);
        deskBase.position.set(dx, 0.68, dz);
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.46, 0.42), deskWoodMat);
        chair.position.set(dx, 0.55, dz + 0.55);
        detailGroup.add(deskTop, deskBase, chair);
      }
    }

    // --- Science Lab + Library + Principal Desk (Right Wing) ---
    // Library Bookshelves
    const bookColors = ['#b91c1c', '#1d4ed8', '#047857', '#d97706'];
    for (let bIdx = 0; bIdx < 2; bIdx++) {
      const sx = w * 0.5 - 0.55;
      const sz = -d * 0.3 + bIdx * 2.1;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.52, 2.2, 1.6), woodTrimMat);
      shelf.position.set(sx, 1.42, sz);
      detailGroup.add(shelf);
      for (let tier = 0; tier < 3; tier++) {
        const books = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.28, 1.4),
          new THREE.MeshStandardMaterial({ color: bookColors[(bIdx + tier) % bookColors.length], roughness: 0.7 }),
        );
        books.position.set(sx - 0.06, 0.85 + tier * 0.58, sz);
        detailGroup.add(books);
      }
    }
    // Chemistry Lab Bench & Flasks
    const labBench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.92, 0.9), metalDarkMat);
    labBench.position.set(w * 0.25, 0.78, -d * 0.5 + 1.4);
    detailGroup.add(labBench);
    for (let f = 0; f < 4; f++) {
      const flask = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.28, 8),
        new THREE.MeshStandardMaterial({
          color: f % 2 === 0 ? '#38bdf8' : '#34d399',
          transparent: true,
          opacity: 0.75,
        }),
      );
      flask.position.set(w * 0.16 + f * 0.45, 1.38, -d * 0.5 + 1.4);
      detailGroup.add(flask);
    }
    // Principal / Office Desk
    const pDesk = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 0.8), woodTrimMat);
    pDesk.position.set(w * 0.26, 0.71, d * 0.22);
    detailGroup.add(pDesk);

    // --- Assembly Courtyard + Interactive Brass School Bell ---
    const bellLx = w * 0.32;
    const bellLz = d * 0.5 + 1.4;
    const bellPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), metalDarkMat);
    bellPost.position.set(bellLx, 1.1, bellLz);
    const bellArm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), metalDarkMat);
    bellArm.position.set(bellLx - 0.22, 2.12, bellLz);
    const bellGroup = new THREE.Group();
    bellGroup.position.set(bellLx - 0.42, 2.08, bellLz);
    const bellCup = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 12), brassMat);
    bellCup.position.y = -0.17;
    bellGroup.add(bellCup);
    root.add(bellPost, bellArm, bellGroup);

    const [bellWx, bellWz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, bellLx - 0.42, bellLz + 0.6);
    const bellId = `${cfg.id}_bell`;
    bells.push({
      id: bellId,
      label: `${cfg.name} Bell`,
      worldX: bellWx,
      worldY: baseY,
      worldZ: bellWz,
      bellGroup,
      ringTimer: 0,
    });
    points.push({
      id: bellId,
      kind: 'bell',
      label: `Ring ${cfg.name} Bell`,
      x: bellWx,
      y: baseY,
      z: bellWz,
      radius: 2.8,
      targetId: bellId,
    });

    // Flagpole in Assembly Courtyard
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 8), chromeMat);
    flagPole.position.set(-w * 0.36, 2.6, d * 0.5 + 3.2);
    const flagCloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.04),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 }),
    );
    flagCloth.position.set(-w * 0.36 + 0.58, 4.75, d * 0.5 + 3.2);
    root.add(flagPole, flagCloth);

    // Outdoor Playground (Swing set + Slide on side lawn)
    const pgLx = -w * 0.5 - 4.2;
    const pgLz = 1.0;
    const swingFrame1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), safetyOrangeMat);
    swingFrame1.position.set(pgLx - 1.2, 1.3, pgLz);
    const swingFrame2 = swingFrame1.clone();
    swingFrame2.position.set(pgLx + 1.2, 1.3, pgLz);
    const swingBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), safetyOrangeMat);
    swingBar.rotation.z = Math.PI / 2;
    swingBar.position.set(pgLx, 2.55, pgLz);
    const seat1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.32), deskWoodMat);
    seat1.position.set(pgLx - 0.5, 0.68, pgLz);
    const seat2 = seat1.clone();
    seat2.position.set(pgLx + 0.5, 0.68, pgLz);
    const slideChute = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.1, 2.8),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 }),
    );
    slideChute.position.set(pgLx, 1.05, pgLz + 3.4);
    slideChute.rotation.x = 0.52;
    root.add(swingFrame1, swingFrame2, swingBar, seat1, seat2, slideChute);

    // Parked Yellow School Bus nearby
    if (!cfg.isCollege) {
      vehicleSpawns.push({
        id: `${cfg.id}_bus`,
        kind: 'school_bus',
        x: cfg.busPos[0],
        z: cfg.busPos[1],
        yaw: cfg.busPos[2],
        color: '#facc15',
      });
    }

    // Teachers, Principal, Guards & Uniformed Students
    const [tx, tz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, -w * 0.25, -d * 0.5 + 2.1);
    npcs.push({
      id: `${cfg.id}_teacher`,
      name: cfg.isCollege ? 'Prof. Nazir' : 'Ustad Bashir',
      zoneId: cfg.id,
      persona: 'teacher',
      category: 'school',
      uniformRole: 'teacher',
      x: tx,
      y: baseY + 0.34,
      z: tz,
      yaw: cfg.yaw,
      wanderRadius: 1.6,
      shirtHex: '#334155',
    });
    const [px1, pz1] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, w * 0.24, d * 0.12);
    npcs.push({
      id: `${cfg.id}_principal`,
      name: cfg.isCollege ? 'Dean Shazia' : 'Principal Shameema',
      zoneId: cfg.id,
      persona: 'teacher',
      category: 'school',
      uniformRole: 'teacher',
      x: px1,
      y: baseY + 0.34,
      z: pz1,
      yaw: cfg.yaw + Math.PI,
      wanderRadius: 1.2,
      shirtHex: '#4b5563',
      isWoman: true,
    });
    const studentSpots: [number, number][] = [
      [-w * 0.32, d * 0.5 + 2.4],
      [-w * 0.12, d * 0.5 + 3.0],
      [w * 0.16, d * 0.5 + 2.6],
      [-w * 0.22, -0.4],
    ];
    studentSpots.forEach(([sx, sz], sIdx) => {
      const [wx, wz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, sx, sz);
      npcs.push({
        id: `${cfg.id}_student_${sIdx}`,
        name: sIdx % 2 === 0 ? `Student Aamir` : `Student Zoya`,
        zoneId: cfg.id,
        persona: 'student',
        category: 'school',
        uniformRole: 'student',
        x: wx,
        y: sz < d * 0.5 ? baseY + 0.34 : groundHeightAt(wx, wz),
        z: wz,
        yaw: cfg.yaw + sIdx * 1.1,
        wanderRadius: 2.8,
        shirtHex: '#e2e8f0',
        isChild: !cfg.isCollege && sIdx < 3,
      });
    });
  };

  buildSchoolCampus({
    id: 'school_srinagar',
    name: 'Govt. Higher Sec. School',
    subtitle: 'Srinagar Model Campus · Classrooms · Lab · Library',
    cx: -118,
    cz: 204,
    yaw: Math.PI,
    roofColor: '#1e6b4c',
    busPos: [-128, 186, -Math.PI / 2],
  });
  buildSchoolCampus({
    id: 'school_kunzer',
    name: 'Chinar Valley Public School',
    subtitle: 'Kunzer Academy · Smart Class · Playground',
    cx: -222,
    cz: -158,
    yaw: 0.35,
    roofColor: '#8c2d2d',
    busPos: [-216, -142, 0.4],
  });
  buildSchoolCampus({
    id: 'college_boulevard',
    name: 'Kashmir Degree College',
    subtitle: 'Boulevard Campus · Science Lab · Lecture Halls',
    cx: 92,
    cz: 148,
    yaw: Math.PI,
    roofColor: '#1e40af',
    isCollege: true,
    busPos: [106, 134, Math.PI / 2],
  });

  // ============================================================================
  // 2. SPORTS GROUNDS & PLAYABLE 3D STADIUMS (FOOTBALL, CRICKET, BASKETBALL)
  // ============================================================================
  const addFloodlightTower = (parent: THREE.Group, lx: number, lz: number, wx: number, wz: number, targetX: number, targetZ: number) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 13.5, 8), steelMat);
    tower.position.set(lx, 6.75, lz);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 0.45), metalDarkMat);
    rack.position.set(lx, 13.6, lz);
    rack.lookAt(targetX - wx + lx, 12.0, targetZ - wz + lz);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fef3c7',
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.2), bulbMat);
    bulb.position.copy(rack.position);
    bulb.rotation.copy(rack.rotation);
    parent.add(tower, rack, bulb);
    animatedFloodlights.push({ bulbMat, cx: wx, cz: wz });
  };

  const makeScoreboardDisplay = (
    parent: THREE.Group,
    lx: number,
    ly: number,
    lz: number,
    title: string,
  ) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.7, 0.45), metalDarkMat);
    frame.position.set(lx, ly, lz);
    const screenMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#1e293b',
      emissiveMap: tex,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.25), screenMat);
    screen.position.set(lx, ly, lz + 0.24);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, ly, 8), steelMat);
    postL.position.set(lx - 2.6, ly * 0.5, lz);
    const postR = postL.clone();
    postR.position.set(lx + 2.6, ly * 0.5, lz);
    parent.add(frame, screen, postL, postR);

    const updateScoreboard = (pScore: number, oScore: number, clockText: string, status: string) => {
      ctx.fillStyle = '#090e14';
      ctx.fillRect(0, 0, 512, 192);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, 500, 180);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, 36);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px monospace';
      ctx.fillText(`${pScore}  -  ${oScore}`, 256, 102);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(clockText, 256, 140);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '18px sans-serif';
      ctx.fillText(status, 256, 170);
      tex.needsUpdate = true;
    };
    updateScoreboard(0, 0, 'READY TO PLAY', 'Press E near center to start match');
    return { updateScoreboard };
  };

  // Helper: Changing Room Cabin next to Stadiums
  const buildChangingRoom = (id: string, name: string, cx: number, cz: number, yaw: number) => {
    const baseY = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    g.rotation.y = yaw;
    scene.add(g);
    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    g.add(roofGroup, detailGroup);
    const w = 7.5;
    const d = 5.4;
    const wallH = 3.1;
    const b: CivicBuilding = {
      id,
      name,
      x: cx,
      z: cz,
      baseY,
      yaw,
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      halfW: w * 0.5,
      halfD: d * 0.5,
      maxY: baseY + wallH + 1.4,
      roofGroup,
      detailGroup,
    };
    buildings.push(b);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), concreteMat);
    floor.position.y = 0.12;
    g.add(floor);
    registerWalkableDeck({
      x: cx,
      z: cz,
      hw: w * 0.5,
      hd: d * 0.5,
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      topY: baseY + 0.24,
    });
    addWall(g, cx, cz, yaw, 0, 0.24 + wallH * 0.5, -d * 0.5, w, wallH, 0.24, brickWallMat, baseY);
    addWall(g, cx, cz, yaw, -w * 0.5, 0.24 + wallH * 0.5, 0, 0.24, wallH, d, brickWallMat, baseY);
    addWall(g, cx, cz, yaw, w * 0.5, 0.24 + wallH * 0.5, 0, 0.24, wallH, d, brickWallMat, baseY);
    addDoorWall(b, g, 'x', d * 0.5, -w * 0.5, w * 0.5, 0, 1.5, 0.24, wallH, 2.25, brickWallMat, {
      id: `${id}_door`,
      label: `${name} Door`,
      startOpen: true,
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.28, d + 0.5), steelMat);
    roof.position.y = 0.24 + wallH + 0.14;
    roofGroup.add(roof);

    // Lockers & Bench inside Changing Room
    for (let l = 0; l < 4; l++) {
      const locker = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.55), steelMat);
      locker.position.set(-2.2 + l * 0.9, 1.19, -d * 0.5 + 0.52);
      detailGroup.add(locker);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.48, 0.55), deskWoodMat);
    bench.position.set(0, 0.48, 0);
    detailGroup.add(bench);
  };

  // --- 2A. BAKSHI FOOTBALL STADIUM (-148, 186) ---
  {
    const cx = -148;
    const cz = 186;
    const baseY = groundHeightAt(cx, cz);
    const sg = new THREE.Group();
    sg.position.set(cx, baseY, cz);
    scene.add(sg);

    // Striped realistic turf
    for (let i = 0; i < 8; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(26, 0.12, 4.8),
        i % 2 === 0 ? turfGreenMat : turfAltMat,
      );
      stripe.position.set(0, 0.06, -16.8 + i * 4.8);
      stripe.receiveShadow = true;
      sg.add(stripe);
    }
    // Chalk lines & center circle
    const cRing = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.5, 28), chalkMat);
    cRing.rotation.x = -Math.PI / 2;
    cRing.position.y = 0.14;
    const midLine = new THREE.Mesh(new THREE.PlaneGeometry(25.2, 0.18), chalkMat);
    midLine.rotation.x = -Math.PI / 2;
    midLine.position.y = 0.14;
    sg.add(cRing, midLine);
    for (const gz of [-19.2, 19.2]) {
      const endLine = new THREE.Mesh(new THREE.PlaneGeometry(25.2, 0.18), chalkMat);
      endLine.rotation.x = -Math.PI / 2;
      endLine.position.set(0, 0.14, gz);
      sg.add(endLine);
      // 3D Goalpost + net frame
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8), chalkMat);
      postL.position.set(-3.4, 1.25, gz);
      const postR = postL.clone();
      postR.position.set(3.4, 1.25, gz);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.95, 8), chalkMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 2.5, gz);
      const net = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 2.45, 1.4),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', wireframe: true, transparent: true, opacity: 0.55 }),
      );
      net.position.set(0, 1.25, gz + (gz > 0 ? 0.72 : -0.72));
      sg.add(postL, postR, bar, net);
    }

    // Tiered Stadium Bleachers (West & East sides)
    for (const side of [-1, 1]) {
      for (let tier = 0; tier < 3; tier++) {
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.65, 32),
          tier % 2 === 0 ? concreteMat : safetyOrangeMat,
        );
        step.position.set(side * (14.4 + tier * 1.4), 0.35 + tier * 0.65, 0);
        step.castShadow = true;
        step.receiveShadow = true;
        sg.add(step);
      }
      addWallBoxCollider(colliders, cx, cz, 0, side * 16.0, 0, 4.4, 32, baseY, baseY + 2.8);
    }
    // 4 Floodlight Towers
    for (const [fx, fz] of [[-16, -21], [16, -21], [-16, 21], [16, 21]]) {
      addFloodlightTower(sg, fx, fz, cx + fx, cz + fz, cx, cz);
    }
    const { updateScoreboard } = makeScoreboardDisplay(sg, 0, 4.2, -23.5, 'BAKSHI FOOTBALL STADIUM');

    // Interactive Soccer Ball + Goalkeeper
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
    );
    ballMesh.position.set(cx, baseY + 0.38, cz);
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const keeperMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.28, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 }),
    );
    keeperMesh.position.set(cx, baseY + 0.85, cz - 18.2);
    scene.add(keeperMesh);

    buildChangingRoom('changing_football', 'Bakshi Changing Room', cx - 22, cz, Math.PI / 2);

    sportsArenas.push({
      id: 'zone_football',
      sport: 'football',
      venueName: 'Bakshi Football Stadium',
      cx,
      cy: baseY + 0.12,
      cz,
      yaw: 0,
      radius: 22,
      ballMesh,
      keeperMesh,
      goalHalfW: 3.4,
      goalHalfZ: 19.2,
      updateScoreboard,
    });
    points.push({
      id: 'sport_football_start',
      kind: 'sports',
      label: 'Play Football Match at Bakshi Stadium',
      x: cx,
      y: baseY,
      z: cz,
      radius: 6.5,
      targetId: 'zone_football',
      sportType: 'football',
    });

    // Football Players, Referee & Coach
    npcs.push(
      { id: 'fb_ref', name: 'Referee Tariq', zoneId: 'zone_football', persona: 'athlete', category: 'sports', uniformRole: 'referee', x: cx - 5, y: baseY + 0.14, z: cz + 4, yaw: 0.5, wanderRadius: 4, shirtHex: '#f8fafc' },
      { id: 'fb_p1', name: 'Player Bilal', zoneId: 'zone_football', persona: 'athlete', category: 'sports', uniformRole: 'athlete', x: cx + 6, y: baseY + 0.14, z: cz - 6, yaw: -1.1, wanderRadius: 5, shirtHex: '#2563eb' },
      { id: 'fb_p2', name: 'Player Danish', zoneId: 'zone_football', persona: 'athlete', category: 'sports', uniformRole: 'athlete', x: cx - 7, y: baseY + 0.14, z: cz - 10, yaw: 0.8, wanderRadius: 5, shirtHex: '#dc2626' },
    );
  }

  // --- 2B. SHER-I-KASHMIR CRICKET GROUND (196, 62) ---
  {
    const cx = 196;
    const cz = 62;
    const baseY = groundHeightAt(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, baseY, cz);
    scene.add(cg);

    const outfield = new THREE.Mesh(new THREE.CylinderGeometry(23.5, 24.0, 0.14, 36), turfGreenMat);
    outfield.position.y = 0.07;
    outfield.receiveShadow = true;
    const boundary = new THREE.Mesh(new THREE.RingGeometry(21.4, 21.8, 42), chalkMat);
    boundary.rotation.x = -Math.PI / 2;
    boundary.position.y = 0.16;
    // 22-yard compacted soil cricket pitch
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 18.2), armySandMat);
    pitch.position.y = 0.09;
    cg.add(outfield, boundary, pitch);

    // Wooden Stumps & Bails at both ends
    const stumpsGroup = new THREE.Group();
    for (const sz of [-8.2, 8.2]) {
      for (const sx of [-0.14, 0, 0.14]) {
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), deskWoodMat);
        stump.position.set(sx, 0.5, sz);
        stumpsGroup.add(stump);
      }
      const bail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.04), deskWoodMat);
      bail.position.set(0, 0.87, sz);
      stumpsGroup.add(bail);
    }
    cg.add(stumpsGroup);

    // Spectator Pavilion Stand (East arc)
    for (let tier = 0; tier < 3; tier++) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 22), tier % 2 === 0 ? concreteMat : craneYellowMat);
      stand.position.set(24.5 + tier * 1.4, 0.35 + tier * 0.65, 0);
      cg.add(stand);
    }
    addWallBoxCollider(colliders, cx, cz, 0, 26, 0, 4.4, 22, baseY, baseY + 2.8);

    for (const [fx, fz] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) {
      addFloodlightTower(cg, fx, fz, cx + fx, cz + fz, cx, cz);
    }
    const { updateScoreboard } = makeScoreboardDisplay(cg, 0, 4.2, -25.5, 'SHER-I-KASHMIR CRICKET');

    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 }),
    );
    ballMesh.position.set(cx, baseY + 0.3, cz - 7.5);
    scene.add(ballMesh);

    const bowlerGroup = new THREE.Group();
    const bowlerBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 }),
    );
    bowlerBody.position.y = 0.85;
    bowlerGroup.add(bowlerBody);
    bowlerGroup.position.set(cx, baseY + 0.14, cz - 9.2);
    scene.add(bowlerGroup);

    buildChangingRoom('changing_cricket', 'Cricket Pavilion Locker', cx - 25.5, cz, -Math.PI / 2);

    sportsArenas.push({
      id: 'zone_cricket',
      sport: 'cricket',
      venueName: 'Sher-i-Kashmir Cricket Ground',
      cx,
      cy: baseY + 0.16,
      cz,
      yaw: 0,
      radius: 23,
      ballMesh,
      bowlerGroup,
      stumpsGroup,
      goalHalfW: 2.2,
      goalHalfZ: 8.2,
      updateScoreboard,
    });
    points.push({
      id: 'sport_cricket_start',
      kind: 'sports',
      label: 'Play 6-Ball Cricket Over Challenge',
      x: cx,
      y: baseY,
      z: cz + 7.2,
      radius: 6.5,
      targetId: 'zone_cricket',
      sportType: 'cricket',
    });

    npcs.push(
      { id: 'ck_p1', name: 'Cricketer Parvez', zoneId: 'zone_cricket', persona: 'athlete', category: 'sports', uniformRole: 'athlete', x: cx + 9, y: baseY + 0.16, z: cz + 6, yaw: -1.4, wanderRadius: 4.5, shirtHex: '#f8fafc' },
      { id: 'ck_ump', name: 'Umpire Manzoor', zoneId: 'zone_cricket', persona: 'referee' as NpcVoicePersona, category: 'sports', uniformRole: 'referee', x: cx - 3.5, y: baseY + 0.16, z: cz - 10, yaw: 0.2, wanderRadius: 2.5, shirtHex: '#e2e8f0' },
    );
  }

  // --- 2C & 2D. BASKETBALL COURTS (College Courtyard 76, 148 & Baramulla -418, -42) ---
  const buildBasketballCourt = (id: string, venueName: string, cx: number, cz: number) => {
    const baseY = groundHeightAt(cx, cz);
    const bg = new THREE.Group();
    bg.position.set(cx, baseY, cz);
    scene.add(bg);

    const court = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.14, 21.5), asphaltCourtMat);
    court.position.y = 0.07;
    court.receiveShadow = true;
    const keyPaint = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 19.6),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.82 }),
    );
    keyPaint.rotation.x = -Math.PI / 2;
    keyPaint.position.y = 0.15;
    const midCircle = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.85, 24), chalkMat);
    midCircle.rotation.x = -Math.PI / 2;
    midCircle.position.y = 0.16;
    bg.add(court, keyPaint, midCircle);

    const hoops: [number, number, number][] = [];
    for (const side of [-1, 1]) {
      const hz = side * 9.8;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.3, 8), metalDarkMat);
      pole.position.set(0, 1.65, hz);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.15, 0.08), glassMat);
      board.position.set(0, 3.2, hz - side * 0.4);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.04, 8, 18),
        safetyOrangeMat,
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 2.95, hz - side * 0.82);
      bg.add(pole, board, rim);
      hoops.push([cx, baseY + 2.95, cz + hz - side * 0.82]);
    }
    addFloodlightTower(bg, -8, -11, cx - 8, cz - 11, cx, cz);
    addFloodlightTower(bg, 8, 11, cx + 8, cz + 11, cx, cz);
    const { updateScoreboard } = makeScoreboardDisplay(bg, 0, 3.8, -12.6, venueName.toUpperCase());

    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.55 }),
    );
    ballMesh.position.set(cx, baseY + 0.36, cz);
    scene.add(ballMesh);

    sportsArenas.push({
      id,
      sport: 'basketball',
      venueName,
      cx,
      cy: baseY + 0.15,
      cz,
      yaw: 0,
      radius: 13,
      ballMesh,
      hoops,
      goalHalfW: 0.45,
      goalHalfZ: 9.0,
      updateScoreboard,
    });
    points.push({
      id: `${id}_start`,
      kind: 'sports',
      label: `Play Basketball at ${venueName}`,
      x: cx,
      y: baseY,
      z: cz,
      radius: 5.5,
      targetId: id,
      sportType: 'basketball',
    });

    npcs.push({
      id: `${id}_ath`,
      name: 'Athlete Suhail',
      zoneId: id,
      persona: 'athlete',
      category: 'sports',
      uniformRole: 'athlete',
      x: cx + 3.5,
      y: baseY + 0.16,
      z: cz + 2,
      yaw: -1.5,
      wanderRadius: 3.5,
      shirtHex: '#f97316',
    });
  };
  buildBasketballCourt('zone_bball_blvd', 'College Basketball Court', 76, 148);
  buildBasketballCourt('zone_bball_baramulla', 'Baramulla Jhelum Court', -418, -42);

  // ============================================================================
  // 3. FICTIONAL KASHMIR ARMY CAMPS (2 CAMPS WITH ANIMATED GATES & BARRACKS)
  // ============================================================================
  const buildArmyCamp = (cfg: {
    id: string;
    name: string;
    subtitle: string;
    cx: number;
    cz: number;
    yaw: number;
    snowy?: boolean;
  }) => {
    const baseY = groundHeightAt(cfg.cx, cfg.cz);
    const ag = new THREE.Group();
    ag.position.set(cfg.cx, baseY, cfg.cz);
    ag.rotation.y = cfg.yaw;
    scene.add(ag);

    // Compacted gravel compound ground
    const compound = new THREE.Mesh(new THREE.BoxGeometry(30, 0.16, 26), armySandMat);
    compound.position.y = 0.08;
    compound.receiveShadow = true;
    ag.add(compound);

    // Perimeter security walls with front entrance gap (z = +13)
    const wallH = 2.4;
    addWall(ag, cfg.cx, cfg.cz, cfg.yaw, 0, wallH * 0.5, -13, 30, wallH, 0.4, concreteMat, baseY);
    addWall(ag, cfg.cx, cfg.cz, cfg.yaw, -15, wallH * 0.5, 0, 0.4, wallH, 26, concreteMat, baseY);
    addWall(ag, cfg.cx, cfg.cz, cfg.yaw, 15, wallH * 0.5, 0, 0.4, wallH, 26, concreteMat, baseY);
    addWall(ag, cfg.cx, cfg.cz, cfg.yaw, -9.2, wallH * 0.5, 13, 11.6, wallH, 0.4, concreteMat, baseY);
    addWall(ag, cfg.cx, cfg.cz, cfg.yaw, 9.2, wallH * 0.5, 13, 11.6, wallH, 0.4, concreteMat, baseY);

    // 2 Corner Watchtowers
    for (const wx of [-13.8, 13.8]) {
      const legs = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.6, 2.2), steelMat);
      legs.position.set(wx, 1.8, 11.8);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 2.6), armyOliveMat);
      cabin.position.set(wx, 4.65, 11.8);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.1, 4), armyOliveMat);
      cap.position.set(wx, 6.2, 11.8);
      cap.rotation.y = Math.PI / 4;
      ag.add(legs, cabin, cap);
    }

    // Security Checkpoint Sign & Animated Boom Gate Barrier (at local 0, 13)
    const gateSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.95, 0.16),
      new THREE.MeshStandardMaterial({
        map: makeBannerTex(cfg.name.toUpperCase(), cfg.subtitle, '#2b3822', '#facc15'),
        roughness: 0.45,
      }),
    );
    gateSign.position.set(0, 3.8, 13.0);
    ag.add(gateSign);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 0.45), metalDarkMat);
    postL.position.set(-3.1, 1.9, 13.0);
    const postR = postL.clone();
    postR.position.set(3.1, 1.9, 13.0);
    ag.add(postL, postR);

    const armPivot = new THREE.Group();
    armPivot.position.set(-2.95, 1.15, 13.0);
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.16, 0.14),
        s % 2 === 0 ? new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }) : chalkMat,
      );
      seg.position.set(0.5 + s * 0.95, 0, 0);
      armPivot.add(seg);
    }
    ag.add(armPivot);
    const gateCollider = addWallBoxCollider(colliders, cfg.cx, cfg.cz, cfg.yaw, 0, 13.0, 5.8, 0.4, baseY, baseY + 2.2);
    const [gwx, gwz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, 0, 14.5);
    const gateId = `${cfg.id}_gate`;
    gates.push({
      id: gateId,
      label: `${cfg.name} Boom Gate`,
      worldX: gwx,
      worldY: baseY,
      worldZ: gwz,
      armPivot,
      collider: gateCollider,
      isOpen: false,
      openFactor: 0,
    });
    points.push({
      id: gateId,
      kind: 'gate',
      label: `Operate ${cfg.name} Gate`,
      x: gwx,
      y: baseY,
      z: gwz,
      radius: 4.5,
      targetId: gateId,
    });

    // Guard Post Booth
    const booth = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 1.9), armyOliveMat);
    booth.position.set(-4.6, 1.3, 11.4);
    ag.add(booth);

    // Enterable Public Duty / Visitor Office (Back-Left) & Barracks (Back-Right)
    const buildCampBuilding = (bid: string, bname: string, lx: number, lz: number, bw: number, bd: number, isOffice: boolean) => {
      const bRoot = new THREE.Group();
      bRoot.position.set(lx, 0, lz);
      ag.add(bRoot);
      const roofG = new THREE.Group();
      const detG = new THREE.Group();
      bRoot.add(roofG, detG);
      const [bwx, bwz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, lx, lz);
      const b: CivicBuilding = {
        id: bid,
        name: bname,
        x: bwx,
        z: bwz,
        baseY,
        yaw: cfg.yaw,
        cos: Math.cos(cfg.yaw),
        sin: Math.sin(cfg.yaw),
        halfW: bw * 0.5,
        halfD: bd * 0.5,
        maxY: baseY + 3.8,
        roofGroup: roofG,
        detailGroup: detG,
      };
      buildings.push(b);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.24, bd), concreteMat);
      fl.position.y = 0.12;
      bRoot.add(fl);
      addWall(bRoot, bwx, bwz, cfg.yaw, 0, 1.8, -bd * 0.5, bw, 3.2, 0.24, armyOliveMat, baseY);
      addWall(bRoot, bwx, bwz, cfg.yaw, -bw * 0.5, 1.8, 0, 0.24, 3.2, bd, armyOliveMat, baseY);
      addWall(bRoot, bwx, bwz, cfg.yaw, bw * 0.5, 1.8, 0, 0.24, 3.2, bd, armyOliveMat, baseY);
      addDoorWall(b, bRoot, 'x', bd * 0.5, -bw * 0.5, bw * 0.5, 0, 1.6, 0.24, 3.2, 2.3, armyOliveMat, {
        id: `${bid}_door`,
        label: `${bname} Door`,
        startOpen: true,
      });
      const rSlab = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.5, 0.35, bd + 0.5), cfg.snowy ? chalkMat : armyOliveMat);
      rSlab.position.y = 3.55;
      roofG.add(rSlab);

      if (isOffice) {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.9), deskWoodMat);
        desk.position.set(0, 0.64, -bd * 0.2);
        const mapTable = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 1.2), armySandMat);
        mapTable.position.set(-bw * 0.25, 0.6, 0.6);
        detG.add(desk, mapTable);
        const [ox, oz] = localToWorld(bwx, bwz, cfg.yaw, 0, 0.4);
        points.push({
          id: `${bid}_duty_action`,
          kind: 'army_camp',
          label: `Duty Officer: Garrison Convoy Mission`,
          x: ox,
          y: baseY + 0.24,
          z: oz,
          radius: 3.4,
          targetId: cfg.id,
          missionId: 'army_convoy_patrol',
        });
      } else {
        // Barracks Bunk Beds
        for (let bk = 0; bk < 3; bk++) {
          const bed = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.52, 2.0), steelMat);
          bed.position.set(-bw * 0.3 + bk * 2.1, 0.5, -bd * 0.25);
          const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 1.85), armyOliveMat);
          mattress.position.set(-bw * 0.3 + bk * 2.1, 0.84, -bd * 0.25);
          detG.add(bed, mattress);
        }
      }
    };

    buildCampBuilding(`${cfg.id}_office`, `${cfg.name} Duty Office`, -7.5, -7.2, 8.2, 6.2, true);
    buildCampBuilding(`${cfg.id}_barracks`, `${cfg.name} Barracks`, 6.5, -7.2, 9.6, 6.2, false);

    // Training Ground Hurdles & Sandbag Wall
    for (let h = 0; h < 3; h++) {
      const hurdle = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.16), safetyOrangeMat);
      hurdle.position.set(7.5, 0.5, 1.5 + h * 2.8);
      ag.add(hurdle);
    }

    // Military Vehicles (Army Truck & Army Jeep)
    const [tx, tz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, -7.8, 3.2);
    const [jx, jz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, -1.8, 3.8);
    vehicleSpawns.push(
      { id: `${cfg.id}_truck`, kind: 'army_truck', x: tx, z: tz, yaw: cfg.yaw, color: '#4b5b3b' },
      { id: `${cfg.id}_jeep`, kind: 'army_jeep', x: jx, z: jz, yaw: cfg.yaw, color: '#556544' },
    );

    // Patrolling Uniformed Soldiers
    const sSpots: [number, number][] = [
      [-4.2, 12.6],
      [4.2, 12.6],
      [7.2, 0.8],
      [-7.2, -5.8],
    ];
    sSpots.forEach(([sx, sz], i) => {
      const [wx, wz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, sx, sz);
      npcs.push({
        id: `${cfg.id}_soldier_${i}`,
        name: i === 3 ? 'Capt. Vikram' : `Sepoy Shafiq`,
        zoneId: cfg.id,
        persona: 'soldier',
        category: 'army',
        uniformRole: 'soldier',
        x: wx,
        y: baseY + 0.18,
        z: wz,
        yaw: cfg.yaw + (i % 2 === 0 ? 0 : Math.PI),
        wanderRadius: i < 2 ? 1.8 : 4.2,
        shirtHex: '#4d5b3b',
      });
    });
  };

  buildArmyCamp({
    id: 'zone_army_chinar',
    name: 'Chinar Ridge Army Camp',
    subtitle: 'Authorized Entry · Garrison Office · Training Ground',
    cx: 112,
    cz: -222,
    yaw: 0,
  });
  buildArmyCamp({
    id: 'zone_army_apharwat',
    name: 'Apharwat Alpine Garrison',
    subtitle: 'High Altitude Outpost · Checkpost · Logistics',
    cx: -368,
    cz: -196,
    yaw: 0.4,
    snowy: true,
  });

  // ============================================================================
  // 4. ACTIVE CONSTRUCTION SITES & ROAD REPAIR CREWS (5 SITES)
  // ============================================================================
  const buildConstructionSite = (cfg: {
    id: string;
    name: string;
    cx: number;
    cz: number;
    yaw: number;
    stage: 'tower' | 'bridge' | 'foundation' | 'road_repair' | 'lodge';
    vehicleKind: 'construction_truck' | 'construction_loader';
  }) => {
    const baseY = groundHeightAt(cfg.cx, cfg.cz);
    const cg = new THREE.Group();
    cg.position.set(cfg.cx, baseY, cfg.cz);
    cg.rotation.y = cfg.yaw;
    scene.add(cg);

    // Site Pad
    const sitePad = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.14, 14),
      cfg.stage === 'road_repair' ? asphaltCourtMat : armySandMat,
    );
    sitePad.position.y = 0.07;
    sitePad.receiveShadow = true;
    cg.add(sitePad);

    // Stage-Specific Unfinished Structure + Scaffolding
    if (cfg.stage === 'tower' || cfg.stage === 'bridge' || cfg.stage === 'lodge') {
      const floors = cfg.stage === 'tower' ? 3 : 2;
      const bw = cfg.stage === 'bridge' ? 10 : 8.5;
      const bd = cfg.stage === 'bridge' ? 7 : 7.5;
      for (let f = 0; f < floors; f++) {
        const fy = 0.14 + f * 3.1;
        const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.28, bd), concreteMat);
        floorSlab.position.set(-1.5, fy + 3.0, -1.0);
        floorSlab.castShadow = true;
        cg.add(floorSlab);
        for (const sx of [-bw * 0.45, 0, bw * 0.45]) {
          for (const sz of [-bd * 0.45, bd * 0.45]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.0, 0.42), f === 0 ? brickWallMat : concreteMat);
            col.position.set(-1.5 + sx, fy + 1.5, -1.0 + sz);
            cg.add(col);
          }
        }
      }
      // Tubular Metal Scaffolding on front face
      for (let sc = 0; sc < 4; sc++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, floors * 3.1 + 0.6, 6), steelMat);
        pole.position.set(-5.2 + sc * 2.4, (floors * 3.1) * 0.5, 3.1);
        cg.add(pole);
      }
      const plank = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.1, 0.7), deskWoodMat);
      plank.position.set(-1.5, 3.1, 3.05);
      cg.add(plank);
      addWallBoxCollider(colliders, cfg.cx, cfg.cz, cfg.yaw, -1.5, -1.0, bw, bd, baseY, baseY + 6);
    } else if (cfg.stage === 'foundation') {
      // Rising brick walls from foundation pad
      const found = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.4, 8.0), concreteMat);
      found.position.set(-1.2, 0.24, -1.0);
      const halfBrick = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.5, 0.35), brickWallMat);
      halfBrick.position.set(-1.2, 1.0, -4.8);
      cg.add(found, halfBrick);
      addWallBoxCollider(colliders, cfg.cx, cfg.cz, cfg.yaw, -1.2, -4.8, 9.2, 0.6, baseY, baseY + 2.2);
    }

    // Animated Rotating Tower Crane for Tower & Foundation sites
    if (cfg.stage === 'tower' || cfg.stage === 'foundation') {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.85, 13.5, 0.85), craneYellowMat);
      mast.position.set(4.5, 6.75, -2.5);
      const jibPivot = new THREE.Group();
      jibPivot.position.set(4.5, 13.6, -2.5);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.65, 0.65), craneYellowMat);
      jib.position.set(-2.2, 0, 0);
      const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.2), concreteMat);
      counterWeight.position.set(3.2, -0.2, 0);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.8, 6), steelMat);
      cable.position.set(-6.2, -2.4, 0);
      const hookLoad = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), steelMat);
      hookLoad.position.set(-6.2, -4.9, 0);
      jibPivot.add(jib, counterWeight, cable, hookLoad);
      cg.add(mast, jibPivot);
      animatedCranes.push({ jibPivot, cx: cfg.cx, cz: cfg.cz, speed: cfg.stage === 'tower' ? 0.24 : -0.18, phase: cfg.cx * 0.05 });
    }

    // Animated Spinning Cement Mixer
    if (cfg.stage !== 'road_repair') {
      const mixerBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 1.0), craneYellowMat);
      mixerBase.position.set(4.2, 0.45, 3.2);
      const drumPivot = new THREE.Group();
      drumPivot.position.set(4.2, 1.15, 3.2);
      drumPivot.rotation.z = 0.42;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.25, 10), safetyOrangeMat);
      drumPivot.add(drum);
      cg.add(mixerBase, drumPivot);
      animatedMixers.push({ drum: drumPivot, cx: cfg.cx, cz: cfg.cz });
    }

    // Material Piles (Bricks, Sand Mound, Steel Rebar, Road Cones + Flashing Amber Beacon)
    const brickPallet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), brickWallMat);
    brickPallet.position.set(-5.6, 0.68, 4.4);
    const sandPile = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.1, 8), armySandMat);
    sandPile.position.set(-3.2, 0.6, 4.8);
    cg.add(brickPallet, sandPile);

    for (let c = 0; c < 4; c++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 8), safetyOrangeMat);
      cone.position.set(-5.5 + c * 3.4, 0.42, 6.6);
      const flashMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
      });
      const flash = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), flashMat);
      flash.position.set(-5.5 + c * 3.4, 0.8, 6.6);
      cg.add(cone, flash);
      animatedBeacons.push({ mat: flashMat, phase: c * 1.1 });
    }

    // Construction Signboard & Engineering Supply Desk Point
    const cSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.95, 0.14),
      new THREE.MeshStandardMaterial({
        map: makeBannerTex(cfg.name.toUpperCase(), 'WORK IN PROGRESS · HARDHAT ZONE', '#7c2d12', '#facc15'),
        roughness: 0.45,
      }),
    );
    cSign.position.set(0.8, 2.1, 6.4);
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), metalDarkMat);
    sPost.position.set(0.8, 1.1, 6.4);
    cg.add(cSign, sPost);

    const [ex, ez] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, 2.2, 5.4);
    points.push({
      id: `${cfg.id}_foreman`,
      kind: 'construction',
      label: `Site Engineer: Start Material Supply Run`,
      x: ex,
      y: baseY,
      z: ez,
      radius: 3.8,
      targetId: cfg.id,
      missionId: 'construction_supply_run',
    });

    // Parked Heavy Construction Vehicle
    const [vx, vz] = localToWorld(cfg.cx, cfg.cz, cfg.yaw, 5.6, -0.8);
    vehicleSpawns.push({
      id: `${cfg.id}_veh`,
      kind: cfg.vehicleKind,
      x: vx,
      z: vz,
      yaw: cfg.yaw + Math.PI * 0.5,
    });

    // Site Engineer & Construction Workers in Hardhats & High-Vis Vests
    npcs.push(
      { id: `${cfg.id}_eng`, name: 'Eng. Showkat', zoneId: cfg.id, persona: 'worker', category: 'construction', uniformRole: 'engineer', x: ex, y: baseY + 0.16, z: ez, yaw: cfg.yaw, wanderRadius: 2.0, shirtHex: '#f8fafc' },
      { id: `${cfg.id}_w1`, name: 'Worker Ghulam', zoneId: cfg.id, persona: 'worker', category: 'construction', uniformRole: 'worker', x: ex - 4.2, y: baseY + 0.16, z: ez - 1.5, yaw: cfg.yaw + 0.9, wanderRadius: 3.5, shirtHex: '#f97316' },
      { id: `${cfg.id}_w2`, name: 'Mason Mushtaq', zoneId: cfg.id, persona: 'worker', category: 'construction', uniformRole: 'worker', x: ex - 2.0, y: baseY + 0.16, z: ez - 3.0, yaw: cfg.yaw - 1.2, wanderRadius: 3.2, shirtHex: '#84cc16' },
    );
  };

  buildConstructionSite({
    id: 'zone_const_lal',
    name: 'Lal Chowk Tower Site',
    cx: -186,
    cz: 78,
    yaw: 0,
    stage: 'tower',
    vehicleKind: 'construction_truck',
  });
  buildConstructionSite({
    id: 'zone_const_rajbagh',
    name: 'Rajbagh Bridge & Annex Site',
    cx: -38,
    cz: 184,
    yaw: 0,
    stage: 'bridge',
    vehicleKind: 'construction_loader',
  });
  buildConstructionSite({
    id: 'zone_const_kunzer',
    name: 'Kunzer Bazaar Complex Site',
    cx: -214,
    cz: -98,
    yaw: 0.35,
    stage: 'foundation',
    vehicleKind: 'construction_truck',
  });
  buildConstructionSite({
    id: 'zone_const_tangmarg',
    name: 'Tangmarg Road Repair Site',
    cx: -264,
    cz: -178,
    yaw: 0.45,
    stage: 'road_repair',
    vehicleKind: 'construction_loader',
  });
  buildConstructionSite({
    id: 'zone_const_gulmarg',
    name: 'Gulmarg Ski Lodge Site',
    cx: -356,
    cz: -214,
    yaw: -0.25,
    stage: 'lodge',
    vehicleKind: 'construction_truck',
  });

  // --- Runtime Methods ---

  // ============================================================================
  // 5. HISTORIC JAMIA MASJID SRINAGAR (NOWHATTA OLD CITY)
  // ============================================================================
  {
    const cx = -195;
    const cz = -48;
    const baseY = groundHeightAt(cx, cz);
    const jg = new THREE.Group();
    jg.position.set(cx, baseY, cz);
    scene.add(jg);

    const roofG = new THREE.Group();
    const detG = new THREE.Group();
    jg.add(roofG, detG);

    const w = 32;
    const d = 32;
    const wallH = 6.2;
    const b: CivicBuilding = {
      id: 'jamia_masjid_nowhatta',
      name: 'Jamia Masjid Srinagar',
      x: cx,
      z: cz,
      baseY,
      yaw: 0,
      cos: 1,
      sin: 0,
      halfW: w * 0.5,
      halfD: d * 0.5,
      maxY: baseY + wallH + 6.5,
      roofGroup: roofG,
      detailGroup: detG,
    };
    buildings.push(b);

    const mossCourtyardMat = new THREE.MeshStandardMaterial({
      color: '#cfd6dc',
      map: textures.mossStone,
      bumpMap: textures.weatheredConcreteBump,
      bumpScale: 0.06,
      roughness: 0.78,
    });
    const carpetMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.prayerCarpet,
      roughness: 0.92,
    });
    const copperRoofMat = new THREE.MeshStandardMaterial({
      color: '#3c5a4f',
      roughness: 0.48,
      metalness: 0.35,
    });
    const latticeMat = new THREE.MeshStandardMaterial({
      color: '#5a3921',
      roughness: 0.76,
    });
    const mosqueLanternMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    animatedLampMats.push(mosqueLanternMat);

    // Spacious Stone & Moss-Paved Nowhatta Courtyard Deck
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(w + 14, 0.18, d + 14), mossCourtyardMat);
    courtyard.position.set(0, 0.09, 0);
    courtyard.receiveShadow = true;
    jg.add(courtyard);
    registerWalkableDeck({
      x: cx,
      z: cz,
      hw: (w + 12) * 0.5,
      hd: (d + 12) * 0.5,
      cos: 1,
      sin: 0,
      topY: baseY + 0.18,
    });

    // Raised Prayer Hall Sanctuary Platform (Western Qibla Wing, x: -15.6 .. -5.2)
    const hallDeck = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.08, 29.2), slateFloorMat);
    hallDeck.position.set(-10.4, 0.21, 0);
    hallDeck.receiveShadow = true;
    jg.add(hallDeck);
    const prayerCarpetMesh = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.03, 27.6), carpetMat);
    prayerCarpetMesh.position.set(-10.35, 0.26, 0);
    prayerCarpetMesh.receiveShadow = true;
    jg.add(prayerCarpetMesh);
    registerWalkableDeck({
      x: cx - 10.4,
      z: cz,
      hw: 5.2,
      hd: 14.4,
      cos: 1,
      sin: 0,
      topY: baseY + 0.26,
    });

    // Historic Kashmiri Red-Brick Exterior Walls with Traditional Gates
    // North & West solid walls
    addWall(jg, cx, cz, 0, 0, wallH * 0.5, -d * 0.5, w, wallH, 0.62, brickWallMat, baseY);
    addWall(jg, cx, cz, 0, -w * 0.5, wallH * 0.5, 0, 0.62, wallH, d, brickWallMat, baseY);

    // East Wall with interactive Eastern Bazaar Gate
    addDoorWall(b, jg, 'z', w * 0.5, -d * 0.5, d * 0.5, 0, 4.0, 0, wallH, 4.6, brickWallMat, {
      id: 'jamia_east_gate',
      label: 'Jamia East Cloister Gate',
      startOpen: true,
      isGlass: false,
    });

    // South Façade with Grand Central Entrance Gateway
    addDoorWall(b, jg, 'x', d * 0.5, -w * 0.5, w * 0.5, 0, 4.4, 0, wallH, 4.8, brickWallMat, {
      id: 'jamia_main_gate',
      label: 'Jamia Masjid Main Gate',
      startOpen: true,
      isGlass: false,
    });

    // Carved Brick Parapet & Pinjrakari Timber Cornices
    const topCorniceN = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.34, 0.8), woodTrimMat);
    topCorniceN.position.set(0, wallH + 0.14, -d * 0.5);
    const topCorniceW = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.34, d + 0.5), woodTrimMat);
    topCorniceW.position.set(-w * 0.5, wallH + 0.14, 0);
    const topCorniceE = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.34, d + 0.5), woodTrimMat);
    topCorniceE.position.set(w * 0.5, wallH + 0.14, 0);
    const topCorniceS = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.34, 0.8), woodTrimMat);
    topCorniceS.position.set(0, wallH + 0.14, d * 0.5);
    jg.add(topCorniceN, topCorniceW, topCorniceE, topCorniceS);

    // Traditional Kashmiri Pyramidal Brangh Roofs & Copper-Brass Spires over 4 Portals
    const addBranghSpire = (
      targetParent: THREE.Group,
      sx: number,
      sy: number,
      sz: number,
      spanW: number,
      spanD: number,
      heightScale = 1.0,
    ) => {
      const eave = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.24, spanD), woodTrimMat);
      eave.position.set(sx, sy, sz);
      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(Math.max(spanW, spanD) * 0.58, 2.3 * heightScale, 4), copperRoofMat);
      tier1.position.set(sx, sy + 1.15 * heightScale, sz);
      tier1.rotation.y = Math.PI / 4;
      tier1.scale.set(spanW / Math.max(spanW, spanD), 1, spanD / Math.max(spanW, spanD));
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.34, 1.3 * heightScale, spanD * 0.34), woodTrimMat);
      lantern.position.set(sx, sy + 2.35 * heightScale, sz);
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(Math.max(spanW, spanD) * 0.28, 2.4 * heightScale, 4), copperRoofMat);
      tier2.position.set(sx, sy + 3.9 * heightScale, sz);
      tier2.rotation.y = Math.PI / 4;
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.45 * heightScale, 8), brassMat);
      finial.position.set(sx, sy + 5.55 * heightScale, sz);
      targetParent.add(eave, tier1, lantern, tier2, finial);
    };

    // South Gate Spire, East Gate Spire, North Gate Spire (always visible) & Grand Western Sanctuary Roof (in roofGroup)
    addBranghSpire(jg, 0, wallH + 0.32, d * 0.5 - 0.5, 7.6, 5.4, 0.95);
    addBranghSpire(jg, w * 0.5 - 0.5, wallH + 0.32, 0, 5.2, 7.4, 0.85);
    addBranghSpire(jg, 0, wallH + 0.32, -d * 0.5 + 0.5, 6.8, 4.8, 0.8);

    // Prayer Hall Cedar Roof + Tall Central Brangh Spire inside roofG (fades cleanly when walking inside Iwan)
    const hallRoofDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.26, d - 0.4), woodTrimMat);
    hallRoofDeck.position.set(-10.4, wallH + 0.12, 0);
    hallRoofDeck.castShadow = true;
    roofG.add(hallRoofDeck);
    addBranghSpire(roofG, -10.6, wallH + 0.35, 0, 9.4, 9.8, 1.18);

    // Historic Deodar Cedar Prayer Hall Colonnade Pillars (wooden plinths + octagonal shafts)
    for (const px of [-13.2, -9.4, -5.6]) {
      for (const pz of [-12, -8, -4, 0, 4, 8, 12]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.76), slateFloorMat);
        plinth.position.set(px, 0.42, pz);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, wallH - 0.35, 8), woodTrimMat);
        pillar.position.set(px, 0.42 + (wallH - 0.35) * 0.5, pz);
        pillar.castShadow = true;
        jg.add(plinth, pillar);
      }
    }

    // Mihrab (Qibla Prayer Niche on Western Wall) & Walnut Minbar Pulpit
    const mihrabFrame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.3, 3.2), woodTrimMat);
    mihrabFrame.position.set(-15.45, 2.35, 0);
    const mihrabArch = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 3.6, 2.2),
      new THREE.MeshStandardMaterial({ color: '#064e3b', roughness: 0.45 }),
    );
    mihrabArch.position.set(-15.32, 2.1, 0);
    const mihrabGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.85, 2.48), brassMat);
    mihrabGoldTrim.position.set(-15.37, 2.12, 0);
    jg.add(mihrabFrame, mihrabGoldTrim, mihrabArch);

    // 3-Stepped Walnut Minbar Pulpit beside Mihrab
    for (let st = 0; st < 3; st++) {
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34 * (st + 1), 1.05), deskWoodMat);
      stepMesh.position.set(-14.6 + (2 - st) * 0.58, 0.25 + 0.17 * (st + 1), 2.95);
      detG.add(stepMesh);
    }
    const minbarCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.55, 1.05), woodTrimMat);
    minbarCanopy.position.set(-14.7, 1.95, 2.95);
    detG.add(minbarCanopy);

    // Pinjrakari Timber Lattice Screens along North/South Prayer Hall sides
    for (const lz of [-14.2, 14.2]) {
      const lattice = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.8, 0.16), latticeMat);
      lattice.position.set(-10.4, 1.65, lz);
      detG.add(lattice);
    }

    // Joota Ghar (Shoe Rack near Prayer Hall Entrance at local x = -4.0, z = 6.2)
    const shoeRackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.28, 3.1), deskWoodMat);
    shoeRackFrame.position.set(-4.0, 0.82, 6.2);
    jg.add(shoeRackFrame);
    const shoeColorMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.72 });
    const shoeBrownMat = new THREE.MeshStandardMaterial({ color: '#5c3419', roughness: 0.74 });
    for (let shelf = 0; shelf < 3; shelf++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 3.0), woodTrimMat);
      plank.position.set(-4.0, 0.36 + shelf * 0.38, 6.2);
      jg.add(plank);
      for (let pair = 0; pair < 4; pair++) {
        const sz = 5.15 + pair * 0.68;
        const sMat = (shelf + pair) % 2 === 0 ? shoeColorMat : shoeBrownMat;
        const sL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), sMat);
        sL.position.set(-4.0, 0.43 + shelf * 0.38, sz - 0.07);
        const sR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), sMat);
        sR.position.set(-4.0, 0.43 + shelf * 0.38, sz + 0.07);
        jg.add(sL, sR);
      }
    }

    // Covered Wudu Khana (Ablution Area in North-East Courtyard: x: 4.5..12.5, z: -12.8..-8.2)
    const wuduRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 4.6), copperRoofMat);
    wuduRoof.position.set(8.5, 3.15, -10.5);
    wuduRoof.castShadow = true;
    jg.add(wuduRoof);
    for (const wx of [4.8, 12.2]) {
      for (const wz of [-12.5, -8.5]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.0, 8), woodTrimMat);
        col.position.set(wx, 1.65, wz);
        jg.add(col);
      }
    }
    const wuduTrough = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.72, 1.15), slateFloorMat);
    wuduTrough.position.set(8.5, 0.54, -10.8);
    const wuduWater = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.08, 0.88),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.14, transparent: true, opacity: 0.84 }),
    );
    wuduWater.position.set(8.5, 0.88, -10.8);
    jg.add(wuduTrough, wuduWater);
    const tapStreamMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.78,
    });
    for (let tIdx = 0; tIdx < 5; tIdx++) {
      const tx = 5.7 + tIdx * 1.4;
      const tapPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 6), brassMat);
      tapPipe.position.set(tx, 1.05, -10.35);
      const tapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.22), brassMat);
      tapSpout.position.set(tx, 1.16, -10.44);
      const stool = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.48), concreteMat);
      stool.position.set(tx, 0.39, -9.45);
      const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.34, 6), tapStreamMat);
      stream.position.set(tx, 0.98, -10.54);
      jg.add(tapPipe, tapSpout, stool, stream);
      animatedWaterJets.push({
        mesh: stream,
        baseX: tx,
        baseY: 0.98,
        baseZ: -10.54,
        phase: tIdx * 1.1,
        mode: 'stream',
        cx,
        cz,
      });
    }

    // Central Hawz Fountain Basin & Animated Flowing Water Droplets (x = 1.6, z = 0)
    const fx = 1.6;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.56, 24), slateFloorMat);
    basin.position.set(fx, 0.32, 0);
    const waterPool = new THREE.Mesh(
      new THREE.CylinderGeometry(3.05, 3.05, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.12, transparent: true, opacity: 0.86 }),
    );
    waterPool.position.set(fx, 0.48, 0);
    const fountainSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 2.0, 8), brassMat);
    fountainSpout.position.set(fx, 1.35, 0);
    const fountainBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.35, 0.24, 16), brassMat);
    fountainBowl.position.set(fx, 1.48, 0);
    jg.add(basin, waterPool, fountainSpout, fountainBowl);

    for (let j = 0; j < 8; j++) {
      const ang = (j / 8) * Math.PI * 2;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), tapStreamMat);
      drop.position.set(fx + Math.cos(ang) * 0.4, 1.9, Math.sin(ang) * 0.4);
      jg.add(drop);
      animatedWaterJets.push({
        mesh: drop,
        baseX: fx + Math.cos(ang) * 0.45,
        baseY: 2.25,
        baseZ: Math.sin(ang) * 0.45,
        phase: (j / 8) * Math.PI * 2,
        mode: 'arc',
        cx,
        cz,
      });
    }

    // Charbagh Lawn Quadrants, Trimmed Cypresses & Brass Courtyard Lamps
    const jamiaCypressMat = new THREE.MeshStandardMaterial({
      color: '#22543d',
      map: textures.pineNeedles,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    for (const [gx, gz] of [[7.8, 7.6], [-1.5, -10.2], [11.5, 11.2], [-18.5, -17.5], [18.5, 17.5]]) {
      const inCourtyard = Math.abs(gx) < 14 && Math.abs(gz) < 14;
      const turfBed = new THREE.Mesh(new THREE.BoxGeometry(inCourtyard ? 5.2 : 6.6, 0.22, inCourtyard ? 4.4 : 6.6), turfGreenMat);
      turfBed.position.set(gx, 0.14, gz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.85, 7), woodTrimMat);
      trunk.position.set(gx, 0.56, gz);
      const cR = inCourtyard ? 1.15 : 1.75;
      const cH = inCourtyard ? 2.6 : 3.1;
      const bush = new THREE.Mesh(new THREE.ConeGeometry(cR, cH, 9, 1, true), jamiaCypressMat);
      bush.position.set(gx, inCourtyard ? 1.72 : 1.9, gz);
      bush.castShadow = true;
      const bushTop = new THREE.Mesh(new THREE.ConeGeometry(cR * 0.72, cH * 0.72, 9, 1, true), jamiaCypressMat);
      bushTop.position.set(gx, inCourtyard ? 2.35 : 2.65, gz);
      bushTop.rotation.y = 0.6;
      bushTop.castShadow = true;
      jg.add(turfBed, trunk, bush, bushTop);
    }
    for (const [lx, lz] of [[5.5, 4.2], [-3.8, -4.2], [-3.8, 4.2], [12.5, 4.2]]) {
      const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 8), metalDarkMat);
      lampPost.position.set(lx, 1.75, lz);
      const lanternBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mosqueLanternMat);
      lanternBulb.position.set(lx, 3.45, lz);
      jg.add(lampPost, lanternBulb);
    }

    // Heritage Signboard reading "JAMIA MASJID SRINAGAR"
    const jamiaSign = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.2, 0.16),
      new THREE.MeshStandardMaterial({
        map: makeBannerTex('JAMIA MASJID SRINAGAR', 'NOWHATTA · HISTORIC ISLAMIC ARCHITECTURE', '#7c2d12', '#facc15'),
        roughness: 0.45,
      }),
    );
    jamiaSign.position.set(0, wallH + 0.85, d * 0.5 + 0.3);
    jg.add(jamiaSign);

    // Interactive Mosque Action Points (Courtyard Azan + Prayer Hall Jamaat)
    const [jx, jz] = localToWorld(cx, cz, 0, 2.5, 6.2);
    points.push({
      id: 'jamia_visit_point',
      kind: 'mosque',
      label: 'Hear Azan & Explore Jamia Masjid',
      x: jx,
      y: baseY,
      z: jz,
      radius: 6.5,
      targetId: 'jamia_masjid_nowhatta',
    });
    const [pxHall, pzHall] = localToWorld(cx, cz, 0, -9.8, 0);
    points.push({
      id: 'jamia_prayer_hall',
      kind: 'mosque',
      label: 'Pray Namaz in Saff & Hear Azan',
      x: pxHall,
      y: baseY + 0.26,
      z: pzHall,
      radius: 6.5,
      targetId: 'jamia_masjid_nowhatta',
    });

    // Imam leading Jamaat at Mihrab + Kashmiri Male Worshippers in Pherans & Skullcaps
    npcs.push({
      id: 'jamia_imam',
      name: 'Imam Maulana Tariq',
      zoneId: 'jamia_masjid_nowhatta',
      persona: 'elder',
      category: 'village',
      uniformRole: 'imam',
      x: cx - 14.3,
      y: baseY + 0.26,
      z: cz,
      yaw: -Math.PI / 2,
      wanderRadius: 0.35,
      shirtHex: '#f8fafc',
      isElder: true,
    });

    const saffSlots: [number, number, string][] = [
      [-11.5, -5.2, '#4f3828'],
      [-11.5, -2.6, '#334155'],
      [-11.5, 0.0, '#5c6268'],
      [-11.5, 2.6, '#483b32'],
      [-8.7, -3.9, '#2c3e5e'],
      [-8.7, -1.3, '#542029'],
      [-8.7, 1.3, '#3b4f3a'],
    ];
    saffSlots.forEach(([sx, sz, col], sIdx) => {
      npcs.push({
        id: `jamia_namazi_${sIdx + 1}`,
        name: sIdx % 2 === 0 ? `Haji Bashir ${sIdx + 1}` : `Peer Ghulam ${sIdx + 1}`,
        zoneId: 'jamia_masjid_nowhatta',
        persona: sIdx % 2 === 0 ? 'elder' : 'man',
        category: 'village',
        uniformRole: 'worshipper',
        x: cx + sx,
        y: baseY + 0.26,
        z: cz + sz,
        yaw: -Math.PI / 2,
        wanderRadius: 0.4,
        shirtHex: col,
        isElder: sIdx < 3,
      });
    });

    // Two Worshippers at the Wudu Khana performing ablution & strolling respectfully
    npcs.push(
      {
        id: 'jamia_wudu_1',
        name: 'Bilal Ahmad',
        zoneId: 'jamia_masjid_nowhatta',
        persona: 'man',
        category: 'village',
        uniformRole: 'worshipper',
        x: cx + 7.1,
        y: baseY + 0.18,
        z: cz - 9.45,
        yaw: Math.PI,
        wanderRadius: 0.6,
        shirtHex: '#374151',
      },
      {
        id: 'jamia_wudu_2',
        name: 'Haji Mohammad',
        zoneId: 'jamia_masjid_nowhatta',
        persona: 'elder',
        category: 'village',
        uniformRole: 'worshipper',
        x: cx + 9.9,
        y: baseY + 0.18,
        z: cz - 9.45,
        yaw: Math.PI,
        wanderRadius: 0.6,
        shirtHex: '#e5e7eb',
        isElder: true,
      },
      {
        id: 'jamia_visitor_1',
        name: 'Farooq Nowhatta',
        zoneId: 'jamia_masjid_nowhatta',
        persona: 'man',
        category: 'village',
        uniformRole: 'worshipper',
        x: cx + 4.8,
        y: baseY + 0.18,
        z: cz + 4.5,
        yaw: -1.1,
        wanderRadius: 4.0,
        shirtHex: '#5b4c3a',
      },
    );
  }

  const findBuildingAt = (wx: number, wy: number, wz: number): CivicBuilding | null => {
    for (const b of buildings) {
      if (wy < b.baseY - 0.5 || wy > b.maxY) continue;
      const dx = wx - b.x;
      const dz = wz - b.z;
      const lx = dx * b.cos - dz * b.sin;
      const lz = dx * b.sin + dz * b.cos;
      if (Math.abs(lx) <= b.halfW - 0.12 && Math.abs(lz) <= b.halfD - 0.12) {
        return b;
      }
    }
    return null;
  };

  const toggleDoor = (doorId: string): CivicDoor | null => {
    const d = doors.find((item) => item.id === doorId);
    if (!d) return null;
    d.isOpen = !d.isOpen;
    d.collider.disabled = d.isOpen;
    return d;
  };

  const toggleGate = (gateId: string): ArmyGate | null => {
    const g = gates.find((item) => item.id === gateId);
    if (!g) return null;
    g.isOpen = !g.isOpen;
    g.collider.disabled = g.isOpen;
    return g;
  };

  const ringBell = (bellId: string): SchoolBell | null => {
    const bl = bells.find((item) => item.id === bellId);
    if (!bl) return null;
    bl.ringTimer = 3.0;
    return bl;
  };

  let detailTimer = 1.0;
  let lastCivicPx = NaN;
  let lastCivicPz = NaN;
  let lastFloodInt = -1;

  const update = (dt: number, elapsed: number, px: number, py: number, pz: number, lampGlow: number) => {
    // Animate Hinged Doors
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.openFactor - target) > 0.002) {
        d.openFactor = THREE.MathUtils.damp(d.openFactor, target, 10, dt);
        d.pivot.rotation.y = THREE.MathUtils.lerp(d.closedAngle, d.openAngle, d.openFactor);
      }
    }

    // Animate Army Boom Gates (lift smoothly 76 degrees)
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const target = g.isOpen ? 1 : 0;
      if (Math.abs(g.openFactor - target) > 0.002) {
        g.openFactor = THREE.MathUtils.damp(g.openFactor, target, 7, dt);
        g.armPivot.rotation.z = g.openFactor * 1.32;
      }
    }

    // Animate Ringing School Bells
    for (let i = 0; i < bells.length; i++) {
      const bl = bells[i];
      if (bl.ringTimer > 0) {
        bl.ringTimer = Math.max(0, bl.ringTimer - dt);
        bl.bellGroup.rotation.z = Math.sin(elapsed * 22) * 0.42 * Math.min(1, bl.ringTimer);
      } else if (Math.abs(bl.bellGroup.rotation.z) > 0.002) {
        bl.bellGroup.rotation.z = THREE.MathUtils.damp(bl.bellGroup.rotation.z, 0, 10, dt);
      }
    }

    // Animate Tower Cranes & Cement Mixers (distance-culled)
    for (let i = 0; i < animatedCranes.length; i++) {
      const c = animatedCranes[i];
      const dx = c.cx - px;
      const dz = c.cz - pz;
      if (dx * dx + dz * dz > 260 * 260) continue;
      c.jibPivot.rotation.y = Math.sin(elapsed * c.speed + c.phase) * 0.85;
    }
    for (let i = 0; i < animatedMixers.length; i++) {
      const m = animatedMixers[i];
      const dx = m.cx - px;
      const dz = m.cz - pz;
      if (dx * dx + dz * dz > 160 * 160) continue;
      m.drum.rotation.y += dt * 2.2;
    }

    // Stadium Floodlights & Construction Beacons
    const floodInt = Math.round((0.25 + lampGlow * 1.85) * 40) / 40;
    if (floodInt !== lastFloodInt) {
      lastFloodInt = floodInt;
      for (let i = 0; i < animatedFloodlights.length; i++) {
        animatedFloodlights[i].bulbMat.emissiveIntensity = floodInt;
      }
    }
    for (let i = 0; i < animatedBeacons.length; i++) {
      const bc = animatedBeacons[i];
      bc.mat.emissiveIntensity = 0.25 + Math.max(0, Math.sin(elapsed * 4.5 + bc.phase)) * 1.4;
    }

    // Mosque Courtyard Lanterns & Animated Fountain / Wudu Water Streams (culled < 65m)
    for (let i = 0; i < animatedLampMats.length; i++) {
      animatedLampMats[i].emissiveIntensity = 0.22 + lampGlow * 1.45;
    }
    for (let i = 0; i < animatedWaterJets.length; i++) {
      const wj = animatedWaterJets[i];
      const dx = wj.cx - px;
      const dz = wj.cz - pz;
      if (dx * dx + dz * dz > 65 * 65) continue;
      if (wj.mode === 'arc') {
        const life = (elapsed * 1.35 + wj.phase) % 1;
        const radial = 0.15 + life * 1.65;
        const angle = wj.phase;
        wj.mesh.position.set(
          1.6 + Math.cos(angle) * radial,
          1.52 + Math.sin(life * Math.PI) * 1.05 - life * 0.68,
          Math.sin(angle) * radial,
        );
        const s = 0.7 + Math.sin(life * Math.PI) * 0.5;
        wj.mesh.scale.setScalar(s);
      } else {
        const pulse = 0.85 + Math.sin(elapsed * 14 + wj.phase) * 0.18;
        wj.mesh.scale.set(pulse, 0.92 + Math.cos(elapsed * 12 + wj.phase) * 0.1, pulse);
      }
    }

    // Interior Detail Culling & Pooled Warm Indoor Light (throttled ~5 Hz)
    detailTimer += dt;
    if (detailTimer >= 0.18 || Math.abs(px - lastCivicPx) > 3 || Math.abs(pz - lastCivicPz) > 3) {
      detailTimer = 0;
      lastCivicPx = px;
      lastCivicPz = pz;
      let nearB: CivicBuilding | null = null;
      let nearDistSq = 48 * 48;
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const dx = b.x - px;
        const dz = b.z - pz;
        const dSq = dx * dx + dz * dz;
        const showDetail = dSq < 58 * 58;
        if (b.detailGroup.visible !== showDetail) b.detailGroup.visible = showDetail;
        if (dSq < nearDistSq) {
          nearDistSq = dSq;
          nearB = b;
        }
      }
      if (nearB && nearDistSq < 18 * 18) {
        civicPointLight.visible = true;
        civicPointLight.position.set(nearB.x, nearB.baseY + 2.8, nearB.z);
        civicPointLight.intensity = 1.2 + lampGlow * 0.9;
      } else {
        civicPointLight.visible = false;
      }
    }
    void py;
  };

  return {
    buildings,
    doors,
    gates,
    bells,
    points,
    sportsArenas,
    npcs,
    vehicleSpawns,
    findBuildingAt,
    toggleDoor,
    toggleGate,
    ringBell,
    update,
  };
}
