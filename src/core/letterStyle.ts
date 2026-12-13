export type LetterFontId = 'handwriting' | 'romantic' | 'vintage' | 'luxury' | 'expressive';
export type LetterColorId = 'gold' | 'pink' | 'silver' | 'ice';

export const DEFAULT_LETTER_FONT: LetterFontId = 'handwriting';
export const DEFAULT_LETTER_COLOR: LetterColorId = 'gold';

export interface LetterFontOption {
  id: LetterFontId;
  name: string;
  tag: string;
  enFontName: string;
  zhFontName: string;
  desc: string;
  fontFamily: string;
  loadFaces: readonly string[];
}

export interface LetterColorOption {
  id: LetterColorId;
  name: string;
  swatchHex: string;
  titleHex: string;
  bodyHex: string;
  sigHex: string;
  glow: string;
  glowSoft: string;
  sparkHex: string;
}

export const LETTER_FONT_OPTIONS: readonly LetterFontOption[] = [
  {
    id: 'handwriting',
    name: '温柔手写信笺',
    tag: '治愈亲切',
    enFontName: 'Sacramento',
    zhFontName: '霞鹜文楷',
    desc: '纤细轻盈的手写英文搭配温柔文楷，像亲手写在明信片上的走心碎碎念。',
    fontFamily: '"Sacramento", "Snow Letter Kai", "Snow Letter Kai Extra", "Kaiti SC", STKaiti, KaiTi, serif',
    loadFaces: ['16px "Sacramento"', '16px "Snow Letter Kai"'],
  },
  {
    id: 'romantic',
    name: '经典浪漫童话',
    tag: '最接近原图',
    enFontName: 'Great Vibes',
    zhFontName: '马善政毛笔楷书',
    desc: '华丽大弧度英文花体搭配飘逸行楷，自带梦幻圣诞贺卡仪式感。',
    fontFamily: '"Great Vibes", "Ma Shan Zheng", "STXingkai", "Kaiti SC", cursive',
    loadFaces: ['16px "Great Vibes"', '16px "Ma Shan Zheng"'],
  },
  {
    id: 'vintage',
    name: '复古电影胶片',
    tag: '高级文艺',
    enFontName: 'Cormorant Garamond',
    zhFontName: '思源宋体',
    desc: '优雅斜体衬线英文配合大字距细宋体，瞬间营造电影或杂志大片质感。',
    fontFamily: '"Cormorant Garamond", "Noto Serif SC", "Songti SC", "STSong", serif',
    loadFaces: ['italic 500 16px "Cormorant Garamond"', '300 16px "Noto Serif SC"'],
  },
  {
    id: 'luxury',
    name: '法式轻奢仙气',
    tag: '小红书爆款',
    enFontName: 'Cinzel',
    zhFontName: '站酷小薇体',
    desc: '大牌礼盒同款衬线英文，搭配纤细灵动的站酷小薇体，自带清冷仙气与轻奢感。',
    fontFamily: '"Cinzel", "ZCOOL XiaoWei", "Songti SC", serif',
    loadFaces: ['500 16px "Cinzel"', '16px "ZCOOL XiaoWei"'],
  },
  {
    id: 'expressive',
    name: '氛围感肆意手写',
    tag: '抖音热门',
    enFontName: 'Dancing Script',
    zhFontName: '钟齐志莽行书',
    desc: '灵动连笔英文搭配潇洒奔放的毛笔行书，在深色星空背景下极有张力和故事感。',
    fontFamily: '"Dancing Script", "Zhi Mang Xing", "STXingkai", cursive',
    loadFaces: ['600 16px "Dancing Script"', '16px "Zhi Mang Xing"'],
  },
];

export const LETTER_COLOR_OPTIONS: readonly LetterColorOption[] = [
  {
    id: 'gold',
    name: '暖香槟金',
    swatchHex: '#F5E6CA',
    titleHex: '#fff0ce',
    bodyHex: '#fff4df',
    sigHex: '#ffe4b8',
    glow: 'rgba(245, 210, 140, 0.72)',
    glowSoft: 'rgba(245, 210, 140, 0.3)',
    sparkHex: '#ffe9b2',
  },
  {
    id: 'pink',
    name: '柔雾樱粉',
    swatchHex: '#FFE4EC',
    titleHex: '#fff0f5',
    bodyHex: '#FFE4EC',
    sigHex: '#ffd1e1',
    glow: 'rgba(255, 182, 206, 0.75)',
    glowSoft: 'rgba(255, 182, 206, 0.32)',
    sparkHex: '#ffd6e6',
  },
  {
    id: 'silver',
    name: '月光银白',
    swatchHex: '#EAECEF',
    titleHex: '#f6f8fc',
    bodyHex: '#EAECEF',
    sigHex: '#d5dfef',
    glow: 'rgba(220, 230, 255, 0.68)',
    glowSoft: 'rgba(220, 230, 255, 0.28)',
    sparkHex: '#e4ecff',
  },
  {
    id: 'ice',
    name: '冰川浅蓝',
    swatchHex: '#E0F2FE',
    titleHex: '#eef8ff',
    bodyHex: '#E0F2FE',
    sigHex: '#bae6fd',
    glow: 'rgba(125, 211, 252, 0.72)',
    glowSoft: 'rgba(125, 211, 252, 0.3)',
    sparkHex: '#c8ecff',
  },
];

export function isValidLetterFontId(value: unknown): value is LetterFontId {
  return (
    value === 'handwriting' ||
    value === 'romantic' ||
    value === 'vintage' ||
    value === 'luxury' ||
    value === 'expressive'
  );
}

export function isValidLetterColorId(value: unknown): value is LetterColorId {
  return value === 'gold' || value === 'pink' || value === 'silver' || value === 'ice';
}

export function getLetterFontOption(id: LetterFontId): LetterFontOption {
  return LETTER_FONT_OPTIONS.find((item) => item.id === id) ?? LETTER_FONT_OPTIONS[0];
}

export function getLetterColorOption(id: LetterColorId): LetterColorOption {
  return LETTER_COLOR_OPTIONS.find((item) => item.id === id) ?? LETTER_COLOR_OPTIONS[0];
}

const loadedFontCss = new Map<string, Promise<void>>();

/**
 * Dynamically loads the self-hosted local stylesheet for a single chosen letter font style
 * (zero external CDN requests; recipients only download chunks for the selected style).
 */
export function ensureLetterFontLoaded(fontId: LetterFontId, baseUrl = '/'): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const href = `${normalizedBase}fonts/letter/${fontId}.css`;
  const existing = loadedFontCss.get(href);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const existingLink = document.head.querySelector<HTMLLinkElement>(
      `link[data-letter-font-css="${fontId}"]`
    );
    if (existingLink) {
      resolve();
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.letterFontCss = fontId;
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
    document.head.appendChild(link);
  });
  loadedFontCss.set(href, promise);
  return promise;
}
