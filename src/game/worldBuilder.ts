import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INTERACTABLE_ZONES, MISSIONS, WATER_LEVEL, type GraphicsQuality, type SeasonKind } from './types';
import {
  ROAD_SEGMENTS,
  closestRoadSurface,
  dalLakeMask,
  fbm,
  groundHeightAt,
  isOnCharChinarIsland,
  seededRandom,
  type ColliderBox,
} from './worldMath';
import type { ProceduralTextureSet } from './textures';
import {
  createAlpineChalet,
  createGhantaGhar,
  createHazratbalShrine,
  createHouseboat,
  createKashmiriHouse,
  createMarketStall,
  createMughalPavilion,
} from './models';
import { createGulmargGondolaSystem, type GondolaSystem } from './gondolaSystem';
import { createKashmirPoliceAndCivicSystem, type PoliceSystem } from './policeSystem';
import { createKashmirInteriorsSystem, type InteriorsSystem } from './interiorsSystem';
import { createKashmirCivicWorldSystem, type CivicWorldSystem } from './civicWorldSystem';
import { createNawgamRailwaySystem, type RailwaySystem } from './railwaySystem';
import { createKashmirNewsReporterSystem, type NewsReporterSystem } from './newsReporterSystem';
import { buildKunzerTown, type KunzerTownSystem } from './kunzerTown';

export interface WorldRefs {
  colliders: ColliderBox[];
  waterMat: THREE.ShaderMaterial;
  skyMat: THREE.ShaderMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  wallNightMat: THREE.MeshStandardMaterial;
  houseboatWindowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  zoneBeacons: { id: string; mesh: THREE.Mesh; baseColor: THREE.Color; kind: string }[];
  missionBeacons: { id: string; mesh: THREE.Mesh }[];
  objectiveBeacon: THREE.Group;
  gpsBeacon: THREE.Group;
  snowPoints: THREE.Points;
  rainPoints: THREE.LineSegments;
  snowGeo: THREE.BufferGeometry;
  rainGeo: THREE.BufferGeometry;
  eagles: THREE.Group[];
  horses: { group: THREE.Group; legs: THREE.Object3D[]; homeX: number; homeZ: number; phase: number }[];
  landmarkLights: THREE.PointLight[];
  gondola: GondolaSystem;
  policeSystem: PoliceSystem;
  interiors: InteriorsSystem;
  civicWorld: CivicWorldSystem;
  railway: RailwaySystem;
  newsSystem: NewsReporterSystem;
  kunzerTown: KunzerTownSystem;
  applySeason: (season: SeasonKind) => void;
  setSurfaceWetness: (wetness: number, rainStrength: number, windTime: number) => void;
  streamWorld: (px: number, pz: number, renderDistance: number, quality: GraphicsQuality) => void;
  updateGhantaGharClock: (timeOfDay: number, elapsed: number) => void;
}

export function buildKashmirWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
): WorldRefs {
  const colliders: ColliderBox[] = [];
  const rng = seededRandom(20261226);

  // 1. Custom GLSL Sky Dome (Rayleigh/Mie scatter glow, layered drifting clouds, moon halo, stars)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uZenith: { value: new THREE.Color('#1f5aa0') },
      uHorizon: { value: new THREE.Color('#cfe4f5') },
      uSunColor: { value: new THREE.Color('#fff5d6') },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
      uCloudCover: { value: 0.36 },
      uOvercast: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uTime;
      uniform float uCloudCover;
      uniform float uOvercast;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmCloud(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise2(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      float starHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = max(dir.y, 0.0);
        float grad = pow(elev, 0.52);
        vec3 col = mix(uHorizon, uZenith, grad);

        vec3 sDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sDir), 0.0);
        float sunVis = (1.0 - uOvercast * 0.78);
        // Atmospheric Mie scatter & sharp solar disc
        col += uSunColor * pow(sunDot, 10.0) * 0.11 * (1.0 - uNightFactor * 0.8) * sunVis;
        col += uSunColor * pow(sunDot, 64.0) * 0.22 * (1.0 - uNightFactor * 0.85) * sunVis;
        col += uSunColor * smoothstep(0.9974, 0.9993, sunDot) * 1.25 * (1.0 - uNightFactor * 0.95) * sunVis;

        // Moon with soft atmospheric halo
        float moonDot = max(dot(dir, -sDir), 0.0);
        col += vec3(0.45, 0.58, 0.85) * pow(moonDot, 18.0) * 0.3 * uNightFactor * (1.0 - uOvercast * 0.65);
        col += vec3(0.85, 0.91, 1.0) * smoothstep(0.9974, 0.9992, moonDot) * 1.2 * uNightFactor * (1.0 - uOvercast * 0.75);

        // Crisp Himalayan night stars
        if (uNightFactor > 0.05 && uOvercast < 0.7 && dir.y > 0.04) {
          vec3 grid = floor(dir * 270.0);
          float h = starHash(grid);
          if (h > 0.9938) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + h * 180.0);
            col += vec3(0.94, 0.96, 1.0) * twinkle * uNightFactor * (1.0 - uOvercast) * smoothstep(0.04, 0.25, dir.y);
          }
        }

        // Volumetric-feel dual-layer clouds (cirrus veil + sculpted cumulus with sunlit silver lining)
        if (dir.y > 0.04) {
          vec2 uvHigh = dir.xz / (dir.y + 0.28) * 1.05 + vec2(uTime * 0.004, uTime * 0.002);
          float cirrus = fbmCloud(uvHigh * vec2(1.4, 2.3));
          float cirrusMask = smoothstep(0.56 - uCloudCover * 0.14, 0.82, cirrus) * smoothstep(0.04, 0.22, dir.y);
          vec3 cirrusCol = mix(uHorizon * 1.06, vec3(0.96, 0.96, 0.98), 0.5) * (1.0 - uNightFactor * 0.78);
          col = mix(col, cirrusCol, cirrusMask * 0.26 * (1.0 - uOvercast * 0.35));

          vec2 cUv = dir.xz / (dir.y + 0.2) * 1.55 + vec2(uTime * 0.011, uTime * 0.006);
          float cVal = fbmCloud(cUv);
          float cBase = mix(0.54, 0.34, clamp(uCloudCover + uOvercast * 0.5, 0.0, 1.0));
          float cMask = smoothstep(cBase, cBase + 0.26, cVal) * smoothstep(0.05, 0.25, dir.y);
          float cHeight = smoothstep(cBase, cBase + 0.34, cVal);

          vec3 stormBase = mix(vec3(0.32, 0.37, 0.44), vec3(0.11, 0.14, 0.2), uNightFactor);
          vec3 clearBase = mix(uHorizon * 0.78, vec3(0.14, 0.19, 0.28), uNightFactor);
          vec3 cloudDark = mix(clearBase, stormBase, uOvercast);

          vec3 litClear = mix(vec3(0.98, 0.98, 0.99), uSunColor, 0.36) * (1.0 - uNightFactor * 0.74);
          vec3 cloudLit = mix(litClear, vec3(0.52, 0.58, 0.66) * (1.0 - uNightFactor * 0.65), uOvercast);

          float silver = pow(sunDot, 5.0) * (1.0 - cHeight * 0.55) * (1.0 - uNightFactor * 0.85) * (1.0 - uOvercast * 0.5);
          float litTerm = clamp(0.35 + 0.45 * cHeight + 0.35 * smoothstep(0.05, 0.85, sunDot), 0.0, 1.0);
          vec3 cloudCol = mix(cloudDark, cloudLit, litTerm) + uSunColor * silver * 0.55;
          col = mix(col, cloudCol, cMask * mix(0.62, 0.88, uOvercast));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1180, 40, 24), skyMat);
  scene.add(skyDome);

  // 2. Balanced Outdoor Lighting Rig (Warm Sun + Cool Sky Hemisphere + Rim Fill)
  const sunLight = new THREE.DirectionalLight('#fff4d8', 1.55);
  sunLight.position.set(160, 210, 110);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 680;
  const sBound = 175;
  sunLight.shadow.camera.left = -sBound;
  sunLight.shadow.camera.right = sBound;
  sunLight.shadow.camera.top = sBound;
  sunLight.shadow.camera.bottom = -sBound;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.radius = 3.2;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight('#99c7f5', '#2f402d', 0.55);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight('#8bb8eb', 0.18);
  fillLight.position.set(-180, 90, -140);
  scene.add(fillLight);

  // Warm monument accent point lights (auto-brighten at night)
  const landmarkLights: THREE.PointLight[] = [];
  [
    [-32, 8.5, 86, '#ffd285'], // Dal Gate archway
    [-150, 15, 108, '#ffda9e'], // Ghanta Ghar plaza
    [-24, 10, -172, '#fff0c7'], // Hazratbal Shrine
    [-248, 12.5, -116, '#ffd996'], // Kunzer Bazaar arch
    [-290, 18.5, -168, '#ffe2ad'], // Tangmarg Gateway stand
    [-95, 11, 286, '#ffe59f'], // Nawgam Railway Station concourse & forecourt
    [-95, 9, 305, '#fff3c4'], // Nawgam Platform 1 canopy glow
  ].forEach(([lx, ly, lz, hex]) => {
    const pt = new THREE.PointLight(hex as string, 0, 58, 1.5);
    pt.position.set(lx as number, ly as number, lz as number);
    scene.add(pt);
    landmarkLights.push(pt);
  });

  // 3. High-Resolution Kashmir Terrain Mesh (slope-splatted snow, granite, meadow & bump micro-detail)
  const terrainSize = 1320;
  const terrainSegs = 216;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  // Precompute static per-vertex noise/road flags for instant season recoloring
  const vNoise = new Float32Array(posAttr.count);
  const vRoad = new Uint8Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    vNoise[i] = fbm(x * 0.025 + 3.1, z * 0.025 - 1.7, 3);
    const roadInfo = closestRoadSurface(x, z);
    vRoad[i] = roadInfo.dist < roadInfo.segment.width * 0.5 + 3.2 ? 1 : 0;
  }

  const paintTerrainForSeason = (season: SeasonKind) => {
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = posAttr.getY(i);
      const ny = normAttr.getY(i);
      const n = vNoise[i];
      const isNearRoad = vRoad[i] === 1;

      if (y < -0.1) {
        cTmp.setRGB(0.14, 0.27, 0.26);
      } else if (y < 1.15) {
        if (season === 'summer') cTmp.setRGB(0.52 + n * 0.07, 0.49 + n * 0.06, 0.37 + n * 0.05);
        else if (season === 'winter') cTmp.setRGB(0.62 + n * 0.08, 0.66 + n * 0.07, 0.7 + n * 0.06);
        else cTmp.setRGB(0.45 + n * 0.08, 0.43 + n * 0.07, 0.35 + n * 0.05);
      } else if (isNearRoad) {
        cTmp.setRGB(season === 'winter' ? 0.56 : 0.36, season === 'winter' ? 0.58 : 0.35, season === 'winter' ? 0.6 : 0.29);
      } else if (season === 'spring') {
        if (y > 50) {
          const altSnow = THREE.MathUtils.smoothstep(y, 50, 74);
          const slopeSnow = THREE.MathUtils.smoothstep(ny, 0.6, 0.85);
          const blend = Math.min(1, altSnow * (0.4 + 0.6 * slopeSnow));
          cTmp.setRGB(
            THREE.MathUtils.lerp(0.32 + n * 0.08, 0.96, blend),
            THREE.MathUtils.lerp(0.38 + n * 0.08, 0.97, blend),
            THREE.MathUtils.lerp(0.34 + n * 0.08, 1.0, blend),
          );
        } else if (y > 26) {
          cTmp.setRGB(0.28 + n * 0.1, 0.42 + n * 0.1, 0.24 + n * 0.06);
        } else {
          // Fresh tulip-season spring meadow greens
          cTmp.setRGB(0.22 + n * 0.13, 0.56 + n * 0.15, 0.18 + n * 0.08);
        }
      } else if (season === 'summer') {
        if (y > 54) {
          // Distant glacier snow caps only on highest Himalayan summits
          const altSnow = THREE.MathUtils.smoothstep(y, 54, 78);
          const slopeSnow = THREE.MathUtils.smoothstep(ny, 0.62, 0.86);
          const blend = Math.min(1, altSnow * (0.4 + 0.6 * slopeSnow));
          cTmp.setRGB(
            THREE.MathUtils.lerp(0.32 + n * 0.08, 0.94, blend),
            THREE.MathUtils.lerp(0.34 + n * 0.08, 0.96, blend),
            THREE.MathUtils.lerp(0.36 + n * 0.08, 1.0, blend),
          );
        } else if (y > 28) {
          cTmp.setRGB(0.31 + n * 0.1, 0.37 + n * 0.09, 0.28 + n * 0.06);
        } else if (y > 11) {
          // Lush summer alpine meadows (including Gulmarg!)
          cTmp.setRGB(0.19 + n * 0.14, 0.49 + n * 0.15, 0.16 + n * 0.06);
        } else {
          // Sun-drenched emerald Kashmir valley floor & Kunzer terraces
          cTmp.setRGB(0.2 + n * 0.14, 0.47 + n * 0.15, 0.14 + n * 0.06);
        }
      } else if (season === 'winter') {
        if (y > 2.4) {
          const snow = Math.min(1, THREE.MathUtils.smoothstep(y, 2.2, 8.0) * (ny > 0.66 ? 1 : 0.48) + (n - 0.3) * 0.22);
          cTmp.setRGB(
            THREE.MathUtils.lerp(0.34 + n * 0.08, 0.91, snow),
            THREE.MathUtils.lerp(0.37 + n * 0.08, 0.94, snow),
            THREE.MathUtils.lerp(0.41 + n * 0.08, 0.99, snow),
          );
        } else {
          cTmp.setRGB(0.62 + n * 0.12, 0.67 + n * 0.11, 0.72 + n * 0.1);
        }
      } else {
        // Classic autumn palette
        if (x < -235 && z < -125 && y > 10) {
          const snowMix = Math.min(1, ((y - 9.5) / 9 + n * 0.35) * (ny > 0.72 ? 1 : 0.45));
          cTmp.setRGB(
            THREE.MathUtils.lerp(0.28, 0.92, snowMix),
            THREE.MathUtils.lerp(0.39, 0.95, snowMix),
            THREE.MathUtils.lerp(0.26, 0.99, snowMix),
          );
        } else if (y > 42) {
          const altSnow = THREE.MathUtils.smoothstep(y, 40, 68);
          const slopeSnow = THREE.MathUtils.smoothstep(ny, 0.58, 0.84);
          const blend = Math.min(1, altSnow * (0.38 + 0.62 * slopeSnow) + (n - 0.4) * 0.22);
          cTmp.setRGB(
            THREE.MathUtils.lerp(0.28 + n * 0.08, 0.95, blend),
            THREE.MathUtils.lerp(0.3 + n * 0.08, 0.97, blend),
            THREE.MathUtils.lerp(0.33 + n * 0.08, 1.0, blend),
          );
        } else if (y > 22) {
          cTmp.setRGB(0.34 + n * 0.12, 0.35 + n * 0.1, 0.33 + n * 0.08);
        } else if (y > 13) {
          cTmp.setRGB(0.24 + n * 0.13, 0.39 + n * 0.11, 0.21 + n * 0.05);
        } else {
          cTmp.setRGB(0.21 + n * 0.13, 0.36 + n * 0.12, 0.17 + n * 0.06);
        }
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    const existing = terrainGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (existing) existing.needsUpdate = true;
    else terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  };
  paintTerrainForSeason('summer');

  const terrainWetnessUniform = { value: 0.0 };
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: textures.terrainDetail,
    bumpScale: 0.38,
    roughness: 0.95,
    metalness: 0.0,
  });
  terrainMat.customProgramCacheKey = () => 'kashmir-terrain-pbr-v1';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = terrainWetnessUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float micro = sin(vTerrainWorldPos.x * 0.45) * cos(vTerrainWorldPos.z * 0.45) * 0.5
                      + sin(vTerrainWorldPos.x * 1.6 - vTerrainWorldPos.z * 1.4) * 0.25;
          float slopeRock = 1.0 - smoothstep(0.62, 0.84, vTerrainWorldNorm.y);
          float strata = sin(vTerrainWorldPos.y * 1.85 + micro * 2.1) * 0.08;
          vec3 graniteCol = vec3(0.35, 0.36, 0.38) + vec3(strata);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + micro * 0.09), graniteCol, slopeRock * 0.65);
          // Damp lakeside shore band
          float shore = 1.0 - smoothstep(${WATER_LEVEL.toFixed(2)} - 0.1, ${(WATER_LEVEL + 1.05).toFixed(2)}, vTerrainWorldPos.y);
          diffuseColor.rgb *= mix(1.0, 0.68, shore * 0.75);
          // Rain-soaked terrain darkening
          diffuseColor.rgb *= mix(1.0, 0.76, uWetness * (1.0 - slopeRock * 0.3));
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.34, uWetness * 0.62);`,
      );
  };
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 4. Dal Lake High-Fidelity Reflective Water Shader (multi-octave ripples, raindrop splash rings, peak reflection)
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uRainStrength: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uSkyZenith: { value: new THREE.Color('#1f5aa0') },
      uSkyHorizon: { value: new THREE.Color('#cfe4f5') },
      uSunColor: { value: new THREE.Color('#fff5d6') },
      uDeepColor: { value: new THREE.Color('#09323d') },
      uShallowColor: { value: new THREE.Color('#1c6f70') },
      uFogColor: { value: new THREE.Color('#cfe4f5') },
      uFogDensity: { value: 0.0014 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float w = sin(pos.x * 0.09 + uTime * 1.15) * 0.09 + cos(pos.y * 0.1 - uTime * 0.95) * 0.08;
        w += sin((pos.x + pos.y) * 0.05 + uTime * 0.7) * 0.05;
        pos.z += w;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uRainStrength;
      uniform vec3 uSunDir;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      float wave(vec2 p) {
        float w = 0.0;
        w += sin(p.x * 0.3 + uTime * 1.45) * 0.4;
        w += cos(p.y * 0.33 - uTime * 1.15) * 0.36;
        w += sin((p.x * 0.21 - p.y * 0.25) + uTime * 1.85) * 0.26;
        w += cos((p.x * 0.62 + p.y * 0.56) - uTime * 2.2) * 0.15;
        w += sin((p.x * 1.15 - p.y * 0.92) + uTime * 2.9) * 0.07;
        if (uRainStrength > 0.02) {
          vec2 cell = fract(p * 0.75) - 0.5;
          float rDist = length(cell);
          float phase = fract(sin(dot(floor(p * 0.75), vec2(12.9898, 78.233))) * 43758.5453);
          float tDrop = fract(uTime * 1.45 + phase);
          float ring = sin((rDist - tDrop * 0.48) * 34.0) * exp(-rDist * 7.5) * (1.0 - tDrop);
          w += ring * 0.65 * uRainStrength;
        }
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.38;
        float hC = wave(p);
        float hX = wave(p + vec2(eps, 0.0));
        float hZ = wave(p + vec2(0.0, eps));
        vec3 N = normalize(vec3(hC - hX, 1.65, hC - hZ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
        fresnel = clamp(fresnel * 0.72 + 0.06, 0.0, 0.8);

        vec3 R = reflect(-V, N);
        float skyT = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(skyT, 0.52));

        // Mountain peak reflection band across Dal Lake
        float peakBand = smoothstep(0.015, 0.14, R.y) * (1.0 - smoothstep(0.14, 0.28, R.y));
        float peakRidge = 0.5 + 0.5 * sin(R.x * 14.0 + R.z * 8.0) * cos(R.x * 7.0 - R.z * 11.0);
        skyRefl = mix(skyRefl, uSkyHorizon * 1.15, peakBand * peakRidge * 0.22);

        float distCenter = length((p - vec2(28.0, -28.0)) / vec2(115.0, 108.0));
        vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(distCenter, 0.0, 1.0));
        // Subtle emerald subsurface scatter glint near shallow shore
        float sss = smoothstep(0.6, 1.05, distCenter) * (0.4 + 0.6 * max(dot(normalize(uSunDir), -V), 0.0));
        waterBody += vec3(0.04, 0.14, 0.12) * sss;

        vec3 col = mix(waterBody, skyRefl, fresnel);

        // Crisp natural sun/moon specular sparkle without blown white glare
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 280.0);
        float specWide = pow(max(dot(N, H), 0.0), 48.0);
        col += uSunColor * (specTight * 0.85 + specWide * 0.12) * (1.0 - uRainStrength * 0.55);

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 0.89);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(390, 390, 88, 88), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(16, WATER_LEVEL, -46);
  waterMesh.renderOrder = 2;
  scene.add(waterMesh);

  // Floating Dal Lake Lotus Pads & Pink Blossoms (instanced in scenic clusters)
  const padGeo = new THREE.CircleGeometry(0.65, 10, 0.25, Math.PI * 1.82);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: '#2e6b3f', roughness: 0.72 });
  const lotusGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const lotusMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.55 });
  const padSpots: [number, number][] = [];
  for (let i = 0; i < 140; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 18 + rng() * 34;
    const lx = 48 + Math.cos(a) * rad;
    const lz = -28 + Math.sin(a) * rad;
    if (dalLakeMask(lx, lz) > 0.35) padSpots.push([lx, lz]);
  }
  let lotusInstRef: THREE.InstancedMesh | null = null;
  let padInstRef: THREE.InstancedMesh | null = null;
  if (padSpots.length > 0) {
    const padInst = new THREE.InstancedMesh(padGeo, padMat, padSpots.length);
    const lotusInst = new THREE.InstancedMesh(lotusGeo, lotusMat, Math.floor(padSpots.length / 3));
    const pd = new THREE.Object3D();
    let lIdx = 0;
    padSpots.forEach(([lx, lz], idx) => {
      pd.position.set(lx, WATER_LEVEL + 0.06, lz);
      pd.rotation.set(0, rng() * Math.PI * 2, 0);
      pd.scale.setScalar(0.75 + rng() * 0.75);
      pd.updateMatrix();
      padInst.setMatrixAt(idx, pd.matrix);
      if (idx % 3 === 0 && lIdx < lotusInst.count) {
        pd.position.y = WATER_LEVEL + 0.16;
        pd.scale.set(1, 0.65, 1);
        pd.updateMatrix();
        lotusInst.setMatrixAt(lIdx++, pd.matrix);
      }
    });
    padInst.computeBoundingSphere();
    lotusInst.computeBoundingSphere();
    scene.add(padInst, lotusInst);
    padInstRef = padInst;
    lotusInstRef = lotusInst;
  }

  // Soaring Himalayan Eagles circling high above Dal Lake (sculpted swept wings & tail fan)
  const eagles: THREE.Group[] = [];
  const eagleBodyMat = new THREE.MeshStandardMaterial({ color: '#2b2119', roughness: 0.78 });
  const eagleWingMat = new THREE.MeshStandardMaterial({ color: '#221a14', roughness: 0.82, side: THREE.DoubleSide });
  const eagleTailMat = new THREE.MeshStandardMaterial({ color: '#d6cfc4', roughness: 0.85, side: THREE.DoubleSide });
  const eagleBeakMat = new THREE.MeshStandardMaterial({ color: '#d4a024', roughness: 0.45 });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.24);
  wingShape.quadraticCurveTo(0.85, 0.3, 1.82, 0.08);
  wingShape.lineTo(1.98, -0.06);
  wingShape.lineTo(1.78, -0.14);
  wingShape.lineTo(1.88, -0.2);
  wingShape.lineTo(1.62, -0.26);
  wingShape.quadraticCurveTo(0.75, -0.34, 0, -0.24);
  wingShape.closePath();
  const rightWingGeo = new THREE.ShapeGeometry(wingShape, 8);
  rightWingGeo.rotateX(-Math.PI / 2);
  const leftWingGeo = rightWingGeo.clone();
  leftWingGeo.scale(-1, 1, 1);
  const eagleBodyGeo = new THREE.CapsuleGeometry(0.14, 0.56, 4, 8);
  eagleBodyGeo.rotateX(Math.PI / 2);
  const eagleTailGeo = new THREE.CircleGeometry(0.32, 6, -Math.PI * 0.28, Math.PI * 0.56);
  eagleTailGeo.rotateX(-Math.PI / 2);
  eagleTailGeo.rotateY(Math.PI);
  const eagleBeakGeo = new THREE.ConeGeometry(0.045, 0.14, 5);
  eagleBeakGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const eg = new THREE.Group();
    const lw = new THREE.Mesh(leftWingGeo, eagleWingMat);
    const rw = new THREE.Mesh(rightWingGeo, eagleWingMat);
    const body = new THREE.Mesh(eagleBodyGeo, eagleBodyMat);
    const tail = new THREE.Mesh(eagleTailGeo, eagleTailMat);
    tail.position.z = -0.34;
    const beak = new THREE.Mesh(eagleBeakGeo, eagleBeakMat);
    beak.position.set(0, 0.02, 0.42);
    eg.add(lw, rw, body, tail, beak);
    eg.userData = { angle: (i / 7) * Math.PI * 2, radius: 55 + rng() * 65, height: 36 + rng() * 24, speed: 0.14 + rng() * 0.08 };
    scene.add(eg);
    eagles.push(eg);
  }

  // 5. Bump-Mapped Road Network Ribbons + Dynamic Rain Puddle Reflection Shader
  const wetRoadUniform = { value: 0.0 };
  const applyWetRoadShader = (mat: THREE.MeshStandardMaterial) => {
    mat.customProgramCacheKey = () => 'kashmir-wet-road-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = wetRoadUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vRoadWorldPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWetness;
          varying vec3 vRoadWorldPos;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float _puddleRaw = 0.5 + 0.25 * sin(vRoadWorldPos.x * 0.14 + vRoadWorldPos.z * 0.09)
                                 + 0.25 * cos(vRoadWorldPos.x * 0.07 - vRoadWorldPos.z * 0.16);
          float _puddleMask = smoothstep(0.46, 0.72, _puddleRaw) * uWetness;
          diffuseColor.rgb *= mix(1.0, 0.72, uWetness * 0.85);
          diffuseColor.rgb *= mix(1.0, 0.62, _puddleMask);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float _puddleR = smoothstep(0.46, 0.72, 0.5 + 0.25 * sin(vRoadWorldPos.x * 0.14 + vRoadWorldPos.z * 0.09) + 0.25 * cos(vRoadWorldPos.x * 0.07 - vRoadWorldPos.z * 0.16)) * uWetness;
          roughnessFactor = mix(roughnessFactor, 0.26, uWetness * 0.88);
          roughnessFactor = mix(roughnessFactor, 0.055, _puddleR);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          float _puddleM = smoothstep(0.46, 0.72, 0.5 + 0.25 * sin(vRoadWorldPos.x * 0.14 + vRoadWorldPos.z * 0.09) + 0.25 * cos(vRoadWorldPos.x * 0.07 - vRoadWorldPos.z * 0.16)) * uWetness;
          metalnessFactor = mix(metalnessFactor, 0.24, _puddleM);`,
        );
    };
  };

  const roadMatAsphalt = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.09,
    roughness: 0.78,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  applyWetRoadShader(roadMatAsphalt);

  const roadMatCobble = new THREE.MeshStandardMaterial({
    map: textures.cobble,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.16,
    roughness: 0.86,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  applyWetRoadShader(roadMatCobble);

  const roadMatDirt = new THREE.MeshStandardMaterial({
    map: textures.dirt,
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Merge road segments by surface material into 3 draw calls (asphalt, cobble, dirt)
  const asphaltGeos: THREE.BufferGeometry[] = [];
  const cobbleGeos: THREE.BufferGeometry[] = [];
  const dirtGeos: THREE.BufferGeometry[] = [];

  ROAD_SEGMENTS.forEach((seg) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(len / 8));
    const geo = new THREE.BufferGeometry();
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const nx = -dz / len;
    const nz = dx / len;
    const hw = seg.width * 0.5;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = seg.x1 + dx * t;
      const cz = seg.z1 + dz * t;
      const yL = Math.max(WATER_LEVEL + 0.35, groundHeightAt(cx + nx * hw, cz + nz * hw)) + 0.14;
      const yR = Math.max(WATER_LEVEL + 0.35, groundHeightAt(cx - nx * hw, cz - nz * hw)) + 0.14;
      verts.push(cx + nx * hw, yL, cz + nz * hw);
      verts.push(cx - nx * hw, yR, cz - nz * hw);
      const vCoord = (len * t) / 14;
      uvs.push(0, vCoord, 1, vCoord);
      if (i < steps) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    if (seg.surface === 'asphalt') asphaltGeos.push(geo);
    else if (seg.surface === 'cobble') cobbleGeos.push(geo);
    else dirtGeos.push(geo);
  });

  const addMergedRoad = (geos: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, mat);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    for (let i = 0; i < geos.length; i++) geos[i].dispose();
  };
  addMergedRoad(asphaltGeos, roadMatAsphalt);
  addMergedRoad(cobbleGeos, roadMatCobble);
  addMergedRoad(dirtGeos, roadMatDirt);

  // Shared materials for night glow
  const wallNightMat = new THREE.MeshStandardMaterial({
    map: textures.kashmirWall,
    bumpMap: textures.wallBump,
    bumpScale: 0.14,
    emissive: '#ffbe63',
    emissiveMap: textures.kashmirWallNight,
    emissiveIntensity: 0.0,
    roughness: 0.82,
  });
  const houseboatWindowMat = new THREE.MeshStandardMaterial({
    color: '#ffe8b5',
    emissive: '#f59e0b',
    emissiveIntensity: 0.15,
    roughness: 0.35,
  });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff4d2',
    emissive: '#fbbf24',
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  // Regional Streaming Chunks for Open-World Occlusion & Render-Distance Culling
  const worldChunks: { cx: number; cz: number; radius: number; group: THREE.Group }[] = [];
  const createChunk = (cx: number, cz: number, radius: number): THREE.Group => {
    const group = new THREE.Group();
    scene.add(group);
    worldChunks.push({ cx, cz, radius, group });
    return group;
  };

  const chunkDalGate = createChunk(-10, 28, 155);
  const chunkLalChowk = createChunk(-115, 112, 165);
  const chunkOldSrinagar = createChunk(-200, -30, 95);
  const chunkHazratbal = createChunk(-24, -178, 75);
  const chunkKunzer = createChunk(-248, -116, 135);
  const chunkTangmarg = createChunk(-290, -168, 85);
  const chunkMughalGardens = createChunk(194, -115, 140);
  const chunkGulmarg = createChunk(-332, -222, 115);
  const chunkRajbagh = createChunk(-92, 168, 95);
  const chunkNorthTowns = createChunk(-385, -75, 235);
  const chunkPahalgam = createChunk(306, 194, 95);
  const chunkSonamarg = createChunk(308, -305, 95);

  const addBuilding = (
    obj: THREE.Object3D,
    x: number,
    z: number,
    yaw = 0,
    cw = 0,
    cd = 0,
    ch = 10,
    fixedY?: number,
    targetGroup: THREE.Object3D = scene,
  ) => {
    const y = fixedY !== undefined ? fixedY : groundHeightAt(x, z);
    obj.position.set(x, y, z);
    obj.rotation.y = yaw;
    targetGroup.add(obj);
    if (cw > 0 && cd > 0) {
      colliders.push({ minX: x - cw * 0.5, maxX: x + cw * 0.5, minZ: z - cd * 0.5, maxZ: z + cd * 0.5, height: ch });
    }
  };

  // --- LOCATION 1: DAL GATE & PIERS ---
  const gateGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b8a995', roughness: 0.86 });
  for (const sx of [-9, 9]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.5, 2.8), stoneMat);
    pillar.position.set(sx, 3.75, 0);
    pillar.castShadow = true;
    gateGroup.add(pillar);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(21.6, 2.1, 3.2), stoneMat);
  beam.position.set(0, 7.9, 0);
  beam.castShadow = true;
  gateGroup.add(beam);
  addBuilding(gateGroup, -32, 86, 0, 0, 0, 10, undefined, chunkDalGate);

  // Wooden Shikara Piers at Dal Gate, Boulevard, and Hazratbal
  const woodPierMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.82 });
  const addPier = (x: number, z: number, w: number, d: number, yaw = 0, target: THREE.Object3D = chunkDalGate) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), woodPierMat);
    pier.position.set(x, WATER_LEVEL + 0.45, z);
    pier.rotation.y = yaw;
    pier.receiveShadow = true;
    pier.castShadow = true;
    target.add(pier);
  };
  addPier(-32, 74, 8, 28, 0, chunkDalGate);
  addPier(-18, -124, 8, 22, 0, chunkHazratbal);
  addPier(78, 86, 6, 18, 0.2, chunkDalGate);

  // Iconic Dal Lake Houseboats along western/southern shore
  [
    [-58, 42, 0.35],
    [-68, 12, 0.25],
    [-72, -24, 0.15],
    [112, 70, -0.55],
    [126, 36, -0.35],
  ].forEach(([hx, hz, yaw]) => {
    addBuilding(createHouseboat(textures, houseboatWindowMat), hx, hz, yaw, 0, 0, 0, WATER_LEVEL - 0.15, chunkDalGate);
  });

  // Char Chinar Island Pavilion
  addBuilding(createMughalPavilion(textures), 48, -28, 0, 10, 8, 8, groundHeightAt(48, -28) - 0.1, chunkDalGate);

  // --- LOCATION 2: LAL CHOWK & RESIDENCY ROAD ---
  const brickBuildingMat = new THREE.MeshStandardMaterial({
    map: textures.brickFacade,
    bumpMap: textures.brickBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.02,
  });

  const ghantaGharGroup = createGhantaGhar(textures);
  addBuilding(ghantaGharGroup, -150, 108, 0, 10.5, 10.5, 31, undefined, chunkLalChowk);
  const lcY = groundHeightAt(-150, 108);

  // Lal Chowk cobbled plaza circle + dressed granite kerb ring
  const plazaMat = new THREE.MeshStandardMaterial({ map: textures.cobble, bumpMap: textures.cobbleBump, bumpScale: 0.12, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1 });
  applyWetRoadShader(plazaMat);
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 20.5, 0.35, 36),
    plazaMat,
  );
  plaza.position.set(-150, lcY + 0.05, 108);
  plaza.receiveShadow = true;
  chunkLalChowk.add(plaza);

  const kerbMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.86 });
  const plazaKerb = new THREE.Mesh(new THREE.TorusGeometry(20.1, 0.28, 8, 40), kerbMat);
  plazaKerb.rotation.x = Math.PI / 2;
  plazaKerb.position.set(-150, lcY + 0.2, 108);
  chunkLalChowk.add(plazaKerb);

  // Urban furniture: perimeter cast-iron bollards, stone planters & wooden benches
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e242c', roughness: 0.48, metalness: 0.78 });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: '#2e6b32',
    map: textures.chinarLeaves,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.82 });
  const bollardGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.95, 8);
  const planterGeo = new THREE.BoxGeometry(2.6, 0.6, 2.6);
  const shrubGeo = new THREE.DodecahedronGeometry(0.95, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bx = -150 + Math.cos(a) * 18.8;
    const bz = 108 + Math.sin(a) * 18.8;
    const bollard = new THREE.Mesh(bollardGeo, ironMat);
    bollard.position.set(bx, lcY + 0.65, bz);
    bollard.castShadow = true;
    chunkLalChowk.add(bollard);
  }
  const seatGeo = new THREE.BoxGeometry(2.2, 0.12, 0.6);
  const backGeo = new THREE.BoxGeometry(2.2, 0.5, 0.1);
  const benchLegGeo = new THREE.BoxGeometry(0.12, 0.48, 0.58);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = -150 + Math.cos(a) * 13.5;
    const pz = 108 + Math.sin(a) * 13.5;
    const planter = new THREE.Mesh(planterGeo, kerbMat);
    planter.position.set(px, lcY + 0.48, pz);
    planter.receiveShadow = true;
    const shrub = new THREE.Mesh(shrubGeo, shrubMat);
    shrub.scale.set(1.1, 0.75, 1.1);
    shrub.position.set(px, lcY + 1.05, pz);
    shrub.castShadow = true;
    chunkLalChowk.add(planter, shrub);

    const ba = a + Math.PI / 4;
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(seatGeo, benchWoodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(backGeo, benchWoodMat);
    back.position.set(0, 0.82, -0.26);
    for (const sx of [-0.9, 0.9]) {
      const leg = new THREE.Mesh(benchLegGeo, ironMat);
      leg.position.set(sx, 0.24, 0);
      bench.add(leg);
    }
    bench.add(seat, back);
    bench.position.set(-150 + Math.cos(ba) * 12.2, lcY + 0.2, 108 + Math.sin(ba) * 12.2);
    bench.rotation.y = -ba + Math.PI / 2;
    chunkLalChowk.add(bench);
  }

  // Raised granite footpaths flanking Residency Road near Lal Chowk
  [
    [-108, 118.2, 46], [-186, 118.2, 34],
    [-108, 97.6, 46], [-186, 97.6, 34],
  ].forEach(([fx, fz, fw]) => {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.28, 3.6), kerbMat);
    walk.position.set(fx, groundHeightAt(fx, fz) + 0.14, fz);
    walk.receiveShadow = true;
    chunkLalChowk.add(walk);
  });

  // Crisp zebra crosswalks around Lal Chowk & Residency Road
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const stripeGeo = new THREE.PlaneGeometry(3.2, 0.62);
  [-124, -176, -82].forEach((cx) => {
    const gy = groundHeightAt(cx, 108) + 0.18;
    for (let s = -3; s <= 3; s++) {
      const bar = new THREE.Mesh(stripeGeo, stripeMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(cx, gy, 108 + s * 1.45);
      chunkLalChowk.add(bar);
    }
  });

  // Overhead decorative market festoon garlands (single InstancedMesh)
  const festoonColors = ['#d97706', '#e11d48', '#16a34a', '#facc15', '#38bdf8'];
  const festoonCoords: { x: number; y: number; z: number; color: string }[] = [];
  [
    [-122, 126, -116, 88],
    [-166, 129, -166, 86],
  ].forEach(([x1, z1, x2, z2]) => {
    const count = 11;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const fx = x1 + (x2 - x1) * t;
      const fz = z1 + (z2 - z1) * t;
      const sag = Math.sin(t * Math.PI) * 1.35;
      festoonCoords.push({ x: fx, y: lcY + 8.6 - sag, z: fz, color: festoonColors[i % festoonColors.length] });
    }
  });
  if (festoonCoords.length > 0) {
    const flagGeo = new THREE.ConeGeometry(0.28, 0.56, 3);
    flagGeo.rotateZ(Math.PI);
    const flagMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    const flagInst = new THREE.InstancedMesh(flagGeo, flagMat, festoonCoords.length);
    const fDummy = new THREE.Object3D();
    const fCol = new THREE.Color();
    festoonCoords.forEach((fc, idx) => {
      fDummy.position.set(fc.x, fc.y, fc.z);
      fDummy.updateMatrix();
      flagInst.setMatrixAt(idx, fDummy.matrix);
      fCol.set(fc.color);
      flagInst.setColorAt(idx, fCol);
    });
    flagInst.computeBoundingSphere();
    if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
    chunkLalChowk.add(flagInst);
  }

  const lalBuildings: [number, number, number, number, number, number, string, boolean, boolean, string?, string?][] = [
    [-188, 130, 16, 7.8, 12, Math.PI / 2, '#3a4f46', false, true], // Lal Chowk Garage
    [-16, 124, 14, 6.8, 11, Math.PI, '#4b5563', false, true], // Dal Gate Auto Garage
    [94, 124, 16, 10.0, 11, Math.PI, '#5e493b', true, false, undefined, 'SHALIMAR SHAWLS'],
    // Authentic multi-storey Lal Chowk & Residency Road commercial facades (north side facing street)
    [-108, 138, 15, 10.8, 11, Math.PI, '#4a3525', true, true, '#7c2d12', 'REMY BAKERS & CAFE'],
    [-132, 139, 14, 11.4, 10, Math.PI, '#2d4b3f', true, true, '#14532d', 'CHINAR BOOK HOUSE'],
    [-156, 138, 14, 12.2, 10, Math.PI, '#5c342e', true, true, '#991b1b', 'KASHMIR WATCH CO.'],
    // South Residency Road heritage blocks
    [-104, 72, 15, 10.6, 11, 0, '#364958', true, true, '#1e3a8a', 'PALACE PASHMINA'],
    [-128, 72, 14, 11.8, 11, 0, '#4f3b2f', true, true, '#78350f', 'AHDOOS SWEETS'],
    [-152, 72, 14, 10.4, 11, 0, '#2c443b', true, true, '#1e4620', 'LAL CHOWK HANDLOOM'],
  ];
  lalBuildings.forEach(([x, z, w, h, d, yaw, rc, shopfront, waterTank, awningTint, signText], i) => {
    const mat = i % 2 === 0 && x < -100 ? brickBuildingMat : wallNightMat;
    addBuilding(
      createKashmiriHouse(w, h, d, textures, mat, rc, { shopfront, waterTank, awningTint, signText }),
      x,
      z,
      yaw,
      w,
      d,
      h + 4,
      undefined,
      x >= -30 ? chunkDalGate : chunkLalChowk,
    );
  });

  // Residency Road central road-divider bollards east & west of Ghanta Ghar plaza
  for (const dx of [-198, -190, -182, -122, -114, -106, -98, -90, -82]) {
    const divPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 8), ironMat);
    divPost.position.set(dx, groundHeightAt(dx, 108) + 0.36, 108);
    const refBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.45 }),
    );
    refBand.position.set(dx, groundHeightAt(dx, 108) + 0.56, 108);
    chunkLalChowk.add(divPost, refBand);
  }

  // Colorful Kashmiri Market Stalls along Residency Road & Old Srinagar
  [
    [-130, 122, Math.PI, '#ffffff'],
    [-118, 92, 0, '#d6b385'],
    [-158, 92, 0, '#9fc4b6'],
    [-196, -14, Math.PI / 2, '#f5d0b5'],
    [-212, -38, -Math.PI / 2, '#dbeafe'],
    [-190, -48, Math.PI / 2, '#fef08a'],
  ].forEach(([x, z, yaw, tint]) => {
    const target = (z as number) < 30 ? chunkOldSrinagar : chunkLalChowk;
    addBuilding(createMarketStall(textures, tint as string), x as number, z as number, yaw as number, 0, 0, 10, undefined, target);
  });

  // --- LOCATION 3: OLD SRINAGAR (Traditional Wooden-Lattice Quarters) ---
  const oldHouses: [number, number, number, number, number, number][] = [
    [-186, -42, 10, 8.8, 9, Math.PI],
    [-182, 4, 11, 9.2, 9, -Math.PI / 2],
    [-220, 14, 10, 8.5, 9, 0],
    [-178, -68, 12, 9, 10, 0.25],
    [-218, -72, 11, 10, 10, -0.2],
  ];
  oldHouses.forEach(([x, z, w, h, d, yaw]) => {
    addBuilding(
      createKashmiriHouse(w, h, d, textures, wallNightMat, rng() > 0.5 ? '#5b4036' : '#4a5d54'),
      x,
      z,
      yaw,
      w,
      d,
      h + 3,
      undefined,
      chunkOldSrinagar,
    );
  });

  // --- LOCATION 4: HAZRATBAL SHRINE ---
  addBuilding(createHazratbalShrine(textures), -24, -178, 0, 26, 18, 22, undefined, chunkHazratbal);

  // --- LOCATION 4B: KUNZER MARKET TOWN (Srinagar–Gulmarg Highway) ---
  const kunzerHouses: [number, number, number, number, number, number, string][] = [
    [-234, -130, 13, 8.6, 9.5, -Math.PI * 0.22, '#5a6c75'],
    [-260, -134, 11, 7.5, 8.5, Math.PI * 0.78, '#785848'],
    [-228, -118, 10, 8.0, 8, Math.PI * 0.72, '#63736a'],
  ];
  kunzerHouses.forEach(([x, z, w, h, d, yaw, rc]) => {
    addBuilding(createKashmiriHouse(w, h, d, textures, wallNightMat, rc), x, z, yaw, w, d, h + 3, undefined, chunkKunzer);
  });
  // Kunzer bazaar market stalls
  [
    [-240, -106, Math.PI * 0.78, '#fef08a'],
    [-256, -122, -Math.PI * 0.22, '#f5d0b5'],
    [-242, -126, -Math.PI * 0.22, '#9fc4b6'],
  ].forEach(([x, z, yaw, tint]) => {
    addBuilding(createMarketStall(textures, tint as string), x as number, z as number, yaw as number, 0, 0, 10, undefined, chunkKunzer);
  });
  // Kunzer Highway Welcome Archway
  const kunzerArch = new THREE.Group();
  const timberArchMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.78 });
  for (const sx of [-7.8, 7.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7.2, 1.6), stoneMat);
    p.position.set(sx, 3.6, 0);
    p.castShadow = true;
    kunzerArch.add(p);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.7, 2.0), timberArchMat);
  archBeam.position.set(0, 7.6, 0);
  archBeam.castShadow = true;
  kunzerArch.add(archBeam);
  addBuilding(kunzerArch, -248, -116, -Math.PI * 0.22, 0, 0, 10, undefined, chunkKunzer);

  // Full Geographically Inspired Kunzer, Baramulla Town (Market, Vendors, Bus Stand, Jamia Masjid, Village & Apple Orchards)
  const kunzerTown = buildKunzerTown(chunkKunzer, textures, colliders, wallNightMat, lampBulbMat, groundHeightAt);

  // --- LOCATION 4C: TANGMARG PINE GATEWAY TOWN ---
  // Cobble taxi stand plaza
  const tangPlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(17, 17.5, 0.36, 28),
    new THREE.MeshStandardMaterial({ map: textures.cobble, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  tangPlaza.position.set(-290, groundHeightAt(-290, -168) + 0.04, -168);
  tangPlaza.receiveShadow = true;
  chunkTangmarg.add(tangPlaza);

  const tangHouses: [number, number, number, number, number, number, string][] = [
    [-274, -154, 13, 8.2, 10, Math.PI * 0.78, '#516270'], // Tangmarg Highway Garage
    [-304, -186, 11, 7.8, 8.5, Math.PI * 0.78, '#7a5244'],
    [-292, -146, 11, 7.6, 8.5, Math.PI * 0.68, '#5d6c64'],
  ];
  tangHouses.forEach(([x, z, w, h, d, yaw, rc]) => {
    addBuilding(createKashmiriHouse(w, h, d, textures, wallNightMat, rc), x, z, yaw, w, d, h + 3, undefined, chunkTangmarg);
  });
  // Tangmarg gateway alpine chalet
  addBuilding(createAlpineChalet(textures, false), -308, -174, -Math.PI * 0.22, 9, 7, 9, undefined, chunkTangmarg);
  [
    [-282, -160, Math.PI * 0.78, '#dbeafe'],
    [-298, -175, -Math.PI * 0.22, '#d6b385'],
  ].forEach(([x, z, yaw, tint]) => {
    addBuilding(createMarketStall(textures, tint as string), x as number, z as number, yaw as number, 0, 0, 10, undefined, chunkTangmarg);
  });

  // --- LOCATION 5: NISHAT & SHALIMAR MUGHAL GARDENS ---
  const buildMughalGarden = (cx: number, cz: number) => {
    const channelMat = new THREE.MeshStandardMaterial({ color: '#1b6f84', roughness: 0.15, metalness: 0.25 });
    const marbleMat = new THREE.MeshStandardMaterial({ map: textures.marble, roughness: 0.45 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.9 });
    const flowerGold = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.9 });
    const gy = groundHeightAt(cx, cz);

    const ch = new THREE.Mesh(new THREE.BoxGeometry(46, 0.35, 6.2), marbleMat);
    ch.position.set(cx, gy + 0.18, cz);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(44, 4.4), channelMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, gy + 0.38, cz);
    chunkMughalGardens.add(ch, water);

    // Flower beds flanking channel
    for (const sz of [-6.5, 6.5]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(38, 0.28, 3.2), sz < 0 ? flowerMat : flowerGold);
      bed.position.set(cx, gy + 0.14, cz + sz);
      chunkMughalGardens.add(bed);
    }
    addBuilding(createMughalPavilion(textures), cx + 18, cz, 0, 11, 8, 8, undefined, chunkMughalGardens);
  };
  buildMughalGarden(196, -42); // Nishat
  buildMughalGarden(192, -188); // Shalimar

  // --- LOCATION 6: GULMARG (Alpine Chalets, Gondola Pylon, Helipad) ---
  addBuilding(createAlpineChalet(textures, true), -342, -238, -0.3, 9, 7, 9, undefined, chunkGulmarg);

  // --- LOCATION 4B: RAJBAGH (Residential Buildings, Hotels, Shops) ---
  const rajbaghHouses: [number, number, number, number, number, number, string][] = [
    [-58, 180, 13, 8.8, 10, 0, '#7c5c4a'], // Local Villa & Shops
    [-124, 174, 12, 8.2, 9, Math.PI / 2, '#5c6a74'],
  ];
  rajbaghHouses.forEach(([x, z, w, h, d, yaw, rc]) => {
    addBuilding(createKashmiriHouse(w, h, d, textures, wallNightMat, rc), x, z, yaw, w, d, h + 3, undefined, chunkRajbagh);
  });
  [
    [-92, 158, 0, '#dbeafe'],
    [-64, 174, Math.PI, '#fde68a'],
  ].forEach(([x, z, yaw, tint]) => {
    addBuilding(createMarketStall(textures, tint as string), x as number, z as number, yaw as number, 0, 0, 10, undefined, chunkRajbagh);
  });

  // Full 3D Kashmir Police System (6 Enterable Stations, 2 Highway Checkpoints, 3 Petrol Pumps, 4 Traffic Signals)
  const policeSystem = createKashmirPoliceAndCivicSystem(scene, textures, colliders);

  // Full 3D Enterable Shops, Houses, Luxury & Budget Hotels, Guest Houses & Motels
  const interiors = createKashmirInteriorsSystem(scene, textures, colliders, {
    lalChowk: chunkLalChowk,
    dalGate: chunkDalGate,
    oldSrinagar: chunkOldSrinagar,
    rajbagh: chunkRajbagh,
    kunzer: chunkKunzer,
    tangmarg: chunkTangmarg,
    gulmarg: chunkGulmarg,
    northTowns: chunkNorthTowns,
    pahalgam: chunkPahalgam,
  });

  // Full interactive 3D Gulmarg Gondola (Phase 1 Gulmarg–Kongdoori & Phase 2 Kongdoori–Apharwat Peak)
  const gondola = createGulmargGondolaSystem(scene, textures);

  // Full 3D Schools & Colleges, Playable Sports Stadiums & Courts, Army Camps & Construction Sites
  const civicWorld = createKashmirCivicWorldSystem(scene, textures, colliders);

  // Full 3D Nawgam (Nowgam) Railway Station, Platforms, 3 Tracks, OHE, Signals, Crossing & Trains
  const railway = createNawgamRailwaySystem(scene, textures, colliders);

  // Full 3D Kashmiri TV News Reporters, Camera Crews, News OB Vans & Budgam Town
  const newsSystem = createKashmirNewsReporterSystem(scene, textures, colliders);

  // --- LOCATION 4C: MAGAM, PATTAN, BARAMULLA, SOPORE & HANDWARA ---
  const northTownBuildings: [number, number, number, number, number, number, string][] = [
    // Magam
    [-292, 62, 13, 8.8, 10, -0.3, '#5c7166'],
    [-272, 68, 11, 7.6, 8.5, 0.1, '#6c4f41'],
    // Pattan
    [-348, 0, 13, 8.6, 10, 0.2, '#6b4e42'],
    [-376, 24, 12, 8.0, 9, 0.1, '#4d6572'],
    [-364, -8, 11, 7.8, 8.5, -0.1, '#5d6c64'],
    // Baramulla (Jhelum river city, hotels & bazaar)
    [-472, -6, 14, 9.4, 10, 0, '#5f6f68'],
    [-442, 14, 13, 8.8, 9.5, -0.2, '#785046'],
    // Sopore (Apple Town markets)
    [-454, -96, 12, 8.6, 9, 0, '#5d6c64'],
    [-478, -128, 13, 9.0, 9.5, 0.2, '#4d6f63'],
    // Handwara (northern pine valley)
    [-482, -196, 13, 8.6, 9, 0.4, '#4f7165'],
    [-504, -214, 12, 8.4, 9, -0.2, '#6c4f41'],
    [-490, -222, 11, 7.8, 8.5, 0.1, '#7a584d'],
  ];
  northTownBuildings.forEach(([x, z, w, h, d, yaw, rc]) => {
    addBuilding(createKashmiriHouse(w, h, d, textures, wallNightMat, rc), x, z, yaw, w, d, h + 3, undefined, chunkNorthTowns);
  });
  [
    [-268, 56, 0.4, '#fde68a'],
    [-356, 12, 0.2, '#dbeafe'],
    [-460, -22, 0, '#fecaca'],
    [-468, -110, 0, '#bbf7d0'],
    [-488, -206, 0.3, '#fde68a'],
  ].forEach(([x, z, yaw, tint]) => {
    addBuilding(createMarketStall(textures, tint as string), x as number, z as number, yaw as number, 0, 0, 10, undefined, chunkNorthTowns);
  });

  // Baramulla Jhelum River Scenic Channel (reuses Dal Lake water shader for photorealistic reflections & ripples)
  const jhelumChannel = new THREE.Mesh(new THREE.PlaneGeometry(14, 118, 8, 24), waterMat);
  jhelumChannel.rotation.x = -Math.PI / 2;
  jhelumChannel.position.set(-486, groundHeightAt(-486, -16) + 0.04, -16);
  jhelumChannel.rotation.z = 0.12;
  jhelumChannel.renderOrder = 2;
  chunkNorthTowns.add(jhelumChannel);

  // --- Animated Gulmarg Alpine Horses (Sculpted Anatomical Ponies) near Snow Meadow & Gondola Base ---
  const horses: WorldRefs['horses'] = [];
  const horseSpots: [number, number, string][] = [
    [-316, -214, '#6b4226'],
    [-322, -230, '#3e2723'],
    [-332, -214, '#8d5b3e'],
    [-314, -228, '#e5e0d5'],
  ];
  const horseBarrelGeo = new THREE.CapsuleGeometry(0.28, 0.82, 6, 12);
  horseBarrelGeo.rotateX(Math.PI / 2);
  const horseChestGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const horseNeckGeo = new THREE.CylinderGeometry(0.12, 0.21, 0.68, 10);
  const horseHeadGeo = new THREE.CapsuleGeometry(0.13, 0.34, 5, 10);
  horseHeadGeo.rotateX(Math.PI / 2);
  const horseMuzzleGeo = new THREE.CapsuleGeometry(0.085, 0.14, 4, 8);
  horseMuzzleGeo.rotateX(Math.PI / 2);
  const horseEarGeo = new THREE.ConeGeometry(0.04, 0.12, 5);
  const horseManeGeo = new THREE.BoxGeometry(0.07, 0.56, 0.12);
  const horseTailGeo = new THREE.ConeGeometry(0.08, 0.58, 7);
  horseTailGeo.rotateX(Math.PI);
  const horseSaddleGeo = new THREE.CapsuleGeometry(0.31, 0.32, 5, 10);
  horseSaddleGeo.rotateX(Math.PI / 2);
  const horseUpperLegGeo = new THREE.CylinderGeometry(0.075, 0.052, 0.48, 8);
  horseUpperLegGeo.translate(0, -0.24, 0);
  const horseLowerLegGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.42, 8);
  horseLowerLegGeo.translate(0, -0.66, 0);
  const horseHoofGeo = new THREE.CylinderGeometry(0.048, 0.058, 0.08, 8);
  horseHoofGeo.translate(0, -0.88, 0);

  horseSpots.forEach(([hx, hz, coatHex], i) => {
    const hg = new THREE.Group();
    const hy = groundHeightAt(hx, hz);
    hg.position.set(hx, hy, hz);
    const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78 });
    const saddleMat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? '#991b1b' : '#1e40af',
      map: textures.carpet,
      roughness: 0.65,
    });
    const darkHairMat = new THREE.MeshStandardMaterial({ color: i === 3 ? '#9ca3af' : '#181412', roughness: 0.85 });

    const body = new THREE.Mesh(horseBarrelGeo, coatMat);
    body.position.set(0, 1.08, 0);
    body.scale.set(0.95, 1.04, 1.0);
    body.castShadow = true;

    const chest = new THREE.Mesh(horseChestGeo, coatMat);
    chest.position.set(0, 1.1, 0.42);
    const rump = new THREE.Mesh(horseChestGeo, coatMat);
    rump.position.set(0, 1.12, -0.44);

    const saddle = new THREE.Mesh(horseSaddleGeo, saddleMat);
    saddle.position.set(0, 1.14, -0.02);
    saddle.scale.set(1.02, 0.92, 1.0);

    const neck = new THREE.Mesh(horseNeckGeo, coatMat);
    neck.position.set(0, 1.44, 0.64);
    neck.rotation.x = 0.56;
    neck.castShadow = true;

    const mane = new THREE.Mesh(horseManeGeo, darkHairMat);
    mane.position.set(0, 1.5, 0.54);
    mane.rotation.x = 0.56;

    const head = new THREE.Mesh(horseHeadGeo, coatMat);
    head.position.set(0, 1.72, 0.94);
    head.rotation.x = 0.42;

    const muzzle = new THREE.Mesh(horseMuzzleGeo, darkHairMat);
    muzzle.position.set(0, 1.62, 1.14);
    muzzle.rotation.x = 0.42;

    for (const ex of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(horseEarGeo, coatMat);
      ear.position.set(ex, 1.88, 0.84);
      hg.add(ear);
    }

    const tail = new THREE.Mesh(horseTailGeo, darkHairMat);
    tail.position.set(0, 0.96, -0.78);
    tail.rotation.x = 0.28;
    hg.add(body, chest, rump, saddle, neck, mane, head, muzzle, tail);

    const legs: THREE.Object3D[] = [];
    [
      [-0.19, 0.92, 0.44],
      [0.19, 0.92, 0.44],
      [-0.19, 0.92, -0.46],
      [0.19, 0.92, -0.46],
    ].forEach(([lx, ly, lz]) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const upper = new THREE.Mesh(horseUpperLegGeo, coatMat);
      const lower = new THREE.Mesh(horseLowerLegGeo, coatMat);
      const hoof = new THREE.Mesh(horseHoofGeo, darkHairMat);
      upper.castShadow = true;
      lower.castShadow = true;
      legPivot.add(upper, lower, hoof);
      hg.add(legPivot);
      legs.push(legPivot);
    });

    chunkGulmarg.add(hg);
    horses.push({ group: hg, legs, homeX: hx, homeZ: hz, phase: i * 1.6 });
  });

  // --- LOCATION 7: PAHALGAM (Pine Valley Log Cottages) ---
  addBuilding(createAlpineChalet(textures, false), 328, 204, 0.6, 9, 7, 9, undefined, chunkPahalgam);
  addBuilding(createAlpineChalet(textures, false), 286, 212, 0.2, 9, 7, 9, undefined, chunkPahalgam);

  // --- LOCATION 8: SONAMARG (Glacial Pass & Dhaba) ---
  addBuilding(createAlpineChalet(textures, true), 326, -310, -0.8, 9, 7, 9, undefined, chunkSonamarg);
  addBuilding(createAlpineChalet(textures, true), 292, -314, 0.3, 9, 7, 9, undefined, chunkSonamarg);

  // Helipads (Boulevard, Gulmarg, Sonamarg)
  const addHelipad = (hx: number, hz: number, target: THREE.Object3D) => {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 9.2, 0.36, 24),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    const y = groundHeightAt(hx, hz);
    pad.position.set(hx, y + 0.14, hz);
    pad.receiveShadow = true;
    target.add(pad);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.1, 6.7, 28),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hx, y + 0.35, hz);
    target.add(ring);
  };
  addHelipad(112, 126, chunkDalGate); // Boulevard helipad
  addHelipad(-325, -220, chunkGulmarg); // Gulmarg
  addHelipad(310, -295, chunkSonamarg); // Sonamarg

  // 6. Instanced Foliage: Deodar Pines, Golden/Crimson Chinar Trees & Boulders
  const pinePositions: { x: number; y: number; z: number; s: number }[] = [];
  const chinarPositions: { x: number; y: number; z: number; s: number; autumn: number }[] = [];
  const rockPositions: { x: number; y: number; z: number; s: number }[] = [];

  for (let i = 0; i < 650; i++) {
    const x = (rng() - 0.5) * 820;
    const z = (rng() - 0.5) * 820;
    const y = groundHeightAt(x, z);
    if (y < 1.2 || y > 48) continue;
    if (dalLakeMask(x, z) > 0.05) continue;
    const r = closestRoadSurface(x, z);
    if (r.dist < r.segment.width * 0.5 + 5.5) continue;
    // Keep plazas/landmarks clear
    if (Math.hypot(x + 150, z - 108) < 28) continue;
    if (Math.hypot(x + 24, z + 178) < 32) continue;
    if (Math.hypot(x - 112, z - 126) < 15) continue;
    if (Math.hypot(x + 325, z + 220) < 18) continue;
    if (Math.hypot(x - 310, z + 295) < 18) continue;
    if (Math.hypot(x - 196, z + 42) < 14) continue;
    if (Math.hypot(x - 192, z + 188) < 14) continue;
    if (Math.hypot(x + 248, z + 116) < 42) continue; // Keep Kunzer town pad & market clear
    if (Math.hypot(x + 286, z + 84) < 26) continue; // Keep Kunzer Jamia Masjid & Mohalla clear
    if (Math.hypot(x + 332, z + 88) < 28) continue; // Keep Kunzer West Apple Orchard clear
    if (Math.hypot(x + 253, z + 172) < 24) continue; // Keep Kunzer NE Apple Orchard clear
    if (Math.hypot(x + 290, z + 168) < 28) continue; // Keep Tangmarg taxi stand clear
    if (Math.hypot(x + 338, z + 228) < 16) continue; // Keep Gondola Base clear
    if (Math.hypot(x + 382, z + 274) < 18) continue; // Keep Kongdoori station clear
    if (Math.hypot(x + 422, z + 324) < 18) continue; // Keep Apharwat summit clear
    // Keep Schools, Sports Grounds, Army Camps & Construction Sites clear of trees
    if (Math.hypot(x + 118, z - 204) < 18) continue; // Govt School Srinagar
    if (Math.hypot(x + 222, z + 158) < 18) continue; // Chinar Valley School
    if (Math.hypot(x - 92, z - 148) < 18) continue; // Kashmir Degree College
    if (Math.hypot(x + 148, z - 186) < 28) continue; // Bakshi Football Stadium
    if (Math.hypot(x - 196, z - 62) < 30) continue; // Sher-i-Kashmir Cricket Ground
    if (Math.hypot(x - 76, z - 148) < 17) continue; // College Basketball
    if (Math.hypot(x + 418, z + 42) < 17) continue; // Baramulla Basketball
    if (Math.hypot(x - 112, z + 222) < 23) continue; // Chinar Ridge Army Camp
    if (Math.hypot(x + 368, z + 196) < 23) continue; // Apharwat Garrison
    if (Math.hypot(x + 186, z - 78) < 15) continue; // Lal Chowk Site
    if (Math.hypot(x + 38, z - 184) < 15) continue; // Rajbagh Site
    if (Math.hypot(x + 214, z + 98) < 15) continue; // Kunzer Site
    if (Math.hypot(x + 264, z + 178) < 15) continue; // Tangmarg Road Repair
    if (Math.hypot(x + 356, z + 214) < 15) continue; // Gulmarg Ski Lodge Site
    // Keep Nawgam Railway Station, Forecourt, Level Crossing & Tracks clear of random trees
    if (Math.abs(z - 324) < 20) continue;
    if (Math.hypot(x + 95, z - 288) < 64) continue;
    if (Math.hypot(x + 20, z - 310) < 28) continue;
    if (Math.hypot(x - 10, z - 168) < 28) continue; // Player's Traditional Kashmiri House courtyard

    if (y > 9 || Math.hypot(x - 305, z - 190) < 75 || Math.hypot(x + 325, z + 220) < 90) {
      pinePositions.push({ x, y, z, s: 0.78 + rng() * 0.85 });
    } else if (rng() > 0.35) {
      chinarPositions.push({ x, y, z, s: 0.8 + rng() * 0.65, autumn: rng() });
    } else {
      rockPositions.push({ x, y, z, s: 0.7 + rng() * 1.4 });
    }
  }

  // Char Chinar Island: 4 iconic Chinar trees framing the central pavilion
  [
    [40, -21], [56, -21], [40, -35], [56, -35],
  ].forEach(([cx, cz]) => {
    chinarPositions.push({ x: cx, y: groundHeightAt(cx, cz), z: cz, s: 1.25, autumn: 0.7 });
  });

  // Mughal garden avenue Chinars
  for (let i = -1; i <= 1; i += 2) {
    chinarPositions.push({ x: 180, y: groundHeightAt(180, -42 + i * 13), z: -42 + i * 13, s: 1.15, autumn: 0.85 });
    chinarPositions.push({ x: 176, y: groundHeightAt(176, -188 + i * 13), z: -188 + i * 13, s: 1.15, autumn: 0.6 });
  }

  // Dense alpine Deodar pine forest flanking Gulmarg Gondola Phase 1 slope
  for (let i = 0; i < 65; i++) {
    const t = rng();
    const cx = THREE.MathUtils.lerp(-340, -390, t);
    const cz = THREE.MathUtils.lerp(-230, -280, t);
    const side = (rng() > 0.5 ? 1 : -1) * (10 + rng() * 28);
    const px = cx + side * 0.72;
    const pz = cz - side * 0.69;
    const py = groundHeightAt(px, pz);
    if (Math.hypot(px + 338, pz + 228) < 14 || Math.hypot(px + 382, pz + 274) < 15) continue;
    pinePositions.push({ x: px, y: py, z: pz, s: 0.92 + rng() * 0.62 });
  }

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const pineTierInsts: THREE.InstancedMesh[] = [];
  const chinarClusterInsts: THREE.InstancedMesh[] = [];
  let pineTrunkInstRef: THREE.InstancedMesh | null = null;
  let chinarTrunkInstRef: THREE.InstancedMesh | null = null;
  const pineTotalCount = pinePositions.length;
  const chinarTotalCount = chinarPositions.length;

  const windTimeUniform = { value: 0.0 };
  const applyFoliageWind = (mat: THREE.MeshStandardMaterial) => {
    mat.customProgramCacheKey = () => 'kashmir-wind-foliage-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWindTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float _hFactor = clamp((position.y - 2.2) * 0.12, 0.0, 1.0);
          float _sway = sin(uWindTime * 1.65 + position.x * 0.7 + position.z * 0.6) * 0.14 * _hFactor;
          transformed.x += _sway;
          transformed.z += cos(uWindTime * 1.25 + position.z * 0.8) * 0.09 * _hFactor;`,
        );
    };
  };

  const perturbOrganic = (geo: THREE.BufferGeometry, amt: number, seedOffset: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = Math.sin(vx * 2.1 + vy * 1.7 + seedOffset) * Math.cos(vz * 2.3 - vy * 1.3);
      const scale = 1.0 + n * amt;
      pos.setXYZ(i, vx * scale, vy, vz * scale);
    }
    geo.computeVertexNormals();
    return geo;
  };

  if (pinePositions.length > 0) {
    // Realistic tapered Deodar cedar trunk with furrowed bark texture
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.48, 8.5, 8);
    trunkGeo.translate(0, 4.25, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, bumpMap: textures.bark, bumpScale: 0.08, roughness: 0.94 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePositions.length);

    // 4 stacked ruffled drooping bough tiers with needle alpha cutout
    const tierSpecs: [number, number, number][] = [
      [3.15, 3.85, 3.6],
      [2.6, 3.7, 5.7],
      [2.0, 3.5, 7.9],
      [1.3, 3.4, 10.1],
    ];
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.pineNeedles,
      bumpMap: textures.pineNeedles,
      bumpScale: 0.06,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    applyFoliageWind(coneMat);

    const tiers = tierSpecs.map(([r, h, ty], tIdx) => {
      const geo = perturbOrganic(new THREE.ConeGeometry(r, h, 11, 2), 0.14, tIdx * 1.9);
      geo.translate(0, ty, 0);
      const inst = new THREE.InstancedMesh(geo, coneMat, pinePositions.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      return inst;
    });

    pinePositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.25, p.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      tiers.forEach((inst) => inst.setMatrixAt(idx, dummy.matrix));
    });
    trunkInst.computeBoundingSphere();
    scene.add(trunkInst);
    pineTrunkInstRef = trunkInst;
    tiers.forEach((inst) => {
      inst.computeBoundingSphere();
      scene.add(inst);
      pineTierInsts.push(inst);
    });
  }

  if (chinarPositions.length > 0) {
    // Sturdy furrowed Chinar trunk
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.62, 5.8, 9);
    trunkGeo.translate(0, 2.9, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, bumpMap: textures.bark, bumpScale: 0.08, roughness: 0.92 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, chinarPositions.length);

    // Multi-cluster asymmetric leafy canopy with Chinar leaf cutout & wind sway
    const clusterSpecs: [number, number, number, number, number, number][] = [
      [0, 6.8, 0, 3.0, 2.25, 3.0],
      [-2.1, 6.2, 0.9, 2.1, 1.65, 2.0],
      [2.0, 6.4, -0.7, 2.15, 1.7, 2.05],
      [0.3, 8.2, 0.4, 2.05, 1.65, 2.15],
    ];
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.chinarLeaves,
      bumpMap: textures.chinarLeaves,
      bumpScale: 0.05,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.84,
    });
    applyFoliageWind(crownMat);

    const clusters = clusterSpecs.map(([ox, oy, oz, sx, sy, sz], cIdx) => {
      const geo = perturbOrganic(new THREE.DodecahedronGeometry(1.0, 1), 0.16, cIdx * 2.7);
      geo.scale(sx, sy, sz);
      geo.translate(ox, oy, oz);
      const inst = new THREE.InstancedMesh(geo, crownMat, chinarPositions.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      return inst;
    });

    chinarPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.15, p.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      clusters.forEach((inst) => inst.setMatrixAt(idx, dummy.matrix));
    });
    trunkInst.computeBoundingSphere();
    scene.add(trunkInst);
    chinarTrunkInstRef = trunkInst;
    clusters.forEach((inst) => {
      inst.computeBoundingSphere();
      scene.add(inst);
      chinarClusterInsts.push(inst);
    });
  }

  // Summer Alpine Wildflower Scatter (lush blooms across Gulmarg, Pahalgam, Kunzer, Tangmarg & Dal meadows)
  const flowerSpots: { x: number; y: number; z: number; s: number; color: number }[] = [];
  const flowerPalette = ['#facc15', '#fb923c', '#f472b6', '#a78bfa', '#fef08a', '#fb7185'];
  for (let i = 0; i < 420; i++) {
    const x = (rng() - 0.5) * 760;
    const z = (rng() - 0.5) * 760;
    const y = groundHeightAt(x, z);
    if (y < 1.35 || y > 26) continue;
    if (dalLakeMask(x, z) > 0.04) continue;
    const r = closestRoadSurface(x, z);
    if (r.dist < r.segment.width * 0.5 + 3.2) continue;
    if (Math.abs(z - 324) < 18 || Math.hypot(x + 95, z - 292) < 62) continue;
    flowerSpots.push({ x, y, z, s: 0.7 + rng() * 0.9, color: Math.floor(rng() * flowerPalette.length) });
  }
  let flowerInstRef: THREE.InstancedMesh | null = null;
  if (flowerSpots.length > 0) {
    const fGeo = new THREE.DodecahedronGeometry(0.42, 0);
    fGeo.scale(1.25, 0.55, 1.25);
    const fMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });
    const fInst = new THREE.InstancedMesh(fGeo, fMat, flowerSpots.length);
    flowerSpots.forEach((f, idx) => {
      dummy.position.set(f.x, f.y + 0.16, f.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      fInst.setMatrixAt(idx, dummy.matrix);
      tint.set(flowerPalette[f.color]);
      fInst.setColorAt(idx, tint);
    });
    fInst.computeBoundingSphere();
    if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
    scene.add(fInst);
    flowerInstRef = fInst;
  }

  const applyFoliageForSeason = (season: SeasonKind) => {
    if (pineTierInsts.length > 0) {
      pinePositions.forEach((p, idx) => {
        if (season === 'spring') {
          tint.setRGB(0.11 + (idx % 5) * 0.02, 0.38 + (idx % 4) * 0.04, 0.16 + (idx % 3) * 0.02);
        } else if (season === 'summer') {
          tint.setRGB(0.09 + (idx % 5) * 0.018, 0.31 + (idx % 4) * 0.036, 0.13 + (idx % 3) * 0.018);
        } else if (season === 'winter') {
          tint.setRGB(0.24, 0.36, 0.34).lerp(new THREE.Color('#eef5fd'), 0.52);
        } else {
          if (p.y > 15) tint.setRGB(0.22, 0.36, 0.31).lerp(new THREE.Color('#e2eefc'), 0.25);
          else tint.setRGB(0.13 + (idx % 4) * 0.02, 0.28 + (idx % 5) * 0.02, 0.16 + (idx % 3) * 0.02);
        }
        pineTierInsts.forEach((inst, tIdx) => {
          const shade = 0.88 + tIdx * 0.06;
          inst.setColorAt(idx, new THREE.Color(tint.r * shade, tint.g * shade, tint.b * shade));
        });
      });
      pineTierInsts.forEach((inst) => {
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
    }

    if (chinarClusterInsts.length > 0) {
      chinarPositions.forEach((p, idx) => {
        if (season === 'spring') {
          // Cherry/almond blossom accents mixed with vibrant spring green
          if (p.autumn > 0.72) tint.set('#e586a2');
          else if (p.autumn > 0.45) tint.set('#56a343');
          else tint.set('#3d8b35');
        } else if (season === 'summer') {
          if (p.autumn > 0.68) tint.set('#27662a');
          else if (p.autumn > 0.35) tint.set('#387f33');
          else tint.set('#478f39');
        } else if (season === 'winter') {
          if (p.autumn > 0.6) tint.set('#cdd8e4');
          else if (p.autumn > 0.3) tint.set('#96a1ad');
          else tint.set('#6d7682');
        } else {
          if (p.autumn > 0.68) tint.set('#9e3b24');
          else if (p.autumn > 0.36) tint.set('#b87828');
          else tint.set('#3d6134');
        }
        chinarClusterInsts.forEach((inst, cIdx) => {
          const shade = cIdx === 3 ? 1.08 : cIdx === 0 ? 1.0 : 0.92;
          inst.setColorAt(idx, new THREE.Color(tint.r * shade, tint.g * shade, tint.b * shade));
        });
      });
      chinarClusterInsts.forEach((inst) => {
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      });
    }

    if (flowerInstRef) flowerInstRef.visible = season === 'summer' || season === 'spring';
    if (lotusInstRef) lotusInstRef.visible = season !== 'winter';
    if (padInstRef) padInstRef.visible = season !== 'winter';

    if (season === 'spring') {
      waterMat.uniforms.uDeepColor.value.set('#0f4e63');
      waterMat.uniforms.uShallowColor.value.set('#2da3a1');
    } else if (season === 'summer') {
      waterMat.uniforms.uDeepColor.value.set('#0c4856');
      waterMat.uniforms.uShallowColor.value.set('#23918b');
    } else if (season === 'winter') {
      waterMat.uniforms.uDeepColor.value.set('#142a38');
      waterMat.uniforms.uShallowColor.value.set('#3d5e6e');
    } else {
      waterMat.uniforms.uDeepColor.value.set('#09323d');
      waterMat.uniforms.uShallowColor.value.set('#1c6f70');
    }
  };

  let activeSeason: SeasonKind = 'summer';
  const applySeason = (season: SeasonKind) => {
    activeSeason = season;
    paintTerrainForSeason(season);
    applyFoliageForSeason(season);
    gondola.applySeason(season);
    kunzerTown.applySeason(season);
  };
  applyFoliageForSeason('summer');
  gondola.applySeason('summer');

  let rockInstRef: THREE.InstancedMesh | null = null;
  const rockTotalCount = rockPositions.length;
  if (rockPositions.length > 0) {
    const rockGeo = perturbOrganic(new THREE.DodecahedronGeometry(1.4, 1), 0.18, 4.2);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#9c9e9f',
      map: textures.mossStone,
      bumpMap: textures.weatheredConcreteBump,
      bumpScale: 0.14,
      roughness: 0.94,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
    rockPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + p.s * 0.2, p.z);
      dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      dummy.scale.set(p.s * 1.2, p.s * 0.65, p.s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
    });
    rockInst.computeBoundingSphere();
    scene.add(rockInst);
    rockInstRef = rockInst;
  }

  // 7. Instanced Heritage Cast-Iron Streetlamps (2 draw calls total instead of ~175)
  const poleBaseGeo = new THREE.CylinderGeometry(0.19, 0.24, 1.1, 8);
  poleBaseGeo.translate(0, 0.55, 0);
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 5.4, 8);
  poleGeo.translate(0, 3.6, 0);
  const armGeo = new THREE.BoxGeometry(0.09, 0.09, 1.15);
  armGeo.translate(0, 6.28, 0.45);
  const hoodGeo = new THREE.ConeGeometry(0.38, 0.26, 8);
  hoodGeo.translate(0, 6.22, 0.96);
  const lampFrameGeo = mergeGeometries([poleBaseGeo, poleGeo, armGeo, hoodGeo], false);
  poleBaseGeo.dispose();
  poleGeo.dispose();
  armGeo.dispose();
  hoodGeo.dispose();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1f262f', roughness: 0.44, metalness: 0.78 });
  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  bulbGeo.translate(0, 5.96, 0.96);
  const lampSpots: [number, number][] = [];
  for (let x = -180; x <= 120; x += 28) {
    lampSpots.push([x, x < -40 ? 115 : 112]);
  }
  for (let z = 80; z >= -180; z -= 36) {
    lampSpots.push([156, z]);
  }
  // Lal Chowk circular plaza heritage lampposts
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    lampSpots.push([-150 + Math.cos(a) * 16.5, 108 + Math.sin(a) * 16.5]);
  }
  // Kunzer, Tangmarg & Rajbagh streetlamps
  [
    [-232, -96], [-244, -108], [-256, -124], [-274, -148], [-286, -162], [-298, -176],
    [-116, 155], [-92, 168], [-64, 168], [-42, 148],
    [-118, 250], [-95, 250], [-72, 250], [-28, 260],
  ].forEach(([lx, lz]) => lampSpots.push([lx, lz]));

  const validLamps: [number, number, number][] = [];
  lampSpots.forEach(([lx, lz]) => {
    const y = groundHeightAt(lx, lz);
    if (isOnCharChinarIsland(lx, lz) || y < 0.2) return;
    validLamps.push([lx, y, lz]);
  });
  let lampFrameInstRef: THREE.InstancedMesh | null = null;
  if (validLamps.length > 0 && lampFrameGeo) {
    const lampFrameInst = new THREE.InstancedMesh(lampFrameGeo, poleMat, validLamps.length);
    lampFrameInst.castShadow = true;
    const lampBulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, validLamps.length);
    const lDummy = new THREE.Object3D();
    validLamps.forEach(([lx, ly, lz], idx) => {
      lDummy.position.set(lx, ly, lz);
      lDummy.rotation.set(0, 0, 0);
      lDummy.scale.setScalar(1);
      lDummy.updateMatrix();
      lampFrameInst.setMatrixAt(idx, lDummy.matrix);
      lampBulbInst.setMatrixAt(idx, lDummy.matrix);
    });
    lampFrameInst.computeBoundingSphere();
    lampBulbInst.computeBoundingSphere();
    scene.add(lampFrameInst, lampBulbInst);
    lampFrameInstRef = lampFrameInst;
  }

  const flowerTotalCount = flowerSpots.length;
  let lastStreamQuality: GraphicsQuality | null = null;
  let lastStreamSeason: SeasonKind | null = null;
  const streamWorld = (px: number, pz: number, renderDistance: number, quality: GraphicsQuality) => {
    for (let i = 0; i < worldChunks.length; i++) {
      const c = worldChunks[i];
      const maxR = renderDistance + c.radius;
      const dx = c.cx - px;
      const dz = c.cz - pz;
      const vis = dx * dx + dz * dz <= maxR * maxR;
      if (c.group.visible !== vis) c.group.visible = vis;
    }

    // Stream Gulmarg Gondola system cleanly by distance
    const gDx = px + 380;
    const gDz = pz + 275;
    const gMax = renderDistance + 165;
    const showGondola = gDx * gDx + gDz * gDz <= gMax * gMax;
    if (gondola.group.visible !== showGondola) gondola.group.visible = showGondola;

    if (lotusInstRef && padInstRef) {
      const lDx = px - 48;
      const lDz = pz + 28;
      const lMax = Math.min(renderDistance + 75, 290);
      const showLotus = activeSeason !== 'winter' && lDx * lDx + lDz * lDz <= lMax * lMax;
      if (lotusInstRef.visible !== showLotus) lotusInstRef.visible = showLotus;
      if (padInstRef.visible !== showLotus) padInstRef.visible = showLotus;
    }
    if (flowerInstRef) {
      const showFlowers = (activeSeason === 'summer' || activeSeason === 'spring') && quality !== 'low';
      if (flowerInstRef.visible !== showFlowers) flowerInstRef.visible = showFlowers;
    }

    if (lastStreamQuality !== quality || lastStreamSeason !== activeSeason) {
      lastStreamQuality = quality;
      lastStreamSeason = activeSeason;

      const castTrees = quality === 'high' || quality === 'ultra';
      const treeRatio = quality === 'low' ? 0.56 : quality === 'medium' ? 0.8 : 1.0;
      const rockRatio = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1.0;
      const flowerRatio = quality === 'low' ? 0.0 : quality === 'medium' ? 0.55 : 1.0;

      const pineCount = Math.max(1, Math.floor(pineTotalCount * treeRatio));
      if (pineTrunkInstRef) pineTrunkInstRef.count = pineCount;
      for (let i = 0; i < pineTierInsts.length; i++) {
        pineTierInsts[i].visible = quality !== 'low' || i === 0 || i === 2;
        pineTierInsts[i].castShadow = castTrees;
        pineTierInsts[i].count = pineCount;
      }

      const chinarCount = Math.max(1, Math.floor(chinarTotalCount * treeRatio));
      if (chinarTrunkInstRef) chinarTrunkInstRef.count = chinarCount;
      for (let i = 0; i < chinarClusterInsts.length; i++) {
        chinarClusterInsts[i].visible = quality !== 'low' || i < 2;
        chinarClusterInsts[i].castShadow = castTrees;
        chinarClusterInsts[i].count = chinarCount;
      }

      if (rockInstRef) rockInstRef.count = Math.max(1, Math.floor(rockTotalCount * rockRatio));
      if (flowerInstRef) flowerInstRef.count = Math.floor(flowerTotalCount * flowerRatio);
      if (lampFrameInstRef) lampFrameInstRef.castShadow = quality === 'ultra';

      // Reduce expensive bump-map fragment lookups on Low Android preset
      terrainMat.bumpScale = quality === 'low' ? 0 : quality === 'medium' ? 0.22 : 0.38;
      roadMatAsphalt.bumpScale = quality === 'low' ? 0 : 0.09;
      roadMatCobble.bumpScale = quality === 'low' ? 0 : 0.16;
    }
  };

  // 8. Interactive Zone Beacons (Garages, Outfit Shops, Kahwa, Safehouses)
  const zoneBeacons: WorldRefs['zoneBeacons'] = [];
  INTERACTABLE_ZONES.forEach((z) => {
    const colHex =
      z.kind === 'gondola'
        ? '#ef4444'
        : z.kind === 'police_station'
          ? '#3b82f6'
          : z.kind === 'fuel'
            ? '#f97316'
            : z.kind === 'restaurant'
              ? '#ec4899'
              : z.kind === 'garage'
                ? '#38bdf8'
                : z.kind === 'hotel' || z.kind === 'motel'
                  ? '#facc15'
                  : z.kind === 'medical'
                    ? '#10b981'
                    : z.kind === 'shop' || z.kind === 'bakery' || z.kind === 'grocery' || z.kind === 'mobile'
                      ? '#f59e0b'
                      : z.kind === 'kahwa'
                        ? '#34d399'
                        : z.kind === 'school'
                          ? '#a3e635'
                          : z.kind === 'sports'
                            ? '#22d3ee'
                            : z.kind === 'army_camp'
                              ? '#84cc16'
                              : z.kind === 'construction'
                                ? '#fb923c'
                                : z.kind === 'railway'
                                  ? '#facc15'
                                  : '#c084fc';
    const baseColor = new THREE.Color(colHex);
    const mat = new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.68, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.85, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    const y =
      z.kind === 'safehouse' && z.x > -80 && z.x < -30
        ? WATER_LEVEL + 0.5
        : z.kind === 'gondola'
          ? groundHeightAt(z.x, z.z) + 0.92
          : groundHeightAt(z.x, z.z) + 0.35;
    ring.position.set(z.x, y, z.z);
    scene.add(ring);
    zoneBeacons.push({ id: z.id, mesh: ring, baseColor, kind: z.kind });
  });

  // Mission start beacons
  const missionBeacons: WorldRefs['missionBeacons'] = [];
  MISSIONS.forEach((m) => {
    const mat = new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.6, 4), mat);
    const y = Math.max(WATER_LEVEL + 0.5, groundHeightAt(m.startX, m.startZ));
    cone.position.set(m.startX, y + 4.0, m.startZ);
    cone.rotation.x = Math.PI;
    scene.add(cone);
    missionBeacons.push({ id: m.id, mesh: cone });
  });

  // Active Mission Objective Beacon
  const objectiveBeacon = new THREE.Group();
  const objRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.4, 32),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  objRing.rotation.x = -Math.PI / 2;
  const objBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 2.6, 42, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  objBeam.position.y = 21;
  objectiveBeacon.add(objRing, objBeam);
  objectiveBeacon.visible = false;
  scene.add(objectiveBeacon);

  // Active GPS Destination Beacon (Cyan Sky Pillar)
  const gpsBeacon = new THREE.Group();
  const gpsRing = new THREE.Mesh(
    new THREE.RingGeometry(3.6, 4.8, 28),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  gpsRing.rotation.x = -Math.PI / 2;
  const gpsBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 2.0, 68, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
  );
  gpsBeam.position.y = 34;
  gpsBeacon.add(gpsRing, gpsBeam);
  gpsBeacon.visible = false;
  scene.add(gpsBeacon);

  // 9. Weather Particles (Crystalline Snow & Wind-Slanted Rain Streaks wrapped around camera)
  const snowCount = 900;
  const snowArr = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowArr[i * 3] = (Math.random() - 0.5) * 90;
    snowArr[i * 3 + 1] = Math.random() * 44;
    snowArr[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      color: '#f8fafc',
      map: textures.snowFlake,
      size: 0.55,
      transparent: true,
      opacity: 0.9,
      alphaTest: 0.04,
      depthWrite: false,
    }),
  );
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  scene.add(snowPoints);

  const rainCount = 850;
  const rainArr = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 78;
    const ry = Math.random() * 42;
    const rz = (Math.random() - 0.5) * 78;
    const i6 = i * 6;
    rainArr[i6] = rx;
    rainArr[i6 + 1] = ry;
    rainArr[i6 + 2] = rz;
    rainArr[i6 + 3] = rx - 0.14;
    rainArr[i6 + 4] = ry - 0.92;
    rainArr[i6 + 5] = rz - 0.06;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainArr, 3));
  const rainPoints = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: '#cbe2ff', transparent: true, opacity: 0.45, depthWrite: false }),
  );
  rainPoints.frustumCulled = false;
  rainPoints.visible = false;
  scene.add(rainPoints);

  return {
    colliders,
    waterMat,
    skyMat,
    sunLight,
    hemiLight,
    fillLight,
    wallNightMat,
    houseboatWindowMat,
    lampBulbMat,
    zoneBeacons,
    missionBeacons,
    objectiveBeacon,
    gpsBeacon,
    snowPoints,
    rainPoints,
    snowGeo,
    rainGeo,
    eagles,
    horses,
    landmarkLights,
    gondola,
    policeSystem,
    interiors,
    civicWorld,
    railway,
    newsSystem,
    kunzerTown,
    applySeason,
    setSurfaceWetness: (wetness: number, rainStrength: number, windTime: number) => {
      wetRoadUniform.value = wetness;
      terrainWetnessUniform.value = wetness;
      waterMat.uniforms.uRainStrength.value = rainStrength;
      windTimeUniform.value = windTime;
    },
    streamWorld,
    updateGhantaGharClock: (timeOfDay: number, elapsed: number) => {
      const hands = ghantaGharGroup.userData.clockHands as
        | { hours: THREE.Object3D[]; minutes: THREE.Object3D[]; seconds: THREE.Object3D[] }
        | undefined;
      if (!hands) return;
      const hrs = ((timeOfDay % 12) + 12) % 12;
      const mins = ((timeOfDay * 60) % 60 + 60) % 60;
      const secs = (elapsed % 60);
      const hAng = -(hrs / 12) * Math.PI * 2;
      const mAng = -(mins / 60) * Math.PI * 2;
      const sAng = -(secs / 60) * Math.PI * 2;
      for (let i = 0; i < hands.hours.length; i++) {
        hands.hours[i].rotation.z = hAng;
        hands.minutes[i].rotation.z = mAng;
        hands.seconds[i].rotation.z = sAng;
      }
    },
  };
}
