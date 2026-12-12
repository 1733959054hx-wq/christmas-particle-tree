export type ZodiacId =
  | 'scorpio'
  | 'aries'
  | 'taurus'
  | 'gemini'
  | 'cancer'
  | 'leo'
  | 'virgo'
  | 'libra'
  | 'sagittarius'
  | 'capricorn'
  | 'aquarius'
  | 'pisces';

export const DEFAULT_ZODIAC_ID: ZodiacId = 'scorpio';

export interface ZodiacStar {
  x: number;
  y: number;
  z: number;
  /** Relative visual magnitude / prominence (0.65 .. 1.4) */
  mag: number;
  /** Optional warm ruby/amber giant star highlight (e.g., Antares in Scorpio, Aldebaran in Taurus) */
  warm?: boolean;
}

export interface ZodiacDefinition {
  id: ZodiacId;
  zhName: string;
  enName: string;
  dateRange: string;
  stars: readonly ZodiacStar[];
  edges: readonly (readonly [number, number])[];
}

export const ZODIAC_OPTIONS: ReadonlyArray<{ id: ZodiacId; label: string }> = [
  { id: 'scorpio', label: '天蝎座 · Scorpio (10.24–11.22)' },
  { id: 'aries', label: '白羊座 · Aries (03.21–04.19)' },
  { id: 'taurus', label: '金牛座 · Taurus (04.20–05.20)' },
  { id: 'gemini', label: '双子座 · Gemini (05.21–06.21)' },
  { id: 'cancer', label: '巨蟹座 · Cancer (06.22–07.22)' },
  { id: 'leo', label: '狮子座 · Leo (07.23–08.22)' },
  { id: 'virgo', label: '室女座 · Virgo (08.23–09.22)' },
  { id: 'libra', label: '天秤座 · Libra (09.23–10.23)' },
  { id: 'sagittarius', label: '射手座 · Sagittarius (11.23–12.21)' },
  { id: 'capricorn', label: '摩羯座 · Capricorn (12.22–01.19)' },
  { id: 'aquarius', label: '水瓶座 · Aquarius (01.20–02.18)' },
  { id: 'pisces', label: '双鱼座 · Pisces (02.19–03.20)' },
];

export const ZODIAC_MAP: Record<ZodiacId, ZodiacDefinition> = {
  // Default: Iconic Scorpio — triple claw crown, glowing ruby Antares heart, sweeping hooked stinger tail!
  scorpio: {
    id: 'scorpio',
    zhName: '天蝎座',
    enName: 'SCORPIO',
    dateRange: '10.24 – 11.22',
    stars: [
      { x: 4.55, y: 3.1, z: 0.45, mag: 0.95 }, // 0: Jabbah / ν Sco
      { x: 3.85, y: 2.65, z: 0.35, mag: 1.15 }, // 1: Graffias (β Sco)
      { x: 3.55, y: 1.45, z: 0.2, mag: 1.2 }, // 2: Dschubba (δ Sco)
      { x: 3.72, y: 0.25, z: -0.1, mag: 1.0 }, // 3: π Sco
      { x: 4.05, y: -0.75, z: -0.3, mag: 0.85 }, // 4: ρ Sco
      { x: 2.15, y: 1.35, z: 0.4, mag: 1.0 }, // 5: σ Sco
      { x: 1.25, y: 0.95, z: 0.65, mag: 1.45, warm: true }, // 6: Antares (α Sco, fiery ruby heart!)
      { x: 0.55, y: 0.15, z: 0.45, mag: 0.95 }, // 7: τ Sco
      { x: -0.25, y: -1.15, z: 0.15, mag: 1.1 }, // 8: ε Sco
      { x: -0.55, y: -2.25, z: -0.2, mag: 0.95 }, // 9: μ Sco
      { x: -1.15, y: -3.25, z: -0.4, mag: 1.0 }, // 10: ζ Sco
      { x: -2.35, y: -3.5, z: -0.3, mag: 0.95 }, // 11: η Sco
      { x: -3.55, y: -3.15, z: 0.1, mag: 1.18 }, // 12: Sargas (θ Sco)
      { x: -4.25, y: -2.25, z: 0.35, mag: 1.0 }, // 13: ι Sco
      { x: -3.95, y: -1.25, z: 0.5, mag: 1.05 }, // 14: κ Sco
      { x: -3.15, y: -0.75, z: 0.65, mag: 1.32 }, // 15: Shaula (λ Sco — stinger tip!)
      { x: -2.65, y: -0.95, z: 0.55, mag: 0.95 }, // 16: Lesath (υ Sco)
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [2, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [12, 13],
      [13, 14],
      [14, 15],
      [15, 16],
    ],
  },

  aries: {
    id: 'aries',
    zhName: '白羊座',
    enName: 'ARIES',
    dateRange: '03.21 – 04.19',
    stars: [
      { x: -3.8, y: 1.7, z: 0.35, mag: 1.35, warm: true }, // Hamal
      { x: -1.6, y: 1.15, z: 0.5, mag: 1.2 }, // Sheratan
      { x: -0.35, y: 0.35, z: 0.2, mag: 0.95 }, // Mesarthim
      { x: 1.55, y: -0.25, z: -0.2, mag: 1.0 }, // 41 Ari
      { x: 3.35, y: -1.35, z: -0.45, mag: 0.9 },
      { x: 4.15, y: -2.15, z: -0.2, mag: 0.85 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4],
      [4, 5],
    ],
  },

  taurus: {
    id: 'taurus',
    zhName: '金牛座',
    enName: 'TAURUS',
    dateRange: '04.20 – 05.20',
    stars: [
      { x: -4.4, y: 3.1, z: 0.4, mag: 1.22 }, // Elnath (horn tip)
      { x: -4.1, y: 0.85, z: -0.25, mag: 1.05 }, // Tianguan (lower horn)
      { x: -0.8, y: 1.15, z: 0.55, mag: 1.4, warm: true }, // Aldebaran
      { x: 0.15, y: 0.35, z: 0.3, mag: 1.0 },
      { x: 1.1, y: -0.2, z: 0.1, mag: 1.05 }, // Hyades apex
      { x: 0.05, y: 1.65, z: 0.25, mag: 1.0 },
      { x: -1.25, y: 1.95, z: 0.2, mag: 0.95 },
      { x: 2.95, y: -1.15, z: -0.35, mag: 1.0 },
      { x: 4.25, y: -2.1, z: -0.5, mag: 0.9 },
      { x: 2.35, y: 2.65, z: 0.6, mag: 1.2 }, // Pleiades anchor
      { x: 2.85, y: 2.95, z: 0.55, mag: 1.0 },
    ],
    edges: [
      [0, 6],
      [6, 5],
      [5, 4],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 7],
      [7, 8],
      [5, 9],
      [9, 10],
    ],
  },

  gemini: {
    id: 'gemini',
    zhName: '双子座',
    enName: 'GEMINI',
    dateRange: '05.21 – 06.21',
    stars: [
      { x: -1.8, y: 3.55, z: 0.5, mag: 1.35 }, // Castor
      { x: 1.45, y: 3.15, z: 0.6, mag: 1.4, warm: true }, // Pollux
      { x: -2.35, y: 1.4, z: 0.2, mag: 1.0 },
      { x: -1.05, y: 0.45, z: 0.1, mag: 1.05 },
      { x: 1.25, y: 0.7, z: 0.25, mag: 1.1 },
      { x: 2.55, y: -0.25, z: -0.2, mag: 0.95 },
      { x: -3.2, y: -2.0, z: -0.35, mag: 1.05 },
      { x: -1.45, y: -2.55, z: -0.2, mag: 1.15 },
      { x: 0.65, y: -2.6, z: 0.15, mag: 1.25 }, // Alhena
      { x: 2.75, y: -2.35, z: -0.3, mag: 0.95 },
    ],
    edges: [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 6],
      [3, 7],
      [1, 4],
      [4, 5],
      [4, 8],
      [5, 9],
      [3, 4],
    ],
  },

  cancer: {
    id: 'cancer',
    zhName: '巨蟹座',
    enName: 'CANCER',
    dateRange: '06.22 – 07.22',
    stars: [
      { x: -0.55, y: 3.45, z: 0.3, mag: 1.15 }, // Iota Cnc
      { x: -0.15, y: 1.05, z: 0.45, mag: 1.2 }, // Asellus Borealis
      { x: 0.1, y: -0.25, z: 0.55, mag: 1.28, warm: true }, // Asellus Australis
      { x: -2.95, y: -2.85, z: -0.25, mag: 1.1 }, // Al Tarf
      { x: 2.85, y: -2.35, z: -0.2, mag: 1.12 }, // Acubens
      { x: -1.55, y: -1.55, z: 0.1, mag: 0.9 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 5],
      [5, 3],
      [2, 4],
    ],
  },

  leo: {
    id: 'leo',
    zhName: '狮子座',
    enName: 'LEO',
    dateRange: '07.23 – 08.22',
    stars: [
      { x: -2.95, y: 2.95, z: 0.25, mag: 1.0 }, // Sickle tip
      { x: -1.95, y: 3.4, z: 0.4, mag: 1.1 },
      { x: -0.85, y: 2.4, z: 0.45, mag: 1.2 }, // Algieba
      { x: -1.65, y: 1.15, z: 0.35, mag: 1.1 },
      { x: -2.75, y: 0.1, z: 0.5, mag: 1.4 }, // Regulus
      { x: -1.35, y: -1.05, z: 0.2, mag: 1.0 },
      { x: 1.75, y: 1.05, z: -0.15, mag: 1.2 }, // Zosma
      { x: 1.95, y: -0.85, z: -0.25, mag: 1.05 }, // Chertan
      { x: 4.45, y: -0.15, z: -0.4, mag: 1.32 }, // Denebola (tail)
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [3, 6],
      [5, 7],
      [6, 7],
      [6, 8],
      [7, 8],
    ],
  },

  virgo: {
    id: 'virgo',
    zhName: '室女座',
    enName: 'VIRGO',
    dateRange: '08.23 – 09.22',
    stars: [
      { x: -4.2, y: 1.55, z: 0.2, mag: 1.0 },
      { x: -2.35, y: 0.85, z: 0.35, mag: 1.1 },
      { x: -0.65, y: 1.25, z: 0.45, mag: 1.18 }, // Porrima
      { x: 0.85, y: 2.75, z: 0.3, mag: 1.15 }, // Vindemiatrix
      { x: 1.15, y: 0.15, z: 0.25, mag: 1.05 },
      { x: -0.55, y: -0.95, z: 0.1, mag: 1.0 },
      { x: 1.85, y: -2.45, z: 0.65, mag: 1.45 }, // Spica (brilliant blue-white diamond!)
      { x: 3.85, y: 0.55, z: -0.3, mag: 1.05 },
      { x: 4.35, y: -1.45, z: -0.4, mag: 0.95 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [2, 4],
      [2, 5],
      [4, 5],
      [5, 6],
      [4, 6],
      [4, 7],
      [7, 8],
    ],
  },

  libra: {
    id: 'libra',
    zhName: '天秤座',
    enName: 'LIBRA',
    dateRange: '09.23 – 10.23',
    stars: [
      { x: 0.0, y: 3.1, z: 0.55, mag: 1.32 }, // Zubeneschamali (top peak)
      { x: -2.75, y: 0.65, z: 0.45, mag: 1.3 }, // Zubenelgenubi
      { x: 2.65, y: 0.35, z: 0.2, mag: 1.15 }, // Gamma Lib
      { x: -1.95, y: -2.45, z: -0.25, mag: 1.08 }, // Sigma Lib
      { x: 1.85, y: -2.35, z: -0.2, mag: 1.0 }, // Upsilon Lib
      { x: 2.85, y: -3.25, z: -0.35, mag: 0.9 },
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 4],
      [4, 5],
    ],
  },

  sagittarius: {
    id: 'sagittarius',
    zhName: '射手座',
    enName: 'SAGITTARIUS',
    dateRange: '11.23 – 12.21',
    stars: [
      { x: 0.2, y: 3.05, z: 0.45, mag: 1.22 }, // Kaus Borealis (Teapot lid peak)
      { x: -1.85, y: 1.35, z: 0.5, mag: 1.28 }, // Kaus Media
      { x: -4.15, y: 0.35, z: 0.3, mag: 1.15 }, // Alnasl (spout tip)
      { x: -2.15, y: -1.95, z: 0.45, mag: 1.36 }, // Kaus Australis
      { x: 0.85, y: -1.85, z: 0.2, mag: 1.2 }, // Ascella
      { x: 1.55, y: 0.85, z: 0.35, mag: 1.25 }, // Phi Sgr
      { x: 3.65, y: 1.25, z: -0.2, mag: 1.3 }, // Nunki (handle top)
      { x: 4.15, y: -0.85, z: -0.35, mag: 1.05 }, // Tau Sgr (handle base)
    ],
    edges: [
      [0, 1],
      [0, 5],
      [1, 2],
      [2, 3],
      [1, 3],
      [1, 5],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
    ],
  },

  capricorn: {
    id: 'capricorn',
    zhName: '摩羯座',
    enName: 'CAPRICORN',
    dateRange: '12.22 – 01.19',
    stars: [
      { x: -4.15, y: 2.45, z: 0.35, mag: 1.2 }, // Algedi
      { x: -3.55, y: 1.25, z: 0.45, mag: 1.25 }, // Dabih
      { x: -1.15, y: 0.65, z: 0.3, mag: 1.0 },
      { x: 1.65, y: 1.05, z: 0.2, mag: 1.15 }, // Nashira
      { x: 4.1, y: 2.1, z: 0.5, mag: 1.32 }, // Deneb Algedi
      { x: 2.35, y: -1.35, z: -0.25, mag: 1.05 },
      { x: -0.15, y: -2.75, z: -0.35, mag: 1.12 }, // Omega Cap
      { x: -2.25, y: -1.45, z: -0.1, mag: 1.0 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 1],
    ],
  },

  aquarius: {
    id: 'aquarius',
    zhName: '水瓶座',
    enName: 'AQUARIUS',
    dateRange: '01.20 – 02.18',
    stars: [
      { x: -3.8, y: 1.15, z: 0.3, mag: 1.26 }, // Sadalsuud
      { x: -1.45, y: 2.25, z: 0.5, mag: 1.3 }, // Sadalmelik
      { x: 0.25, y: 1.65, z: 0.45, mag: 1.15 }, // Sadachbia (water jar)
      { x: 1.25, y: 2.45, z: 0.35, mag: 1.05 },
      { x: 1.65, y: 1.15, z: 0.25, mag: 1.1 },
      { x: -2.1, y: -0.95, z: -0.1, mag: 1.05 },
      { x: 0.75, y: -0.75, z: 0.15, mag: 1.15 }, // Skat
      { x: 2.45, y: -1.95, z: -0.25, mag: 1.05 },
      { x: 3.75, y: -3.1, z: -0.4, mag: 0.95 },
      { x: -0.65, y: -2.85, z: -0.3, mag: 1.0 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [2, 4],
      [0, 5],
      [5, 9],
      [4, 6],
      [6, 7],
      [7, 8],
    ],
  },

  pisces: {
    id: 'pisces',
    zhName: '双鱼座',
    enName: 'PISCES',
    dateRange: '02.19 – 03.20',
    stars: [
      { x: 0.15, y: -3.2, z: 0.45, mag: 1.25 }, // Alrescha (knot of the two ribbons!)
      { x: -1.65, y: -1.45, z: 0.3, mag: 1.0 },
      { x: -3.05, y: 0.15, z: 0.2, mag: 1.05 },
      // Western Circlet ring
      { x: -4.25, y: 1.15, z: 0.35, mag: 1.1 },
      { x: -4.65, y: 2.35, z: 0.4, mag: 1.05 },
      { x: -3.55, y: 2.95, z: 0.3, mag: 1.08 },
      { x: -2.55, y: 2.05, z: 0.2, mag: 1.0 },
      // Eastern ribbon rising to northern fish
      { x: 1.65, y: -1.25, z: 0.25, mag: 1.0 },
      { x: 2.75, y: 0.65, z: 0.1, mag: 1.1 },
      { x: 3.55, y: 2.55, z: -0.15, mag: 1.2 },
      { x: 4.35, y: 3.15, z: -0.25, mag: 1.05 },
      { x: 2.75, y: 3.25, z: -0.2, mag: 1.0 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 2],
      [0, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 9],
    ],
  },
};

export function isValidZodiacId(value: unknown): value is ZodiacId {
  return typeof value === 'string' && value in ZODIAC_MAP;
}

export function getZodiacDefinition(id: ZodiacId): ZodiacDefinition {
  return ZODIAC_MAP[id] ?? ZODIAC_MAP[DEFAULT_ZODIAC_ID];
}
