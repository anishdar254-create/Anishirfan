import * as THREE from 'three';

type GeoFactory = () => THREE.BufferGeometry;

const procGeoCache = new Map<string, THREE.BufferGeometry>();
const procMatCache = new Map<string, THREE.Material>();

function cachedGeo(key: string, factory: GeoFactory): THREE.BufferGeometry {
  let g = procGeoCache.get(key);
  if (!g) {
    g = factory();
    procGeoCache.set(key, g);
  }
  return g;
}

function cachedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  let m = procMatCache.get(key) as T | undefined;
  if (!m) {
    m = factory();
    procMatCache.set(key, m);
  }
  return m;
}

export function disposeProceduralVehicleCaches(): void {
  procGeoCache.forEach((g) => g.dispose());
  procGeoCache.clear();
  procMatCache.forEach((m) => m.dispose());
  procMatCache.clear();
}

/**
 * Generates a curved tire cross-section revolved around the X-axis (axle)
 * via LatheGeometry for realistic rounded bead, bulged sidewall, and flat tread crown.
 */
function getLatheTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const key = `pv_tire_${radius.toFixed(2)}_${width.toFixed(2)}`;
  return cachedGeo(key, () => {
    const hw = width * 0.5;
    const innerR = radius * 0.58;
    const shoulderR = radius * 0.94;
    const bulgeW = hw * 1.07;
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(innerR, -hw * 0.72),
      new THREE.Vector2(radius * 0.68, -hw * 0.96),
      new THREE.Vector2(radius * 0.82, -bulgeW),
      new THREE.Vector2(shoulderR, -hw * 0.92),
      new THREE.Vector2(radius, -hw * 0.68),
      new THREE.Vector2(radius, -hw * 0.25),
      new THREE.Vector2(radius * 0.985, -hw * 0.21), // circumferential tread groove
      new THREE.Vector2(radius * 0.985, -hw * 0.14),
      new THREE.Vector2(radius, -hw * 0.1),
      new THREE.Vector2(radius, hw * 0.1),
      new THREE.Vector2(radius * 0.985, hw * 0.14), // circumferential tread groove
      new THREE.Vector2(radius * 0.985, hw * 0.21),
      new THREE.Vector2(radius, hw * 0.25),
      new THREE.Vector2(radius, hw * 0.68),
      new THREE.Vector2(shoulderR, hw * 0.92),
      new THREE.Vector2(radius * 0.82, bulgeW),
      new THREE.Vector2(radius * 0.68, hw * 0.96),
      new THREE.Vector2(innerR, hw * 0.72),
      new THREE.Vector2(innerR, -hw * 0.72),
    ];
    const geo = new THREE.LatheGeometry(profile, 28);
    geo.rotateZ(Math.PI / 2); // Align lathe Y-axis to wheel X-axle
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Generates a deep-dish curved alloy rim barrel via LatheGeometry.
 */
function getLatheRimBarrelGeometry(radius: number, width: number): THREE.BufferGeometry {
  const key = `pv_rim_${radius.toFixed(2)}_${width.toFixed(2)}`;
  return cachedGeo(key, () => {
    const hw = width * 0.44;
    const r = radius * 0.59;
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(r * 0.78, -hw),
      new THREE.Vector2(r * 1.01, -hw),
      new THREE.Vector2(r * 1.03, -hw * 0.88),
      new THREE.Vector2(r * 0.92, -hw * 0.78),
      new THREE.Vector2(r * 0.86, 0),
      new THREE.Vector2(r * 0.92, hw * 0.78),
      new THREE.Vector2(r * 1.03, hw * 0.88),
      new THREE.Vector2(r * 1.01, hw),
      new THREE.Vector2(r * 0.78, hw),
    ];
    const geo = new THREE.LatheGeometry(profile, 24);
    geo.rotateZ(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * High-detail procedural wheel assembly:
 * Lathe-sculpted treaded tire with circumferential grooves, deep-dish alloy barrel,
 * twin split-5 spokes, 5 lug nuts, center cap, vented brake rotor & painted brake caliper.
 */
export function buildProceduralWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  accentCaliperHex = '#dc2626',
): THREE.Group {
  const g = new THREE.Group();
  const rKey = radius.toFixed(2);
  const wKey = width.toFixed(2);

  // Curved Lathe tire with grooves
  const tire = new THREE.Mesh(getLatheTireGeometry(radius, width), tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  // Inner dark wheel barrel
  const barrelMat = cachedMat('pv_barrel_mat', () => new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.62, metalness: 0.45 }));
  const barrel = new THREE.Mesh(getLatheRimBarrelGeometry(radius, width), barrelMat);
  g.add(barrel);

  // Machined metallic outer lip flanges
  const lipGeo = cachedGeo(`pv_lip_${rKey}`, () => {
    const geo = new THREE.TorusGeometry(radius * 0.585, radius * 0.036, 8, 26);
    geo.rotateY(Math.PI / 2);
    return geo;
  });
  for (const sx of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = sx * (width * 0.44);
    g.add(lip);
  }

  // Twin split-5 machined alloy spokes (10 sleek angled arms)
  const spokeGeo = cachedGeo(`pv_spoke_${rKey}_${wKey}`, () => new THREE.BoxGeometry(width * 0.075, radius * 0.46, radius * 0.068));
  for (const sx of [-1, 1]) {
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s / 5) * Math.PI * 2;
      for (const offset of [-0.11, 0.11]) {
        const a = baseAngle + offset;
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.position.set(
          sx * (width * 0.37),
          Math.cos(a) * radius * 0.31,
          Math.sin(a) * radius * 0.31,
        );
        spoke.rotation.x = a;
        spoke.rotation.y = sx * (offset > 0 ? 0.14 : -0.14);
        g.add(spoke);
      }
    }
  }

  // Vented disc brake rotor
  const rotorMat = cachedMat('pv_rotor_mat', () => new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.32, metalness: 0.9 }));
  const rotorGeo = cachedGeo(`pv_rotor_${rKey}_${wKey}`, () => {
    const geo = new THREE.CylinderGeometry(radius * 0.41, radius * 0.41, width * 0.22, 20);
    geo.rotateZ(Math.PI / 2);
    return geo;
  });
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  g.add(rotor);

  // Subtle painted brake caliper (only on larger wheels >= 0.25m)
  if (radius >= 0.25) {
    const caliperMat = cachedMat(`pv_cal_${accentCaliperHex}`, () =>
      new THREE.MeshStandardMaterial({ color: accentCaliperHex, roughness: 0.38, metalness: 0.35 }),
    );
    const caliperGeo = cachedGeo(`pv_cal_geo_${rKey}_${wKey}`, () => new THREE.BoxGeometry(width * 0.28, radius * 0.22, radius * 0.17));
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(0, radius * 0.22, -radius * 0.28);
    g.add(caliper);
  }

  // Center hub cap + 5 recessed lug nuts on each outer face
  const hubGeo = cachedGeo(`pv_hub_${rKey}_${wKey}`, () => {
    const geo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.18, width * 0.86, 14);
    geo.rotateZ(Math.PI / 2);
    return geo;
  });
  g.add(new THREE.Mesh(hubGeo, rimMat));

  const nutMat = cachedMat('pv_lug_mat', () => new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.18, metalness: 0.96 }));
  const nutGeo = cachedGeo(`pv_lug_${rKey}`, () => {
    const geo = new THREE.CylinderGeometry(radius * 0.025, radius * 0.025, width * 0.12, 6);
    geo.rotateZ(Math.PI / 2);
    return geo;
  });
  for (const sx of [-1, 1]) {
    for (let n = 0; n < 5; n++) {
      const a = (n / 5) * Math.PI * 2 + 0.31;
      const nut = new THREE.Mesh(nutGeo, nutMat);
      nut.position.set(sx * (width * 0.41), Math.cos(a) * radius * 0.115, Math.sin(a) * radius * 0.115);
      g.add(nut);
    }
  }

  return g;
}

/**
 * Adds steel undercarriage frame rails, solid axles with differential housing,
 * lower skid plate / splitter lip, and curved chrome exhaust pipe to land vehicles.
 */
export function attachProceduralLandChassisDetails(
  parent: THREE.Group,
  cfg: {
    width: number;
    length: number;
    frontAxleZ: number;
    rearAxleZ: number;
    wheelRadius: number;
    exhaustPos: THREE.Vector3;
    hasAntenna?: boolean;
    antennaPos?: [number, number, number];
  },
): void {
  const steelMat = cachedMat('pv_chassis_steel', () => new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.72, metalness: 0.58 }));
  const chromeMat = cachedMat('pv_chrome_pipe', () => new THREE.MeshStandardMaterial({ color: '#dbe2ec', roughness: 0.16, metalness: 0.95 }));
  const skidMat = cachedMat('pv_skid_alloy', () => new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.38, metalness: 0.78 }));

  const railSpacing = cfg.width * 0.28;
  const railLen = cfg.length * 0.8;
  const railGeo = cachedGeo(`pv_rail_${railLen.toFixed(1)}`, () => new THREE.BoxGeometry(0.11, 0.1, railLen));
  const yRail = Math.max(0.24, cfg.wheelRadius * 0.72);

  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.position.set(sx * railSpacing, yRail, (cfg.frontAxleZ + cfg.rearAxleZ) * 0.5);
    parent.add(rail);
  }

  // Front & rear axle shafts + differential pumpkin
  const axleGeo = cachedGeo(`pv_axle_${cfg.width.toFixed(1)}`, () => {
    const geo = new THREE.CylinderGeometry(0.055, 0.055, cfg.width * 0.92, 10);
    geo.rotateZ(Math.PI / 2);
    return geo;
  });
  for (const az of [cfg.frontAxleZ, cfg.rearAxleZ]) {
    const axle = new THREE.Mesh(axleGeo, steelMat);
    axle.position.set(0, cfg.wheelRadius, az);
    parent.add(axle);
  }
  const diff = new THREE.Mesh(cachedGeo('pv_diff_geo', () => new THREE.SphereGeometry(0.13, 10, 8)), steelMat);
  diff.position.set(0, cfg.wheelRadius, cfg.rearAxleZ);
  parent.add(diff);

  // Subtle front lower alloy skid plate / chin splitter
  const skidGeo = cachedGeo(`pv_skid_${cfg.width.toFixed(1)}`, () => new THREE.BoxGeometry(cfg.width * 0.62, 0.06, 0.28));
  const skid = new THREE.Mesh(skidGeo, skidMat);
  skid.position.set(0, yRail + 0.02, cfg.length * 0.5 - 0.14);
  skid.rotation.x = -0.22;
  parent.add(skid);

  // Swept tubular exhaust tailpipe leading cleanly to exhaustPos
  const ep = cfg.exhaustPos;
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(ep.x * 0.45, yRail, cfg.rearAxleZ * 0.4),
    new THREE.Vector3(ep.x * 0.85, yRail - 0.03, cfg.rearAxleZ - 0.1),
    new THREE.Vector3(ep.x, ep.y, ep.z + 0.08),
  ]);
  const pipeGeo = new THREE.TubeGeometry(pipeCurve, 12, 0.038, 8, false);
  const pipe = new THREE.Mesh(pipeGeo, chromeMat);
  parent.add(pipe);

  // Muffler tip collar
  const tipGeo = cachedGeo('pv_exhaust_tip', () => {
    const geo = new THREE.CylinderGeometry(0.052, 0.048, 0.18, 12);
    geo.rotateX(Math.PI / 2);
    return geo;
  });
  const tip = new THREE.Mesh(tipGeo, chromeMat);
  tip.position.set(ep.x, ep.y, ep.z + 0.05);
  parent.add(tip);

  // Optional shark-fin / mast roof antenna
  if (cfg.hasAntenna && cfg.antennaPos) {
    const ant = new THREE.Mesh(
      cachedGeo('pv_roof_ant', () => new THREE.CylinderGeometry(0.008, 0.014, 0.34, 6)),
      steelMat,
    );
    ant.position.set(cfg.antennaPos[0], cfg.antennaPos[1] + 0.16, cfg.antennaPos[2]);
    ant.rotation.x = -0.35;
    parent.add(ant);
  }
}

/**
 * Helper to create a helical coil-over spring geometry using TubeGeometry.
 */
function getCoilSpringGeo(radius: number, length: number, turns = 6): THREE.BufferGeometry {
  const key = `pv_spring_${radius.toFixed(3)}_${length.toFixed(2)}_${turns}`;
  return cachedGeo(key, () => {
    const pts: THREE.Vector3[] = [];
    const steps = turns * 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(angle) * radius, (t - 0.5) * length, Math.sin(angle) * radius));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, steps, radius * 0.24, 6, false);
  });
}

/**
 * Procedurally sculpted Bajaj-style Kashmiri Auto-Rickshaw with curved extruded tub,
 * sculpted nose cowl, arched ribbed canvas canopy, tubular frame bars, handlebar,
 * telescopic front fork, fender, seats, spare wheel, mirrors & animated wiper.
 */
export function buildProceduralAutoRickshaw(
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  chromeMat: THREE.Material,
  glassMat: THREE.Material,
  seatMat: THREE.Material,
): {
  autoGroup: THREE.Group;
  wiper: THREE.Object3D;
  steeringBar: THREE.Object3D;
  headlightMesh: THREE.Mesh;
} {
  const greenMat = cachedMat('pv_auto_green', () =>
    new THREE.MeshPhysicalMaterial({
      color: '#15803d',
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
  );
  const canvasMat = cachedMat('pv_auto_canvas', () =>
    new THREE.MeshStandardMaterial({ color: '#1e232a', roughness: 0.92, metalness: 0.04 }),
  );
  const brassMat = cachedMat('pv_auto_brass', () =>
    new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.25, metalness: 0.82 }),
  );

  const autoGroup = new THREE.Group();

  // Sculpted lower side body tub (ExtrudeGeometry silhouette)
  const tubGeo = cachedGeo('pv_auto_tub', () => {
    const s = new THREE.Shape();
    s.moveTo(-1.18, 0.28);
    s.lineTo(0.88, 0.28);
    s.quadraticCurveTo(1.22, 0.32, 1.32, 0.56);
    s.quadraticCurveTo(1.36, 0.9, 0.98, 1.05);
    s.lineTo(0.68, 1.06);
    s.lineTo(0.56, 0.5);
    s.lineTo(-0.34, 0.5);
    s.lineTo(-0.42, 0.95);
    s.lineTo(-1.14, 0.95);
    s.quadraticCurveTo(-1.28, 0.65, -1.18, 0.28);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -0.62);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const tub = new THREE.Mesh(tubGeo, greenMat);
  tub.castShadow = true;
  tub.receiveShadow = true;
  autoGroup.add(tub);

  // Curved yellow front cowl fairing (iconic Kashmir auto upper nose)
  const noseGeo = cachedGeo('pv_auto_nose', () => {
    const s = new THREE.Shape();
    s.moveTo(0.66, 0.66);
    s.quadraticCurveTo(1.4, 0.68, 1.42, 0.98);
    s.quadraticCurveTo(1.32, 1.15, 0.92, 1.15);
    s.lineTo(0.66, 1.1);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.98,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 10,
    });
    g.translate(0, 0, -0.49);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.castShadow = true;
  autoGroup.add(nose);

  // Iconic yellow accent stripe around the rear lower panel
  const stripe = new THREE.Mesh(cachedGeo('pv_auto_stripe', () => new THREE.BoxGeometry(1.35, 0.14, 0.88)), bodyMat);
  stripe.position.set(0, 0.72, -0.78);
  autoGroup.add(stripe);

  // Curved arched canopy roof with canvas ribs
  const roofGeo = cachedGeo('pv_auto_roof', () => {
    const s = new THREE.Shape();
    s.moveTo(-1.26, 1.56);
    s.quadraticCurveTo(-1.18, 1.76, -0.1, 1.78);
    s.quadraticCurveTo(0.84, 1.77, 0.92, 1.56);
    s.lineTo(0.84, 1.5);
    s.quadraticCurveTo(0.75, 1.66, -0.1, 1.68);
    s.quadraticCurveTo(-1.08, 1.66, -1.16, 1.5);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.32,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 12,
    });
    g.translate(0, 0, -0.66);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const roof = new THREE.Mesh(roofGeo, canvasMat);
  roof.castShadow = true;
  autoGroup.add(roof);

  // Gold/yellow canopy valance trim + roof ribs
  for (const rz of [-0.88, -0.18, 0.52]) {
    const rib = new THREE.Mesh(cachedGeo('pv_auto_rib', () => new THREE.BoxGeometry(1.35, 0.028, 0.045)), trimMat);
    rib.position.set(0, 1.73, rz);
    autoGroup.add(rib);
  }
  const valanceF = new THREE.Mesh(cachedGeo('pv_auto_val', () => new THREE.BoxGeometry(1.39, 0.045, 2.18)), brassMat);
  valanceF.position.set(0, 1.52, -0.16);
  autoGroup.add(valanceF);

  // Curved tubular roll-frame canopy pillars (TubeGeometry)
  for (const sx of [-0.62, 0.62]) {
    const frontPostCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.96, 0.88),
      new THREE.Vector3(sx, 1.28, 0.84),
      new THREE.Vector3(sx, 1.58, 0.78),
    ]);
    autoGroup.add(new THREE.Mesh(new THREE.TubeGeometry(frontPostCurve, 8, 0.024, 6, false), trimMat));

    const rearPostCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.92, -1.12),
      new THREE.Vector3(sx, 1.26, -1.15),
      new THREE.Vector3(sx, 1.58, -1.1),
    ]);
    autoGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rearPostCurve, 8, 0.026, 6, false), trimMat));
  }

  // Front mudguard over single front wheel + telescopic fork
  const fenderGeo = cachedGeo('pv_auto_fender', () => {
    const geo = new THREE.TorusGeometry(0.31, 0.065, 8, 14, Math.PI);
    geo.rotateY(Math.PI / 2);
    return geo;
  });
  const fender = new THREE.Mesh(fenderGeo, bodyMat);
  fender.scale.set(1.35, 1.0, 1.0);
  fender.position.set(0, 0.28, 1.12);
  autoGroup.add(fender);

  const fork = new THREE.Mesh(cachedGeo('pv_auto_fork', () => new THREE.CylinderGeometry(0.032, 0.026, 0.68, 8)), chromeMat);
  fork.position.set(0, 0.62, 1.06);
  fork.rotation.x = -0.22;
  autoGroup.add(fork);

  // Driver saddle + rear cushioned passenger bench
  const driverSeat = new THREE.Mesh(cachedGeo('pv_auto_dseat', () => new THREE.BoxGeometry(0.46, 0.14, 0.44)), seatMat);
  driverSeat.position.set(0, 0.62, 0.34);
  const driverBack = new THREE.Mesh(cachedGeo('pv_auto_dback', () => new THREE.BoxGeometry(0.46, 0.32, 0.1)), seatMat);
  driverBack.position.set(0, 0.82, 0.14);
  const paxBench = new THREE.Mesh(cachedGeo('pv_auto_pseat', () => new THREE.BoxGeometry(1.16, 0.18, 0.48)), seatMat);
  paxBench.position.set(0, 0.62, -0.78);
  const paxBack = new THREE.Mesh(cachedGeo('pv_auto_pback', () => new THREE.BoxGeometry(1.16, 0.44, 0.12)), seatMat);
  paxBack.position.set(0, 0.88, -1.04);
  autoGroup.add(driverSeat, driverBack, paxBench, paxBack);

  // Steering handlebar assembly
  const steeringBar = new THREE.Group();
  steeringBar.position.set(0, 0.96, 0.72);
  const barTube = new THREE.Mesh(cachedGeo('pv_auto_hbar', () => new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8)), chromeMat);
  barTube.rotation.z = Math.PI / 2;
  steeringBar.add(barTube);
  for (const sx of [-0.3, 0.3]) {
    const grip = new THREE.Mesh(cachedGeo('pv_grip', () => new THREE.CylinderGeometry(0.025, 0.025, 0.13, 8)), trimMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = sx;
    steeringBar.add(grip);
  }
  autoGroup.add(steeringBar);

  // Curved wrap windshield + frame + animated wiper
  const wind = new THREE.Mesh(cachedGeo('pv_auto_wind', () => new THREE.BoxGeometry(1.14, 0.48, 0.04)), glassMat);
  wind.position.set(0, 1.32, 0.87);
  wind.rotation.x = -0.14;
  const wiper = new THREE.Group();
  wiper.position.set(0, 1.12, 0.9);
  const wiperBlade = new THREE.Mesh(cachedGeo('pv_auto_wiper', () => new THREE.BoxGeometry(0.024, 0.34, 0.022)), trimMat);
  wiperBlade.position.y = 0.16;
  wiper.add(wiperBlade);
  autoGroup.add(wind, wiper);

  // Rear chrome bumper + engine louvers
  const rearBump = new THREE.Mesh(cachedGeo('pv_auto_rbump', () => new THREE.BoxGeometry(1.34, 0.09, 0.09)), chromeMat);
  rearBump.position.set(0, 0.32, -1.26);
  autoGroup.add(rearBump);

  // Side-mounted round chrome headlight bezel & bulb
  const hlBezel = new THREE.Mesh(cachedGeo('pv_auto_hlbez', () => new THREE.TorusGeometry(0.115, 0.02, 8, 16)), chromeMat);
  hlBezel.position.set(0, 0.78, 1.44);
  const hlBulb = new THREE.Mesh(
    cachedGeo('pv_auto_hlbulb', () => new THREE.CylinderGeometry(0.105, 0.105, 0.06, 14)),
    new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffebb0', emissiveIntensity: 0.75, roughness: 0.12 }),
  );
  hlBulb.rotation.x = Math.PI / 2;
  hlBulb.position.set(0, 0.78, 1.41);
  autoGroup.add(hlBezel, hlBulb);

  // Side rear-view mirrors on tubular stalks
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(cachedGeo('pv_auto_stalk', () => new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6)), chromeMat);
    stalk.position.set(sx * 0.68, 1.24, 0.85);
    stalk.rotation.z = sx * -0.45;
    const mir = new THREE.Mesh(cachedGeo('pv_auto_mir', () => new THREE.BoxGeometry(0.12, 0.08, 0.03)), trimMat);
    mir.position.set(sx * 0.76, 1.32, 0.85);
    autoGroup.add(stalk, mir);
  }

  return { autoGroup, wiper, steeringBar, headlightMesh: hlBulb };
}

/**
 * Procedurally modeled Motorcycle (cruiser/streetfighter silhouette) or Scooter (curvy Vespa/Activa).
 * Includes tubular frame, sculpted ExtrudeGeometry tank/fairing, telescopic forks,
 * finned engine block, helical coil-over shocks, upswept chrome exhaust, handlebars, dials & mirrors.
 */
export function buildProceduralTwoWheeler(
  isScooter: boolean,
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  chromeMat: THREE.Material,
  glassMat: THREE.Material,
  seatMat: THREE.Material,
): {
  bodyGroup: THREE.Group;
  steeringBar: THREE.Object3D;
  headlightMesh: THREE.Mesh;
  taillightMesh: THREE.Mesh;
  exhaustPos: THREE.Vector3;
} {
  const alloyMat = cachedMat('pv_bike_alloy', () => new THREE.MeshStandardMaterial({ color: '#8f98a6', roughness: 0.34, metalness: 0.82 }));
  const darkMetalMat = cachedMat('pv_bike_dark', () => new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.56, metalness: 0.65 }));
  const headBulbMat = new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffebb0', emissiveIntensity: 0.75, roughness: 0.12 });
  const tailBulbMat = new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 0.7, roughness: 0.18 });
  const springMat = cachedMat('pv_shock_red', () => new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.45 }));

  const bodyGroup = new THREE.Group();
  let headlightMesh: THREE.Mesh;
  let taillightMesh: THREE.Mesh;
  const steeringBar = new THREE.Group();

  if (isScooter) {
    // Curvy step-through floorboard & rear cowl (Activa / Vespa silhouette)
    const bodyGeo = cachedGeo('pv_scoot_body', () => {
      const s = new THREE.Shape();
      s.moveTo(-0.82, 0.38);
      s.quadraticCurveTo(-0.92, 0.62, -0.56, 0.74);
      s.lineTo(-0.18, 0.68);
      s.lineTo(-0.1, 0.34);
      s.lineTo(0.46, 0.34);
      s.quadraticCurveTo(0.68, 0.36, 0.72, 0.68);
      s.quadraticCurveTo(0.74, 0.96, 0.58, 1.02);
      s.lineTo(0.42, 0.94);
      s.quadraticCurveTo(0.36, 0.48, 0.28, 0.42);
      s.lineTo(-0.16, 0.42);
      s.lineTo(-0.24, 0.76);
      s.lineTo(-0.78, 0.68);
      s.quadraticCurveTo(-0.9, 0.52, -0.82, 0.38);
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.032,
        bevelSegments: 2,
        curveSegments: 10,
      });
      g.translate(0, 0, -0.21);
      g.rotateY(-Math.PI / 2);
      g.computeVertexNormals();
      return g;
    });
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    bodyGroup.add(shell);

    // Side bulb cowls for classic rounded rear scooter silhouette
    for (const sx of [-0.21, 0.21]) {
      const cowl = new THREE.Mesh(cachedGeo('pv_scoot_cowl', () => new THREE.SphereGeometry(0.18, 12, 10)), bodyMat);
      cowl.scale.set(0.55, 0.85, 1.9);
      cowl.position.set(sx, 0.56, -0.46);
      bodyGroup.add(cowl);
    }

    // Flat rubberized ribbed floorboard deck
    const deck = new THREE.Mesh(cachedGeo('pv_scoot_deck', () => new THREE.BoxGeometry(0.38, 0.04, 0.52)), trimMat);
    deck.position.set(0, 0.43, 0.14);
    bodyGroup.add(deck);

    // Contoured dual seat + rear chrome grab rail
    const seatGeo = cachedGeo('pv_scoot_seat', () => new THREE.CapsuleGeometry(0.16, 0.46, 6, 12));
    const seat = new THREE.Mesh(seatGeo, seatMat);
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(1.05, 1.0, 0.55);
    seat.position.set(0, 0.78, -0.34);
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.75, -0.58),
      new THREE.Vector3(-0.16, 0.84, -0.84),
      new THREE.Vector3(0.16, 0.84, -0.84),
      new THREE.Vector3(0.18, 0.75, -0.58),
    ]);
    const grabRail = new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 12, 0.016, 6, false), chromeMat);
    bodyGroup.add(seat, grabRail);

    // Curved front fender & fork
    const fender = new THREE.Mesh(
      cachedGeo('pv_scoot_fender', () => {
        const g = new THREE.TorusGeometry(0.27, 0.055, 8, 14, Math.PI * 0.9);
        g.rotateY(Math.PI / 2);
        return g;
      }),
      bodyMat,
    );
    fender.position.set(0, 0.25, 0.72);
    fender.rotation.z = 0.05;
    const fork = new THREE.Mesh(cachedGeo('pv_scoot_fork', () => new THREE.CylinderGeometry(0.025, 0.022, 0.58, 8)), alloyMat);
    fork.position.set(0.05, 0.52, 0.64);
    fork.rotation.x = -0.22;
    bodyGroup.add(fender, fork);

    // Steering pod & handlebars with integrated headlight cowl
    steeringBar.position.set(0, 1.03, 0.52);
    const pod = new THREE.Mesh(cachedGeo('pv_scoot_pod', () => new THREE.BoxGeometry(0.32, 0.16, 0.22)), bodyMat);
    const bar = new THREE.Mesh(cachedGeo('pv_scoot_bar', () => new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8)), chromeMat);
    bar.rotation.z = Math.PI / 2;
    steeringBar.add(pod, bar);
    for (const sx of [-1, 1]) {
      const grip = new THREE.Mesh(cachedGeo('pv_grip', () => new THREE.CylinderGeometry(0.025, 0.025, 0.13, 8)), trimMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.x = sx * 0.3;
      const stalk = new THREE.Mesh(cachedGeo('pv_mstalk', () => new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6)), chromeMat);
      stalk.position.set(sx * 0.22, 0.13, -0.02);
      stalk.rotation.z = sx * -0.3;
      const mir = new THREE.Mesh(cachedGeo('pv_mmir', () => new THREE.BoxGeometry(0.11, 0.065, 0.024)), trimMat);
      mir.position.set(sx * 0.26, 0.23, -0.02);
      steeringBar.add(grip, stalk, mir);
    }

    headlightMesh = new THREE.Mesh(cachedGeo('pv_scoot_hl', () => new THREE.CylinderGeometry(0.085, 0.085, 0.06, 14)), headBulbMat);
    headlightMesh.rotation.x = Math.PI / 2;
    headlightMesh.position.set(0, 0.01, 0.12);
    const hlRing = new THREE.Mesh(cachedGeo('pv_scoot_hlring', () => new THREE.TorusGeometry(0.092, 0.014, 6, 16)), chromeMat);
    hlRing.position.set(0, 0.01, 0.13);
    steeringBar.add(headlightMesh, hlRing);
    bodyGroup.add(steeringBar);

    taillightMesh = new THREE.Mesh(cachedGeo('pv_scoot_tl', () => new THREE.BoxGeometry(0.18, 0.08, 0.05)), tailBulbMat);
    taillightMesh.position.set(0, 0.68, -0.87);
    bodyGroup.add(taillightMesh);

    // Side-mounted muffler with chrome heat shield
    const exhaust = new THREE.Mesh(cachedGeo('pv_scoot_ex', () => new THREE.CylinderGeometry(0.055, 0.048, 0.56, 10)), darkMetalMat);
    exhaust.rotation.x = Math.PI / 2 + 0.14;
    exhaust.position.set(0.24, 0.34, -0.58);
    const shield = new THREE.Mesh(cachedGeo('pv_scoot_sh', () => new THREE.BoxGeometry(0.02, 0.08, 0.36)), chromeMat);
    shield.position.set(0.295, 0.35, -0.56);
    shield.rotation.x = 0.14;
    bodyGroup.add(exhaust, shield);

    return {
      bodyGroup,
      steeringBar,
      headlightMesh,
      taillightMesh,
      exhaustPos: new THREE.Vector3(0.24, 0.39, -0.88),
    };
  }

  // =========================================================================
  // MOTORCYCLE (Classic Street / Royal Enfield / Pulsar hybrid silhouette)
  // =========================================================================
  // Double-cradle tubular chassis
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.98, 0.58),
    new THREE.Vector3(0, 0.92, 0.16),
    new THREE.Vector3(0, 0.72, -0.25),
    new THREE.Vector3(0, 0.82, -0.82),
  ]);
  bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 14, 0.026, 7, false), darkMetalMat));

  for (const sx of [-0.11, 0.11]) {
    const cradleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.4, 0.92, 0.54),
      new THREE.Vector3(sx, 0.52, 0.36),
      new THREE.Vector3(sx, 0.34, 0.05),
      new THREE.Vector3(sx, 0.36, -0.24),
    ]);
    bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cradleCurve, 12, 0.02, 6, false), darkMetalMat));

    // Rear swingarm arms
    const swing = new THREE.Mesh(cachedGeo('pv_bike_swing', () => new THREE.BoxGeometry(0.036, 0.055, 0.58)), darkMetalMat);
    swing.position.set(sx * 1.15, 0.35, -0.5);
    bodyGroup.add(swing);

    // Twin coil-over rear shock absorbers with helical spring
    const shockPos = new THREE.Vector3(sx * 1.32, 0.58, -0.66);
    const damper = new THREE.Mesh(cachedGeo('pv_bike_damper', () => new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8)), chromeMat);
    damper.position.copy(shockPos);
    damper.rotation.x = 0.28;
    const spring = new THREE.Mesh(getCoilSpringGeo(0.028, 0.28, 6), springMat);
    spring.position.copy(shockPos);
    spring.rotation.x = 0.28;
    bodyGroup.add(damper, spring);
  }

  // Sculpted teardrop fuel tank (ExtrudeGeometry) + knee pads
  const tankGeo = cachedGeo('pv_bike_tank', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.08, 0.84);
    s.quadraticCurveTo(0.18, 1.14, 0.48, 1.06);
    s.quadraticCurveTo(0.62, 0.96, 0.54, 0.82);
    s.quadraticCurveTo(0.24, 0.78, -0.08, 0.84);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 12,
    });
    g.translate(0, 0, -0.16);
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const tank = new THREE.Mesh(tankGeo, bodyMat);
  tank.castShadow = true;
  tank.receiveShadow = true;
  bodyGroup.add(tank);

  for (const sx of [-0.215, 0.215]) {
    const pad = new THREE.Mesh(cachedGeo('pv_tank_pad', () => new THREE.BoxGeometry(0.025, 0.12, 0.24)), trimMat);
    pad.position.set(sx, 0.92, 0.18);
    bodyGroup.add(pad);
  }

  // Engine block + air-cooled finned cylinder stack + crankcase covers
  const crankcase = new THREE.Mesh(cachedGeo('pv_bike_case', () => new THREE.CylinderGeometry(0.16, 0.16, 0.34, 14)), alloyMat);
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, 0.46, 0.06);
  const cyl = new THREE.Mesh(cachedGeo('pv_bike_cyl', () => new THREE.BoxGeometry(0.22, 0.32, 0.22)), darkMetalMat);
  cyl.position.set(0, 0.68, 0.12);
  cyl.rotation.x = 0.18;
  bodyGroup.add(crankcase, cyl);
  for (let f = 0; f < 6; f++) {
    const fin = new THREE.Mesh(cachedGeo('pv_bike_fin', () => new THREE.BoxGeometry(0.26, 0.015, 0.26)), alloyMat);
    fin.position.set(0, 0.56 + f * 0.045, 0.1 + f * 0.008);
    fin.rotation.x = 0.18;
    bodyGroup.add(fin);
  }

  // Upswept chrome exhaust header & megaphone silencer (TubeGeometry)
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.11, 0.68, 0.24),
    new THREE.Vector3(0.19, 0.42, 0.28),
    new THREE.Vector3(0.22, 0.32, -0.08),
    new THREE.Vector3(0.24, 0.38, -0.45),
    new THREE.Vector3(0.25, 0.46, -0.82),
  ]);
  const exPipe = new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 18, 0.028, 8, false), chromeMat);
  exPipe.castShadow = true;
  const muffler = new THREE.Mesh(cachedGeo('pv_bike_muf', () => new THREE.CylinderGeometry(0.062, 0.044, 0.52, 12)), chromeMat);
  muffler.rotation.x = Math.PI / 2 - 0.19;
  muffler.position.set(0.25, 0.45, -0.78);
  bodyGroup.add(exPipe, muffler);

  // Stepped two-up leather saddle + rear grab rail + curved rear fender
  const riderSeat = new THREE.Mesh(cachedGeo('pv_bike_rseat', () => new THREE.BoxGeometry(0.28, 0.11, 0.42)), seatMat);
  riderSeat.position.set(0, 0.8, -0.22);
  const pillionSeat = new THREE.Mesh(cachedGeo('pv_bike_pseat', () => new THREE.BoxGeometry(0.24, 0.11, 0.34)), seatMat);
  pillionSeat.position.set(0, 0.86, -0.58);
  const rearFender = new THREE.Mesh(
    cachedGeo('pv_bike_rfender', () => {
      const g = new THREE.TorusGeometry(0.37, 0.072, 8, 16, Math.PI * 0.72);
      g.rotateY(Math.PI / 2);
      return g;
    }),
    bodyMat,
  );
  rearFender.position.set(0, 0.34, -0.78);
  rearFender.rotation.x = -0.35;
  bodyGroup.add(riderSeat, pillionSeat, rearFender);

  // Angled twin front telescopic forks + triple tree + front mudguard
  for (const sx of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(cachedGeo('pv_bike_fork', () => new THREE.CylinderGeometry(0.026, 0.022, 0.78, 8)), chromeMat);
    fork.position.set(sx, 0.69, 0.72);
    fork.rotation.x = -0.34;
    const gaiter = new THREE.Mesh(cachedGeo('pv_bike_gaiter', () => new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8)), trimMat);
    gaiter.position.set(sx, 0.64, 0.74);
    gaiter.rotation.x = -0.34;
    bodyGroup.add(fork, gaiter);
  }
  const frontFender = new THREE.Mesh(
    cachedGeo('pv_bike_ffender', () => {
      const g = new THREE.TorusGeometry(0.36, 0.06, 8, 14, Math.PI * 0.68);
      g.rotateY(Math.PI / 2);
      return g;
    }),
    bodyMat,
  );
  frontFender.position.set(0, 0.35, 0.84);
  frontFender.rotation.x = 0.22;
  bodyGroup.add(frontFender);

  // Steering handlebars, analog twin dials, round chrome headlight & turn signals
  steeringBar.position.set(0, 1.07, 0.54);
  const bar = new THREE.Mesh(cachedGeo('pv_bike_hbar', () => new THREE.CylinderGeometry(0.017, 0.017, 0.78, 8)), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.05, 0.02);
  steeringBar.add(bar);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(cachedGeo('pv_grip', () => new THREE.CylinderGeometry(0.025, 0.025, 0.13, 8)), trimMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.34, 0.05, 0.02);
    const lever = new THREE.Mesh(cachedGeo('pv_lever', () => new THREE.BoxGeometry(0.14, 0.015, 0.022)), chromeMat);
    lever.position.set(sx * 0.26, 0.04, 0.07);
    const stalk = new THREE.Mesh(cachedGeo('pv_mstalk', () => new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6)), chromeMat);
    stalk.position.set(sx * 0.26, 0.16, 0.02);
    stalk.rotation.z = sx * -0.35;
    const mir = new THREE.Mesh(cachedGeo('pv_mmir', () => new THREE.BoxGeometry(0.12, 0.07, 0.025)), trimMat);
    mir.position.set(sx * 0.31, 0.26, 0.02);
    const dial = new THREE.Mesh(cachedGeo('pv_dial', () => new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12)), chromeMat);
    dial.position.set(sx * 0.06, 0.08, 0.1);
    dial.rotation.x = 0.75;
    const ind = new THREE.Mesh(
      cachedGeo('pv_bike_ind', () => new THREE.SphereGeometry(0.028, 8, 6)),
      cachedMat('pv_amber_ind', () => new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.3 })),
    );
    ind.position.set(sx * 0.2, -0.05, 0.18);
    steeringBar.add(grip, lever, stalk, mir, dial, ind);
  }

  // Round chrome headlight nacelle & clear glass lens
  const nacelle = new THREE.Mesh(cachedGeo('pv_bike_nac', () => new THREE.CylinderGeometry(0.105, 0.085, 0.15, 16)), darkMetalMat);
  nacelle.rotation.x = Math.PI / 2;
  nacelle.position.set(0, -0.06, 0.22);
  headlightMesh = new THREE.Mesh(cachedGeo('pv_bike_hl', () => new THREE.CylinderGeometry(0.095, 0.095, 0.05, 16)), headBulbMat);
  headlightMesh.rotation.x = Math.PI / 2;
  headlightMesh.position.set(0, -0.06, 0.28);
  const hlLens = new THREE.Mesh(cachedGeo('pv_bike_hllens', () => new THREE.SphereGeometry(0.092, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)), glassMat);
  hlLens.rotation.x = Math.PI / 2;
  hlLens.scale.z = 0.35;
  hlLens.position.set(0, -0.06, 0.295);
  steeringBar.add(nacelle, headlightMesh, hlLens);
  bodyGroup.add(steeringBar);

  // Rear taillight pod
  taillightMesh = new THREE.Mesh(cachedGeo('pv_bike_tl', () => new THREE.BoxGeometry(0.16, 0.065, 0.05)), tailBulbMat);
  taillightMesh.position.set(0, 0.72, -1.04);
  bodyGroup.add(taillightMesh);

  return {
    bodyGroup,
    steeringBar,
    headlightMesh,
    taillightMesh,
    exhaustPos: new THREE.Vector3(0.25, 0.5, -1.05),
  };
}

/**
 * Procedurally sculpted deep-V fiberglass Speedboat for Dal Lake:
 * Swept ExtrudeGeometry hull with flared bow, inlaid teakwood deck, wrap-around tinted windshield,
 * twin sport bucket seats, steering helm, chrome bow rails, outboard motor & spinning brass prop.
 */
export function buildProceduralSpeedboat(
  bodyMat: THREE.Material,
  chromeMat: THREE.Material,
  glassMat: THREE.Material,
  seatMat: THREE.Material,
  woodDeckMat: THREE.Material,
): {
  hullGroup: THREE.Group;
  propeller: THREE.Object3D;
  steeringWheel: THREE.Object3D;
  headlightMesh: THREE.Mesh;
} {
  const hullGroup = new THREE.Group();
  const darkMat = cachedMat('pv_boat_dark', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.35 }));
  const brassMat = cachedMat('pv_boat_brass', () => new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.26, metalness: 0.88 }));

  // Sculpted planform hull extruded vertically with rounded gunwales
  const hullGeo = cachedGeo('pv_boat_hull', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 3.25);
    s.quadraticCurveTo(0.86, 2.0, 1.04, 0.35);
    s.quadraticCurveTo(1.06, -1.5, 0.96, -2.55);
    s.lineTo(-0.96, -2.55);
    s.quadraticCurveTo(-1.06, -1.5, -1.04, 0.35);
    s.quadraticCurveTo(-0.86, 2.0, 0, 3.25);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 14,
    });
    g.rotateX(Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });
  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.position.y = 0.66;
  hull.castShadow = true;
  hull.receiveShadow = true;
  hullGroup.add(hull);

  // Teakwood inlaid bow & cockpit deck surface
  const deckGeo = cachedGeo('pv_boat_deck', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 2.8);
    s.quadraticCurveTo(0.68, 1.75, 0.84, 0.35);
    s.lineTo(0.8, -2.3);
    s.lineTo(-0.8, -2.3);
    s.lineTo(-0.84, 0.35);
    s.quadraticCurveTo(-0.68, 1.75, 0, 2.8);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 12 });
    g.rotateX(Math.PI / 2);
    return g;
  });
  const deck = new THREE.Mesh(deckGeo, woodDeckMat);
  deck.position.y = 0.72;
  hullGroup.add(deck);

  // Wrap-around swept tinted glass windshield with chrome frame
  const wsCenter = new THREE.Mesh(cachedGeo('pv_boat_wsc', () => new THREE.BoxGeometry(1.52, 0.44, 0.05)), glassMat);
  wsCenter.position.set(0, 0.94, 0.66);
  wsCenter.rotation.x = -0.58;
  hullGroup.add(wsCenter);
  for (const sx of [-1, 1]) {
    const wsSide = new THREE.Mesh(cachedGeo('pv_boat_wss', () => new THREE.BoxGeometry(0.05, 0.38, 0.92)), glassMat);
    wsSide.position.set(sx * 0.78, 0.9, 0.14);
    wsSide.rotation.x = -0.18;
    wsSide.rotation.y = sx * 0.14;
    hullGroup.add(wsSide);
  }

  // Chrome bow safety rails (TubeGeometry)
  for (const sx of [-1, 1]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.82, 0.74, 0.82),
      new THREE.Vector3(sx * 0.78, 0.92, 1.25),
      new THREE.Vector3(sx * 0.52, 0.92, 2.15),
      new THREE.Vector3(sx * 0.08, 0.9, 2.9),
    ]);
    hullGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 14, 0.02, 6, false), chromeMat));
  }

  // Sport helm console + twin bucket seats + rear sun pad
  const helm = new THREE.Mesh(cachedGeo('pv_boat_helm', () => new THREE.BoxGeometry(1.42, 0.38, 0.46)), darkMat);
  helm.position.set(0, 0.78, 0.38);
  hullGroup.add(helm);

  const steeringWheel = new THREE.Mesh(cachedGeo('pv_boat_sw', () => new THREE.TorusGeometry(0.16, 0.022, 8, 16)), chromeMat);
  steeringWheel.position.set(-0.36, 0.96, 0.12);
  steeringWheel.rotation.x = 0.45;
  hullGroup.add(steeringWheel);

  for (const sx of [-0.4, 0.4]) {
    const seatBase = new THREE.Mesh(cachedGeo('pv_boat_sb', () => new THREE.BoxGeometry(0.46, 0.16, 0.44)), seatMat);
    seatBase.position.set(sx, 0.76, -0.45);
    const seatBack = new THREE.Mesh(cachedGeo('pv_boat_sbk', () => new THREE.BoxGeometry(0.46, 0.5, 0.12)), seatMat);
    seatBack.position.set(sx, 1.0, -0.66);
    seatBack.rotation.x = -0.18;
    hullGroup.add(seatBase, seatBack);
  }
  const sunPad = new THREE.Mesh(cachedGeo('pv_boat_pad', () => new THREE.BoxGeometry(1.56, 0.18, 0.95)), seatMat);
  sunPad.position.set(0, 0.78, -1.78);
  hullGroup.add(sunPad);

  // Sculpted Outboard Motor + Skeg + Animated Brass Propeller
  const motorCowl = new THREE.Mesh(cachedGeo('pv_boat_cowl', () => new THREE.BoxGeometry(0.38, 0.54, 0.48)), darkMat);
  motorCowl.position.set(0, 0.88, -2.68);
  motorCowl.castShadow = true;
  const motorLeg = new THREE.Mesh(cachedGeo('pv_boat_leg', () => new THREE.BoxGeometry(0.18, 0.62, 0.24)), chromeMat);
  motorLeg.position.set(0, 0.36, -2.74);
  hullGroup.add(motorCowl, motorLeg);

  const propeller = new THREE.Group();
  propeller.position.set(0, 0.08, -2.88);
  const hub = new THREE.Mesh(cachedGeo('pv_prop_hub', () => new THREE.CylinderGeometry(0.055, 0.04, 0.14, 10)), brassMat);
  hub.rotation.x = Math.PI / 2;
  propeller.add(hub);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(cachedGeo('pv_prop_blade', () => new THREE.BoxGeometry(0.09, 0.22, 0.025)), brassMat);
    const a = (b / 3) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0);
    blade.rotation.z = a;
    blade.rotation.y = 0.42;
    propeller.add(blade);
  }
  hullGroup.add(propeller);

  // Bow spotlight / navigation beacon
  const headlightMesh = new THREE.Mesh(
    cachedGeo('pv_boat_hl', () => new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12)),
    new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffebb0', emissiveIntensity: 0.7 }),
  );
  headlightMesh.rotation.x = Math.PI / 2;
  headlightMesh.position.set(0, 0.78, 2.7);
  hullGroup.add(headlightMesh);

  return { hullGroup, propeller, steeringWheel, headlightMesh };
}
