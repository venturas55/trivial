import { CATEGORIES, CATEGORY_IDS } from '../questions/categories.js';

/** Posiciones 0..35 forman el anillo; 36 es la casilla central. */
export const RING_TILES = 36;
export const CENTER_POSITION = RING_TILES;
const BAND_SIZE = 12;

export type BoardTile = {
  index: number;
  categoryIndex: number;
  categoryId: string;
  isWedge: boolean;
  band: number;
};

/**
 * Tablero circular de 36 casillas dividido en 3 bandas de 12.
 * En cada banda aparecen todas las categorías activas y exactamente una
 * casilla de quesito por categoría (3 quesitos por categoría en total).
 * La casilla 0 (salida) nunca es de quesito.
 */
export function buildBoard(categoryIds: string[] = [...CATEGORY_IDS]): BoardTile[] {
  const n = Math.max(2, Math.min(CATEGORIES.length, categoryIds.length));
  const tiles: BoardTile[] = [];

  for (let index = 0; index < RING_TILES; index += 1) {
    const band = Math.floor(index / BAND_SIZE);
    const offset = index % BAND_SIZE;
    const categoryIndex = (index + band) % n;
    const isWedge = offset >= 4 && offset < 4 + n;
    tiles.push({
      index,
      categoryIndex,
      categoryId: categoryIds[categoryIndex],
      isWedge,
      band,
    });
  }

  return tiles;
}

export function tileAt(position: number, categoryIds?: string[]): BoardTile {
  const board = buildBoard(categoryIds);
  return board[((position % RING_TILES) + RING_TILES) % RING_TILES];
}

export function nextRingPosition(position: number, steps: number): number {
  return (((position % RING_TILES) + steps) % RING_TILES + RING_TILES) % RING_TILES;
}

export function wedgeMaskForCategory(categoryIndex: number): number {
  return 1 << categoryIndex;
}

export function hasWedge(mask: number, categoryIndex: number): boolean {
  return (mask & wedgeMaskForCategory(categoryIndex)) !== 0;
}

export function countBits(mask: number): number {
  let count = 0;
  let value = mask;
  while (value > 0) {
    count += value & 1;
    value >>= 1;
  }
  return count;
}

export function firstSetBit(mask: number): number {
  for (let i = 0; i < CATEGORIES.length; i += 1) {
    if ((mask & (1 << i)) !== 0) return i;
  }
  return -1;
}

export { CATEGORY_IDS };
