import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import {
  CINEMATIC_TERRAIN_SIZE,
  KUNZER_POS,
  TANGMARG_POS,
  createEarthTextures,
  createKashmirSatelliteTexture,
  highwayCenterZ,
  regionalHeightAt,
  riverCenterZ,
} from '../game/satelliteTextures';

const TOTAL_DURATION = 30.0; // seconds

interface StageInfo {
  id: string;
  label: string;
  start: number;
  end: number;
  subtitle: string;
  coords: string;
}

const STAGES: StageInfo[] = [
  { id: 'earth', label: 'Earth', start: 0, end: 5.2, subtitle: 'Low Earth Orbit · South Asia Approach', coords: '22.00°N · 78.96°E' },
  { id: 'india', label: 'India', start: 5.2, end: 9.8, subtitle: 'Northern India · Himalayan Arc', coords: '31.40°N · 76.20°E' },
  { id: 'jk', label: 'J&K', start: 9.8, end: 14.5, subtitle: 'Jammu & Kashmir · Baramulla District', coords: '34.08°N · 74.55°E' },
  { id: 'kunzer', label: 'Kunzer', start: 14.5, end: 19.6, subtitle: 'Kunzer Village · Agricultural Plains & Bazaar', coords: '34.076°N · 74.716°E' },
  { id: 'tangmarg', label: 'Tangmarg', start: 19.6, end: 24.8, subtitle: 'Tangmarg Town · Pine Gateway to Gulmarg', coords: '34.060°N · 74.424°E' },
  { id: 'finale', label: 'Panorama', start: 24.8, end: 30.0, subtitle: 'Kunzer & Tangmarg · Pir Panjal Himalayan Vista', coords: '34.068°N · 74.570°E' },
];

// Exact 3D point on Three.js SphereGeometry matching equirectangular canvas mapping
function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function createFloatingLabel(title: string, subtitle: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 172;
  const ctx = canvas.getContext('2d')!;

  // Soft translucent dark pill frame with luminous accent stroke
  ctx.save();
  ctx.fillStyle = 'rgba(7, 14, 24, 0.78)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.roundRect(24, 20, 464, 132, 22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Glowing indicator dot
  ctx.save();
  ctx.fillStyle = accentHex;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(68, 72, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Title text
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 52px "Cinzel", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 98, 72);

  // Subtitle text
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 98, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(58, 19.5, 1);
  return sprite;
}

function createLocationBeacon(x: number, z: number, colorHex: string, title: string, subtitle: string): {
  group: THREE.Group;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
  label: THREE.Sprite;
  dispose: () => void;
} {
  const y = regionalHeightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const col = new THREE.Color(colorHex);
  const coreGeo = new THREE.SphereGeometry(2.2, 16, 16);
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 3.2;

  const ringGeo = new THREE.RingGeometry(4.5, 6.2, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 1.6;

  const beamGeo = new THREE.CylinderGeometry(0.45, 2.2, 54, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 27;

  const label = createFloatingLabel(title, subtitle, colorHex);
  label.position.set(0, 62, 0);

  group.add(core, ring, beam, label);

  return {
    group,
    ring,
    beam,
    label,
    dispose: () => {
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      label.material.map?.dispose();
      label.material.dispose();
    },
  };
}

interface SatelliteCinematicProps {
  onClose: () => void;
  onEnterTown?: (locationId: 'kunzer' | 'tangmarg') => void;
}

export function SatelliteCinematic({ onClose, onEnterTown }: SatelliteCinematicProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const timeRef = useRef(0);
  const playingRef = useRef(true);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
      if (e.code === 'Space') {
        e.preventDefault();
        playingRef.current = !playingRef.current;
        setPlaying(playingRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.4, 2400);

    // --- SCENE A: OUTER SPACE & PLANET EARTH ---
    const spaceScene = new THREE.Scene();
    spaceScene.background = new THREE.Color('#02050c');

    // Deep multi-temperature starfield
    const starCount = 2400;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const rad = 260 + Math.random() * 540;
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = rad * Math.cos(phi);
      starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
      const t = Math.random();
      starCol[i * 3] = t > 0.7 ? 1.0 : 0.85;
      starCol[i * 3 + 1] = t > 0.4 ? 0.94 : 0.88;
      starCol[i * 3 + 2] = t < 0.35 ? 1.0 : 0.9;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      sizeAttenuation: true,
    });
    spaceScene.add(new THREE.Points(starGeo, starMat));

    // Earth Globe + Drifting Cloud Sphere + Fresnel Rayleigh Atmosphere Halo
    const EARTH_R = 26;
    const earthTex = createEarthTextures();
    const earthGeo = new THREE.SphereGeometry(EARTH_R, 72, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex.albedo,
      bumpMap: earthTex.bump,
      bumpScale: 0.42,
      roughness: 0.68,
      metalness: 0.08,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    spaceScene.add(earthMesh);

    const cloudGeo = new THREE.SphereGeometry(EARTH_R * 1.012, 64, 40);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: earthTex.clouds,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      roughness: 0.95,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    spaceScene.add(cloudMesh);

    const atmoGeo = new THREE.SphereGeometry(EARTH_R * 1.065, 64, 40);
    const atmoMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float rim = pow(0.66 - dot(normalize(vNormal), normalize(vViewPos)), 3.2);
          rim = clamp(rim, 0.0, 1.0);
          gl_FragColor = vec4(vec3(0.26, 0.62, 1.0) * rim * 1.45, rim * 0.85);
        }
      `,
    });
    spaceScene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Glowing orbital pin right over Jammu & Kashmir (34.07°N, 74.57°E)
    const jkPos = latLonToVec3(34.07, 74.57, EARTH_R * 1.018);
    const jkDir = jkPos.clone().normalize();
    const orbitPinGeo = new THREE.RingGeometry(0.42, 0.62, 32);
    const orbitPinMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const orbitPin = new THREE.Mesh(orbitPinGeo, orbitPinMat);
    orbitPin.position.copy(jkPos);
    orbitPin.lookAt(jkDir.clone().multiplyScalar(EARTH_R * 2));
    spaceScene.add(orbitPin);

    const indiaDir = latLonToVec3(22.5, 78.5, 1).normalize();
    const earthSun = new THREE.DirectionalLight('#fff5e0', 2.8);
    earthSun.position.copy(indiaDir).multiplyScalar(120).add(new THREE.Vector3(-40, 35, 35));
    spaceScene.add(earthSun);
    spaceScene.add(new THREE.AmbientLight('#365278', 0.42));

    // --- SCENE B: ULTRA-DETAILED 3D KASHMIR / BARAMULLA / KUNZER / TANGMARG ---
    const valleyScene = new THREE.Scene();
    const valleyFog = new THREE.FogExp2('#c6dff2', 0.00145);
    valleyScene.fog = valleyFog;
    valleyScene.background = new THREE.Color('#c6dff2');

    // Atmospheric Himalayan Sky Dome
    const skyGeo = new THREE.SphereGeometry(980, 36, 22);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#1964b8') },
        uHorizon: { value: new THREE.Color('#d2e8f8') },
        uSunDir: { value: new THREE.Vector3(0.55, 0.52, -0.42).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float g = pow(max(d.y, 0.0), 0.55);
          vec3 col = mix(uHorizon, uZenith, g);
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.94, 0.8) * pow(sd, 9.0) * 0.25;
          col += vec3(1.0, 0.97, 0.88) * smoothstep(0.996, 0.999, sd) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    valleyScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Dramatic morning golden-blue Himalayan lighting
    const sun = new THREE.DirectionalLight('#fff4d8', 2.45);
    sun.position.set(185, 210, -140);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -260;
    sun.shadow.camera.right = 260;
    sun.shadow.camera.top = 260;
    sun.shadow.camera.bottom = -260;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 700;
    sun.shadow.bias = -0.0005;
    valleyScene.add(sun);
    valleyScene.add(new THREE.HemisphereLight('#b6d9fc', '#385239', 0.95));

    // 3D Terrain Mesh with matching 1024×1024 procedural satellite orthophoto texture
    const satTex = createKashmirSatelliteTexture();
    const terrainGeo = new THREE.PlaneGeometry(
      CINEMATIC_TERRAIN_SIZE,
      CINEMATIC_TERRAIN_SIZE,
      192,
      192,
    );
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const tx = tPos.getX(i);
      const tz = tPos.getZ(i);
      tPos.setY(i, regionalHeightAt(tx, tz));
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: satTex.albedo,
      bumpMap: satTex.bump,
      bumpScale: 0.45,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    valleyScene.add(terrainMesh);

    // Reflective Glacial River Ribbon (Ferozepur Nallah winding past Tangmarg & Kunzer)
    const riverGeo = new THREE.BufferGeometry();
    const rVerts: number[] = [];
    const rIndices: number[] = [];
    const rSteps = 90;
    for (let i = 0; i <= rSteps; i++) {
      const x = -195 + (i / rSteps) * 535;
      const cz = riverCenterZ(x);
      const y = regionalHeightAt(x, cz) + 0.55;
      const hw = 6.5;
      rVerts.push(x, y, cz - hw, x, y, cz + hw);
      if (i < rSteps) {
        const b = i * 2;
        rIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
    riverGeo.setIndex(rIndices);
    riverGeo.computeVertexNormals();
    const riverMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.52, -0.42).normalize() },
      },
      vertexShader: `
        varying vec3 vWp;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWp;
        void main() {
          vec3 V = normalize(cameraPosition - vWp);
          float w = sin(vWp.x * 0.45 + uTime * 2.2) * cos(vWp.z * 0.55 - uTime * 1.6);
          vec3 N = normalize(vec3(w * 0.08, 1.0, w * 0.08));
          vec3 H = normalize(normalize(uSunDir) + V);
          float spec = pow(max(dot(N, H), 0.0), 120.0);
          vec3 col = mix(vec3(0.08, 0.36, 0.46), vec3(0.32, 0.68, 0.78), 0.35 + 0.3 * w);
          col += vec3(1.0, 0.96, 0.85) * spec * 1.4;
          gl_FragColor = vec4(col, 0.86);
        }
      `,
    });
    valleyScene.add(new THREE.Mesh(riverGeo, riverMat));

    // Instanced Kashmiri Village Houses (clustered realistically in Kunzer & Tangmarg!)
    const houseSpots: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number; roof: string }[] = [];
    const roofColors = ['#3b5e54', '#7c4338', '#425b70', '#5e4c3f', '#6b7280', '#4f6c58'];
    const addTownCluster = (cx: number, cz: number, count: number, spread: number, seedBase: number) => {
      let s = seedBase >>> 0;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < count; i++) {
        const ang = rnd() * Math.PI * 2;
        const rad = 8 + Math.pow(rnd(), 0.78) * spread;
        const hx = cx + Math.cos(ang) * rad;
        const hz = cz + Math.sin(ang) * rad;
        // Keep river & highway center clear
        if (Math.abs(hz - riverCenterZ(hx)) < 13) continue;
        if (Math.abs(hz - highwayCenterZ(hx)) < 7.5) continue;
        houseSpots.push({
          x: hx,
          z: hz,
          sx: 3.4 + rnd() * 2.8,
          sy: 2.8 + rnd() * 1.8,
          sz: 2.8 + rnd() * 2.4,
          yaw: rnd() * Math.PI,
          roof: roofColors[Math.floor(rnd() * roofColors.length)],
        });
      }
    };
    addTownCluster(KUNZER_POS[0], KUNZER_POS[1], 115, 58, 4123);
    addTownCluster(TANGMARG_POS[0], TANGMARG_POS[1], 95, 50, 9917);

    const wallGeo = new THREE.BoxGeometry(1, 1, 1);
    wallGeo.translate(0, 0.5, 0);
    const wallMat = new THREE.MeshStandardMaterial({ color: '#ddd4c4', roughness: 0.85 });
    const roofGeo = new THREE.ConeGeometry(0.76, 0.72, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 1.32, 0);
    const roofMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });

    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, houseSpots.length);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, houseSpots.length);
    wallInst.castShadow = !isSoftwareGl;
    wallInst.receiveShadow = true;
    roofInst.castShadow = !isSoftwareGl;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    houseSpots.forEach((hs, idx) => {
      const hy = regionalHeightAt(hs.x, hs.z);
      dummy.position.set(hs.x, hy - 0.15, hs.z);
      dummy.rotation.set(0, hs.yaw, 0);
      dummy.scale.set(hs.sx, hs.sy, hs.sz);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);
      roofInst.setMatrixAt(idx, dummy.matrix);
      tint.set(hs.roof);
      roofInst.setColorAt(idx, tint);
    });
    if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
    valleyScene.add(wallInst, roofInst);

    // Instanced Himalayan Deodar Pines & Valley Orchards (850 trees)
    const pineSpots: { x: number; z: number; s: number }[] = [];
    let ts = 202607;
    const trng = () => {
      ts = (ts * 1664525 + 1013904223) >>> 0;
      return ts / 4294967296;
    };
    for (let i = 0; i < 850; i++) {
      const tx = (trng() - 0.5) * 620;
      const tz = (trng() - 0.5) * 620;
      const ty = regionalHeightAt(tx, tz);
      if (ty > 56 || ty < 2.6) continue;
      if (Math.abs(tz - riverCenterZ(tx)) < 11) continue;
      if (Math.abs(tz - highwayCenterZ(tx)) < 6.5) continue;
      if (Math.hypot(tx - KUNZER_POS[0], tz - KUNZER_POS[1]) < 24 && trng() > 0.25) continue;
      // Richer density around Tangmarg pine ridges!
      const nearTang = Math.hypot(tx - TANGMARG_POS[0], tz - TANGMARG_POS[1]) < 95;
      if (!nearTang && ty < 12 && trng() > 0.42) continue;
      pineSpots.push({ x: tx, z: tz, s: 0.72 + trng() * 0.95 });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4, 6);
    trunkGeo.translate(0, 2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c3424', roughness: 0.92 });
    const coneGeo = new THREE.ConeGeometry(2.8, 8.2, 7);
    coneGeo.translate(0, 6.2, 0);
    const coneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pineSpots.length);
    const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, pineSpots.length);
    coneInst.castShadow = !isSoftwareGl;
    pineSpots.forEach((p, idx) => {
      const py = regionalHeightAt(p.x, p.z);
      dummy.position.set(p.x, py - 0.25, p.z);
      dummy.rotation.set(0, trng() * Math.PI * 2, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      coneInst.setMatrixAt(idx, dummy.matrix);
      tint.setRGB(0.11 + trng() * 0.08, 0.31 + trng() * 0.14, 0.14 + trng() * 0.06);
      coneInst.setColorAt(idx, tint);
    });
    if (coneInst.instanceColor) coneInst.instanceColor.needsUpdate = true;
    valleyScene.add(trunkInst, coneInst);

    // Subtle drifting high-altitude cloud wisps framing the Himalayan valley
    const wispGeo = new THREE.PlaneGeometry(140, 68);
    wispGeo.rotateX(-Math.PI / 2);
    const wispTexC = document.createElement('canvas');
    wispTexC.width = 256;
    wispTexC.height = 128;
    const wCtx = wispTexC.getContext('2d')!;
    const wg = wCtx.createRadialGradient(128, 64, 12, 128, 64, 96);
    wg.addColorStop(0, 'rgba(255,255,255,0.42)');
    wg.addColorStop(1, 'rgba(255,255,255,0)');
    wCtx.fillStyle = wg;
    wCtx.fillRect(0, 0, 256, 128);
    const wispTex = new THREE.CanvasTexture(wispTexC);
    const wispMat = new THREE.MeshBasicMaterial({ map: wispTex, transparent: true, opacity: 0.55, depthWrite: false });
    const wisps: THREE.Mesh[] = [];
    [
      [-160, 118, -110],
      [-95, 132, 140],
      [60, 142, -165],
      [185, 124, 150],
    ].forEach(([wx, wy, wz]) => {
      const m = new THREE.Mesh(wispGeo, wispMat);
      m.position.set(wx, wy, wz);
      valleyScene.add(m);
      wisps.push(m);
    });

    // Glowing Location Markers & 3D Floating Text Labels for KUNZER & TANGMARG
    const kunzerBeacon = createLocationBeacon(
      KUNZER_POS[0],
      KUNZER_POS[1],
      '#34d399',
      'KUNZER',
      'Baramulla · Jammu & Kashmir',
    );
    const tangmargBeacon = createLocationBeacon(
      TANGMARG_POS[0],
      TANGMARG_POS[1],
      '#fbbf24',
      'TANGMARG',
      'Gateway to Gulmarg · J&K',
    );
    valleyScene.add(kunzerBeacon.group, tangmargBeacon.group);

    // Camera transition state
    const camPos = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const tmpV = new THREE.Vector3();

    let lastFrame = performance.now();
    let frameId = 0;
    let uiTimer = 0;
    let disposed = false;

    const handleResize = () => {
      if (disposed) return;
      const nw = Math.max(1, el.clientWidth);
      const nh = Math.max(1, el.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    // Cloud flash overlay alpha for seamless Earth->Valley orbital entry
    const renderAtTime = (t: number, dt: number) => {
      // Stage lookup
      let sIdx = STAGES.length - 1;
      for (let i = 0; i < STAGES.length; i++) {
        if (t < STAGES[i].end) {
          sIdx = i;
          break;
        }
      }

      // Spin Earth clouds subtly & pulse Jammu & Kashmir beacon
      cloudMesh.rotation.y += dt * 0.015;
      const pulse = 1 + Math.sin(t * 5.2) * 0.28;
      orbitPin.scale.setScalar(pulse);

      // Pulse valley markers & drift wisps
      riverMat.uniforms.uTime.value = t;
      kunzerBeacon.ring.scale.setScalar(1 + Math.sin(t * 3.4) * 0.25);
      tangmargBeacon.ring.scale.setScalar(1 + Math.sin(t * 3.4 + 1.4) * 0.25);
      for (let i = 0; i < wisps.length; i++) {
        wisps[i].position.x += dt * (2.2 + i * 0.4);
        if (wisps[i].position.x > 340) wisps[i].position.x = -340;
      }

      // Decide active scene & smooth crossfade feel
      if (t < 9.8) {
        // SPACE ORBIT -> DIVE TOWARD INDIA & JAMMU & KASHMIR
        const u1 = easeInOutCubic(Math.min(1, t / 5.2));
        const u2 = easeInOutCubic(Math.max(0, (t - 5.2) / 4.6));

        const startDir = latLonToVec3(12, 54, 1).normalize();
        const midDir = latLonToVec3(23, 78, 1).normalize();
        const endDir = jkDir;

        if (t < 5.2) {
          tmpV.copy(startDir).lerp(midDir, u1).normalize();
          const dist = THREE.MathUtils.lerp(94, 58, u1);
          camPos.copy(tmpV).multiplyScalar(dist);
          camTarget.set(0, 0, 0);
        } else {
          tmpV.copy(midDir).lerp(endDir, u2).normalize();
          const dist = THREE.MathUtils.lerp(58, 31.8, u2);
          camPos.copy(tmpV).multiplyScalar(dist);
          camTarget.copy(jkPos).multiplyScalar(0.95);
        }

        camera.position.copy(camPos);
        camera.lookAt(camTarget);
        renderer.render(spaceScene, camera);
      } else {
        // REGIONAL HIMALAYAN VALLEY CINEMATIC
        if (t < 14.5) {
          // Stage 3: High orbital descent into Baramulla District
          const u = easeInOutCubic((t - 9.8) / 4.7);
          camPos.set(
            THREE.MathUtils.lerp(240, 185, u),
            THREE.MathUtils.lerp(340, 138, u),
            THREE.MathUtils.lerp(290, 142, u),
          );
          camTarget.set(
            THREE.MathUtils.lerp(18, KUNZER_POS[0] * 0.65, u),
            THREE.MathUtils.lerp(18, 12, u),
            THREE.MathUtils.lerp(0, KUNZER_POS[1] * 0.65, u),
          );
        } else if (t < 19.6) {
          // Stage 4: Smooth aerial orbit around KUNZER village & farmland
          const u = (t - 14.5) / 5.1;
          const ang = -0.35 + u * Math.PI * 1.15;
          const rad = THREE.MathUtils.lerp(116, 86, easeInOutCubic(u));
          camPos.set(
            KUNZER_POS[0] + Math.cos(ang) * rad,
            THREE.MathUtils.lerp(72, 42, Math.sin(u * Math.PI * 0.5)),
            KUNZER_POS[1] + Math.sin(ang) * rad,
          );
          camTarget.set(KUNZER_POS[0], 11, KUNZER_POS[1]);
        } else if (t < 24.8) {
          // Stage 5: Low-altitude drone flyover along Srinagar–Kunzer–Tangmarg Highway into Tangmarg!
          const u = easeInOutCubic((t - 19.6) / 5.2);
          const x = THREE.MathUtils.lerp(KUNZER_POS[0] - 8, TANGMARG_POS[0] - 58, u);
          const z = THREE.MathUtils.lerp(KUNZER_POS[1] + 54, TANGMARG_POS[1] + 74, u);
          const ground = regionalHeightAt(x, z);
          camPos.set(x, Math.max(ground + 24, THREE.MathUtils.lerp(48, 56, u)), z);
          camTarget.set(
            THREE.MathUtils.lerp(KUNZER_POS[0] - 42, TANGMARG_POS[0], Math.min(1, u * 1.25)),
            THREE.MathUtils.lerp(14, 24, u),
            THREE.MathUtils.lerp(KUNZER_POS[1], TANGMARG_POS[1], Math.min(1, u * 1.25)),
          );
        } else {
          // Stage 6: Wide sweeping aerial finale framing both Kunzer & Tangmarg + Pir Panjal peaks!
          const u = easeInOutCubic((t - 24.8) / 5.2);
          camPos.set(
            THREE.MathUtils.lerp(18, 178, u),
            THREE.MathUtils.lerp(68, 146, u),
            THREE.MathUtils.lerp(122, 232, u),
          );
          camTarget.set(
            THREE.MathUtils.lerp(-18, -6, u),
            THREE.MathUtils.lerp(20, 24, u),
            THREE.MathUtils.lerp(-12, -8, u),
          );
        }

        // Dynamic scale for crisp readability of 3D labels at any altitude
        const kDist = camera.position.distanceTo(kunzerBeacon.group.position);
        const tDist = camera.position.distanceTo(tangmargBeacon.group.position);
        kunzerBeacon.label.scale.set(kDist * 0.24, kDist * 0.081, 1);
        tangmargBeacon.label.scale.set(tDist * 0.24, tDist * 0.081, 1);

        camera.position.copy(camPos);
        camera.lookAt(camTarget);
        renderer.render(valleyScene, camera);
      }

      uiTimer += dt;
      if (uiTimer >= 0.08) {
        uiTimer = 0;
        setProgress(t / TOTAL_DURATION);
        setStageIdx(sIdx);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;

      if (playingRef.current) {
        timeRef.current += dt;
        if (timeRef.current >= TOTAL_DURATION) {
          timeRef.current = TOTAL_DURATION;
          playingRef.current = false;
          setPlaying(false);
        }
      }

      renderAtTime(timeRef.current, dt);
      frameId = requestAnimationFrame(tick);
    };

    renderAtTime(0, 0.016);
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      earthTex.dispose();
      satTex.dispose();
      wispTex.dispose();
      kunzerBeacon.dispose();
      tangmargBeacon.dispose();
      starGeo.dispose();
      starMat.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      orbitPinGeo.dispose();
      orbitPinMat.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      riverGeo.dispose();
      riverMat.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      roofGeo.dispose();
      roofMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      coneGeo.dispose();
      coneMat.dispose();
      wispGeo.dispose();
      wispMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, []);

  const currentStage = STAGES[stageIdx] ?? STAGES[0];
  const togglePlay = () => {
    if (timeRef.current >= TOTAL_DURATION) {
      timeRef.current = 0;
      playingRef.current = true;
      setPlaying(true);
      return;
    }
    playingRef.current = !playingRef.current;
    setPlaying(playingRef.current);
  };

  const restart = () => {
    timeRef.current = 0;
    playingRef.current = true;
    setPlaying(true);
    setProgress(0);
    setStageIdx(0);
  };

  const jumpTo = (sec: number) => {
    timeRef.current = Math.max(0, Math.min(TOTAL_DURATION, sec));
    setProgress(timeRef.current / TOTAL_DURATION);
  };

  // Subtle white cloud veil fade right at the Earth -> Baramulla orbital entry transition (9.1s - 10.6s)
  const tSec = progress * TOTAL_DURATION;
  const cloudFlash = tSec > 8.9 && tSec < 10.7 ? Math.sin(((tSec - 8.9) / 1.8) * Math.PI) * 0.92 : 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#02050c] text-white">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Orbital Cloud Entry Transition Veil */}
      {cloudFlash > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-100 via-sky-50 to-white"
          style={{ opacity: cloudFlash }}
        />
      )}

      {/* Top Bar: Region Caption & Close */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between bg-gradient-to-b from-[#040912]/80 to-transparent p-5 sm:p-7">
        <div>
          <div className="font-mono-num text-[11px] font-semibold tracking-[0.22em] text-amber-300/95">
            {currentStage.coords}
          </div>
          <h2 className="mt-0.5 font-display text-2xl font-bold tracking-wide text-white drop-shadow sm:text-4xl">
            {currentStage.label === 'J&K'
              ? 'Jammu & Kashmir'
              : currentStage.label === 'Panorama'
                ? 'Kunzer & Tangmarg'
                : currentStage.label}
          </h2>
          <p className="mt-0.5 text-xs text-slate-200/90 sm:text-sm">{currentStage.subtitle}</p>
        </div>

        <button
          onClick={onClose}
          className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0b1117]/92 px-3 py-2 text-xs font-semibold text-white transition hover:border-amber-400 hover:bg-amber-600"
          aria-label="Close satellite cinematic"
        >
          <X className="h-4 w-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </div>

      {/* Bottom Cinematic Playback Bar */}
      <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#040912]/92 via-[#040912]/60 to-transparent px-4 pt-8 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-3">
          {/* Interactive Stage Markers */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {STAGES.map((st, idx) => (
                <button
                  key={st.id}
                  onClick={() => jumpTo(st.start + 0.05)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    idx === stageIdx
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {onEnterTown && tSec >= 14.5 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onEnterTown('kunzer')}
                  className="rounded-md border border-emerald-400/60 bg-emerald-950/85 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-600"
                >
                  Visit Kunzer
                </button>
                <button
                  onClick={() => onEnterTown('tangmarg')}
                  className="rounded-md border border-amber-400/60 bg-amber-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-600"
                >
                  Visit Tangmarg
                </button>
              </div>
            )}
          </div>

          {/* Scrubber + Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow transition hover:bg-amber-400"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <button
              onClick={restart}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
              aria-label="Restart animation"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <input
              type="range"
              min={0}
              max={TOTAL_DURATION}
              step={0.05}
              value={tSec}
              onChange={(e) => jumpTo(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/25 accent-amber-400"
              aria-label="Cinematic timeline"
            />

            <span className="font-mono-num w-14 shrink-0 text-right text-xs text-slate-200">
              {Math.floor(tSec)}s / {TOTAL_DURATION}s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
