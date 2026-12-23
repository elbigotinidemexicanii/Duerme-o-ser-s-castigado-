export type UpgradeId =
  | 'blanket'
  | 'latch'
  | 'veladora'
  | 'nightlight'
  | 'breathing'
  | 'nerves';

export interface UpgradeDef {
  id: UpgradeId;
  group: 'Cuarto' | 'Personal';
  name: string;
  desc: string;
  effectLabel: string;
  baseCost: number;
  growth: number;
  maxLv: number;
}

export type TouchMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  master: number;
  music: number;
  sfx: number;
  musicEnabled: boolean;
  spatial3D: boolean;
  reduceFlash: boolean;
  sensitivity: number;
  invertY: boolean;
  touchMode: TouchMode;
  haptics: boolean;
}

export interface SaveData {
  night: number;
  bestNight: number;
  money: number;
  totalChecksPassed: number;
  totalNightsSurvived: number;
  upgrades: Record<UpgradeId, number>;
  settings: GameSettings;
}

export type ScreenMode = 'menu' | 'playing' | 'paused' | 'jumpscare' | 'gameover' | 'nightclear';

export type MotherPhase =
  | 'patrol'
  | 'fakeout'
  | 'approaching'
  | 'listening'
  | 'checking'
  | 'leaving'
  | 'lunge';

export interface HudSnapshot {
  screen: ScreenMode;
  night: number;
  money: number;
  earnedThisNight: number;
  bestNight: number;
  hourLabel: string;
  hourProgress: number; // 0..1 (12 AM to 6 AM)
  sanity: number; // 0..100
  battery: number; // 0..100
  isSleeping: boolean;
  sleepBlend: number;
  flashlightOn: boolean;
  doorOpenAmt: number;
  checksSurvived: number;
  streak: number;
  gamepadConnected: boolean;
  gamepadName: string;
  pointerLocked: boolean;
  motherPhase: MotherPhase;
  tension: number;
  gameOverReason: string;
  toast: string | null;
  lastReward: number | null;
  audioReady: boolean;
  webglFallback: boolean;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'blanket',
    group: 'Cuarto',
    name: 'Cobija tejida gruesa',
    desc: 'Cubre mejor tu silueta y te da margen extra si tardas un instante en ocultarte.',
    effectLabel: '+Margen al dormir',
    baseCost: 55,
    growth: 1.55,
    maxLv: 6,
  },
  {
    id: 'latch',
    group: 'Cuarto',
    name: 'Bisagras y cerrojo viejo',
    desc: 'Las bisagras rechinan antes y frenan la apertura, dándote más tiempo para reaccionar.',
    effectLabel: '+Tiempo de aviso',
    baseCost: 85,
    growth: 1.58,
    maxLv: 6,
  },
  {
    id: 'veladora',
    group: 'Cuarto',
    name: 'Altar de veladoras',
    desc: 'Ilumina el cuarto con luz cálida protectora y aumenta el pago por cada revisión superada.',
    effectLabel: '+18% dinero por ronda',
    baseCost: 110,
    growth: 1.62,
    maxLv: 6,
  },
  {
    id: 'nightlight',
    group: 'Cuarto',
    name: 'Lámpara de estrellas',
    desc: 'Proyecta constelaciones suaves en el techo que calman tus nervios en la oscuridad.',
    effectLabel: '-10% drenaje nervios',
    baseCost: 75,
    growth: 1.52,
    maxLv: 6,
  },
  {
    id: 'breathing',
    group: 'Personal',
    name: 'Respiración contenida',
    desc: 'Te ocultas bajo la cobija mucho más rápido y haces menos ruido al fingir dormir.',
    effectLabel: '+Velocidad al dormir',
    baseCost: 70,
    growth: 1.55,
    maxLv: 6,
  },
  {
    id: 'nerves',
    group: 'Personal',
    name: 'Talismán de sangre fría',
    desc: 'Un amuleto junto a la cama que reduce el pánico y otorga bonificación al ganar.',
    effectLabel: '+16% bono y calma',
    baseCost: 105,
    growth: 1.6,
    maxLv: 6,
  },
];

export const STORAGE_KEY = 'duerme_o_te_castigara_v2';

export function createDefaultSave(): SaveData {
  return {
    night: 1,
    bestNight: 1,
    money: 0,
    totalChecksPassed: 0,
    totalNightsSurvived: 0,
    upgrades: {
      blanket: 0,
      latch: 0,
      veladora: 0,
      nightlight: 0,
      breathing: 0,
      nerves: 0,
    },
    settings: {
      master: 0.85,
      music: 0.52,
      sfx: 0.9,
      musicEnabled: true,
      spatial3D: true,
      reduceFlash: false,
      sensitivity: 1.0,
      invertY: false,
      touchMode: 'auto',
      haptics: true,
    },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function getUpgradeCost(upg: UpgradeDef, currentLv: number): number {
  return Math.round(upg.baseCost * Math.pow(upg.growth, currentLv));
}

export function formatHour(progress: number): string {
  const clamped = Math.max(0, Math.min(1, progress));
  const totalMinutes = Math.floor(clamped * 360); // 12:00 AM -> 6:00 AM
  const rawHour = Math.floor(totalMinutes / 60);
  const mins = Math.floor((totalMinutes % 60) / 10) * 10;
  const displayHour = rawHour === 0 ? 12 : rawHour;
  return `${displayHour}:${mins.toString().padStart(2, '0')} AM`;
}

export function getNightDurationSeconds(night: number): number {
  return Math.min(125, 72 + (night - 1) * 9);
}
