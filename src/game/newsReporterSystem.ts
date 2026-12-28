import * as THREE from 'three';
import type { CharacterCustomization, InteractableZone, VehicleKind } from './types';
import { groundHeightAt, type ColliderBox } from './worldMath';
import type { ProceduralTextureSet } from './textures';
import {
  createCharacterRig,
  createKashmiriHouse,
  createMarketStall,
  type CharacterRig,
} from './models';
import {
  KOSHUR_NAMES,
  REPORTER_BROADCAST_SCRIPTS,
  type NewsTopic,
  type NpcVoicePersona,
} from './koshurDialogue';

export interface NewsCrewUnit {
  id: string;
  locationId: string;
  locationName: string;
  channelName: string;
  channelColor: string;
  topic: NewsTopic;
  reporterGender: 'male' | 'female';
  reporterPersona: NpcVoicePersona;
  reporterName: string;
  reporterRig: CharacterRig;
  reporterPos: THREE.Vector3;
  reporterYaw: number;
  cameramanRig: CharacterRig;
  cameramanName: string;
  cameramanPos: THREE.Vector3;
  cameramanYaw: number;
  guestRig: CharacterRig;
  guestPersona: NpcVoicePersona;
  guestName: string;
  guestRoleLabel: string;
  guestPos: THREE.Vector3;
  guestYaw: number;
  scriptIdx: number;
  turnIdx: number;
  turnTimer: number;
  speakingSide: 'reporter' | 'guest';
  blinkTimer: number;
  isPlayerInterviewActive: boolean;
  lastBroadcastSpokenAt: number;
}

export interface NewsReporterSystem {
  crews: NewsCrewUnit[];
  vehicleSpawns: Array<{ kind: VehicleKind; x: number; z: number; yaw: number; color?: string }>;
  interactZones: InteractableZone[];
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  setCrewInterviewActive: (crewId: string | null) => void;
}

interface CrewLocationSpec {
  id: string;
  locationId: string;
  locationName: string;
  channelName: string;
  channelColor: string;
  topic: NewsTopic;
  female: boolean;
  x: number;
  z: number;
  facingYaw: number;
  guestPersona: NpcVoicePersona;
  guestRoleLabel: string;
  vanOffset?: { dx: number; dz: number; yaw: number };
}

const CREW_SPECS: CrewLocationSpec[] = [
  {
    id: 'crew_nowgam',
    locationId: 'nowgam_railway',
    locationName: 'Nawgam Railway Station',
    channelName: 'KASHMIR LIVE',
    channelColor: '#b91c1c',
    topic: 'traffic',
    female: false,
    x: -102,
    z: 248,
    facingYaw: Math.PI * 0.25,
    guestPersona: 'rail_staff',
    guestRoleLabel: 'Station Commuter',
    vanOffset: { dx: 11, dz: -4, yaw: Math.PI * 0.5 },
  },
  {
    id: 'crew_lal_chowk',
    locationId: 'lal_chowk',
    locationName: 'Srinagar Lal Chowk',
    channelName: 'DAL NEWS',
    channelColor: '#1d4ed8',
    topic: 'market',
    female: true,
    x: -146,
    z: 103,
    facingYaw: -Math.PI * 0.35,
    guestPersona: 'shopkeeper',
    guestRoleLabel: 'Lal Chowk Merchant',
    vanOffset: { dx: -12, dz: 6, yaw: 0 },
  },
  {
    id: 'crew_rajbagh',
    locationId: 'rajbagh',
    locationName: 'Rajbagh',
    channelName: 'CHINAR TV',
    channelColor: '#047857',
    topic: 'opinion',
    female: false,
    x: -74,
    z: 162,
    facingYaw: Math.PI * 0.65,
    guestPersona: 'man',
    guestRoleLabel: 'Rajbagh Resident',
    vanOffset: { dx: -9, dz: -7, yaw: Math.PI / 2 },
  },
  {
    id: 'crew_dal_lake',
    locationId: 'dal_gate',
    locationName: 'Dal Lake',
    channelName: 'VALLEY 24x7',
    channelColor: '#b45309',
    topic: 'tourism',
    female: true,
    x: -24,
    z: 96,
    facingYaw: Math.PI * 0.15,
    guestPersona: 'tourist',
    guestRoleLabel: 'Dal Lake Visitor',
    vanOffset: { dx: -11, dz: 8, yaw: Math.PI / 2 },
  },
  {
    id: 'crew_gulmarg',
    locationId: 'gulmarg',
    locationName: 'Gulmarg',
    channelName: 'KASHMIR LIVE',
    channelColor: '#b91c1c',
    topic: 'weather',
    female: true,
    x: -322,
    z: -217,
    facingYaw: Math.PI * 0.4,
    guestPersona: 'tourist',
    guestRoleLabel: 'Snow Tourist',
    vanOffset: { dx: 12, dz: 5, yaw: -Math.PI * 0.25 },
  },
  {
    id: 'crew_tangmarg',
    locationId: 'tangmarg',
    locationName: 'Tangmarg',
    channelName: 'DAL NEWS',
    channelColor: '#1d4ed8',
    topic: 'traffic',
    female: false,
    x: -288,
    z: -164,
    facingYaw: Math.PI * 0.8,
    guestPersona: 'driver',
    guestRoleLabel: 'Taxi Driver',
  },
  {
    id: 'crew_kunzer',
    locationId: 'kunzer',
    locationName: 'Kunzer',
    channelName: 'CHINAR TV',
    channelColor: '#047857',
    topic: 'festival',
    female: true,
    x: -246,
    z: -112,
    facingYaw: -Math.PI * 0.2,
    guestPersona: 'woman',
    guestRoleLabel: 'Kunzer Local',
  },
  {
    id: 'crew_baramulla',
    locationId: 'baramulla',
    locationName: 'Baramulla',
    channelName: 'VALLEY 24x7',
    channelColor: '#b45309',
    topic: 'opinion',
    female: false,
    x: -452,
    z: -12,
    facingYaw: Math.PI * 0.5,
    guestPersona: 'elder',
    guestRoleLabel: 'Baramulla Elder',
    vanOffset: { dx: 10, dz: -9, yaw: 0 },
  },
  {
    id: 'crew_sopore',
    locationId: 'sopore',
    locationName: 'Sopore',
    channelName: 'KASHMIR LIVE',
    channelColor: '#b91c1c',
    topic: 'market',
    female: true,
    x: -460,
    z: -110,
    facingYaw: Math.PI * 0.35,
    guestPersona: 'shopkeeper',
    guestRoleLabel: 'Apple Trader',
  },
  {
    id: 'crew_budgam',
    locationId: 'budgam',
    locationName: 'Budgam',
    channelName: 'DAL NEWS',
    channelColor: '#1d4ed8',
    topic: 'sports',
    female: false,
    x: -272,
    z: 252,
    facingYaw: -Math.PI * 0.45,
    guestPersona: 'athlete',
    guestRoleLabel: 'Budgam Youth',
    vanOffset: { dx: -11, dz: 6, yaw: Math.PI / 2 },
  },
];

function buildBudgamTown(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
) {
  const budgamGroup = new THREE.Group();
  budgamGroup.name = 'BudgamTownChunk';

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#d8d4ca',
    roughness: 0.85,
  });

  // Town plaza cobblestones at (-276, 256)
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(16.5, 17, 0.34, 24),
    new THREE.MeshStandardMaterial({ map: textures.cobble, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  plaza.position.set(-276, groundHeightAt(-276, 256) + 0.04, 256);
  plaza.receiveShadow = true;
  budgamGroup.add(plaza);

  const houses: Array<[number, number, number, number, number, number, string]> = [
    [-264, 238, 12.5, 8.6, 9.5, 0, '#5a6c75'],
    [-290, 240, 11.5, 8.0, 9.0, 0.15, '#785848'],
    [-292, 272, 13.0, 8.8, 10.0, Math.PI, '#5c7166'],
    [-258, 272, 11.0, 7.6, 8.5, Math.PI * 0.92, '#6b4e42'],
  ];
  for (const [x, z, w, h, d, yaw, rc] of houses) {
    const mesh = createKashmiriHouse(w, h, d, textures, wallMat, rc);
    const y = groundHeightAt(x, z);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    budgamGroup.add(mesh);
    colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      height: h,
    });
  }

  const stalls: Array<[number, number, number, string]> = [
    [-266, 258, -Math.PI * 0.5, '#fde68a'],
    [-286, 254, Math.PI * 0.5, '#dbeafe'],
  ];
  for (const [x, z, yaw, tint] of stalls) {
    const stall = createMarketStall(textures, tint);
    stall.position.set(x, groundHeightAt(x, z), z);
    stall.rotation.y = yaw;
    budgamGroup.add(stall);
  }

  scene.add(budgamGroup);
}

export function createKashmirNewsReporterSystem(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
): NewsReporterSystem {
  buildBudgamTown(scene, textures, colliders);

  const newsGroup = new THREE.Group();
  newsGroup.name = 'KashmirNewsReporterCrews';
  scene.add(newsGroup);

  const crews: NewsCrewUnit[] = [];
  const vehicleSpawns: Array<{ kind: VehicleKind; x: number; z: number; yaw: number; color?: string }> = [];
  const interactZones: InteractableZone[] = [];

  CREW_SPECS.forEach((spec, idx) => {
    const reporterPersona: NpcVoicePersona = spec.female ? 'reporter_female' : 'reporter_male';
    const reporterNames = KOSHUR_NAMES[reporterPersona];
    const camNames = KOSHUR_NAMES.cameraman;
    const guestNames = KOSHUR_NAMES[spec.guestPersona];

    const reporterName = reporterNames[idx % reporterNames.length];
    const cameramanName = camNames[idx % camNames.length];
    const guestName = guestNames[(idx * 3 + 1) % guestNames.length];

    const repCustom: CharacterCustomization = {
      name: reporterName,
      primaryColor: spec.female ? '#1e293b' : '#0f172a',
      accentColor: spec.female ? '#b91c1c' : spec.channelColor,
      skinTone: '#d9b196',
      headgear: 'none',
      outfitStyle: 'jacket',
    };
    const camCustom: CharacterCustomization = {
      name: cameramanName,
      primaryColor: '#374151',
      accentColor: '#f59e0b',
      skinTone: '#cfa386',
      headgear: 'none',
      outfitStyle: 'jacket',
    };
    const guestCustom: CharacterCustomization = {
      name: guestName,
      primaryColor: ['#4a535e', '#6f4e37', '#354a3f', '#523b4e'][idx % 4],
      accentColor: ['#b45309', '#991b1b', '#047857', '#1d4ed8'][idx % 4],
      skinTone: '#d7af92',
      headgear: spec.guestPersona === 'elder' ? 'karakul' : 'woolen',
      outfitStyle: spec.guestPersona === 'tourist' || spec.guestPersona === 'athlete' ? 'jacket' : 'pheran',
    };

    const reporterRig = createCharacterRig(repCustom, textures, {
      uniformRole: reporterPersona,
      hasExpressiveFace: true,
      reporterChannel: spec.channelName,
      reporterChannelColor: spec.channelColor,
    });
    const cameramanRig = createCharacterRig(camCustom, textures, {
      uniformRole: 'cameraman',
    });
    const guestRig = createCharacterRig(guestCustom, textures, {
      hasExpressiveFace: true,
      uniformRole:
        spec.guestPersona === 'woman'
          ? 'woman'
          : spec.guestPersona === 'tourist'
            ? 'tourist'
            : spec.guestPersona === 'athlete'
              ? 'athlete'
              : undefined,
      isElderKangri: spec.guestPersona === 'elder',
    });

    const rx = spec.x;
    const rz = spec.z;
    const ry = groundHeightAt(rx, rz);
    const reporterPos = new THREE.Vector3(rx, ry, rz);

    // Cameraman stands ~2.5m in front/side aiming camera at reporter & interviewee
    const camX = rx + Math.sin(spec.facingYaw) * 2.55;
    const camZ = rz + Math.cos(spec.facingYaw) * 2.55;
    const camY = groundHeightAt(camX, camZ);
    const cameramanPos = new THREE.Vector3(camX, camY, camZ);
    const cameramanYaw = Math.atan2(rx - camX, rz - camZ);

    // Interviewee stands ~1.35m to reporter's side facing reporter & camera
    const sideAngle = spec.facingYaw + Math.PI * 0.48;
    const gx = rx + Math.sin(sideAngle) * 1.35;
    const gz = rz + Math.cos(sideAngle) * 1.35;
    const gy = groundHeightAt(gx, gz);
    const guestPos = new THREE.Vector3(gx, gy, gz);
    const guestYaw = Math.atan2(rx - gx, rz - gz);

    reporterRig.root.position.copy(reporterPos);
    reporterRig.root.rotation.y = spec.facingYaw;

    cameramanRig.root.position.copy(cameramanPos);
    cameramanRig.root.rotation.y = cameramanYaw;

    guestRig.root.position.copy(guestPos);
    guestRig.root.rotation.y = guestYaw;

    newsGroup.add(reporterRig.root, cameramanRig.root, guestRig.root);

    if (spec.vanOffset) {
      vehicleSpawns.push({
        kind: 'news_van',
        x: rx + spec.vanOffset.dx,
        z: rz + spec.vanOffset.dz,
        yaw: spec.vanOffset.yaw,
        color: '#f8fafc',
      });
    }

    interactZones.push({
      id: `news_zone_${spec.id}`,
      name: `${spec.channelName} Live Crew · ${spec.locationName}`,
      kind: 'news',
      x: rx,
      z: rz,
      radius: 4.5,
      description: `${spec.channelName} live broadcast reporting at ${spec.locationName}`,
    });

    const matchingScriptIdx = Math.max(
      0,
      REPORTER_BROADCAST_SCRIPTS.findIndex((s) => s.topic === spec.topic),
    );

    crews.push({
      id: spec.id,
      locationId: spec.locationId,
      locationName: spec.locationName,
      channelName: spec.channelName,
      channelColor: spec.channelColor,
      topic: spec.topic,
      reporterGender: spec.female ? 'female' : 'male',
      reporterPersona,
      reporterName,
      reporterRig,
      reporterPos,
      reporterYaw: spec.facingYaw,
      cameramanRig,
      cameramanName,
      cameramanPos,
      cameramanYaw,
      guestRig,
      guestPersona: spec.guestPersona,
      guestName,
      guestRoleLabel: spec.guestRoleLabel,
      guestPos,
      guestYaw,
      scriptIdx: matchingScriptIdx,
      turnIdx: 0,
      turnTimer: 1.5 + (idx % 4) * 1.1,
      speakingSide: 'reporter',
      blinkTimer: 1.8 + idx * 0.4,
      isPlayerInterviewActive: false,
      lastBroadcastSpokenAt: -99,
    });
  });

  const setCrewInterviewActive = (crewId: string | null) => {
    for (const c of crews) {
      c.isPlayerInterviewActive = c.id === crewId;
    }
  };

  const update = (dt: number, elapsed: number, playerX: number, playerZ: number) => {
    for (let i = 0; i < crews.length; i++) {
      const c = crews[i];
      const dx = c.reporterPos.x - playerX;
      const dz = c.reporterPos.z - playerZ;
      const distSq = dx * dx + dz * dz;

      // LOD skip far animations > 75m
      if (distSq > 75 * 75) continue;

      const phase = elapsed + i * 1.37;

      // Natural blinking for expressive reporter & guest eyes
      c.blinkTimer -= dt;
      if (c.blinkTimer <= 0) {
        c.blinkTimer = 2.6 + ((i * 1.7 + elapsed) % 2.4);
      }
      const blinkClosed = c.blinkTimer < 0.14 ? Math.sin((c.blinkTimer / 0.14) * Math.PI) : 0;
      const lidAngle = -0.82 + blinkClosed * 0.92;
      if (c.reporterRig.leftEyelid) c.reporterRig.leftEyelid.rotation.x = lidAngle;
      if (c.reporterRig.rightEyelid) c.reporterRig.rightEyelid.rotation.x = lidAngle;
      if (c.guestRig.leftEyelid) c.guestRig.leftEyelid.rotation.x = lidAngle;
      if (c.guestRig.rightEyelid) c.guestRig.rightEyelid.rotation.x = lidAngle;

      // Cameraman ON AIR red tally glow
      if (c.cameramanRig.tallyMat) {
        const pulse = 0.8 + 0.9 * Math.abs(Math.sin(elapsed * 4.2 + i));
        c.cameramanRig.tallyMat.emissiveIntensity = c.isPlayerInterviewActive ? 2.6 : pulse;
      }
      c.cameramanRig.spine.rotation.x = Math.sin(phase * 0.8) * 0.03;

      // Reporter & guest conversational posture + microphone handing animation
      const reporterSpeaking = c.speakingSide === 'reporter';
      const targetArmX = c.isPlayerInterviewActive
        ? reporterSpeaking
          ? -0.68
          : -0.96
        : reporterSpeaking
          ? -0.68
          : -0.88;
      const targetArmY = c.isPlayerInterviewActive
        ? 0.08
        : reporterSpeaking
          ? 0.05
          : 0.42;
      const targetForearmX = reporterSpeaking ? -1.25 : -0.78;

      c.reporterRig.rightArm.rotation.x += (targetArmX - c.reporterRig.rightArm.rotation.x) * Math.min(1, dt * 6);
      c.reporterRig.rightArm.rotation.y += (targetArmY - c.reporterRig.rightArm.rotation.y) * Math.min(1, dt * 6);
      c.reporterRig.rightForearm.rotation.x += (targetForearmX - c.reporterRig.rightForearm.rotation.x) * Math.min(1, dt * 6);

      // Expressive free hand gesture & head nod
      c.reporterRig.leftArm.rotation.x = reporterSpeaking ? -0.34 + Math.sin(phase * 3.1) * 0.14 : -0.1;
      c.reporterRig.leftForearm.rotation.x = reporterSpeaking ? -0.58 + Math.cos(phase * 2.6) * 0.12 : -0.18;
      c.reporterRig.spine.rotation.x = Math.sin(phase * 1.4) * 0.03;

      if (c.isPlayerInterviewActive) {
        const toPlayerYaw = Math.atan2(playerX - c.reporterPos.x, playerZ - c.reporterPos.z);
        c.reporterRig.root.rotation.y = toPlayerYaw;
        c.reporterRig.head.rotation.y = 0;
        c.reporterRig.head.rotation.x = Math.sin(phase * 2.1) * 0.04;
      } else {
        c.reporterRig.root.rotation.y = c.reporterYaw;
        // Reporter turns slightly toward guest when guest speaks, or toward camera when reporting live
        const targetHeadY = reporterSpeaking ? Math.sin(phase * 0.9) * 0.1 : 0.42;
        c.reporterRig.head.rotation.y += (targetHeadY - c.reporterRig.head.rotation.y) * Math.min(1, dt * 5);
        c.reporterRig.head.rotation.x = Math.sin(phase * 2.3) * (reporterSpeaking ? 0.05 : 0.03);
      }

      // Eyebrow expressiveness on active speaker
      const browLift = reporterSpeaking ? Math.max(0, Math.sin(phase * 3.4)) * 0.005 : 0;
      if (c.reporterRig.leftBrow) c.reporterRig.leftBrow.position.y = 0.044 + browLift;
      if (c.reporterRig.rightBrow) c.reporterRig.rightBrow.position.y = 0.044 + browLift;

      // Guest animated nodding & hand gesture while responding
      const guestSpeaking = !c.isPlayerInterviewActive && !reporterSpeaking;
      c.guestRig.head.rotation.x = guestSpeaking
        ? Math.sin(phase * 3.2) * 0.06
        : Math.sin(phase * 1.8) * 0.05;
      c.guestRig.rightArm.rotation.x = guestSpeaking ? -0.35 + Math.sin(phase * 3.5) * 0.16 : -0.12;
      c.guestRig.rightForearm.rotation.x = guestSpeaking ? -0.62 + Math.cos(phase * 3.0) * 0.14 : -0.16;
      const gBrowLift = guestSpeaking ? Math.max(0, Math.sin(phase * 3.4)) * 0.005 : 0;
      if (c.guestRig.leftBrow) c.guestRig.leftBrow.position.y = 0.044 + gBrowLift;
      if (c.guestRig.rightBrow) c.guestRig.rightBrow.position.y = 0.044 + gBrowLift;
    }
  };

  return {
    crews,
    vehicleSpawns,
    interactZones,
    update,
    setCrewInterviewActive,
  };
}
