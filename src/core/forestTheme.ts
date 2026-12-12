export const FOREST_THEMES = [
  { id: 'moonlit-clearing', label: '3D 环绕雪村小路', hint: '可 360° 自由旋转' },
  { id: 'woodland-cabin', label: '3D 电影雪村', hint: '暖窗山谷 · 电影镜头' },
] as const;

export type ForestTheme = (typeof FOREST_THEMES)[number]['id'];
export const DEFAULT_FOREST_THEME: ForestTheme = FOREST_THEMES[0].id;

export function isForestTheme(value: unknown): value is ForestTheme {
  return FOREST_THEMES.some((theme) => theme.id === value);
}
