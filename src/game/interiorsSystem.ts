import * as THREE from 'three';
import {
  HOTEL_DEFS,
  type HotelDef,
  type ShopType,
} from './types';
import type { ProceduralTextureSet } from './textures';
import {
  clearInteriorWalkables,
  groundHeightAt,
  registerDynamicPlatform,
  registerWalkableDeck,
  registerWalkableRamp,
  type ColliderBox,
} from './worldMath';
import type { NpcDialogueCategory, NpcVoicePersona } from './koshurDialogue';

export interface InteriorDoor {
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
  locked?: boolean;
}

export interface InteriorElevator {
  id: string;
  buildingId: string;
  buildingName: string;
  worldX: number;
  worldZ: number;
  baseY: number;
  floor1Y: number;
  floor2Y: number;
  cabGroup: THREE.Group;
  currentY: number;
  targetFloor: 1 | 2;
  moving: boolean;
  callPoints: { floor: 1 | 2; x: number; y: number; z: number }[];
}

export interface InteriorNpcSpec {
  id: string;
  name: string;
  buildingId: string;
  persona: NpcVoicePersona;
  category: NpcDialogueCategory;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wanderRadius: number;
  shirtHex: string;
  isWoman?: boolean;
  isChild?: boolean;
  isElder?: boolean;
  hasKangri?: boolean;
}

export interface InteriorPointAction {
  id: string;
  kind: 'shop' | 'hotel' | 'bed' | 'tea' | 'wardrobe';
  buildingId: string;
  buildingName: string;
  shopType?: ShopType;
  hotelId?: string;
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface EnterableBuilding {
  id: string;
  name: string;
  kind: 'shop' | 'hotel' | 'motel' | 'guesthouse' | 'house';
  shopType?: ShopType;
  hotelId?: string;
  x: number;
  z: number;
  baseY: number;
  yaw: number;
  cos: number;
  sin: number;
  halfW: number;
  halfD: number;
  maxY: number;
  floors: number;
  rootGroup: THREE.Group;
  roofGroup: THREE.Group;
  interiorDetailGroup: THREE.Group;
}

export interface InteriorsSystem {
  buildings: EnterableBuilding[];
  doors: InteriorDoor[];
  elevators: InteriorElevator[];
  npcs: InteriorNpcSpec[];
  points: InteriorPointAction[];
  playerStartSpawn: { x: number; y: number; z: number; yaw: number; buildingId: string };
  findBuildingAt: (wx: number, wy: number, wz: number) => EnterableBuilding | null;
  toggleDoor: (doorId: string) => InteriorDoor | null;
  triggerElevator: (elevatorId: string) => InteriorElevator | null;
  update: (dt: number, px: number, py: number, pz: number, lampGlow: number) => void;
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

function addSegmentedWallCollider(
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
  const segCount = Math.max(2, Math.ceil(length / 0.58));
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

const signTexCache = new Map<string, THREE.CanvasTexture>();

function makeFasciaSign(
  title: string,
  subtitle: string,
  bg: string,
  accent: string,
  titleColor = '#ffffff',
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${bg}|${accent}|${titleColor}`;
  const cached = signTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 18, 492, 92);

  ctx.fillStyle = titleColor;
  ctx.textAlign = 'center';
  ctx.font = title.length > 22 ? 'bold 28px sans-serif' : 'bold 34px sans-serif';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(subtitle, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  signTexCache.set(key, tex);
  return tex;
}

export function createKashmirInteriorsSystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  chunks: {
    lalChowk: THREE.Group;
    dalGate: THREE.Group;
    oldSrinagar: THREE.Group;
    rajbagh: THREE.Group;
    kunzer: THREE.Group;
    tangmarg: THREE.Group;
    gulmarg: THREE.Group;
    northTowns: THREE.Group;
    pahalgam: THREE.Group;
  },
): InteriorsSystem {
  clearInteriorWalkables();

  const buildings: EnterableBuilding[] = [];
  const doors: InteriorDoor[] = [];
  const elevators: InteriorElevator[] = [];
  const npcs: InteriorNpcSpec[] = [];
  const points: InteriorPointAction[] = [];

  // Pooled warm interior point light following whichever building the player is inside/nearest
  const interiorWarmLight = new THREE.PointLight('#ffdca8', 1.45, 22, 1.5);
  interiorWarmLight.visible = false;
  scene.add(interiorWarmLight);

  // Shared materials
  const wallOuterMat = new THREE.MeshStandardMaterial({
    color: '#ede5d6',
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.06,
    roughness: 0.85,
  });
  const wallBrickMat = new THREE.MeshStandardMaterial({
    color: '#d8b79d',
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.06,
    roughness: 0.88,
  });
  const wallInnerMat = new THREE.MeshStandardMaterial({
    color: '#f3ece1',
    roughness: 0.84,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: '#5c3c24',
    map: textures.woodDeck,
    roughness: 0.72,
  });
  const woodLightMat = new THREE.MeshStandardMaterial({
    color: '#8f6039',
    map: textures.woodDeck,
    roughness: 0.68,
  });
  const floorWoodMat = new THREE.MeshStandardMaterial({
    color: '#784e2e',
    map: textures.woodDeck,
    roughness: 0.78,
  });
  const tileFloorMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    map: textures.marble,
    roughness: 0.35,
    metalness: 0.08,
  });
  const bathTileMat = new THREE.MeshStandardMaterial({
    color: '#e2eef4',
    roughness: 0.25,
    metalness: 0.1,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    map: textures.carpet,
    roughness: 0.92,
  });
  const namdaMat = new THREE.MeshStandardMaterial({
    map: textures.namdaCarpet,
    roughness: 0.95,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#d87a4a',
    map: textures.copperHammered,
    roughness: 0.24,
    metalness: 0.88,
  });
  const wickerMat = new THREE.MeshStandardMaterial({
    color: '#9c7143',
    map: textures.willowWeave,
    bumpMap: textures.willowWeaveBump,
    bumpScale: 0.05,
    roughness: 0.84,
  });
  const mossPavingMat = new THREE.MeshStandardMaterial({
    color: '#a8a295',
    map: textures.mossStone,
    bumpMap: textures.weatheredConcreteBump,
    bumpScale: 0.06,
    roughness: 0.9,
  });
  const snowRoofMat = new THREE.MeshStandardMaterial({
    color: '#eef4fa',
    roughness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#a8d4eb',
    map: textures.windowReflect,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.56,
  });
  const coolerGlowMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d49b38',
    roughness: 0.28,
    metalness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.25,
    metalness: 0.88,
  });
  const tandoorGlowMat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    emissive: '#f97316',
    emissiveIntensity: 1.15,
    roughness: 0.4,
  });
  const bedSheetMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 });
  const quiltRedMat = new THREE.MeshStandardMaterial({ color: '#8f2d38', roughness: 0.82 });
  const quiltTealMat = new THREE.MeshStandardMaterial({ color: '#1f5a66', roughness: 0.82 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.78 });
  const paintLineMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 });
  const glowSignMats: THREE.MeshStandardMaterial[] = [];

  // Helper: add wall segment (visual mesh + segmented collider)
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
    castShadow = true,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    addSegmentedWallCollider(colliders, cx, cz, yaw, lx, lz, w, d, baseY + ly - h * 0.5, baseY + ly + h * 0.5);
  };

  // Helper: build a wall along X or Z with a single doorway gap + lintel above door + interactive hinged door
  const addDoorWall = (
    building: EnterableBuilding,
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
    doorSpec: {
      id: string;
      label: string;
      startOpen: boolean;
      isGlass?: boolean;
      openSign?: 1 | -1;
    },
  ) => {
    const thick = 0.26;
    const minY = building.baseY + floorLocalY;
    const leftLen = doorCenter - doorWidth * 0.5 - spanStart;
    const rightLen = spanEnd - (doorCenter + doorWidth * 0.5);

    if (leftLen > 0.08) {
      const lc = spanStart + leftLen * 0.5;
      addWall(
        parent,
        building.x,
        building.z,
        building.yaw,
        axis === 'x' ? lc : fixedCoord,
        floorLocalY + wallHeight * 0.5,
        axis === 'x' ? fixedCoord : lc,
        axis === 'x' ? leftLen : thick,
        wallHeight,
        axis === 'x' ? thick : leftLen,
        mat,
        building.baseY,
      );
    }
    if (rightLen > 0.08) {
      const rc = doorCenter + doorWidth * 0.5 + rightLen * 0.5;
      addWall(
        parent,
        building.x,
        building.z,
        building.yaw,
        axis === 'x' ? rc : fixedCoord,
        floorLocalY + wallHeight * 0.5,
        axis === 'x' ? fixedCoord : rc,
        axis === 'x' ? rightLen : thick,
        wallHeight,
        axis === 'x' ? thick : rightLen,
        mat,
        building.baseY,
      );
    }

    // Lintel above door
    const lintelH = wallHeight - doorHeight;
    if (lintelH > 0.05) {
      addWall(
        parent,
        building.x,
        building.z,
        building.yaw,
        axis === 'x' ? doorCenter : fixedCoord,
        floorLocalY + doorHeight + lintelH * 0.5,
        axis === 'x' ? fixedCoord : doorCenter,
        axis === 'x' ? doorWidth : thick,
        lintelH,
        axis === 'x' ? thick : doorWidth,
        mat,
        building.baseY,
      );
    }

    // Door jamb trim
    const jambGeo = new THREE.BoxGeometry(0.12, doorHeight, 0.32);
    for (const side of [-1, 1]) {
      const j = new THREE.Mesh(jambGeo, woodDarkMat);
      const jc = doorCenter + side * (doorWidth * 0.5 - 0.04);
      j.position.set(axis === 'x' ? jc : fixedCoord, floorLocalY + doorHeight * 0.5, axis === 'x' ? fixedCoord : jc);
      parent.add(j);
    }

    // Hinged door panel
    const pivot = new THREE.Group();
    const hingePos = doorCenter - doorWidth * 0.5 + 0.04;
    pivot.position.set(
      axis === 'x' ? hingePos : fixedCoord,
      floorLocalY,
      axis === 'x' ? fixedCoord : hingePos,
    );

    const leafW = doorWidth - 0.08;
    const leafGeo =
      axis === 'x'
        ? new THREE.BoxGeometry(leafW, doorHeight - 0.04, 0.08)
        : new THREE.BoxGeometry(0.08, doorHeight - 0.04, leafW);
    const leaf = new THREE.Mesh(leafGeo, doorSpec.isGlass ? glassMat : woodLightMat);
    leaf.position.set(
      axis === 'x' ? leafW * 0.5 : 0,
      doorHeight * 0.5,
      axis === 'x' ? 0 : leafW * 0.5,
    );
    leaf.castShadow = !doorSpec.isGlass;
    pivot.add(leaf);

    // Door frame + handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), brassMat);
    handle.position.set(
      axis === 'x' ? leafW - 0.16 : 0,
      1.05,
      axis === 'x' ? 0 : leafW - 0.16,
    );
    pivot.add(handle);

    const closedAngle = 0;
    const openAngle = (doorSpec.openSign ?? -1) * 1.48;
    pivot.rotation.y = doorSpec.startOpen ? openAngle : closedAngle;
    parent.add(pivot);

    // Door collider (enabled only when closed)
    const doorLx = axis === 'x' ? doorCenter : fixedCoord;
    const doorLz = axis === 'x' ? fixedCoord : doorCenter;
    const box = addSegmentedWallCollider(
      colliders,
      building.x,
      building.z,
      building.yaw,
      doorLx,
      doorLz,
      axis === 'x' ? doorWidth : 0.24,
      axis === 'x' ? 0.24 : doorWidth,
      minY,
      minY + doorHeight,
    );
    box.disabled = doorSpec.startOpen;

    const [wx, wz] = localToWorld(building.x, building.z, building.yaw, doorLx, doorLz);
    doors.push({
      id: doorSpec.id,
      label: doorSpec.label,
      buildingId: building.id,
      buildingName: building.name,
      worldX: wx,
      worldY: minY + 1.0,
      worldZ: wz,
      pivot,
      collider: box,
      isOpen: doorSpec.startOpen,
      openFactor: doorSpec.startOpen ? 1 : 0,
      closedAngle,
      openAngle,
    });
  };

  // Helper: pitched Kashmiri tin/snow roof (inside roofGroup so camera hides roof when player steps inside)
  const addPitchedRoof = (
    roofGroup: THREE.Group,
    w: number,
    d: number,
    yStart: number,
    ridgeH: number,
    roofHex: string,
    snowRoof = false,
  ) => {
    const rMat = snowRoof
      ? snowRoofMat
      : new THREE.MeshStandardMaterial({
          color: roofHex,
          map: textures.tinRoof,
          bumpMap: textures.roofBump,
          bumpScale: 0.06,
          roughness: 0.52,
          metalness: 0.35,
        });
    const overhang = 0.7;
    const rw = w + overhang * 2;
    const rd = d + overhang * 2;
    const slopeLen = Math.hypot(rd * 0.5, ridgeH);
    const angle = Math.atan2(ridgeH, rd * 0.5);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, slopeLen), rMat);
      panel.position.set(0, yStart + ridgeH * 0.5, side * rd * 0.25);
      panel.rotation.x = side * angle;
      panel.castShadow = true;
      panel.receiveShadow = true;
      roofGroup.add(panel);
    }

    // Gable end triangles
    const shape = new THREE.Shape();
    shape.moveTo(-rd * 0.5, 0);
    shape.lineTo(rd * 0.5, 0);
    shape.lineTo(0, ridgeH);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    for (const sx of [-w * 0.5 + 0.11, w * 0.5 - 0.11]) {
      const gable = new THREE.Mesh(gableGeo, woodDarkMat);
      gable.position.set(sx - 0.11, yStart, 0);
      roofGroup.add(gable);
    }
  };

  // Helper: add interior prop cluster helpers
  const addFurnitureBed = (parent: THREE.Group, lx: number, ly: number, lz: number, rotY = 0, quilt = quiltRedMat) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.34, 2.05), woodDarkMat);
    frame.position.y = 0.17;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.12), woodDarkMat);
    head.position.set(0, 0.46, -0.96);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.2, 1.9), bedSheetMat);
    mattress.position.y = 0.42;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 1.25), quilt);
    blanket.position.set(0, 0.48, 0.3);
    for (const px of [-0.36, 0.36]) {
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.34), bedSheetMat);
      pillow.position.set(px, 0.55, -0.66);
      g.add(pillow);
    }
    g.add(frame, head, mattress, blanket);
    parent.add(g);
  };

  const addBathroomSet = (parent: THREE.Group, lx: number, ly: number, lz: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotY;
    // Tile floor patch
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 2.6), bathTileMat);
    floor.position.set(0, 0.02, 0);
    // Vanity + sink + mirror
    const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.5), woodLightMat);
    vanity.position.set(-0.65, 0.39, -0.95);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 12), bedSheetMat);
    basin.position.set(-0.65, 0.82, -0.95);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.82, 0.04), chromeMat);
    mirror.position.set(-0.65, 1.48, -1.16);
    // Toilet
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.65, 0.22), bedSheetMat);
    tank.position.set(0.68, 0.55, -1.04);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.38, 12), bedSheetMat);
    bowl.position.set(0.68, 0.2, -0.82);
    // Shower column & tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.95), bedSheetMat);
    tray.position.set(0.65, 0.05, 0.65);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), chromeMat);
    pipe.position.set(1.06, 1.0, 0.65);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.08, 10), chromeMat);
    head.position.set(0.86, 1.92, 0.65);
    g.add(floor, vanity, basin, mirror, tank, bowl, tray, pipe, head);
    parent.add(g);
  };

  const addKitchenSet = (parent: THREE.Group, lx: number, ly: number, lz: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotY;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 0.66), woodDarkMat);
    counter.position.set(0, 0.44, -0.2);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.08, 0.72), tileFloorMat);
    slab.position.set(0, 0.9, -0.2);
    const stove = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.44), chromeMat);
    stove.position.set(-0.55, 0.98, -0.2);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.22, 12), brassMat);
    pot.position.set(-0.55, 1.13, -0.2);
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.42), chromeMat);
    sink.position.set(0.65, 0.96, -0.2);
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 0.42), woodLightMat);
    cabinet.position.set(0, 2.05, -0.32);
    g.add(counter, slab, stove, pot, sink, cabinet);
    parent.add(g);
  };

  // Helper: 3D Staircase + WalkableRamp along +Z in local coords (or rotated)
  const addStaircase = (
    building: EnterableBuilding,
    parent: THREE.Group,
    lx: number,
    lzCenter: number,
    width: number,
    runLen: number,
    yStartLocal: number,
    yEndLocal: number,
    steps = 12,
    direction: 1 | -1 = 1, // 1: climbs toward +lz, -1: climbs toward -lz
  ) => {
    const riser = (yEndLocal - yStartLocal) / steps;
    const tread = runLen / steps;
    for (let i = 0; i < steps; i++) {
      const sy = yStartLocal + (i + 0.5) * riser;
      const sz = lzCenter + direction * (-runLen * 0.5 + (i + 0.5) * tread);
      const step = new THREE.Mesh(new THREE.BoxGeometry(width, riser, tread * 1.05), woodLightMat);
      step.position.set(lx, sy, sz);
      step.castShadow = true;
      step.receiveShadow = true;
      parent.add(step);
    }
    // Handrail stringer
    for (const sx of [-width * 0.46, width * 0.46]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, Math.hypot(runLen, yEndLocal - yStartLocal)),
        woodDarkMat,
      );
      rail.position.set(lx + sx, (yStartLocal + yEndLocal) * 0.5 + 0.85, lzCenter);
      rail.rotation.x = -direction * Math.atan2(yEndLocal - yStartLocal, runLen);
      parent.add(rail);
    }

    const [wx, wz] = localToWorld(building.x, building.z, building.yaw, lx, lzCenter);
    registerWalkableRamp({
      x: wx,
      z: wz,
      hw: width * 0.5 + 0.15,
      hd: runLen * 0.5 + 0.35,
      cos: building.cos,
      sin: building.sin,
      yStart: building.baseY + (direction === 1 ? yStartLocal : yEndLocal),
      yEnd: building.baseY + (direction === 1 ? yEndLocal : yStartLocal),
    });
  };

  // Helper: Carved wooden 2nd-story Kashmiri balcony projecting at local z = +halfD + 0.85
  const addBalcony = (
    building: EnterableBuilding,
    parent: THREE.Group,
    lx: number,
    lz: number,
    bw: number,
    bd: number,
    floorLocalY: number,
  ) => {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.16, bd), woodDarkMat);
    deck.position.set(lx, floorLocalY - 0.08, lz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    parent.add(deck);

    // Railings
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.88, 0.1), woodLightMat);
    frontRail.position.set(lx, floorLocalY + 0.44, lz + bd * 0.5 - 0.06);
    parent.add(frontRail);
    for (const sx of [-bw * 0.5 + 0.06, bw * 0.5 - 0.06]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, bd), woodLightMat);
      sideRail.position.set(lx + sx, floorLocalY + 0.44, lz);
      parent.add(sideRail);
    }

    const [wx, wz] = localToWorld(building.x, building.z, building.yaw, lx, lz);
    registerWalkableDeck({
      x: wx,
      z: wz,
      hw: bw * 0.5,
      hd: bd * 0.5,
      cos: building.cos,
      sin: building.sin,
      topY: building.baseY + floorLocalY,
    });
    // Balcony outer railing colliders (so player won't step off balcony front)
    addSegmentedWallCollider(
      colliders,
      building.x,
      building.z,
      building.yaw,
      lx,
      lz + bd * 0.5 - 0.05,
      bw,
      0.16,
      building.baseY + floorLocalY,
      building.baseY + floorLocalY + 1.2,
    );
  };

  // Helper: register Floor 2 deck avoiding stairwell cutout
  const registerBuildingDeck = (
    building: EnterableBuilding,
    lx: number,
    lz: number,
    w: number,
    d: number,
    topLocalY: number,
  ) => {
    const [wx, wz] = localToWorld(building.x, building.z, building.yaw, lx, lz);
    registerWalkableDeck({
      x: wx,
      z: wz,
      hw: w * 0.5,
      hd: d * 0.5,
      cos: building.cos,
      sin: building.sin,
      topY: building.baseY + topLocalY,
    });
  };

  // =========================================================================
  // 1. BUILDER: ENTERABLE KASHMIRI SHOPS
  // =========================================================================
  interface ShopPlacement {
    id: string;
    name: string;
    shopType: ShopType;
    subtitle: string;
    x: number;
    z: number;
    yaw: number;
    w: number;
    d: number;
    roofHex: string;
    awningHex: string;
    signBg: string;
    signAccent: string;
    chunk: THREE.Group;
    keeperName: string;
  }

  const buildShop = (spec: ShopPlacement) => {
    const baseY = groundHeightAt(spec.x, spec.z);
    const root = new THREE.Group();
    root.position.set(spec.x, baseY, spec.z);
    root.rotation.y = spec.yaw;
    spec.chunk.add(root);

    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(roofGroup, detailGroup);

    const b: EnterableBuilding = {
      id: spec.id,
      name: spec.name,
      kind: 'shop',
      shopType: spec.shopType,
      x: spec.x,
      z: spec.z,
      baseY,
      yaw: spec.yaw,
      cos: Math.cos(spec.yaw),
      sin: Math.sin(spec.yaw),
      halfW: spec.w * 0.5,
      halfD: spec.d * 0.5,
      maxY: baseY + 6.4,
      floors: 1,
      rootGroup: root,
      roofGroup,
      interiorDetailGroup: detailGroup,
    };
    buildings.push(b);

    const wallH = 3.7;
    const floorMat = spec.shopType === 'medical' || spec.shopType === 'mobile' ? tileFloorMat : floorWoodMat;
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.24, spec.d), floorMat);
    floorMesh.position.set(0, 0.12, 0);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);
    registerBuildingDeck(b, 0, 0, spec.w, spec.d, 0.24);

    // Ceiling & Pitched Roof
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.18, spec.d), wallInnerMat);
    ceiling.position.set(0, wallH + 0.08, 0);
    roofGroup.add(ceiling);
    addPitchedRoof(roofGroup, spec.w, spec.d, wallH + 0.16, 2.1, spec.roofHex, spec.z < -195);

    const extMat = spec.shopType === 'bakery' || spec.shopType === 'grocery' ? wallBrickMat : wallOuterMat;
    // Left, Right & Back walls
    addWall(root, spec.x, spec.z, spec.yaw, -spec.w * 0.5 + 0.13, 0.24 + wallH * 0.5, 0, 0.26, wallH, spec.d, extMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, spec.w * 0.5 - 0.13, 0.24 + wallH * 0.5, 0, 0.26, wallH, spec.d, extMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, 0, 0.24 + wallH * 0.5, -spec.d * 0.5 + 0.13, spec.w, wallH, 0.26, extMat, baseY);

    // Front wall with openable glass/wood entrance door (door starts open for effortless entry, toggleable with E)
    addDoorWall(
      b,
      root,
      'x',
      spec.d * 0.5 - 0.13,
      -spec.w * 0.5 + 0.26,
      spec.w * 0.5 - 0.26,
      0,
      2.1,
      0.24,
      wallH,
      2.55,
      extMat,
      { id: `${spec.id}_front`, label: `${spec.name} Door`, startOpen: true, isGlass: true, openSign: -1 },
    );

    // Display windows flanking front door
    for (const sx of [-spec.w * 0.28, spec.w * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.55, 0.3), glassMat);
      win.position.set(sx, 1.55, spec.d * 0.5 - 0.12);
      root.add(win);
    }

    // Fascia signboard + awning
    const signTex = makeFasciaSign(spec.name.toUpperCase(), spec.subtitle, spec.signBg, spec.signAccent);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: '#fff4d4',
      emissiveMap: signTex,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    glowSignMats.push(signMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(spec.w - 0.8, 7.8), 1.05, 0.16), signMat);
    sign.position.set(0, 3.35, spec.d * 0.5 + 0.12);
    root.add(sign);

    const awningMat = new THREE.MeshStandardMaterial({ color: spec.awningHex, roughness: 0.72 });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.6, 0.1, 1.45), awningMat);
    awning.position.set(0, 2.75, spec.d * 0.5 + 0.68);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    root.add(awning);

    // Medical Pharmacy glowing green cross
    if (spec.shopType === 'medical') {
      const crossMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.9,
      });
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, 0.12), crossMat);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.12), crossMat);
      vBar.position.set(spec.w * 0.4, 3.3, spec.d * 0.5 + 0.2);
      hBar.position.set(spec.w * 0.4, 3.3, spec.d * 0.5 + 0.2);
      root.add(vBar, hBar);
    }

    // --- RICH SHOP INTERIOR PROPS ---
    // Checkout counter + Cash Register
    const counterW = Math.min(4.2, spec.w * 0.42);
    const counterZ = -spec.d * 0.16;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(counterW, 0.98, 0.82), woodDarkMat);
    counter.position.set(-spec.w * 0.18, 0.73, counterZ);
    counter.castShadow = true;
    detailGroup.add(counter);
    addSegmentedWallCollider(colliders, spec.x, spec.z, spec.yaw, -spec.w * 0.18, counterZ, counterW, 0.82, baseY + 0.2, baseY + 1.4);

    // Cash register on counter
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.36), chromeMat);
    reg.position.set(-spec.w * 0.18 + 0.7, 1.36, counterZ);
    detailGroup.add(reg);

    // Back shelves with products
    const shelfW = Math.min(spec.w - 2.4, 7.6);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 2.25, 0.48), woodLightMat);
    shelf.position.set(0, 1.36, -spec.d * 0.5 + 0.54);
    detailGroup.add(shelf);
    const prodPalette =
      spec.shopType === 'medical'
        ? ['#22c55e', '#f8fafc', '#38bdf8', '#ef4444']
        : spec.shopType === 'clothing'
          ? ['#991b1b', '#d97706', '#1e40af', '#ec4899']
          : spec.shopType === 'mobile'
            ? ['#0f172a', '#38bdf8', '#f8fafc', '#6366f1']
            : ['#eab308', '#dc2626', '#16a34a', '#ea580c'];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const px = -shelfW * 0.4 + (col / 5) * (shelfW * 0.8);
        const py = 0.78 + row * 0.62;
        const pMat = new THREE.MeshStandardMaterial({ color: prodPalette[(row + col) % prodPalette.length], roughness: 0.45 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.32), pMat);
        box.position.set(px, py, -spec.d * 0.5 + 0.62);
        detailGroup.add(box);
      }
    }

    // Side display rack + Glowing Glass Refrigerator (grocery/bakery/medical/tea_stall)
    if (spec.shopType === 'grocery' || spec.shopType === 'bakery' || spec.shopType === 'medical' || spec.shopType === 'tea_stall') {
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.75), chromeMat);
      fridge.position.set(spec.w * 0.5 - 0.85, 1.29, -spec.d * 0.5 + 0.72);
      const fridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.72, 0.08), coolerGlowMat);
      fridgeGlass.position.set(spec.w * 0.5 - 0.85, 1.38, -spec.d * 0.5 + 1.09);
      detailGroup.add(fridge, fridgeGlass);
    }

    // Bakery Tandoor Oven or Restaurant/Tea Samovar or Side Isle Rack
    if (spec.shopType === 'bakery') {
      const tandoor = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.05, 14), wallBrickMat);
      tandoor.position.set(spec.w * 0.25, 0.76, -spec.d * 0.16);
      const fireMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12), tandoorGlowMat);
      fireMouth.position.set(spec.w * 0.25, 1.28, -spec.d * 0.16);
      detailGroup.add(tandoor, fireMouth);
    } else if (spec.shopType === 'tea_stall' || spec.shopType === 'restaurant') {
      const samovar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.68, 12), brassMat);
      samovar.position.set(-spec.w * 0.18 - 0.6, 1.56, counterZ);
      detailGroup.add(samovar);
      // Customer seating tables on right side
      for (const tz of [-spec.d * 0.14, spec.d * 0.16]) {
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.74, 0.85), woodLightMat);
        tbl.position.set(spec.w * 0.26, 0.61, tz);
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.88), quiltRedMat);
        cloth.position.set(spec.w * 0.26, 0.99, tz);
        detailGroup.add(tbl, cloth);
      }
    } else {
      // Center merchandise aisle rack
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.35, 0.65), woodLightMat);
      rack.position.set(spec.w * 0.25, 0.92, spec.d * 0.08);
      detailGroup.add(rack);
      addSegmentedWallCollider(colliders, spec.x, spec.z, spec.yaw, spec.w * 0.25, spec.d * 0.08, 1.8, 0.65, baseY + 0.2, baseY + 1.5);
    }

    // Shop interior interactable point in front of counter
    const [ix, iz] = localToWorld(spec.x, spec.z, spec.yaw, -spec.w * 0.18, counterZ + 1.15);
    points.push({
      id: `shop_pt_${spec.id}`,
      kind: 'shop',
      buildingId: spec.id,
      buildingName: spec.name,
      shopType: spec.shopType,
      label: `Browse & Buy — ${spec.name}`,
      x: ix,
      y: baseY + 0.24,
      z: iz,
      radius: 3.1,
    });

    // Shopkeeper standing behind counter
    const [kx, kz] = localToWorld(spec.x, spec.z, spec.yaw, -spec.w * 0.18, counterZ - 0.95);
    npcs.push({
      id: `npc_keeper_${spec.id}`,
      name: spec.keeperName,
      buildingId: spec.id,
      persona: 'shopkeeper',
      category: 'shopkeeper',
      x: kx,
      y: baseY + 0.24,
      z: kz,
      yaw: spec.yaw,
      wanderRadius: 1.0,
      shirtHex: spec.signAccent === '#dc2626' ? '#7c2d12' : '#1e3a5f',
    });
  };

  // =========================================================================
  // 2. BUILDER: ENTERABLE 2-STORY KASHMIRI HOUSES WITH BALCONIES
  // =========================================================================
  interface HousePlacement {
    id: string;
    name: string;
    x: number;
    z: number;
    yaw: number;
    w: number;
    d: number;
    roofHex: string;
    snowRoof?: boolean;
    chunk: THREE.Group;
    familyNames: [string, string, string];
  }

  const buildHouse = (spec: HousePlacement) => {
    const baseY = groundHeightAt(spec.x, spec.z);
    const root = new THREE.Group();
    root.position.set(spec.x, baseY, spec.z);
    root.rotation.y = spec.yaw;
    spec.chunk.add(root);

    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(roofGroup, detailGroup);

    const b: EnterableBuilding = {
      id: spec.id,
      name: spec.name,
      kind: 'house',
      x: spec.x,
      z: spec.z,
      baseY,
      yaw: spec.yaw,
      cos: Math.cos(spec.yaw),
      sin: Math.sin(spec.yaw),
      halfW: spec.w * 0.5,
      halfD: spec.d * 0.5,
      maxY: baseY + 10.0,
      floors: 2,
      rootGroup: root,
      roofGroup,
      interiorDetailGroup: detailGroup,
    };
    buildings.push(b);

    const f1H = 3.35;
    const f2LocalY = 3.6;
    const f2H = 3.15;
    const roofBaseLocalY = f2LocalY + f2H;

    // Ground floor slab
    const f1Slab = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.24, spec.d), floorWoodMat);
    f1Slab.position.set(0, 0.12, 0);
    f1Slab.receiveShadow = true;
    root.add(f1Slab);
    registerBuildingDeck(b, 0, 0, spec.w, spec.d, 0.24);

    // Floor 2 slab with stairwell cutout on right rear (x > w*0.5 - 2.3, z < 0.8)
    const stairW = 2.0;
    const mainUpperW = spec.w - stairW - 0.15;
    const mainUpperLx = -stairW * 0.5;
    const f2Main = new THREE.Mesh(new THREE.BoxGeometry(mainUpperW, 0.22, spec.d), floorWoodMat);
    f2Main.position.set(mainUpperLx, f2LocalY - 0.11, 0);
    f2Main.receiveShadow = true;
    root.add(f2Main);
    registerBuildingDeck(b, mainUpperLx, 0, mainUpperW, spec.d, f2LocalY);

    // Upper landing slab at front-right corner (in front of stairs top)
    const frontLandD = spec.d * 0.34;
    const frontLandLz = spec.d * 0.5 - frontLandD * 0.5;
    const f2Landing = new THREE.Mesh(new THREE.BoxGeometry(stairW + 0.2, 0.22, frontLandD), floorWoodMat);
    f2Landing.position.set(spec.w * 0.5 - stairW * 0.5, f2LocalY - 0.11, frontLandLz);
    root.add(f2Landing);
    registerBuildingDeck(b, spec.w * 0.5 - stairW * 0.5, frontLandLz, stairW + 0.2, frontLandD, f2LocalY);

    // Staircase climbing along +Z on right side
    addStaircase(b, root, spec.w * 0.5 - stairW * 0.5 - 0.2, -0.45, stairW - 0.35, spec.d * 0.48, 0.24, f2LocalY, 12, 1);

    // Ground floor exterior walls (with front door)
    addWall(root, spec.x, spec.z, spec.yaw, -spec.w * 0.5 + 0.13, 0.24 + f1H * 0.5, 0, 0.26, f1H, spec.d, wallOuterMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, spec.w * 0.5 - 0.13, 0.24 + f1H * 0.5, 0, 0.26, f1H, spec.d, wallOuterMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, 0, 0.24 + f1H * 0.5, -spec.d * 0.5 + 0.13, spec.w, f1H, 0.26, wallOuterMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      spec.d * 0.5 - 0.13,
      -spec.w * 0.5 + 0.26,
      spec.w * 0.5 - 0.26,
      -0.6,
      1.6,
      0.24,
      f1H,
      2.4,
      wallOuterMat,
      { id: `${spec.id}_front`, label: `${spec.name} Front Door`, startOpen: false, openSign: -1 },
    );

    // Ground-floor interior Bathroom room divider (back-left corner) + interior door
    const bathW = 3.0;
    const bathD = 3.0;
    const bathCx = -spec.w * 0.5 + bathW * 0.5 + 0.2;
    const bathCz = -spec.d * 0.5 + bathD * 0.5 + 0.2;
    addWall(root, spec.x, spec.z, spec.yaw, bathCx + bathW * 0.5, 0.24 + f1H * 0.5, bathCz, 0.22, f1H, bathD, wallInnerMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      bathCz + bathD * 0.5,
      -spec.w * 0.5 + 0.26,
      bathCx + bathW * 0.5 + 0.1,
      bathCx,
      1.25,
      0.24,
      f1H,
      2.25,
      wallInnerMat,
      { id: `${spec.id}_bath_door`, label: 'Bathroom Door', startOpen: false, openSign: 1 },
    );

    // Floor 2 exterior walls (with doorway opening out onto front wooden balcony)
    addWall(root, spec.x, spec.z, spec.yaw, -spec.w * 0.5 + 0.13, f2LocalY + f2H * 0.5, 0, 0.26, f2H, spec.d, wallOuterMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, spec.w * 0.5 - 0.13, f2LocalY + f2H * 0.5, 0, 0.26, f2H, spec.d, wallOuterMat, baseY);
    addWall(root, spec.x, spec.z, spec.yaw, 0, f2LocalY + f2H * 0.5, -spec.d * 0.5 + 0.13, spec.w, f2H, 0.26, wallOuterMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      spec.d * 0.5 - 0.13,
      -spec.w * 0.5 + 0.26,
      spec.w * 0.5 - 0.26,
      0,
      1.6,
      f2LocalY,
      f2H,
      2.3,
      wallOuterMat,
      { id: `${spec.id}_balcony_door`, label: 'Balcony Door', startOpen: false, openSign: 1 },
    );

    // Upper bedroom partition wall + bedroom door
    addDoorWall(
      b,
      root,
      'z',
      -0.8,
      -spec.d * 0.5 + 0.26,
      spec.d * 0.5 - 0.26,
      0.6,
      1.35,
      f2LocalY,
      f2H,
      2.25,
      wallInnerMat,
      { id: `${spec.id}_bedroom_door`, label: 'Master Bedroom Door', startOpen: false, openSign: -1 },
    );

    // Carved Kashmiri wooden balcony outside Floor 2 front
    addBalcony(b, root, 0, spec.d * 0.5 + 0.85, spec.w * 0.78, 1.7, f2LocalY);

    // Fascia house plaque
    const houseSign = makeFasciaSign(spec.name, 'KASHMIRI FAMILY RESIDENCE', '#452b1a', '#d97706');
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.58, 0.12),
      new THREE.MeshStandardMaterial({ map: houseSign, roughness: 0.45 }),
    );
    signMesh.position.set(1.6, 2.7, spec.d * 0.5 + 0.1);
    root.add(signMesh);

    // Roof inside roofGroup
    const f2Ceil = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.16, spec.d), wallInnerMat);
    f2Ceil.position.set(0, roofBaseLocalY + 0.08, 0);
    roofGroup.add(f2Ceil);
    addPitchedRoof(roofGroup, spec.w, spec.d, roofBaseLocalY + 0.14, 2.35, spec.roofHex, spec.snowRoof);

    // --- HOUSE INTERIOR FURNITURE ---
    // Living Room Carpet + Sofa + Center Table + Samovar (Ground floor front-left)
    const rug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 2.6), carpetMat);
    rug.position.set(-1.3, 0.25, spec.d * 0.16);
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.76, 0.82), sofaMat);
    sofa.position.set(-1.6, 0.62, spec.d * 0.04);
    const teaTbl = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 0.72), woodDarkMat);
    teaTbl.position.set(-1.5, 0.45, spec.d * 0.22);
    const samovar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.52, 10), brassMat);
    samovar.position.set(-1.5, 0.92, spec.d * 0.22);
    detailGroup.add(rug, sofa, teaTbl, samovar);

    // Kitchen (Ground floor back-center) & Bathroom (Back-left)
    addKitchenSet(detailGroup, 1.0, 0.24, -spec.d * 0.5 + 0.75, 0);
    addBathroomSet(detailGroup, bathCx, 0.24, bathCz, 0);

    // Floor 2 Master Bedroom (left of partition wall)
    addFurnitureBed(detailGroup, -spec.w * 0.5 + 1.55, f2LocalY, -spec.d * 0.22, Math.PI / 2, quiltRedMat);
    const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 0.62), woodDarkMat);
    wardrobe.position.set(-spec.w * 0.5 + 1.55, f2LocalY + 1.0, spec.d * 0.25);
    detailGroup.add(wardrobe);

    // Interactive House Points: Kitchen Noon Chai + Upstairs Bed Rest
    const [tx, tz] = localToWorld(spec.x, spec.z, spec.yaw, -1.5, spec.d * 0.22);
    points.push({
      id: `tea_${spec.id}`,
      kind: 'tea',
      buildingId: spec.id,
      buildingName: spec.name,
      label: 'Drink Homemade Noon Chai (Free)',
      x: tx,
      y: baseY + 0.24,
      z: tz,
      radius: 2.3,
    });
    const [bx, bz] = localToWorld(spec.x, spec.z, spec.yaw, -spec.w * 0.5 + 2.3, -spec.d * 0.15);
    points.push({
      id: `bed_${spec.id}`,
      kind: 'bed',
      buildingId: spec.id,
      buildingName: spec.name,
      label: 'Rest & Save Progress',
      x: bx,
      y: baseY + f2LocalY,
      z: bz,
      radius: 2.6,
    });

    // Family NPCs (living room host, elder, child upstairs/balcony)
    const [f1x, f1z] = localToWorld(spec.x, spec.z, spec.yaw, -0.3, spec.d * 0.18);
    npcs.push({
      id: `npc_fam1_${spec.id}`,
      name: spec.familyNames[0],
      buildingId: spec.id,
      persona: 'family',
      category: 'family',
      x: f1x,
      y: baseY + 0.24,
      z: f1z,
      yaw: spec.yaw + Math.PI,
      wanderRadius: 1.2,
      shirtHex: '#8c4427',
      isWoman: true,
    });
    const [f2x, f2z] = localToWorld(spec.x, spec.z, spec.yaw, 1.1, -spec.d * 0.12);
    npcs.push({
      id: `npc_fam2_${spec.id}`,
      name: spec.familyNames[1],
      buildingId: spec.id,
      persona: 'elder',
      category: 'family',
      x: f2x,
      y: baseY + 0.24,
      z: f2z,
      yaw: spec.yaw,
      wanderRadius: 1.0,
      shirtHex: '#4f5d6b',
      isElder: true,
      hasKangri: true,
    });
    const [f3x, f3z] = localToWorld(spec.x, spec.z, spec.yaw, 0.3, spec.d * 0.2);
    npcs.push({
      id: `npc_fam3_${spec.id}`,
      name: spec.familyNames[2],
      buildingId: spec.id,
      persona: 'child',
      category: 'family',
      x: f3x,
      y: baseY + f2LocalY,
      z: f3z,
      yaw: spec.yaw,
      wanderRadius: 1.1,
      shirtHex: '#2563eb',
      isChild: true,
    });
  };

  // =========================================================================
  // 3. BUILDER: ENTERABLE HOTELS, GUEST HOUSES & ROADSIDE MOTELS
  // =========================================================================
  const buildHotelOrMotel = (def: HotelDef, chunk: THREE.Group, roofHex: string) => {
    const baseY = groundHeightAt(def.x, def.z);
    const root = new THREE.Group();
    root.position.set(def.x, baseY, def.z);
    root.rotation.y = def.yaw;
    chunk.add(root);

    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(roofGroup, detailGroup);

    const isLuxury = def.tier === 'luxury';
    const isMotel = def.tier === 'motel';
    const w = isLuxury ? 16 : isMotel ? 14 : 13.5;
    const d = isLuxury ? 12 : isMotel ? 9.5 : 10.5;
    const f1H = 3.45;
    const f2LocalY = 3.7;
    const f2H = 3.25;
    const roofBaseLocalY = def.floors === 2 ? f2LocalY + f2H : 0.24 + f1H;

    const b: EnterableBuilding = {
      id: def.id,
      name: def.name,
      kind: isMotel ? 'motel' : def.tier === 'guesthouse' ? 'guesthouse' : 'hotel',
      hotelId: def.id,
      x: def.x,
      z: def.z,
      baseY,
      yaw: def.yaw,
      cos: Math.cos(def.yaw),
      sin: Math.sin(def.yaw),
      halfW: w * 0.5,
      halfD: d * 0.5,
      maxY: baseY + roofBaseLocalY + 3.0,
      floors: def.floors,
      rootGroup: root,
      roofGroup,
      interiorDetailGroup: detailGroup,
    };
    buildings.push(b);

    // Parking apron + white painted parking bays in front of hotel/motel
    const bayGroup = new THREE.Group();
    for (const bx of [-w * 0.32, 0, w * 0.32]) {
      const lLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 3.6), paintLineMat);
      lLine.position.set(bx - 1.35, 0.04, d * 0.5 + 2.3);
      const rLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 3.6), paintLineMat);
      rLine.position.set(bx + 1.35, 0.04, d * 0.5 + 2.3);
      bayGroup.add(lLine, rLine);
    }
    root.add(bayGroup);

    // Ground floor slab
    const floorMat = isLuxury || def.tier === 'budget' ? tileFloorMat : floorWoodMat;
    const f1Slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), floorMat);
    f1Slab.position.set(0, 0.12, 0);
    f1Slab.receiveShadow = true;
    root.add(f1Slab);
    registerBuildingDeck(b, 0, 0, w, d, 0.24);

    // Exterior Ground Walls
    const extMat = isLuxury ? tileFloorMat : def.tier === 'guesthouse' ? wallOuterMat : wallBrickMat;
    addWall(root, def.x, def.z, def.yaw, -w * 0.5 + 0.13, 0.24 + f1H * 0.5, 0, 0.26, f1H, d, extMat, baseY);
    addWall(root, def.x, def.z, def.yaw, w * 0.5 - 0.13, 0.24 + f1H * 0.5, 0, 0.26, f1H, d, extMat, baseY);
    addWall(root, def.x, def.z, def.yaw, 0, 0.24 + f1H * 0.5, -d * 0.5 + 0.13, w, f1H, 0.26, extMat, baseY);

    // Main Entrance Door (starts open for effortless lobby entry, toggleable with E)
    addDoorWall(
      b,
      root,
      'x',
      d * 0.5 - 0.13,
      -w * 0.5 + 0.26,
      w * 0.5 - 0.26,
      0,
      2.3,
      0.24,
      f1H,
      2.6,
      extMat,
      { id: `${def.id}_lobby_door`, label: `${def.name} Entrance`, startOpen: true, isGlass: true, openSign: -1 },
    );

    // Illuminated Hotel / Motel Fascia Sign
    const tierBadge =
      def.tier === 'luxury'
        ? '★★★★★ LUXURY HERITAGE HOTEL · ELEVATOR'
        : def.tier === 'motel'
          ? 'HIGHWAY ROADSIDE MOTEL · ROOMS & PARKING'
          : def.tier === 'guesthouse'
            ? 'ALPINE GUEST HOUSE · ROOMS & CAFE'
            : 'COMFORT HOTEL · RECEPTION & SUITES';
    const signBg = isLuxury ? '#1e1b4b' : isMotel ? '#7f1d1d' : '#0f2942';
    const signAccent = isLuxury ? '#eab308' : isMotel ? '#f97316' : '#38bdf8';
    const hSignTex = makeFasciaSign(def.name.toUpperCase(), `${tierBadge} · ₹${def.roomPrice}`, signBg, signAccent);
    const hSignMat = new THREE.MeshStandardMaterial({
      map: hSignTex,
      emissive: '#ffefc2',
      emissiveMap: hSignTex,
      emissiveIntensity: 0.45,
      roughness: 0.28,
    });
    glowSignMats.push(hSignMat);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 1.0, 9.5), 1.25, 0.22), hSignMat);
    fascia.position.set(0, 3.25, d * 0.5 + 0.15);
    root.add(fascia);

    // Entrance Canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 2.2), isLuxury ? brassMat : woodDarkMat);
    canopy.position.set(0, 2.65, d * 0.5 + 1.05);
    canopy.castShadow = true;
    root.add(canopy);

    // Reception Desk (front-left) + Wall Key Board
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.85), isLuxury ? woodDarkMat : woodLightMat);
    desk.position.set(-w * 0.24, 0.76, -d * 0.08);
    desk.castShadow = true;
    detailGroup.add(desk);
    addSegmentedWallCollider(colliders, def.x, def.z, def.yaw, -w * 0.24, -d * 0.08, 3.4, 0.85, baseY + 0.2, baseY + 1.5);

    const keyBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.1), woodDarkMat);
    keyBoard.position.set(-w * 0.24, 1.75, -d * 0.5 + 0.34);
    detailGroup.add(keyBoard);
    for (let k = 0; k < 5; k++) {
      const keyTag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.06), brassMat);
      keyTag.position.set(-w * 0.24 - 0.75 + k * 0.37, 1.72, -d * 0.5 + 0.41);
      detailGroup.add(keyTag);
    }

    // Reception Booking Prompt
    const [rx, rz] = localToWorld(def.x, def.z, def.yaw, -w * 0.24, -d * 0.08 + 1.2);
    points.push({
      id: `hotel_pt_${def.id}`,
      kind: 'hotel',
      buildingId: def.id,
      buildingName: def.name,
      hotelId: def.id,
      label: `Reception — Book Room / Key / Check Out (${def.name})`,
      x: rx,
      y: baseY + 0.24,
      z: rz,
      radius: 3.1,
    });

    if (def.floors === 1) {
      // --- ROADSIDE MOTEL LAYOUT (Ground Floor Check-in + Guest Room + Attached Bathroom) ---
      // Divide right half into Guest Suite (front/mid-right) & Bathroom (back-right)
      addDoorWall(
        b,
        root,
        'z',
        0.5,
        -d * 0.5 + 0.26,
        d * 0.5 - 0.26,
        1.1,
        1.45,
        0.24,
        f1H,
        2.3,
        wallInnerMat,
        { id: `${def.id}_room_door`, label: 'Motel Room 101 Door', startOpen: false, openSign: 1 },
      );
      addDoorWall(
        b,
        root,
        'x',
        -1.2,
        0.5,
        w * 0.5 - 0.26,
        2.4,
        1.25,
        0.24,
        f1H,
        2.25,
        wallInnerMat,
        { id: `${def.id}_bath_door`, label: 'Motel Bathroom Door', startOpen: false, openSign: 1 },
      );

      addFurnitureBed(detailGroup, w * 0.5 - 1.65, 0.24, 1.4, -Math.PI / 2, quiltTealMat);
      addBathroomSet(detailGroup, w * 0.5 - 1.6, 0.24, -d * 0.5 + 1.5, 0);

      // Bed Sleep Trigger inside Motel Suite
      const [bx, bz] = localToWorld(def.x, def.z, def.yaw, w * 0.5 - 2.3, 1.4);
      points.push({
        id: `bed_${def.id}`,
        kind: 'bed',
        buildingId: def.id,
        buildingName: def.name,
        hotelId: def.id,
        label: `Sleep in Room 101 & Save Progress`,
        x: bx,
        y: baseY + 0.24,
        z: bz,
        radius: 2.6,
      });
    } else {
      // --- 2-STORY HOTEL / GUEST HOUSE LAYOUT ---
      // Ground floor: Lobby lounge + Restaurant dining area on left/center + Staircase on right + Optional Elevator
      for (const tx of [-w * 0.28, -w * 0.04]) {
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.76, 1.1), woodDarkMat);
        tbl.position.set(tx, 0.62, d * 0.22);
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.04, 1.14), quiltRedMat);
        cloth.position.set(tx, 1.01, d * 0.22);
        detailGroup.add(tbl, cloth);
      }

      const stairW = 2.05;
      const mainUpperW = w - stairW - 0.15;
      const mainUpperLx = -stairW * 0.5;
      const f2Main = new THREE.Mesh(new THREE.BoxGeometry(mainUpperW, 0.22, d), floorMat);
      f2Main.position.set(mainUpperLx, f2LocalY - 0.11, 0);
      f2Main.receiveShadow = true;
      root.add(f2Main);
      registerBuildingDeck(b, mainUpperLx, 0, mainUpperW, d, f2LocalY);

      const frontLandD = d * 0.36;
      const frontLandLz = d * 0.5 - frontLandD * 0.5;
      const f2Landing = new THREE.Mesh(new THREE.BoxGeometry(stairW + 0.2, 0.22, frontLandD), floorMat);
      f2Landing.position.set(w * 0.5 - stairW * 0.5, f2LocalY - 0.11, frontLandLz);
      root.add(f2Landing);
      registerBuildingDeck(b, w * 0.5 - stairW * 0.5, frontLandLz, stairW + 0.2, frontLandD, f2LocalY);

      addStaircase(b, root, w * 0.5 - stairW * 0.5 - 0.2, -0.5, stairW - 0.35, d * 0.46, 0.24, f2LocalY, 12, 1);

      // Working 3D Elevator in Luxury Hotel (back-center-right near stairs)
      if (def.hasElevator) {
        const elx = 2.1;
        const elz = -d * 0.5 + 1.45;
        // Shaft frame posts (open front at +Z toward lobby & Floor 2 corridor)
        for (const sx of [-1.05, 1.05]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, f2LocalY + f2H, 0.14), brassMat);
          post.position.set(elx + sx, (f2LocalY + f2H) * 0.5, elz + 1.05);
          root.add(post);
        }
        const shaftBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, f2LocalY + f2H, 0.16), chromeMat);
        shaftBack.position.set(elx, (f2LocalY + f2H) * 0.5, elz - 1.05);
        root.add(shaftBack);

        // Cut small notch/platform deck at Floor 2 for elevator cab
        const cabGroup = new THREE.Group();
        cabGroup.position.set(elx, 0.24, elz);
        const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.12, 1.95), brassMat);
        cabFloor.position.y = -0.05;
        const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.35, 0.1), woodDarkMat);
        cabBack.position.set(0, 1.18, -0.92);
        const cabSideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.35, 1.95), woodDarkMat);
        cabSideL.position.set(-0.92, 1.18, 0);
        const cabSideR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.35, 1.95), woodDarkMat);
        cabSideR.position.set(0.92, 1.18, 0);
        const cabDome = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, 1.95), chromeMat);
        cabDome.position.set(0, 2.38, 0);
        const cabPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.08), tandoorGlowMat);
        cabPanel.position.set(0.62, 1.25, -0.85);
        cabGroup.add(cabFloor, cabBack, cabSideL, cabSideR, cabDome, cabPanel);
        root.add(cabGroup);

        const [ewx, ewz] = localToWorld(def.x, def.z, def.yaw, elx, elz);
        const [c1x, c1z] = localToWorld(def.x, def.z, def.yaw, elx, elz + 1.4);
        const elev: InteriorElevator = {
          id: `elev_${def.id}`,
          buildingId: def.id,
          buildingName: def.name,
          worldX: ewx,
          worldZ: ewz,
          baseY,
          floor1Y: baseY + 0.24,
          floor2Y: baseY + f2LocalY,
          cabGroup,
          currentY: 0.24,
          targetFloor: 1,
          moving: false,
          callPoints: [
            { floor: 1, x: c1x, y: baseY + 0.24, z: c1z },
            { floor: 2, x: c1x, y: baseY + f2LocalY, z: c1z },
          ],
        };
        elevators.push(elev);
        registerDynamicPlatform({
          x: ewx,
          z: ewz,
          hw: 1.05,
          hd: 1.05,
          cos: b.cos,
          sin: b.sin,
          getTopY: () => elev.baseY + elev.currentY,
        });
      }

      // Floor 2 Exterior Walls + Balcony Door
      addWall(root, def.x, def.z, def.yaw, -w * 0.5 + 0.13, f2LocalY + f2H * 0.5, 0, 0.26, f2H, d, extMat, baseY);
      addWall(root, def.x, def.z, def.yaw, w * 0.5 - 0.13, f2LocalY + f2H * 0.5, 0, 0.26, f2H, d, extMat, baseY);
      addWall(root, def.x, def.z, def.yaw, 0, f2LocalY + f2H * 0.5, -d * 0.5 + 0.13, w, f2H, 0.26, extMat, baseY);
      addDoorWall(
        b,
        root,
        'x',
        d * 0.5 - 0.13,
        -w * 0.5 + 0.26,
        w * 0.5 - 0.26,
        0.5,
        1.6,
        f2LocalY,
        f2H,
        2.35,
        extMat,
        { id: `${def.id}_f2_balcony_door`, label: 'Suite Balcony Door', startOpen: false, openSign: 1 },
      );

      // Floor 2 Guest Suite Wall & Door (left wing) + Attached Bathroom (back-left)
      const suiteX = -1.6;
      addDoorWall(
        b,
        root,
        'z',
        suiteX,
        -d * 0.5 + 0.26,
        d * 0.5 - 0.26,
        1.2,
        1.45,
        f2LocalY,
        f2H,
        2.3,
        wallInnerMat,
        { id: `${def.id}_suite_door`, label: 'Deluxe Suite 201 Door', startOpen: false, openSign: -1 },
      );
      addDoorWall(
        b,
        root,
        'x',
        -0.9,
        -w * 0.5 + 0.26,
        suiteX,
        -w * 0.5 + 1.8,
        1.15,
        f2LocalY,
        f2H,
        2.25,
        wallInnerMat,
        { id: `${def.id}_suite_bath_door`, label: 'Suite Bathroom Door', startOpen: false, openSign: 1 },
      );

      addFurnitureBed(detailGroup, -w * 0.5 + 1.75, f2LocalY, 1.8, Math.PI / 2, isLuxury ? quiltRedMat : quiltTealMat);
      addBathroomSet(detailGroup, -w * 0.5 + 1.6, f2LocalY, -d * 0.5 + 1.6, 0);

      // Floor 2 Carved Balcony
      addBalcony(b, root, 0, d * 0.5 + 0.85, w * 0.72, 1.7, f2LocalY);

      // Bed Sleep Trigger inside Deluxe Suite 201
      const [bx, bz] = localToWorld(def.x, def.z, def.yaw, -w * 0.5 + 2.5, 1.8);
      points.push({
        id: `bed_${def.id}`,
        kind: 'bed',
        buildingId: def.id,
        buildingName: def.name,
        hotelId: def.id,
        label: `Sleep in Suite 201 & Save Progress`,
        x: bx,
        y: baseY + f2LocalY,
        z: bz,
        radius: 2.8,
      });
    }

    // Ceiling & Pitched Roof inside roofGroup
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), wallInnerMat);
    ceil.position.set(0, roofBaseLocalY + 0.08, 0);
    roofGroup.add(ceil);
    addPitchedRoof(roofGroup, w, d, roofBaseLocalY + 0.14, 2.35, roofHex, def.z < -195);

    // Hotel NPCs: Receptionist, Security Guard, Cleaner, Guest
    const [recX, recZ] = localToWorld(def.x, def.z, def.yaw, -w * 0.24, -d * 0.08 - 0.95);
    npcs.push({
      id: `npc_rec_${def.id}`,
      name: isLuxury ? 'Imran Concierge' : 'Asma Reception',
      buildingId: def.id,
      persona: 'hotel_staff',
      category: 'hotel_staff',
      x: recX,
      y: baseY + 0.24,
      z: recZ,
      yaw: def.yaw,
      wanderRadius: 0.7,
      shirtHex: isLuxury ? '#312e81' : '#1e3a8a',
      isWoman: !isLuxury,
    });
    const [grdX, grdZ] = localToWorld(def.x, def.z, def.yaw, w * 0.24, d * 0.5 + 0.95);
    npcs.push({
      id: `npc_guard_${def.id}`,
      name: 'Guard Bashir',
      buildingId: def.id,
      persona: 'hotel_staff',
      category: 'hotel_staff',
      x: grdX,
      y: baseY,
      z: grdZ,
      yaw: def.yaw,
      wanderRadius: 1.5,
      shirtHex: '#1f2937',
    });
    const [gstX, gstZ] = localToWorld(def.x, def.z, def.yaw, 0.4, d * 0.18);
    npcs.push({
      id: `npc_guest_${def.id}`,
      name: isLuxury ? 'Vikram Guest' : 'Neha Traveler',
      buildingId: def.id,
      persona: 'guest',
      category: 'guest',
      x: gstX,
      y: baseY + 0.24,
      z: gstZ,
      yaw: def.yaw + Math.PI,
      wanderRadius: 1.5,
      shirtHex: isLuxury ? '#b45309' : '#0f766e',
      isWoman: !isLuxury,
    });
  };

  // =========================================================================
  // 4. INSTANTIATE ALL ENTERABLE SHOPS, HOUSES, HOTELS & MOTELS ACROSS KASHMIR
  // =========================================================================
  const SHOPS: ShopPlacement[] = [
    {
      id: 'shop_pashmina',
      name: 'Kashmir Arts & Pashmina',
      shopType: 'clothing',
      subtitle: 'SOZNI PHERAN & SHAWLS',
      x: -122,
      z: 130,
      yaw: Math.PI,
      w: 14,
      d: 10,
      roofHex: '#4d5d56',
      awningHex: '#b53832',
      signBg: '#4c1d24',
      signAccent: '#f59e0b',
      chunk: chunks.lalChowk,
      keeperName: 'Altaf Textiles',
    },
    {
      id: 'bakery_lal',
      name: 'Lal Chowk Kandur Bakery',
      shopType: 'bakery',
      subtitle: 'HOT BAKARKHANI & GIRDA',
      x: -142,
      z: 136,
      yaw: Math.PI,
      w: 13,
      d: 10,
      roofHex: '#5b3f39',
      awningHex: '#2b5f4f',
      signBg: '#432818',
      signAccent: '#fb923c',
      chunk: chunks.lalChowk,
      keeperName: 'Kandur Latif',
    },
    {
      id: 'mobile_lal',
      name: 'Valley Mobile & Tech',
      shopType: 'mobile',
      subtitle: 'PHONES · 5G SIM · POWER BANK',
      x: -166,
      z: 134,
      yaw: Math.PI,
      w: 15,
      d: 11,
      roofHex: '#3d515b',
      awningHex: '#1e4e6e',
      signBg: '#0f172a',
      signAccent: '#38bdf8',
      chunk: chunks.lalChowk,
      keeperName: 'Shafiq Mobiles',
    },
    {
      id: 'med_lal',
      name: 'Residency Medicos',
      shopType: 'medical',
      subtitle: 'PHARMACY & FIRST-AID',
      x: -92,
      z: 124,
      yaw: Math.PI,
      w: 13,
      d: 10,
      roofHex: '#60453c',
      awningHex: '#15803d',
      signBg: '#064e3b',
      signAccent: '#22c55e',
      chunk: chunks.lalChowk,
      keeperName: 'Dr. Showkat Chemist',
    },
    {
      id: 'grocery_lal',
      name: 'Chinar Kiryana Store',
      shopType: 'grocery',
      subtitle: 'GROCERIES · SAFFRON · APPLES',
      x: -70,
      z: 122,
      yaw: Math.PI,
      w: 12,
      d: 9,
      roofHex: '#3b525c',
      awningHex: '#b45309',
      signBg: '#1e3a2f',
      signAccent: '#facc15',
      chunk: chunks.lalChowk,
      keeperName: 'Yousuf Kiryana',
    },
    {
      id: 'kahwa_lal',
      name: 'Residency Kahwa Stall',
      shopType: 'tea_stall',
      subtitle: 'SAMOVAR KAHWA & NOON CHAI',
      x: -166,
      z: 82,
      yaw: 0,
      w: 13,
      d: 10,
      roofHex: '#4e5d57',
      awningHex: '#5c3c24',
      signBg: '#3b2416',
      signAccent: '#f59e0b',
      chunk: chunks.lalChowk,
      keeperName: 'Chaiwala Nazir',
    },
    {
      id: 'rest_lal',
      name: 'Ahdoos Wazwan Kitchen',
      shopType: 'restaurant',
      subtitle: 'ROYAL WAZWAN & YAKHNI',
      x: -138,
      z: 86,
      yaw: 0,
      w: 13,
      d: 9.5,
      roofHex: '#6e2d2d',
      awningHex: '#991b1b',
      signBg: '#450a0a',
      signAccent: '#f59e0b',
      chunk: chunks.lalChowk,
      keeperName: 'Waza Ghulam Rasool',
    },
    {
      id: 'grocery_dal',
      name: 'Dal Lake Super Kiryana',
      shopType: 'grocery',
      subtitle: 'BOULEVARD PROVISIONS & FRUITS',
      x: 22,
      z: 124,
      yaw: Math.PI,
      w: 15,
      d: 11,
      roofHex: '#5b4338',
      awningHex: '#3d5c50',
      signBg: '#1f3a34',
      signAccent: '#34d399',
      chunk: chunks.dalGate,
      keeperName: 'Haji Ghulam',
    },
    {
      id: 'kahwa_boulevard',
      name: 'Boulevard Kahwa House',
      shopType: 'tea_stall',
      subtitle: 'LAKESIDE KAHWA & KULCHA',
      x: 58,
      z: 126,
      yaw: Math.PI,
      w: 14,
      d: 10,
      roofHex: '#3e5950',
      awningHex: '#a66d34',
      signBg: '#2e1f14',
      signAccent: '#fbbf24',
      chunk: chunks.dalGate,
      keeperName: 'Fayaz Samovar',
    },
    {
      id: 'shop_old',
      name: 'Zaina Kadal Clothiers',
      shopType: 'clothing',
      subtitle: 'TRADITIONAL KASHMIR PHERANS',
      x: -224,
      z: -10,
      yaw: -0.08,
      w: 11,
      d: 9.5,
      roofHex: '#5b7267',
      awningHex: '#7c2d12',
      signBg: '#451a10',
      signAccent: '#f59e0b',
      chunk: chunks.oldSrinagar,
      keeperName: 'Muneer Attar',
    },
    {
      id: 'kahwa_kunzer',
      name: 'Kunzer Bazaar Tea & Store',
      shopType: 'tea_stall',
      subtitle: 'HIGHWAY KAHWA & SNACKS',
      x: -234,
      z: -100,
      yaw: Math.PI * 0.78,
      w: 12,
      d: 9,
      roofHex: '#6d4e42',
      awningHex: '#92400e',
      signBg: '#3a2216',
      signAccent: '#fde047',
      chunk: chunks.kunzer,
      keeperName: 'Suhail Kunzer',
    },
    {
      id: 'med_tangmarg',
      name: 'Tangmarg Medicos & Bakery',
      shopType: 'medical',
      subtitle: 'CHEMIST · WINTER BALM · FIRST AID',
      x: -276,
      z: -182,
      yaw: -Math.PI * 0.22,
      w: 12,
      d: 9.5,
      roofHex: '#48685c',
      awningHex: '#15803d',
      signBg: '#064e3b',
      signAccent: '#4ade80',
      chunk: chunks.tangmarg,
      keeperName: 'Farooq Chemist',
    },
    {
      id: 'rest_baramulla',
      name: 'Jhelum View Wazwan',
      shopType: 'restaurant',
      subtitle: 'ROGAN JOSH · YAKHNI · RICE',
      x: -468,
      z: -26,
      yaw: 0,
      w: 15,
      d: 11,
      roofHex: '#7a5244',
      awningHex: '#991b1b',
      signBg: '#450a0a',
      signAccent: '#fbbf24',
      chunk: chunks.northTowns,
      keeperName: 'Waza Mushtaq',
    },
    {
      id: 'grocery_sopore',
      name: 'Sopore Apple Bazaar',
      shopType: 'grocery',
      subtitle: 'FRESH APPLES & KASHMIR GOODS',
      x: -474,
      z: -108,
      yaw: 0,
      w: 14,
      d: 10,
      roofHex: '#785046',
      awningHex: '#166534',
      signBg: '#14532d',
      signAccent: '#fde047',
      chunk: chunks.northTowns,
      keeperName: 'Tariq Applewala',
    },
  ];
  SHOPS.forEach(buildShop);

  const HOUSES: HousePlacement[] = [
    {
      id: 'house_rajbagh',
      name: 'Rajbagh Family Villa',
      x: -108,
      z: 178,
      yaw: Math.PI,
      w: 13.5,
      d: 10,
      roofHex: '#536874',
      chunk: chunks.rajbagh,
      familyNames: ['Bhabhi Yasmeen', 'Dadi Zooni', 'Ayaan'],
    },
    {
      id: 'house_old',
      name: 'Old Srinagar Carved House',
      x: -222,
      z: -46,
      yaw: 0.1,
      w: 11.5,
      d: 9.5,
      roofHex: '#715145',
      chunk: chunks.oldSrinagar,
      familyNames: ['Nadia', 'Chacha Bashir', 'Hamza'],
    },
    {
      id: 'house_kunzer',
      name: 'Kunzer Courtyard Home',
      x: -264,
      z: -110,
      yaw: -Math.PI * 0.22,
      w: 11.5,
      d: 9.5,
      roofHex: '#4c6d63',
      chunk: chunks.kunzer,
      familyNames: ['Saima', 'Abdul Rehman', 'Inaya'],
    },
    {
      id: 'house_gulmarg',
      name: 'Gulmarg Alpine Cottage',
      x: -346,
      z: -202,
      yaw: 0.9,
      w: 11.5,
      d: 9,
      roofHex: '#4b5563',
      snowRoof: true,
      chunk: chunks.gulmarg,
      familyNames: ['Mehreen', 'Haji Aziz', 'Zain'],
    },
  ];
  HOUSES.forEach(buildHouse);

  // =========================================================================
  // 2B. BUILDER: PLAYER'S TRADITIONAL TWO-STOREY OLD KASHMIRI HERITAGE HOUSE
  // =========================================================================
  const buildPlayerHeritageHouse = () => {
    const hx = 10;
    const hz = 172;
    const hyaw = Math.PI; // Faces -Z world toward Dal Lake, Boulevard Road & Himalayas
    const baseY = groundHeightAt(hx, hz);
    const w = 15.0;
    const d = 11.2;
    const f1H = 3.45;
    const f2LocalY = 3.70;
    const f2H = 3.25;
    const roofBaseLocalY = f2LocalY + f2H;

    const root = new THREE.Group();
    root.position.set(hx, baseY, hz);
    root.rotation.y = hyaw;
    chunks.rajbagh.add(root);

    const roofGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(roofGroup, detailGroup);

    const houseId = 'player_house';
    const houseName = 'Mir Heritage Kashmiri House';
    const b: EnterableBuilding = {
      id: houseId,
      name: houseName,
      kind: 'house',
      x: hx,
      z: hz,
      baseY,
      yaw: hyaw,
      cos: Math.cos(hyaw),
      sin: Math.sin(hyaw),
      halfW: w * 0.5 + 0.4,
      halfD: d * 0.5 + 2.2, // includes front veranda & upper carved balcony
      maxY: baseY + roofBaseLocalY + 3.4,
      floors: 2,
      rootGroup: root,
      roofGroup,
      interiorDetailGroup: detailGroup,
    };
    buildings.push(b);

    // Stone plinth & ground floor wood deck
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.28, d + 0.6), mossPavingMat);
    plinth.position.set(0, 0.14, 0);
    plinth.receiveShadow = true;
    root.add(plinth);
    const f1Floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.08, d - 0.1), floorWoodMat);
    f1Floor.position.set(0, 0.24, 0);
    f1Floor.receiveShadow = true;
    root.add(f1Floor);
    registerBuildingDeck(b, 0, 0, w, d, 0.28);

    // Floor 2 wooden deck with stairwell cutout on right-rear (lx in [5.0, 7.5], lz in [-3.4, +2.0])
    const stairW = 2.3;
    const mainUpperW = w - stairW - 0.1;
    const mainUpperLx = -stairW * 0.5;
    const f2Main = new THREE.Mesh(new THREE.BoxGeometry(mainUpperW, 0.22, d), floorWoodMat);
    f2Main.position.set(mainUpperLx, f2LocalY - 0.11, 0);
    f2Main.receiveShadow = true;
    root.add(f2Main);
    registerBuildingDeck(b, mainUpperLx, 0, mainUpperW, d, f2LocalY);

    const frontLandD = 3.5;
    const frontLandLz = d * 0.5 - frontLandD * 0.5;
    const f2Landing = new THREE.Mesh(new THREE.BoxGeometry(stairW + 0.2, 0.22, frontLandD), floorWoodMat);
    f2Landing.position.set(w * 0.5 - stairW * 0.5, f2LocalY - 0.11, frontLandLz);
    f2Landing.receiveShadow = true;
    root.add(f2Landing);
    registerBuildingDeck(b, w * 0.5 - stairW * 0.5, frontLandLz, stairW + 0.2, frontLandD, f2LocalY);

    // Staircase rising along +Z on east side inside house
    addStaircase(b, root, w * 0.5 - stairW * 0.5 - 0.15, -0.75, stairW - 0.35, 5.4, 0.28, f2LocalY, 14, 1);

    // Ground Floor Old Kashmiri Brick Exterior Walls + Front Carved Door
    addWall(root, hx, hz, hyaw, -w * 0.5 + 0.14, 0.28 + f1H * 0.5, 0, 0.28, f1H, d, wallBrickMat, baseY);
    addWall(root, hx, hz, hyaw, w * 0.5 - 0.14, 0.28 + f1H * 0.5, 0, 0.28, f1H, d, wallBrickMat, baseY);
    addWall(root, hx, hz, hyaw, 0, 0.28 + f1H * 0.5, -d * 0.5 + 0.14, w, f1H, 0.28, wallBrickMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      d * 0.5 - 0.14,
      -w * 0.5 + 0.28,
      w * 0.5 - 0.28,
      -1.2,
      1.75,
      0.28,
      f1H,
      2.45,
      wallBrickMat,
      { id: `${houseId}_front`, label: 'Heritage House Main Door', startOpen: false, openSign: -1 },
    );

    // Ground-floor Washroom partition (back-left corner) + door
    const bathW = 3.2;
    const bathD = 3.2;
    const bathCx = -w * 0.5 + bathW * 0.5 + 0.26;
    const bathCz = -d * 0.5 + bathD * 0.5 + 0.26;
    addWall(root, hx, hz, hyaw, bathCx + bathW * 0.5, 0.28 + f1H * 0.5, bathCz, 0.22, f1H, bathD, wallInnerMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      bathCz + bathD * 0.5,
      -w * 0.5 + 0.28,
      bathCx + bathW * 0.5 + 0.1,
      bathCx,
      1.25,
      0.28,
      f1H,
      2.25,
      wallInnerMat,
      { id: `${houseId}_bath_door`, label: 'Washroom Door', startOpen: false, openSign: 1 },
    );

    // Ground-floor Kitchen half-partition with wide archway separating Living Hall & Kitchen
    addWall(root, hx, hz, hyaw, -2.0, 0.28 + f1H * 0.5, -0.35, 3.0, f1H, 0.22, wallInnerMat, baseY);
    addWall(root, hx, hz, hyaw, 3.1, 0.28 + f1H * 0.5, -0.35, 2.2, f1H, 0.22, wallInnerMat, baseY);

    // Floor 2 Dajji-Dewari Plaster & Timber Exterior Walls + Balcony Door
    addWall(root, hx, hz, hyaw, -w * 0.5 + 0.14, f2LocalY + f2H * 0.5, 0, 0.28, f2H, d, wallOuterMat, baseY);
    addWall(root, hx, hz, hyaw, w * 0.5 - 0.14, f2LocalY + f2H * 0.5, 0, 0.28, f2H, d, wallOuterMat, baseY);
    addWall(root, hx, hz, hyaw, 0, f2LocalY + f2H * 0.5, -d * 0.5 + 0.14, w, f2H, 0.28, wallOuterMat, baseY);
    addDoorWall(
      b,
      root,
      'x',
      d * 0.5 - 0.14,
      -w * 0.5 + 0.28,
      w * 0.5 - 0.28,
      -1.4,
      1.65,
      f2LocalY,
      f2H,
      2.35,
      wallOuterMat,
      { id: `${houseId}_balcony_door`, label: 'Carved Balcony Door', startOpen: false, openSign: 1 },
    );

    // Upper Cosy Bedroom Partition Wall (x = +1.5) with hinged wooden Bedroom Door
    addDoorWall(
      b,
      root,
      'z',
      1.5,
      -d * 0.5 + 0.28,
      d * 0.5 - 0.28,
      1.2,
      1.4,
      f2LocalY,
      f2H,
      2.3,
      wallInnerMat,
      { id: `${houseId}_bedroom_door`, label: 'Bedroom Door', startOpen: false, openSign: -1 },
    );

    // Upper stairwell safety handrail
    const stairRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 5.6), woodDarkMat);
    stairRail.position.set(5.05, f2LocalY + 0.45, -0.7);
    root.add(stairRail);
    addSegmentedWallCollider(colliders, hx, hz, hyaw, 5.05, -0.7, 0.18, 5.6, baseY + f2LocalY, baseY + f2LocalY + 1.2);

    // Exposed Traditional Kashmiri Deodar Timber Beams & Corner Posts (Exterior Craftsman Framing)
    for (const bx of [-w * 0.5 + 0.04, -3.6, 0.8, w * 0.5 - 0.04]) {
      for (const bz of [-d * 0.5 + 0.04, d * 0.5 - 0.04]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, roofBaseLocalY, 0.24), woodDarkMat);
        post.position.set(bx, roofBaseLocalY * 0.5, bz);
        post.castShadow = true;
        root.add(post);
      }
    }
    for (const beamY of [f2LocalY - 0.08, roofBaseLocalY - 0.08]) {
      const fBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.22, 0.22), woodDarkMat);
      fBeam.position.set(0, beamY, d * 0.5 + 0.02);
      const bBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.22, 0.22), woodDarkMat);
      bBeam.position.set(0, beamY, -d * 0.5 - 0.02);
      const lBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, d + 0.25), woodDarkMat);
      lBeam.position.set(-w * 0.5 - 0.02, beamY, 0);
      const rBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, d + 0.25), woodDarkMat);
      rBeam.position.set(w * 0.5 + 0.02, beamY, 0);
      root.add(fBeam, bBeam, lBeam, rBeam);
    }

    // Carved Pinjrakari Lattice Windows on Exterior Facades
    const addPinjrakariWindow = (wx: number, wy: number, wz: number, rotY: number, ww = 1.65, wh = 1.35) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.18, wh + 0.18, 0.14), woodDarkMat);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.08), glassMat);
      pane.position.z = 0.04;
      wg.add(frameOuter, pane);
      for (let i = -2; i <= 2; i++) {
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.05, wh, 0.12), woodLightMat);
        barV.position.set(i * (ww / 5.2), 0, 0.07);
        wg.add(barV);
      }
      for (let j = -1; j <= 1; j++) {
        const barH = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.05, 0.12), woodLightMat);
        barH.position.set(0, j * (wh / 3.2), 0.07);
        wg.add(barH);
      }
      // Carved window sill & eave hood
      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.34, 0.1, 0.28), woodDarkMat);
      sill.position.set(0, -wh * 0.5 - 0.1, 0.1);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.36, 0.1, 0.32), woodDarkMat);
      hood.position.set(0, wh * 0.5 + 0.12, 0.12);
      wg.add(sill, hood);
      root.add(wg);
    };
    // Front windows (Ground & Floor 2)
    addPinjrakariWindow(-4.8, 1.95, d * 0.5 + 0.03, 0, 1.85, 1.35);
    addPinjrakariWindow(2.8, 1.95, d * 0.5 + 0.03, 0, 1.85, 1.35);
    addPinjrakariWindow(-4.6, f2LocalY + 1.65, d * 0.5 + 0.03, 0, 1.95, 1.4);
    addPinjrakariWindow(2.8, f2LocalY + 1.65, d * 0.5 + 0.03, 0, 1.8, 1.4);
    // Side & rear windows
    addPinjrakariWindow(-w * 0.5 - 0.03, f2LocalY + 1.65, -1.6, -Math.PI / 2, 1.8, 1.35);
    addPinjrakariWindow(-w * 0.5 - 0.03, f2LocalY + 1.65, 2.2, -Math.PI / 2, 1.8, 1.35);
    addPinjrakariWindow(w * 0.5 + 0.03, 1.95, -2.0, Math.PI / 2, 1.65, 1.25);
    addPinjrakariWindow(-3.8, f2LocalY + 1.65, -d * 0.5 - 0.03, Math.PI, 1.9, 1.35);
    addPinjrakariWindow(2.8, f2LocalY + 1.65, -d * 0.5 - 0.03, Math.PI, 1.9, 1.35);

    // Front Ground Veranda Porch + Carved Timber Columns & Stone Steps
    const verandaD = 2.05;
    const verandaDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.24, verandaD), floorWoodMat);
    verandaDeck.position.set(-1.0, 0.14, d * 0.5 + verandaD * 0.5);
    verandaDeck.receiveShadow = true;
    root.add(verandaDeck);
    registerBuildingDeck(b, -1.0, d * 0.5 + verandaD * 0.5, w * 0.72, verandaD, 0.26);
    for (const cx of [-6.0, -3.2, 0.8, 4.0]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, f2LocalY - 0.2, 0.22), woodDarkMat);
      col.position.set(cx, f2LocalY * 0.5, d * 0.5 + verandaD - 0.22);
      col.castShadow = true;
      root.add(col);
    }

    // Carved 2nd-Storey Kashmiri Balcony overlooking Dal Lake & Mountains
    addBalcony(b, root, -1.0, d * 0.5 + 0.96, w * 0.72, 1.92, f2LocalY);
    // Decorative carved balcony spindle posts
    for (let sx = -6.0; sx <= 4.0; sx += 0.55) {
      const spindle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.08), woodDarkMat);
      spindle.position.set(sx, f2LocalY + 0.44, d * 0.5 + 1.88);
      root.add(spindle);
    }
    // Balcony overhanging sunshade canopy
    const balcRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.14, 2.2), woodDarkMat);
    balcRoof.position.set(-1.0, roofBaseLocalY - 0.15, d * 0.5 + 1.0);
    balcRoof.rotation.x = 0.22;
    roofGroup.add(balcRoof);

    // Traditional House Signboard above porch
    const homeSign = makeFasciaSign('MIR HERITAGE HOUSE', 'TRADITIONAL KASHMIRI RESIDENCE · YOUR HOME', '#3b2416', '#f59e0b');
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.62, 0.12),
      new THREE.MeshStandardMaterial({ map: homeSign, roughness: 0.42 }),
    );
    signMesh.position.set(-1.0, 3.25, d * 0.5 + verandaD - 0.08);
    root.add(signMesh);

    // Traditional Pitched Kashmiri Gable Roof + Chimney + Finial (in roofGroup)
    const f2Ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), woodLightMat);
    f2Ceil.position.set(0, roofBaseLocalY + 0.08, 0);
    roofGroup.add(f2Ceil);
    addPitchedRoof(roofGroup, w, d, roofBaseLocalY + 0.14, 2.8, '#4a6056', false);

    // Brick Chimney above traditional Kitchen hearth
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.2, 0.95), wallBrickMat);
    chimney.position.set(0.4, roofBaseLocalY + 1.85, -d * 0.5 + 0.8);
    chimney.castShadow = true;
    roofGroup.add(chimney);
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 1.15), woodDarkMat);
    chimneyCap.position.set(0.4, roofBaseLocalY + 3.5, -d * 0.5 + 0.8);
    roofGroup.add(chimneyCap);

    // Roof carved wooden spire finial
    const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.85, 8), woodDarkMat);
    finialBase.position.set(0, roofBaseLocalY + 3.2, 0);
    roofGroup.add(finialBase);

    // =========================================================================
    // COURTYARD, CARVED ENTRANCE GATE, SMALL GARDEN & COVERED GARAGE
    // =========================================================================
    // Stone courtyard paving connecting porch, garden & driveway
    const courtyardPad = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.08, 10.6), mossPavingMat);
    courtyardPad.position.set(0, 0.04, d * 0.5 + 5.3);
    courtyardPad.receiveShadow = true;
    root.add(courtyardPad);

    // Perimeter low brick-and-timber courtyard boundary wall (leaving wide driveway bay on right +Z/+X local)
    const wallY = 0.65;
    // Left wall (lx = -9.4, lz = -5.6 .. +15.8)
    addWall(root, hx, hz, hyaw, -9.4, wallY, 5.1, 0.34, 1.3, 21.4, wallBrickMat, baseY);
    // Right wall (lx = +9.4, lz = -5.6 .. +15.8)
    addWall(root, hx, hz, hyaw, 9.4, wallY, 5.1, 0.34, 1.3, 21.4, wallBrickMat, baseY);
    // Back boundary wall behind house
    addWall(root, hx, hz, hyaw, 0, wallY, -d * 0.5 - 1.4, 19.0, 1.3, 0.34, wallBrickMat, baseY);
    // Front courtyard wall left segment (-9.4 to -2.7) and center pillar (+0.1 to +2.3), with Carved Wooden Garden Gate (-2.7 to +0.1)
    addWall(root, hx, hz, hyaw, -6.05, wallY, 15.8, 6.7, 1.3, 0.34, wallBrickMat, baseY);
    addWall(root, hx, hz, hyaw, 1.2, wallY, 15.8, 2.2, 1.3, 0.34, wallBrickMat, baseY);
    // Carved Wooden Courtyard Entrance Gate (interactive open/close, starts open for breezy entry)
    addDoorWall(
      b,
      root,
      'x',
      15.8,
      -2.7,
      0.1,
      -1.3,
      2.3,
      0.04,
      1.75,
      1.7,
      woodDarkMat,
      { id: `${houseId}_courtyard_gate`, label: 'Courtyard Wooden Gate', startOpen: true, openSign: -1 },
    );
    // Gate timber arch posts & rooflet
    for (const gx of [-2.55, -0.05]) {
      const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.28), woodDarkMat);
      gPost.position.set(gx, 1.3, 15.8);
      root.add(gPost);
    }
    const gateCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.9), woodDarkMat);
    gateCanopy.position.set(-1.3, 2.65, 15.8);
    root.add(gateCanopy);
    // Open Driveway Gate Pillars (lx = +2.3 to +9.4 = 7.1m wide open bay for cars & bikes!)
    for (const dx of [2.3, 9.2]) {
      const dPillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.9, 0.42), wallBrickMat);
      dPillar.position.set(dx, 0.95, 15.8);
      root.add(dPillar);
    }

    // Small Kashmiri Garden in Left Courtyard (raised flowerbeds, roses/marigolds, cypress shrubs & stone bench)
    const bedMat = new THREE.MeshStandardMaterial({ color: '#3f2e21', roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#2e6f3d',
      map: textures.chinarLeaves,
      alphaTest: 0.26,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    const cypressMat = new THREE.MeshStandardMaterial({
      color: '#22543d',
      map: textures.pineNeedles,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    const roseMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.72 });
    const marigoldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.72 });
    for (const fz of [8.8, 12.6]) {
      const border = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 2.2), wallBrickMat);
      border.position.set(-6.4, 0.18, fz);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.26, 1.9), bedMat);
      soil.position.set(-6.4, 0.24, fz);
      root.add(border, soil);
      for (let fx = -7.8; fx <= -5.0; fx += 0.7) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), leafMat);
        bush.position.set(fx, 0.48, fz + (Math.round(fx * 3) % 2) * 0.3);
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 6, 5),
          Math.abs(Math.round(fx)) % 2 === 0 ? roseMat : marigoldMat,
        );
        bloom.position.set(fx, 0.76, fz + (Math.round(fx * 3) % 2) * 0.3);
        root.add(bush, bloom);
      }
    }
    // Garden cypress saplings
    for (const [cx, cz] of [[-8.2, 6.4], [-8.2, 14.8], [-3.4, 14.8]] as const) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.7, 6), woodDarkMat);
      trunk.position.set(cx, 0.4, cz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.4, 8, 1, true), cypressMat);
      cone.position.set(cx, 1.8, cz);
      cone.castShadow = true;
      root.add(trunk, cone);
    }
    // Courtyard Wooden Bench beside Garden
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.55), woodLightMat);
    benchSeat.position.set(-4.2, 0.48, 8.8);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.48, 0.1), woodDarkMat);
    benchBack.position.set(-4.2, 0.76, 8.56);
    root.add(benchSeat, benchBack);

    // Home Timber Carport / Garage Bay (right side of courtyard: lx = +6.0, lz = +9.2, open toward driveway)
    for (const gx of [3.4, 8.6]) {
      for (const gz of [6.4, 11.8]) {
        const gCol = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.22), woodDarkMat);
        gCol.position.set(gx, 1.45, gz);
        gCol.castShadow = true;
        root.add(gCol);
      }
    }
    const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 6.2), woodDarkMat);
    garageRoof.position.set(6.0, 2.95, 9.1);
    garageRoof.rotation.x = 0.08;
    garageRoof.castShadow = true;
    root.add(garageRoof);

    // =========================================================================
    // GROUND FLOOR INTERIORS: LIVING HALL, TRADITIONAL KITCHEN & WASHROOM
    // =========================================================================
    // 1. Living / Sitting Hall (front-left) with Namda Felt Carpet, Gav-Takya Bolsters & Kangri
    const hallNamda = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 3.4), namdaMat);
    hallNamda.position.set(-2.2, 0.3, 2.5);
    hallNamda.receiveShadow = true;
    detailGroup.add(hallNamda);

    // Floor Diwan Mattress & Velvet Gav-Takya Bolsters
    const diwanMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.85 });
    const bolsterMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 });
    const diwan = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.05), diwanMat);
    diwan.position.set(-2.4, 0.37, 0.85);
    detailGroup.add(diwan);
    for (const bx of [-3.4, -2.4, -1.4]) {
      const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.74, 10), bolsterMat);
      bolster.rotation.z = Math.PI / 2;
      bolster.position.set(bx, 0.56, 0.48);
      detailGroup.add(bolster);
    }
    // Carved Walnut Low Center Table + Noon Chai Copper Samovar + Tea Cups
    const lowTable = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.4, 0.84), woodDarkMat);
    lowTable.position.set(-2.2, 0.48, 2.45);
    lowTable.castShadow = true;
    const samovarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.14, 12), copperMat);
    samovarBase.position.set(-2.2, 0.75, 2.45);
    const samovarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.36, 12), copperMat);
    samovarBody.position.set(-2.2, 0.98, 2.45);
    const samovarLid = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.14, 12), brassMat);
    samovarLid.position.set(-2.2, 1.22, 2.45);
    detailGroup.add(lowTable, samovarBase, samovarBody, samovarLid);

    // Traditional Kangri (Wicker basket + earthen pot + glowing charcoal embers) on brass tray
    const addKangri = (kx: number, ky: number, kz: number) => {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.03, 12), copperMat);
      tray.position.set(kx, ky + 0.015, kz);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.26, 10), wickerMat);
      basket.position.set(kx, ky + 0.15, kz);
      const embers = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), tandoorGlowMat);
      embers.scale.set(1, 0.55, 1);
      embers.position.set(kx, ky + 0.26, kz);
      detailGroup.add(tray, basket, embers);
    };
    addKangri(-3.55, 0.3, 1.85);

    // 2. Traditional Old Kashmiri Kitchen (back-center/right): Chulha Hearth Fireplace & Copper Utensils
    // Mud/Brick Hearth Fireplace against back wall (lx = +0.4, lz = -4.65)
    const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.05), wallBrickMat);
    hearthBase.position.set(0.4, 0.72, -4.65);
    const hearthCavity = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.56, 0.52), bedSheetMat);
    hearthCavity.material = new THREE.MeshStandardMaterial({ color: '#1f1b18', roughness: 0.95 });
    hearthCavity.position.set(0.4, 0.62, -4.25);
    const hearthEmbers = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.38), tandoorGlowMat);
    hearthEmbers.position.set(0.4, 0.44, -4.24);
    const hearthHood = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.5, 4), wallBrickMat);
    hearthHood.rotation.y = Math.PI / 4;
    hearthHood.position.set(0.4, 2.15, -4.65);
    // Copper Degchi cooking vessel over the hearth embers
    const hearthDegchi = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, 12), copperMat);
    hearthDegchi.position.set(0.4, 0.76, -4.25);
    detailGroup.add(hearthBase, hearthCavity, hearthEmbers, hearthHood, hearthDegchi);

    // Kitchen Counter & Display of Traditional Copper Utensils (Samovar, Trami platters, Degchi pots)
    const kitCounter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 0.74), woodDarkMat);
    kitCounter.position.set(3.2, 0.73, -4.75);
    const kitSlab = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.08, 0.8), tileFloorMat);
    kitSlab.position.set(3.2, 1.2, -4.75);
    // Hammered Copper Utensils on counter
    const kitSamovar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.46, 12), copperMat);
    kitSamovar.position.set(2.4, 1.47, -4.72);
    const trami1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.06, 14), copperMat);
    trami1.position.set(3.15, 1.27, -4.72);
    const trami2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.05, 14), copperMat);
    trami2.position.set(3.15, 1.33, -4.72);
    const degchiBig = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 12), copperMat);
    degchiBig.position.set(3.95, 1.36, -4.72);
    const degchiLid = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 12), brassMat);
    degchiLid.position.set(3.95, 1.49, -4.72);
    // Wall wooden spice & copper platter rack
    const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.34), woodLightMat);
    wallShelf.position.set(3.2, 2.05, -5.08);
    detailGroup.add(kitCounter, kitSlab, kitSamovar, trami1, trami2, degchiBig, degchiLid, wallShelf);
    for (let cx = 2.3; cx <= 4.1; cx += 0.45) {
      const copperCup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 10), copperMat);
      copperCup.position.set(cx, 2.17, -5.05);
      detailGroup.add(copperCup);
    }

    // Washroom Fixtures
    addBathroomSet(detailGroup, bathCx, 0.28, bathCz, 0);

    // =========================================================================
    // UPPER FLOOR INTERIORS: COSY BEDROOM, NAMDA RUG, KANGRI & WARDROBE
    // =========================================================================
    // Bedroom Namda Carpet
    const bedNamda = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 3.6), namdaMat);
    bedNamda.position.set(-2.4, f2LocalY + 0.02, 0.0);
    bedNamda.receiveShadow = true;
    detailGroup.add(bedNamda);

    // Traditional Carved Wooden Bed with Kashmiri Blanket
    addFurnitureBed(detailGroup, -4.95, f2LocalY, -2.55, Math.PI / 2, quiltRedMat);
    // Extra woven Kashmiri wool throw blanket draped across foot of bed
    const woolThrow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.17, 1.48), namdaMat);
    woolThrow.position.set(-4.35, f2LocalY + 0.5, -2.55);
    detailGroup.add(woolThrow);

    // Bedside Wooden Table + Warm Brass Lantern + Glowing Kangri
    const nightStand = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.58, 0.65), woodDarkMat);
    nightStand.position.set(-5.7, f2LocalY + 0.29, -4.1);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.28, 8), tandoorGlowMat);
    lantern.position.set(-5.7, f2LocalY + 0.72, -4.1);
    detailGroup.add(nightStand, lantern);
    addKangri(-3.3, f2LocalY, -1.65);

    // Carved Walnut Wardrobe (Almirah) -> Interactive Outfit Changer
    const wardGroup = new THREE.Group();
    wardGroup.position.set(-5.9, f2LocalY, 2.75);
    wardGroup.rotation.y = Math.PI / 2;
    const wBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.18, 0.72), woodDarkMat);
    wBody.position.y = 1.09;
    wBody.castShadow = true;
    const wPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.86, 0.06), woodLightMat);
    wPanelL.position.set(-0.44, 1.1, 0.36);
    const wPanelR = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.86, 0.06), woodLightMat);
    wPanelR.position.set(0.44, 1.1, 0.36);
    const wHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), brassMat);
    wHandleL.position.set(-0.1, 1.1, 0.4);
    const wHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), brassMat);
    wHandleR.position.set(0.1, 1.1, 0.4);
    wardGroup.add(wBody, wPanelL, wPanelR, wHandleL, wHandleR);
    detailGroup.add(wardGroup);

    // Window Reading Desk & Chair overlooking Dal Lake
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.72), woodDarkMat);
    desk.position.set(-4.2, f2LocalY + 0.39, 4.45);
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), woodLightMat);
    chairSeat.position.set(-4.2, f2LocalY + 0.46, 3.65);
    detailGroup.add(desk, chairSeat);

    // Upper Landing Lounge Namda Rug & Bookcase (right of bedroom wall)
    const upperHallRug = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.03, 3.0), namdaMat);
    upperHallRug.position.set(3.2, f2LocalY + 0.015, -2.5);
    const bookCase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.85, 0.48), woodDarkMat);
    bookCase.position.set(3.2, f2LocalY + 0.92, -4.95);
    detailGroup.add(upperHallRug, bookCase);

    // =========================================================================
    // INTERACTIVE POINTS: NOON CHAI, KITCHEN SAMOVAR, BED SLEEP, WARDROBE
    // =========================================================================
    const [teaX, teaZ] = localToWorld(hx, hz, hyaw, -2.2, 2.45);
    points.push({
      id: `tea_${houseId}_hall`,
      kind: 'tea',
      buildingId: houseId,
      buildingName: houseName,
      label: 'Drink Hot Noon Chai by the Kangri',
      x: teaX,
      y: baseY + 0.28,
      z: teaZ,
      radius: 2.3,
    });

    const [kitX, kitZ] = localToWorld(hx, hz, hyaw, 2.8, -3.7);
    points.push({
      id: `tea_${houseId}_kitchen`,
      kind: 'tea',
      buildingId: houseId,
      buildingName: houseName,
      label: 'Brew Kahwa on Kitchen Hearth & Samovar',
      x: kitX,
      y: baseY + 0.28,
      z: kitZ,
      radius: 2.4,
    });

    const [bedX, bedZ] = localToWorld(hx, hz, hyaw, -3.8, -2.4);
    points.push({
      id: `bed_${houseId}`,
      kind: 'bed',
      buildingId: houseId,
      buildingName: houseName,
      label: 'Rest in Cosy Bedroom & Save Progress',
      x: bedX,
      y: baseY + f2LocalY,
      z: bedZ,
      radius: 2.7,
    });

    const [wardX, wardZ] = localToWorld(hx, hz, hyaw, -4.8, 2.75);
    points.push({
      id: `wardrobe_${houseId}`,
      kind: 'wardrobe',
      buildingId: houseId,
      buildingName: houseName,
      label: 'Open Wardrobe — Change Outfit & Headgear',
      x: wardX,
      y: baseY + f2LocalY,
      z: wardZ,
      radius: 2.5,
    });

    // Warm Kashmiri family members welcoming you in the ground living hall & courtyard
    const [momX, momZ] = localToWorld(hx, hz, hyaw, -0.8, 2.6);
    npcs.push({
      id: `npc_fam_${houseId}_1`,
      name: 'Ammi Jaan',
      buildingId: houseId,
      persona: 'family',
      category: 'family',
      x: momX,
      y: baseY + 0.28,
      z: momZ,
      yaw: hyaw + 0.6,
      wanderRadius: 1.3,
      shirtHex: '#8c4427',
      isWoman: true,
    });
    const [dadX, dadZ] = localToWorld(hx, hz, hyaw, -3.8, 10.6);
    npcs.push({
      id: `npc_fam_${houseId}_2`,
      name: 'Abbu Mir',
      buildingId: houseId,
      persona: 'elder',
      category: 'family',
      x: dadX,
      y: baseY + 0.08,
      z: dadZ,
      yaw: hyaw,
      wanderRadius: 1.8,
      shirtHex: '#4f5d6b',
      isElder: true,
      hasKangri: true,
    });

    // New Game Bedroom Start Coordinates (standing on bedroom Namda carpet beside bed & wardrobe)
    const [spawnX, spawnZ] = localToWorld(hx, hz, hyaw, -2.4, -0.6);
    return {
      x: spawnX,
      y: baseY + f2LocalY,
      z: spawnZ,
      yaw: hyaw + 0.25,
      buildingId: houseId,
    };
  };

  const playerStartSpawn = buildPlayerHeritageHouse();

  const hotelChunkMap: Record<string, { chunk: THREE.Group; roofHex: string }> = {
    hotel_grand_dal: { chunk: chunks.rajbagh, roofHex: '#3c5c52' },
    hotel_residency_comfort: { chunk: chunks.lalChowk, roofHex: '#63493b' },
    hotel_rajbagh_residency: { chunk: chunks.rajbagh, roofHex: '#6a483c' },
    hotel_gulmarg_snowpine: { chunk: chunks.gulmarg, roofHex: '#475569' },
    hotel_tangmarg_motel: { chunk: chunks.tangmarg, roofHex: '#6c4f41' },
    hotel_magam_motel: { chunk: chunks.northTowns, roofHex: '#6b473a' },
    hotel_baramulla_jhelum: { chunk: chunks.northTowns, roofHex: '#4d6057' },
    hotel_pahalgam_pine: { chunk: chunks.pahalgam, roofHex: '#5c3c28' },
  };
  HOTEL_DEFS.forEach((h) => {
    const meta = hotelChunkMap[h.id];
    if (meta) buildHotelOrMotel(h, meta.chunk, meta.roofHex);
  });

  // Lookup helpers
  const findBuildingAt = (wx: number, wy: number, wz: number): EnterableBuilding | null => {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (wy < b.baseY - 0.8 || wy > b.maxY + 0.5) continue;
      const dx = wx - b.x;
      const dz = wz - b.z;
      const lx = dx * b.cos - dz * b.sin;
      const lz = dx * b.sin + dz * b.cos;
      if (Math.abs(lx) <= b.halfW + 0.35 && Math.abs(lz) <= b.halfD + 0.35) {
        return b;
      }
    }
    return null;
  };

  const toggleDoor = (doorId: string): InteriorDoor | null => {
    const d = doors.find((item) => item.id === doorId);
    if (!d) return null;
    d.isOpen = !d.isOpen;
    d.collider.disabled = d.isOpen;
    return d;
  };

  const triggerElevator = (elevatorId: string): InteriorElevator | null => {
    const ev = elevators.find((e) => e.id === elevatorId);
    if (!ev) return null;
    ev.targetFloor = ev.targetFloor === 1 ? 2 : 1;
    ev.moving = true;
    return ev;
  };

  let detailTimer = 1.0;
  let lastDetailPx = NaN;
  let lastDetailPz = NaN;
  let lastGlowInt = -1;

  const update = (dt: number, px: number, py: number, pz: number, lampGlow: number) => {
    // Animate doors smoothly
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.openFactor - target) > 0.005) {
        const step = Math.min(1, dt * 6.5);
        d.openFactor += (target - d.openFactor) * step;
        d.pivot.rotation.y = d.closedAngle + (d.openAngle - d.closedAngle) * d.openFactor;
      }
    }

    // Animate elevators cleanly
    for (let i = 0; i < elevators.length; i++) {
      const ev = elevators[i];
      const targetLocalY = ev.targetFloor === 1 ? 0.24 : ev.floor2Y - ev.baseY;
      const diff = targetLocalY - ev.currentY;
      if (Math.abs(diff) > 0.02) {
        const dir = Math.sign(diff);
        const speed = 2.25;
        const delta = Math.abs(diff) < speed * dt ? diff : dir * speed * dt;
        ev.currentY += delta;
        ev.cabGroup.position.y = ev.currentY;
        ev.moving = true;
      } else {
        ev.currentY = targetLocalY;
        ev.cabGroup.position.y = targetLocalY;
        ev.moving = false;
      }
    }

    // Distance-cull fine interior prop groups (< 58m) & position single pooled warm interior light (throttled)
    detailTimer += dt;
    if (detailTimer >= 0.18 || Math.abs(px - lastDetailPx) > 3 || Math.abs(pz - lastDetailPz) > 3) {
      detailTimer = 0;
      lastDetailPx = px;
      lastDetailPz = pz;
      let nearestBuilding: EnterableBuilding | null = null;
      let nearestDistSq = 52 * 52;
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const dx = b.x - px;
        const dz = b.z - pz;
        const dSq = dx * dx + dz * dz;
        const showDetail = dSq < 58 * 58;
        if (b.interiorDetailGroup.visible !== showDetail) {
          b.interiorDetailGroup.visible = showDetail;
        }
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          nearestBuilding = b;
        }
      }

      if (nearestBuilding) {
        interiorWarmLight.visible = true;
        interiorWarmLight.position.set(
          nearestBuilding.x,
          Math.max(nearestBuilding.baseY + 2.75, py + 1.4),
          nearestBuilding.z,
        );
        interiorWarmLight.intensity = 1.15 + lampGlow * 0.85;
      } else {
        interiorWarmLight.visible = false;
      }
    }

    const qGlow = Math.round((0.25 + lampGlow * 0.72) * 40) / 40;
    if (qGlow !== lastGlowInt) {
      lastGlowInt = qGlow;
      for (let i = 0; i < glowSignMats.length; i++) {
        glowSignMats[i].emissiveIntensity = qGlow;
      }
    }
  };

  return {
    buildings,
    doors,
    elevators,
    npcs,
    points,
    playerStartSpawn,
    findBuildingAt,
    toggleDoor,
    triggerElevator,
    update,
  };
}
