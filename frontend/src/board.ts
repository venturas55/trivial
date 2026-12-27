/**
 * Distribución clásica del tablero. Debe coincidir con backend/src/modules/games/board.ts:
 * anillo 0..41, central 42 y seis pasillos de cinco casillas (43..72).
 */
export const SECTIONS = 6;
export const SECTION_LENGTH = 7;
export const RING_TILES = SECTIONS * SECTION_LENGTH;
export const CENTER_POSITION = RING_TILES;
export const SPOKE_BASE = CENTER_POSITION + 1;
export const SPOKE_LENGTH = 5;

/** Categoría de cada casilla del tramo, contando desde la del pasillo; null = vuelve a tirar. */
const SECTION_PATTERN = [0, 3, null, 5, 4, null, 2] as const;

export type TileInfo = {
  kind: 'category' | 'wedge' | 'roll' | 'center';
  /** Índice en las categorías activas; -1 si la casilla no tiene categoría. */
  categoryIndex: number;
};

export function spokePosition(spoke: number, index: number): number {
  return SPOKE_BASE + (index < 2 ? spoke * 2 + index : index * SECTIONS + spoke);
}

export function tileInfo(position: number, categoryCount: number): TileInfo {
  if (position === CENTER_POSITION) return { kind: 'center', categoryIndex: -1 };
  if (position >= SPOKE_BASE) {
    const offset = position - SPOKE_BASE;
    const inner = offset >= 2 * SECTIONS;
    const spoke = inner ? offset % SECTIONS : Math.floor(offset / 2);
    const index = inner ? Math.floor(offset / SECTIONS) : offset % 2;
    return { kind: 'category', categoryIndex: (spoke + index + 1) % categoryCount };
  }
  const section = Math.floor(position / SECTION_LENGTH);
  const step = SECTION_PATTERN[position % SECTION_LENGTH];
  if (step === null) return { kind: 'roll', categoryIndex: -1 };
  return { kind: step === 0 ? 'wedge' : 'category', categoryIndex: (section + step) % categoryCount };
}

/** Nombre de la casilla para listas y descripciones: el tablero no muestra números. */
export function tileName(position: number, categories: Array<{ label: string }>): string {
  const { kind, categoryIndex } = tileInfo(position, categories.length);
  if (kind === 'center') return 'Casilla central';
  if (kind === 'roll') return 'Vuelve a tirar';
  const label = categories[categoryIndex].label;
  return kind === 'wedge' ? `Quesito de ${label}` : label;
}

/** Letra que identifica cada destino en el tablero y en la lista. */
export function destinationLetter(index: number): string {
  return String.fromCharCode(65 + index);
}
