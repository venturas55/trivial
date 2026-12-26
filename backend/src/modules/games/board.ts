import { CATEGORIES, CATEGORY_IDS } from '../questions/categories.js';

/** Posiciones 0..35 forman el anillo; después hay 6 radios de 5 casillas y la central. */
export const RING_TILES = 36;
export const SPOKE_COUNT = 6;
export const SPOKE_LENGTH = 5;
export const CENTER_POSITION = RING_TILES;
export const SPOKE_BASE = CENTER_POSITION + 1;
export const SPOKE_END = SPOKE_BASE + SPOKE_COUNT * SPOKE_LENGTH;
const BAND_SIZE = 12;
export const SPOKE_ENTRY_POSITIONS = [0, 6, 12, 18, 24, 30];

export type BoardTile = {
  index: number;
  categoryIndex: number;
  categoryId: string;
  isWedge: boolean;
  isRollAgain: boolean;
  band: number;
  isSpoke?: boolean;
  isCenter?: boolean;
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
      isRollAgain: index % 6 === 3,
      band,
    });
  }

  return tiles;
}

export type MoveOption = {
  position: number;
  path: number[];
  tile: BoardTile;
};

export function spokePosition(spoke: number, distance: number): number {
  // Preserve the first two saved positions of each spoke (37..48).
  if (distance <= 2) return SPOKE_BASE + spoke * 2 + distance - 1;
  return SPOKE_BASE + 2 * SPOKE_COUNT + (distance - 3) * SPOKE_COUNT + spoke;
}

function spokeFromPosition(position: number): { spoke: number; distance: number } | null {
  if (position < SPOKE_BASE || position >= SPOKE_END) return null;
  const offset = position - SPOKE_BASE;
  if (offset < 2 * SPOKE_COUNT) {
    return { spoke: Math.floor(offset / 2), distance: offset % 2 + 1 };
  }
  return { spoke: offset % SPOKE_COUNT, distance: Math.floor(offset / SPOKE_COUNT) + 1 };
}

export function boardTileAt(position: number, categoryIds: string[] = [...CATEGORY_IDS]): BoardTile {
  if (position === CENTER_POSITION) {
    return {
      index: position,
      categoryIndex: -1,
      categoryId: categoryIds[0],
      isWedge: false,
      isRollAgain: false,
      band: -1,
      isCenter: true,
    };
  }
  const spoke = spokeFromPosition(position);
  if (spoke) {
    const categoryIndex = (spoke.spoke + spoke.distance - 1) % categoryIds.length;
    return {
      index: position,
      categoryIndex,
      categoryId: categoryIds[categoryIndex],
      isWedge: false,
      isRollAgain: false,
      band: -1,
      isSpoke: true,
    };
  }
  return tileAt(position, categoryIds);
}

function neighbors(position: number): number[] {
  if (position === CENTER_POSITION) return [];
  const spoke = spokeFromPosition(position);
  if (spoke) {
    if (spoke.distance < SPOKE_LENGTH) {
      return [
        spokePosition(spoke.spoke, spoke.distance + 1),
        spoke.distance === 1
          ? SPOKE_ENTRY_POSITIONS[spoke.spoke]
          : spokePosition(spoke.spoke, spoke.distance - 1),
      ];
    }
    return [CENTER_POSITION, spokePosition(spoke.spoke, spoke.distance - 1)];
  }
  const result = [
    nextRingPosition(position, 1),
    nextRingPosition(position, -1),
  ];
  const spokeIndex = SPOKE_ENTRY_POSITIONS.indexOf(position);
  if (spokeIndex >= 0) result.push(spokePosition(spokeIndex, 1));
  return result;
}

/** Devuelve destinos alcanzables con el dado, evitando deshacer el último paso. */
export function reachableMoves(
  position: number,
  steps: number,
  categoryIds: string[] = [...CATEGORY_IDS],
): MoveOption[] {
  type Path = number[];
  let paths: Path[] = [[position]];
  for (let step = 0; step < steps; step += 1) {
    const nextPaths: Path[] = [];
    for (const path of paths) {
      for (const next of neighbors(path[path.length - 1])) {
        if (path.length > 1 && next === path[path.length - 2]) continue;
        nextPaths.push([...path, next]);
      }
    }
    paths = nextPaths;
  }
  const unique = new Map<number, Path>();
  for (const path of paths) {
    const destination = path[path.length - 1];
    if (!unique.has(destination)) unique.set(destination, path);
  }
  return [...unique.entries()].map(([destination, path]) => ({
    position: destination,
    path: path.slice(1),
    tile: boardTileAt(destination, categoryIds),
  }));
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
