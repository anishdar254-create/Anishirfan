import * as THREE from 'three';
import {
  DEFAULT_CONTROL_LAYOUT,
  DEFAULT_CUSTOMIZATION,
  HOTEL_DEFS,
  INTERACTABLE_ZONES,
  KASHMIR_LOCATIONS,
  MISSIONS,
  SHOP_CATALOG,
  VEHICLE_SPECS,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
  isPoliceVehicle,
  type CameraMode,
  type CharacterCustomization,
  type GraphicsQuality,
  type HotelBookingState,
  type HotelDef,
  type HudSnapshot,
  type IndicatorMode,
  type MinimapEntity,
  type MobileControlLayout,
  type SaveData,
  type SeasonKind,
  type ShadowQuality,
  type ShopType,
  type SteeringMode,
  type TargetFps,
  type VehicleKind,
  type WeatherKind,
  type ActiveInterviewHud,
} from './types';
import {
  SpatialColliderGrid,
  closestRoadSurface,
  dalLakeMask,
  groundHeightAt,
  groundNormalAt,
  seededRandom,
  walkableSurfaceHeightAt,
  type ColliderBox,
} from './worldMath';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { createCharacterRig, createVehicleVisual, disposeSharedModelCaches, type CharacterRig, type VehicleVisual } from './models';
import { buildKashmirWorld, type WorldRefs } from './worldBuilder';
import { KashmirAudio } from './audio';
import {
  KOSHUR_NAMES,
  KoshurDialoguePicker,
  type KoshurLine,
  type NpcDialogueCategory,
  type NpcVoicePersona,
} from './koshurDialogue';
import { NpcVoiceManager, type ActiveSpeech } from './npcVoice';
import type { GondolaCabin, GondolaStationDef } from './gondolaSystem';
import type { EnterableBuilding, InteriorDoor, InteriorElevator, InteriorPointAction } from './interiorsSystem';
import type { CivicBuilding, CivicDoor, CivicPointAction, SportArenaDef } from './civicWorldSystem';
import type { KashmirTrainInstance, RailwayBuilding, RailwayDoor, RailwayPointAction } from './railwaySystem';

const SAVE_KEY = 'gta_kashmir_save_v1';

// Module-scope reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _c3 = new THREE.Color();
const _c4 = new THREE.Color();
const _c5 = new THREE.Color();
const _c6 = new THREE.Color();
const _q1 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const TRAFFIC_LOOP_PTS: readonly [number, number][] = [
  [-150, 108], [-32, 100], [52, 106], [128, 104], [162, 42],
  [168, -42], [164, -128], [160, -195], [75, -212], [-24, -196],
  [-115, -155], [-195, -62], [-206, 15], [-176, 68],
];

const HIGHWAY_LOOP_PTS: readonly [number, number][] = [
  [-150, 108], [-116, 162], [-46, 162], [-32, 100], [-150, 108],
  [-214, 84], [-276, 54], [-248, -116], [-290, -168], [-248, -116],
  [-195, -62], [-176, 68],
];

interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  visual: VehicleVisual;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  steer: number;
  health: number;
  color: string;
  isPolice?: boolean;
  isTraffic?: boolean;
  trafficDir?: number;
  trafficIdx?: number;
  trafficRoute?: 'city' | 'highway';
  sirenTimer?: number;
  stuckTimer?: number;
  pitch?: number;
  roll?: number;
  doorsOpen?: boolean;
  doorProgress?: number;
  doorAutoTimer?: number;
  hazardOn?: boolean;
  isBraking?: boolean;
  isReversing?: boolean;
  turnSignal?: 'left' | 'right' | 'none';
  windowsOpen?: boolean;
  windowProgress?: number;
  headlightMode?: 'off' | 'low' | 'high';
  wipersActive?: boolean;
  wiperAngle?: number;
}

interface PedestrianEntity {
  rig: CharacterRig;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  phase: number;
  role: 'stroll' | 'shop' | 'talk' | 'cross' | 'flee';
  pauseTimer: number;
  greeting: string;
  hasKangri?: boolean;
  npcCategory: NpcDialogueCategory;
  voicePersona: NpcVoicePersona;
  npcName: string;
  voiceJitter: number;
  speakCooldown: number;
  stuckTimer?: number;
  floorY?: number;
  indoorRadius?: number;
  mosqueRole?: 'imam' | 'worshipper';
  mosqueActivity?: 'saff' | 'wudu' | 'courtyard';
  blinkTimer?: number;
  blinkProgress?: number;
  isLowPoly?: boolean;
}

export type IntroShotId =
  | 'mountains'
  | 'dal_lake'
  | 'lal_chowk'
  | 'gondola'
  | 'village'
  | 'hero'
  | 'traffic'
  | 'menu_bg';

export interface VirtualInput {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive forward)
  sprint: boolean;
  jump: boolean;
  heliUp: boolean;
  heliDown: boolean;
  handbrake?: boolean;
}

export class KashmirEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onOpenModal: (modal: 'garage' | 'wardrobe' | 'map' | 'missions' | 'shop' | 'hotel' | null) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fog: THREE.FogExp2;
  private textures: ProceduralTextureSet;
  private world: WorldRefs;
  private audio = new KashmirAudio();
  private isSoftwareGl: boolean;

  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private autoSaveTimer = 0;
  private disposed = false;
  private paused = false;

  // Player state
  private started = false;
  private playerRig: CharacterRig;
  private customization: CharacterCustomization = { ...DEFAULT_CUSTOMIZATION };
  private px = -32;
  private py = 2.2;
  private pz = 94;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = Math.PI;
  private onGround = true;
  private inWater = false;
  private walkPhase = 0;
  private health = 100;
  private stamina = 100;
  private cash = 2500;
  private wantedLevel = 0;
  private wantedTimer = 0;
  private bustedTimer = 0;
  private bustedNotice = false;
  private isSitting = false;
  private isCrouching = false;
  private isPraying = false;
  private isAiming = false;
  private attackTimer = 0;
  private waveTimer = 0;
  private graphicsQuality: GraphicsQuality = 'high';
  private shadowQuality: ShadowQuality = 'medium';
  private targetFps: TargetFps = 60;
  private autoQuality = true;
  private renderDistance = 720;
  private controlSensitivity = 1.0;
  private joystickSensitivity = 1.0;
  private cameraSensitivity = 1.0;
  private soundVolume = 1.0;
  private musicVolume = 0.8;
  private controlLayout: MobileControlLayout = { ...DEFAULT_CONTROL_LAYOUT };
  private steeringMode: SteeringMode = 'buttons';
  private reverseGear = false;

  // Camera
  private cameraMode: CameraMode = 'chase';
  private camYawOffset = 0;
  private camPitch = 0.24;
  private smoothCamYawOffset = 0;
  private smoothCamPitch = 0.24;
  private camPos = new THREE.Vector3(-22, 14, 118);
  private camLook = new THREE.Vector3(-32, 3, 92);
  private draggingCam = false;
  private activeCamPointerId: number | null = null;
  private camIdleTimer = 0;
  private manualIndicatorSide: 'none' | 'left' | 'right' = 'none';
  private lastPtrX = 0;
  private lastPtrY = 0;

  // Performance, spatial collision & adaptive resolution state
  private colliderGrid = new SpatialColliderGrid(32);
  private adaptivePr = 1.5;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private maxNpcAllowed = 200;
  private maxTrafficAllowed = 99;
  private frameCounter = 0;
  private lastRenderTime = 0;
  private shadowTimer = 0;
  private streamTimer = 1;
  private lastStreamX = NaN;
  private lastStreamZ = NaN;
  private lastStreamQuality: GraphicsQuality | null = null;
  private autoRestoreStreak = 0;
  private staticMinimapZones: MinimapEntity[] = [];
  private lastSunSnapX = NaN;
  private lastSunSnapZ = NaN;
  private domainWarnTimer = 0;

  // Environment
  private timeOfDay = 9.5; // Golden morning over Dal Lake
  private autoTime = true;
  private weather: WeatherKind = 'clear';
  private season: SeasonKind = 'summer';
  private autoWeather = true;
  private weatherTimer = 75;
  private surfaceWetness = 0;
  private playerHeadlightSpot: THREE.SpotLight;

  // Entities
  private vehicles: VehicleEntity[] = [];
  private activeVehicle: VehicleEntity | null = null;
  private pedestrians: PedestrianEntity[] = [];
  private ownedVehicles: VehicleKind[] = ['sumo', 'kashmir_taxi', 'bike', 'auto', 'shikara'];
  private gondolaPhase1Pass = false;
  private gondolaPhase2Pass = false;
  private activeGondolaCabin: GondolaCabin | null = null;
  private activeGondolaDirection: 'up' | 'down' = 'up';
  private trainTicket: string | null = null;
  private activeTrainRide: { trainId: string; coachNumber: number } | null = null;
  private activeInterviewHud: ActiveInterviewHud | null = null;

  // Missions & progression
  private activeMissionId: string | null = null;
  private missionStepIdx = 0;
  private missionTimeLeft = -1;
  private completedMissions: string[] = [];
  private inventory: Record<string, number> = {};
  private hotelBooking: HotelBookingState | null = null;
  private activeShopMeta: { id: string; name: string; shopType: ShopType } | null = null;
  private activeHotelId: string | null = null;
  private currentInsideBuilding: EnterableBuilding | CivicBuilding | RailwayBuilding | null = null;
  private activeSportState: {
    arena: SportArenaDef;
    playerScore: number;
    opponentScore: number;
    clockSec: number;
    ballsLeft: number;
    ballVx: number;
    ballVy: number;
    ballVz: number;
    bowlingTimer: number;
    ballInFlight: boolean;
    statusText: string;
    cooldown: number;
  } | null = null;

  // Toast
  private toast: { text: string; tone: 'neutral' | 'success' | 'warning'; timer: number } | null = null;
  private sirensActive = false;
  private lastAzanWindow = -1;
  private gpsTarget: { id: string; label: string; x: number; z: number } | null = null;
  private introShot: IntroShotId | null = 'menu_bg';
  private introShotTime = 0;

  // Authentic Kashmiri (Koshur) NPC Voice & Dialogue System
  private npcVoice = new NpcVoiceManager();
  private dialoguePicker = new KoshurDialoguePicker();
  private activeSpeech: ActiveSpeech | null = null;
  private englishSubtitles = true;
  private globalSpeakCooldown = 2.0;
  private groupBanterCooldown = 14.0;
  private pendingReply: { npcIdx: number; line: KoshurLine; timer: number } | null = null;
  private lastWeatherReact: WeatherKind = 'clear';

  // Input state
  private keys = new Set<string>();
  private virtualInput: VirtualInput = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    heliUp: false,
    heliDown: false,
    handbrake: false,
  };

  // Hero facial & secondary motion state (blink, head look, cloth/hair sway)
  private blinkTimer = 3.2;
  private blinkProgress = 0; // 0 = open, >0 animating blink
  private doubleBlinkPending = false;
  private prevPYaw = 0;
  private hairSwayX = 0;
  private hairSwayZ = 0;
  private skirtSwayX = 0;
  private skirtSwayZ = 0;
  private idleLookTimer = 2.6;
  private idleLookYaw = 0;
  private idleLookPitch = 0;

  private hasSavedGame = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onOpenModal: (modal: 'garage' | 'wardrobe' | 'map' | 'missions' | 'shop' | 'hotel' | null) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onOpenModal = onOpenModal;

    // Software WebGL guard per Three.js skill (GPU-string probe)
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.graphicsQuality = this.detectInitialQuality();
    this.staticMinimapZones = INTERACTABLE_ZONES.map((z) => ({
      x: z.x,
      z: z.z,
      kind: z.kind,
      label: z.name,
    }));

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#7db6e6', 0.00014);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color('#7db6e6');

    // Procedural Kashmir Sky-Peak-Valley IBL environment (replaces white-box studio reflections with natural outdoor sky/snow peaks)
    {
      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(28, 24, 16);
      const skyCol = new THREE.Color();
      const envPos = skyGeo.attributes.position as THREE.BufferAttribute;
      const envColors = new Float32Array(envPos.count * 3);
      for (let i = 0; i < envPos.count; i++) {
        const ey = envPos.getY(i) / 28;
        if (ey > 0.14) skyCol.set('#2c6bb8').lerp(_c1.set('#84b9ea'), 1 - Math.min(1, (ey - 0.14) * 1.4));
        else if (ey > -0.02) skyCol.set('#d2e4f2').lerp(_c1.set('#eff5fb'), 0.35);
        else skyCol.set('#2f3f2b').lerp(_c1.set('#1f2c22'), Math.min(1, -ey * 1.4));
        envColors[i * 3] = skyCol.r;
        envColors[i * 3 + 1] = skyCol.g;
        envColors[i * 3 + 2] = skyCol.b;
      }
      skyGeo.setAttribute('color', new THREE.BufferAttribute(envColors, 3));
      const envDome = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 12, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 1.85) }),
      );
      sunDisc.position.set(14, 16, 10);
      envScene.add(envDome, sunDisc);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(envScene, 0.035).texture;
      this.scene.environmentIntensity = 0.38;
      pmrem.dispose();
      skyGeo.dispose();
      (envDome.material as THREE.Material).dispose();
      sunDisc.geometry.dispose();
      (sunDisc.material as THREE.Material).dispose();
    }

    // Pooled dynamic night headlight SpotLight for player vehicle (zero shadow pass overhead)
    this.playerHeadlightSpot = new THREE.SpotLight('#fff4d4', 0, 58, Math.PI * 0.25, 0.52, 1.35);
    this.playerHeadlightSpot.castShadow = false;
    this.playerHeadlightSpot.visible = false;
    this.scene.add(this.playerHeadlightSpot, this.playerHeadlightSpot.target);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 1600);
    this.camera.position.copy(this.camPos);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildKashmirWorld(this.scene, this.textures);
    this.colliderGrid.build(this.world.colliders);
    this.npcVoice.setErrorHandler((msg) => this.showToast(msg, 'warning'));

    // Check existing save
    this.hasSavedGame = this.peekSaveExists();

    // Build ultra-realistic hero Kashmiri male player character & place inside bedroom of Heritage House
    this.playerRig = createCharacterRig(this.customization, this.textures, { isHero: true });
    const homeSpawn = this.world.interiors.playerStartSpawn;
    this.px = homeSpawn.x;
    this.py = homeSpawn.y;
    this.pz = homeSpawn.z;
    this.pYaw = homeSpawn.yaw;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;
    this.scene.add(this.playerRig.root);

    // Spawn rich fleet of Kashmir vehicles & boats + helicopter
    this.spawnInitialVehicles();
    this.spawnPedestrians();

    // Pre-compile shaders for crisp direct tone-mapped rendering (no milky bloom/haze pass)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.updateAtmosphere(0);
    this.pushHudSnapshot();

    this.lastTime = performance.now();
    this.tick();
  }

  private detectInitialQuality(): GraphicsQuality {
    if (this.isSoftwareGl) return 'low';
    const ua = navigator.userAgent || '';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const cores = navigator.hardwareConcurrency || 4;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
    if (isMobile) {
      if (cores <= 4 || mem <= 3) return 'low';
      return 'medium';
    }
    if (cores <= 2) return 'medium';
    return 'high';
  }

  private peekSaveExists(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  private spawnVehicle(
    id: string,
    kind: VehicleKind,
    x: number,
    z: number,
    yaw: number,
    color?: string,
    opts?: { isPolice?: boolean; isTraffic?: boolean; trafficIdx?: number; trafficRoute?: 'city' | 'highway' },
  ): VehicleEntity {
    const spec = VEHICLE_SPECS[kind];
    const paint = color ?? spec.defaultColor;
    const visual = createVehicleVisual(kind, paint, this.textures);
    const [safeX, safeZ] =
      spec.domain === 'land' ? this.resolveColliders(x, z, spec.width * 0.55) : [x, z];
    const y =
      spec.domain === 'water'
        ? WATER_LEVEL - 0.1
        : Math.max(WATER_LEVEL + 0.15, groundHeightAt(safeX, safeZ));
    visual.group.position.set(safeX, y, safeZ);
    visual.group.rotation.order = 'YXZ';
    visual.group.rotation.y = yaw;
    this.scene.add(visual.group);

    const entity: VehicleEntity = {
      id,
      kind,
      visual,
      x: safeX,
      y,
      z: safeZ,
      yaw,
      speed: 0,
      vy: 0,
      steer: 0,
      health: 100,
      color: paint,
      isPolice: opts?.isPolice,
      isTraffic: opts?.isTraffic,
      trafficIdx: opts?.trafficIdx,
      trafficRoute: opts?.trafficRoute,
      sirenTimer: 0,
      stuckTimer: 0,
      pitch: 0,
      roll: 0,
      doorsOpen: false,
      doorProgress: 0,
      doorAutoTimer: 0,
      hazardOn: false,
      isBraking: false,
      isReversing: false,
      turnSignal: 'none',
      windowsOpen: false,
      windowProgress: 0,
      headlightMode: 'low',
      wipersActive: false,
      wiperAngle: 0,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private spawnInitialVehicles() {
    // Dal Gate fleet (immediately visible on spawn!)
    this.spawnVehicle('dal_sumo', 'sumo', -22, 102, -Math.PI / 2, '#ece9e0');
    this.spawnVehicle('dal_taxi', 'kashmir_taxi', -14, 96, -Math.PI / 2, '#16191f');
    this.spawnVehicle('dal_auto', 'auto', -42, 104, Math.PI / 2, '#eab308');
    this.spawnVehicle('dal_shikara_1', 'shikara', -32, 62, 0.2, '#8c2d2d');
    this.spawnVehicle('dal_shikara_2', 'shikara', -22, 60, -0.3, '#1e4b7a');
    this.spawnVehicle('dal_speedboat', 'speedboat', -42, 58, 0.05, '#f1f5f9');

    // Lal Chowk & Residency Road
    this.spawnVehicle('lal_alto', 'alto', -132, 102, -Math.PI / 2, '#c93832');
    this.spawnVehicle('lal_taxi', 'kashmir_taxi', -154, 100, Math.PI / 2, '#16191f');
    this.spawnVehicle('lal_wagonr', 'wagonr', -166, 102, Math.PI / 2, '#3a6a99');
    this.spawnVehicle('lal_thar', 'thar', -144, 120, Math.PI, '#2d3b2e');
    this.spawnVehicle('lal_auto', 'auto', -126, 114, -Math.PI / 2, '#eab308');

    // Old Srinagar narrow lanes (bikes & scooters)
    this.spawnVehicle('old_bike', 'bike', -204, -36, 0, '#1e293b');
    this.spawnVehicle('old_scooter', 'scooter', -194, -22, -Math.PI / 2, '#3b8299');

    // Boulevard Road & Helipad
    this.spawnVehicle('blvd_thar', 'thar', 48, 100, -Math.PI / 2, '#9e2a2b');
    this.spawnVehicle('blvd_bike', 'bike', 82, 108, Math.PI / 2, '#d97706');
    this.spawnVehicle('blvd_heli', 'helicopter', 112, 126, -Math.PI * 0.7, '#d97706');
    this.spawnVehicle('blvd_shikara', 'shikara', 78, 74, 0.4, '#6e2833');

    // Hazratbal Pier & Courtyard
    this.spawnVehicle('haz_shikara', 'shikara', -18, -112, Math.PI, '#264635');
    this.spawnVehicle('haz_sumo', 'sumo', -34, -196, Math.PI / 2, '#ece9e0');

    // Nishat & Shalimar Gardens
    this.spawnVehicle('nishat_alto', 'alto', 174, -46, 0, '#2a6f75');
    this.spawnVehicle('shalimar_wagonr', 'wagonr', 172, -184, 0, '#6c4932');

    // Kunzer market town & Tangmarg pine taxi stand
    this.spawnVehicle('kun_sumo', 'sumo', -244, -112, Math.PI * 0.78, '#ece9e0');
    this.spawnVehicle('kun_auto', 'auto', -254, -120, -Math.PI * 0.22, '#eab308');
    this.spawnVehicle('tang_sumo', 'sumo', -284, -162, Math.PI * 0.78, '#d97706');
    this.spawnVehicle('tang_thar', 'thar', -296, -172, Math.PI * 0.78, '#2d3b2e');
    this.spawnVehicle('tang_bike', 'bike', -288, -176, -Math.PI * 0.22, '#1e293b');

    // Mountain destinations
    this.spawnVehicle('gul_thar', 'thar', -318, -212, 0.5, '#d97706');
    this.spawnVehicle('gul_heli', 'helicopter', -325, -220, 0.9, '#1e4b7a');
    this.spawnVehicle('pah_sumo', 'sumo', 298, 186, -0.6, '#ece9e0');
    this.spawnVehicle('son_thar', 'thar', 302, -288, -1.2, '#2d3b2e');

    // Buses & Heavy Cargo Trucks (Lal Chowk, Boulevard, Kunzer–Tangmarg Highway)
    this.spawnVehicle('lal_bus', 'bus', -108, 102, Math.PI / 2, '#1d4ed8');
    this.spawnVehicle('tang_bus', 'bus', -276, -152, Math.PI * 0.78, '#1e40af');
    this.spawnVehicle('blvd_truck', 'truck', 28, 114, -Math.PI / 2, '#b45309');
    this.spawnVehicle('kun_truck', 'truck', -236, -104, Math.PI * 0.78, '#9a3412');

    // Rajbagh residential avenues, hotels & taxi stand
    this.spawnVehicle('raj_alto', 'alto', -108, 162, Math.PI / 2, '#9e2a2b');
    this.spawnVehicle('raj_taxi', 'kashmir_taxi', -92, 152, -Math.PI / 2, '#16191f');
    this.spawnVehicle('raj_sumo', 'sumo', -86, 166, -Math.PI / 2, '#ece9e0');
    this.spawnVehicle('raj_thar', 'thar', -66, 170, Math.PI, '#264635');
    this.spawnVehicle('raj_auto', 'auto', -96, 154, Math.PI / 2, '#eab308');

    // Player's Traditional Heritage House Carport & Driveway (Starter Car + Motorcycle)
    this.spawnVehicle('home_taxi', 'kashmir_taxi', 4.2, 162.8, Math.PI, '#16191f');
    this.spawnVehicle('home_bike', 'bike', 8.0, 160.2, Math.PI, '#9e2a2b');

    // Full J&K Police Fleet parked at all 4 Police Stations & Highway Checkpoints
    this.spawnVehicle('ps_rajbagh_scorpio', 'police_scorpio', -84, 157, 0, '#f8fafc', { isPolice: true });
    this.spawnVehicle('ps_rajbagh_van', 'police_van', -71, 158, 0.08, '#f8fafc', { isPolice: true });
    this.spawnVehicle('ps_kunzer_bolero', 'police_bolero', -222, -124, -Math.PI * 0.22, '#f1f5f9', { isPolice: true });
    this.spawnVehicle('ps_kunzer_patrol', 'police', -234, -122, Math.PI * 0.78, '#f8fafc', { isPolice: true });
    this.spawnVehicle('ps_tangmarg_gypsy', 'police_gypsy', -300, -184, Math.PI * 0.78, '#ffffff', { isPolice: true });
    this.spawnVehicle('ps_tangmarg_bolero', 'police_bolero', -312, -182, Math.PI * 0.78, '#f1f5f9', { isPolice: true });
    this.spawnVehicle('ps_gulmarg_thar', 'police_thar', -292, -230, Math.PI * 0.78, '#f8fafc', { isPolice: true });
    this.spawnVehicle('ps_gulmarg_gypsy', 'police_gypsy', -304, -228, Math.PI * 0.78, '#ffffff', { isPolice: true });
    this.spawnVehicle('chk_kunzer_police', 'police', -216, -86, Math.PI * 0.78, '#f8fafc', { isPolice: true });
    this.spawnVehicle('chk_tangmarg_scorpio', 'police_scorpio', -263, -140, Math.PI * 0.78, '#f8fafc', { isPolice: true });

    // North Kashmir NH-1 towns & new Police Stations (Magam, Pattan, Baramulla PS, Sopore PS, Handwara)
    this.spawnVehicle('magam_sumo', 'sumo', -270, 58, Math.PI * 0.65, '#475569');
    this.spawnVehicle('magam_auto', 'auto', -284, 52, Math.PI * 0.2, '#eab308');
    this.spawnVehicle('pattan_alto', 'alto', -358, 16, Math.PI * 0.6, '#cbd5e1');
    this.spawnVehicle('pattan_truck', 'truck', -372, 10, -Math.PI * 0.4, '#b45309');
    this.spawnVehicle('ps_baramulla_scorpio', 'police_scorpio', -422, 4, Math.PI * 0.5, '#f8fafc', { isPolice: true });
    this.spawnVehicle('ps_baramulla_bolero', 'police_bolero', -422, -12, Math.PI * 0.5, '#f1f5f9', { isPolice: true });
    this.spawnVehicle('baramulla_bus', 'bus', -454, -8, Math.PI * 0.5, '#1d4ed8');
    this.spawnVehicle('baramulla_wagonr', 'wagonr', -448, -26, -Math.PI * 0.5, '#3a6a99');
    this.spawnVehicle('ps_sopore_gypsy', 'police_gypsy', -432, -118, Math.PI * 0.5, '#ffffff', { isPolice: true });
    this.spawnVehicle('ps_sopore_police', 'police', -432, -130, Math.PI * 0.5, '#f8fafc', { isPolice: true });
    this.spawnVehicle('sopore_truck', 'truck', -468, -118, Math.PI * 0.5, '#991b1b');
    this.spawnVehicle('sopore_bike', 'bike', -456, -108, 0.2, '#1e293b');
    this.spawnVehicle('handwara_thar', 'thar', -488, -200, Math.PI * 0.25, '#2d3b2e');
    this.spawnVehicle('handwara_alto', 'alto', -498, -210, -Math.PI * 0.35, '#94a3b8');

    // Ambient moving traffic & patrolling police units across Srinagar, Rajbagh, Kunzer & Tangmarg
    this.spawnVehicle('traffic_1', 'alto', -88, 104, Math.PI / 2, '#e2e8f0', { isTraffic: true, trafficIdx: 1, trafficRoute: 'city' });
    this.spawnVehicle('traffic_taxi', 'kashmir_taxi', -138, 106, Math.PI / 2, '#16191f', { isTraffic: true, trafficIdx: 1, trafficRoute: 'city' });
    this.spawnVehicle('traffic_2', 'sumo', 12, 104, Math.PI / 2, '#475569', { isTraffic: true, trafficIdx: 2, trafficRoute: 'city' });
    this.spawnVehicle('traffic_3', 'wagonr', 158, 18, 0, '#7c2d12', { isTraffic: true, trafficIdx: 5, trafficRoute: 'city' });
    this.spawnVehicle('traffic_bus', 'old_tata_bus', -46, 104, Math.PI / 2, '#b91c1c', { isTraffic: true, trafficIdx: 1, trafficRoute: 'city' });
    this.spawnVehicle('traffic_4', 'police_scorpio', -68, 158, -Math.PI / 2, '#f8fafc', { isPolice: true, isTraffic: true, trafficIdx: 2, trafficRoute: 'highway' });
    this.spawnVehicle('traffic_5', 'police_bolero', 40, 106, Math.PI / 2, '#f1f5f9', { isPolice: true, isTraffic: true, trafficIdx: 3, trafficRoute: 'city' });
    this.spawnVehicle('traffic_hwy_1', 'sumo', -235, -105, -Math.PI * 0.25, '#ece9e0', { isTraffic: true, trafficIdx: 8, trafficRoute: 'highway' });
    this.spawnVehicle('traffic_hwy_2', 'tata_709', -265, -20, 0.2, '#b45309', { isTraffic: true, trafficIdx: 7, trafficRoute: 'highway' });

    // School Buses, Army Stallion 6x6 Trucks, Army Jeeps & Construction Tipper/Loaders
    this.world.civicWorld.vehicleSpawns.forEach((vs) => {
      this.spawnVehicle(vs.id, vs.kind, vs.x, vs.z, vs.yaw, vs.color);
    });
    // Kunzer Main Market, Bus Stand & Jamia Masjid parked vehicles
    this.world.kunzerTown.vehicleSpawns.forEach((vs) => {
      this.spawnVehicle(vs.id, vs.kind, vs.x, vs.z, vs.yaw, vs.color);
    });

    // Nawgam Railway Station Forecourt Autos, Sumo Taxis & Passenger Car
    this.world.railway.vehicleSpawns.forEach((vs) => {
      this.spawnVehicle(vs.id, vs.kind, vs.x, vs.z, vs.yaw, vs.color);
    });
  }

  private spawnPedestrians() {
    const rng = seededRandom(7731);
    const hubs: [number, number, number][] = [
      [-150, 108, 34], // Busy Lal Chowk & Ghanta Ghar plaza
      [-120, 112, 14], // Residency Road east shops
      [-78, 162, 18], // Rajbagh residential & hotel district
      [-32, 95, 16], // Dal Gate & Shikara piers
      [-205, -28, 18], // Old Srinagar bazaars
      [-248, -116, 12], // Kunzer Bazaar
      [-290, -168, 12], // Tangmarg Taxi Stand
      [-325, -220, 10], // Gulmarg snow meadow & Gondola tourists
      [62, 114, 14], // Boulevard Road cafes
      [-24, -158, 10], // Hazratbal Shrine
      [182, -42, 10], // Nishat Garden
      [182, -188, 8], // Shalimar Bagh
      [-276, 54, 12], // Magam market
      [-362, 12, 12], // Pattan NH-1 town
      [-452, -16, 16], // Baramulla Jhelum city
      [-462, -114, 14], // Sopore Apple Town
      [-492, -206, 10], // Handwara northern valley
      [10, 144, 8], // Friendly neighbours outside Player's Kashmiri House
    ];
    const colors = ['#6e2833', '#2c3e5e', '#8c4427', '#2f4b3c', '#5b4c3a', '#3d515b', '#b87828', '#334155', '#4c1d95'];
    const accents = ['#c8a96e', '#e5c171', '#d6ccc2', '#9b2226'];
    const hats: CharacterCustomization['headgear'][] = ['karakul', 'woolen', 'turban', 'none'];
    const greetings = [
      'Salaam-u-Alaikum! Welcome to Lal Chowk.',
      'Fresh saffron Kahwa is waiting on Residency Road.',
      'Drive up to Kunzer and Tangmarg for the mountain breeze!',
      'Looking for hand-woven Pashmina? Check the stalls ahead.',
      'Take a Shikara from Dal Gate to visit Char Chinar.',
      'Watch out for buses near Ghanta Ghar roundabout!',
      'Beautiful day in Srinagar today, ji!',
    ];
    const roles: PedestrianEntity['role'][] = ['stroll', 'shop', 'talk', 'cross'];

    const elderColors = ['#4f3828', '#5c6268', '#542029', '#483b32', '#3d3430'];
    const elderGreetings = [
      'Assalam-u-Alaikum beta, winter is cold — this Kangri keeps the bones warm!',
      'Come close, warm your hands near the glowing embers.',
      'In Kashmir, no winter morning is complete without a Kangri and hot Kehwa.',
      'Our grandfathers wove these willow Kangris in the villages near Srinagar.',
    ];
    // Featured Kashmiri Elder Kangri NPCs (placed prominently along village & historic streets)
    const featuredElders: [number, number, number, string, CharacterCustomization['headgear'], boolean][] = [
      [-28, 90, -Math.PI * 0.85, '#4f3828', 'karakul', true],   // Dal Gate promenade right near spawn!
      [-146, 102, Math.PI * 0.65, '#542029', 'woolen', true],   // Lal Chowk Ghanta Ghar
      [-202, -24, Math.PI * 0.2, '#5c6268', 'turban', true],    // Old Srinagar wooden houses
      [-245, -114, -Math.PI * 0.4, '#4f3828', 'karakul', false], // Kunzer Bazaar
      [-288, -166, Math.PI * 0.35, '#542029', 'woolen', false], // Tangmarg pine town
      [-321, -216, Math.PI * 0.15, '#5c6268', 'karakul', false], // Gulmarg snow meadow
      [-334, -226, -Math.PI * 0.35, '#4f3828', 'turban', false], // Gulmarg Gondola Base
    ];
    featuredElders.forEach(([ex, ez, eyaw, col, hat, addLight], idx) => {
      const rig = createCharacterRig(
        {
          name: 'Kashmiri Elder',
          outfitStyle: 'pheran',
          primaryColor: col,
          accentColor: '#362d28',
          headgear: hat,
          skinTone: idx % 2 === 0 ? '#c49674' : '#b78562',
        },
        this.textures,
        { isElderKangri: true, hasKangriLight: addLight },
      );
      const ey = Math.max(WATER_LEVEL + 0.1, groundHeightAt(ex, ez));
      rig.root.position.set(ex, ey, ez);
      rig.root.rotation.y = eyaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: ex,
        z: ez,
        yaw: eyaw,
        homeX: ex,
        homeZ: ez,
        targetX: ex + (rng() - 0.5) * 14,
        targetZ: ez + (rng() - 0.5) * 12,
        speed: 0.72 + rng() * 0.28, // Measured dignified elder stroll
        phase: rng() * 10,
        role: idx % 2 === 0 ? 'stroll' : 'talk',
        pauseTimer: idx % 2 === 0 ? 1.5 : 3.2,
        greeting: elderGreetings[idx % elderGreetings.length],
        hasKangri: true,
        npcCategory: idx === 1 ? 'street' : idx >= 5 ? 'tourist' : 'village',
        voicePersona: 'elder',
        npcName: KOSHUR_NAMES.elder[idx % KOSHUR_NAMES.elder.length],
        voiceJitter: (rng() - 0.5) * 0.08,
        speakCooldown: 4 + rng() * 6,
      });
    });

    hubs.forEach(([hx, hz, count], hubIdx) => {
      const hubCategory: NpcDialogueCategory =
        hubIdx === 0 || hubIdx === 1 || hubIdx === 4 || hubIdx === 5
          ? 'market'
          : hubIdx === 7
            ? 'tourist'
            : hubIdx === 6 || hubIdx === 10 || hubIdx === 11
              ? 'village'
              : hubIdx === 3 || hubIdx === 8
                ? 'driver'
                : 'street';
      for (let i = 0; i < count; i++) {
        const outfitPick = rng();
        const isRandomElder = i % 9 === 0 && rng() > 0.35;
        const isChildNpc = !isRandomElder && i % 11 === 4;
        const outfitStyle: CharacterCustomization['outfitStyle'] = isRandomElder
          ? 'pheran'
          : isChildNpc
            ? (outfitPick > 0.25 ? 'pheran' : 'kurta')
            : hubCategory === 'tourist'
              ? (outfitPick > 0.35 ? 'pheran' : 'jacket')
              : outfitPick > 0.14
                ? 'pheran'
                : outfitPick > 0.04
                  ? 'kurta'
                  : 'jacket';
        const persona: NpcVoicePersona = isRandomElder
          ? 'elder'
          : isChildNpc
            ? 'child'
            : hubCategory === 'tourist'
              ? 'tourist'
              : hubCategory === 'driver' && i % 2 === 0
                ? 'driver'
                : 'man';
        const namePool = KOSHUR_NAMES[persona];
        const rig = createCharacterRig(
          {
            name: isRandomElder ? 'Kashmiri Elder' : isChildNpc ? 'Kashmiri Child' : 'Local',
            outfitStyle,
            primaryColor: isRandomElder
              ? elderColors[Math.floor(rng() * elderColors.length)]
              : colors[Math.floor(rng() * colors.length)],
            accentColor: isRandomElder ? '#362d28' : accents[Math.floor(rng() * accents.length)],
            headgear: isRandomElder
              ? (['karakul', 'woolen', 'turban'][Math.floor(rng() * 3)] as CharacterCustomization['headgear'])
              : hats[Math.floor(rng() * hats.length)],
            skinTone: rng() > 0.5 ? '#c6936c' : '#b57e58',
          },
          this.textures,
          isRandomElder
            ? { isElderKangri: true, hasKangriLight: false }
            : isChildNpc
              ? { isChild: true }
              : undefined,
        );
        const rawX = hx + (rng() - 0.5) * 32;
        const rawZ = hz + (rng() - 0.5) * 24;
        const [x, z] = this.resolveColliders(rawX, rawZ, 0.55);
        const y = Math.max(WATER_LEVEL + 0.1, groundHeightAt(x, z));
        rig.root.position.set(x, y, z);
        this.scene.add(rig.root);
        const role = isRandomElder ? 'stroll' : roles[Math.floor(rng() * roles.length)];
        this.pedestrians.push({
          rig,
          x,
          z,
          yaw: rng() * Math.PI * 2,
          homeX: hx,
          homeZ: hz,
          targetX: hx + (rng() - 0.5) * 28,
          targetZ: hz + (rng() - 0.5) * 20,
          speed: isRandomElder ? 0.78 + rng() * 0.25 : isChildNpc ? 1.85 + rng() * 0.5 : role === 'shop' ? 0.9 : 1.45 + rng() * 1.15,
          phase: rng() * 10,
          role,
          pauseTimer: role === 'talk' || role === 'shop' ? rng() * 3.5 : 0,
          greeting: isRandomElder
            ? elderGreetings[Math.floor(rng() * elderGreetings.length)]
            : greetings[Math.floor(rng() * greetings.length)],
          hasKangri: isRandomElder,
          npcCategory: hubCategory,
          voicePersona: persona,
          npcName: namePool[Math.floor(rng() * namePool.length)],
          voiceJitter: (rng() - 0.5) * 0.1,
          speakCooldown: 3 + rng() * 9,
        });
      }
    });
    // --- J&K Police Officers (station reception, patrolling in/out of all 4 stations & highway checkpoints) ---
    const policePosts: [number, number, number, string, boolean][] = [
      [-78, 150, 0, 'Officer: Welcome to Rajbagh Police Station. Drive safely!', true],
      [-78, 158, 0.2, 'Officer: J&K Police patrols are active across Srinagar.', false],
      [-230, -134, -Math.PI * 0.22, 'Officer: Kunzer Police Station — highway reports logged here.', true],
      [-225, -126, -0.4, 'Officer: Slow down near the Kunzer market bridge.', false],
      [-308, -176, Math.PI * 0.78, 'Officer: Tangmarg PS — snow chains recommended past this point.', true],
      [-302, -182, 2.2, 'Officer: Tourist checkpost ahead on the Gulmarg climb.', false],
      [-298, -222, Math.PI * 0.78, 'Officer: Gulmarg Police Station — emergency ski rescue ready.', true],
      [-292, -228, 1.9, 'Officer: Enjoy the Gondola! Call 112 for any help.', false],
      [-222, -88, 0.8, 'Checkpoint Officer: Papers clear — proceed to Kunzer!', false],
      [-269, -142, 0.8, 'Checkpoint Officer: Safe journey toward Tangmarg & Gulmarg!', false],
      [-428, -4, Math.PI * 0.5, 'Officer: Baramulla Police HQ — Jhelum patrol on duty.', true],
      [-424, -8, Math.PI * 0.4, 'Officer: Keep your lane along the NH-1 Baramulla bridge.', false],
      [-438, -124, Math.PI * 0.5, 'Officer: Sopore Police Station — Apple Town is calm today.', true],
      [-434, -120, Math.PI * 0.35, 'Officer: Safe drive onward toward Handwara!', false],
    ];
    policePosts.forEach(([px, pz, pyaw, greeting, inside], idx) => {
      const rig = createCharacterRig(
        {
          name: 'J&K Police',
          outfitStyle: 'jacket',
          primaryColor: '#8d7548', // Authentic khaki uniform
          accentColor: '#6f5c36',
          headgear: 'none',
          skinTone: idx % 2 === 0 ? '#c49370' : '#b78562',
        },
        this.textures,
        { uniformRole: 'police' },
      );
      const y = Math.max(WATER_LEVEL + 0.1, groundHeightAt(px, pz));
      rig.root.position.set(px, y, pz);
      rig.root.rotation.y = pyaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: px,
        z: pz,
        yaw: pyaw,
        homeX: px,
        homeZ: pz,
        targetX: inside ? px : px + (idx % 2 === 0 ? 4 : -4),
        targetZ: inside ? pz : pz + 6,
        speed: inside ? 0.5 : 1.15,
        phase: rng() * 10,
        role: inside ? 'talk' : 'stroll',
        pauseTimer: inside ? 4.5 : 1.2,
        greeting,
        npcCategory: 'police',
        voicePersona: 'police',
        npcName: KOSHUR_NAMES.police[idx % KOSHUR_NAMES.police.length],
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 4 + rng() * 6,
      });
    });

    // --- Traffic Police Officers at Major Working Signal Junctions ---
    const trafficPosts: [number, number, string][] = [
      [-143, 104, 'Traffic Police: Follow the green signal at Lal Chowk!'],
      [-37, 96, 'Traffic Police: Keep Dal Gate lane clear for buses & taxis.'],
      [-76, 157, 'Traffic Police: Welcome to Rajbagh — mind the crossing!'],
      [121, 101, 'Traffic Police: Smooth flow along Boulevard East.'],
    ];
    trafficPosts.forEach(([tx, tz, greeting]) => {
      const rig = createCharacterRig(
        {
          name: 'Traffic Police',
          outfitStyle: 'jacket',
          primaryColor: '#f1f5f9', // Crisp white traffic uniform shirt
          accentColor: '#1e3a8a',
          headgear: 'none',
          skinTone: '#c6936c',
        },
        this.textures,
        { uniformRole: 'traffic_police' },
      );
      const y = Math.max(WATER_LEVEL + 0.1, groundHeightAt(tx, tz));
      rig.root.position.set(tx, y, tz);
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: tx,
        z: tz,
        yaw: 0,
        homeX: tx,
        homeZ: tz,
        targetX: tx,
        targetZ: tz,
        speed: 0.4,
        phase: rng() * 10,
        role: 'talk',
        pauseTimer: 8,
        greeting,
        npcCategory: 'police',
        voicePersona: 'police',
        npcName: KOSHUR_NAMES.police[Math.floor(rng() * KOSHUR_NAMES.police.length)],
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 4 + rng() * 6,
      });
    });

    // --- Gulmarg Alpine Tourists (colorful winter puffer jackets & beanies) ---
    const touristColors = ['#ef4444', '#0284c7', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'];
    touristColors.forEach((col, i) => {
      const tx = -325 + Math.cos(i * 1.1) * 14;
      const tz = -220 + Math.sin(i * 1.1) * 12;
      const rig = createCharacterRig(
        {
          name: 'Tourist',
          outfitStyle: 'jacket',
          primaryColor: col,
          accentColor: '#f8fafc',
          headgear: 'woolen',
          skinTone: i % 2 === 0 ? '#dfb89b' : '#c99874',
        },
        this.textures,
      );
      const y = Math.max(WATER_LEVEL + 0.1, groundHeightAt(tx, tz));
      rig.root.position.set(tx, y, tz);
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: tx,
        z: tz,
        yaw: rng() * Math.PI * 2,
        homeX: -325,
        homeZ: -220,
        targetX: -325 + (rng() - 0.5) * 24,
        targetZ: -220 + (rng() - 0.5) * 20,
        speed: 1.25 + rng() * 0.45,
        phase: rng() * 10,
        role: i % 2 === 0 ? 'stroll' : 'talk',
        pauseTimer: i % 2 === 0 ? 0 : 2.5,
        greeting: 'Tourist: What an incredible view of the Gulmarg snow & Gondola!',
        npcCategory: 'tourist',
        voicePersona: 'tourist',
        npcName: KOSHUR_NAMES.tourist[i % KOSHUR_NAMES.tourist.length],
        voiceJitter: (rng() - 0.5) * 0.08,
        speakCooldown: 3 + rng() * 5,
      });
    });

    // --- Kashmiri Women NPCs in Traditional Embroidered Pheran & Draped Headscarf/Dupatta ---
    const womanColors = ['#7f1d1d', '#0f766e', '#6b21a8', '#9a3412', '#1e40af', '#4d7c0f', '#be185d'];
    const womanScarves = ['#f5e6cc', '#fde68a', '#fecdd3', '#bae6fd', '#e9d5ff', '#dcfce7'];
    const womanGreetings = [
      'Assalam-u-Alaikum! The pashmina & embroidery stalls here are handmade.',
      'Have you tried the warm Wazwan Rogan Josh & Noon Chai today?',
      'Baramulla and Sopore apples are sweetest right off the orchard carts!',
      'Such fresh mountain air from the valley peaks this morning.',
    ];
    const womanHubs: [number, number][] = [
      [-144, 112],
      [-156, 102],
      [-74, 160],
      [-36, 94],
      [-20, -152],
      [-244, -118],
      [-274, 56],
      [-360, 14],
      [-450, -18],
      [-460, -112],
      [-490, -204],
      [-136, 100],
    ];
    womanHubs.forEach(([wx, wz], idx) => {
      const rig = createCharacterRig(
        {
          name: 'Kashmiri Woman',
          outfitStyle: 'pheran',
          primaryColor: womanColors[idx % womanColors.length],
          accentColor: womanScarves[idx % womanScarves.length],
          headgear: 'none',
          skinTone: idx % 2 === 0 ? '#dfb89b' : '#cfa07e',
        },
        this.textures,
        { uniformRole: 'woman' },
      );
      const y = Math.max(WATER_LEVEL + 0.1, groundHeightAt(wx, wz));
      rig.root.position.set(wx, y, wz);
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: wx,
        z: wz,
        yaw: rng() * Math.PI * 2,
        homeX: wx,
        homeZ: wz,
        targetX: wx + (rng() - 0.5) * 14,
        targetZ: wz + (rng() - 0.5) * 12,
        speed: 1.05 + rng() * 0.35,
        phase: rng() * 10,
        role: idx % 2 === 0 ? 'shop' : 'stroll',
        pauseTimer: idx % 2 === 0 ? rng() * 3.0 : 0,
        greeting: womanGreetings[idx % womanGreetings.length],
        npcCategory: idx % 3 === 0 ? 'market' : idx % 3 === 1 ? 'village' : 'street',
        voicePersona: 'woman',
        npcName: KOSHUR_NAMES.woman[idx % KOSHUR_NAMES.woman.length],
        voiceJitter: (rng() - 0.5) * 0.08,
        speakCooldown: 3 + rng() * 5,
      });
    });

    // --- Interior Shopkeepers, Hotel Receptionists, Guards, Guests & Family Households ---
    this.world.interiors.npcs.forEach((npc, idx) => {
      const rig = createCharacterRig(
        {
          name: npc.name,
          outfitStyle: 'pheran',
          primaryColor: npc.shirtHex,
          accentColor: npc.isWoman ? '#fde68a' : '#475569',
          headgear: npc.isElder ? 'karakul' : 'none',
          skinTone: idx % 2 === 0 ? '#d8ad8c' : '#c69572',
        },
        this.textures,
        {
          uniformRole: npc.isWoman ? 'woman' : undefined,
          isElderKangri: npc.isElder,
          isChild: npc.isChild,
          hasKangriLight: npc.hasKangri,
        },
      );
      rig.root.position.set(npc.x, npc.y, npc.z);
      rig.root.rotation.y = npc.yaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: npc.x,
        z: npc.z,
        yaw: npc.yaw,
        homeX: npc.x,
        homeZ: npc.z,
        targetX: npc.x,
        targetZ: npc.z,
        speed: npc.wanderRadius > 1.0 ? 0.75 : 0.45,
        phase: rng() * 10,
        role: 'talk',
        pauseTimer: 2 + rng() * 4,
        greeting: `${npc.name}: Welcome inside!`,
        hasKangri: npc.hasKangri,
        npcCategory: npc.category,
        voicePersona: npc.persona,
        npcName: npc.name,
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 2.5 + rng() * 4,
        floorY: npc.y,
        indoorRadius: npc.wanderRadius,
      });
    });

    // --- Teachers, Students, Athletes, Referees, Army Soldiers, Construction Crew & Mosque Jamaat ---
    this.world.civicWorld.npcs.forEach((npc, idx) => {
      const isMosqueRole = npc.uniformRole === 'imam' || npc.uniformRole === 'worshipper';
      const mosqueActivity: PedestrianEntity['mosqueActivity'] = isMosqueRole
        ? npc.id.startsWith('jamia_wudu')
          ? 'wudu'
          : npc.id.startsWith('jamia_visitor')
            ? 'courtyard'
            : 'saff'
        : undefined;
      const rig = createCharacterRig(
        {
          name: npc.name,
          outfitStyle: isMosqueRole ? 'pheran' : 'jacket',
          primaryColor: npc.shirtHex,
          accentColor: isMosqueRole ? '#d4b483' : '#334155',
          headgear: 'none',
          skinTone: idx % 2 === 0 ? '#d8ad8c' : '#c69572',
        },
        this.textures,
        {
          uniformRole: npc.uniformRole,
          isChild: npc.isChild,
          isElderKangri: npc.isElder && !isMosqueRole,
        },
      );
      if (mosqueActivity === 'saff') {
        if (rig.leftShoe) rig.leftShoe.visible = false;
        if (rig.rightShoe) rig.rightShoe.visible = false;
      }
      rig.root.position.set(npc.x, npc.y, npc.z);
      rig.root.rotation.y = npc.yaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: npc.x,
        z: npc.z,
        yaw: npc.yaw,
        homeX: npc.x,
        homeZ: npc.z,
        targetX: npc.x,
        targetZ: npc.z,
        speed: npc.uniformRole === 'soldier' || npc.uniformRole === 'athlete' ? 1.15 : 0.72,
        phase: rng() * 10,
        role: 'talk',
        pauseTimer: 1.5 + rng() * 3.5,
        greeting: isMosqueRole ? `${npc.name}: Assalam-u-Alaikum! Peace be upon you.` : `${npc.name}: Adaab!`,
        npcCategory: npc.category,
        voicePersona: npc.persona,
        npcName: npc.name,
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 3.0 + rng() * 4.5,
        floorY: npc.y,
        indoorRadius: npc.wanderRadius,
        mosqueRole: isMosqueRole ? (npc.uniformRole as 'imam' | 'worshipper') : undefined,
        mosqueActivity,
      });
    });

    // --- Nawgam Railway Station Staff, TTE, RPF Security, Kahwa Vendor & Passengers ---
    this.world.railway.npcs.forEach((npc, idx) => {
      const rig = createCharacterRig(
        {
          name: npc.name,
          outfitStyle: npc.isWoman || npc.isElder || !npc.uniformRole ? 'pheran' : 'jacket',
          primaryColor: npc.shirtHex,
          accentColor: '#d97706',
          headgear: npc.isElder ? 'karakul' : 'none',
          skinTone: idx % 2 === 0 ? '#d8ad8c' : '#c69572',
        },
        this.textures,
        {
          uniformRole: npc.uniformRole,
          isElderKangri: npc.isElder,
        },
      );
      rig.root.position.set(npc.x, npc.y, npc.z);
      rig.root.rotation.y = npc.yaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: npc.x,
        z: npc.z,
        yaw: npc.yaw,
        homeX: npc.x,
        homeZ: npc.z,
        targetX: npc.x,
        targetZ: npc.z,
        speed: npc.uniformRole === 'tte' || npc.uniformRole === 'police' ? 1.05 : 0.72,
        phase: rng() * 10,
        role: 'talk',
        pauseTimer: 1.5 + rng() * 3.5,
        greeting: `${npc.name}: Adaab!`,
        npcCategory: npc.category,
        voicePersona: npc.persona,
        npcName: npc.name,
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 3.0 + rng() * 4.5,
        floorY: npc.y,
        indoorRadius: npc.wanderRadius,
      });
    });

    // --- Kunzer, Baramulla Vendors, Shoppers, Orchard Keepers & Jamia Masjid Elders ---
    this.world.kunzerTown.npcs.forEach((npc, idx) => {
      const rig = createCharacterRig(
        {
          name: npc.name,
          outfitStyle: 'pheran',
          primaryColor: npc.pheranHex,
          accentColor: npc.accentHex,
          headgear: npc.headgear,
          skinTone: idx % 2 === 0 ? '#d8ad8c' : '#c69572',
        },
        this.textures,
        {
          uniformRole: npc.isWoman ? 'woman' : undefined,
          isElderKangri: npc.hasKangri,
          hasKangriLight: npc.id === 'kunzer_vendor_chai',
        },
      );
      rig.root.position.set(npc.x, npc.y, npc.z);
      rig.root.rotation.y = npc.yaw;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: npc.x,
        z: npc.z,
        yaw: npc.yaw,
        homeX: npc.x,
        homeZ: npc.z,
        targetX: npc.x,
        targetZ: npc.z,
        speed: npc.isElder ? 0.65 : 0.95,
        phase: rng() * 10,
        role: npc.role,
        pauseTimer: 2.0 + rng() * 3.5,
        greeting: `${npc.name}: ${npc.greeting}`,
        hasKangri: npc.hasKangri,
        npcCategory: npc.category,
        voicePersona: npc.persona,
        npcName: npc.name,
        voiceJitter: (rng() - 0.5) * 0.06,
        speakCooldown: 3.0 + rng() * 4.0,
        floorY: npc.y,
        indoorRadius: npc.wanderRadius,
      });
    });

    this.applyGraphicsQuality(this.graphicsQuality, true);
  }

  // --- Public API for React UI ---
  startGame(loadSaved: boolean) {
    this.audio.unlock();
    if (loadSaved && this.hasSavedGame) {
      this.loadGame();
    } else {
      const home = this.world.interiors.playerStartSpawn;
      this.px = home.x;
      this.py = home.y;
      this.pz = home.z;
      this.pYaw = home.yaw;
      this.camYawOffset = 0;
      this.smoothCamYawOffset = 0;
      this.camPos.set(home.x, home.y + 2.2, home.z + 2.6);
      this.camLook.set(home.x, home.y + 1.5, home.z);
    }
    this.started = true;
    this.showToast(
      loadSaved && this.hasSavedGame
        ? 'Welcome back to Kashmir!'
        : 'Welcome home! Explore your Kashmiri House, open doors, or head downstairs to your car & bike.',
      'neutral',
    );
    this.pushHudSnapshot();
  }

  setVirtualInput(partial: Partial<VirtualInput>) {
    Object.assign(this.virtualInput, partial);
  }

  setControlSensitivity(val: number) {
    const clamped = THREE.MathUtils.clamp(Number(val) || 1.0, 0.5, 2.0);
    this.controlSensitivity = clamped;
    this.joystickSensitivity = clamped;
    this.cameraSensitivity = clamped;
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setJoystickSensitivity(val: number) {
    this.joystickSensitivity = THREE.MathUtils.clamp(Number(val) || 1.0, 0.5, 2.0);
    this.controlSensitivity = this.joystickSensitivity;
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setCameraSensitivity(val: number) {
    this.cameraSensitivity = THREE.MathUtils.clamp(Number(val) || 1.0, 0.4, 2.2);
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setSoundVolume(val: number) {
    this.soundVolume = THREE.MathUtils.clamp(Number(val), 0, 1);
    this.audio.setSfxVolume(this.soundVolume);
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setMusicVolume(val: number) {
    this.musicVolume = THREE.MathUtils.clamp(Number(val), 0, 1);
    this.audio.setMusicVolume(this.musicVolume);
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setControlLayout(layout: MobileControlLayout) {
    this.controlLayout = {
      leftX: THREE.MathUtils.clamp(Number(layout.leftX) || 0, -140, 160),
      leftY: THREE.MathUtils.clamp(Number(layout.leftY) || 0, -160, 80),
      rightX: THREE.MathUtils.clamp(Number(layout.rightX) || 0, -160, 140),
      rightY: THREE.MathUtils.clamp(Number(layout.rightY) || 0, -160, 80),
      scale: THREE.MathUtils.clamp(Number(layout.scale) || 1, 0.78, 1.25),
    };
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  saveControlSettings() {
    this.saveGame(true);
    this.audio.playChime('success');
    this.showToast('Control settings saved', 'success');
    this.pushHudSnapshot();
  }

  setSteeringMode(mode: SteeringMode) {
    this.steeringMode = mode;
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  toggleReverseGear() {
    if (!this.activeVehicle || VEHICLE_SPECS[this.activeVehicle.kind].domain !== 'land') return;
    this.reverseGear = !this.reverseGear;
    this.audio.playChime('enter');
    this.showToast(this.reverseGear ? 'Gear: REVERSE (R)' : 'Gear: DRIVE (D)', 'neutral');
    this.pushHudSnapshot();
  }

  toggleFirstPersonCamera() {
    this.cameraMode = this.cameraMode === 'cockpit' ? 'chase' : 'cockpit';
    const label =
      this.cameraMode === 'cockpit'
        ? this.activeVehicle || this.activeGondolaCabin
          ? 'Interior Cockpit (1st Person)'
          : 'First-Person View'
        : 'Third-Person View';
    this.showToast(`Camera: ${label}`, 'neutral');
    this.pushHudSnapshot();
  }

  triggerEnterExit() {
    this.audio.unlock();
    this.handleEnterExitVehicle();
  }

  getActiveShopMeta() {
    return this.activeShopMeta;
  }

  getActiveHotelDef(): HotelDef | null {
    if (!this.activeHotelId) return null;
    return HOTEL_DEFS.find((h) => h.id === this.activeHotelId) ?? null;
  }

  private getNearestCivicTarget():
    | { kind: 'civic_point'; point: CivicPointAction; label: string }
    | { kind: 'civic_door'; door: CivicDoor; label: string }
    | null {
    let bestPt: CivicPointAction | null = null;
    let bestPtDist = Infinity;
    for (const pt of this.world.civicWorld.points) {
      if (Math.abs(pt.y - this.py) > 2.2) continue;
      const d = Math.hypot(pt.x - this.px, pt.z - this.pz);
      if (d < pt.radius && d < bestPtDist) {
        bestPtDist = d;
        bestPt = pt;
      }
    }
    if (bestPt) {
      return {
        kind: 'civic_point',
        point: bestPt,
        label: `Press E — ${bestPt.label}`,
      };
    }

    let bestDoor: CivicDoor | null = null;
    let bestDoorDist = 2.4;
    for (const d of this.world.civicWorld.doors) {
      if (Math.abs(d.worldY - (this.py + 1.0)) > 1.55) continue;
      const dist = Math.hypot(d.worldX - this.px, d.worldZ - this.pz);
      if (dist < bestDoorDist) {
        bestDoorDist = dist;
        bestDoor = d;
      }
    }
    if (bestDoor) {
      return {
        kind: 'civic_door',
        door: bestDoor,
        label: `Press E — ${bestDoor.isOpen ? 'Close' : 'Open'} ${bestDoor.label}`,
      };
    }

    return null;
  }

  private getNearestRailwayTarget():
    | { kind: 'train'; train: KashmirTrainInstance; coachNumber: number; label: string }
    | { kind: 'rail_point'; point: RailwayPointAction; label: string }
    | { kind: 'rail_door'; door: RailwayDoor; label: string }
    | null {
    const board = this.world.railway.getBoardableTrainNear(this.px, this.py, this.pz);
    if (board) {
      return {
        kind: 'train',
        train: board.train,
        coachNumber: board.coachNumber,
        label: `Press E — Board ${board.train.name} (Coach ${board.coachNumber})`,
      };
    }

    for (const pt of this.world.railway.actionPoints) {
      if (Math.abs(pt.y - this.py) > 2.2) continue;
      if (Math.hypot(pt.x - this.px, pt.z - this.pz) < pt.radius) {
        return {
          kind: 'rail_point',
          point: pt,
          label: pt.kind === 'ticket'
            ? this.trainTicket
              ? `Press E — Ticket Counter (${this.trainTicket} Pass Ready · Upgrade)`
              : `Press E — ${pt.label}`
            : `Press E — ${pt.label}`,
        };
      }
    }

    for (const d of this.world.railway.doors) {
      if (Math.abs(d.worldY - (this.py + 1.0)) > 1.8) continue;
      if (Math.hypot(d.worldX - this.px, d.worldZ - this.pz) < 2.5) {
        return {
          kind: 'rail_door',
          door: d,
          label: `Press E — ${d.isOpen ? 'Close' : 'Open'} ${d.label}`,
        };
      }
    }

    return null;
  }

  private getNearestInteriorTarget():
    | { kind: 'elevator'; elevator: InteriorElevator; label: string }
    | { kind: 'point'; point: InteriorPointAction; label: string }
    | { kind: 'door'; door: InteriorDoor; label: string }
    | null {
    // 1. Check nearby elevator call points
    for (const ev of this.world.interiors.elevators) {
      for (const cp of ev.callPoints) {
        if (Math.hypot(cp.x - this.px, cp.z - this.pz) < 2.25 && Math.abs(cp.y - this.py) < 1.35) {
          const nextFloor = ev.targetFloor === 1 ? 2 : 1;
          return {
            kind: 'elevator',
            elevator: ev,
            label: ev.moving ? 'Elevator Moving…' : `Press E — Ride Elevator → Floor ${nextFloor}`,
          };
        }
      }
      if (
        Math.hypot(ev.worldX - this.px, ev.worldZ - this.pz) < 1.65 &&
        Math.abs(ev.baseY + ev.currentY - this.py) < 1.4
      ) {
        const nextFloor = ev.targetFloor === 1 ? 2 : 1;
        return {
          kind: 'elevator',
          elevator: ev,
          label: ev.moving ? 'Elevator Moving…' : `Press E — Elevator Ride → Floor ${nextFloor}`,
        };
      }
    }

    // 2. Check interior point actions (shop counters, hotel receptions, bedroom beds, kitchen tea)
    let bestPt: InteriorPointAction | null = null;
    let bestPtDist = Infinity;
    for (const pt of this.world.interiors.points) {
      if (Math.abs(pt.y - this.py) > 1.45) continue;
      const d = Math.hypot(pt.x - this.px, pt.z - this.pz);
      if (d < pt.radius && d < bestPtDist) {
        bestPtDist = d;
        bestPt = pt;
      }
    }
    if (bestPt) {
      return {
        kind: 'point',
        point: bestPt,
        label: `Press E — ${bestPt.label}`,
      };
    }

    // 3. Check nearest hinged door (front doors, room doors, bathroom doors, balcony doors)
    let bestDoor: InteriorDoor | null = null;
    let bestDoorDist = 2.35;
    for (const d of this.world.interiors.doors) {
      if (Math.abs(d.worldY - (this.py + 1.0)) > 1.45) continue;
      const dist = Math.hypot(d.worldX - this.px, d.worldZ - this.pz);
      if (dist < bestDoorDist) {
        bestDoorDist = dist;
        bestDoor = d;
      }
    }
    if (bestDoor) {
      return {
        kind: 'door',
        door: bestDoor,
        label: `Press E — ${bestDoor.isOpen ? 'Close' : 'Open'} ${bestDoor.label}`,
      };
    }

    return null;
  }

  private openShopByZoneOrPoint(id: string, name: string, kindOrType: string) {
    const typeMap: Record<string, ShopType> = {
      shop: 'clothing',
      clothing: 'clothing',
      bakery: 'bakery',
      grocery: 'grocery',
      medical: 'medical',
      mobile: 'mobile',
      restaurant: 'restaurant',
      kahwa: 'tea_stall',
      tea_stall: 'tea_stall',
    };
    const shopType = typeMap[kindOrType] ?? 'grocery';
    this.activeShopMeta = { id, name, shopType };
    this.onOpenModal('shop');
    this.pushHudSnapshot();
  }

  private openHotelById(hotelId: string) {
    const def = HOTEL_DEFS.find((h) => h.id === hotelId);
    if (!def) return;
    this.activeHotelId = def.id;
    this.onOpenModal('hotel');
    this.pushHudSnapshot();
  }

  buyShopItem(shopType: ShopType, itemId: string) {
    const list = SHOP_CATALOG[shopType];
    const item = list.find((i) => i.id === itemId);
    if (!item) return;
    if (item.isWardrobeTrigger) {
      this.onOpenModal('wardrobe');
      return;
    }
    if (this.cash < item.price) {
      this.showToast(`Need ₹${item.price} for ${item.name}`, 'warning');
      this.pushHudSnapshot();
      return;
    }
    this.cash -= item.price;
    if (item.cashBonus) {
      this.cash += item.cashBonus;
    }
    if (item.isStorable) {
      this.inventory[item.id] = (this.inventory[item.id] ?? 0) + 1;
      this.audio.playChime('success');
      this.showToast(`Bought ${item.name} — added to Bag`, 'success');
    } else {
      if (item.heal) this.health = Math.min(100, this.health + item.heal);
      if (item.stamina) this.stamina = Math.min(100, this.stamina + item.stamina);
      this.audio.playChime('heal');
      this.showToast(`Enjoyed ${item.name}! Health & Stamina boosted`, 'success');
    }
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  useInventoryItem(itemId: string) {
    const count = this.inventory[itemId] ?? 0;
    if (count <= 0) return;
    let foundDef = null as (typeof SHOP_CATALOG)[ShopType][number] | null;
    for (const cat of Object.values(SHOP_CATALOG)) {
      const hit = cat.find((x) => x.id === itemId);
      if (hit) {
        foundDef = hit;
        break;
      }
    }
    if (!foundDef) return;
    if (count === 1) delete this.inventory[itemId];
    else this.inventory[itemId] = count - 1;
    if (foundDef.heal) this.health = Math.min(100, this.health + foundDef.heal);
    if (foundDef.stamina) this.stamina = Math.min(100, this.stamina + foundDef.stamina);
    this.audio.playChime('heal');
    this.showToast(`Used ${foundDef.name} (+Health / +Stamina)`, 'success');
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  bookHotelRoom(hotelId: string) {
    const def = HOTEL_DEFS.find((h) => h.id === hotelId);
    if (!def) return;
    if (this.hotelBooking && this.hotelBooking.hotelId === hotelId) {
      this.showToast(`Room ${this.hotelBooking.roomNumber} is already booked — Key ${this.hotelBooking.keyCode}`, 'neutral');
      return;
    }
    if (this.cash < def.roomPrice) {
      this.showToast(`Need ₹${def.roomPrice} to book a room at ${def.name}`, 'warning');
      return;
    }
    this.cash -= def.roomPrice;
    const roomNo = def.floors === 2 ? '201' : '101';
    const keyCode = `#KSH-${Math.floor(100 + Math.random() * 899)}`;
    this.hotelBooking = {
      hotelId: def.id,
      hotelName: def.name,
      tier: def.tier,
      roomNumber: roomNo,
      keyCode,
      bookedAtHour: Math.round(this.timeOfDay),
    };
    this.audio.playChime('success');
    this.saveGame(true);
    this.showToast(`Room ${roomNo} booked! Key ${keyCode} issued — head inside to rest`, 'success');
    this.pushHudSnapshot();
  }

  sleepInHotelRoom(hotelId?: string) {
    const targetId = hotelId ?? this.hotelBooking?.hotelId;
    if (!this.hotelBooking || (targetId && this.hotelBooking.hotelId !== targetId)) {
      this.showToast('Book a room at Reception first to receive your room key!', 'warning');
      if (targetId) this.openHotelById(targetId);
      return;
    }
    this.health = 100;
    this.stamina = 100;
    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.timeOfDay = 7.5;
    this.audio.playChime('success');
    this.saveGame(true);
    this.onOpenModal(null);
    this.showToast(`Slept in Room ${this.hotelBooking.roomNumber} at ${this.hotelBooking.hotelName} — Morning restored & Saved!`, 'success');
    this.pushHudSnapshot();
  }

  checkOutHotel() {
    if (!this.hotelBooking) return;
    const prevName = this.hotelBooking.hotelName;
    this.hotelBooking = null;
    this.audio.playChime('enter');
    this.saveGame(true);
    this.showToast(`Checked out from ${prevName}. Thank you for visiting!`, 'neutral');
    this.pushHudSnapshot();
  }

  triggerInteract() {
    this.audio.unlock();
    if (this.activeTrainRide) {
      this.exitTrain();
      return;
    }
    if (this.activeGondolaCabin) {
      this.exitGondola();
      return;
    }
    if (this.activeVehicle) {
      const zone = this.findNearestZone();
      if (zone?.kind === 'fuel') {
        this.refuelVehicle();
        return;
      }
      if (zone?.kind === 'garage') {
        this.onOpenModal('garage');
        return;
      }
      this.handleEnterExitVehicle();
      return;
    }

      if (this.activeSportState) {
        this.triggerSportAction();
        return;
      }

      const railwayTarget = this.getNearestRailwayTarget();
      if (railwayTarget) {
        if (railwayTarget.kind === 'train') {
          this.boardTrain(railwayTarget.train, railwayTarget.coachNumber);
          return;
        }
        if (railwayTarget.kind === 'rail_door') {
          const d = railwayTarget.door;
          d.isOpen = !d.isOpen;
          d.collider.disabled = d.isOpen;
          this.audio.playChime('enter');
          this.showToast(`${d.label} ${d.isOpen ? 'opened' : 'closed'}`, 'neutral');
          this.pushHudSnapshot();
          return;
        }
        if (railwayTarget.kind === 'rail_point') {
          const pt = railwayTarget.point;
          if (pt.kind === 'ticket') {
            this.buyTrainTicket(this.trainTicket === 'Baramulla' ? 'Banihal' : 'Baramulla', this.trainTicket === 'Baramulla' ? 120 : 90);
            return;
          }
          if (pt.kind === 'kahwa') {
            this.openShopByZoneOrPoint('kahwa_lal', 'Nowgam Platform Kahwa Stall', 'tea_stall');
            return;
          }
        }
      }

      const civicTarget = this.getNearestCivicTarget();
      if (civicTarget) {
        if (civicTarget.kind === 'civic_door') {
          const d = this.world.civicWorld.toggleDoor(civicTarget.door.id);
          if (d) {
            this.audio.playChime('enter');
            this.showToast(`${d.label} ${d.isOpen ? 'opened' : 'closed'}`, 'neutral');
            this.pushHudSnapshot();
          }
          return;
        }
        const pt = civicTarget.point;
        if (pt.kind === 'bell') {
          const bl = this.world.civicWorld.ringBell(pt.targetId);
          if (bl) {
            this.audio.playChime('success');
            this.showToast(`${bl.label} ringing — students assembling!`, 'success');
            this.pushHudSnapshot();
          }
          return;
        }
        if (pt.kind === 'gate') {
          const g = this.world.civicWorld.toggleGate(pt.targetId);
          if (g) {
            this.audio.playChime('enter');
            this.showToast(`${g.label} ${g.isOpen ? 'OPENED' : 'CLOSED'}`, 'neutral');
            this.pushHudSnapshot();
          }
          return;
        }
        if (pt.kind === 'sports') {
          const arena = this.world.civicWorld.sportsArenas.find((a) => a.id === pt.targetId);
          if (arena) {
            this.startSportMatch(arena);
            return;
          }
        }
        if (pt.kind === 'mosque') {
          this.triggerMosquePrayer();
          return;
        }
        if ((pt.kind === 'army_camp' || pt.kind === 'construction') && pt.missionId) {
          this.startMission(pt.missionId);
          return;
        }
      }

      const interiorTarget = this.getNearestInteriorTarget();
    if (interiorTarget) {
      if (interiorTarget.kind === 'elevator') {
        const ev = this.world.interiors.triggerElevator(interiorTarget.elevator.id);
        if (ev) {
          this.audio.playChime('enter');
          this.showToast(`Elevator heading to Floor ${ev.targetFloor}`, 'neutral');
          this.pushHudSnapshot();
        }
        return;
      }
      if (interiorTarget.kind === 'door') {
        const d = this.world.interiors.toggleDoor(interiorTarget.door.id);
        if (d) {
          this.audio.playChime('enter');
          this.showToast(`${d.label} ${d.isOpen ? 'opened' : 'closed'}`, 'neutral');
          this.pushHudSnapshot();
        }
        return;
      }
      if (interiorTarget.kind === 'point') {
        const pt = interiorTarget.point;
        if (pt.kind === 'shop') {
          this.openShopByZoneOrPoint(pt.buildingId, pt.buildingName, pt.shopType ?? 'grocery');
        } else if (pt.kind === 'hotel' && pt.hotelId) {
          this.openHotelById(pt.hotelId);
        } else if (pt.kind === 'bed') {
          if (pt.hotelId) this.sleepInHotelRoom(pt.hotelId);
          else this.restAtSafehouse();
        } else if (pt.kind === 'tea') {
          this.health = Math.min(100, this.health + 45);
          this.stamina = 100;
          this.audio.playChime('heal');
          this.showToast(`${pt.buildingName}: Shared warm family Noon Chai (+HP & Stamina)!`, 'success');
          this.pushHudSnapshot();
        } else if (pt.kind === 'wardrobe') {
          this.onOpenModal('wardrobe');
          this.pushHudSnapshot();
        }
        return;
      }
    }

    const zone = this.findNearestZone();
    if (zone) {
      if (zone.kind === 'garage') this.onOpenModal('garage');
      else if (
        zone.kind === 'shop' ||
        zone.kind === 'bakery' ||
        zone.kind === 'grocery' ||
        zone.kind === 'medical' ||
        zone.kind === 'mobile' ||
        zone.kind === 'restaurant' ||
        zone.kind === 'kahwa'
      ) {
        this.openShopByZoneOrPoint(zone.id, zone.name, zone.kind);
      } else if (zone.kind === 'hotel' || zone.kind === 'motel') {
        this.openHotelById(zone.id);
      } else if (zone.kind === 'safehouse' || zone.kind === 'house') {
        this.restAtSafehouse();
      } else if (zone.kind === 'police_station') this.visitPoliceStation(zone.id);
      else if (zone.kind === 'fuel') this.refuelVehicle();
      else if (zone.kind === 'sports') {
        const arena = this.world.civicWorld.sportsArenas.find((a) => a.id === zone.id);
        if (arena) this.startSportMatch(arena);
      } else if (zone.kind === 'school') {
        this.startMission('school_bus_route');
      } else if (zone.kind === 'construction') {
        this.startMission('construction_supply_run');
      } else if (zone.kind === 'army_camp') {
        const gate = this.world.civicWorld.gates.find((g) => g.id.startsWith(zone.id));
        if (gate) {
          this.world.civicWorld.toggleGate(gate.id);
          this.audio.playChime('enter');
          this.showToast(`${gate.label} ${gate.isOpen ? 'OPENED' : 'CLOSED'}`, 'neutral');
        } else {
          this.startMission('army_convoy_patrol');
        }
      } else if (zone.kind === 'railway') {
        this.showToast('Nowgam Station: Visit Ticket Counter inside or board trains on Platforms 1 & 2!', 'neutral');
      } else if (zone.kind === 'mosque') {
        this.triggerMosquePrayer();
      } else if (zone.kind === 'gondola') {
        if (zone.id === 'gondola_base') {
          if (!this.gondolaPhase1Pass) this.buyGondolaTicket(1);
          else this.boardGondola(1, 'up');
        } else if (zone.id === 'gondola_kongdoori') {
          if (this.gondolaPhase2Pass) this.boardGondola(2, 'up');
          else this.boardGondola(1, 'down');
        } else if (zone.id === 'gondola_apharwat') {
          this.boardGondola(2, 'down');
        }
      }
      return;
    }
    const mission = this.findNearestMissionStart();
    if (mission) {
      this.startMission(mission.id);
      return;
    }
    const nearVeh = this.findNearestVehicle(6.5);
    if (nearVeh) {
      this.handleEnterExitVehicle();
      return;
    }
    const npc = this.findNearestNpc(4.6);
    if (npc) {
      this.triggerNpcSpeech(this.pedestrians.indexOf(npc), { forceGreet: true, turnToPlayer: true });
      this.pushHudSnapshot();
      return;
    }
    this.handleEnterExitVehicle();
  }

  buyGondolaTicket(phase: 1 | 2 | 'combo') {
    this.audio.unlock();
    if (phase === 1) {
      if (this.gondolaPhase1Pass) {
        this.showToast('You already hold a Phase 1 Gondola pass.', 'neutral');
        return;
      }
      if (this.cash < 740) {
        this.showToast('Need ₹740 for Gulmarg Gondola Phase 1 ticket.', 'warning');
        return;
      }
      this.cash -= 740;
      this.gondolaPhase1Pass = true;
      this.audio.playChime('success');
      this.showToast('Phase 1 Ticket purchased! Press E or tap Board to Kongdoori.', 'success');
    } else if (phase === 2) {
      if (this.gondolaPhase2Pass) {
        this.showToast('You already hold a Phase 2 Apharwat pass.', 'neutral');
        return;
      }
      if (this.cash < 950) {
        this.showToast('Need ₹950 for Phase 2 Apharwat Peak ticket.', 'warning');
        return;
      }
      this.cash -= 950;
      this.gondolaPhase2Pass = true;
      this.audio.playChime('success');
      this.showToast('Phase 2 Summit Ticket purchased! Board cable car to Apharwat Peak.', 'success');
    } else {
      const price =
        (this.gondolaPhase1Pass ? 0 : 740) + (this.gondolaPhase2Pass ? 0 : 950);
      if (price === 0) {
        this.showToast('You already hold the Full Summit Gondola Pass.', 'neutral');
        return;
      }
      if (this.cash < price) {
        this.showToast(`Need ₹${price.toLocaleString('en-IN')} for Full Summit Pass.`, 'warning');
        return;
      }
      this.cash -= price;
      this.gondolaPhase1Pass = true;
      this.gondolaPhase2Pass = true;
      this.audio.playChime('success');
      this.showToast('Full Summit Pass unlocked (Gulmarg ↔ Kongdoori ↔ Apharwat)!', 'success');
    }
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  boardGondola(phase: 1 | 2, direction: 'up' | 'down') {
    this.audio.unlock();
    if (this.activeVehicle) {
      this.activeVehicle = null;
      this.playerRig.root.visible = true;
    }
    if (phase === 1 && !this.gondolaPhase1Pass && direction === 'up') {
      this.showToast('Purchase a Phase 1 ticket (₹740) first.', 'warning');
      return;
    }
    if (phase === 2 && !this.gondolaPhase2Pass && direction === 'up') {
      this.showToast('Purchase a Phase 2 summit ticket (₹950) first.', 'warning');
      return;
    }

    const candidates = this.world.gondola.cabins.filter((c) => c.phase === phase);
    if (candidates.length === 0) return;
    const startT = direction === 'up' ? 0.01 : 0.51;
    let chosen = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      let d = Math.abs(c.t - startT);
      if (d > 0.5) d = 1 - d;
      if (d < bestDist) {
        bestDist = d;
        chosen = c;
      }
    }
    // Snap chosen cabin cleanly to station boarding gate so player gets the full scenic ride
    chosen.t = startT;
    this.activeGondolaCabin = chosen;
    this.activeGondolaDirection = direction;
    this.isSitting = true;
    this.isAiming = false;
    this.playerRig.root.visible = true;
    this.camYawOffset = 0;
    this.smoothCamYawOffset = 0;
    this.cameraMode = 'cockpit';
    this.world.gondola.getCabinSeatWorldPos(chosen, _v1);
    this.px = _v1.x;
    this.py = _v1.y;
    this.pz = _v1.z;
    this.pYaw = chosen.yaw;
    this.pvx = this.pvy = this.pvz = 0;

    const dest =
      phase === 1
        ? direction === 'up'
          ? 'Kongdoori (3,080 m)'
          : 'Gulmarg Base (2,650 m)'
        : direction === 'up'
          ? 'Apharwat Peak (3,980 m)'
          : 'Kongdoori (3,080 m)';
    this.audio.playChime('enter');
    this.showToast(`Boarded ${chosen.color === 'red' ? 'Red' : 'Yellow'} Cabin → ${dest}`, 'success');
    this.pushHudSnapshot();
  }

  exitGondola(autoArrived = false) {
    const cab = this.activeGondolaCabin;
    if (!cab) return;
    const goingUp = this.activeGondolaDirection === 'up';
    const destId: GondolaStationDef['id'] =
      cab.phase === 1
        ? goingUp
          ? 'gondola_kongdoori'
          : 'gondola_base'
        : goingUp
          ? 'gondola_apharwat'
          : 'gondola_kongdoori';
    const originId: GondolaStationDef['id'] =
      cab.phase === 1
        ? goingUp
          ? 'gondola_base'
          : 'gondola_kongdoori'
        : goingUp
          ? 'gondola_kongdoori'
          : 'gondola_apharwat';
    const u = goingUp ? cab.t * 2 : (cab.t - 0.5) * 2;
    const exitId = autoArrived || u >= 0.45 ? destId : originId;
    const exitPos = this.world.gondola.getExitPosition(exitId);
    this.activeGondolaCabin = null;
    this.isSitting = false;
    this.px = exitPos.x;
    this.py = exitPos.y;
    this.pz = exitPos.z;
    this.pYaw = exitPos.yaw;
    this.pvx = this.pvy = this.pvz = 0;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(0, this.pYaw, 0);
    if (this.cameraMode === 'cockpit') this.cameraMode = 'chase';

    const label =
      exitId === 'gondola_apharwat'
        ? 'Apharwat Peak (3,980 m)'
        : exitId === 'gondola_kongdoori'
          ? 'Kongdoori Mid-Station (3,080 m)'
          : 'Gulmarg Phase 1 Base (2,650 m)';
    this.audio.playChime(autoArrived ? 'success' : 'enter');
    this.showToast(autoArrived ? `Arrived at ${label}` : `Exited at ${label}`, autoArrived ? 'success' : 'neutral');
    this.pushHudSnapshot();
  }

  private updateRidingGondola(dt: number) {
    const cab = this.activeGondolaCabin;
    if (!cab) return;
    const goingUp = this.activeGondolaDirection === 'up';
    const u = goingUp ? cab.t * 2 : (cab.t - 0.5) * 2;

    // Auto-disembark gracefully once cabin arrives at station terminal
    if ((goingUp && (cab.t >= 0.492 || cab.t < 0.004)) || (!goingUp && (cab.t >= 0.992 || cab.t < 0.5))) {
      this.exitGondola(true);
      return;
    }

    this.world.gondola.getCabinSeatWorldPos(cab, _v1);
    this.px = _v1.x;
    this.py = _v1.y;
    this.pz = _v1.z;
    this.pYaw = cab.yaw;
    this.pvx = this.pvy = this.pvz = 0;
    this.onGround = true;
    this.inWater = false;

    const rig = this.playerRig;
    rig.root.position.set(this.px, this.py + 0.04, this.pz);
    rig.root.rotation.set(cab.swingX, this.pYaw - Math.PI * 0.5, cab.swingZ);
    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, -0.02, 10, dt);
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, -0.04, 10, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.35, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -1.35, 10, dt);
    rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 1.38, 10, dt);
    rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 1.38, 10, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.25, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.25, 8, dt);
    rig.skirtGroup.rotation.x = THREE.MathUtils.damp(rig.skirtGroup.rotation.x, -0.92, 10, dt);
    rig.head.rotation.y = Math.sin(this.elapsed * 0.45) * 0.22;
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, -0.05, 6, dt);
    // Keep unused warning quiet
    void u;
  }

  buyTrainTicket(destination: string, price: number) {
    if (this.cash < price) {
      this.showToast(`Need ₹${price} for a ${destination} rail ticket`, 'warning');
      return;
    }
    this.cash -= price;
    this.trainTicket = destination;
    this.audio.playChime('success');
    this.saveGame(true);
    this.showToast(`Nowgam Rail Ticket issued: ${destination} (₹${price}) — head to Platforms 1 or 2!`, 'success');
    this.pushHudSnapshot();
  }

  boardTrain(train: KashmirTrainInstance, coachNumber: number) {
    this.activeTrainRide = { trainId: train.id, coachNumber };
    this.isSitting = true;
    this.isAiming = false;
    this.camYawOffset = 0;
    this.smoothCamYawOffset = 0;
    this.cameraMode = 'cockpit';
    this.world.railway.getSeatedWorldPosition(train.id, coachNumber, _v1, _v2);
    this.px = _v1.x;
    this.py = _v1.y;
    this.pz = _v1.z;
    this.pvx = this.pvy = this.pvz = 0;
    this.audio.playChime('enter');
    if (this.trainTicket) {
      this.showToast(`Boarded ${train.name} (Coach ${coachNumber}) · Ticket validated for ${this.trainTicket}`, 'success');
    } else {
      this.showToast(`Boarded ${train.name} (Coach ${coachNumber}) — press C for outside view, E to alight`, 'neutral');
    }
    this.pushHudSnapshot();
  }

  exitTrain() {
    const ride = this.activeTrainRide;
    if (!ride) return;
    this.world.railway.getAlightPosition(ride.trainId, ride.coachNumber, _v1);
    this.activeTrainRide = null;
    this.isSitting = false;
    this.px = _v1.x;
    this.py = _v1.y;
    this.pz = _v1.z;
    this.pvx = this.pvy = this.pvz = 0;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(0, this.pYaw, 0);
    if (this.cameraMode === 'cockpit') this.cameraMode = 'chase';
    this.audio.playChime('enter');
    this.showToast('Stepped off the Kashmir Valley train safely', 'neutral');
    this.pushHudSnapshot();
  }

  private updateRidingTrain(dt: number) {
    const ride = this.activeTrainRide;
    if (!ride) return;
    this.world.railway.getSeatedWorldPosition(ride.trainId, ride.coachNumber, _v1, _v2);
    this.px = _v1.x;
    this.py = _v1.y;
    this.pz = _v1.z;
    this.pvx = this.pvy = this.pvz = 0;
    this.onGround = true;
    this.inWater = false;

    const rig = this.playerRig;
    rig.root.visible = this.cameraMode !== 'cockpit';
    rig.root.position.set(this.px, this.py - 0.92, this.pz);
    rig.root.rotation.set(0, Math.PI, 0);
    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, -0.02, 10, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.35, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -1.35, 10, dt);
    rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 1.38, 10, dt);
    rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 1.38, 10, dt);
  }

  private findNearestNpc(maxDist: number): PedestrianEntity | null {
    let best: PedestrianEntity | null = null;
    let bestD = maxDist;
    for (const p of this.pedestrians) {
      if (!p.rig.root.visible) continue;
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  toggleSit() {
    if (this.activeVehicle || this.inWater) return;
    this.isCrouching = false;
    this.isSitting = !this.isSitting;
    this.showToast(this.isSitting ? 'Resting — press X or move to stand up' : 'Standing up', 'neutral');
    this.pushHudSnapshot();
  }

  toggleCrouch() {
    if (this.activeVehicle || this.inWater) return;
    this.isSitting = false;
    this.isPraying = false;
    this.isCrouching = !this.isCrouching;
    this.showToast(this.isCrouching ? 'Crouching' : 'Standing up', 'neutral');
    this.pushHudSnapshot();
  }

  triggerWave() {
    if (this.activeVehicle || this.inWater) return;
    this.isSitting = false;
    this.isCrouching = false;
    this.isPraying = false;
    this.waveTimer = 2.4;
    this.showToast('Assalam-o-Alaikum!', 'neutral');
    this.pushHudSnapshot();
  }

  startSportMatch(arena: SportArenaDef) {
    this.audio.unlock();
    if (this.activeVehicle) {
      this.handleEnterExitVehicle();
    }
    this.isSitting = false;
    this.activeSportState = {
      arena,
      playerScore: 0,
      opponentScore: arena.sport === 'cricket' ? 16 : arena.sport === 'basketball' ? 10 : 0,
      clockSec: arena.sport === 'football' ? 75 : arena.sport === 'basketball' ? 45 : 60,
      ballsLeft: 6,
      ballVx: 0,
      ballVy: 0,
      ballVz: 0,
      bowlingTimer: 1.5,
      ballInFlight: false,
      statusText:
        arena.sport === 'football'
          ? 'Walk to ball & press J / Kick to score!'
          : arena.sport === 'cricket'
            ? 'Chase 16 runs in 6 balls — press J / Swing!'
            : 'Face hoop & press J / Shoot for 2 or 3 pts!',
      cooldown: 0,
    };
    if (arena.sport === 'cricket') {
      this.px = arena.cx;
      this.pz = arena.cz + 7.2;
      this.pYaw = Math.PI;
      arena.ballMesh.position.set(arena.cx, arena.cy + 1.15, arena.cz - 8.5);
    } else if (arena.sport === 'football') {
      this.px = arena.cx;
      this.pz = arena.cz + 3.2;
      this.pYaw = Math.PI;
      arena.ballMesh.position.set(arena.cx, arena.cy + 0.28, arena.cz);
    } else {
      arena.ballMesh.position.set(this.px + Math.sin(this.pYaw) * 0.85, arena.cy + 0.45, this.pz + Math.cos(this.pYaw) * 0.85);
    }
    arena.updateScoreboard(
      0,
      this.activeSportState.opponentScore,
      arena.sport === 'cricket' ? '6 BALLS LEFT' : `${this.activeSportState.clockSec}s`,
      'MATCH LIVE',
    );
    this.audio.playChime('success');
    this.showToast(`Match started at ${arena.venueName}!`, 'success');
    this.pushHudSnapshot();
  }

  stopSportMatch(silent = false) {
    if (!this.activeSportState) return;
    const { arena } = this.activeSportState;
    arena.ballMesh.position.set(
      arena.cx,
      arena.cy + (arena.sport === 'football' ? 0.28 : 0.24),
      arena.sport === 'cricket' ? arena.cz - 7.5 : arena.cz,
    );
    arena.updateScoreboard(0, 0, 'READY', 'Press E near center to play');
    this.activeSportState = null;
    if (!silent) {
      this.showToast(`Left ${arena.venueName} match.`, 'neutral');
    }
    this.pushHudSnapshot();
  }

  triggerSportAction() {
    const st = this.activeSportState;
    if (!st || st.cooldown > 0) return;
    this.attackTimer = 0.34;
    const a = st.arena;
    if (a.sport === 'football') {
      const dist = Math.hypot(a.ballMesh.position.x - this.px, a.ballMesh.position.z - this.pz);
      if (dist > 4.0) {
        st.statusText = 'Move closer to the football to kick!';
        this.pushHudSnapshot();
        return;
      }
      st.ballVx = Math.sin(this.pYaw) * 16.5;
      st.ballVy = 4.6;
      st.ballVz = Math.cos(this.pYaw) * 16.5;
      st.ballInFlight = true;
      st.cooldown = 0.28;
      this.audio.playChime('enter');
    } else if (a.sport === 'cricket') {
      if (!st.ballInFlight) {
        st.statusText = 'Wait for the bowler to release the ball!';
        this.pushHudSnapshot();
        return;
      }
      const dz = Math.abs(a.ballMesh.position.z - (a.cz + 7.2));
      if (dz < 1.15) {
        st.playerScore += 6;
        st.ballsLeft -= 1;
        st.ballVx = (Math.random() - 0.5) * 8;
        st.ballVy = 12.0;
        st.ballVz = -20.0;
        st.ballInFlight = false;
        st.bowlingTimer = 2.0;
        st.statusText = 'MASSIVE SIXER (+6 Runs)!';
        this.audio.playChime('success');
      } else if (dz < 2.25) {
        st.playerScore += 4;
        st.ballsLeft -= 1;
        st.ballVx = (Math.random() - 0.5) * 9;
        st.ballVy = 3.2;
        st.ballVz = -17.5;
        st.ballInFlight = false;
        st.bowlingTimer = 2.0;
        st.statusText = 'CRACKING FOUR (+4 Runs)!';
        this.audio.playChime('success');
      } else if (dz < 3.45) {
        st.playerScore += 2;
        st.ballsLeft -= 1;
        st.ballVx = 4.5;
        st.ballVy = 2.2;
        st.ballVz = -9.0;
        st.ballInFlight = false;
        st.bowlingTimer = 1.8;
        st.statusText = 'Quick 2 Runs!';
        this.audio.playChime('enter');
      } else {
        st.statusText = 'Swung early — wait closer to crease!';
      }
      st.cooldown = 0.35;
      a.updateScoreboard(st.playerScore, st.opponentScore, `${Math.max(0, st.ballsLeft)} BALLS LEFT`, st.statusText);
    } else if (a.sport === 'basketball' && a.hoops && a.hoops.length > 0) {
      let bestHoop = a.hoops[0];
      let bestDot = -Infinity;
      const fx = Math.sin(this.pYaw);
      const fz = Math.cos(this.pYaw);
      for (const h of a.hoops) {
        const dx = h[0] - this.px;
        const dz = h[2] - this.pz;
        const len = Math.hypot(dx, dz) || 1;
        const dot = (dx / len) * fx + (dz / len) * fz;
        if (dot > bestDot) {
          bestDot = dot;
          bestHoop = h;
        }
      }
      const dist = Math.hypot(bestHoop[0] - this.px, bestHoop[2] - this.pz);
      const accurate = bestDot > 0.72 && dist < 14;
      const pts = dist > 6.2 ? 3 : 2;
      const flightT = 0.75;
      const targetX = accurate ? bestHoop[0] : bestHoop[0] + (Math.random() > 0.5 ? 0.9 : -0.9);
      const targetZ = accurate ? bestHoop[2] : bestHoop[2] + 0.8;
      a.ballMesh.position.set(this.px + fx * 0.65, a.cy + 1.55, this.pz + fz * 0.65);
      st.ballVx = (targetX - a.ballMesh.position.x) / flightT;
      st.ballVz = (targetZ - a.ballMesh.position.z) / flightT;
      st.ballVy = (bestHoop[1] - a.ballMesh.position.y + 0.5 * 14.5 * flightT * flightT) / flightT;
      st.ballInFlight = true;
      st.cooldown = 0.95;
      if (accurate) {
        st.playerScore += pts;
        st.statusText = pts === 3 ? 'DOWNTOWN 3-POINTER! (+3)' : 'SWISH! (+2)';
        this.audio.playChime('success');
      } else {
        st.statusText = 'Off the rim — face hoop squarely!';
        this.audio.playChime('alert');
      }
      a.updateScoreboard(st.playerScore, st.opponentScore, `${Math.ceil(st.clockSec)}s`, st.statusText);
    }
    this.pushHudSnapshot();
  }

  private updateActiveSport(dt: number) {
    const st = this.activeSportState;
    if (!st) return;
    if (this.activeVehicle || Math.hypot(this.px - st.arena.cx, this.pz - st.arena.cz) > st.arena.radius + 9) {
      this.stopSportMatch();
      return;
    }
    if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);

    const a = st.arena;
    const bm = a.ballMesh;
    if (a.sport === 'football') {
      st.clockSec -= dt;
      if (a.keeperMesh) {
        a.keeperMesh.position.x = a.cx + Math.sin(this.elapsed * 2.2) * 2.7;
      }
      // Dribble when touching ball
      const distP = Math.hypot(bm.position.x - this.px, bm.position.z - this.pz);
      if (distP < 1.05 && bm.position.y < a.cy + 0.75) {
        st.ballVx = Math.sin(this.pYaw) * 8.2;
        st.ballVz = Math.cos(this.pYaw) * 8.2;
      }
      bm.position.x += st.ballVx * dt;
      bm.position.z += st.ballVz * dt;
      bm.position.y += st.ballVy * dt;
      st.ballVy -= 15.5 * dt;
      if (bm.position.y <= a.cy + 0.28) {
        bm.position.y = a.cy + 0.28;
        st.ballVy = Math.abs(st.ballVy) > 2.2 ? -st.ballVy * 0.48 : 0;
        st.ballVx *= Math.exp(-1.7 * dt);
        st.ballVz *= Math.exp(-1.7 * dt);
      }
      // Sideline bounds
      if (Math.abs(bm.position.x - a.cx) > 12.2) {
        bm.position.x = a.cx + Math.sign(bm.position.x - a.cx) * 12.2;
        st.ballVx *= -0.7;
      }
      // North Goal Detection
      if (bm.position.z < a.cz - a.goalHalfZ) {
        if (Math.abs(bm.position.x - a.cx) < a.goalHalfW && bm.position.y < a.cy + 2.55) {
          const keeperSave = a.keeperMesh && Math.abs(bm.position.x - a.keeperMesh.position.x) < 0.85;
          if (keeperSave) {
            bm.position.z = a.cz - a.goalHalfZ + 0.6;
            st.ballVz = 9.5;
            st.statusText = 'Keeper saved it! Shoot wide corner!';
            this.audio.playChime('alert');
          } else {
            st.playerScore += 1;
            this.cash += 200;
            bm.position.set(a.cx, a.cy + 0.28, a.cz);
            st.ballVx = st.ballVy = st.ballVz = 0;
            st.statusText = 'GOOOAL! (+₹200)';
            this.audio.playChime('success');
            a.updateScoreboard(st.playerScore, st.opponentScore, `${Math.ceil(st.clockSec)}s`, st.statusText);
          }
        } else {
          bm.position.z = a.cz - a.goalHalfZ + 0.4;
          st.ballVz *= -0.6;
        }
      } else if (bm.position.z > a.cz + a.goalHalfZ) {
        bm.position.z = a.cz + a.goalHalfZ - 0.4;
        st.ballVz *= -0.6;
      }
      if (st.playerScore >= 3 || st.clockSec <= 0) {
        const won = st.playerScore > st.opponentScore;
        if (won) {
          this.cash += 1200;
          this.audio.playChime('success');
          this.showToast(`Full Time! Won ${st.playerScore}-${st.opponentScore} at Bakshi Stadium (+₹1,200)!`, 'success');
        } else {
          this.showToast(`Full Time (${st.playerScore}-${st.opponentScore}). Play again anytime!`, 'neutral');
        }
        this.stopSportMatch(true);
      }
    } else if (a.sport === 'cricket') {
      if (!st.ballInFlight) {
        st.bowlingTimer -= dt;
        if (a.bowlerGroup) {
          a.bowlerGroup.position.z = a.cz - 9.8 + Math.max(0, 1.0 - st.bowlingTimer) * 1.4;
        }
        if (st.bowlingTimer <= 0) {
          bm.position.set(a.cx + (Math.random() - 0.5) * 0.22, a.cy + 1.1, a.cz - 8.2);
          st.ballVx = 0;
          st.ballVy = -1.1;
          st.ballVz = 13.8;
          st.ballInFlight = true;
          st.statusText = 'Delivery incoming — press J / Swing!';
        }
      } else {
        bm.position.x += st.ballVx * dt;
        bm.position.y += st.ballVy * dt;
        bm.position.z += st.ballVz * dt;
        st.ballVy -= 11.5 * dt;
        if (bm.position.y <= a.cy + 0.16) {
          bm.position.y = a.cy + 0.16;
          st.ballVy = 2.4;
        }
        if (bm.position.z > a.cz + 8.3) {
          st.ballsLeft -= 1;
          st.ballInFlight = false;
          st.bowlingTimer = 1.8;
          st.statusText = 'Dot ball! Watch the next delivery.';
          a.updateScoreboard(st.playerScore, st.opponentScore, `${Math.max(0, st.ballsLeft)} BALLS LEFT`, st.statusText);
        }
      }
      if (st.playerScore >= st.opponentScore || st.ballsLeft <= 0) {
        const won = st.playerScore >= st.opponentScore;
        if (won) {
          this.cash += 1400;
          this.audio.playChime('success');
          this.showToast(`Target Chased! ${st.playerScore} runs won (+₹1,400)!`, 'success');
        } else {
          this.showToast(`Over complete: ${st.playerScore}/${st.opponentScore} runs.`, 'neutral');
        }
        this.stopSportMatch(true);
      }
    } else if (a.sport === 'basketball') {
      st.clockSec -= dt;
      if (st.ballInFlight) {
        bm.position.x += st.ballVx * dt;
        bm.position.y += st.ballVy * dt;
        bm.position.z += st.ballVz * dt;
        st.ballVy -= 14.5 * dt;
        if (bm.position.y <= a.cy + 0.22) {
          bm.position.y = a.cy + 0.22;
          st.ballInFlight = false;
        }
      } else {
        const bounce = Math.abs(Math.sin(this.elapsed * 6.5)) * 0.48;
        bm.position.set(this.px + Math.sin(this.pYaw) * 0.72, a.cy + 0.22 + bounce, this.pz + Math.cos(this.pYaw) * 0.72);
      }
      if (st.playerScore >= st.opponentScore || st.clockSec <= 0) {
        const won = st.playerScore >= st.opponentScore;
        if (won) {
          this.cash += 1100;
          this.audio.playChime('success');
          this.showToast(`Basketball Victory! ${st.playerScore} pts (+₹1,100)!`, 'success');
        } else {
          this.showToast(`Buzzer! Final Score: ${st.playerScore} pts.`, 'neutral');
        }
        this.stopSportMatch(true);
      }
    }
  }

  triggerAttack() {
    this.audio.unlock();
    if (this.activeVehicle || this.inWater) return;
    if (this.activeSportState) {
      this.triggerSportAction();
      return;
    }
    this.isSitting = false;
    this.attackTimer = 0.38;
    this.audio.playHorn();
    const npc = this.findNearestNpc(3.1);
    if (npc) {
      npc.role = 'flee';
      npc.speed = 4.6;
      npc.pauseTimer = 0;
      const dx = npc.x - this.px;
      const dz = npc.z - this.pz;
      const len = Math.hypot(dx, dz) || 1;
      npc.targetX = npc.x + (dx / len) * 28;
      npc.targetZ = npc.z + (dz / len) * 28;
      this.wantedLevel = Math.min(5, Math.max(1, this.wantedLevel + (this.wantedLevel === 0 ? 1 : 0)));
      this.wantedTimer = 28;
      this.showToast('Citizen startled! Wanted level increased.', 'warning');
    }
    this.pushHudSnapshot();
  }

  setAiming(aiming: boolean) {
    this.isAiming = aiming;
    if (aiming) this.isSitting = false;
    this.pushHudSnapshot();
  }

  setGraphicsQuality(q: GraphicsQuality) {
    this.applyGraphicsQuality(q, false);
    const label =
      q === 'low'
        ? 'Low (30 FPS · Android Fast)'
        : q === 'medium'
          ? 'Medium (45 FPS · Balanced)'
          : q === 'high'
            ? 'High (60 FPS · Detailed)'
            : 'Ultra (60 FPS · Max AAA)';
    this.showToast(`Graphics: ${label}`, 'neutral');
    this.pushHudSnapshot();
  }

  setTargetFps(fps: TargetFps) {
    this.targetFps = fps;
    this.lastRenderTime = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.autoRestoreStreak = 0;
    this.showToast(`Frame Rate Target: ${fps} FPS`, 'neutral');
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  toggleAutoQuality() {
    this.autoQuality = !this.autoQuality;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.autoRestoreStreak = 0;
    this.showToast(this.autoQuality ? 'Auto-Optimize FPS: ON' : 'Auto-Optimize FPS: OFF', 'neutral');
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  setShadowQuality(sq: ShadowQuality) {
    this.applyShadowQuality(sq, false);
    this.showToast(`Shadows: ${sq === 'off' ? 'Off (Max FPS)' : sq.charAt(0).toUpperCase() + sq.slice(1)}`, 'neutral');
    this.pushHudSnapshot();
  }

  setRenderDistance(meters: number) {
    this.applyRenderDistance(meters, false);
    this.pushHudSnapshot();
  }

  private applyShadowQuality(sq: ShadowQuality, silent: boolean) {
    this.shadowQuality = sq;
    const enabled = !this.isSoftwareGl && sq !== 'off';
    const prevEnabled = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = enabled;
    this.world.sunLight.castShadow = enabled;

    if (enabled) {
      const targetSize = sq === 'low' ? 512 : sq === 'medium' ? 1024 : 2048;
      const targetBound = sq === 'low' ? 85 : sq === 'medium' ? 125 : 160;
      const sun = this.world.sunLight;
      sun.shadow.radius = sq === 'low' ? 2.4 : sq === 'medium' ? 3.0 : 3.4;
      if (sun.shadow.mapSize.x !== targetSize || sun.shadow.mapSize.y !== targetSize) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(targetSize, targetSize);
      }
      if (sun.shadow.camera.right !== targetBound) {
        sun.shadow.camera.left = -targetBound;
        sun.shadow.camera.right = targetBound;
        sun.shadow.camera.top = targetBound;
        sun.shadow.camera.bottom = -targetBound;
        sun.shadow.camera.updateProjectionMatrix();
      }
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (prevEnabled !== enabled) {
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => { m.needsUpdate = true; });
          else mesh.material.needsUpdate = true;
        }
      });
    }
    if (!silent) this.saveGame(true);
  }

  private applyRenderDistance(meters: number, silent: boolean) {
    this.renderDistance = THREE.MathUtils.clamp(Math.round(meters), 280, 1250);
    const far = Math.max(1450, this.renderDistance + 550);
    if (Math.abs(this.camera.far - far) > 10) {
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
    this.streamTimer = 1;
    if (!silent) this.saveGame(true);
  }

  private getPresetTargetPixelRatio(q: GraphicsQuality): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    return q === 'low'
      ? Math.min(dpr, 1.0)
      : q === 'medium'
        ? Math.min(dpr, 1.25)
        : q === 'high'
          ? Math.min(dpr, 1.6)
          : Math.min(dpr, 2.0);
  }

  private applyGraphicsQuality(q: GraphicsQuality, silent: boolean) {
    this.graphicsQuality = q;
    this.targetFps = q === 'low' ? 30 : q === 'medium' ? 45 : 60;
    this.lastRenderTime = 0;
    this.adaptivePr = this.getPresetTargetPixelRatio(q);
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.autoRestoreStreak = 0;
    this.renderer.setPixelRatio(this.adaptivePr);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures.setAnisotropy(
      q === 'low' ? 1 : q === 'medium' ? Math.min(4, maxAniso) : q === 'high' ? Math.min(8, maxAniso) : maxAniso,
    );
    this.scene.environmentIntensity = q === 'low' ? 0.08 : q === 'medium' ? 0.16 : q === 'high' ? 0.25 : 0.28;

    const defaultShadows: ShadowQuality =
      q === 'low' ? 'off' : q === 'medium' ? 'low' : q === 'high' ? 'medium' : 'high';
    const defaultDist = q === 'low' ? 380 : q === 'medium' ? 560 : q === 'high' ? 760 : 980;
    this.applyShadowQuality(defaultShadows, true);
    this.applyRenderDistance(defaultDist, true);

    this.maxNpcAllowed =
      q === 'low'
        ? 42
        : q === 'medium'
          ? 88
          : q === 'high'
            ? Math.min(148, this.pedestrians.length)
            : this.pedestrians.length;
    const allowNpcShadows = q !== 'low';
    this.pedestrians.forEach((p, idx) => {
      p.rig.root.visible = idx < this.maxNpcAllowed;
      const cast = allowNpcShadows && idx < 24;
      p.rig.body.castShadow = cast;
      p.rig.head.castShadow = cast;
    });

    this.maxTrafficAllowed = q === 'low' ? 4 : q === 'medium' ? 6 : q === 'high' ? 8 : 99;
    let trafficSeen = 0;
    for (const v of this.vehicles) {
      if (!v.isTraffic || v === this.activeVehicle) continue;
      const show = trafficSeen < this.maxTrafficAllowed;
      trafficSeen += 1;
      if (!show) v.visual.group.visible = false;
    }

    // Scale active weather particle draw count cleanly (rainGeo uses 2 verts per streak)
    const pScale = q === 'low' ? 0.35 : q === 'medium' ? 0.65 : q === 'high' ? 0.85 : 1.0;
    const snowPos = this.world.snowGeo.attributes.position as THREE.BufferAttribute;
    const rainPos = this.world.rainGeo.attributes.position as THREE.BufferAttribute;
    this.world.snowGeo.setDrawRange(0, Math.floor(snowPos.count * pScale));
    this.world.rainGeo.setDrawRange(0, Math.floor((rainPos.count / 2) * pScale) * 2);

    this.lastStreamQuality = null;
    this.streamTimer = 1;
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (!silent) this.saveGame(true);
  }

  setGpsTarget(locationId: string | null) {
    if (!locationId) {
      this.gpsTarget = null;
      this.world.gpsBeacon.visible = false;
      this.showToast('GPS route cleared', 'neutral');
      this.pushHudSnapshot();
      return;
    }
    const loc = KASHMIR_LOCATIONS.find((l) => l.id === locationId);
    if (!loc) return;
    this.gpsTarget = { id: loc.id, label: loc.name, x: loc.x, z: loc.z };
    const gy = Math.max(WATER_LEVEL + 0.3, groundHeightAt(loc.x, loc.z));
    this.world.gpsBeacon.position.set(loc.x, gy + 0.2, loc.z);
    this.world.gpsBeacon.visible = true;
    this.showToast(`GPS set → ${loc.name}`, 'success');
    this.pushHudSnapshot();
  }

  private visitPoliceStation(zoneId: string) {
    if (this.wantedLevel > 0) {
      const fine = Math.min(this.cash, 150 * this.wantedLevel);
      this.cash = Math.max(0, this.cash - fine);
      this.wantedLevel = 0;
      this.wantedTimer = 0;
      this.audio.playChime('success');
      this.showToast(`Fines settled (₹${fine}) — Wanted Level cleared!`, 'success');
      this.pushHudSnapshot();
      return;
    }
    const dispatchKind: VehicleKind =
      zoneId === 'station_gulmarg'
        ? 'police_thar'
        : zoneId === 'station_tangmarg' || zoneId === 'station_sopore'
          ? 'police_gypsy'
          : zoneId === 'station_kunzer'
            ? 'police_bolero'
            : 'police_scorpio';
    this.buyOrSpawnVehicle(dispatchKind);
    this.showToast(`J&K Police Dispatch: ${VEHICLE_SPECS[dispatchKind].name} ready!`, 'success');
  }

  private refuelVehicle() {
    if (this.cash < 80) {
      this.showToast('Need ₹80 to refuel & tune up', 'warning');
      return;
    }
    this.cash -= 80;
    if (this.activeVehicle) this.activeVehicle.health = 100;
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - this.px, v.z - this.pz) < 16) v.health = 100;
    }
    this.audio.playChime('heal');
    this.showToast('Tank filled & engine tuned (₹80)', 'success');
    this.pushHudSnapshot();
  }

  toggleVehicleDoors() {
    this.audio.unlock();
    const v = this.activeVehicle;
    if (!v || (!v.visual.doors && !v.visual.passengerDoor)) return;
    v.doorsOpen = !v.doorsOpen;
    v.doorAutoTimer = 0;
    this.audio.playDoorLatch(Boolean(v.doorsOpen));
    this.showToast(`Doors: ${v.doorsOpen ? 'OPEN' : 'CLOSED'}`, 'neutral');
    this.pushHudSnapshot();
  }

  toggleVehicleWindows() {
    this.audio.unlock();
    const v = this.activeVehicle;
    if (!v || !v.visual.windows || v.visual.windows.length === 0) return;
    v.windowsOpen = !v.windowsOpen;
    this.showToast(`Windows: ${v.windowsOpen ? 'OPEN' : 'CLOSED'}`, 'neutral');
    this.pushHudSnapshot();
  }

  toggleVehicleHazard() {
    this.audio.unlock();
    const v = this.activeVehicle;
    if (!v || !v.visual.indicators) return;
    v.hazardOn = !v.hazardOn;
    if (v.hazardOn) {
      v.turnSignal = 'none';
      this.manualIndicatorSide = 'none';
    }
    this.showToast(`Hazard Lights: ${v.hazardOn ? 'ON' : 'OFF'}`, 'neutral');
    this.pushHudSnapshot();
  }

  toggleHeadlights() {
    this.audio.unlock();
    const v = this.activeVehicle;
    if (!v) return;
    const modes: Array<'off' | 'low' | 'high'> = ['off', 'low', 'high'];
    const next = modes[(modes.indexOf(v.headlightMode ?? 'low') + 1) % modes.length];
    v.headlightMode = next;
    this.showToast(`Headlights: ${next.toUpperCase()}`, 'neutral');
    this.pushHudSnapshot();
  }

  toggleIndicator(side: 'left' | 'right') {
    this.audio.unlock();
    const v = this.activeVehicle;
    if (!v || !v.visual.indicators) return;
    if (v.turnSignal === side && this.manualIndicatorSide === side) {
      v.turnSignal = 'none';
      this.manualIndicatorSide = 'none';
      this.showToast('Indicator: OFF', 'neutral');
    } else {
      v.hazardOn = false;
      v.turnSignal = side;
      this.manualIndicatorSide = side;
      this.showToast(`${side === 'left' ? 'Left' : 'Right'} Indicator: ON`, 'neutral');
    }
    this.pushHudSnapshot();
  }

  triggerMosquePrayer() {
    this.audio.unlock();
    if (this.activeVehicle || this.inWater) return;
    this.isSitting = false;
    this.isPraying = !this.isPraying;
    if (this.isPraying) {
      this.pYaw = -Math.PI / 2; // Face Qibla (West)
      this.wantedLevel = 0;
      this.health = Math.min(100, this.health + 25);
      this.stamina = 100;
      if (this.playerRig.leftShoe) this.playerRig.leftShoe.visible = false;
      if (this.playerRig.rightShoe) this.playerRig.rightShoe.visible = false;
      if (this.playerRig.prayerCap) this.playerRig.prayerCap.visible = true;
      this.audio.playAzan(0.85);
      this.showToast('Removed shoes & joined Jamaat Namaz — Azan echoing across Nowhatta', 'success');
    } else {
      if (this.playerRig.leftShoe) this.playerRig.leftShoe.visible = true;
      if (this.playerRig.rightShoe) this.playerRig.rightShoe.visible = true;
      if (this.playerRig.prayerCap) this.playerRig.prayerCap.visible = false;
      this.showToast('Completed Namaz with peace — put shoes back on', 'neutral');
    }
    this.pushHudSnapshot();
  }

  triggerHorn() {
    this.audio.unlock();
    if (this.activeVehicle && isPoliceVehicle(this.activeVehicle.kind)) {
      this.sirensActive = !this.sirensActive;
      this.audio.playHorn();
      this.showToast(
        this.sirensActive ? 'Police Siren & Emergency Lights ON' : 'Police Siren & Lights OFF',
        this.sirensActive ? 'warning' : 'neutral',
      );
      this.pushHudSnapshot();
      return;
    }
    const kind = this.activeVehicle?.kind;
    if (
      kind === 'truck' ||
      kind === 'bus' ||
      kind === 'school_bus' ||
      kind === 'tata_407' ||
      kind === 'tata_709' ||
      kind === 'ashok_leyland' ||
      kind === 'old_tata_bus' ||
      kind === 'ashok_leyland_bus' ||
      kind === 'army_truck' ||
      kind === 'construction_truck'
    ) {
      this.audio.playTruckHorn();
    } else {
      this.audio.playHorn();
    }
    const nearNpc = this.findNearestNpc(14);
    if (nearNpc) {
      this.triggerNpcSpeech(this.pedestrians.indexOf(nearNpc), { turnToPlayer: true, overrideCategory: 'driver' });
    }
  }

  cycleCameraMode() {
    const order: CameraMode[] = ['chase', 'cinematic', 'cockpit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    const label =
      this.cameraMode === 'chase'
        ? 'Chase View'
        : this.cameraMode === 'cinematic'
          ? 'Cinematic'
          : this.activeVehicle || this.activeGondolaCabin
            ? 'Interior Cockpit'
            : 'First-Person View';
    this.showToast(`Camera: ${label}`, 'neutral');
    this.pushHudSnapshot();
  }

  setTimeOfDay(hour: number) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.autoTime = false;
    this.updateAtmosphere(0);
    this.pushHudSnapshot();
  }

  toggleAutoTime() {
    this.autoTime = !this.autoTime;
    this.pushHudSnapshot();
  }

  setWeather(weather: WeatherKind) {
    this.weather = weather;
    this.autoWeather = false;
    this.pushHudSnapshot();
  }

  setSeason(season: SeasonKind) {
    this.season = season;
    this.world.applySeason(season);
    if ((season === 'summer' || season === 'spring') && this.weather === 'snow') {
      this.weather = 'clear';
    }
    this.audio.playChime('enter');
    const label =
      season === 'spring'
        ? 'Spring Season'
        : season === 'summer'
          ? 'Summer Season'
          : season === 'winter'
            ? 'Winter Season'
            : 'Autumn Season';
    this.showToast(`${label} active across Kashmir`, 'neutral');
    this.pushHudSnapshot();
  }

  cycleSeason() {
    const order: SeasonKind[] = ['spring', 'summer', 'autumn', 'winter'];
    this.setSeason(order[(order.indexOf(this.season) + 1) % order.length]);
  }

  toggleAutoWeather() {
    this.autoWeather = !this.autoWeather;
    this.pushHudSnapshot();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (!paused) this.lastTime = performance.now();
  }

  setIntroShot(shot: IntroShotId | null) {
    if (this.introShot !== shot) {
      this.introShot = shot;
      this.introShotTime = 0;
      if (shot === 'gondola' || shot === 'menu_bg') {
        this.weather = shot === 'menu_bg' ? 'snow' : 'clear';
        this.timeOfDay = shot === 'menu_bg' ? 8.2 : 9.8;
      } else if (shot === 'mountains' || shot === 'dal_lake' || shot === 'village') {
        this.weather = 'clear';
        this.timeOfDay = 7.8;
      } else if (shot === 'lal_chowk' || shot === 'hero' || shot === 'traffic') {
        this.weather = 'clear';
        this.timeOfDay = 9.4;
      }
      this.updateAtmosphere(0);
    }
  }

  toggleMute() {
    this.audio.unlock();
    const nextMuted = !this.audio.isMuted();
    this.audio.setMuted(nextMuted);
    this.npcVoice.setMuted(nextMuted);
    this.pushHudSnapshot();
  }

  toggleEnglishSubtitles() {
    this.englishSubtitles = !this.englishSubtitles;
    this.showToast(
      this.englishSubtitles ? 'English subtitles ON' : 'English subtitles OFF (Koshur only)',
      'neutral',
    );
    this.pushHudSnapshot();
  }

  fastTravel(locationId: string) {
    const loc = KASHMIR_LOCATIONS.find((l) => l.id === locationId);
    if (!loc) return;
    if (this.activeTrainRide) {
      this.activeTrainRide = null;
      this.isSitting = false;
      this.playerRig.root.rotation.set(0, this.pYaw, 0);
    }
    if (this.activeGondolaCabin) {
      this.activeGondolaCabin = null;
      this.isSitting = false;
      this.playerRig.root.rotation.set(0, this.pYaw, 0);
    }
    if (this.activeVehicle) {
      this.activeVehicle = null;
      this.playerRig.root.visible = true;
    }
    this.px = loc.x;
    this.pz = loc.z;
    this.py = Math.max(WATER_LEVEL + 0.5, groundHeightAt(loc.x, loc.z));
    this.pYaw = loc.spawnYaw;
    this.pvx = this.pvy = this.pvz = 0;
    this.wantedLevel = 0;
    this.audio.playChime('enter');
    this.showToast(`Traveled to ${loc.name}`, 'neutral');
    this.pushHudSnapshot();
  }

  buyKahwa() {
    if (this.cash < 100) {
      this.showToast('Not enough cash for Kashmiri Kahwa (₹100)', 'warning');
      return;
    }
    this.cash -= 100;
    this.health = 100;
    this.stamina = 100;
    this.audio.playChime('heal');
    this.showToast('Saffron Kahwa restored full Health & Stamina', 'success');
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  buyMeal(restaurantName: string) {
    if (this.cash < 150) {
      this.showToast('Need ₹150 for a hot Kashmiri Wazwan meal', 'warning');
      return;
    }
    this.cash -= 150;
    this.health = 100;
    this.stamina = 100;
    this.audio.playChime('heal');
    this.showToast(`${restaurantName}: Hot Wazwan feast restored full Health & Stamina!`, 'success');
    this.saveGame(true);
    this.pushHudSnapshot();
  }

  restAtSafehouse() {
    this.health = 100;
    this.stamina = 100;
    this.wantedLevel = 0;
    this.timeOfDay = 7.5;
    this.audio.playChime('success');
    this.saveGame(true);
    this.showToast('Rested peacefully — Health full, Wanted cleared, Game saved', 'success');
    this.pushHudSnapshot();
  }

  applyCustomization(next: CharacterCustomization) {
    this.customization = { ...next };
    this.playerRig.applyCustomization(this.customization);
    this.saveGame(true);
    this.showToast('Outfit updated', 'success');
    this.pushHudSnapshot();
  }

  resprayVehicle(hex: string) {
    if (this.activeVehicle) {
      this.activeVehicle.color = hex;
      this.activeVehicle.visual.bodyMat.color.set(hex);
      this.activeVehicle.health = 100;
      this.wantedLevel = 0;
      this.audio.playChime('success');
      this.showToast('Vehicle resprayed, repaired & Wanted cleared', 'success');
    } else {
      // Paint nearest non-police vehicle
      const near = this.findNearestVehicle(14);
      if (near) {
        near.color = hex;
        near.visual.bodyMat.color.set(hex);
        near.health = 100;
        this.wantedLevel = 0;
        this.audio.playChime('success');
        this.showToast(`${VEHICLE_SPECS[near.kind].name} resprayed & repaired`, 'success');
      }
    }
    this.pushHudSnapshot();
  }

  buyOrSpawnVehicle(kind: VehicleKind) {
    const spec = VEHICLE_SPECS[kind];
    if (!this.ownedVehicles.includes(kind)) {
      if (this.cash < spec.price) {
        this.showToast(`Need ₹${spec.price.toLocaleString()} to unlock ${spec.name}`, 'warning');
        return;
      }
      this.cash -= spec.price;
      this.ownedVehicles.push(kind);
    }
    const spawnX = spec.domain === 'water' ? -32 : this.px + Math.sin(this.pYaw) * 6;
    const spawnZ = spec.domain === 'water' ? 60 : this.pz + Math.cos(this.pYaw) * 6;
    const v = this.spawnVehicle(`garage_${kind}_${Date.now()}`, kind, spawnX, spawnZ, this.pYaw);
    if (spec.domain !== 'water') {
      this.enterVehicle(v);
    } else {
      this.fastTravel('dal_gate');
      this.enterVehicle(v);
    }
    this.wantedLevel = 0;
    this.audio.playChime('enter');
    this.saveGame(true);
    this.showToast(`${spec.name} ready!`, 'success');
    this.onOpenModal(null);
    this.pushHudSnapshot();
  }

  sellVehicle(kind: VehicleKind) {
    const spec = VEHICLE_SPECS[kind];
    if (!this.ownedVehicles.includes(kind)) return;
    if (spec.price <= 0) {
      this.showToast(`${spec.name} is a free starter vehicle`, 'warning');
      return;
    }
    if (this.ownedVehicles.length <= 1) {
      this.showToast('Cannot sell your last owned vehicle', 'warning');
      return;
    }
    const refund = Math.round(spec.price * 0.6);
    this.ownedVehicles = this.ownedVehicles.filter((k) => k !== kind);
    this.cash += refund;
    if (this.activeVehicle && this.activeVehicle.kind === kind) {
      this.handleEnterExitVehicle();
    }
    this.audio.playChime('success');
    this.saveGame(true);
    this.showToast(`Sold ${spec.name} for ₹${refund.toLocaleString()}`, 'success');
    this.pushHudSnapshot();
  }

  startMission(id: string) {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m) return;
    this.activeMissionId = m.id;
    this.missionStepIdx = 0;
    this.missionTimeLeft = m.timeLimit > 0 ? m.timeLimit : -1;
    this.audio.playChime('enter');
    this.showToast(`Mission started: ${m.title}`, 'neutral');
    this.onOpenModal(null);
    this.pushHudSnapshot();
  }

  cancelMission() {
    this.activeMissionId = null;
    this.missionStepIdx = 0;
    this.missionTimeLeft = -1;
    this.world.objectiveBeacon.visible = false;
    this.showToast('Mission canceled', 'neutral');
    this.pushHudSnapshot();
  }

  saveGame(silent = false) {
    const data: SaveData = {
      version: 1,
      playerX: this.px,
      playerY: this.py,
      playerZ: this.pz,
      playerYaw: this.pYaw,
      cash: this.cash,
      health: this.health,
      completedMissions: this.completedMissions,
      ownedVehicles: this.ownedVehicles,
      customization: this.customization,
      heroLookVersion: 2,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      season: this.season,
      graphicsQuality: this.graphicsQuality,
      shadowQuality: this.shadowQuality,
      targetFps: this.targetFps,
      autoQuality: this.autoQuality,
      renderDistance: this.renderDistance,
      controlSensitivity: this.controlSensitivity,
      joystickSensitivity: this.joystickSensitivity,
      cameraSensitivity: this.cameraSensitivity,
      soundVolume: this.soundVolume,
      musicVolume: this.musicVolume,
      controlLayout: { ...this.controlLayout },
      steeringMode: this.steeringMode,
      gondolaPhase1Pass: this.gondolaPhase1Pass,
      gondolaPhase2Pass: this.gondolaPhase2Pass,
      inventory: { ...this.inventory },
      hotelBooking: this.hotelBooking ? { ...this.hotelBooking } : null,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.hasSavedGame = true;
      if (!silent) {
        this.audio.playChime('success');
        this.showToast('Game progress saved', 'success');
        this.pushHudSnapshot();
      }
    } catch {
      if (!silent) this.showToast('Unable to save in this browser', 'warning');
    }
  }

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as SaveData;
      const home = this.world.interiors.playerStartSpawn;
      this.px = d.playerX ?? home.x;
      this.pz = d.playerZ ?? home.z;
      const savedY = typeof d.playerY === 'number' ? d.playerY : undefined;
      const [safeX, safeZ] = this.resolveColliders(this.px, this.pz, 0.55, savedY);
      this.px = safeX;
      this.pz = safeZ;
      this.py = Math.max(WATER_LEVEL + 0.3, walkableSurfaceHeightAt(this.px, this.pz, savedY));
      this.pYaw = d.playerYaw ?? home.yaw;
      this.cash = d.cash ?? 2500;
      this.health = d.health ?? 100;
      this.completedMissions = Array.isArray(d.completedMissions) ? d.completedMissions : [];
      this.ownedVehicles = Array.isArray(d.ownedVehicles)
        ? d.ownedVehicles
        : ['sumo', 'kashmir_taxi', 'bike', 'auto', 'shikara'];
      this.inventory = d.inventory && typeof d.inventory === 'object' ? { ...d.inventory } : {};
      this.hotelBooking = d.hotelBooking ?? null;
      if (d.customization) {
        const shouldSwitchHero = (d.heroLookVersion ?? 1) < 2;
        this.customization = shouldSwitchHero
          ? {
              ...DEFAULT_CUSTOMIZATION,
              name: d.customization.name || DEFAULT_CUSTOMIZATION.name,
            }
          : { ...DEFAULT_CUSTOMIZATION, ...d.customization };
        this.playerRig.applyCustomization(this.customization);
      }
      if (typeof d.timeOfDay === 'number') this.timeOfDay = d.timeOfDay;
      if (d.weather) this.weather = d.weather;
      if (d.season) {
        this.season = d.season;
        this.world.applySeason(d.season);
      }
      if (d.graphicsQuality) {
        this.applyGraphicsQuality(d.graphicsQuality, true);
      }
      if (d.shadowQuality) {
        this.applyShadowQuality(d.shadowQuality, true);
      }
      if (d.targetFps === 30 || d.targetFps === 45 || d.targetFps === 60) {
        this.targetFps = d.targetFps;
      }
      if (typeof d.autoQuality === 'boolean') {
        this.autoQuality = d.autoQuality;
      }
      if (typeof d.renderDistance === 'number') {
        this.applyRenderDistance(d.renderDistance, true);
      }
      if (typeof d.controlSensitivity === 'number') {
        this.controlSensitivity = THREE.MathUtils.clamp(d.controlSensitivity, 0.5, 2.0);
        this.joystickSensitivity = this.controlSensitivity;
        this.cameraSensitivity = this.controlSensitivity;
      }
      if (typeof d.joystickSensitivity === 'number') {
        this.joystickSensitivity = THREE.MathUtils.clamp(d.joystickSensitivity, 0.5, 2.0);
      }
      if (typeof d.cameraSensitivity === 'number') {
        this.cameraSensitivity = THREE.MathUtils.clamp(d.cameraSensitivity, 0.4, 2.2);
      }
      if (typeof d.soundVolume === 'number') {
        this.soundVolume = THREE.MathUtils.clamp(d.soundVolume, 0, 1);
        this.audio.setSfxVolume(this.soundVolume);
      }
      if (typeof d.musicVolume === 'number') {
        this.musicVolume = THREE.MathUtils.clamp(d.musicVolume, 0, 1);
        this.audio.setMusicVolume(this.musicVolume);
      }
      if (d.controlLayout && typeof d.controlLayout === 'object') {
        this.controlLayout = {
          leftX: THREE.MathUtils.clamp(Number(d.controlLayout.leftX) || 0, -140, 160),
          leftY: THREE.MathUtils.clamp(Number(d.controlLayout.leftY) || 0, -160, 80),
          rightX: THREE.MathUtils.clamp(Number(d.controlLayout.rightX) || 0, -160, 140),
          rightY: THREE.MathUtils.clamp(Number(d.controlLayout.rightY) || 0, -160, 80),
          scale: THREE.MathUtils.clamp(Number(d.controlLayout.scale) || 1, 0.78, 1.25),
        };
      }
      if (d.steeringMode === 'buttons' || d.steeringMode === 'wheel') {
        this.steeringMode = d.steeringMode;
      }
      this.gondolaPhase1Pass = Boolean(d.gondolaPhase1Pass);
      this.gondolaPhase2Pass = Boolean(d.gondolaPhase2Pass);
      this.showToast('Saved game loaded', 'success');
    } catch {
      // ignore corrupted save
    }
  }

  resetGame() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
    this.hasSavedGame = false;
    this.cash = 2500;
    this.health = 100;
    this.stamina = 100;
    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.bustedTimer = 0;
    this.bustedNotice = false;
    this.activeSpeech = null;
    this.pendingReply = null;
    this.sirensActive = false;
    this.isSitting = false;
    this.isAiming = false;
    this.completedMissions = [];
    this.inventory = {};
    this.hotelBooking = null;
    this.ownedVehicles = ['sumo', 'kashmir_taxi', 'bike', 'auto', 'shikara'];
    this.gondolaPhase1Pass = false;
    this.gondolaPhase2Pass = false;
    this.activeGondolaCabin = null;
    this.trainTicket = null;
    this.activeTrainRide = null;
    this.activeMissionId = null;
    this.missionTimeLeft = -1;
    this.world.objectiveBeacon.visible = false;
    this.gpsTarget = null;
    this.world.gpsBeacon.visible = false;
    this.activeVehicle = null;
    this.reverseGear = false;
    this.playerRig.root.visible = true;
    this.customization = { ...DEFAULT_CUSTOMIZATION };
    this.playerRig.applyCustomization(this.customization);
    const home = this.world.interiors.playerStartSpawn;
    this.px = home.x;
    this.py = home.y;
    this.pz = home.z;
    this.pYaw = home.yaw;
    this.camYawOffset = 0;
    this.smoothCamYawOffset = 0;
    this.camPos.set(home.x, home.y + 2.2, home.z + 2.6);
    this.camLook.set(home.x, home.y + 1.5, home.z);
    this.showToast('New journey started inside your Kashmiri Heritage House!', 'neutral');
    this.pushHudSnapshot();
  }

  private showToast(text: string, tone: 'neutral' | 'success' | 'warning') {
    this.toast = { text, tone, timer: 3.4 };
  }

  private findNearestVehicle(maxDist = 6.2): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private findNearestZone() {
    for (const z of INTERACTABLE_ZONES) {
      if (Math.hypot(z.x - this.px, z.z - this.pz) < z.radius) return z;
    }
    return null;
  }

  private findNearestMissionStart() {
    if (this.activeMissionId) return null;
    for (const m of MISSIONS) {
      if (Math.hypot(m.startX - this.px, m.startZ - this.pz) < 6.5) return m;
    }
    return null;
  }

  private enterVehicle(v: VehicleEntity) {
    this.activeVehicle = v;
    v.isTraffic = false;
    this.isSitting = false;
    this.isCrouching = false;
    this.isPraying = false;
    if (this.playerRig.leftShoe) this.playerRig.leftShoe.visible = true;
    if (this.playerRig.rightShoe) this.playerRig.rightShoe.visible = true;
    if (this.playerRig.prayerCap) this.playerRig.prayerCap.visible = false;
    this.playerRig.root.visible = false;
    this.camYawOffset = 0;
    this.smoothCamYawOffset = 0;
    this.camIdleTimer = 0;
    this.manualIndicatorSide = 'none';
    this.virtualInput.moveX = 0;
    this.virtualInput.moveY = 0;
    this.virtualInput.sprint = false;
    this.virtualInput.jump = false;
    this.virtualInput.handbrake = false;
    this.virtualInput.heliUp = false;
    this.virtualInput.heliDown = false;
    if (v.visual.doors || v.visual.passengerDoor) {
      v.doorsOpen = true;
      v.doorAutoTimer = 0.85;
      this.audio.playDoorLatch(true);
    }
    if (isPoliceVehicle(v.kind)) {
      this.sirensActive = true;
      this.showToast(`${VEHICLE_SPECS[v.kind].name} ready — press H for siren toggle`, 'neutral');
    } else {
      this.sirensActive = false;
      this.showToast(`Entered ${VEHICLE_SPECS[v.kind].name}`, 'neutral');
    }
    this.audio.playChime('enter');
  }

  private handleEnterExitVehicle() {
    if (this.activeTrainRide) {
      this.exitTrain();
      return;
    }
    if (this.activeGondolaCabin) {
      this.exitGondola();
      return;
    }
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const spec = VEHICLE_SPECS[v.kind];
      const sideDist = spec.width * 0.9 + 1.15;
      const rearDist = spec.length * 0.65 + 1.25;
      const candidates: [number, number][] = [
        [v.x + Math.cos(v.yaw) * sideDist, v.z - Math.sin(v.yaw) * sideDist],
        [v.x - Math.cos(v.yaw) * sideDist, v.z + Math.sin(v.yaw) * sideDist],
        [v.x - Math.sin(v.yaw) * rearDist, v.z - Math.cos(v.yaw) * rearDist],
      ];
      let chosenX = candidates[0][0];
      let chosenZ = candidates[0][1];
      let chosenY = WATER_LEVEL;
      for (let i = 0; i < candidates.length; i++) {
        const [rx, rz, hit] = this.resolveColliders(candidates[i][0], candidates[i][1], 0.55);
        const surfY = walkableSurfaceHeightAt(rx, rz);
        if (spec.domain === 'water') {
          if (i === 0 || surfY >= WATER_LEVEL - 0.15) {
            chosenX = rx;
            chosenZ = rz;
            chosenY = Math.max(WATER_LEVEL - 0.1, surfY);
            if (surfY >= WATER_LEVEL - 0.15) break;
          }
        } else if (!hit && surfY >= WATER_LEVEL - 0.15) {
          chosenX = rx;
          chosenZ = rz;
          chosenY = surfY;
          break;
        } else if (i === 0) {
          chosenX = rx;
          chosenZ = rz;
          chosenY = Math.max(WATER_LEVEL - 0.1, surfY);
        }
      }
      this.px = chosenX;
      this.pz = chosenZ;
      this.py = chosenY;
      this.pvy = 0;
      this.onGround = this.py >= WATER_LEVEL - 0.1;
      this.pYaw = v.yaw;
      this.activeVehicle = null;
      this.reverseGear = false;
      this.manualIndicatorSide = 'none';
      this.camIdleTimer = 0;
      this.virtualInput.moveX = 0;
      this.virtualInput.moveY = 0;
      this.virtualInput.sprint = false;
      this.virtualInput.jump = false;
      this.virtualInput.handbrake = false;
      this.virtualInput.heliUp = false;
      this.virtualInput.heliDown = false;
      if (v.visual.doors || v.visual.passengerDoor) {
        v.doorsOpen = true;
        v.doorAutoTimer = 1.1;
        this.audio.playDoorLatch(false);
      }
      this.playerRig.root.visible = true;
      if (this.cameraMode === 'cockpit') this.cameraMode = 'chase';
      this.pushHudSnapshot();
      return;
    }
    const near = this.findNearestVehicle(6.5);
    if (near) {
      this.enterVehicle(near);
      this.pushHudSnapshot();
    }
  }

  // --- Event Listeners ---
  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (!this.started) return;

    if (e.code === 'KeyE' || e.code === 'KeyF') this.triggerInteract();
    else if (e.code === 'KeyC') this.cycleCameraMode();
    else if (e.code === 'KeyH') this.triggerHorn();
    else if (e.code === 'KeyX') this.toggleSit();
    else if (e.code === 'ControlLeft' || e.code === 'KeyB') this.toggleCrouch();
    else if (e.code === 'KeyV') this.triggerWave();
    else if (e.code === 'KeyJ') this.triggerAttack();
    else if (e.code === 'KeyM') this.onOpenModal('map');
    else if (e.code === 'KeyG') this.onOpenModal('garage');
    else if (e.code === 'KeyP') this.onOpenModal('wardrobe');
    else if (e.code === 'Tab') {
      e.preventDefault();
      this.onOpenModal('missions');
    }
    if (this.activeVehicle) {
      if (e.code === 'KeyL') {
        const modes: Array<'off' | 'low' | 'high'> = ['off', 'low', 'high'];
        const next = modes[(modes.indexOf(this.activeVehicle.headlightMode ?? 'low') + 1) % modes.length];
        this.activeVehicle.headlightMode = next;
        this.showToast(`Headlights: ${next.toUpperCase()}`, 'neutral');
      } else if (e.code === 'KeyN') {
        this.toggleVehicleWindows();
      } else if (e.code === 'KeyO') {
        this.toggleVehicleDoors();
      } else if (e.code === 'KeyZ') {
        this.toggleVehicleHazard();
      } else if (e.code === 'KeyK') {
        this.activeVehicle.wipersActive = !this.activeVehicle.wipersActive;
        this.showToast(`Wipers: ${this.activeVehicle.wipersActive ? 'ON' : 'OFF'}`, 'neutral');
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (e.target !== this.renderer.domElement) return;
    if (this.activeCamPointerId !== null) return;
    this.activeCamPointerId = e.pointerId;
    this.draggingCam = true;
    this.camIdleTimer = 0;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture is unavailable
    }
    this.audio.unlock();
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.draggingCam || !this.started || e.pointerId !== this.activeCamPointerId) return;
    const dx = THREE.MathUtils.clamp(e.clientX - this.lastPtrX, -80, 80);
    const dy = THREE.MathUtils.clamp(e.clientY - this.lastPtrY, -80, 80);
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.camIdleTimer = 0;
    this.camYawOffset -= dx * 0.0058 * this.cameraSensitivity;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0042 * this.cameraSensitivity, 0.08, 0.78);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.activeCamPointerId !== null && e.pointerId !== this.activeCamPointerId) return;
    this.draggingCam = false;
    this.activeCamPointerId = null;
    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.virtualInput = {
      moveX: 0,
      moveY: 0,
      sprint: false,
      jump: false,
      heliUp: false,
      heliDown: false,
      handbrake: false,
    };
    this.draggingCam = false;
    this.activeCamPointerId = null;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) this.handleWindowBlur();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private attachEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    document.addEventListener('fullscreenchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.container);
    }
  }

  // --- Collision Resolution against Building AABBs via Spatial Grid ---
  private resolveColliders(x: number, z: number, radius: number, footY?: number): [number, number, boolean] {
    let hit = false;
    let rx = THREE.MathUtils.clamp(x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
    let rz = THREE.MathUtils.clamp(z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);

    const cols = this.colliderGrid.query(rx, rz, radius + 1.5);
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.disabled) continue;
      if (footY !== undefined) {
        if (footY + 1.55 <= (b.minY ?? -100)) continue;
        if (footY + 0.35 >= b.height) continue;
      }
      const cx = Math.max(b.minX, Math.min(rx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const penL = rx - b.minX;
          const penR = b.maxX - rx;
          const penB = rz - b.minZ;
          const penT = b.maxZ - rz;
          const minPen = Math.min(penL, penR, penB, penT);
          if (minPen === penL) rx = b.minX - radius;
          else if (minPen === penR) rx = b.maxX + radius;
          else if (minPen === penB) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
    return [rx, rz, hit];
  }

  // --- Main Simulation Tick ---
  private tick = () => {
    if (this.disposed) return;
    if (this.paused) {
      this.lastTime = performance.now();
      this.lastRenderTime = this.lastTime;
      if (this.isSoftwareGl) this.frameId = window.setTimeout(this.tick, 120);
      else this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    const now = performance.now();
    // Clean frame-pacing cap for 30 / 45 FPS Android power & stability targets
    if (!this.isSoftwareGl && this.targetFps < 60 && this.lastRenderTime > 0) {
      const minIntervalMs = 1000 / this.targetFps - 1.5;
      if (now - this.lastRenderTime < minIntervalMs) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }
    this.lastRenderTime = now;
    this.frameCounter = (this.frameCounter + 1) | 0;

    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.04, rawDt);
    this.lastTime = now;
    this.elapsed += dt;

    // Dynamic adaptive optimization to eliminate frame drops & micro-stuttering
    if (!this.isSoftwareGl && this.autoQuality && this.started && rawDt < 0.25) {
      this.fpsAccum += rawDt;
      this.fpsFrames += 1;
      if (this.fpsAccum >= 1.8) {
        const avgFps = this.fpsFrames / this.fpsAccum;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        if (avgFps < this.targetFps * 0.82) {
          this.autoRestoreStreak = 0;
          if (this.adaptivePr > 0.78) {
            this.adaptivePr = Math.max(0.72, +(this.adaptivePr - 0.14).toFixed(2));
            this.renderer.setPixelRatio(this.adaptivePr);
          } else if (this.shadowQuality === 'high') {
            this.applyShadowQuality('medium', true);
          } else if (this.shadowQuality === 'medium') {
            this.applyShadowQuality('low', true);
          } else if (this.shadowQuality === 'low' && avgFps < this.targetFps * 0.7) {
            this.applyShadowQuality('off', true);
          } else if (this.maxNpcAllowed > 32) {
            this.maxNpcAllowed = Math.max(32, this.maxNpcAllowed - 16);
          } else if (this.renderDistance > 360) {
            this.applyRenderDistance(this.renderDistance - 80, true);
          }
        } else if (avgFps >= this.targetFps * 0.96) {
          this.autoRestoreStreak += 1;
          const targetPr = this.getPresetTargetPixelRatio(this.graphicsQuality);
          if (this.autoRestoreStreak >= 3 && this.adaptivePr < targetPr - 0.05) {
            this.autoRestoreStreak = 0;
            this.adaptivePr = Math.min(targetPr, +(this.adaptivePr + 0.1).toFixed(2));
            this.renderer.setPixelRatio(this.adaptivePr);
          }
        } else {
          this.autoRestoreStreak = 0;
        }
      }
    }

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }

    if (this.bustedTimer > 0) {
      this.bustedTimer -= dt;
      if (this.bustedTimer <= 0) this.bustedNotice = false;
    }

    if (this.autoTime && this.started) {
      this.timeOfDay = (this.timeOfDay + dt * 0.09) % 24;
    }
    if (this.autoWeather && this.started) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        const order: WeatherKind[] =
          this.season === 'summer'
            ? ['clear', 'clear', 'clear', 'mist', 'rain']
            : this.season === 'winter'
              ? ['clear', 'mist', 'snow', 'snow']
              : ['clear', 'clear', 'mist', 'rain', 'snow'];
        this.weather = order[Math.floor(Math.random() * order.length)];
        this.weatherTimer = 55 + Math.random() * 45;
      }
    }

    this.updateAtmosphere(dt);

    if (this.started) {
      if (this.activeTrainRide) this.updateRidingTrain(dt);
      else if (this.activeGondolaCabin) this.updateRidingGondola(dt);
      else if (this.activeVehicle) this.updatePlayerVehicle(dt);
      else this.updatePlayerOnFoot(dt);

      this.updateActiveSport(dt);
      this.updateTrafficAndPolice(dt);
      this.updateMissions(dt);

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer > 28) {
        this.autoSaveTimer = 0;
        this.saveGame(true);
      }
    } else {
      // Keep traffic, buses & police patrols alive during cinematic intro & main menu
      this.updateTrafficAndPolice(dt);
      this.introShotTime += dt;
    }

    this.updatePedestrians(dt);
    this.updateBeacons(dt);
    this.updateWeatherParticles(dt);
    this.updateCamera(dt);

    // Update audio engine
    const closestPolice = this.getClosestPoliceDist();
    const altFactor = THREE.MathUtils.clamp((this.py - 18) / 62, 0, 1);
    const playerSiren = this.sirensActive && Boolean(this.activeVehicle && isPoliceVehicle(this.activeVehicle.kind));
    const nearWater = dalLakeMask(this.px, this.pz) > 0.08 || (this.px < -420 && this.px > -490 && Math.abs(this.pz + 18) < 28);
    const ridingTrainObj = this.activeTrainRide
      ? this.world.railway.trains.find((t) => t.id === this.activeTrainRide!.trainId)
      : null;
    this.audio.update(
      dt,
      this.activeVehicle ? VEHICLE_SPECS[this.activeVehicle.kind].domain : null,
      this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0,
      this.wantedLevel,
      closestPolice,
      this.weather,
      Boolean(this.activeGondolaCabin),
      altFactor,
      playerSiren,
      nearWater,
      Boolean(ridingTrainObj),
      ridingTrainObj ? ridingTrainObj.speed : 0,
      0,
      this.activeVehicle ? this.activeVehicle.kind : null,
    );

    // Direct crisp WebGL render (zero bloom washout or milky overlay)
    this.renderer.render(this.scene, this.camera);

    // Push throttled React HUD updates (~9.5 Hz to avoid GC & React re-render pressure on mobile)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.105) {
      this.hudTimer = 0;
      this.pushHudSnapshot();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private getMoveAxes(): {
    x: number;
    y: number;
    sprint: boolean;
    jump: boolean;
    handbrake: boolean;
    heliUp: boolean;
    heliDown: boolean;
  } {
    const sensScale = 0.7 + 0.3 * this.joystickSensitivity;
    let x = THREE.MathUtils.clamp(this.virtualInput.moveX * sensScale, -1, 1);
    let y = THREE.MathUtils.clamp(this.virtualInput.moveY * (this.activeVehicle ? 1 : sensScale), -1, 1);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    x = THREE.MathUtils.clamp(x, -1, 1);
    y = THREE.MathUtils.clamp(y, -1, 1);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualInput.sprint;
    const jump = this.keys.has('Space') || this.virtualInput.jump;
    const handbrake = this.keys.has('Space') || Boolean(this.virtualInput.handbrake);
    const heliUp = this.keys.has('Space') || this.keys.has('KeyU') || this.virtualInput.heliUp;
    const heliDown = this.keys.has('ShiftLeft') || this.keys.has('KeyJ') || this.virtualInput.heliDown;
    return { x, y, sprint, jump, handbrake, heliUp, heliDown };
  }

  private updatePlayerOnFoot(dt: number) {
    const input = this.getMoveAxes();
    if (this.keys.has('KeyQ')) this.camYawOffset += dt * 1.8;
    if (this.keys.has('KeyR')) this.camYawOffset -= dt * 1.8;

    const moving = Math.hypot(input.x, input.y) > 0.08;
    if (moving && this.isSitting) this.isSitting = false;
    if ((moving || input.jump) && this.isPraying) {
      this.isPraying = false;
      if (this.playerRig.leftShoe) this.playerRig.leftShoe.visible = true;
      if (this.playerRig.rightShoe) this.playerRig.rightShoe.visible = true;
      if (this.playerRig.prayerCap) this.playerRig.prayerCap.visible = false;
    }
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
    const isSprinting = input.sprint && moving && this.stamina > 4 && !this.inWater && !this.isAiming;
    if (isSprinting && this.isCrouching) this.isCrouching = false;
    const moveSpeed = this.inWater
      ? 5.2
      : this.isAiming
        ? 3.8
        : this.isCrouching
          ? 3.4
          : isSprinting
            ? 12.2
            : 6.8;

    if (isSprinting) this.stamina = Math.max(0, this.stamina - dt * 22);
    else this.stamina = Math.min(100, this.stamina + dt * 14);

    if (moving) {
      // Camera-relative heading using smoothly damped camera yaw
      const camDirX = -Math.sin(this.smoothCamYawOffset);
      const camDirZ = -Math.cos(this.smoothCamYawOffset);
      const rightX = Math.cos(this.smoothCamYawOffset);
      const rightZ = -Math.sin(this.smoothCamYawOffset);
      const dx = camDirX * input.y + rightX * input.x;
      const dz = camDirZ * input.y + rightZ * input.x;
      const mag = Math.hypot(dx, dz) || 1;
      const targetVx = (dx / mag) * moveSpeed;
      const targetVz = (dz / mag) * moveSpeed;
      this.pvx = THREE.MathUtils.damp(this.pvx, targetVx, 14, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, targetVz, 14, dt);
      const targetYaw = Math.atan2(targetVx, targetVz);
      let diff = targetYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * (1 - Math.exp(-13 * dt));
    } else {
      this.pvx = THREE.MathUtils.damp(this.pvx, 0, 12, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, 0, 12, dt);
    }

    const [nx, nz] = this.resolveColliders(this.px + this.pvx * dt, this.pz + this.pvz * dt, 0.52, this.py);
    this.px = nx;
    this.pz = nz;

    const gh = walkableSurfaceHeightAt(this.px, this.pz, this.py);
    this.inWater = gh < WATER_LEVEL - 0.35;

    if (this.inWater) {
      const swimSurface = WATER_LEVEL - 0.65;
      this.py = THREE.MathUtils.damp(this.py, swimSurface, 8, dt);
      this.pvy = 0;
      this.onGround = false;
    } else {
      if (this.onGround && input.jump) {
        this.pvy = 7.8;
        this.onGround = false;
        this.isSitting = false;
        this.isCrouching = false;
      }
      this.pvy -= 19.6 * dt;
      this.py += this.pvy * dt;
      // Smoothly lock onto stairs/elevators descending or moving upward
      if (this.py <= gh || (this.onGround && Math.abs(this.py - gh) < 0.42 && !input.jump)) {
        this.py = gh;
        this.pvy = 0;
        this.onGround = true;
      }
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    // --- Articulated Living Human Animation (walk / run / jump / swim / sit / punch / aim / idle + blink/breath/cloth/hair) ---
    const horizSpeed = Math.hypot(this.pvx, this.pvz);
    const rig = this.playerRig;
    const breath = Math.sin(this.elapsed * 1.9);

    // Turning angular velocity for secondary hair & cloth sway
    let yawDelta = this.pYaw - this.prevPYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevPYaw = this.pYaw;
    const yawRate = dt > 0.0001 ? THREE.MathUtils.clamp(yawDelta / dt, -8, 8) : 0;

    if (this.inWater) {
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0, 10, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 1.05, 8, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0, 8, dt);
      this.walkPhase += dt * (horizSpeed > 0.5 ? 6.5 : 2.2);
      rig.leftArm.rotation.x = Math.sin(this.walkPhase) * 0.9 - 1.2;
      rig.rightArm.rotation.x = -Math.sin(this.walkPhase) * 0.9 - 1.2;
      rig.leftForearm.rotation.x = -0.35;
      rig.rightForearm.rotation.x = -0.35;
      rig.leftLeg.rotation.x = Math.sin(this.walkPhase * 1.4) * 0.35;
      rig.rightLeg.rotation.x = -Math.sin(this.walkPhase * 1.4) * 0.35;
      rig.leftShin.rotation.x = 0.28 + Math.max(0, Math.sin(this.walkPhase * 1.4)) * 0.25;
      rig.rightShin.rotation.x = 0.28 + Math.max(0, -Math.sin(this.walkPhase * 1.4)) * 0.25;
    } else if (this.isPraying) {
      this.applyNamazPose(rig, this.elapsed % 44, dt);
    } else if (this.isSitting) {
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, -0.38, 10, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, -0.04, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0, 8, dt);
      rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, breath * 0.015 + 0.06, 8, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.42, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -1.42, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 1.46, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 1.46, 10, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.45, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.45, 10, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.78, 10, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.78, 10, dt);
    } else if (this.attackTimer > 0) {
      const punch = Math.sin((this.attackTimer / 0.38) * Math.PI);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0, 12, dt);
      rig.body.rotation.x = 0.14 * punch;
      rig.spine.rotation.y = -0.32 * punch;
      rig.rightArm.rotation.x = -1.65 * punch;
      rig.rightForearm.rotation.x = -0.22 * punch;
      rig.leftArm.rotation.x = -0.45 * punch;
      rig.leftForearm.rotation.x = -0.95 * punch;
      rig.leftShin.rotation.x = 0.14 * punch;
      rig.rightShin.rotation.x = 0.08 * punch;
    } else if (this.isAiming) {
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, -0.02, 12, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.04, 12, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0.2, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.45, 12, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.2, 12, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.05, 12, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.68, 12, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.1, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.12, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.14, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.14, 10, dt);
    } else if (!this.onGround) {
      // Smooth mid-air jump pose with tucked knees & balance arms
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0, 12, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.08, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0, 10, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.58, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.45, 10, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.65, 10, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.55, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.48, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.18, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.72, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.42, 10, dt);
    } else if (this.isCrouching) {
      // Natural stealth crouch posture (idle or sneaking walk)
      if (horizSpeed > 0.25) this.walkPhase += dt * 1.45 * horizSpeed;
      const crouchSwing = Math.min(0.36, horizSpeed * 0.09);
      rig.body.position.y = THREE.MathUtils.damp(
        rig.body.position.y,
        -0.32 + Math.abs(Math.sin(this.walkPhase)) * (horizSpeed > 0.25 ? 0.025 : 0),
        12,
        dt,
      );
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.26, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, Math.sin(this.walkPhase) * 0.06, 8, dt);
      rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, 0.14 + breath * 0.015, 8, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.78 - Math.sin(this.walkPhase) * crouchSwing, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.78 + Math.sin(this.walkPhase) * crouchSwing, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.92 + Math.max(0, Math.sin(this.walkPhase)) * 0.18, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.92 + Math.max(0, -Math.sin(this.walkPhase)) * 0.18, 10, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.32 + Math.sin(this.walkPhase) * crouchSwing * 0.6, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.32 - Math.sin(this.walkPhase) * crouchSwing * 0.6, 10, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.58, 10, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.58, 10, dt);
    } else if (horizSpeed > 0.38) {
      // Natural human walk / run cycle with pelvic bob, torso counter-twist, knee flexion & elbow bend
      this.walkPhase += dt * (isSprinting ? 1.05 : 1.25) * horizSpeed;
      const phase = this.walkPhase;
      const swing = Math.min(isSprinting ? 0.88 : 0.56, horizSpeed * (isSprinting ? 0.088 : 0.082));
      const bob = Math.abs(Math.sin(phase)) * (isSprinting ? 0.055 : 0.026);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, bob, 14, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, isSprinting ? 0.13 : 0.04, 10, dt);
      rig.spine.rotation.y = Math.sin(phase) * (isSprinting ? 0.14 : 0.085);
      rig.spine.rotation.x = breath * 0.012;

      rig.leftArm.rotation.x = Math.sin(phase) * swing;
      rig.rightArm.rotation.x = -Math.sin(phase) * swing;
      // Natural flexed elbows (deeper bend when swinging forward & running)
      const baseElbow = isSprinting ? -0.92 : -0.26;
      rig.leftForearm.rotation.x = baseElbow - Math.max(0, -Math.sin(phase)) * 0.36;
      rig.rightForearm.rotation.x = baseElbow - Math.max(0, Math.sin(phase)) * 0.36;

      rig.leftLeg.rotation.x = -Math.sin(phase) * swing * 1.08;
      rig.rightLeg.rotation.x = Math.sin(phase) * swing * 1.08;
      // Natural trailing-leg knee bend during swing phase
      rig.leftShin.rotation.x = Math.max(0.04, Math.sin(phase + 0.55)) * (isSprinting ? 0.92 : 0.52);
      rig.rightShin.rotation.x = Math.max(0.04, -Math.sin(phase + 0.55)) * (isSprinting ? 0.92 : 0.52);
    } else if (this.waveTimer > 0) {
      // Friendly raised-arm Kashmiri waving greeting pose (matches reference Waving pose)
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      const waveOsc = Math.sin(this.elapsed * 9.5);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, breath * 0.008, 10, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.01, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0.14, 8, dt);
      rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, breath * 0.015, 8, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.55, 11, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.32 + waveOsc * 0.14, 12, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.35 + waveOsc * 0.18, 12, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.05, 8, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.06, 8, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.18, 8, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.0, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.03, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.03, 10, dt);
    } else if (this.activeSpeech) {
      // Expressive conversational talking pose (raised gesturing right hand + gentle torso sway)
      const gesture = Math.sin(this.elapsed * 4.4);
      const gesture2 = Math.cos(this.elapsed * 2.8);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, breath * 0.009, 10, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.025, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, gesture2 * 0.06, 8, dt);
      rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, breath * 0.018 + 0.02, 8, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.78 + gesture * 0.14, 9, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.18 + gesture2 * 0.06, 9, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.92 + gesture * 0.18, 9, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.18 - gesture2 * 0.08, 8, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.08, 8, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.34, 8, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.0, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.03, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.03, 10, dt);
    } else {
      // Relaxed living standing idle (gentle breathing rise, soft weight shift & natural elbow rest)
      const sway = Math.sin(this.elapsed * 0.85) * 0.018;
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, breath * 0.008, 10, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.01, 10, dt);
      rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, sway, 8, dt);
      rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, breath * 0.018, 8, dt);
      rig.spine.scale.y = 1 + breath * 0.006;
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.04 + breath * 0.015, 8, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.02 - breath * 0.015, 8, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.045, 8, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.045, 8, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.18, 8, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.2, 8, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.0, 10, dt);
      rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, 0.03, 10, dt);
      rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, 0.03, 10, dt);
    }

    // --- Natural Periodic Head Look & Neck Counter-Stabilization ---
    if (horizSpeed < 0.35 && !this.isAiming && this.attackTimer <= 0) {
      this.idleLookTimer -= dt;
      if (this.idleLookTimer <= 0) {
        this.idleLookTimer = 2.4 + Math.random() * 3.8;
        this.idleLookYaw = (Math.random() - 0.5) * 0.42;
        this.idleLookPitch = (Math.random() - 0.5) * 0.14;
      }
      rig.neck.rotation.y = THREE.MathUtils.damp(rig.neck.rotation.y, this.idleLookYaw * 0.5, 4.5, dt);
      rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, this.idleLookYaw * 0.5, 4.5, dt);
      rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, this.idleLookPitch, 4.5, dt);
    } else {
      rig.neck.rotation.y = THREE.MathUtils.damp(rig.neck.rotation.y, -rig.spine.rotation.y * 0.65, 8, dt);
      rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, 0, 8, dt);
      rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, this.isAiming ? -0.04 : 0.02, 8, dt);
    }

    // --- Realistic Involuntary Blinking (occasional natural double-blink) ---
    if (rig.leftEyelid && rig.rightEyelid) {
      if (this.blinkProgress > 0) {
        this.blinkProgress += dt * 6.4; // ~0.16s full blink
        const blinkAmt = Math.sin(Math.min(1, this.blinkProgress) * Math.PI);
        const lidAngle = THREE.MathUtils.lerp(-0.82, 0.06, blinkAmt);
        rig.leftEyelid.rotation.x = lidAngle;
        rig.rightEyelid.rotation.x = lidAngle;
        if (this.blinkProgress >= 1) {
          this.blinkProgress = 0;
          if (this.doubleBlinkPending) {
            this.doubleBlinkPending = false;
            this.blinkTimer = 0.16;
          } else {
            this.blinkTimer = 2.6 + Math.random() * 3.4;
          }
        }
      } else {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkProgress = 0.01;
          this.doubleBlinkPending = Math.random() < 0.22;
        }
        rig.leftEyelid.rotation.x = -0.82;
        rig.rightEyelid.rotation.x = -0.82;
      }
    }

    // --- Subtle Facial Expression (eyebrow lift on jump/sprint/attack/aim) ---
    if (rig.leftBrow && rig.rightBrow) {
      const browLift = !this.onGround || isSprinting ? 0.0055 : this.isAiming || this.attackTimer > 0 ? -0.003 : 0;
      const targetY = 0.044 + browLift;
      rig.leftBrow.position.y = THREE.MathUtils.damp(rig.leftBrow.position.y, targetY, 10, dt);
      rig.rightBrow.position.y = THREE.MathUtils.damp(rig.rightBrow.position.y, targetY, 10, dt);
    }

    // --- Secondary Cloth Sway (Pheran Skirt & Shawl Physics) ---
    const targetSkirtX = this.isSitting
      ? -0.92
      : THREE.MathUtils.clamp(-horizSpeed * 0.028 - this.pvy * 0.012, -0.26, 0.22);
    const targetSkirtZ = THREE.MathUtils.clamp(yawRate * 0.042, -0.22, 0.22);
    this.skirtSwayX = THREE.MathUtils.damp(this.skirtSwayX, targetSkirtX, 8, dt);
    this.skirtSwayZ = THREE.MathUtils.damp(this.skirtSwayZ, targetSkirtZ, 8, dt);
    rig.skirtGroup.rotation.x = this.skirtSwayX + Math.sin(this.walkPhase) * (horizSpeed > 0.4 ? 0.04 : 0);
    rig.skirtGroup.rotation.z = this.skirtSwayZ;
    rig.shawlFront.rotation.x = -0.02 + this.skirtSwayX * 0.45 - Math.abs(Math.sin(this.walkPhase)) * (horizSpeed > 0.4 ? 0.055 : 0);
    rig.shawlFront.rotation.z = this.skirtSwayZ * 0.55;
    rig.shawlBack.rotation.x = 0.04 - this.skirtSwayX * 0.6;

    // --- Secondary Hair Lock Sway ---
    if (rig.hairPhysics) {
      const hTargetX = THREE.MathUtils.clamp(-horizSpeed * 0.012 - this.pvy * 0.008, -0.09, 0.09);
      const hTargetZ = THREE.MathUtils.clamp(yawRate * 0.018, -0.09, 0.09);
      this.hairSwayX = THREE.MathUtils.damp(this.hairSwayX, hTargetX, 11, dt);
      this.hairSwayZ = THREE.MathUtils.damp(this.hairSwayZ, hTargetZ, 11, dt);
      rig.hairPhysics.rotation.x = this.hairSwayX;
      rig.hairPhysics.rotation.z = this.hairSwayZ;
    }
  }

  private updatePlayerVehicle(dt: number) {
    const v = this.activeVehicle!;
    const spec = VEHICLE_SPECS[v.kind];
    const input = this.getMoveAxes();
    const isHandbrake = input.handbrake && spec.domain === 'land';

    if (spec.domain === 'air') {
      // Helicopter flight physics
      const fwd = input.y;
      const turn = -input.x;
      v.yaw += turn * spec.turnRate * dt;
      v.speed = THREE.MathUtils.damp(v.speed, fwd * spec.maxSpeed, 2.2, dt);

      const lift = input.heliUp ? 13 : input.heliDown ? -11 : 0;
      v.vy = THREE.MathUtils.damp(v.vy, lift, 3.6, dt);

      const nx = THREE.MathUtils.clamp(v.x + Math.sin(v.yaw) * v.speed * dt, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      const nz = THREE.MathUtils.clamp(v.z + Math.cos(v.yaw) * v.speed * dt, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      v.x = nx;
      v.z = nz;
      const floorY = Math.max(WATER_LEVEL + 0.4, groundHeightAt(v.x, v.z));
      v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, floorY, 155);
      v.visual.group.position.set(v.x, v.y, v.z);
      v.visual.group.rotation.order = 'YXZ';
      v.visual.group.rotation.y = v.yaw;
      v.visual.group.rotation.x = THREE.MathUtils.damp(v.visual.group.rotation.x, fwd * 0.16, 4, dt);
      v.visual.group.rotation.z = THREE.MathUtils.damp(v.visual.group.rotation.z, turn * 0.22, 4, dt);

      if (v.visual.mainRotor) v.visual.mainRotor.rotation.y += dt * (v.y > floorY + 0.5 ? 24 : 8);
      if (v.visual.tailRotor) v.visual.tailRotor.rotation.x += dt * 32;
    } else if (spec.domain === 'water') {
      // Shikara / Speedboat physics inside Dal Lake
      if (input.y > 0) v.speed += input.y * spec.acceleration * dt;
      else if (input.y < 0) v.speed += input.y * spec.brakeForce * dt;
      else v.speed *= Math.exp(-1.4 * dt);
      v.speed = THREE.MathUtils.clamp(v.speed, -spec.reverseSpeed, spec.maxSpeed);

      v.steer = THREE.MathUtils.damp(v.steer, -input.x, 5, dt);
      v.yaw += v.steer * spec.turnRate * Math.min(1, 0.35 + Math.abs(v.speed) / 8) * dt;

      const candX = v.x + Math.sin(v.yaw) * v.speed * dt;
      const candZ = v.z + Math.cos(v.yaw) * v.speed * dt;
      if (groundHeightAt(candX, candZ) < WATER_LEVEL + 0.15) {
        v.x = candX;
        v.z = candZ;
      } else {
        v.speed *= -0.25;
      }
      const bob = Math.sin(this.elapsed * 2.1 + v.x * 0.2) * 0.12;
      v.y = WATER_LEVEL - 0.12 + bob;
      v.visual.group.position.set(v.x, v.y, v.z);
      v.visual.group.rotation.y = v.yaw;
      v.visual.group.rotation.x = Math.sin(this.elapsed * 1.6) * 0.025 - (v.speed / spec.maxSpeed) * 0.06;
      v.visual.group.rotation.z = v.steer * 0.08 * Math.min(1, Math.abs(v.speed) / 10);
      if (v.visual.propeller) v.visual.propeller.rotation.z += dt * (2 + Math.abs(v.speed) * 2.2);
    } else {
      // Land Vehicle Physics (Cars, SUVs, Auto, Bike, Scooter) with Indian Bikes Driving 3D ease & stability
      const surf = closestRoadSurface(v.x, v.z);
      const isSnowy = (this.season === 'winter' && v.y > 4) || (this.season !== 'summer' && v.x < -252 && v.z < -148 && v.y > 11.2);
      const isMuddy = !isSnowy && (surf.segment.surface === 'dirt' || (surf.dist > surf.segment.width * 0.65 && this.weather === 'rain'));
      const accelGrip = isSnowy ? 0.78 : isMuddy ? 0.86 : 1.0;
      const steerGrip = isSnowy ? 0.78 : isMuddy ? 0.9 : 1.0;
      const surfaceDrag = isSnowy ? 1.35 : isMuddy ? 2.5 : 1.9;
      const isTwoWheeler = v.kind === 'bike' || v.kind === 'scooter';

      const boost = input.sprint ? 1.18 : 1.0;
      const driveY = this.reverseGear && input.y > 0.05 ? -input.y * 0.78 : input.y;
      if (isHandbrake) {
        v.speed *= Math.exp(-(isSnowy ? 4.2 : 7.5) * dt);
      } else if (this.reverseGear && input.y < -0.05) {
        // Brake pedal while Reverse gear engaged cleanly decelerates to 0
        v.speed += -input.y * (v.speed < -0.4 ? spec.brakeForce * accelGrip : 0) * dt;
        if (v.speed > 0) v.speed *= Math.exp(-6.0 * dt);
      } else if (driveY > 0) {
        v.speed += driveY * spec.acceleration * boost * accelGrip * dt;
      } else if (driveY < 0) {
        v.speed += driveY * (v.speed > 0.5 ? spec.brakeForce * accelGrip : spec.acceleration * 0.72 * accelGrip) * dt;
      } else {
        v.speed *= Math.exp(-surfaceDrag * dt);
      }
      v.speed = THREE.MathUtils.clamp(v.speed, -spec.reverseSpeed, spec.maxSpeed * boost * (isMuddy ? 0.88 : 1.0));

      const dirSign = v.speed >= -0.2 ? 1 : -1;
      const steerTarget = -input.x;
      const steerSmooth = isTwoWheeler ? 10.5 : isSnowy ? 5.2 : 8.8;
      v.steer = THREE.MathUtils.damp(v.steer, steerTarget, steerSmooth, dt);
      // Beginner-friendly turning curve: responsive at low speed, steady at top speed
      const absSpd = Math.abs(v.speed);
      const speedTurnFactor = absSpd > 0.35 ? Math.min(1, 0.25 + absSpd / 4.2) : 0;
      const highSpeedStabilizer = isTwoWheeler ? 1 - Math.min(0.28, (absSpd / spec.maxSpeed) * 0.28) : 1;
      v.yaw +=
        v.steer *
        spec.turnRate *
        steerGrip *
        speedTurnFactor *
        highSpeedStabilizer *
        dirSign *
        (isHandbrake ? 1.25 : 1) *
        dt;

      const candX = v.x + Math.sin(v.yaw) * v.speed * dt;
      const candZ = v.z + Math.cos(v.yaw) * v.speed * dt;

      // Prevent driving deep into Dal Lake while keeping wooden docks safe
      const gh = walkableSurfaceHeightAt(candX, candZ);
      if (gh < WATER_LEVEL - 0.55) {
        v.speed *= 0.6;
        if (gh < WATER_LEVEL - 1.2) {
          this.showToast('Water is too deep — grab a Shikara or Speedboat at Dal Gate!', 'warning');
          this.handleEnterExitVehicle();
          return;
        }
      }

      const [rx, rz, hit] = this.resolveColliders(candX, candZ, spec.width * 0.62);
      if (hit) {
        if (Math.abs(v.speed) > 9) {
          v.health = Math.max(20, v.health - Math.abs(v.speed) * 0.55);
          v.speed *= -0.28;
          this.audio.playChime('alert');
        } else {
          v.speed *= 0.72;
        }
      }
      v.x = rx;
      v.z = rz;
      const targetY = Math.max(WATER_LEVEL - 0.2, walkableSurfaceHeightAt(v.x, v.z));
      v.y = targetY > v.y + 0.25 ? targetY : THREE.MathUtils.damp(v.y, targetY, 18, dt);

      v.visual.group.position.set(v.x, v.y, v.z);
      v.visual.group.rotation.y = v.yaw;

      // True 2D terrain slope pitch & roll + suspension acceleration squat/dive
      const [nx, , nz] = groundNormalAt(v.x, v.z);
      const fwdSlope = Math.asin(THREE.MathUtils.clamp(-(nx * Math.sin(v.yaw) + nz * Math.cos(v.yaw)), -0.38, 0.38)) * 0.72;
      const latSlope = Math.asin(THREE.MathUtils.clamp(nx * Math.cos(v.yaw) - nz * Math.sin(v.yaw), -0.32, 0.32)) * 0.42;
      const accelPitch = THREE.MathUtils.clamp(-input.y * 0.025, -0.04, 0.04);
      v.pitch = THREE.MathUtils.damp(v.pitch ?? 0, fwdSlope + accelPitch, 9, dt);
      const lean = v.kind === 'bike' || v.kind === 'scooter' ? v.steer * 0.34 * speedTurnFactor : v.steer * 0.048 * speedTurnFactor;
      v.roll = THREE.MathUtils.damp(v.roll ?? 0, -lean + latSlope, 9, dt);
      v.visual.group.rotation.x = v.pitch;
      v.visual.group.rotation.z = v.roll;

      // Spin wheels & turn cockpit steering wheel
      for (const w of v.visual.wheels) w.rotation.x += (v.speed / 0.38) * dt;
      if (v.visual.steeringWheel) v.visual.steeringWheel.rotation.z = v.steer * 0.85;

      // Update braking, reverse, turn indicators & mechanical doors/windows/exhaust
      v.isBraking = isHandbrake || (input.y < -0.1 && v.speed > 0.6);
      v.isReversing = v.speed < -0.45;
      if (v.hazardOn) {
        v.turnSignal = 'none';
      } else if (this.manualIndicatorSide !== 'none') {
        v.turnSignal = this.manualIndicatorSide;
      } else {
        v.turnSignal = v.steer > 0.25 ? 'left' : v.steer < -0.25 ? 'right' : 'none';
      }
      if (v.doorAutoTimer && v.doorAutoTimer > 0) {
        v.doorAutoTimer = Math.max(0, v.doorAutoTimer - dt);
        if (v.doorAutoTimer === 0) v.doorsOpen = false;
      }
      this.animateVehicleMechanics(v, dt, true);

      // Smooth vehicle-to-vehicle physical separation & collision impulse at all speeds
      for (const other of this.vehicles) {
        if (other === v || other.visual.group.visible === false) continue;
        const dx = v.x - other.x;
        if (dx > 12 || dx < -12) continue;
        const dz = v.z - other.z;
        if (dz > 12 || dz < -12) continue;
        const otherSpec = VEHICLE_SPECS[other.kind];
        if (otherSpec.domain !== 'land') continue;
        const d = Math.hypot(dx, dz);
        const minSep = (spec.width + otherSpec.width) * 0.48 + 0.55;
        if (d < minSep) {
          const invD = d > 0.001 ? 1 / d : 1;
          const pushX = d > 0.001 ? dx * invD : Math.cos(v.yaw);
          const pushZ = d > 0.001 ? dz * invD : -Math.sin(v.yaw);
          const overlap = minSep - d;
          const [nvx, nvz] = this.resolveColliders(v.x + pushX * overlap * 0.65, v.z + pushZ * overlap * 0.65, spec.width * 0.6);
          v.x = nvx;
          v.z = nvz;
          v.visual.group.position.set(v.x, v.y, v.z);
          if (!other.isTraffic) {
            const [ox, oz] = this.resolveColliders(other.x - pushX * overlap * 0.35, other.z - pushZ * overlap * 0.35, otherSpec.width * 0.55);
            other.x = ox;
            other.z = oz;
            other.visual.group.position.set(other.x, other.y, other.z);
          }
          if (Math.abs(v.speed) > 9) {
            v.speed *= -0.25;
            other.speed = Math.min(otherSpec.maxSpeed, other.speed + 5.5);
            this.escalateWanted(other.isPolice ? 2 : 1);
            this.audio.playChime('alert');
          } else {
            v.speed *= 0.78;
          }
        }
      }
    }

    // Sync player coordinates to vehicle
    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    this.pYaw = v.yaw;
    this.inWater = false;

    // Gentle camera yaw re-centering behind vehicle only after player stops dragging for 2 seconds
    if (this.draggingCam) {
      this.camIdleTimer = 0;
    } else {
      this.camIdleTimer = Math.min(10, this.camIdleTimer + dt);
      if (this.camIdleTimer > 2.0 && Math.abs(v.speed) > 2 && this.cameraMode === 'chase') {
        this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 1.4, dt);
      }
    }
  }

  private escalateWanted(add = 1) {
    this.wantedLevel = Math.min(5, this.wantedLevel + add);
    this.wantedTimer = 24 + this.wantedLevel * 6;
    this.showToast(`Wanted Level ${this.wantedLevel} ★ — evade Police Patrol or respray at a Garage`, 'warning');
  }

  private getClosestPoliceDist(): number {
    let best = 999;
    for (const v of this.vehicles) {
      if (!v.isPolice) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < best) best = d;
    }
    return best;
  }

  private updateTrafficAndPolice(dt: number) {
    if (this.wantedLevel > 0) {
      this.wantedTimer -= dt;
      if (this.wantedTimer <= 0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedTimer = this.wantedLevel > 0 ? 18 : 0;
        if (this.wantedLevel === 0) this.showToast('Police lost sight of you — Wanted cleared', 'success');
      }
    }

    let trafficCount = 0;
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) {
        if (v.isPolice && v.visual.sirenRed && v.visual.sirenBlue) {
          v.sirenTimer = (v.sirenTimer ?? 0) + dt * 12;
          const flash = Math.sin(v.sirenTimer) > 0;
          (v.visual.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = this.sirensActive && flash ? 2.8 : 0.15;
          (v.visual.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = this.sirensActive && !flash ? 2.8 : 0.15;
        }
        continue;
      }

      if (v.isTraffic) {
        if (trafficCount >= this.maxTrafficAllowed) {
          if (v.visual.group.visible) v.visual.group.visible = false;
          trafficCount += 1;
          continue;
        }
        trafficCount += 1;
      }

      // Ambient drifting shikaras
      if (v.kind === 'shikara' && v.isTraffic) {
        v.x += Math.sin(this.elapsed * 0.15) * dt * 1.4;
      }

      // Flash police lights on patrolling/wanted NPC police vehicles
      if (v.isPolice && v.visual.sirenRed && v.visual.sirenBlue) {
        const dx = this.px - v.x;
        const dz = this.pz - v.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < 260 * 260) {
          v.sirenTimer = (v.sirenTimer ?? 0) + dt * 11;
          const flash = Math.sin(v.sirenTimer) > 0;
          const isLit = this.wantedLevel > 0 || v.isTraffic;
          (v.visual.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = isLit && flash ? 2.6 : 0.18;
          (v.visual.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = isLit && !flash ? 2.6 : 0.18;
        }

        if (this.wantedLevel > 0 && distSq < 260 * 260) {
          const dist = Math.sqrt(distSq);
          let desiredYaw = Math.atan2(dx, dz);
          // 3-ray whisker obstacle & water check so police steer cleanly around buildings and Dal Lake
          const probeDist = 5.5;
          const probeAngles = [desiredYaw, desiredYaw + 0.52, desiredYaw - 0.52];
          for (let pIdx = 0; pIdx < probeAngles.length; pIdx++) {
            const ang = probeAngles[pIdx];
            const pxProbe = v.x + Math.sin(ang) * probeDist;
            const pzProbe = v.z + Math.cos(ang) * probeDist;
            const [, , probeHit] = this.resolveColliders(pxProbe, pzProbe, 1.35);
            const probeWater = groundHeightAt(pxProbe, pzProbe) <= WATER_LEVEL - 0.1;
            if (!probeHit && !probeWater) {
              desiredYaw = ang;
              break;
            }
          }

          let diff = desiredYaw - v.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.yaw += THREE.MathUtils.clamp(diff, -dt * 2.4, dt * 2.4);

          const chaseSpeed = (v.stuckTimer ?? 0) > 1.2
            ? -6.5
            : Math.min(20 + this.wantedLevel * 2.2, dist > 6 ? 24 : 5);
          v.speed = THREE.MathUtils.damp(v.speed, chaseSpeed, 2.8, dt);

          const candX = v.x + Math.sin(v.yaw) * v.speed * dt;
          const candZ = v.z + Math.cos(v.yaw) * v.speed * dt;
          if (groundHeightAt(candX, candZ) > WATER_LEVEL - 0.1) {
            const [rx, rz, hit] = this.resolveColliders(candX, candZ, 1.4);
            const moved = Math.hypot(rx - v.x, rz - v.z);
            if (hit || moved < Math.abs(v.speed) * dt * 0.25) {
              v.stuckTimer = (v.stuckTimer ?? 0) + dt;
              if (v.stuckTimer > 2.2) {
                v.stuckTimer = 0;
                v.yaw += 0.85;
              }
            } else {
              v.stuckTimer = Math.max(0, (v.stuckTimer ?? 0) - dt);
            }
            v.x = rx;
            v.z = rz;
            v.y = walkableSurfaceHeightAt(v.x, v.z);
          } else {
            v.yaw += dt * 2.2;
          }
          const [nx, , nz] = groundNormalAt(v.x, v.z);
          const fwdSlope = Math.asin(THREE.MathUtils.clamp(-(nx * Math.sin(v.yaw) + nz * Math.cos(v.yaw)), -0.35, 0.35)) * 0.7;
          v.pitch = THREE.MathUtils.damp(v.pitch ?? 0, fwdSlope, 8, dt);
          v.visual.group.position.set(v.x, v.y, v.z);
          v.visual.group.rotation.y = v.yaw;
          v.visual.group.rotation.x = v.pitch;
          for (const w of v.visual.wheels) w.rotation.x += (v.speed / 0.42) * dt;

          // Busted check if police pins player on foot or stopped
          const pSpeed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : Math.hypot(this.pvx, this.pvz);
          if (dist < 4.5 && pSpeed < 4.5 && !this.inWater && (!this.activeVehicle || VEHICLE_SPECS[this.activeVehicle.kind].domain === 'land')) {
            this.handleBusted();
          }
          continue;
        }
      }

      // Ambient road traffic following city or highway loop waypoints with distance LOD & anti-congestion recovery
      if (v.isTraffic) {
        const pdx = this.px - v.x;
        const pdz = this.pz - v.z;
        const pDistSq = pdx * pdx + pdz * pdz;
        const isNearTraffic = pDistSq < 210 * 210;
        if (!isNearTraffic && ((trafficCount + this.frameCounter) & 1) !== 0) {
          continue;
        }
        const tDt = isNearTraffic ? dt : dt * 2;

        const routePts = v.trafficRoute === 'highway' ? HIGHWAY_LOOP_PTS : TRAFFIC_LOOP_PTS;
        const idx = (v.trafficIdx ?? 0) % routePts.length;
        const [tx, tz] = routePts[idx];
        const dx = tx - v.x;
        const dz = tz - v.z;
        if (dx * dx + dz * dz < 81) {
          v.trafficIdx = (idx + 1) % routePts.length;
        }
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += THREE.MathUtils.clamp(diff, -tDt * 1.75, tDt * 1.75);

        let targetSpeed = v.trafficRoute === 'highway' ? 12.2 : 9.4;
        const fwdX = Math.sin(v.yaw);
        const fwdZ = Math.cos(v.yaw);
        if (isNearTraffic) {
          if (pDistSq < 72.25) {
            const pDist = Math.sqrt(pDistSq);
            if ((pdx * fwdX + pdz * fwdZ) / (pDist || 1) > 0.55) {
              targetSpeed = pDist < 5 ? 0 : 3.2;
            }
          } else {
            for (let j = 0; j < this.vehicles.length; j++) {
              const other = this.vehicles[j];
              if (other === v || !other.visual.group.visible || VEHICLE_SPECS[other.kind].domain !== 'land') continue;
              const odx = other.x - v.x;
              if (odx > 8 || odx < -8) continue;
              const odz = other.z - v.z;
              if (odz > 8 || odz < -8) continue;
              const odSq = odx * odx + odz * odz;
              if (odSq < 60.84) {
                const od = Math.sqrt(odSq);
                if ((odx * fwdX + odz * fwdZ) / (od || 1) > 0.6) {
                  targetSpeed = od < 4.5 ? 0 : 3.0;
                  break;
                }
              }
            }
          }
        }

        // Anti-congestion unstuck recovery if traffic stalls > 4.5s
        if (targetSpeed < 1.2 && v.speed < 1.0) {
          v.stuckTimer = (v.stuckTimer ?? 0) + tDt;
          if (v.stuckTimer > 4.5) {
            v.stuckTimer = 0;
            v.trafficIdx = (idx + 1) % routePts.length;
            targetSpeed = 7.5;
          }
        } else {
          v.stuckTimer = 0;
        }

        v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, 3.5, tDt);
        const candX = v.x + fwdX * v.speed * tDt;
        const candZ = v.z + fwdZ * v.speed * tDt;
        const [rx, rz] = this.resolveColliders(candX, candZ, 1.3);
        v.x = rx;
        v.z = rz;
        v.y = Math.max(WATER_LEVEL + 0.25, walkableSurfaceHeightAt(v.x, v.z));
        if (isNearTraffic) {
          const [nx, , nz] = groundNormalAt(v.x, v.z);
          const fwdSlope = Math.asin(THREE.MathUtils.clamp(-(nx * fwdX + nz * fwdZ), -0.35, 0.35)) * 0.7;
          v.pitch = THREE.MathUtils.damp(v.pitch ?? 0, fwdSlope, 8, tDt);
          v.visual.group.rotation.x = v.pitch;
          if (pDistSq < 19600) {
            for (const w of v.visual.wheels) w.rotation.x += (v.speed / 0.38) * tDt;
          }
        }
        v.visual.group.position.set(v.x, v.y, v.z);
        v.visual.group.rotation.y = v.yaw;
        v.isBraking = targetSpeed < v.speed - 1.5;
        v.turnSignal = diff > 0.16 ? 'left' : diff < -0.16 ? 'right' : 'none';
        if (pDistSq < 8100) this.animateVehicleMechanics(v, tDt, false);
      } else if (v.doorAutoTimer && v.doorAutoTimer > 0) {
        v.doorAutoTimer = Math.max(0, v.doorAutoTimer - dt);
        if (v.doorAutoTimer === 0) v.doorsOpen = false;
        this.animateVehicleMechanics(v, dt, false);
      } else if ((v.doorProgress ?? 0) > 0.01) {
        this.animateVehicleMechanics(v, dt, false);
      }
    }
  }

  private animateVehicleMechanics(v: VehicleEntity, dt: number, isPlayer: boolean) {
    const vis = v.visual;
    // Hinged Car Doors + Bus Passenger Doors
    const doorTarget = v.doorsOpen ? 1 : 0;
    v.doorProgress = THREE.MathUtils.damp(v.doorProgress ?? 0, doorTarget, 9, dt);
    if (vis.doors) {
      if (vis.doors.left) vis.doors.left.rotation.y = v.doorProgress * 1.05;
      if (vis.doors.right) vis.doors.right.rotation.y = -v.doorProgress * 1.05;
    }
    if (vis.passengerDoor) {
      vis.passengerDoor.rotation.y = v.doorProgress * 1.15;
    }

    // Animated Sliding Door Windows
    const winTarget = v.windowsOpen ? 1 : 0;
    v.windowProgress = THREE.MathUtils.damp(v.windowProgress ?? 0, winTarget, 9, dt);
    if (vis.windows) {
      for (let i = 0; i < vis.windows.length; i++) {
        const win = vis.windows[i];
        if (win.userData.baseY !== undefined) {
          const drop = (win.userData.maxDrop as number | undefined) ?? 0.34;
          win.position.y = (win.userData.baseY as number) - v.windowProgress * drop;
        }
      }
    }

    // Brake & Reverse Lights
    if (vis.brakeLights) {
      const brkInt = v.isBraking ? 2.6 : 0.25;
      for (let i = 0; i < vis.brakeLights.length; i++) {
        (vis.brakeLights[i].material as THREE.MeshStandardMaterial).emissiveIntensity = brkInt;
      }
    }
    if (vis.reverseLights) {
      const revInt = v.isReversing ? 2.4 : 0.05;
      for (let i = 0; i < vis.reverseLights.length; i++) {
        (vis.reverseLights[i].material as THREE.MeshStandardMaterial).emissiveIntensity = revInt;
      }
    }

    // Working Turn Indicators & Hazards
    if (vis.indicators) {
      const blink = Math.sin(this.elapsed * 8.5) > 0;
      const leftOn = (v.hazardOn || v.turnSignal === 'left') && blink;
      const rightOn = (v.hazardOn || v.turnSignal === 'right') && blink;
      for (let i = 0; i < vis.indicators.left.length; i++) {
        (vis.indicators.left[i].material as THREE.MeshStandardMaterial).emissiveIntensity = leftOn ? 2.5 : 0.1;
      }
      for (let i = 0; i < vis.indicators.right.length; i++) {
        (vis.indicators.right[i].material as THREE.MeshStandardMaterial).emissiveIntensity = rightOn ? 2.5 : 0.1;
      }
    }

    // Windshield Wipers (rain auto or player manual K)
    if (vis.wipers && vis.wipers.length > 0) {
      const wipeOn = v.wipersActive || (isPlayer && this.weather === 'rain');
      if (wipeOn) {
        v.wiperAngle = (v.wiperAngle ?? 0) + dt * 5.2;
        const swing = Math.sin(v.wiperAngle) * 0.55;
        for (let i = 0; i < vis.wipers.length; i++) vis.wipers[i].rotation.z = swing;
      } else if (Math.abs(vis.wipers[0].rotation.z) > 0.01) {
        for (let i = 0; i < vis.wipers.length; i++) {
          vis.wipers[i].rotation.z = THREE.MathUtils.damp(vis.wipers[i].rotation.z, 0, 10, dt);
        }
      }
    }

    // Subtle Engine Idle Vibration & Exhaust Smoke Puffs
    if (vis.vibrationMesh) {
      const spd = Math.abs(v.speed);
      const vibAmp = spd < 2 ? 0.0055 : 0.0028;
      vis.vibrationMesh.position.y = Math.sin(this.elapsed * 38) * vibAmp;
    }
    if (vis.exhaustPuffs && vis.exhaustPos) {
      const spd = Math.abs(v.speed);
      const emitRate = 0.8 + Math.min(1.6, spd * 0.08);
      for (let i = 0; i < vis.exhaustPuffs.length; i++) {
        const puff = vis.exhaustPuffs[i];
        const life = (this.elapsed * emitRate + ((puff.userData.phase as number) ?? i * 0.25)) % 1;
        puff.position.set(
          vis.exhaustPos.x + Math.sin(this.elapsed * 3 + i) * life * 0.14,
          vis.exhaustPos.y + life * (0.45 + spd * 0.03),
          vis.exhaustPos.z - life * (0.65 + spd * 0.09),
        );
        puff.scale.setScalar(0.55 + life * 1.9);
        (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(life * Math.PI) * 0.34;
      }
    }
  }

  private applyNamazPose(rig: CharacterRig, cycleSec: number, dt: number) {
    // Synchronized 44s Jamaat Namaz Cycle: Qiyam (0-10) -> Ruku (10-16) -> Qauma (16-20) -> Sajdah1 (20-27) -> Jalsa (27-32) -> Sajdah2 (32-39) -> Salam (39-44)
    let bodyY = 0;
    let bodyRotX = 0;
    let spineRotX = 0;
    let leftLegX = 0;
    let rightLegX = 0;
    let leftShinX = 0.03;
    let rightShinX = 0.03;
    let leftArmX = -0.35;
    let rightArmX = -0.35;
    let leftForeX = -1.22;
    let rightForeX = -1.25;
    let leftArmY = 0.32;
    let rightArmY = -0.32;
    let headRotY = 0;
    let headRotX = 0.18; // Looking peacefully toward place of prostration

    if (cycleSec < 10) {
      // Qiyam: Standing upright with hands folded right-over-left over chest
      spineRotX = 0.04;
      leftArmX = -0.36;
      rightArmX = -0.4;
      leftForeX = -1.24;
      rightForeX = -1.28;
      leftArmY = 0.35;
      rightArmY = -0.35;
    } else if (cycleSec < 16) {
      // Ruku: Bowing 90 degrees with hands resting on knees
      spineRotX = 1.18;
      bodyRotX = 0.22;
      leftArmX = -0.58;
      rightArmX = -0.58;
      leftForeX = -0.14;
      rightForeX = -0.14;
      leftArmY = 0.05;
      rightArmY = -0.05;
      headRotX = 0.05;
    } else if (cycleSec < 20) {
      // Qauma: Standing back upright after Ruku
      spineRotX = 0.02;
      leftArmX = 0.05;
      rightArmX = 0.05;
      leftForeX = -0.15;
      rightForeX = -0.15;
      leftArmY = 0.05;
      rightArmY = -0.05;
    } else if (cycleSec < 27 || (cycleSec >= 32 && cycleSec < 39)) {
      // Sajdah (Prostration 1 & 2): Forehead & palms toward prayer carpet, knees folded back
      bodyY = -0.7;
      bodyRotX = 0.65;
      spineRotX = 0.92;
      leftLegX = -1.38;
      rightLegX = -1.38;
      leftShinX = 2.05;
      rightShinX = 2.05;
      leftArmX = -1.32;
      rightArmX = -1.32;
      leftForeX = -0.42;
      rightForeX = -0.42;
      leftArmY = 0.12;
      rightArmY = -0.12;
      headRotX = 0.12;
    } else if (cycleSec < 32) {
      // Jalsa (Sitting respectfully between the two prostrations, hands on thighs)
      bodyY = -0.46;
      bodyRotX = 0.04;
      spineRotX = 0.06;
      leftLegX = -1.42;
      rightLegX = -1.42;
      leftShinX = 2.28;
      rightShinX = 2.28;
      leftArmX = -0.42;
      rightArmX = -0.42;
      leftForeX = -0.56;
      rightForeX = -0.56;
      leftArmY = 0.1;
      rightArmY = -0.1;
    } else {
      // Tashahhud / Salam: Seated, turning head gently right then left at end of prayer
      bodyY = -0.46;
      bodyRotX = 0.04;
      spineRotX = 0.05;
      leftLegX = -1.42;
      rightLegX = -1.42;
      leftShinX = 2.28;
      rightShinX = 2.28;
      leftArmX = -0.42;
      rightArmX = -0.42;
      leftForeX = -0.56;
      rightForeX = -0.56;
      leftArmY = 0.1;
      rightArmY = -0.1;
      headRotY = cycleSec < 41.5 ? -0.68 : 0.68;
      headRotX = 0.08;
    }

    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, bodyY, 8, dt);
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, bodyRotX, 8, dt);
    rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, spineRotX, 8, dt);
    rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, 0, 8, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, leftLegX, 8, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rightLegX, 8, dt);
    rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, leftShinX, 8, dt);
    rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, rightShinX, 8, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, leftArmX, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rightArmX, 8, dt);
    rig.leftArm.rotation.y = THREE.MathUtils.damp(rig.leftArm.rotation.y, leftArmY, 8, dt);
    rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, rightArmY, 8, dt);
    rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, leftForeX, 8, dt);
    rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, rightForeX, 8, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headRotY, 7, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headRotX, 7, dt);
    rig.skirtGroup.rotation.x = THREE.MathUtils.damp(rig.skirtGroup.rotation.x, bodyY < -0.2 ? -0.95 : 0, 8, dt);
  }

  private handleBusted() {
    this.wantedLevel = 0;
    this.cash = Math.max(0, this.cash - 350);
    this.health = 100;
    this.bustedNotice = true;
    this.bustedTimer = 3.2;
    this.audio.playChime('alert');
    this.fastTravel('lal_chowk');
    this.showToast('Busted! Fine ₹350 paid at Lal Chowk', 'warning');
  }

  private triggerNpcSpeech(
    npcIdx: number,
    opts?: {
      forceGreet?: boolean;
      turnToPlayer?: boolean;
      explicitLine?: KoshurLine;
      overrideCategory?: NpcDialogueCategory;
    },
  ) {
    if (npcIdx < 0 || npcIdx >= this.pedestrians.length) return;
    const npc = this.pedestrians[npcIdx];
    const speedKmh = this.activeVehicle ? Math.abs(this.activeVehicle.speed) * 3.6 : 0;
    const line =
      opts?.explicitLine ??
      this.dialoguePicker.pickLine(opts?.overrideCategory ?? npc.npcCategory, {
        weather: this.weather,
        wantedLevel: this.wantedLevel,
        playerSpeedKmh: speedKmh,
        forceGreet: opts?.forceGreet,
      });

    npc.pauseTimer = Math.max(npc.pauseTimer, 3.6);
    npc.speakCooldown = 14 + Math.random() * 12;
    if (opts?.turnToPlayer !== false) {
      npc.yaw = Math.atan2(this.px - npc.x, this.pz - npc.z);
    }
    this.globalSpeakCooldown = 5.4;

    this.npcVoice
      .speakLine(npcIdx, line, npc.voicePersona, npc.npcName, npc.voiceJitter, this.elapsed)
      .then((speech) => {
        this.activeSpeech = speech;
        this.pushHudSnapshot();
      });
  }

  private updateNpcDialogues(dt: number) {
    if (!this.started) return;

    // Clear finished subtitle smoothly
    if (this.activeSpeech && this.elapsed >= this.activeSpeech.endsAt) {
      this.activeSpeech = null;
    }

    // Attenuate active NPC voice with distance from player
    if (this.activeSpeech) {
      const sp = this.pedestrians[this.activeSpeech.npcIdx];
      if (sp) {
        this.npcVoice.updateDistanceGain(Math.hypot(sp.x - this.px, sp.z - this.pz));
      }
    }

    // Deliver queued reply line in spontaneous group conversations
    if (this.pendingReply) {
      this.pendingReply.timer -= dt;
      if (this.pendingReply.timer <= 0) {
        const reply = this.pendingReply;
        this.pendingReply = null;
        this.triggerNpcSpeech(reply.npcIdx, { explicitLine: reply.line, turnToPlayer: false });
      }
      return;
    }

    this.globalSpeakCooldown -= dt;
    this.groupBanterCooldown -= dt;

    // Decrement per-NPC cooldowns
    for (let i = 0; i < this.pedestrians.length; i++) {
      if (this.pedestrians[i].speakCooldown > 0) this.pedestrians[i].speakCooldown -= dt;
    }

    if (this.globalSpeakCooldown > 0 || this.activeSpeech) return;

    const weatherChanged = this.weather !== this.lastWeatherReact && (this.weather === 'snow' || this.weather === 'rain');
    if (weatherChanged) this.lastWeatherReact = this.weather;

    // Find closest visible NPC inside proximity conversation range
    const speedKmh = this.activeVehicle ? Math.abs(this.activeVehicle.speed) * 3.6 : 0;
    const range = weatherChanged ? 16 : this.wantedLevel > 0 ? 15 : this.activeVehicle ? 11 : 7.8;
    const rangeSq = range * range;
    let bestIdx = -1;
    let bestDistSq = rangeSq;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (!p.rig.root.visible) continue;
      if (!weatherChanged && p.speakCooldown > 0) continue;
      if (p.role === 'flee') continue;
      const dx = p.x - this.px;
      const dz = p.z - this.pz;
      const dSq = dx * dx + dz * dz;
      // Prioritize police reaction when wanted
      const weight = this.wantedLevel > 0 && p.npcCategory === 'police' ? 0.35 : 1.0;
      if (dSq * weight < bestDistSq) {
        bestDistSq = dSq * weight;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      // Chance for a two-NPC spontaneous group conversation if another NPC is nearby
      if (this.groupBanterCooldown <= 0 && !weatherChanged && this.wantedLevel === 0 && speedKmh < 12) {
        const speaker = this.pedestrians[bestIdx];
        let partnerIdx = -1;
        for (let j = 0; j < this.pedestrians.length; j++) {
          if (j === bestIdx || !this.pedestrians[j].rig.root.visible) continue;
          const dist = Math.hypot(this.pedestrians[j].x - speaker.x, this.pedestrians[j].z - speaker.z);
          if (dist < 5.5) {
            partnerIdx = j;
            break;
          }
        }
        if (partnerIdx >= 0) {
          const [lineA, lineB] = this.dialoguePicker.pickGroupPair();
          const partner = this.pedestrians[partnerIdx];
          speaker.yaw = Math.atan2(partner.x - speaker.x, partner.z - speaker.z);
          partner.yaw = Math.atan2(speaker.x - partner.x, speaker.z - partner.z);
          partner.pauseTimer = 5.5;
          this.groupBanterCooldown = 26 + Math.random() * 18;
          this.triggerNpcSpeech(bestIdx, { explicitLine: lineA, turnToPlayer: false });
          this.pendingReply = { npcIdx: partnerIdx, line: lineB, timer: 3.1 };
          return;
        }
      }

      this.triggerNpcSpeech(bestIdx, { turnToPlayer: speedKmh < 20 });
    }
  }

  private updatePedestrians(dt: number) {
    this.updateNpcDialogues(dt);
    const isCold = this.season === 'winter' || this.weather === 'snow';
    const px = this.px;
    const pz = this.pz;
    const maxNpcs = this.maxNpcAllowed;
    const cullRadius = Math.min(140, Math.max(62, this.renderDistance * 0.2));
    const cullDistSq = cullRadius * cullRadius;
    const nearRadius = this.graphicsQuality === 'low' || this.graphicsQuality === 'medium' ? 32 : 44;
    const lodDistSq = nearRadius * nearRadius;

    for (let idx = 0; idx < this.pedestrians.length; idx++) {
      const p = this.pedestrians[idx];
      if (idx >= maxNpcs && p.indoorRadius === undefined) {
        if (p.rig.root.visible) p.rig.root.visible = false;
        continue;
      }

      const dpx = p.x - px;
      const dpz = p.z - pz;
      const distSq = dpx * dpx + dpz * dpz;
      if (distSq > cullDistSq) {
        if (p.rig.root.visible) p.rig.root.visible = false;
        continue;
      }
      if (!p.rig.root.visible) p.rig.root.visible = true;

      const isNear = distSq <= lodDistSq;
      // Switch cleanly between articulated PBR rig and ultra-lightweight 3-mesh low-poly fallback
      if (p.rig.lodLowGroup) {
        const wantLow = !isNear;
        if (p.isLowPoly !== wantLow) {
          p.isLowPoly = wantLow;
          p.rig.body.visible = !wantLow;
          p.rig.lodLowGroup.visible = wantLow;
        }
      }
      // 3-tier NPC LOD: mid-distance low-poly fallback NPCs step cleanly at half rate
      if (!isNear && ((idx + this.frameCounter) & 1) !== 0) {
        continue;
      }
      const stepDt = isNear ? dt : dt * 2;

      // Natural staggered eye blinking for nearby human NPCs
      if (isNear && p.rig.leftEyelid && p.rig.rightEyelid) {
        let bp = p.blinkProgress ?? 0;
        if (bp > 0) {
          bp += stepDt * 6.8;
          const lidAngle = THREE.MathUtils.lerp(-0.82, 0.05, Math.sin(Math.min(1, bp) * Math.PI));
          p.rig.leftEyelid.rotation.x = lidAngle;
          p.rig.rightEyelid.rotation.x = lidAngle;
          if (bp >= 1) {
            bp = 0;
            p.blinkTimer = 2.6 + ((idx * 17) % 10) * 0.34;
          }
          p.blinkProgress = bp;
        } else {
          const bt = (p.blinkTimer ?? 1.8 + (idx % 7) * 0.55) - stepDt;
          if (bt <= 0) {
            p.blinkProgress = 0.01;
            p.blinkTimer = 0;
          } else {
            p.blinkTimer = bt;
          }
        }
      }

      // Animate glowing charcoal ember pulse & rising smoke wisps only for nearby Kangri elders
      if (isNear && p.hasKangri && p.rig.kangri) {
        const k = p.rig.kangri;
        const flicker =
          (isCold ? 1.95 : 1.45) +
          Math.sin(this.elapsed * 5.2 + p.phase) * 0.25 +
          Math.cos(this.elapsed * 9.1 + p.homeX) * 0.12;
        k.emberMat.emissiveIntensity = flicker;
        if (k.emberLight) {
          k.emberLight.intensity = (isCold ? 1.65 : 1.05) + Math.sin(this.elapsed * 6.5 + p.phase) * 0.18;
        }
        const camYaw = this.camera.rotation.y - p.yaw;
        for (let i = 0; i < k.smokePuffs.length; i++) {
          const puff = k.smokePuffs[i];
          const life = (this.elapsed * 0.36 + (puff.userData.phase as number)) % 1;
          puff.position.y = 0.24 + life * 0.62;
          puff.position.x = Math.sin(this.elapsed * 1.8 + i * 1.3 + p.phase) * (0.02 + life * 0.085);
          puff.position.z = Math.cos(this.elapsed * 1.4 + i) * (0.015 + life * 0.045);
          puff.scale.setScalar(0.55 + life * 1.65);
          (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(life * Math.PI) * (isCold ? 0.34 : 0.2);
          puff.rotation.y = camYaw;
        }
      }

      if (p.mosqueRole && p.mosqueActivity && p.mosqueActivity !== 'courtyard') {
        p.rig.root.position.set(p.x, p.floorY ?? groundHeightAt(p.x, p.z), p.z);
        p.rig.root.rotation.y = p.yaw;
        if (!isNear) continue;
        if (p.mosqueActivity === 'saff') {
          this.applyNamazPose(p.rig, this.elapsed % 44, stepDt);
        } else {
          // Wudu Khana ablution: seated/leaning gently washing hands & arms under flowing water
          const wash = Math.sin(this.elapsed * 3.8 + p.phase);
          p.rig.body.position.y = THREE.MathUtils.damp(p.rig.body.position.y, -0.34, 8, stepDt);
          p.rig.spine.rotation.x = THREE.MathUtils.damp(p.rig.spine.rotation.x, 0.24, 8, stepDt);
          p.rig.leftLeg.rotation.x = THREE.MathUtils.damp(p.rig.leftLeg.rotation.x, -1.38, 8, stepDt);
          p.rig.rightLeg.rotation.x = THREE.MathUtils.damp(p.rig.rightLeg.rotation.x, -1.38, 8, stepDt);
          p.rig.leftShin.rotation.x = THREE.MathUtils.damp(p.rig.leftShin.rotation.x, 1.44, 8, stepDt);
          p.rig.rightShin.rotation.x = THREE.MathUtils.damp(p.rig.rightShin.rotation.x, 1.44, 8, stepDt);
          p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, -0.62 + wash * 0.08, 10, stepDt);
          p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, -0.62 - wash * 0.08, 10, stepDt);
          p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -0.78 + wash * 0.14, 10, stepDt);
          p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -0.78 - wash * 0.14, 10, stepDt);
          p.rig.skirtGroup.rotation.x = THREE.MathUtils.damp(p.rig.skirtGroup.rotation.x, -0.88, 8, stepDt);
        }
        continue;
      }

      if (p.pauseTimer > 0) {
        p.pauseTimer -= stepDt;
        if (!isNear) continue;
        // Smooth frame-rate-independent idle / talking / shopping / Kangri warming animation
        p.phase += stepDt * 3.2;
        p.rig.leftLeg.rotation.x = THREE.MathUtils.damp(p.rig.leftLeg.rotation.x, 0, 10, stepDt);
        p.rig.rightLeg.rotation.x = THREE.MathUtils.damp(p.rig.rightLeg.rotation.x, 0, 10, stepDt);
        p.rig.leftShin.rotation.x = THREE.MathUtils.damp(p.rig.leftShin.rotation.x, 0.03, 10, stepDt);
        p.rig.rightShin.rotation.x = THREE.MathUtils.damp(p.rig.rightShin.rotation.x, 0.03, 10, stepDt);
        // Natural idle breathing, gentle weight shift & head look-around
        const breathWave = Math.sin(this.elapsed * 1.85 + p.homeX * 0.17);
        p.rig.body.position.y = THREE.MathUtils.damp(p.rig.body.position.y, breathWave * 0.012, 6, stepDt);
        p.rig.spine.rotation.x = THREE.MathUtils.damp(p.rig.spine.rotation.x, breathWave * 0.018, 6, stepDt);
        p.rig.spine.rotation.y = THREE.MathUtils.damp(p.rig.spine.rotation.y, Math.sin(this.elapsed * 0.6 + p.homeZ * 0.13) * 0.055, 5, stepDt);
        if (p.hasKangri) {
          const breath = Math.sin(this.elapsed * 1.6 + p.homeZ) * 0.018;
          p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, -0.34 + breath, 8, stepDt);
          p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, -0.34 + breath, 8, stepDt);
          p.rig.leftArm.rotation.y = THREE.MathUtils.damp(p.rig.leftArm.rotation.y, 0.22, 8, stepDt);
          p.rig.rightArm.rotation.y = THREE.MathUtils.damp(p.rig.rightArm.rotation.y, -0.22, 8, stepDt);
          p.rig.leftArm.rotation.z = THREE.MathUtils.damp(p.rig.leftArm.rotation.z, -0.18, 8, stepDt);
          p.rig.rightArm.rotation.z = THREE.MathUtils.damp(p.rig.rightArm.rotation.z, 0.18, 8, stepDt);
          p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -1.12, 10, stepDt);
          p.rig.leftForearm.rotation.y = THREE.MathUtils.damp(p.rig.leftForearm.rotation.y, 0.28, 10, stepDt);
          p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -1.12, 10, stepDt);
          p.rig.rightForearm.rotation.y = THREE.MathUtils.damp(p.rig.rightForearm.rotation.y, -0.28, 10, stepDt);
          p.rig.head.rotation.y = THREE.MathUtils.damp(p.rig.head.rotation.y, Math.sin(p.phase * 0.28) * 0.16, 6, stepDt);
          p.rig.head.rotation.x = THREE.MathUtils.damp(p.rig.head.rotation.x, Math.sin(this.elapsed * 0.9 + p.homeX) * 0.05, 6, stepDt);
        } else if (p.role === 'talk') {
          p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, -0.35 + Math.sin(p.phase) * 0.2, 8, stepDt);
          p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -0.58 + Math.cos(p.phase) * 0.16, 8, stepDt);
          p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, -0.18 + Math.cos(p.phase * 0.8) * 0.12, 8, stepDt);
          p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -0.38, 8, stepDt);
          p.rig.head.rotation.y = THREE.MathUtils.damp(p.rig.head.rotation.y, Math.sin(p.phase * 0.5) * 0.16, 6, stepDt);
          p.rig.head.rotation.x = THREE.MathUtils.damp(p.rig.head.rotation.x, Math.sin(p.phase * 0.35) * 0.045, 5, stepDt);
        } else {
          p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, 0, 8, stepDt);
          p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, 0, 8, stepDt);
          p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -0.18, 6, stepDt);
          p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -0.18, 6, stepDt);
          p.rig.head.rotation.y = THREE.MathUtils.damp(p.rig.head.rotation.y, Math.sin(this.elapsed * 0.52 + p.homeX) * 0.2, 4, stepDt);
          p.rig.head.rotation.x = THREE.MathUtils.damp(p.rig.head.rotation.x, Math.sin(this.elapsed * 0.38 + p.homeZ) * 0.04, 4, stepDt);
        }
        // Subtle real-time lip-sync driven by spoken Kashmiri audio amplitude
        if (this.activeSpeech && this.activeSpeech.npcIdx === idx && this.npcVoice.isSpeaking(this.elapsed)) {
          const mouth = this.npcVoice.getMouthLevel(this.elapsed);
          if (p.rig.lowerLip) p.rig.lowerLip.position.y = -0.068 - mouth * 0.011;
          if (p.rig.upperLip) p.rig.upperLip.position.y = -0.057 + mouth * 0.003;
          if (p.rig.mouthInterior) p.rig.mouthInterior.scale.y = 0.01 + mouth * 0.92;
          p.rig.head.rotation.x = THREE.MathUtils.damp(
            p.rig.head.rotation.x,
            Math.sin(this.elapsed * 5.4 + p.phase) * 0.065 * (0.4 + mouth),
            10,
            stepDt,
          );
        } else if (p.rig.mouthInterior && p.rig.mouthInterior.scale.y > 0.02) {
          p.rig.mouthInterior.scale.y = THREE.MathUtils.damp(p.rig.mouthInterior.scale.y, 0.01, 14, stepDt);
          if (p.rig.lowerLip) p.rig.lowerLip.position.y = THREE.MathUtils.damp(p.rig.lowerLip.position.y, -0.068, 14, stepDt);
          if (p.rig.upperLip) p.rig.upperLip.position.y = THREE.MathUtils.damp(p.rig.upperLip.position.y, -0.057, 14, stepDt);
        }
        p.rig.root.rotation.y = p.yaw;
        continue;
      }

      // Close mouth gently when walking
      if (isNear && p.rig.mouthInterior && p.rig.mouthInterior.scale.y > 0.02) {
        p.rig.mouthInterior.scale.y = THREE.MathUtils.damp(p.rig.mouthInterior.scale.y, 0.01, 14, stepDt);
        if (p.rig.lowerLip) p.rig.lowerLip.position.y = THREE.MathUtils.damp(p.rig.lowerLip.position.y, -0.068, 14, stepDt);
        if (p.rig.upperLip) p.rig.upperLip.position.y = THREE.MathUtils.damp(p.rig.upperLip.position.y, -0.057, 14, stepDt);
      }

      const dx = p.targetX - p.x;
      const dz = p.targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.8) {
        if (p.role === 'flee') {
          p.role = 'stroll';
          p.speed = p.hasKangri ? 0.85 : 1.6;
        }
        if (p.role === 'talk' || p.role === 'shop') {
          p.pauseTimer = 2.0 + Math.random() * 3.5;
        }
        const spreadX = p.indoorRadius !== undefined ? p.indoorRadius * 1.4 : p.role === 'cross' ? 38 : p.hasKangri ? 16 : 28;
        const spreadZ = p.indoorRadius !== undefined ? p.indoorRadius * 1.4 : p.role === 'cross' ? 30 : p.hasKangri ? 14 : 22;
        p.targetX = p.homeX + (Math.random() - 0.5) * spreadX;
        p.targetZ = p.homeZ + (Math.random() - 0.5) * spreadZ;
        p.stuckTimer = 0;
      } else {
        const targetYaw = Math.atan2(dx, dz);
        const angleDiff = Math.atan2(Math.sin(targetYaw - p.yaw), Math.cos(targetYaw - p.yaw));
        p.yaw += angleDiff * (1 - Math.exp(-8 * stepDt));
        const cx = p.x + (dx / dist) * p.speed * stepDt;
        const cz = p.z + (dz / dist) * p.speed * stepDt;
        const [rx, rz, hit] = this.resolveColliders(cx, cz, 0.44, p.floorY);
        const candH = walkableSurfaceHeightAt(rx, rz, p.floorY);
        if (!hit && candH > WATER_LEVEL + 0.35) {
          p.x = rx;
          p.z = rz;
          p.stuckTimer = 0;
        } else {
          p.x = rx;
          p.z = rz;
          p.stuckTimer = (p.stuckTimer ?? 0) + stepDt;
          if (candH <= WATER_LEVEL + 0.35 || p.stuckTimer > 0.35) {
            p.stuckTimer = 0;
            const rSpan = p.indoorRadius !== undefined ? p.indoorRadius : 14;
            p.targetX = p.homeX + (Math.random() - 0.5) * rSpan;
            p.targetZ = p.homeZ + (Math.random() - 0.5) * rSpan;
          }
        }
      }
      const py = walkableSurfaceHeightAt(p.x, p.z, p.floorY);
      p.rig.root.position.set(p.x, py, p.z);
      p.rig.root.rotation.y = p.yaw;
      p.phase += stepDt * p.speed * (p.hasKangri ? 1.9 : 2.1);
      const sw = Math.sin(p.phase) * (p.role === 'flee' ? 0.65 : p.hasKangri ? 0.3 : 0.42);
      p.rig.leftLeg.rotation.x = THREE.MathUtils.damp(p.rig.leftLeg.rotation.x, sw, 14, stepDt);
      p.rig.rightLeg.rotation.x = THREE.MathUtils.damp(p.rig.rightLeg.rotation.x, -sw, 14, stepDt);

      if (!isNear) continue;

      p.rig.leftShin.rotation.x = Math.max(0.02, -Math.sin(p.phase + 0.5)) * (p.role === 'flee' ? 0.72 : 0.4);
      p.rig.rightShin.rotation.x = Math.max(0.02, Math.sin(p.phase + 0.5)) * (p.role === 'flee' ? 0.72 : 0.4);
      if (p.hasKangri) {
        // Keep hands firmly holding the warm willow Kangri steadily while strolling
        const bob = Math.abs(Math.sin(p.phase)) * 0.024;
        p.rig.body.position.y = THREE.MathUtils.damp(p.rig.body.position.y, bob, 12, dt);
        p.rig.spine.rotation.y = THREE.MathUtils.damp(p.rig.spine.rotation.y, sw * 0.12, 10, dt);
        p.rig.spine.rotation.x = THREE.MathUtils.damp(p.rig.spine.rotation.x, 0.04, 8, dt);
        p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, -0.34 + bob * 0.4, 12, dt);
        p.rig.leftArm.rotation.y = THREE.MathUtils.damp(p.rig.leftArm.rotation.y, 0.22, 12, dt);
        p.rig.leftArm.rotation.z = THREE.MathUtils.damp(p.rig.leftArm.rotation.z, -0.18, 12, dt);
        p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, -0.34 + bob * 0.4, 12, dt);
        p.rig.rightArm.rotation.y = THREE.MathUtils.damp(p.rig.rightArm.rotation.y, -0.22, 12, dt);
        p.rig.rightArm.rotation.z = THREE.MathUtils.damp(p.rig.rightArm.rotation.z, 0.18, 12, dt);
        p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -1.12, 12, dt);
        p.rig.leftForearm.rotation.y = THREE.MathUtils.damp(p.rig.leftForearm.rotation.y, 0.28, 12, dt);
        p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -1.12, 12, dt);
        p.rig.rightForearm.rotation.y = THREE.MathUtils.damp(p.rig.rightForearm.rotation.y, -0.28, 12, dt);
        p.rig.skirtGroup.rotation.x = Math.sin(p.phase) * 0.048;
      } else {
        const walkBob = Math.abs(Math.sin(p.phase)) * (p.role === 'flee' ? 0.042 : 0.026);
        p.rig.body.position.y = THREE.MathUtils.damp(p.rig.body.position.y, walkBob, 12, dt);
        p.rig.spine.rotation.y = THREE.MathUtils.damp(p.rig.spine.rotation.y, sw * 0.18, 10, dt);
        p.rig.spine.rotation.x = THREE.MathUtils.damp(p.rig.spine.rotation.x, p.role === 'flee' ? 0.14 : 0.035, 10, dt);
        p.rig.leftArm.rotation.x = THREE.MathUtils.damp(p.rig.leftArm.rotation.x, -sw * 0.72, 12, dt);
        p.rig.rightArm.rotation.x = THREE.MathUtils.damp(p.rig.rightArm.rotation.x, sw * 0.72, 12, dt);
        p.rig.leftForearm.rotation.x = THREE.MathUtils.damp(p.rig.leftForearm.rotation.x, -0.22 - Math.max(0, sw) * 0.28, 12, dt);
        p.rig.rightForearm.rotation.x = THREE.MathUtils.damp(p.rig.rightForearm.rotation.x, -0.22 - Math.max(0, -sw) * 0.28, 12, dt);
        p.rig.skirtGroup.rotation.x = Math.sin(p.phase) * 0.065;
      }
      p.rig.head.rotation.y = THREE.MathUtils.damp(p.rig.head.rotation.y, -sw * 0.14, 8, dt);
      p.rig.head.rotation.x = THREE.MathUtils.damp(p.rig.head.rotation.x, 0, 8, dt);
    }
  }

  private updateMissions(dt: number) {
    if (!this.activeMissionId) {
      this.world.objectiveBeacon.visible = false;
      return;
    }
    const m = MISSIONS.find((x) => x.id === this.activeMissionId);
    if (!m) return;
    const step = m.steps[this.missionStepIdx];
    if (!step) return;

    if (this.missionTimeLeft > 0) {
      this.missionTimeLeft -= dt;
      if (this.missionTimeLeft <= 0) {
        this.activeMissionId = null;
        this.world.objectiveBeacon.visible = false;
        this.audio.playChime('alert');
        this.showToast(`Time up — ${m.title} failed`, 'warning');
        return;
      }
    }

    const by = Math.max(WATER_LEVEL + 0.5, groundHeightAt(step.x, step.z));
    this.world.objectiveBeacon.visible = true;
    this.world.objectiveBeacon.position.set(step.x, step.y ?? by + 0.35, step.z);
    this.world.objectiveBeacon.rotation.y += dt * 1.4;

    if (this.domainWarnTimer > 0) this.domainWarnTimer -= dt;

    const d = Math.hypot(this.px - step.x, this.pz - step.z);
    const domainOk =
      !step.requireDomain ||
      (this.activeVehicle && VEHICLE_SPECS[this.activeVehicle.kind].domain === step.requireDomain);

    if (d < step.radius && !domainOk && this.domainWarnTimer <= 0 && step.requireDomain) {
      this.domainWarnTimer = 4.2;
      const needLabel =
        step.requireDomain === 'water' ? 'a boat (Shikara/Speedboat)' : step.requireDomain === 'air' ? 'a helicopter' : 'a road vehicle';
      this.showToast(`Checkpoint requires ${needLabel}`, 'warning');
    }

    if (d < step.radius && domainOk) {
      this.missionStepIdx += 1;
      if (this.missionStepIdx >= m.steps.length) {
        // Completed!
        this.cash += m.reward;
        if (!this.completedMissions.includes(m.id)) {
          this.completedMissions.push(m.id);
        }
        this.activeMissionId = null;
        this.missionTimeLeft = -1;
        this.world.objectiveBeacon.visible = false;
        this.audio.playChime('success');
        this.saveGame(true);
        this.showToast(`Mission Complete! Earned ₹${m.reward.toLocaleString()}`, 'success');
      } else {
        this.audio.playChime('heal');
        this.showToast(`Checkpoint reached! Next: ${m.steps[this.missionStepIdx].label}`, 'success');
      }
    }
  }

  private updateBeacons(dt: number) {
    for (const b of this.world.zoneBeacons) {
      const s = 0.96 + Math.sin(this.elapsed * 2.5) * 0.08;
      b.mesh.scale.setScalar(s);
    }
    for (const mb of this.world.missionBeacons) {
      mb.mesh.rotation.y += dt * 1.6;
      mb.mesh.visible = !this.activeMissionId;
    }
  }

  private updateWeatherParticles(dt: number) {
    this.world.snowPoints.visible = this.weather === 'snow';
    this.world.rainPoints.visible = this.weather === 'rain';
    const densityScale =
      this.graphicsQuality === 'low' ? 0.42 : this.graphicsQuality === 'medium' ? 0.68 : this.graphicsQuality === 'high' ? 0.86 : 1.0;

    if (this.weather === 'snow') {
      const attr = this.world.snowGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const activeCount = Math.floor(attr.count * densityScale);
      this.world.snowGeo.setDrawRange(0, activeCount);
      for (let i = 0; i < activeCount; i++) {
        const i3 = i * 3;
        let x = arr[i3] + Math.sin(this.elapsed * 0.7 + i) * 0.8 * dt;
        let y = arr[i3 + 1] - 4.2 * dt;
        let z = arr[i3 + 2] + Math.cos(this.elapsed * 0.5 + i) * 0.6 * dt;
        if (y < -2) {
          y = 42;
          x = (Math.random() - 0.5) * 90;
          z = (Math.random() - 0.5) * 90;
        }
        arr[i3] = x;
        arr[i3 + 1] = y;
        arr[i3 + 2] = z;
      }
      attr.needsUpdate = true;
      this.world.snowPoints.position.set(this.px, Math.max(0, this.py - 8), this.pz);
    }

    if (this.weather === 'rain') {
      const attr = this.world.rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const streakTotal = Math.floor(attr.count / 2);
      const activeStreaks = Math.floor(streakTotal * densityScale);
      this.world.rainGeo.setDrawRange(0, activeStreaks * 2);
      const dropDy = 29 * dt;
      const dropDx = 2.6 * dt;
      for (let i = 0; i < activeStreaks; i++) {
        const i6 = i * 6;
        let topY = arr[i6 + 1] - dropDy;
        let topX = arr[i6] - dropDx;
        if (topY < -2) {
          topY = 40 + Math.random() * 4;
          topX = (Math.random() - 0.5) * 78;
          arr[i6 + 2] = (Math.random() - 0.5) * 78;
        }
        arr[i6] = topX;
        arr[i6 + 1] = topY;
        arr[i6 + 3] = topX - 0.14;
        arr[i6 + 4] = topY - 0.92;
        arr[i6 + 5] = arr[i6 + 2] - 0.06;
      }
      attr.needsUpdate = true;
      this.world.rainPoints.position.set(this.px, Math.max(0, this.py - 6), this.pz);
    }
  }

  private updateAtmosphere(dt: number) {
    const h = this.timeOfDay;
    // Sun arc: 6 = sunrise, 12 = zenith, 18 = sunset, 0/24 = midnight
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const sunZ = 0.35;

    _v1.set(sunX, Math.max(-0.3, sunY), sunZ).normalize();
    this.world.skyMat.uniforms.uSunDir.value.copy(_v1);
    this.world.skyMat.uniforms.uTime.value += dt;
    this.world.waterMat.uniforms.uSunDir.value.copy(_v1);
    this.world.waterMat.uniforms.uTime.value = this.elapsed;

    // Color palettes for dawn / day / golden dusk / crisp Himalayan night
    const isDay = THREE.MathUtils.smoothstep(sunY, -0.05, 0.25);
    const isDusk = Math.max(0, 1 - Math.abs(sunY - 0.08) / 0.24);
    const nightFactor = 1 - THREE.MathUtils.smoothstep(sunY, -0.22, 0.08);

    const zenithDay = _c1.set(
      this.season === 'spring'
        ? '#2068bd'
        : this.season === 'summer'
          ? '#1b5ca8'
          : this.season === 'winter'
            ? '#3c5d87'
            : '#215394',
    );
    const zenith = _c2.set('#0a1526').lerp(zenithDay, isDay);
    if (isDusk > 0.01) zenith.lerp(_c3.set('#3b4a78'), isDusk * 0.5);

    const horizDay = _c4.set(
      this.season === 'spring'
        ? '#8ac2ed'
        : this.season === 'summer'
          ? '#7db6e6'
          : this.season === 'winter'
            ? '#9ab9d6'
            : '#89b8de',
    );
    const horizDusk = _c5.set(this.season === 'summer' || this.season === 'spring' ? '#e89554' : '#d8884e');
    const horizon = _c6.set('#132238').lerp(horizDay, isDay).lerp(horizDusk, isDusk * 0.65);

    // Subtle weather tinting without turning the screen milky white
    if (this.weather === 'mist') {
      horizon.lerp(_c3.set('#8ea2b5'), 0.25);
      zenith.lerp(_c4.set('#5a7188'), 0.25);
    } else if (this.weather === 'snow') {
      horizon.lerp(_c3.set('#b0c2d4'), 0.3);
      zenith.lerp(_c4.set('#6a829c'), 0.28);
    } else if (this.weather === 'rain') {
      horizon.lerp(_c3.set('#475569'), 0.48);
      zenith.lerp(_c4.set('#334155'), 0.52);
    }

    const distFogBoost = this.renderDistance < 700 ? 1 + (700 - this.renderDistance) / 620 : 1.0;
    const baseFogDensity =
      this.weather === 'mist'
        ? 0.00065
        : this.weather === 'snow'
          ? 0.00058
          : this.weather === 'rain'
            ? 0.00042
            : 0.00014;
    const fogDensity = baseFogDensity * distFogBoost;

    this.fog.color.copy(horizon);
    this.fog.density = fogDensity;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(horizon);
    }

    this.world.skyMat.uniforms.uZenith.value.copy(zenith);
    this.world.skyMat.uniforms.uHorizon.value.copy(horizon);
    this.world.skyMat.uniforms.uNightFactor.value = nightFactor;
    const targetOvercast = this.weather === 'rain' ? 0.88 : this.weather === 'snow' ? 0.72 : this.weather === 'mist' ? 0.48 : 0.0;
    const targetCloudCover = this.weather === 'clear' ? 0.36 : 0.82;
    this.world.skyMat.uniforms.uOvercast.value = THREE.MathUtils.lerp(
      this.world.skyMat.uniforms.uOvercast.value as number,
      targetOvercast,
      Math.min(1, dt * 1.4),
    );
    this.world.skyMat.uniforms.uCloudCover.value = THREE.MathUtils.lerp(
      this.world.skyMat.uniforms.uCloudCover.value as number,
      targetCloudCover,
      Math.min(1, dt * 1.4),
    );

    const targetWet = this.weather === 'rain' ? 1.0 : this.weather === 'mist' ? 0.24 : 0.0;
    const wetRate = this.weather === 'rain' ? 0.32 : 0.08;
    this.surfaceWetness = THREE.MathUtils.lerp(this.surfaceWetness, targetWet, Math.min(1, dt * wetRate));
    this.world.setSurfaceWetness(this.surfaceWetness, this.weather === 'rain' ? 1.0 : 0.0, this.elapsed);

    this.world.waterMat.uniforms.uSkyZenith.value.copy(zenith);
    this.world.waterMat.uniforms.uSkyHorizon.value.copy(horizon);
    this.world.waterMat.uniforms.uFogColor.value.copy(horizon);
    this.world.waterMat.uniforms.uFogDensity.value = fogDensity;

    // Texel-snap shadow frustum focus to a 4 m grid & throttle shadow map renders to eliminate GPU stall
    const snapX = Math.round(this.px / 4) * 4;
    const snapZ = Math.round(this.pz / 4) * 4;
    this.shadowTimer += dt;
    const shadowInterval =
      this.graphicsQuality === 'low' ? 0.16 : this.graphicsQuality === 'medium' ? 0.08 : 0.035;
    if (snapX !== this.lastSunSnapX || snapZ !== this.lastSunSnapZ || (this.autoTime && this.shadowTimer >= shadowInterval)) {
      this.lastSunSnapX = snapX;
      this.lastSunSnapZ = snapZ;
      this.shadowTimer = 0;
      this.world.sunLight.position.set(snapX + sunX * 160, Math.max(40, sunY * 210), snapZ + sunZ * 120);
      this.world.sunLight.target.position.set(snapX, this.py, snapZ);
      this.world.sunLight.target.updateMatrixWorld();
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    const sunBoost = this.season === 'summer' ? 1.55 : this.season === 'winter' ? 1.38 : 1.45;
    this.world.sunLight.intensity = 0.24 + isDay * sunBoost * (this.weather === 'rain' ? 0.65 : 1);
    const daySunHex = this.season === 'summer' ? '#fff4d8' : this.season === 'winter' ? '#e4effc' : '#ffeccc';
    this.world.sunLight.color
      .set(daySunHex)
      .lerp(_c3.set('#ff9d5c'), isDusk * 0.7)
      .lerp(_c4.set('#8bb4f7'), nightFactor * 0.75);
    this.world.hemiLight.intensity = 0.26 + isDay * 0.42;
    this.world.fillLight.intensity = 0.14 + isDay * 0.08;

    const refX = this.started ? this.px : this.camera.position.x;
    const refZ = this.started ? this.pz : this.camera.position.z;

    // Automatically illuminate city windows, houseboats, streetlamps, monuments & vehicle headlight beams at dusk/night
    const lampGlow = THREE.MathUtils.clamp(nightFactor * 1.35 + isDusk * 0.45, 0, 1.3);
    this.world.updateGhantaGharClock(this.timeOfDay, this.elapsed);
    this.world.gondola.update(dt, this.elapsed, this.weather, lampGlow, refX, refZ);
    this.world.policeSystem.update(dt, this.elapsed, lampGlow);
    this.world.interiors.update(dt, this.px, this.py, this.pz, lampGlow);
    this.world.civicWorld.update(dt, this.elapsed, this.px, this.py, this.pz, lampGlow);

    // Trigger authentic Jamia Masjid Azan when entering prayer hour windows near Nowhatta / Old City
    if (this.started) {
      const prayerTimes = [5.5, 13.0, 16.75, 18.5, 20.0];
      const activeWin = prayerTimes.findIndex((pt) => Math.abs(this.timeOfDay - pt) < 0.08);
      if (activeWin >= 0 && activeWin !== this.lastAzanWindow) {
        this.lastAzanWindow = activeWin;
        const distJamia = Math.hypot(this.px + 195, this.pz + 48);
        if (distJamia < 220) {
          this.audio.playAzan(Math.max(0.35, 1 - distJamia / 240));
          this.showToast('Azan echoing from Jamia Masjid Srinagar', 'neutral');
        }
      }
    }
    this.world.railway.update(
      dt,
      this.timeOfDay,
      (evt) => {
        if (!this.started) return;
        const nearStation = Math.hypot(this.px + 95, this.pz - 305) < 240 || Boolean(this.activeTrainRide);
        if (!nearStation) return;
        if (evt.type === 'horn') {
          this.audio.playTrainHorn();
        } else if (evt.type === 'arrive') {
          this.audio.playStationChime();
          this.showToast(`${evt.trainName} arrived at Nowgam Platform ${evt.platform}`, 'success');
        } else if (evt.type === 'depart') {
          this.audio.playTrainHorn();
          this.showToast(`${evt.trainName} departing Platform ${evt.platform}`, 'neutral');
        }
      },
      this.elapsed,
      refX,
      refZ,
    );

    // Animate Nawgam Station hinged doors only near railway corridor
    if (Math.abs(refZ - 305) < 160) {
      for (const d of this.world.railway.doors) {
        const target = d.isOpen ? 1 : 0;
        if (Math.abs(d.openFactor - target) > 0.002) {
          d.openFactor = THREE.MathUtils.lerp(d.openFactor, target, Math.min(1, dt * 7));
          d.pivot.rotation.y = THREE.MathUtils.lerp(d.closedAngle, d.openAngle, d.openFactor);
        }
      }
    }

    // Track active enterable building & hide roof seamlessly when exploring inside
    const nextInside =
      this.started && !this.activeVehicle && !this.activeGondolaCabin && !this.activeTrainRide
        ? (this.world.interiors.findBuildingAt(this.px, this.py, this.pz) ??
            this.world.civicWorld.findBuildingAt(this.px, this.py, this.pz) ??
            this.world.railway.buildings.find(
              (b) =>
                Math.abs(this.px - b.x) < b.halfW + 0.5 &&
                Math.abs(this.pz - b.z) < b.halfD + 0.5 &&
                this.py >= b.baseY - 0.5 &&
                this.py <= b.maxY,
            ) ??
            null)
        : null;
    if (this.currentInsideBuilding && this.currentInsideBuilding !== nextInside) {
      this.currentInsideBuilding.roofGroup.visible = true;
    }
    this.currentInsideBuilding = nextInside;
    if (this.currentInsideBuilding) {
      this.currentInsideBuilding.roofGroup.visible = this.cameraMode === 'cockpit';
    }

    // Throttled open-world chunk streaming (every 0.22s, >6m travel, or quality switch)
    this.streamTimer += dt;
    const movedStreamSq = Number.isNaN(this.lastStreamX)
      ? 9999
      : (refX - this.lastStreamX) * (refX - this.lastStreamX) +
        (refZ - this.lastStreamZ) * (refZ - this.lastStreamZ);
    if (this.streamTimer >= 0.22 || movedStreamSq > 36 || this.lastStreamQuality !== this.graphicsQuality) {
      this.streamTimer = 0;
      this.lastStreamX = refX;
      this.lastStreamZ = refZ;
      this.lastStreamQuality = this.graphicsQuality;
      this.world.streamWorld(
        refX,
        refZ,
        this.started ? this.renderDistance : 1150,
        this.graphicsQuality,
      );
    }

    if (this.gpsTarget) {
      const dist = Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz);
      this.world.gpsBeacon.rotation.y += dt * 1.6;
      if (dist < 18) {
        this.showToast(`Arrived at ${this.gpsTarget.label}!`, 'success');
        this.gpsTarget = null;
        this.world.gpsBeacon.visible = false;
      }
    }
    this.world.wallNightMat.emissiveIntensity = lampGlow * 0.72;
    this.world.houseboatWindowMat.emissiveIntensity = 0.18 + lampGlow * 1.05;
    this.world.lampBulbMat.emissiveIntensity = 0.25 + lampGlow * 1.9;
    const ptMaxSq = 145 * 145;
    for (const pt of this.world.landmarkLights) {
      pt.intensity = lampGlow * 36;
      const dx = pt.position.x - this.px;
      const dz = pt.position.z - this.pz;
      pt.visible = pt.intensity > 0.04 && dx * dx + dz * dz < ptMaxSq;
    }
    const vehVisSq = (this.renderDistance + 80) * (this.renderDistance + 80);
    let trafficVisCount = 0;
    for (const v of this.vehicles) {
      let trafficAllowed = true;
      if (v.isTraffic && v !== this.activeVehicle) {
        trafficAllowed = trafficVisCount < this.maxTrafficAllowed;
        trafficVisCount += 1;
      }
      const dx = v.x - this.px;
      const dz = v.z - this.pz;
      const distSq = dx * dx + dz * dz;
      const vis = trafficAllowed && (v === this.activeVehicle || !this.started || distSq < vehVisSq);
      if (v.visual.group.visible !== vis) v.visual.group.visible = vis;
      if (!vis || distSq > 195 * 195) continue;
      const modeBoost = v.headlightMode === 'off' ? 0 : v.headlightMode === 'high' ? 2.8 : 1.0;
      const headInt = v.headlightMode === 'off' ? 0.05 : 0.4 + lampGlow * 2.1 * modeBoost;
      for (const hl of v.visual.headlights) {
        (hl.material as THREE.MeshStandardMaterial).emissiveIntensity = headInt;
      }
      for (const beam of v.visual.lightBeams) {
        (beam.material as THREE.MeshBasicMaterial).opacity =
          v.headlightMode === 'off' ? 0 : lampGlow * (v === this.activeVehicle ? 0.14 * modeBoost : 0.08);
      }
    }

    // Active player vehicle ground-illuminating night headlight SpotLight
    const av = this.activeVehicle;
    if (av && av.kind !== 'helicopter' && av.headlightMode !== 'off' && lampGlow > 0.08) {
      const fx = Math.sin(av.yaw);
      const fz = Math.cos(av.yaw);
      const modeScale = av.headlightMode === 'high' ? 1.65 : 1.0;
      this.playerHeadlightSpot.visible = true;
      this.playerHeadlightSpot.intensity = lampGlow * 42 * modeScale;
      this.playerHeadlightSpot.distance = av.headlightMode === 'high' ? 76 : 54;
      this.playerHeadlightSpot.position.set(av.x + fx * 1.9, av.y + 1.05, av.z + fz * 1.9);
      this.playerHeadlightSpot.target.position.set(av.x + fx * 22, av.y - 0.5, av.z + fz * 22);
      this.playerHeadlightSpot.target.updateMatrixWorld();
    } else if (this.playerHeadlightSpot.visible) {
      this.playerHeadlightSpot.visible = false;
    }

    // Animate soaring Himalayan eagles only when within 300m of Dal Lake
    const eagleDx = refX - 18;
    const eagleDz = refZ + 32;
    if (eagleDx * eagleDx + eagleDz * eagleDz < 300 * 300) {
      for (const eg of this.world.eagles) {
        eg.userData.angle += dt * eg.userData.speed;
        const a = eg.userData.angle as number;
        const r = eg.userData.radius as number;
        eg.position.set(18 + Math.cos(a) * r, eg.userData.height + Math.sin(this.elapsed * 0.8 + a) * 2.2, -32 + Math.sin(a) * r);
        eg.rotation.y = -a;
        const flap = Math.sin(this.elapsed * 4.2 + a * 3) * 0.28;
        if (eg.children[0]) eg.children[0].rotation.z = flap;
        if (eg.children[1]) eg.children[1].rotation.z = -flap;
      }
    }

    // Animate Gulmarg alpine horses grazing & stepping gently near the snow meadow
    for (const horse of this.world.horses) {
      const dx = horse.homeX - this.px;
      const dz = horse.homeZ - this.pz;
      if (dx * dx + dz * dz > 190 * 190) continue;
      horse.phase += dt * 0.35;
      const ox = Math.cos(horse.phase) * 2.2;
      const oz = Math.sin(horse.phase) * 1.4;
      const hx = horse.homeX + ox;
      const hz = horse.homeZ + oz;
      const hy = Math.max(WATER_LEVEL + 0.1, groundHeightAt(hx, hz));
      horse.group.position.set(hx, hy, hz);
      horse.group.rotation.y = Math.atan2(-Math.sin(horse.phase) * 2.2, Math.cos(horse.phase) * 1.4);
      const step = Math.sin(this.elapsed * 3.4 + horse.phase) * 0.22;
      if (horse.legs[0]) horse.legs[0].rotation.x = step;
      if (horse.legs[1]) horse.legs[1].rotation.x = -step;
      if (horse.legs[2]) horse.legs[2].rotation.x = -step;
      if (horse.legs[3]) horse.legs[3].rotation.x = step;
    }
  }

  private updateCamera(dt: number) {
    if (!this.started) {
      const t = this.introShotTime;
      const shot = this.introShot ?? 'menu_bg';
      if (shot === 'mountains') {
        _v1.set(-240 + t * 18, 92 + Math.sin(t * 0.4) * 5, -340 + t * 12);
        _v2.set(-340, 48, -220);
      } else if (shot === 'dal_lake') {
        _v1.set(4 + t * 8, 9.5 + Math.sin(t * 0.45) * 1.4, 52 - t * 9);
        _v2.set(28, 3.2, -32);
      } else if (shot === 'lal_chowk') {
        _v1.set(-184 + t * 11, 14.5 - t * 0.5, 134 - t * 4);
        _v2.set(-148, 6.2, 108);
      } else if (shot === 'gondola') {
        const cab = this.world.gondola.cabins[0];
        if (cab) {
          _v1.set(cab.worldX + 20 - t * 2.5, cab.worldY + 6.5, cab.worldZ + 22);
          _v2.set(cab.worldX, cab.worldY + 0.5, cab.worldZ);
        } else {
          _v1.set(-342, 48, -242);
          _v2.set(-362, 34, -278);
        }
      } else if (shot === 'village') {
        _v1.set(-212 - t * 10, 32 + Math.sin(t * 0.35) * 2.5, -90 - t * 7);
        _v2.set(-264, 8, -142);
      } else if (shot === 'hero') {
        const ang = 0.55 + t * 0.32;
        _v1.set(this.px + Math.sin(ang) * 4.1, this.py + 1.85, this.pz + Math.cos(ang) * 4.1);
        _v2.set(this.px, this.py + 1.25, this.pz);
      } else if (shot === 'traffic') {
        _v1.set(-108 + t * 10, 12.5, 126 - t * 2);
        _v2.set(-18, 2.2, 102);
      } else {
        // Scene 5 — Poetic slow panoramic orbit over Kashmir Valley with drifting snow & traffic
        const angle = this.elapsed * 0.085;
        const targetX = Math.sin(angle) * 72 + 4;
        const targetZ = Math.cos(angle) * 72 + 26;
        _v1.set(targetX, 28 + Math.sin(angle * 0.7) * 4, targetZ);
        _v2.set(-18, 4.5, -28);
      }
      const lerpSpeed = t < 0.08 ? 1 : 1 - Math.exp(-3.4 * dt);
      this.camPos.lerp(_v1, lerpSpeed);
      this.camLook.lerp(_v2, lerpSpeed);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    // Smoothly damp camera orbit offsets to eliminate drag/touch jitter
    this.smoothCamYawOffset = THREE.MathUtils.damp(this.smoothCamYawOffset, this.camYawOffset, 14, dt);
    this.smoothCamPitch = THREE.MathUtils.damp(this.smoothCamPitch, this.camPitch, 14, dt);

    if (this.activeTrainRide) {
      const ride = this.activeTrainRide;
      const tr = this.world.railway.trains.find((t) => t.id === ride.trainId) ?? this.world.railway.trains[0];
      this.world.railway.getSeatedWorldPosition(ride.trainId, ride.coachNumber, _v1, _v2);
      if (this.cameraMode === 'cockpit') {
        const baseYaw = Math.atan2(_v2.x, _v2.z) + this.smoothCamYawOffset;
        const lookPitch = THREE.MathUtils.clamp(-this.smoothCamPitch + 0.14, -0.35, 0.35);
        this.camera.position.copy(_v1);
        this.camera.lookAt(
          _v1.x + Math.sin(baseYaw) * Math.cos(lookPitch) * 32,
          _v1.y + Math.sin(lookPitch) * 20,
          _v1.z + Math.cos(baseYaw) * Math.cos(lookPitch) * 32,
        );
        if (Math.abs(this.camera.fov - 70) > 0.05) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 70, 6, dt);
          this.camera.updateProjectionMatrix();
        }
        return;
      }
      const dist = this.cameraMode === 'cinematic' ? 24 : 15;
      const orbitAng =
        (tr.direction === 1 ? -Math.PI * 0.65 : Math.PI * 0.65) +
        (this.cameraMode === 'cinematic' ? Math.sin(this.elapsed * 0.2) * 0.6 : 0) +
        this.smoothCamYawOffset;
      _v3.set(
        _v1.x + Math.sin(orbitAng) * dist,
        _v1.y + (this.cameraMode === 'cinematic' ? 6.5 : 3.2) + Math.sin(this.smoothCamPitch) * 4,
        _v1.z + Math.cos(orbitAng) * dist,
      );
      this.camPos.lerp(_v3, 1 - Math.exp(-8 * dt));
      this.camLook.lerp(_v1, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - 64) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.activeGondolaCabin) {
      const cab = this.activeGondolaCabin;
      if (this.cameraMode === 'cockpit') {
        // Panoramic eye-level interior view centered inside the glass wrap (-0.28..+0.96 relative to worldY)
        const lookYaw = cab.yaw + this.smoothCamYawOffset;
        this.camera.position.set(
          cab.worldX - Math.sin(lookYaw) * 0.32,
          cab.worldY + 0.42 + Math.sin(cab.swingX) * 0.12,
          cab.worldZ - Math.cos(lookYaw) * 0.32,
        );
        const lookPitch = THREE.MathUtils.clamp(this.smoothCamPitch - 0.26, -0.35, 0.35);
        this.camera.lookAt(
          this.camera.position.x + Math.sin(lookYaw) * Math.cos(lookPitch) * 28,
          this.camera.position.y - Math.sin(lookPitch) * 18,
          this.camera.position.z + Math.cos(lookYaw) * Math.cos(lookPitch) * 28,
        );
        if (Math.abs(this.camera.fov - 72) > 0.05) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 6, dt);
          this.camera.updateProjectionMatrix();
        }
        return;
      }
      // Scenic exterior chase / cinematic alpine sweep around the suspended cabin
      const orbitYaw =
        this.cameraMode === 'cinematic'
          ? cab.yaw + Math.sin(this.elapsed * 0.25) * 1.15 + this.smoothCamYawOffset
          : cab.yaw + Math.PI * 0.72 + this.smoothCamYawOffset;
      const dist = this.cameraMode === 'cinematic' ? 11.5 : 8.2;
      _v1.set(
        cab.worldX + Math.sin(orbitYaw) * dist,
        cab.worldY + (this.cameraMode === 'cinematic' ? 2.4 : 1.4) + Math.sin(this.smoothCamPitch) * 3.0,
        cab.worldZ + Math.cos(orbitYaw) * dist,
      );
      _v2.set(cab.worldX, cab.worldY + 0.25, cab.worldZ);
      this.camPos.lerp(_v1, 1 - Math.exp(-7 * dt));
      this.camLook.lerp(_v2, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - 64) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.activeVehicle && this.cameraMode === 'cockpit') {
      const v = this.activeVehicle;
      const spec = VEHICLE_SPECS[v.kind];
      _v1.set(spec.cockpitOffset[0], spec.cockpitOffset[1], spec.cockpitOffset[2]);
      _q1.setFromAxisAngle(_up, v.yaw);
      _v1.applyQuaternion(_q1);
      this.camera.position.set(v.x + _v1.x, v.y + _v1.y, v.z + _v1.z);
      const lookYaw = v.yaw + THREE.MathUtils.clamp(this.smoothCamYawOffset, -1.25, 1.25);
      const lookPitch = THREE.MathUtils.clamp(-this.smoothCamPitch + 0.25, -0.35, 0.42);
      _v2.set(Math.sin(lookYaw) * 18, 0.2 + Math.sin(lookPitch) * 12, Math.cos(lookYaw) * 18);
      this.camera.lookAt(this.camera.position.x + _v2.x, this.camera.position.y + _v2.y, this.camera.position.z + _v2.z);
      const targetFov = 66 + Math.min(12, Math.abs(v.speed) * 0.35);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // First-person on-foot camera when cameraMode === 'cockpit'
    if (!this.activeVehicle && !this.activeGondolaCabin && !this.activeTrainRide && this.cameraMode === 'cockpit') {
      this.playerRig.root.visible = false;
      const eyeY = this.py + (this.isSitting ? 1.1 : this.isCrouching ? 1.18 : 1.62);
      const lookYaw = Math.PI + this.smoothCamYawOffset;
      const lookPitch = THREE.MathUtils.clamp(-this.smoothCamPitch + 0.16, -0.58, 0.65);
      this.camera.position.set(this.px, eyeY, this.pz);
      this.camera.lookAt(
        this.px + Math.sin(lookYaw) * Math.cos(lookPitch) * 20,
        eyeY + Math.sin(lookPitch) * 16,
        this.pz + Math.cos(lookYaw) * Math.cos(lookPitch) * 20,
      );
      if (Math.abs(this.camera.fov - 68) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    if (!this.activeVehicle && !this.activeGondolaCabin && !this.activeTrainRide) {
      this.playerRig.root.visible = true;
    }

    const inside = !this.activeVehicle && !this.activeGondolaCabin && !this.activeTrainRide && this.currentInsideBuilding;
    const yaw = (this.activeVehicle ? this.activeVehicle.yaw + Math.PI : 0) + this.smoothCamYawOffset;
    const dist = this.activeVehicle
      ? this.cameraMode === 'cinematic'
        ? 13.5
        : VEHICLE_SPECS[this.activeVehicle.kind].domain === 'air'
          ? 14.5
          : 9.2
      : inside
        ? 2.75
        : this.isAiming
          ? 3.7
          : this.cameraMode === 'cinematic'
            ? 8.5
            : 6.4;

    const pitch = inside
      ? THREE.MathUtils.clamp(this.smoothCamPitch, 0.08, 0.44)
      : this.cameraMode === 'cinematic'
        ? 0.14
        : this.smoothCamPitch;
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist + (this.activeVehicle ? 2.4 : inside ? 1.48 : this.isAiming ? 1.8 : 2.1);

    _v2.set(this.px, this.py + (this.activeVehicle ? 1.45 : this.isSitting ? 1.15 : 1.55), this.pz);
    _v1.set(this.px + Math.sin(yaw) * horiz, this.py + vert, this.pz + Math.cos(yaw) * horiz);

    // Prevent camera from clipping inside buildings (3-step line-of-sight sweep)
    for (let s = 1; s <= 3; s++) {
      const f = s / 3;
      const sx = THREE.MathUtils.lerp(_v2.x, _v1.x, f);
      const sy = THREE.MathUtils.lerp(_v2.y, _v1.y, f);
      const sz = THREE.MathUtils.lerp(_v2.z, _v1.z, f);
      const hits = this.colliderGrid.query(sx, sz, 0.8);
      let blocked = false;
      for (let i = 0; i < hits.length; i++) {
        const b = hits[i];
        if (b.disabled) continue;
        if (
          sx >= b.minX - 0.35 &&
          sx <= b.maxX + 0.35 &&
          sz >= b.minZ - 0.35 &&
          sz <= b.maxZ + 0.35 &&
          sy >= (b.minY ?? -100) &&
          sy < b.height + 0.35
        ) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        const pullF = Math.max(0.28, (s - 0.7) / 3);
        _v1.lerpVectors(_v2, _v1, pullF);
        break;
      }
    }

    const minGround = inside
      ? this.py + 0.55
      : Math.max(WATER_LEVEL + 0.9, groundHeightAt(_v1.x, _v1.z) + 1.2);
    if (_v1.y < minGround) _v1.y = minGround;

    const k = this.activeVehicle ? 9.5 : 11;
    this.camPos.lerp(_v1, 1 - Math.exp(-k * dt));
    this.camLook.lerp(_v2, 1 - Math.exp(-14 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Dynamic FOV kick at high vehicle speeds or tight focus when aiming
    const spd = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0;
    const targetFov = this.isAiming && !this.activeVehicle ? 46 : 60 + Math.min(14, spd * 0.4);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private getCurrentLocation() {
    let best = KASHMIR_LOCATIONS[0];
    let bestD = Infinity;
    for (const loc of KASHMIR_LOCATIONS) {
      const d = Math.hypot(loc.x - this.px, loc.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = loc;
      }
    }
    if (this.inWater && Math.hypot(this.px - 28, this.pz + 28) < 110) {
      return { name: 'Dal Lake', subtitle: 'Reflective waters & floating gardens' };
    }
    return best;
  }

  private pushHudSnapshot() {
    const loc = this.getCurrentLocation();
    let promptText: string | null = null;
    let promptAction: HudSnapshot['promptAction'] = null;
    let promptTargetId: string | null = null;

    if (this.activeVehicle && this.started) {
      const zone = this.findNearestZone();
      if (zone && (zone.kind === 'fuel' || zone.kind === 'garage')) {
        promptText =
          zone.kind === 'fuel'
            ? `Press E — Refuel & Tune Up (${zone.name} · ₹80)`
            : `Press E — Open ${zone.name}`;
        promptAction = zone.kind;
        promptTargetId = zone.id;
      }
    } else if (!this.activeVehicle && !this.activeGondolaCabin && !this.activeTrainRide && this.started) {
      const railwayTarget = this.getNearestRailwayTarget();
      const civicTarget = this.getNearestCivicTarget();
      const interiorTarget = this.getNearestInteriorTarget();
      const zone = this.findNearestZone();
      const missionStart = this.findNearestMissionStart();
      const nearVeh = this.findNearestVehicle(6.5);
      const nearNpc = this.findNearestNpc(3.8);
      if (railwayTarget && !this.activeSportState) {
        promptText = railwayTarget.label;
        if (railwayTarget.kind === 'train') {
          promptAction = 'train';
          promptTargetId = railwayTarget.train.id;
        } else if (railwayTarget.kind === 'rail_door') {
          promptAction = 'door';
          promptTargetId = railwayTarget.door.id;
        } else {
          promptAction = railwayTarget.point.kind;
          promptTargetId = railwayTarget.point.id;
        }
      } else if (civicTarget && !this.activeSportState) {
        promptText = civicTarget.label;
        if (civicTarget.kind === 'civic_door') {
          promptAction = 'door';
          promptTargetId = civicTarget.door.id;
        } else {
          promptAction = civicTarget.point.kind;
          promptTargetId = civicTarget.point.id;
        }
      } else if (interiorTarget) {
        promptText = interiorTarget.label;
        if (interiorTarget.kind === 'elevator') {
          promptAction = 'elevator';
          promptTargetId = interiorTarget.elevator.id;
        } else if (interiorTarget.kind === 'door') {
          promptAction = 'door';
          promptTargetId = interiorTarget.door.id;
        } else {
          promptAction = interiorTarget.point.kind;
          promptTargetId = interiorTarget.point.id;
        }
      } else if (zone && !this.activeSportState) {
        promptText =
          zone.kind === 'garage'
            ? `Press E — ${zone.name}`
            : zone.kind === 'shop' ||
                zone.kind === 'bakery' ||
                zone.kind === 'grocery' ||
                zone.kind === 'medical' ||
                zone.kind === 'mobile'
              ? `Press E — Browse ${zone.name}`
              : zone.kind === 'kahwa'
                ? `Press E — Order at ${zone.name}`
                : zone.kind === 'restaurant'
                  ? `Press E — Dine at ${zone.name}`
                  : zone.kind === 'hotel' || zone.kind === 'motel'
                    ? `Press E — Reception: ${zone.name}`
                    : zone.kind === 'police_station'
                      ? this.wantedLevel > 0
                        ? `Press E — Settle Fines at ${zone.name}`
                        : `Press E — ${zone.name} (Dispatch Patrol SUV)`
                      : zone.kind === 'fuel'
                        ? `Press E — Refuel & Tune Up (${zone.name} · ₹80)`
                        : zone.kind === 'school'
                          ? `Press E — School Bus Route (${zone.name})`
                          : zone.kind === 'sports'
                            ? `Press E — Play Match at ${zone.name}`
                            : zone.kind === 'army_camp'
                              ? `Press E — Garrison Checkpoint (${zone.name})`
                                : zone.kind === 'construction'
                                  ? `Press E — Construction Supply Run (${zone.name})`
                                  : zone.kind === 'mosque'
                                    ? `Press E — ${this.isPraying ? 'Finish Namaz' : 'Pray Namaz & Hear Azan'} (${zone.name})`
                                    : zone.kind === 'railway'
                                      ? `Nowgam Station — Ticket Hall inside & Platforms 1–2 ahead`
                        : zone.kind === 'gondola'
                          ? zone.id === 'gondola_base'
                            ? this.gondolaPhase1Pass
                              ? 'Press E — Board Gondola → Kongdoori'
                              : 'Press E — Buy Gondola Ticket (₹740)'
                            : zone.id === 'gondola_kongdoori'
                              ? this.gondolaPhase2Pass
                                ? 'Press E — Board Phase 2 → Apharwat Peak'
                                : 'Press E — Ride Down → Gulmarg Base'
                              : 'Press E — Ride Down → Kongdoori'
                          : `Press E — Rest & Save (${zone.name})`;
        promptAction = zone.kind;
        promptTargetId = zone.id;
      } else if (missionStart && !this.activeSportState) {
        promptText = `Press E — Start: ${missionStart.title}`;
        promptAction = 'mission';
        promptTargetId = missionStart.id;
      } else if (nearVeh && !this.activeSportState) {
        promptText = `Press E — Enter ${VEHICLE_SPECS[nearVeh.kind].name}`;
        promptAction = 'vehicle';
        promptTargetId = nearVeh.id;
      } else if (nearNpc && !this.activeSportState) {
        promptText = 'Press E — Talk to Local';
        promptAction = 'npc';
        promptTargetId = null;
      }
    }

    const minimapEntities: MinimapEntity[] = [...this.staticMinimapZones];
    for (const v of this.vehicles) {
      if (v === this.activeVehicle || !v.visual.group.visible) continue;
      if (v.isPolice) minimapEntities.push({ x: v.x, z: v.z, kind: 'police' });
      else if (v.kind === 'helicopter') minimapEntities.push({ x: v.x, z: v.z, kind: 'heli' });
      else if (VEHICLE_SPECS[v.kind].domain === 'water') minimapEntities.push({ x: v.x, z: v.z, kind: 'boat' });
      else minimapEntities.push({ x: v.x, z: v.z, kind: 'vehicle' });
    }

    let activeMissionHud: HudSnapshot['activeMission'] = null;
    if (this.activeMissionId) {
      const m = MISSIONS.find((x) => x.id === this.activeMissionId);
      const step = m?.steps[this.missionStepIdx];
      if (m && step) {
        minimapEntities.push({ x: step.x, z: step.z, kind: 'objective', label: step.label });
        activeMissionHud = {
          id: m.id,
          title: m.title,
          stepLabel: step.label,
          stepIndex: this.missionStepIdx + 1,
          totalSteps: m.steps.length,
          distance: Math.round(Math.hypot(step.x - this.px, step.z - this.pz)),
          timeLeft: this.missionTimeLeft > 0 ? Math.ceil(this.missionTimeLeft) : -1,
        };
      }
    } else {
      for (const m of MISSIONS) {
        minimapEntities.push({ x: m.startX, z: m.startZ, kind: 'mission', label: m.title });
      }
    }
    if (this.gpsTarget) {
      minimapEntities.push({ x: this.gpsTarget.x, z: this.gpsTarget.z, kind: 'gps', label: this.gpsTarget.label });
    }

    let gondolaRide: HudSnapshot['gondolaRide'] = null;
    if (this.activeGondolaCabin) {
      const cab = this.activeGondolaCabin;
      const goingUp = this.activeGondolaDirection === 'up';
      const u = THREE.MathUtils.clamp(goingUp ? cab.t * 2 : (cab.t - 0.5) * 2, 0, 1);
      const altU = goingUp ? u : 1 - u;
      gondolaRide = {
        phase: cab.phase,
        direction: this.activeGondolaDirection,
        originName:
          cab.phase === 1
            ? goingUp
              ? 'Gulmarg Base'
              : 'Kongdoori'
            : goingUp
              ? 'Kongdoori'
              : 'Apharwat Peak',
        destinationName:
          cab.phase === 1
            ? goingUp
              ? 'Kongdoori'
              : 'Gulmarg Base'
            : goingUp
              ? 'Apharwat Peak'
              : 'Kongdoori',
        altitudeM: this.world.gondola.getAltitudeM(cab.phase, altU),
        progress: u,
        speedMs: cab.phase === 1 ? 5.2 : 5.6,
        cabinColor: cab.color,
        passengerCount: cab.passengerCount + 1,
      };
    }

    const trainRide = this.activeTrainRide
      ? this.world.railway.getTrainRideHud(this.activeTrainRide.trainId, this.activeTrainRide.coachNumber)
      : null;

    const speedMs = trainRide
      ? trainRide.speedKmh / 3.6
      : this.activeGondolaCabin
      ? this.activeGondolaCabin.phase === 1
        ? 5.2
        : 5.6
      : this.activeVehicle
        ? Math.abs(this.activeVehicle.speed)
        : Math.hypot(this.pvx, this.pvz);

    let visibleNpcCount = 0;
    for (let i = 0; i < this.pedestrians.length; i++) {
      if (this.pedestrians[i].rig.root.visible) visibleNpcCount += 1;
    }

    this.onHudUpdate({
      started: this.started,
      playerX: this.px,
      playerY: this.py,
      playerZ: this.pz,
      playerYaw: this.pYaw,
      speedKmh: Math.round(speedMs * 3.6),
      health: Math.round(this.health),
      stamina: Math.round(this.stamina),
      cash: Math.round(this.cash),
      wantedLevel: this.wantedLevel,
      wantedCooldown: this.wantedLevel > 0 ? Math.max(0, Math.min(1, this.wantedTimer / 30)) : 0,
      inWater: this.inWater,
      isSitting: this.isSitting,
      isCrouching: this.isCrouching,
      isAiming: this.isAiming,
      graphicsQuality: this.graphicsQuality,
      shadowQuality: this.shadowQuality,
      targetFps: this.targetFps,
      autoQuality: this.autoQuality,
      renderDistance: this.renderDistance,
      controlSensitivity: this.controlSensitivity,
      joystickSensitivity: this.joystickSensitivity,
      cameraSensitivity: this.cameraSensitivity,
      soundVolume: this.soundVolume,
      musicVolume: this.musicVolume,
      controlLayout: { ...this.controlLayout },
      steeringMode: this.steeringMode,
      reverseGear: this.reverseGear,
      npcCount: visibleNpcCount,
      currentLocation: trainRide
        ? trainRide.trainName
        : gondolaRide
          ? `${gondolaRide.destinationName} Gondola`
          : this.currentInsideBuilding
            ? this.currentInsideBuilding.name
            : loc.name,
      currentSubtitle: trainRide
        ? `${trainRide.routeLabel} · Coach ${trainRide.coachNumber}`
        : gondolaRide
          ? `${gondolaRide.altitudeM.toLocaleString('en-IN')} m · Phase ${gondolaRide.phase}`
          : this.currentInsideBuilding
            ? `${this.py > this.currentInsideBuilding.baseY + 2.6 ? 'Floor 2 · ' : 'Ground Floor · '}${loc.name}`
            : loc.subtitle,
      vehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      vehicleName: this.activeVehicle ? VEHICLE_SPECS[this.activeVehicle.kind].name : null,
      vehicleDomain: this.activeVehicle ? VEHICLE_SPECS[this.activeVehicle.kind].domain : null,
      vehicleHealth: this.activeVehicle ? Math.round(this.activeVehicle.health) : 100,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      season: this.season,
      autoWeather: this.autoWeather,
      autoTime: this.autoTime,
      muted: this.audio.isMuted(),
      englishSubtitles: this.englishSubtitles,
      activeDialogue: this.activeSpeech
        ? {
            speakerName: this.activeSpeech.speakerName,
            speakerRole: this.activeSpeech.speakerRole,
            koshur: this.activeSpeech.line.koshur,
            english: this.activeSpeech.line.english,
            language: this.activeSpeech.line.language ?? 'Koshur',
            emotion: this.activeSpeech.line.emotion,
            audioActive: this.activeSpeech.audioActive,
          }
        : null,
      promptText,
      promptAction,
      promptTargetId,
      sirensActive: this.sirensActive && Boolean(this.activeVehicle && isPoliceVehicle(this.activeVehicle.kind)),
      doorsOpen: Boolean(this.activeVehicle?.doorsOpen),
      windowsOpen: Boolean(this.activeVehicle?.windowsOpen),
      hazardOn: Boolean(this.activeVehicle?.hazardOn),
      headlightMode: this.activeVehicle ? (this.activeVehicle.headlightMode ?? 'low') : 'off',
      indicatorMode: (this.activeVehicle?.hazardOn
        ? 'hazard'
        : this.activeVehicle?.turnSignal === 'left'
          ? 'left'
          : this.activeVehicle?.turnSignal === 'right'
            ? 'right'
            : 'off') as IndicatorMode,
      gpsTarget: this.gpsTarget
        ? {
            ...this.gpsTarget,
            distance: Math.round(Math.hypot(this.gpsTarget.x - this.px, this.gpsTarget.z - this.pz)),
          }
        : null,
      gondolaRide,
      gondolaPhase1Pass: this.gondolaPhase1Pass,
      gondolaPhase2Pass: this.gondolaPhase2Pass,
      trainTicket: this.trainTicket,
      trainRide,
      interview: this.activeInterviewHud ?? null,
      inventory: { ...this.inventory },
      hotelBooking: this.hotelBooking ? { ...this.hotelBooking } : null,
      insideBuildingName: this.currentInsideBuilding?.name ?? null,
      activeSport: this.activeSportState
        ? {
            sport: this.activeSportState.arena.sport,
            venueName: this.activeSportState.arena.venueName,
            playerScore: this.activeSportState.playerScore,
            opponentScore: this.activeSportState.opponentScore,
            timeOrBallsLeft:
              this.activeSportState.arena.sport === 'cricket'
                ? `${Math.max(0, this.activeSportState.ballsLeft)} balls left`
                : `${Math.max(0, Math.ceil(this.activeSportState.clockSec))}s`,
            statusText: this.activeSportState.statusText,
            actionHint:
              this.activeSportState.arena.sport === 'football'
                ? 'Kick'
                : this.activeSportState.arena.sport === 'cricket'
                  ? 'Swing Bat'
                  : 'Shoot',
          }
        : null,
      activeMission: activeMissionHud,
      completedMissions: [...this.completedMissions],
      ownedVehicles: [...this.ownedVehicles],
      toast: this.toast ? { text: this.toast.text, tone: this.toast.tone } : null,
      minimapEntities,
      hasSavedGame: this.hasSavedGame,
      customization: { ...this.customization },
      bustedNotice: this.bustedNotice,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('fullscreenchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (disposedMats.has(m)) continue;
        disposedMats.add(m);
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.bumpMap?.dispose();
        std.emissiveMap?.dispose();
        std.roughnessMap?.dispose();
        m.dispose();
      }
    });
    this.scene.environment?.dispose();
    disposeSharedModelCaches();
    this.textures.dispose();
    this.audio.dispose();
    this.npcVoice.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    _v3.set(0, 0, 0);
  }
}
