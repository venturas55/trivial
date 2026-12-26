export const CATEGORIES = [
  { id: 'geography', label: 'Geografía', color: '#2e86de' },
  { id: 'history', label: 'Historia', color: '#f1b616' },
  { id: 'arts_and_literature', label: 'Arte y Literatura', color: '#9b59b6' },
  { id: 'science', label: 'Ciencia y Naturaleza', color: '#27ae60' },
  { id: 'sport_and_leisure', label: 'Deportes y Ocio', color: '#e67e22' },
  { id: 'entertainment', label: 'Entretenimiento', color: '#e84393' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as CategoryId[];

export const PLAYER_COLORS = [
  '#e63946',
  '#457b9d',
  '#2a9d8f',
  '#f4a261',
  '#8338ec',
  '#ff6b6b',
] as const;

export function categoryIndex(id: string): number {
  return CATEGORY_IDS.indexOf(id as CategoryId);
}

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function allCategoriesMask(count: number = CATEGORIES.length): number {
  return (1 << count) - 1;
}
