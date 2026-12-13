export const WORLDS = [
  { id: 'duet', label: '玻璃球特写', hint: '在枝头收藏星河' },
  { id: 'lake', label: '冰湖极光', hint: '在湖面看烟花' },
  { id: 'hearth', label: '炉火木屋', hint: '在壁炉旁读信' },
] as const;
export type World = (typeof WORLDS)[number]['id'];
export const DEFAULT_WORLD: World = 'duet';
export function isWorld(value: unknown): value is World {
  return WORLDS.some(({ id }) => id === value);
}
