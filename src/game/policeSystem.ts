import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { groundHeightAt, type ColliderBox } from './worldMath';

export interface PoliceStationDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  snowRoof?: boolean;
  doorWorldX: number;
  doorWorldZ: number;
}

export interface PoliceSystem {
  stations: PoliceStationDef[];
  update: (dt: number, elapsed: number, lampGlow: number) => void;
}

function makeSignTexture(
  line1: string,
  line2: string,
  bg = '#0f2952',
  stripe = '#dc2626',
  textColor = '#ffffff',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 112, 512, 16);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 22, 496, 84);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 256, 62);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(line2, 256, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadSignTexture(text: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 128, 56);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(sub, 128, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addRotatedBoxCollider(
  colliders: ColliderBox[],
  cx: number,
  cz: number,
  lx: number,
  lz: number,
  w: number,
  d: number,
  yaw: number,
  height: number,
) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const wx = cx + lx * cos + lz * sin;
  const wz = cz - lx * sin + lz * cos;
  const hw = (Math.abs(w * cos) + Math.abs(d * sin)) * 0.5;
  const hd = (Math.abs(w * sin) + Math.abs(d * cos)) * 0.5;
  colliders.push({ minX: wx - hw, maxX: wx + hw, minZ: wz - hd, maxZ: wz + hd, height });
}

export function createKashmirPoliceAndCivicSystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
): PoliceSystem {
  const redBeacons: THREE.MeshStandardMaterial[] = [];
  const blueBeacons: THREE.MeshStandardMaterial[] = [];
  const signalGroups: {
    red: THREE.MeshStandardMaterial;
    amber: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
    offset: number;
  }[] = [];
  const boomArms: { arm: THREE.Object3D; phase: number }[] = [];
  const glowSignMats: THREE.MeshStandardMaterial[] = [];

  // Shared high-efficiency PBR materials
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    color: '#e6e2d8',
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.03,
    roughness: 0.86,
  });
  const baseStoneMat = new THREE.MeshStandardMaterial({
    color: '#6b7280',
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.04,
    roughness: 0.9,
  });
  const policeBlueMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.48,
    metalness: 0.2,
  });
  const policeRedMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    roughness: 0.48,
    metalness: 0.15,
  });
  const roofGreenMat = new THREE.MeshStandardMaterial({
    color: '#2c4a3e',
    map: textures.tinRoof,
    bumpMap: textures.roofBump,
    bumpScale: 0.04,
    roughness: 0.55,
    metalness: 0.4,
  });
  const snowRoofMat = new THREE.MeshStandardMaterial({
    color: '#eef3f8',
    roughness: 0.88,
  });
  const floorTileMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    map: textures.marble,
    roughness: 0.42,
    metalness: 0.1,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.9,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#6c492e',
    map: textures.woodDeck,
    roughness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.42,
    metalness: 0.78,
  });
  const yellowPaintMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.52,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.5,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.58,
  });

  // --- 1. FOUR ENTERABLE KASHMIR POLICE STATIONS ---
  const stations: PoliceStationDef[] = [
    { id: 'rajbagh', name: 'RAJBAGH POLICE STATION', x: -78, z: 150, yaw: 0, doorWorldX: -78, doorWorldZ: 156.5 },
    { id: 'kunzer', name: 'KUNZER POLICE STATION', x: -230, z: -134, yaw: -Math.PI * 0.22, doorWorldX: -225.8, doorWorldZ: -129.1 },
    { id: 'tangmarg', name: 'TANGMARG POLICE STATION', x: -308, z: -176, yaw: Math.PI * 0.78, doorWorldX: -303.8, doorWorldZ: -180.9 },
    { id: 'gulmarg', name: 'GULMARG POLICE STATION', x: -298, z: -222, yaw: Math.PI * 0.78, snowRoof: true, doorWorldX: -293.8, doorWorldZ: -226.9 },
    { id: 'baramulla', name: 'BARAMULLA POLICE STATION', x: -432, z: -4, yaw: Math.PI * 0.5, doorWorldX: -425.5, doorWorldZ: -4 },
    { id: 'sopore', name: 'SOPORE POLICE STATION', x: -442, z: -124, yaw: Math.PI * 0.5, doorWorldX: -435.5, doorWorldZ: -124 },
  ];

  stations.forEach((st) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(st.x, st.z);
    g.position.set(st.x, gy, st.z);
    g.rotation.y = st.yaw;

    const W = 13.4;
    const D = 9.4;
    const H = 4.6;
    const wallT = 0.45;
    const doorW = 3.2;

    // Concrete parking forecourt + raised interior floor slab
    const forecourt = new THREE.Mesh(new THREE.BoxGeometry(19, 0.14, 18), concreteMat);
    forecourt.position.set(0, 0.07, 2.2);
    forecourt.receiveShadow = true;
    g.add(forecourt);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.26, D), floorTileMat);
    floor.position.set(0, 0.13, 0);
    floor.receiveShadow = true;
    g.add(floor);

    // Lower stone wainscot & police blue/red stripe band along perimeter
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), wallPlasterMat);
    backWall.position.set(0, H / 2 + 0.2, -D / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    const sideW = (D - wallT * 2);
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, sideW), wallPlasterMat);
      sw.position.set(sx * (W / 2 - wallT / 2), H / 2 + 0.2, 0);
      sw.castShadow = true;
      sw.receiveShadow = true;
      g.add(sw);

      // Exterior navy stripe
      const band = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.06, 0.48, D + 0.04), policeBlueMat);
      band.position.set(sx * (W / 2 - wallT / 2), 1.35, 0);
      g.add(band);

      // Glass windows on side walls
      const win = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.12, 1.4, 2.4), glassMat);
      win.position.set(sx * (W / 2 - wallT / 2), 2.5, 0.5);
      g.add(win);
    }

    // Front wall split cleanly left & right so player walks STRAIGHT into reception!
    const frontSegW = (W - doorW) / 2;
    for (const sx of [-1, 1]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, H, wallT), wallPlasterMat);
      fw.position.set(sx * (doorW / 2 + frontSegW / 2), H / 2 + 0.2, D / 2 - wallT / 2);
      fw.castShadow = true;
      fw.receiveShadow = true;
      g.add(fw);

      // Front base plinth + blue/red J&K Police trim
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(frontSegW + 0.05, 1.15, wallT + 0.06), baseStoneMat);
      plinth.position.set(sx * (doorW / 2 + frontSegW / 2), 0.78, D / 2 - wallT / 2);
      g.add(plinth);
      const blueBand = new THREE.Mesh(new THREE.BoxGeometry(frontSegW + 0.06, 0.36, wallT + 0.08), policeBlueMat);
      blueBand.position.set(sx * (doorW / 2 + frontSegW / 2), 1.5, D / 2 - wallT / 2);
      const redBand = new THREE.Mesh(new THREE.BoxGeometry(frontSegW + 0.06, 0.18, wallT + 0.09), policeRedMat);
      redBand.position.set(sx * (doorW / 2 + frontSegW / 2), 1.76, D / 2 - wallT / 2);
      g.add(blueBand, redBand);

      // Front window
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, wallT + 0.1), glassMat);
      win.position.set(sx * (doorW / 2 + frontSegW / 2), 2.7, D / 2 - wallT / 2);
      g.add(win);
    }

    // Header lintel above open doorway
    const header = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.4, 1.45, wallT + 0.08), policeBlueMat);
    header.position.set(0, H - 0.5, D / 2 - wallT / 2);
    g.add(header);

    // Porch canopy & supporting columns
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, 2.8), policeBlueMat);
    canopy.position.set(0, 3.65, D / 2 + 1.3);
    canopy.castShadow = true;
    g.add(canopy);
    for (const sx of [-2.8, 2.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.55, 10), whiteMat);
      col.position.set(sx, 1.85, D / 2 + 2.3);
      col.castShadow = true;
      g.add(col);
    }

    // Glowing J&K Police Station signboard above porch
    const signTex = makeSignTexture('J&K POLICE', st.name);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: signTex,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    glowSignMats.push(signMat);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.9, 0.24), [
      policeBlueMat, policeBlueMat, policeBlueMat, policeBlueMat, signMat, policeBlueMat,
    ]);
    signBoard.position.set(0, H + 0.85, D / 2 + 0.35);
    g.add(signBoard);

    // Alternating Blue/Red emergency beacon domes on station portico
    const rMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.5 });
    const bMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 });
    redBeacons.push(rMat);
    blueBeacons.push(bMat);
    const redDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), rMat);
    redDome.position.set(-2.4, 3.92, D / 2 + 2.3);
    const blueDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bMat);
    blueDome.position.set(2.4, 3.92, D / 2 + 2.3);
    g.add(redDome, blueDome);

    // Kashmiri pitched corrugated roof (+ snow cap for Gulmarg!)
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(W, D) * 0.72, 2.8, 4),
      st.snowRoof ? snowRoofMat : roofGreenMat,
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1, 0.78);
    roof.position.set(0, H + 1.6, 0);
    roof.castShadow = true;
    g.add(roof);

    // Flagpole with Indian Tricolor beside entrance
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 7.6, 8), whiteMat);
    fPole.position.set(-6.8, 3.8, D / 2 + 2.8);
    const fOrange = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.04), new THREE.MeshStandardMaterial({ color: '#f97316' }));
    fOrange.position.set(-5.95, 7.1, D / 2 + 2.8);
    const fWhite = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.04), whiteMat);
    fWhite.position.set(-5.95, 6.76, D / 2 + 2.8);
    const fGreen = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.04), new THREE.MeshStandardMaterial({ color: '#16a34a' }));
    fGreen.position.set(-5.95, 6.42, D / 2 + 2.8);
    g.add(fPole, fOrange, fWhite, fGreen);

    // --- ENTERABLE INTERIOR: Reception Desk, Waiting Benches, Notice Board & Lockup Alcove ---
    // Reception counter facing the entrance door
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.95), woodMat);
    desk.position.set(0, 0.78, -0.8);
    desk.castShadow = true;
    g.add(desk);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 1.1), whiteMat);
    deskTop.position.set(0, 1.32, -0.8);
    g.add(deskTop);
    // Computer monitor & ledger on desk
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.44, 0.06), darkMetalMat);
    monitor.position.set(-0.9, 1.62, -0.8);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.35, 0.07), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    screen.position.set(-0.9, 1.62, -0.79);
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.34), policeRedMat);
    ledger.position.set(0.85, 1.39, -0.68);
    g.add(monitor, screen, ledger);

    // Waiting Room Benches on left & right sides
    for (const sx of [-4.6, 4.6]) {
      const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 2.8), woodMat);
      benchSeat.position.set(sx, 0.68, 1.4);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.14), darkMetalMat);
      leg1.position.set(sx, 0.42, 0.3);
      const leg2 = leg1.clone();
      leg2.position.z = 2.5;
      g.add(benchSeat, leg1, leg2);
    }

    // Back lockup / records room iron grille alcove
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.8, 6), darkMetalMat);
      bar.position.set(-3.2 + i * 0.42, 2.1, -3.2);
      g.add(bar);
    }
    const noticeBoard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.12), new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 }));
    noticeBoard.position.set(3.2, 2.35, -D / 2 + 0.56);
    g.add(noticeBoard);

    // Interior ceiling fluorescent strip (bright clean interior when entering)
    const tube = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.1, 0.25),
      new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
    );
    tube.position.set(0, H - 0.12, 0.6);
    g.add(tube);

    scene.add(g);

    // Wall-only colliders so player can genuinely ENTER & walk around reception!
    addRotatedBoxCollider(colliders, st.x, st.z, 0, -D / 2 + wallT / 2, W, wallT, st.yaw, H); // Back wall
    addRotatedBoxCollider(colliders, st.x, st.z, -W / 2 + wallT / 2, 0, wallT, D, st.yaw, H); // Left wall
    addRotatedBoxCollider(colliders, st.x, st.z, W / 2 - wallT / 2, 0, wallT, D, st.yaw, H); // Right wall
    addRotatedBoxCollider(colliders, st.x, st.z, -(doorW / 2 + frontSegW / 2), D / 2 - wallT / 2, frontSegW, wallT, st.yaw, H); // Front left
    addRotatedBoxCollider(colliders, st.x, st.z, doorW / 2 + frontSegW / 2, D / 2 - wallT / 2, frontSegW, wallT, st.yaw, H); // Front right
  });

  // --- 2. HIGHWAY POLICE CHECKPOINTS (Barriers, Booths, Cones & Signs) ---
  const checkpoints: [number, number, number][] = [
    [-222, -88, Math.PI * 0.78], // Srinagar–Kunzer Highway Checkpoint
    [-269, -142, Math.PI * 0.78], // Kunzer–Tangmarg Highway Checkpoint
  ];
  const coneGeo = new THREE.ConeGeometry(0.24, 0.72, 10);
  const coneMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });
  const signTexCheck = makeRoadSignTexture('J&K POLICE', 'CHECKPOINT · SLOW');
  const checkSignMat = new THREE.MeshStandardMaterial({ map: signTexCheck, roughness: 0.45 });

  checkpoints.forEach(([cx, cz, yaw], idx) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(cx, cz);
    g.position.set(cx, gy, cz);
    g.rotation.y = yaw;

    // Guard booth on road shoulder
    const booth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 2.2), policeBlueMat);
    booth.position.set(-5.8, 1.25, 0);
    booth.castShadow = true;
    const boothStripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.25, 2.26), whiteMat);
    boothStripe.position.set(-5.8, 1.1, 0);
    const boothWin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 2.28), glassMat);
    boothWin.position.set(-5.8, 1.75, 0);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 2.8), policeRedMat);
    boothRoof.position.set(-5.8, 2.58, 0);
    g.add(booth, boothStripe, boothWin, boothRoof);

    // Striped lifting barrier boom across half the lane
    const pivot = new THREE.Group();
    pivot.position.set(-4.3, 1.1, 0.8);
    const boomPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.25, 0.32), yellowPaintMat);
    boomPost.position.set(-4.3, 0.62, 0.8);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.12), whiteMat);
    bar.position.set(2.9, 0, 0);
    for (let s = 0; s < 5; s++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 0.13), policeRedMat);
      strip.position.set(0.6 + s * 1.1, 0, 0);
      bar.add(strip);
    }
    pivot.add(bar);
    g.add(boomPost, pivot);
    boomArms.push({ arm: pivot, phase: idx * 2.4 });

    // Traffic cones & warning board
    [-3.6, -1.6, 4.6, 5.8].forEach((ox) => {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(ox, 0.36, 2.6);
      cone.castShadow = true;
      g.add(cone);
    });
    const boardPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), darkMetalMat);
    boardPost.position.set(5.9, 1.2, 0.5);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.1), checkSignMat);
    board.position.set(5.9, 2.15, 0.5);
    g.add(boardPost, board);

    // Flashing beacons on booth roof
    const rm = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.5 });
    const bm = new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.2 });
    redBeacons.push(rm);
    blueBeacons.push(bm);
    const r = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), rm);
    r.position.set(-6.3, 2.78, 0);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bm);
    b.position.set(-5.3, 2.78, 0);
    g.add(r, b);

    scene.add(g);
    addRotatedBoxCollider(colliders, cx, cz, -5.8, 0, 2.2, 2.2, yaw, 2.6);
  });

  // --- 3. PETROL PUMPS (Tangmarg Highway & Rajbagh) ---
  const fuelPumps: [number, number, number, string][] = [
    [-272, -148, Math.PI * 0.78, 'TANGMARG FUEL'],
    [-52, 162, 0, 'RAJBAGH FUEL'],
    [-412, -22, Math.PI * 0.5, 'BARAMULLA NH-1'],
  ];
  fuelPumps.forEach(([fx, fz, yaw, label]) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(fx, fz);
    g.position.set(fx, gy, fz);
    g.rotation.y = yaw;

    const apron = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 11), concreteMat);
    apron.position.y = 0.08;
    apron.receiveShadow = true;
    g.add(apron);

    // High illuminated canopy with orange/blue Indian Oil style fascia
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.65, 7.6), whiteMat);
    canopy.position.set(0, 4.9, 0);
    canopy.castShadow = true;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.42, 7.8), new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35 }));
    fascia.position.set(0, 5.15, 0);
    const fasciaBlue = new THREE.Mesh(new THREE.BoxGeometry(11.72, 0.22, 7.82), policeBlueMat);
    fasciaBlue.position.set(0, 4.72, 0);
    g.add(canopy, fascia, fasciaBlue);

    // Canopy sign
    const pSignTex = makeSignTexture(label, 'PETROL · DIESEL · AIR', '#1e3a8a', '#f97316', '#ffffff');
    const pSignMat = new THREE.MeshStandardMaterial({ map: pSignTex, emissive: '#ffffff', emissiveMap: pSignTex, emissiveIntensity: 0.25 });
    glowSignMats.push(pSignMat);
    const pSign = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.0, 0.18), pSignMat);
    pSign.position.set(0, 5.7, 3.8);
    g.add(pSign);

    // 4 steel canopy pillars + 2 fuel dispenser islands
    for (const sx of [-4.2, 4.2]) {
      for (const sz of [-2.4, 2.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.8, 10), whiteMat);
        col.position.set(sx, 2.4, sz);
        col.castShadow = true;
        g.add(col);
      }
    }
    for (const px of [-2.2, 2.2]) {
      const island = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 3.2), yellowPaintMat);
      island.position.set(px, 0.22, 0);
      const disp = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.75, 0.92), whiteMat);
      disp.position.set(px, 1.12, 0);
      disp.castShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.35, 0.96), policeRedMat);
      top.position.set(px, 2.02, 0);
      g.add(island, disp, top);
    }

    // Small cashier office behind canopy
    const office = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.2, 3.2), whiteMat);
    office.position.set(0, 1.6, -4.6);
    office.castShadow = true;
    const oWin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.2, 0.1), glassMat);
    oWin.position.set(0, 1.8, -2.98);
    g.add(office, oWin);

    scene.add(g);
    addRotatedBoxCollider(colliders, fx, fz, 0, -4.6, 5.4, 3.2, yaw, 3.2);
  });

  // --- 4. WORKING 3-ASPECT TRAFFIC SIGNALS (Red / Amber / Green) ---
  const signalSpots: [number, number, number][] = [
    [-142, 102, 0], // Lal Chowk Junction
    [-38, 94, Math.PI * 0.5], // Dal Gate Junction
    [-76, 155, Math.PI * 0.5], // Rajbagh Junction
    [120, 98, Math.PI], // Boulevard East Junction
    [-270, 50, Math.PI * 0.3], // Magam Hub
    [-448, -10, Math.PI * 0.5], // Baramulla City Square
    [-456, -110, Math.PI * 0.5], // Sopore Apple Square
  ];
  signalSpots.forEach(([sx, sz, yaw], idx) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(sx, sz);
    g.position.set(sx, gy, sz);
    g.rotation.y = yaw;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8), darkMetalMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.16), darkMetalMat);
    arm.position.set(1.5, 4.95, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.45, 0.42), darkMetalMat);
    housing.position.set(2.9, 4.3, 0);
    g.add(pole, arm, housing);

    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.1 });
    const amberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.1 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 2.0 });
    signalGroups.push({ red: redMat, amber: amberMat, green: greenMat, offset: idx * 3.5 });

    const lensGeo = new THREE.CircleGeometry(0.16, 12);
    [
      [4.75, redMat],
      [4.3, amberMat],
      [3.85, greenMat],
    ].forEach(([ly, lm]) => {
      const f = new THREE.Mesh(lensGeo, lm as THREE.MeshStandardMaterial);
      f.position.set(2.9, ly as number, 0.22);
      const b = f.clone();
      b.rotation.y = Math.PI;
      b.position.z = -0.22;
      g.add(f, b);
    });

    scene.add(g);
  });

  // --- 5. KUNZER STONE & TIMBER BRIDGE MARKER ---
  const bridgeGroup = new THREE.Group();
  const by = groundHeightAt(-248, -104);
  bridgeGroup.position.set(-248, by, -104);
  bridgeGroup.rotation.y = Math.PI * 0.78;
  for (const sx of [-5.8, 5.8]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 14), baseStoneMat);
    parapet.position.set(sx, 0.65, 0);
    parapet.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 14.3), woodMat);
    cap.position.set(sx, 1.3, 0);
    bridgeGroup.add(parapet, cap);
  }
  scene.add(bridgeGroup);

  let lastFlashState: boolean | null = null;
  let lastSignInt = -1;
  let lastSigTick = -1;

  const update = (_dt: number, elapsed: number, lampGlow: number) => {
    // Alternating police station & checkpoint emergency beacons (only mutate on state flip)
    const flash = Math.sin(elapsed * 8.5) > 0;
    if (flash !== lastFlashState) {
      lastFlashState = flash;
      const rInt = flash ? 2.4 : 0.15;
      const bInt = !flash ? 2.4 : 0.15;
      for (let i = 0; i < redBeacons.length; i++) redBeacons[i].emissiveIntensity = rInt;
      for (let i = 0; i < blueBeacons.length; i++) blueBeacons[i].emissiveIntensity = bInt;
    }

    // Gentle glowing station/fuel signage at dusk & night (quantized)
    const sInt = Math.round((0.25 + lampGlow * 0.85) * 40) / 40;
    if (sInt !== lastSignInt) {
      lastSignInt = sInt;
      for (let i = 0; i < glowSignMats.length; i++) glowSignMats[i].emissiveIntensity = sInt;
    }

    // Cycle highway checkpoint barrier booms smoothly
    for (let i = 0; i < boomArms.length; i++) {
      const b = boomArms[i];
      const cyc = (elapsed * 0.14 + b.phase) % 1;
      const targetAngle = cyc < 0.72 ? 1.15 : 0.08;
      if (Math.abs(targetAngle - b.arm.rotation.z) > 0.005) {
        b.arm.rotation.z += (targetAngle - b.arm.rotation.z) * 0.06;
      }
    }

    // Working 3-aspect traffic signal cycle (throttle to ~4Hz check)
    const sigTick = Math.floor(elapsed * 4);
    if (sigTick !== lastSigTick) {
      lastSigTick = sigTick;
      for (let i = 0; i < signalGroups.length; i++) {
        const sg = signalGroups[i];
        const t = (elapsed + sg.offset) % 15;
        const isGreen = t < 7;
        const isAmber = t >= 7 && t < 9;
        const isRed = t >= 9;
        sg.green.emissiveIntensity = isGreen ? 2.2 : 0.08;
        sg.amber.emissiveIntensity = isAmber ? 2.2 : 0.08;
        sg.red.emissiveIntensity = isRed ? 2.2 : 0.08;
      }
    }
  };

  return { stations, update };
}
