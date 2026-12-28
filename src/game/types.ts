export type VehicleKind =
  | 'sumo'
  | 'alto'
  | 'wagonr'
  | 'thar'
  | 'bus'
  | 'truck'
  | 'bike'
  | 'scooter'
  | 'auto'
  | 'shikara'
  | 'speedboat'
  | 'helicopter'
  | 'police'
  | 'police_scorpio'
  | 'police_bolero'
  | 'police_thar'
  | 'police_gypsy'
  | 'police_van'
  | 'school_bus'
  | 'army_truck'
  | 'army_jeep'
  | 'construction_truck'
  | 'construction_loader'
  | 'news_van'
  | 'tata_407'
  | 'tata_709'
  | 'ashok_leyland'
  | 'old_tata_bus'
  | 'ashok_leyland_bus'
  | 'kashmir_taxi';

export function isPoliceVehicle(kind: VehicleKind): boolean {
  return (
    kind === 'police' ||
    kind === 'police_scorpio' ||
    kind === 'police_bolero' ||
    kind === 'police_thar' ||
    kind === 'police_gypsy' ||
    kind === 'police_van'
  );
}

export type VehicleDomain = 'land' | 'water' | 'air';

export type CameraMode = 'chase' | 'cinematic' | 'cockpit';

export type WeatherKind = 'clear' | 'mist' | 'rain' | 'snow';

export type SeasonKind = 'spring' | 'summer' | 'autumn' | 'winter';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';

export type TargetFps = 30 | 45 | 60;

export type SteeringMode = 'buttons' | 'wheel';

export type IndicatorMode = 'off' | 'left' | 'right' | 'hazard';

export interface MobileControlLayout {
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  scale: number;
}

export const DEFAULT_CONTROL_LAYOUT: MobileControlLayout = {
  leftX: 0,
  leftY: 0,
  rightX: 0,
  rightY: 0,
  scale: 1,
};

export type OutfitStyle = 'pheran' | 'jacket' | 'kurta';

export type HeadgearStyle = 'karakul' | 'woolen' | 'turban' | 'none';

export interface CharacterCustomization {
  name: string;
  outfitStyle: OutfitStyle;
  primaryColor: string;
  accentColor: string;
  headgear: HeadgearStyle;
  skinTone: string;
}

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  domain: VehicleDomain;
  maxSpeed: number; // m/s
  reverseSpeed: number;
  acceleration: number;
  brakeForce: number;
  turnRate: number;
  length: number;
  width: number;
  height: number;
  defaultColor: string;
  price: number;
  description: string;
  cockpitOffset: [number, number, number];
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  sumo: {
    kind: 'sumo',
    name: 'Kashmiri Sumo',
    domain: 'land',
    maxSpeed: 29,
    reverseSpeed: 10,
    acceleration: 15,
    brakeForce: 26,
    turnRate: 2.1,
    length: 4.5,
    width: 1.95,
    height: 1.95,
    defaultColor: '#e8e4da',
    price: 0,
    description: 'Classic valley SUV built for steep mountain roads',
    cockpitOffset: [-0.36, 1.48, 0.32],
  },
  alto: {
    kind: 'alto',
    name: 'Alto',
    domain: 'land',
    maxSpeed: 27,
    reverseSpeed: 9,
    acceleration: 14,
    brakeForce: 24,
    turnRate: 2.6,
    length: 3.55,
    width: 1.62,
    height: 1.48,
    defaultColor: '#c93832',
    price: 1500,
    description: 'Nimble Srinagar city hatchback',
    cockpitOffset: [-0.32, 1.15, 0.25],
  },
  kashmir_taxi: {
    kind: 'kashmir_taxi',
    name: 'Srinagar Classic Taxi',
    domain: 'land',
    maxSpeed: 27,
    reverseSpeed: 9.5,
    acceleration: 14.2,
    brakeForce: 25,
    turnRate: 2.35,
    length: 4.15,
    width: 1.72,
    height: 1.58,
    defaultColor: '#16191f',
    price: 1800,
    description: 'Vintage black-and-yellow Srinagar city cab with roof taxi sign',
    cockpitOffset: [-0.34, 1.24, 0.24],
  },
  wagonr: {
    kind: 'wagonr',
    name: 'WagonR',
    domain: 'land',
    maxSpeed: 28,
    reverseSpeed: 9,
    acceleration: 14.5,
    brakeForce: 25,
    turnRate: 2.4,
    length: 3.7,
    width: 1.68,
    height: 1.72,
    defaultColor: '#3a6a99',
    price: 2000,
    description: 'Tall-boy commuter with panoramic cabin view',
    cockpitOffset: [-0.34, 1.32, 0.25],
  },
  thar: {
    kind: 'thar',
    name: 'Thar 4x4',
    domain: 'land',
    maxSpeed: 33,
    reverseSpeed: 11,
    acceleration: 19,
    brakeForce: 28,
    turnRate: 2.35,
    length: 4.15,
    width: 1.92,
    height: 1.9,
    defaultColor: '#2d3b2e',
    price: 4500,
    description: 'Rugged Himalayan off-roader for Gulmarg & Sonamarg',
    cockpitOffset: [-0.36, 1.44, 0.2],
  },
  bus: {
    kind: 'bus',
    name: 'JKSRTC Valley Bus',
    domain: 'land',
    maxSpeed: 24,
    reverseSpeed: 8,
    acceleration: 9.5,
    brakeForce: 22,
    turnRate: 1.55,
    length: 8.6,
    width: 2.55,
    height: 3.15,
    defaultColor: '#1d4ed8',
    price: 5500,
    description: 'Kashmir passenger coach connecting Srinagar & Gulmarg',
    cockpitOffset: [-0.72, 2.25, 3.05],
  },
  truck: {
    kind: 'truck',
    name: 'Himalayan Truck',
    domain: 'land',
    maxSpeed: 23,
    reverseSpeed: 7,
    acceleration: 8.5,
    brakeForce: 20,
    turnRate: 1.5,
    length: 7.8,
    width: 2.5,
    height: 3.2,
    defaultColor: '#b45309',
    price: 6000,
    description: 'Heavy apple & cargo truck built for mountain passes',
    cockpitOffset: [-0.68, 2.2, 2.2],
  },
  bike: {
    kind: 'bike',
    name: 'Mountain Bike',
    domain: 'land',
    maxSpeed: 36,
    reverseSpeed: 6,
    acceleration: 23,
    brakeForce: 30,
    turnRate: 2.9,
    length: 2.15,
    width: 0.85,
    height: 1.2,
    defaultColor: '#1e293b',
    price: 1200,
    description: 'Fast two-wheeler ideal for Old Srinagar lanes',
    cockpitOffset: [0, 1.42, -0.05],
  },
  scooter: {
    kind: 'scooter',
    name: 'City Scooter',
    domain: 'land',
    maxSpeed: 22,
    reverseSpeed: 5,
    acceleration: 14,
    brakeForce: 22,
    turnRate: 3.1,
    length: 1.85,
    width: 0.78,
    height: 1.15,
    defaultColor: '#3b8299',
    price: 800,
    description: 'Easy step-through ride along Residency Road',
    cockpitOffset: [0, 1.36, -0.08],
  },
  auto: {
    kind: 'auto',
    name: 'Auto-Rickshaw',
    domain: 'land',
    maxSpeed: 20,
    reverseSpeed: 6,
    acceleration: 12,
    brakeForce: 22,
    turnRate: 3.0,
    length: 2.75,
    width: 1.38,
    height: 1.78,
    defaultColor: '#eab308',
    price: 0,
    description: 'Iconic green & gold Srinagar three-wheeler',
    cockpitOffset: [0, 1.28, 0.15],
  },
  shikara: {
    kind: 'shikara',
    name: 'Shikara',
    domain: 'water',
    maxSpeed: 10,
    reverseSpeed: 4,
    acceleration: 6,
    brakeForce: 9,
    turnRate: 1.65,
    length: 5.4,
    width: 1.65,
    height: 1.65,
    defaultColor: '#8c2d2d',
    price: 0,
    description: 'Traditional carved wooden boat of Dal Lake',
    cockpitOffset: [0, 1.22, -0.45],
  },
  speedboat: {
    kind: 'speedboat',
    name: 'Dal Speedboat',
    domain: 'water',
    maxSpeed: 30,
    reverseSpeed: 8,
    acceleration: 17,
    brakeForce: 15,
    turnRate: 2.1,
    length: 5.2,
    width: 2.1,
    height: 1.3,
    defaultColor: '#f1f5f9',
    price: 3800,
    description: 'High-speed planing craft for Dal Lake crossings',
    cockpitOffset: [-0.32, 1.18, 0.2],
  },
  helicopter: {
    kind: 'helicopter',
    name: 'Alpine Chopper',
    domain: 'air',
    maxSpeed: 44,
    reverseSpeed: 14,
    acceleration: 20,
    brakeForce: 16,
    turnRate: 1.8,
    length: 7.4,
    width: 2.5,
    height: 2.9,
    defaultColor: '#d97706',
    price: 9000,
    description: 'Mountain tour helicopter for flying between valleys',
    cockpitOffset: [0, 1.55, 1.05],
  },
  police: {
    kind: 'police',
    name: 'Police Patrol Car',
    domain: 'land',
    maxSpeed: 33,
    reverseSpeed: 11,
    acceleration: 18.5,
    brakeForce: 30,
    turnRate: 2.45,
    length: 4.4,
    width: 1.92,
    height: 1.88,
    defaultColor: '#f8fafc',
    price: 0,
    description: 'J&K Police patrol interceptor SUV with blue-red siren bar',
    cockpitOffset: [-0.36, 1.44, 0.28],
  },
  police_scorpio: {
    kind: 'police_scorpio',
    name: 'Police Scorpio SUV',
    domain: 'land',
    maxSpeed: 35,
    reverseSpeed: 12,
    acceleration: 20,
    brakeForce: 31,
    turnRate: 2.35,
    length: 4.55,
    width: 1.98,
    height: 1.98,
    defaultColor: '#f8fafc',
    price: 0,
    description: 'Command-grade J&K Police Scorpio SUV with bullbar & LED lightbar',
    cockpitOffset: [-0.36, 1.52, 0.3],
  },
  police_bolero: {
    kind: 'police_bolero',
    name: 'Police Bolero',
    domain: 'land',
    maxSpeed: 31,
    reverseSpeed: 10,
    acceleration: 17,
    brakeForce: 28,
    turnRate: 2.3,
    length: 4.25,
    width: 1.88,
    height: 1.94,
    defaultColor: '#f1f5f9',
    price: 0,
    description: 'Rugged station patrol Bolero built for Kunzer & Tangmarg roads',
    cockpitOffset: [-0.35, 1.48, 0.26],
  },
  police_thar: {
    kind: 'police_thar',
    name: 'Police Thar 4x4',
    domain: 'land',
    maxSpeed: 34,
    reverseSpeed: 11,
    acceleration: 20.5,
    brakeForce: 30,
    turnRate: 2.45,
    length: 4.15,
    width: 1.94,
    height: 1.94,
    defaultColor: '#f8fafc',
    price: 0,
    description: 'All-terrain snow-patrol Police Thar 4x4 for Gulmarg ridges',
    cockpitOffset: [-0.36, 1.46, 0.2],
  },
  police_gypsy: {
    kind: 'police_gypsy',
    name: 'Police Gypsy',
    domain: 'land',
    maxSpeed: 32,
    reverseSpeed: 11,
    acceleration: 19,
    brakeForce: 29,
    turnRate: 2.75,
    length: 4.0,
    width: 1.72,
    height: 1.86,
    defaultColor: '#ffffff',
    price: 0,
    description: 'Classic high-altitude J&K Police Gypsy with roll cage & beacon',
    cockpitOffset: [-0.32, 1.38, 0.16],
  },
  police_van: {
    kind: 'police_van',
    name: 'Police Emergency Van',
    domain: 'land',
    maxSpeed: 28,
    reverseSpeed: 9,
    acceleration: 14,
    brakeForce: 25,
    turnRate: 1.85,
    length: 5.5,
    width: 2.15,
    height: 2.48,
    defaultColor: '#f8fafc',
    price: 0,
    description: 'Rapid-response J&K Police emergency & rescue unit van',
    cockpitOffset: [-0.46, 1.78, 1.25],
  },
  school_bus: {
    kind: 'school_bus',
    name: 'Kashmir School Bus',
    domain: 'land',
    maxSpeed: 24,
    reverseSpeed: 8,
    acceleration: 10.5,
    brakeForce: 24,
    turnRate: 1.65,
    length: 8.2,
    width: 2.45,
    height: 3.1,
    defaultColor: '#facc15',
    price: 0,
    description: 'Saffron-yellow campus bus transporting students across Srinagar & Kunzer',
    cockpitOffset: [-0.7, 2.2, 2.9],
  },
  army_truck: {
    kind: 'army_truck',
    name: 'Army Stallion 6x6',
    domain: 'land',
    maxSpeed: 26,
    reverseSpeed: 9,
    acceleration: 12.5,
    brakeForce: 25,
    turnRate: 1.7,
    length: 7.4,
    width: 2.45,
    height: 3.05,
    defaultColor: '#4b5b3b',
    price: 0,
    description: 'Heavy mountain garrison troop & supply transport truck',
    cockpitOffset: [-0.66, 2.15, 2.1],
  },
  army_jeep: {
    kind: 'army_jeep',
    name: 'Army Patrol 4x4',
    domain: 'land',
    maxSpeed: 32,
    reverseSpeed: 11,
    acceleration: 18,
    brakeForce: 28,
    turnRate: 2.55,
    length: 4.1,
    width: 1.88,
    height: 1.88,
    defaultColor: '#465438',
    price: 0,
    description: 'All-terrain camp patrol 4x4 built for alpine passes',
    cockpitOffset: [-0.36, 1.42, 0.2],
  },
  construction_truck: {
    kind: 'construction_truck',
    name: 'Site Tipper Truck',
    domain: 'land',
    maxSpeed: 22,
    reverseSpeed: 8,
    acceleration: 10,
    brakeForce: 22,
    turnRate: 1.6,
    length: 7.2,
    width: 2.5,
    height: 3.1,
    defaultColor: '#eab308',
    price: 0,
    description: 'Heavy-duty dump tipper hauling gravel, cement & steel rebar',
    cockpitOffset: [-0.66, 2.18, 2.05],
  },
  construction_loader: {
    kind: 'construction_loader',
    name: 'Site Wheel Loader',
    domain: 'land',
    maxSpeed: 18,
    reverseSpeed: 7,
    acceleration: 11,
    brakeForce: 24,
    turnRate: 2.1,
    length: 5.2,
    width: 2.35,
    height: 2.8,
    defaultColor: '#f59e0b',
    price: 0,
    description: 'Articulated construction loader for excavation & road repairs',
    cockpitOffset: [0, 2.1, 0.1],
  },
  news_van: {
    kind: 'news_van',
    name: 'Kashmir Live News OB Van',
    domain: 'land',
    maxSpeed: 29,
    reverseSpeed: 10,
    acceleration: 15.5,
    brakeForce: 26,
    turnRate: 2.0,
    length: 5.5,
    width: 2.15,
    height: 2.65,
    defaultColor: '#f8fafc',
    price: 0,
    description: 'Satellite outside-broadcast television news van with roof dish & press livery',
    cockpitOffset: [-0.46, 1.75, 1.35],
  },
  tata_407: {
    kind: 'tata_407',
    name: 'Classic Tata 407 (Apple Hauler)',
    domain: 'land',
    maxSpeed: 23,
    reverseSpeed: 8,
    acceleration: 10,
    brakeForce: 21,
    turnRate: 1.85,
    length: 5.4,
    width: 2.1,
    height: 2.5,
    defaultColor: '#0284c7',
    price: 3200,
    description: 'Iconic vintage Tata 407 light cargo truck hauling Sopore apples & wooden crates',
    cockpitOffset: [-0.48, 1.72, 1.35],
  },
  tata_709: {
    kind: 'tata_709',
    name: 'Old Tata 709 Flatbed Truck',
    domain: 'land',
    maxSpeed: 22,
    reverseSpeed: 7.5,
    acceleration: 9.0,
    brakeForce: 21,
    turnRate: 1.7,
    length: 6.8,
    width: 2.35,
    height: 2.9,
    defaultColor: '#ea580c',
    price: 4400,
    description: 'Classic Tata 709 mountain flatbed carrying timber logs, vegetable sacks & cement bags',
    cockpitOffset: [-0.58, 2.05, 1.75],
  },
  ashok_leyland: {
    kind: 'ashok_leyland',
    name: 'Ashok Leyland Comet (Indian Truck Art)',
    domain: 'land',
    maxSpeed: 21,
    reverseSpeed: 7,
    acceleration: 8.2,
    brakeForce: 22,
    turnRate: 1.45,
    length: 8.4,
    width: 2.55,
    height: 3.35,
    defaultColor: '#b91c1c',
    price: 6800,
    description: 'Legendary 10-wheeler Ashok Leyland Comet high-capacity cargo carrier with Horn OK Please truck art & roof luggage',
    cockpitOffset: [-0.7, 2.25, 2.35],
  },
  old_tata_bus: {
    kind: 'old_tata_bus',
    name: 'Vintage Tata 1210 Valley Bus',
    domain: 'land',
    maxSpeed: 23,
    reverseSpeed: 7.5,
    acceleration: 9.0,
    brakeForce: 23,
    turnRate: 1.55,
    length: 8.6,
    width: 2.55,
    height: 3.2,
    defaultColor: '#15803d',
    price: 5200,
    description: 'Vintage bonnet-nosed Tata 1210 route bus with wooden seats, roof luggage rack & passenger boarding',
    cockpitOffset: [-0.68, 2.2, 2.85],
  },
  ashok_leyland_bus: {
    kind: 'ashok_leyland_bus',
    name: 'Vintage Ashok Leyland Viking Bus',
    domain: 'land',
    maxSpeed: 24,
    reverseSpeed: 8,
    acceleration: 9.5,
    brakeForce: 23,
    turnRate: 1.5,
    length: 9.2,
    width: 2.6,
    height: 3.25,
    defaultColor: '#d97706',
    price: 5800,
    description: 'Authentic Ashok Leyland Viking route coach with split windshield, destination board & Kashmir passenger seats',
    cockpitOffset: [-0.72, 2.25, 3.2],
  },
};

export interface LocationDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  spawnYaw: number;
  kind: 'landmark' | 'district' | 'mountain';
}

export const KASHMIR_LOCATIONS: LocationDef[] = [
  { id: 'dal_gate', name: 'Dal Gate', subtitle: 'Historic gateway & shikara docks', x: -32, z: 92, radius: 38, spawnYaw: 0, kind: 'landmark' },
  { id: 'lal_chowk', name: 'Lal Chowk', subtitle: 'Ghanta Ghar & Residency Road', x: -150, z: 108, radius: 46, spawnYaw: Math.PI / 2, kind: 'district' },
  { id: 'rajbagh', name: 'Rajbagh', subtitle: 'Residential avenues, hotels & Police Station', x: -78, z: 162, radius: 44, spawnYaw: Math.PI, kind: 'district' },
  { id: 'boulevard', name: 'Boulevard Road', subtitle: 'Lakeside avenue & cafes', x: 75, z: 106, radius: 42, spawnYaw: -Math.PI / 2, kind: 'district' },
  { id: 'old_srinagar', name: 'Old Srinagar', subtitle: 'Wooden lattice lanes & bazaars', x: -205, z: -28, radius: 48, spawnYaw: 0, kind: 'district' },
  { id: 'kunzer', name: 'Kunzer', subtitle: 'Market town, bridge & Police Station', x: -248, z: -116, radius: 34, spawnYaw: Math.PI * 0.78, kind: 'district' },
  { id: 'tangmarg', name: 'Tangmarg', subtitle: 'Busy market, petrol pump & Police Station', x: -290, z: -168, radius: 34, spawnYaw: Math.PI * 0.78, kind: 'district' },
  { id: 'hazratbal', name: 'Hazratbal Shrine', subtitle: 'White marble dome on northern shore', x: -24, z: -178, radius: 42, spawnYaw: 0, kind: 'landmark' },
  { id: 'nishat', name: 'Nishat Garden', subtitle: 'Terraced Mughal garden of joy', x: 196, z: -42, radius: 42, spawnYaw: Math.PI / 2, kind: 'landmark' },
  { id: 'shalimar', name: 'Shalimar Bagh', subtitle: 'Royal pavilion & chinar avenue', x: 192, z: -188, radius: 42, spawnYaw: Math.PI / 2, kind: 'landmark' },
  { id: 'gulmarg', name: 'Gulmarg', subtitle: 'Ski resort, snow meadow & Police Station', x: -325, z: -220, radius: 58, spawnYaw: Math.PI / 4, kind: 'mountain' },
  { id: 'kongdoori', name: 'Kongdoori', subtitle: 'Gondola Phase 1 mid-station (3,080 m)', x: -382, z: -274, radius: 34, spawnYaw: Math.PI * 0.78, kind: 'mountain' },
  { id: 'apharwat', name: 'Apharwat Peak', subtitle: 'Gondola Phase 2 summit ridge (3,980 m)', x: -422, z: -324, radius: 36, spawnYaw: -Math.PI * 0.25, kind: 'mountain' },
  { id: 'pahalgam', name: 'Pahalgam', subtitle: 'Pine valley & Lidder cottages', x: 305, z: 190, radius: 54, spawnYaw: -Math.PI / 4, kind: 'mountain' },
  { id: 'sonamarg', name: 'Sonamarg', subtitle: 'Glacial pass & meadow of gold', x: 310, z: -295, radius: 58, spawnYaw: -Math.PI / 2, kind: 'mountain' },
  { id: 'magam', name: 'Magam', subtitle: 'Central valley market & highway hub', x: -276, z: 54, radius: 38, spawnYaw: Math.PI * 0.65, kind: 'district' },
  { id: 'pattan', name: 'Pattan', subtitle: 'Historic NH-1 town & ruins', x: -362, z: 12, radius: 40, spawnYaw: Math.PI * 0.6, kind: 'district' },
  { id: 'baramulla', name: 'Baramulla', subtitle: 'Jhelum river city, bridge & orchards', x: -452, z: -16, radius: 48, spawnYaw: Math.PI * 0.5, kind: 'district' },
  { id: 'sopore', name: 'Sopore', subtitle: 'Apple Town of Kashmir & river market', x: -462, z: -114, radius: 44, spawnYaw: Math.PI * 0.5, kind: 'district' },
  { id: 'handwara', name: 'Handwara', subtitle: 'Northern pine valley & saffron bazaar', x: -492, z: -206, radius: 42, spawnYaw: Math.PI * 0.25, kind: 'district' },
  { id: 'ps_rajbagh', name: 'Rajbagh Police Station', subtitle: 'Srinagar South HQ · Enterable reception', x: -78, z: 150, radius: 18, spawnYaw: 0, kind: 'landmark' },
  { id: 'ps_kunzer', name: 'Kunzer Police Station', subtitle: 'Highway patrol post · Enterable reception', x: -230, z: -134, radius: 18, spawnYaw: -Math.PI * 0.22, kind: 'landmark' },
  { id: 'ps_tangmarg', name: 'Tangmarg Police Station', subtitle: 'Mountain gate post · Enterable reception', x: -308, z: -176, radius: 18, spawnYaw: Math.PI * 0.78, kind: 'landmark' },
  { id: 'ps_gulmarg', name: 'Gulmarg Police Station', subtitle: 'Alpine tourist police · Enterable reception', x: -298, z: -222, radius: 18, spawnYaw: Math.PI * 0.78, kind: 'landmark' },
  { id: 'ps_baramulla', name: 'Baramulla Police Station', subtitle: 'North Kashmir HQ · Enterable reception', x: -432, z: -4, radius: 18, spawnYaw: Math.PI * 0.5, kind: 'landmark' },
  { id: 'ps_sopore', name: 'Sopore Police Station', subtitle: 'Apple Town station · Enterable reception', x: -442, z: -124, radius: 18, spawnYaw: Math.PI * 0.5, kind: 'landmark' },
  { id: 'school_srinagar', name: 'Govt. Higher Secondary School', subtitle: 'Classrooms, Smart Boards, Lab, Library & Bus', x: -118, z: 204, radius: 22, spawnYaw: Math.PI, kind: 'landmark' },
  { id: 'school_kunzer', name: 'Chinar Valley Public School', subtitle: 'Private Academy, Playground & Smart Class', x: -222, z: -158, radius: 20, spawnYaw: -0.22, kind: 'landmark' },
  { id: 'college_boulevard', name: 'Kashmir Degree College', subtitle: 'Lecture Hall, Chemistry Lab & Campus Quad', x: 92, z: 148, radius: 22, spawnYaw: 0, kind: 'landmark' },
  { id: 'stadium_football', name: 'Bakshi Football Stadium', subtitle: 'Playable Football Match, Stands & Floodlights', x: -148, z: 186, radius: 30, spawnYaw: 0, kind: 'landmark' },
  { id: 'stadium_cricket', name: 'Sher-i-Kashmir Cricket Ground', subtitle: 'Playable Cricket Over Challenge & Pavilion', x: 196, z: 62, radius: 34, spawnYaw: Math.PI / 2, kind: 'landmark' },
  { id: 'army_chinar', name: 'Chinar Ridge Army Camp', subtitle: 'Checkpoints, Barracks, Parade & Supply Trucks', x: 112, z: -222, radius: 28, spawnYaw: Math.PI, kind: 'landmark' },
  { id: 'army_apharwat', name: 'Apharwat Alpine Garrison', subtitle: 'Mountain Camp, Watchtowers & Patrol Vehicles', x: -368, z: -196, radius: 24, spawnYaw: -0.4, kind: 'mountain' },
  { id: 'const_lalchowk', name: 'Lal Chowk Tower Site', subtitle: 'Tower Crane, Cement Mixers & Construction Crew', x: -186, z: 78, radius: 18, spawnYaw: 0, kind: 'district' },
  { id: 'nowgam_railway', name: 'Nawgam Railway Station', subtitle: 'USBRL Kashmir Valley Trains, Ticket Hall, Platforms & Level Crossing', x: -95, z: 274, radius: 42, spawnYaw: Math.PI, kind: 'landmark' },
  { id: 'budgam', name: 'Budgam', subtitle: 'Central Kashmir railway town, market & broadcast hub', x: -276, z: 256, radius: 38, spawnYaw: Math.PI / 2, kind: 'district' },
  { id: 'jamia_masjid', name: 'JAMIA MASJID SRINAGAR', subtitle: 'Historic Nowhatta Wooden Mosque, Wudu Khana & Prayer Hall', x: -195, z: -48, radius: 32, spawnYaw: Math.PI, kind: 'landmark' },
  { id: 'player_home', name: 'Mir Heritage Home', subtitle: 'Traditional Kashmiri House, Courtyard & Garage', x: 10, z: 162, radius: 24, spawnYaw: Math.PI, kind: 'landmark' },
];

export type InteractableKind =
  | 'garage'
  | 'shop'
  | 'bakery'
  | 'grocery'
  | 'medical'
  | 'mobile'
  | 'kahwa'
  | 'safehouse'
  | 'house'
  | 'hotel'
  | 'motel'
  | 'mission'
  | 'gondola'
  | 'police_station'
  | 'fuel'
  | 'restaurant'
  | 'school'
  | 'sports'
  | 'army_camp'
  | 'construction'
  | 'railway'
  | 'news'
  | 'mosque';

export type ShopType = 'grocery' | 'bakery' | 'medical' | 'clothing' | 'mobile' | 'restaurant' | 'tea_stall';

export interface ShopItemDef {
  id: string;
  name: string;
  price: number;
  category: ShopType;
  description: string;
  heal?: number;
  stamina?: number;
  cashBonus?: number;
  isWardrobeTrigger?: boolean;
  isStorable?: boolean;
}

export const SHOP_CATALOG: Record<ShopType, ShopItemDef[]> = {
  grocery: [
    { id: 'kashmiri_apples', name: 'Sopore Apple Basket', price: 80, category: 'grocery', description: 'Crisp valley apples — restores +30 HP & +40 Stamina', heal: 30, stamina: 40, isStorable: true },
    { id: 'walnut_fudge', name: 'Akhrot Walnut Pack', price: 110, category: 'grocery', description: 'High-energy winter dry fruits (+25 HP, +65 Stamina)', heal: 25, stamina: 65, isStorable: true },
    { id: 'pampore_saffron', name: 'Pampore Saffron Tin', price: 240, category: 'grocery', description: 'Premium GI-tagged saffron (+45 HP, +50 Stamina)', heal: 45, stamina: 50, isStorable: true },
    { id: 'mineral_bottle', name: 'Spring Water & Juice', price: 45, category: 'grocery', description: 'Chilled drink from the glass cooler (+15 HP, +50 Stamina)', heal: 15, stamina: 50, isStorable: true },
  ],
  bakery: [
    { id: 'bakarkhani', name: 'Warm Bakarkhani', price: 40, category: 'bakery', description: 'Flaky tandoor-baked layered bread (+25 HP, +35 Stamina)', heal: 25, stamina: 35, isStorable: true },
    { id: 'girda_butter', name: 'Tandoori Girda & Butter', price: 50, category: 'bakery', description: 'Morning Kashmiri flatbread (+30 HP, +40 Stamina)', heal: 30, stamina: 40, isStorable: true },
    { id: 'sheermal_box', name: 'Saffron Sheermal Box', price: 120, category: 'bakery', description: 'Sweet aromatic bakery special (+50 HP, +50 Stamina)', heal: 50, stamina: 50, isStorable: true },
    { id: 'kulcha_pack', name: 'Kandur Kulcha Pack', price: 75, category: 'bakery', description: 'Crunchy sesame biscuits to carry (+20 HP, +45 Stamina)', heal: 20, stamina: 45, isStorable: true },
  ],
  medical: [
    { id: 'first_aid_kit', name: 'Valley First-Aid Kit', price: 160, category: 'medical', description: 'Sterile dressing & antiseptic — restores full 100 HP', heal: 100, stamina: 20, isStorable: true },
    { id: 'herbal_balm', name: 'Winter Pain & Warmth Balm', price: 85, category: 'medical', description: 'Eases mountain chill & fatigue (+45 HP, +60 Stamina)', heal: 45, stamina: 60, isStorable: true },
    { id: 'electrolyte_tonic', name: 'Energy & Stamina Tonic', price: 65, category: 'medical', description: 'Instant +100 Stamina & +20 HP boost', heal: 20, stamina: 100, isStorable: true },
  ],
  clothing: [
    { id: 'wardrobe_open', name: 'Custom Pheran & Karakul Fitting', price: 0, category: 'clothing', description: 'Try on Pashmina shawls, woolen Pherans & headgear', isWardrobeTrigger: true },
    { id: 'pashmina_wrap', name: 'Sozni Pashmina Shawl', price: 320, category: 'clothing', description: 'Hand-woven warmth layer — restores +55 HP & +55 Stamina', heal: 55, stamina: 55, isStorable: true },
    { id: 'wool_gloves', name: 'Kashmiri Wool Warmers', price: 140, category: 'clothing', description: 'Winter stamina shield (+20 HP, +75 Stamina)', heal: 20, stamina: 75, isStorable: true },
  ],
  mobile: [
    { id: 'power_bank', name: '20,000mAh Valley Power Bank', price: 220, category: 'mobile', description: 'Field endurance pack (+10 HP, +90 Stamina boost)', heal: 10, stamina: 90, isStorable: true },
    { id: 'mountain_sim', name: 'Kashmir 5G Travel SIM', price: 120, category: 'mobile', description: 'Instant local hotspot & valley emergency credit (+₹250 reward)', cashBonus: 250 },
    { id: 'smartwatch_band', name: 'Alpine Trail Watch', price: 350, category: 'mobile', description: 'Boosts stamina recovery & restores +35 HP / +80 Stamina', heal: 35, stamina: 80, isStorable: true },
  ],
  restaurant: [
    { id: 'wazwan_thali', name: 'Royal Wazwan Trami', price: 220, category: 'restaurant', description: 'Rogan Josh, Rista, Gushtaba & Saffron Rice (Full 100 HP + 100 Stamina)', heal: 100, stamina: 100 },
    { id: 'yakhni_rice', name: 'Mutton Yakhni & Pulao', price: 150, category: 'restaurant', description: 'Comforting yogurt-spiced Kashmiri meal (+70 HP, +65 Stamina)', heal: 70, stamina: 65 },
    { id: 'wazwan_tiffin', name: 'Packed Wazwan Tiffin', price: 180, category: 'restaurant', description: 'Hot takeaway container to store in your bag (+80 HP, +60 Stamina)', heal: 80, stamina: 60, isStorable: true },
  ],
  tea_stall: [
    { id: 'saffron_kahwa', name: 'Samovar Saffron Kahwa', price: 60, category: 'tea_stall', description: 'Steaming almond & cardamom tea (+55 HP, +75 Stamina)', heal: 55, stamina: 75 },
    { id: 'noon_chai', name: 'Pink Noon Chai & Lavasa', price: 50, category: 'tea_stall', description: 'Traditional salted Kashmiri pink tea (+45 HP, +65 Stamina)', heal: 45, stamina: 65 },
    { id: 'kahwa_thermos', name: 'Brass Kahwa Thermos', price: 130, category: 'tea_stall', description: 'Carry hot Kahwa anywhere in the mountains (+65 HP, +85 Stamina)', heal: 65, stamina: 85, isStorable: true },
  ],
};

export type HotelTier = 'luxury' | 'budget' | 'guesthouse' | 'motel';

export interface HotelDef {
  id: string;
  name: string;
  tier: HotelTier;
  town: string;
  roomPrice: number;
  hasElevator: boolean;
  floors: number;
  x: number;
  z: number;
  yaw: number;
  description: string;
  amenities: string[];
}

export interface HotelBookingState {
  hotelId: string;
  hotelName: string;
  tier: HotelTier;
  roomNumber: string;
  keyCode: string;
  bookedAtHour: number;
}

export const HOTEL_DEFS: HotelDef[] = [
  {
    id: 'hotel_grand_dal',
    name: 'Grand Dal Heritage Hotel',
    tier: 'luxury',
    town: 'Rajbagh, Srinagar',
    roomPrice: 650,
    hasElevator: true,
    floors: 2,
    x: -82,
    z: 184,
    yaw: Math.PI,
    description: 'Flagship luxury heritage hotel with marble reception, elevator, restaurant lounge & VIP 2nd-floor suite.',
    amenities: ['Working Elevator (F1-F2)', 'Marble Lobby & Lounge', 'Attached Bath & Balcony', 'Room Key & Valet Parking'],
  },
  {
    id: 'hotel_residency_comfort',
    name: 'Residency Comfort Hotel',
    tier: 'budget',
    town: 'Lal Chowk, Srinagar',
    roomPrice: 280,
    hasElevator: false,
    floors: 2,
    x: -116,
    z: 84,
    yaw: 0,
    description: 'Clean budget hotel right on Residency Road with reception desk, stairwell & cozy upper-floor rooms.',
    amenities: ['24h Reception Desk', 'Upper Floor Rooms', 'Attached Bathroom', 'City Parking Bay'],
  },
  {
    id: 'hotel_rajbagh_residency',
    name: 'Hotel Rajbagh Residency',
    tier: 'budget',
    town: 'Rajbagh, Srinagar',
    roomPrice: 320,
    hasElevator: false,
    floors: 2,
    x: -102,
    z: 146,
    yaw: 0,
    description: 'Quiet avenue hotel opposite Rajbagh Police HQ with carpeted suites & dining counter.',
    amenities: ['Reception Check-in', '2nd Floor Guest Suites', 'Attached Bathroom', 'Secure Parking'],
  },
  {
    id: 'hotel_gulmarg_snowpine',
    name: 'Gulmarg Snow Pine Guest House',
    tier: 'guesthouse',
    town: 'Gulmarg Ridge',
    roomPrice: 420,
    hasElevator: false,
    floors: 2,
    x: -308,
    z: -206,
    yaw: 0.4,
    description: 'Snow-capped alpine guest house with glowing Kangri lounge, wooden stairs & scenic balcony beds.',
    amenities: ['Heated Timber Lobby', 'Mountain Balcony Rooms', 'Hot Bath & Room Key', 'Ski-Resort Access'],
  },
  {
    id: 'hotel_tangmarg_motel',
    name: 'Tangmarg Highway Motel',
    tier: 'motel',
    town: 'Tangmarg Gateway',
    roomPrice: 210,
    hasElevator: false,
    floors: 1,
    x: -306,
    z: -162,
    yaw: -0.78,
    description: 'Roadside drive-in highway motel with neon sign, front parking bays & direct-access warm rooms.',
    amenities: ['Drive-In Parking Bays', 'Check-in Booth', 'Ground-Floor Suite & Bath', '24h Night Guard'],
  },
  {
    id: 'hotel_magam_motel',
    name: 'NH-1 Magam Highway Motel',
    tier: 'motel',
    town: 'Magam Highway',
    roomPrice: 190,
    hasElevator: false,
    floors: 1,
    x: -262,
    z: 44,
    yaw: 0.4,
    description: 'Classic NH-1 roadside travelers motel with lit sign, check-in counter & tidy overnight room.',
    amenities: ['Highway Parking Bay', 'Reception Booth', 'Private Bedroom & Bath', 'Quick Sleep & Save'],
  },
  {
    id: 'hotel_baramulla_jhelum',
    name: 'Baramulla Jhelum Hotel',
    tier: 'budget',
    town: 'Baramulla',
    roomPrice: 260,
    hasElevator: false,
    floors: 2,
    x: -446,
    z: -38,
    yaw: 0.1,
    description: 'Two-story North Kashmir town hotel with reception, dining lounge & upper guest rooms.',
    amenities: ['Reception & Key Rack', 'Upper Suite & Bath', 'Wazwan Dining Corner', 'Town Parking'],
  },
  {
    id: 'hotel_pahalgam_pine',
    name: 'Pahalgam Pine Guest House',
    tier: 'guesthouse',
    town: 'Pahalgam Valley',
    roomPrice: 360,
    hasElevator: false,
    floors: 2,
    x: 305,
    z: 174,
    yaw: -0.5,
    description: 'Deodar timber valley guest house overlooking Lidder meadows with warm bedrooms & balcony.',
    amenities: ['Timber Reception Desk', '2nd Floor Pine Suite', 'Attached Bathroom', 'Meadow Parking'],
  },
];

export interface InteractableZone {
  id: string;
  name: string;
  kind: InteractableKind;
  x: number;
  z: number;
  radius: number;
  description: string;
  missionId?: string;
}

export const INTERACTABLE_ZONES: InteractableZone[] = [
  { id: 'garage_dal', name: 'Dal Gate Auto Garage', kind: 'garage', x: -16, z: 118, radius: 7, description: 'Repair, respray, or spawn vehicles' },
  { id: 'garage_lal', name: 'Lal Chowk Garage', kind: 'garage', x: -184, z: 122, radius: 7, description: 'Full service, paint & fleet access' },
  { id: 'garage_tangmarg', name: 'Tangmarg Highway Garage', kind: 'garage', x: -278, z: -158, radius: 7, description: 'Snow chains, SUV repairs & fleet access' },
  { id: 'shop_pashmina', name: 'Kashmir Arts & Pashmina Store', kind: 'shop', x: -122, z: 130, radius: 6, description: 'Enter store: browse Pashmina, Pherans & wardrobe' },
  { id: 'shop_old', name: 'Zaina Kadal Pashmina Boutique', kind: 'shop', x: -224, z: -10, radius: 6, description: 'Enter boutique: traditional Kashmiri clothing' },
  { id: 'bakery_lal', name: 'Lal Chowk Kandur Bakery', kind: 'bakery', x: -142, z: 136, radius: 6, description: 'Enter bakery: hot Bakarkhani, Girda & Sheermal' },
  { id: 'mobile_lal', name: 'Valley Mobile & Electronics', kind: 'mobile', x: -166, z: 134, radius: 6, description: 'Enter store: power banks, Kashmir 5G SIMs & watches' },
  { id: 'med_lal', name: 'Residency Medicos & Pharmacy', kind: 'medical', x: -92, z: 124, radius: 6, description: 'Enter pharmacy: first-aid kits, balm & tonics' },
  { id: 'grocery_lal', name: 'Chinar Grocery & Kiryana', kind: 'grocery', x: -70, z: 122, radius: 6, description: 'Enter Kiryana: apples, walnuts, saffron & drinks' },
  { id: 'grocery_dal', name: 'Dal Lake Super Kiryana', kind: 'grocery', x: 22, z: 124, radius: 6, description: 'Enter store: fresh groceries & provisions' },
  { id: 'grocery_sopore', name: 'Sopore Apple Bazaar Grocery', kind: 'grocery', x: -474, z: -108, radius: 6, description: 'Enter Apple Town market store & provisions' },
  { id: 'kahwa_boulevard', name: 'Boulevard Kahwa House', kind: 'kahwa', x: 58, z: 126, radius: 6, description: 'Enter café: steaming Samovar Kahwa & Noon Chai' },
  { id: 'kahwa_lal', name: 'Residency Saffron Tea Stall', kind: 'kahwa', x: -166, z: 82, radius: 6, description: 'Enter tea stall: hot Kahwa, Noon Chai & Kulcha' },
  { id: 'kahwa_kunzer', name: 'Kunzer Bazaar Kiryana & Tea', kind: 'kahwa', x: -234, z: -100, radius: 6, description: 'Enter shop: hot Kahwa & highway snacks' },
  { id: 'house_dal', name: 'Dal Lake Houseboat', kind: 'safehouse', x: -58, z: 42, radius: 7, description: 'Rest, save progress & clear wanted level' },
  { id: 'player_house', name: 'Your Kashmiri Heritage House', kind: 'house', x: 10, z: 170, radius: 11, description: 'Two-storey wooden home: Kitchen, Kangri Hall, Bedroom, Wardrobe & Garage' },
  { id: 'house_rajbagh', name: 'Rajbagh Family Residence', kind: 'house', x: -108, z: 178, radius: 7, description: 'Enterable 2-story Kashmiri house with carved balcony' },
  { id: 'house_old', name: 'Old Srinagar Wooden House', kind: 'house', x: -222, z: -46, radius: 6.5, description: 'Enterable traditional home with kitchen & upper room' },
  { id: 'house_kunzer', name: 'Kunzer Courtyard Home', kind: 'house', x: -264, z: -110, radius: 6.5, description: 'Enterable family home with living room & balcony' },
  { id: 'hotel_grand_dal', name: 'Grand Dal Heritage Hotel', kind: 'hotel', x: -82, z: 184, radius: 9, description: 'Luxury hotel: lobby, working elevator, suite & save' },
  { id: 'hotel_residency_comfort', name: 'Residency Comfort Hotel', kind: 'hotel', x: -116, z: 84, radius: 7.5, description: 'Budget hotel: reception check-in, upstairs rooms & sleep' },
  { id: 'hotel_rajbagh_residency', name: 'Hotel Rajbagh Residency', kind: 'hotel', x: -102, z: 146, radius: 7.5, description: 'Budget avenue hotel with 2nd-floor rooms & room keys' },
  { id: 'hotel_gulmarg_snowpine', name: 'Gulmarg Snow Pine Guest House', kind: 'hotel', x: -308, z: -206, radius: 7.5, description: 'Alpine guest house: fireplace lobby, rooms & save point' },
  { id: 'hotel_tangmarg_motel', name: 'Tangmarg Highway Motel', kind: 'motel', x: -306, z: -162, radius: 7.5, description: 'Roadside highway motel: parking bay, reception & sleep' },
  { id: 'hotel_magam_motel', name: 'NH-1 Magam Highway Motel', kind: 'motel', x: -262, z: 44, radius: 7.5, description: 'Roadside motel: check-in booth, private room & save' },
  { id: 'hotel_baramulla_jhelum', name: 'Baramulla Jhelum Hotel', kind: 'hotel', x: -446, z: -38, radius: 7.5, description: '2-story town hotel with reception & guest rooms' },
  { id: 'hotel_pahalgam_pine', name: 'Pahalgam Pine Guest House', kind: 'hotel', x: 305, z: 174, radius: 7.5, description: 'Valley pine guest house with rooms, bath & balcony' },
  { id: 'station_rajbagh', name: 'Rajbagh Police Station', kind: 'police_station', x: -78, z: 150, radius: 7.5, description: 'Report in, clear minor fines or request patrol SUV' },
  { id: 'station_kunzer', name: 'Kunzer Police Station', kind: 'police_station', x: -230, z: -134, radius: 7.5, description: 'Highway patrol desk & J&K Police vehicle dispatch' },
  { id: 'station_tangmarg', name: 'Tangmarg Police Station', kind: 'police_station', x: -308, z: -176, radius: 7.5, description: 'Mountain sector HQ & Bolero/Gypsy dispatch' },
  { id: 'station_gulmarg', name: 'Gulmarg Police Station', kind: 'police_station', x: -298, z: -222, radius: 7.5, description: 'Tourist assistance desk & snow Thar dispatch' },
  { id: 'station_baramulla', name: 'Baramulla Police Station', kind: 'police_station', x: -432, z: -4, radius: 7.5, description: 'North Kashmir HQ & Scorpio/Bolero dispatch' },
  { id: 'station_sopore', name: 'Sopore Police Station', kind: 'police_station', x: -442, z: -124, radius: 7.5, description: 'Apple Town patrol post & Gypsy dispatch' },
  { id: 'rest_lal', name: 'Ahdoos Wazwan Kitchen', kind: 'restaurant', x: -138, z: 86, radius: 6.5, description: 'Enter restaurant: Royal Wazwan, Yakhni & Noon Chai' },
  { id: 'rest_baramulla', name: 'Jhelum View Wazwan House', kind: 'restaurant', x: -468, z: -26, radius: 6.5, description: 'Enter restaurant: Hot Kashmiri Yakhni & Wazwan' },
  { id: 'rest_sopore', name: 'Sopore Apple Town Dhaba', kind: 'restaurant', x: -468, z: -108, radius: 6.5, description: 'Fresh Kahwa, Gustaba & Naan (₹150)' },
  { id: 'fuel_tangmarg', name: 'Tangmarg Petrol Pump', kind: 'fuel', x: -272, z: -148, radius: 8.5, description: 'Refuel & tune up vehicle (₹80)' },
  { id: 'fuel_rajbagh', name: 'Rajbagh Fuel Station', kind: 'fuel', x: -52, z: 162, radius: 8.5, description: 'Refuel & wash vehicle (₹80)' },
  { id: 'fuel_baramulla', name: 'Baramulla NH-1 Fuel', kind: 'fuel', x: -412, z: -22, radius: 8.5, description: 'Refuel & tune up vehicle (₹80)' },
  { id: 'gondola_base', name: 'Gulmarg Gondola (Phase 1)', kind: 'gondola', x: -338, z: -228, radius: 8.5, description: 'Buy tickets & board cabins to Kongdoori (3,080 m)' },
  { id: 'gondola_kongdoori', name: 'Kongdoori Gondola Station', kind: 'gondola', x: -382, z: -274, radius: 8.5, description: 'Transfer to Phase 2 (Apharwat Peak) or descend to Gulmarg' },
  { id: 'gondola_apharwat', name: 'Apharwat Peak Station', kind: 'gondola', x: -422, z: -324, radius: 8.5, description: 'Descend by cable car to Kongdoori (3,080 m)' },
  { id: 'zone_school_sgr', name: 'Govt. Higher Secondary School', kind: 'school', x: -118, z: 204, radius: 9, description: 'Enter school: Classrooms, Smart Board, Library, Lab & Bell' },
  { id: 'zone_school_kunzer', name: 'Chinar Valley Public School', kind: 'school', x: -222, z: -158, radius: 9, description: 'Enter private school: Classrooms, Bell & Playground' },
  { id: 'zone_college_blvd', name: 'Kashmir Degree College', kind: 'school', x: 92, z: 148, radius: 9, description: 'Enter college: Lecture Halls, Chemistry Lab & Campus' },
  { id: 'zone_football', name: 'Bakshi Football Stadium', kind: 'sports', x: -148, z: 186, radius: 14, description: 'Play Football Match, dribble & score goals for cash prizes!' },
  { id: 'zone_cricket', name: 'Sher-i-Kashmir Cricket Stadium', kind: 'sports', x: 196, z: 62, radius: 14, description: 'Step to the crease: play 6-Ball Cricket Over Challenge!' },
  { id: 'zone_bball_blvd', name: 'College Courtyard Basketball', kind: 'sports', x: 76, z: 148, radius: 9, description: 'Play 45s Basketball Shootout — 2pt & 3pt hoop shots!' },
  { id: 'zone_bball_baramulla', name: 'Baramulla Jhelum Basketball', kind: 'sports', x: -418, z: -42, radius: 9, description: 'Play 45s Basketball Shootout on Jhelum river court!' },
  { id: 'zone_army_chinar', name: 'Chinar Ridge Army Camp', kind: 'army_camp', x: 112, z: -222, radius: 11, description: 'Authorized Gate, Barracks, Public Duty Office & Obstacle Course' },
  { id: 'zone_army_apharwat', name: 'Apharwat Alpine Garrison', kind: 'army_camp', x: -368, z: -196, radius: 11, description: 'Mountain Garrison Checkpoint, Supply Office & Army Vehicles' },
  { id: 'zone_const_lal', name: 'Lal Chowk Tower Site', kind: 'construction', x: -186, z: 78, radius: 9, description: 'Talk to Site Engineer, drive Tipper Truck & inspect crane' },
  { id: 'zone_const_rajbagh', name: 'Rajbagh Bridge & Annex Site', kind: 'construction', x: -38, z: 184, radius: 9, description: 'Road repair work zone, Scaffolding & Wheel Loader' },
  { id: 'zone_const_kunzer', name: 'Kunzer Bazaar Complex Site', kind: 'construction', x: -214, z: -98, radius: 9, description: 'Foundation works, Cement Mixers & Engineering Desk' },
  { id: 'zone_const_tangmarg', name: 'Tangmarg Overpass Road Repair', kind: 'construction', x: -264, z: -178, radius: 9, description: 'Highway retaining wall & asphalt repair crew' },
  { id: 'zone_const_gulmarg', name: 'Gulmarg Ski Lodge Expansion', kind: 'construction', x: -356, z: -214, radius: 9, description: 'Alpine timber & steel frame site in snow' },
  { id: 'zone_nowgam_railway', name: 'Nawgam Railway Station (Nowgam)', kind: 'railway', x: -95, z: 288, radius: 28, description: 'Enter Ticket Hall, buy rail tickets, wait on Platforms 1-2 & board Kashmir trains' },
  { id: 'zone_jamia_masjid', name: 'JAMIA MASJID SRINAGAR', kind: 'mosque', x: -195, z: -48, radius: 16, description: 'Enter courtyard, perform Wudu, listen to Azan & pray Namaz in congregation' },
];

export interface MissionStep {
  label: string;
  x: number;
  z: number;
  y?: number;
  radius: number;
  requireDomain?: VehicleDomain;
}

export interface MissionDef {
  id: string;
  title: string;
  summary: string;
  reward: number;
  timeLimit: number; // seconds, 0 = none
  startX: number;
  startZ: number;
  recommendedVehicle?: VehicleKind;
  steps: MissionStep[];
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'dal_saffron_run',
    title: 'Dal Gate Saffron Delivery',
    summary: 'Take a Shikara or Speedboat from Dal Gate past Char Chinar to Hazratbal Pier.',
    reward: 1800,
    timeLimit: 120,
    startX: -32,
    startZ: 74,
    recommendedVehicle: 'shikara',
    steps: [
      { label: 'Glide past Char Chinar Island', x: 48, z: -22, radius: 22, requireDomain: 'water' },
      { label: 'Reach Hazratbal Marble Pier', x: -18, z: -124, radius: 22, requireDomain: 'water' },
    ],
  },
  {
    id: 'residency_rush',
    title: 'Residency Road Sprint',
    summary: 'Drive through checkpoints from Lal Chowk along Boulevard Road before time runs out.',
    reward: 2400,
    timeLimit: 75,
    startX: -146,
    startZ: 108,
    recommendedVehicle: 'sumo',
    steps: [
      { label: 'Pass Dal Gate Archway', x: -32, z: 98, radius: 16 },
      { label: 'Cruise Boulevard East Bend', x: 96, z: 104, radius: 16 },
      { label: 'Reach Nishat Garden Entrance', x: 168, z: -38, radius: 18 },
    ],
  },
  {
    id: 'old_city_courier',
    title: 'Old Srinagar Courier',
    summary: 'Pick up three hand-woven Pashmina bundles across the old wooden bazaars.',
    reward: 2200,
    timeLimit: 95,
    startX: -206,
    startZ: -44,
    recommendedVehicle: 'bike',
    steps: [
      { label: 'Collect bundle at North Bazaar', x: -214, z: -58, radius: 12 },
      { label: 'Collect bundle at Timber Bridge', x: -184, z: -12, radius: 12 },
      { label: 'Deliver to Lal Chowk Clock Tower', x: -150, z: 106, radius: 16 },
    ],
  },
  {
    id: 'gulmarg_rescue',
    title: 'Alpine Chopper Tour',
    summary: 'Take off in the Helicopter from Boulevard Helipad and land at Gulmarg & Sonamarg.',
    reward: 4200,
    timeLimit: 180,
    startX: 112,
    startZ: 126,
    recommendedVehicle: 'helicopter',
    steps: [
      { label: 'Fly to Gulmarg Snow Helipad', x: -325, z: -220, y: 20, radius: 28, requireDomain: 'air' },
      { label: 'Fly across Dal Lake to Sonamarg', x: 310, z: -295, y: 22, radius: 30, requireDomain: 'air' },
    ],
  },
  {
    id: 'mughal_escort',
    title: 'Mughal Garden Drive',
    summary: 'Tour both terraced Mughal gardens from Dal Gate through Nishat and Shalimar Bagh.',
    reward: 2800,
    timeLimit: 110,
    startX: -48,
    startZ: 98,
    recommendedVehicle: 'thar',
    steps: [
      { label: 'Arrive at Nishat Garden Terrace', x: 186, z: -42, radius: 18 },
      { label: 'Arrive at Shalimar Royal Gate', x: 182, z: -188, radius: 18 },
      { label: 'Finish at Hazratbal Courtyard', x: -24, z: -168, radius: 18 },
    ],
  },
  {
    id: 'pahalgam_express',
    title: 'Pahalgam Valley Run',
    summary: 'Race from Boulevard Road into the pine meadows of Pahalgam before dusk.',
    reward: 3200,
    timeLimit: 105,
    startX: 128,
    startZ: 108,
    recommendedVehicle: 'thar',
    steps: [
      { label: 'Climb East Ridge Trail', x: 222, z: 148, radius: 20 },
      { label: 'Arrive at Pahalgam Pine Cottages', x: 305, z: 190, radius: 22 },
    ],
  },
  {
    id: 'kunzer_tangmarg_run',
    title: 'Kunzer–Tangmarg Highway Run',
    summary: 'Drive the scenic Srinagar–Gulmarg highway through Kunzer Bazaar and Tangmarg Taxi Stand.',
    reward: 2900,
    timeLimit: 95,
    startX: -198,
    startZ: -66,
    recommendedVehicle: 'sumo',
    steps: [
      { label: 'Pass Kunzer Bazaar Highway Arch', x: -248, z: -116, radius: 18 },
      { label: 'Stop at Tangmarg Pine Taxi Stand', x: -290, z: -168, radius: 18 },
      { label: 'Climb to Gulmarg Snow Meadow', x: -325, z: -220, radius: 22 },
    ],
  },
  {
    id: 'school_bus_route',
    title: 'School Bus Morning Run',
    summary: 'Drive the Yellow School Bus from Chinar Valley School through Kunzer to Srinagar Govt. School.',
    reward: 2600,
    timeLimit: 120,
    startX: -222,
    startZ: -144,
    recommendedVehicle: 'school_bus',
    steps: [
      { label: 'Pick up students at Kunzer Bazaar', x: -248, z: -116, radius: 16 },
      { label: 'Stop at Magam Bus Crossing', x: -276, z: 54, radius: 18 },
      { label: 'Arrive at Govt. School Srinagar', x: -118, z: 188, radius: 18 },
    ],
  },
  {
    id: 'construction_supply_run',
    title: 'Valley Construction Material Run',
    summary: 'Haul cement & steel in a Tipper Truck from Lal Chowk Site to Rajbagh Bridge & Tangmarg Repair.',
    reward: 3100,
    timeLimit: 135,
    startX: -178,
    startZ: 88,
    recommendedVehicle: 'construction_truck',
    steps: [
      { label: 'Deliver steel at Rajbagh Annex Site', x: -48, z: 174, radius: 16 },
      { label: 'Drop cement at Kunzer Plaza Site', x: -214, z: -98, radius: 18 },
      { label: 'Reach Tangmarg Road Repair Site', x: -264, z: -178, radius: 18 },
    ],
  },
  {
    id: 'army_convoy_patrol',
    title: 'Garrison Supply Convoy',
    summary: 'Drive an Army Stallion 6x6 Truck from Chinar Ridge Camp to Apharwat Alpine Garrison.',
    reward: 3500,
    timeLimit: 150,
    startX: 98,
    startZ: -212,
    recommendedVehicle: 'army_truck',
    steps: [
      { label: 'Clear Hazratbal Northern Corridor', x: -24, z: -196, radius: 20 },
      { label: 'Pass Kunzer Highway Checkpoint', x: -248, z: -116, radius: 20 },
      { label: 'Deliver supplies to Apharwat Garrison', x: -358, z: -196, radius: 22 },
    ],
  },
  {
    id: 'nowgam_station_commute',
    title: 'Nawgam Express Dispatch',
    summary: 'Drive a taxi or auto to Nawgam Railway Station forecourt and inspect Platform 1.',
    reward: 2500,
    timeLimit: 110,
    startX: -150,
    startZ: 108,
    recommendedVehicle: 'auto',
    steps: [
      { label: 'Arrive at Nawgam Station Forecourt', x: -95, z: 274, radius: 16 },
      { label: 'Walk onto Nowgam Platform 1', x: -95, z: 306, radius: 14 },
    ],
  },
];

export const PAINT_SWATCHES = [
  { name: 'Chinar White', hex: '#ece9e0' },
  { name: 'Saffron Gold', hex: '#d97706' },
  { name: 'Kashmir Crimson', hex: '#9e2a2b' },
  { name: 'Dal Sapphire', hex: '#1e4b7a' },
  { name: 'Deodar Pine', hex: '#264635' },
  { name: 'Midnight Slate', hex: '#1e293b' },
  { name: 'Walnut Bronze', hex: '#6c4932' },
  { name: 'Copper Teal', hex: '#2a6f75' },
];

export const PHERAN_SWATCHES = [
  { name: 'Charcoal Black', hex: '#24262a' },
  { name: 'Kashmiri Grey', hex: '#6d7278' },
  { name: 'Indigo Wool', hex: '#2c3e5e' },
  { name: 'Pashmina Maroon', hex: '#6e2833' },
  { name: 'Chinar Rust', hex: '#8c4427' },
  { name: 'Pine Moss', hex: '#2f4b3c' },
  { name: 'Warm Charcoal', hex: '#2f3339' },
  { name: 'Raw Cashmere', hex: '#c8b89d' },
];

export interface SaveData {
  version: 1;
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerYaw: number;
  cash: number;
  health: number;
  completedMissions: string[];
  ownedVehicles: VehicleKind[];
  customization: CharacterCustomization;
  heroLookVersion?: number;
  timeOfDay: number;
  weather: WeatherKind;
  season?: SeasonKind;
  graphicsQuality?: GraphicsQuality;
  shadowQuality?: ShadowQuality;
  renderDistance?: number;
  targetFps?: TargetFps;
  autoQuality?: boolean;
  controlSensitivity?: number;
  joystickSensitivity?: number;
  cameraSensitivity?: number;
  soundVolume?: number;
  musicVolume?: number;
  controlLayout?: MobileControlLayout;
  steeringMode?: SteeringMode;
  gondolaPhase1Pass?: boolean;
  gondolaPhase2Pass?: boolean;
  inventory?: Record<string, number>;
  hotelBooking?: HotelBookingState | null;
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind:
    | 'vehicle'
    | 'police'
    | 'police_station'
    | 'fuel'
    | 'restaurant'
    | 'boat'
    | 'heli'
    | 'shop'
    | 'bakery'
    | 'grocery'
    | 'medical'
    | 'mobile'
    | 'garage'
    | 'safehouse'
    | 'house'
    | 'hotel'
    | 'motel'
    | 'kahwa'
    | 'mission'
    | 'objective'
    | 'gondola'
    | 'school'
    | 'sports'
    | 'army_camp'
    | 'construction'
    | 'railway'
    | 'news'
    | 'mosque'
    | 'gps';
  label?: string;
}

export interface TrainRideHud {
  trainId: string;
  trainName: string;
  routeLabel: string;
  platform: 1 | 2;
  coachNumber: number;
  speedKmh: number;
  statusText: string;
  passengerCount: number;
}

export interface GondolaRideHud {
  phase: 1 | 2;
  direction: 'up' | 'down';
  originName: string;
  destinationName: string;
  altitudeM: number;
  progress: number; // 0..1
  speedMs: number;
  cabinColor: 'red' | 'yellow';
  passengerCount: number;
}

export interface ActiveDialogueHud {
  speakerName: string;
  speakerRole: string;
  koshur: string;
  urdu?: string;
  english: string;
  language?: 'Koshur' | 'Urdu' | 'Hindi';
  emotion: string;
  audioActive: boolean;
}

export interface InterviewReplyOption {
  id: string;
  koshur: string;
  urdu: string;
  english: string;
}

export interface ActiveInterviewHud {
  crewId: string;
  reporterName: string;
  channelName: string;
  channelColor: string;
  locationName: string;
  topicLabel: string;
  questionKoshur: string;
  questionUrdu: string;
  questionEnglish: string;
  options: InterviewReplyOption[];
}

export interface HudSnapshot {
  started: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  speedKmh: number;
  health: number;
  stamina: number;
  cash: number;
  wantedLevel: number;
  wantedCooldown: number; // 0..1
  inWater: boolean;
  isSitting: boolean;
  isCrouching: boolean;
  isAiming: boolean;
  graphicsQuality: GraphicsQuality;
  shadowQuality: ShadowQuality;
  renderDistance: number;
  targetFps: TargetFps;
  autoQuality: boolean;
  controlSensitivity: number;
  joystickSensitivity: number;
  cameraSensitivity: number;
  soundVolume: number;
  musicVolume: number;
  controlLayout: MobileControlLayout;
  steeringMode: SteeringMode;
  reverseGear: boolean;
  npcCount: number;
  currentLocation: string;
  currentSubtitle: string;
  vehicleKind: VehicleKind | null;
  vehicleName: string | null;
  vehicleDomain: VehicleDomain | null;
  vehicleHealth: number;
  cameraMode: CameraMode;
  timeOfDay: number; // 0..24
  weather: WeatherKind;
  season: SeasonKind;
  autoWeather: boolean;
  autoTime: boolean;
  muted: boolean;
  englishSubtitles: boolean;
  activeDialogue: ActiveDialogueHud | null;
  promptText: string | null;
  promptAction:
    | 'vehicle'
    | 'garage'
    | 'shop'
    | 'bakery'
    | 'grocery'
    | 'medical'
    | 'mobile'
    | 'kahwa'
    | 'safehouse'
    | 'mission'
    | 'npc'
    | 'gondola'
    | 'police_station'
    | 'fuel'
    | 'restaurant'
    | 'door'
    | 'elevator'
    | 'hotel'
    | 'motel'
    | 'house'
    | 'bed'
    | 'tea'
    | 'wardrobe'
    | 'school'
    | 'sports'
    | 'army_camp'
    | 'construction'
    | 'bell'
    | 'gate'
    | 'ticket'
    | 'train'
    | 'railway'
    | 'interview'
    | 'news'
    | 'mosque'
    | null;
  promptTargetId: string | null;
  sirensActive: boolean;
  doorsOpen?: boolean;
  windowsOpen?: boolean;
  hazardOn?: boolean;
  headlightMode?: 'off' | 'low' | 'high';
  indicatorMode?: IndicatorMode;
  gpsTarget: { id: string; label: string; x: number; z: number; distance: number } | null;
  gondolaRide: GondolaRideHud | null;
  gondolaPhase1Pass: boolean;
  gondolaPhase2Pass: boolean;
  trainTicket: string | null;
  trainRide: TrainRideHud | null;
  interview: ActiveInterviewHud | null;
  inventory: Record<string, number>;
  hotelBooking: HotelBookingState | null;
  insideBuildingName: string | null;
  activeSport: {
    sport: 'football' | 'cricket' | 'basketball';
    venueName: string;
    playerScore: number;
    opponentScore: number;
    timeOrBallsLeft: string;
    statusText: string;
    actionHint: string;
  } | null;
  activeMission: {
    id: string;
    title: string;
    stepLabel: string;
    stepIndex: number;
    totalSteps: number;
    distance: number;
    timeLeft: number; // -1 if none
  } | null;
  completedMissions: string[];
  ownedVehicles: VehicleKind[];
  toast: { text: string; tone: 'neutral' | 'success' | 'warning' } | null;
  minimapEntities: MinimapEntity[];
  hasSavedGame: boolean;
  customization: CharacterCustomization;
  bustedNotice: boolean;
}

export const DEFAULT_CUSTOMIZATION: CharacterCustomization = {
  name: 'Aarav',
  outfitStyle: 'pheran',
  primaryColor: '#24262a',
  accentColor: '#1c1e22',
  headgear: 'none',
  skinTone: '#e6be9e',
};

export const WORLD_HALF_SIZE = 560;
export const WATER_LEVEL = 0;
