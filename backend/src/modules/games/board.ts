import { CATEGORIES, CATEGORY_IDS } from '../questions/categories.js';

/**
 * Tablero clásico: anillo 0..41, casilla central 42 y seis pasillos de cinco casillas (43..72).
 * El anillo son seis tramos de siete casillas; el primero de cada tramo está donde
 * desemboca un pasillo y es la casilla de quesito. frontend/src/board.ts replica esta regla.
 */
export const SPOKE_COUNT = 6;
export const SPOKE_LENGTH = 5;
export const SECTION_LENGTH = 7;
export const RING_TILES = SPOKE_COUNT * SECTION_LENGTH;
export const CENTER_POSITION = RING_TILES;
export const SPOKE_BASE = CENTER_POSITION + 1;
export const SPOKE_END = SPOKE_BASE + SPOKE_COUNT * SPOKE_LENGTH;
export const SPOKE_ENTRY_POSITIONS = Array.from(
  { length: SPOKE_COUNT },
  (_, spoke) => spoke * SECTION_LENGTH,
);

/**
 * Categoría de cada casilla del tramo, contando desde la del pasillo; null = vuelve a tirar.
 * Con seis categorías, cada una aparece una vez como quesito y cuatro en el resto del anillo,
 * y nunca hay dos casillas contiguas iguales.
 */
const SECTION_PATTERN = [0, 3, null, 5, 4, null, 2] as const;

export type BoardTile = {
  index: number;
  /** -1 en las casillas sin categoría (central y vuelve a tirar). */
  categoryIndex: number;
  categoryId: string;
  isWedge: boolean;
  isRollAgain: boolean;
  isSpoke?: boolean;
  isCenter?: boolean;
};

export function buildBoard(categoryIds: string[] = [...CATEGORY_IDS]): BoardTile[] {
  return Array.from({ length: RING_TILES }, (_, index) => {
    const section = Math.floor(index / SECTION_LENGTH);
    const step = SECTION_PATTERN[index % SECTION_LENGTH];
    const categoryIndex = step === null ? -1 : (section + step) % categoryIds.length;
    return {
      index,
      categoryIndex,
      categoryId: categoryIds[Math.max(0, categoryIndex)],
      isWedge: step === 0,
      isRollAgain: step === null,
    };
  });
}

export type MoveOption = {
  position: number;
  path: number[];
  tile: BoardTile;
};

export function spokePosition(spoke: number, distance: number): number {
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
      isCenter: true,
    };
  }
  const spoke = spokeFromPosition(position);
  if (spoke) {
    const categoryIndex = (spoke.spoke + spoke.distance) % categoryIds.length;
    return {
      index: position,
      categoryIndex,
      categoryId: categoryIds[categoryIndex],
      isWedge: false,
      isRollAgain: false,
      isSpoke: true,
    };
  }
  return tileAt(position, categoryIds);
}

function neighbors(position: number): number[] {
  if (position === CENTER_POSITION) {
    return Array.from({ length: SPOKE_COUNT }, (_, spoke) => spokePosition(spoke, SPOKE_LENGTH));
  }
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
      // La central se alcanza con tirada exacta: solo se sale de ella al empezar a mover.
      if (path.length > 1 && path[path.length - 1] === CENTER_POSITION) continue;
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
