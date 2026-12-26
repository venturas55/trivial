import { describe, expect, it } from 'vitest';
import {
  CENTER_POSITION,
  RING_TILES,
  SPOKE_ENTRY_POSITIONS,
  buildBoard,
  countBits,
  firstSetBit,
  hasWedge,
  nextRingPosition,
  reachableMoves,
  tileAt,
  boardTileAt,
} from '../src/modules/games/board.js';
import { CATEGORY_IDS } from '../src/modules/questions/categories.js';

describe('tablero circular', () => {
  it('conecta los seis accesos con la central en seis pasos', () => {
    const positions = new Set<number>();
    SPOKE_ENTRY_POSITIONS.forEach((entry, spoke) => {
      const path = reachableMoves(entry, 6).find((move) => move.position === CENTER_POSITION)!.path;
      expect(path.slice(0, 2)).toEqual([37 + spoke * 2, 38 + spoke * 2]);
      path.slice(0, 5).forEach((position, index) => {
        positions.add(position);
        expect(boardTileAt(position).categoryId).toBe(CATEGORY_IDS[(spoke + index) % CATEGORY_IDS.length]);
        expect(reachableMoves(position, 1).map((move) => move.position)).toContain(index ? path[index - 1] : entry);
      });
    });
    expect(positions.size).toBe(30);
  });

  it('tiene 36 casillas en el anillo y conserva la posición central', () => {
    expect(RING_TILES).toBe(36);
    expect(CENTER_POSITION).toBe(36);
    expect(buildBoard()).toHaveLength(36);
  });

  it('para 6 categorías reparte exactamente 3 casillas de quesito por categoría', () => {
    const board = buildBoard(CATEGORY_IDS);
    for (const id of CATEGORY_IDS) {
      const wedges = board.filter((t) => t.isWedge && t.categoryId === id);
      expect(wedges).toHaveLength(3);
      expect(wedges.every((w) => w.categoryIndex === CATEGORY_IDS.indexOf(id))).toBe(true);
    }
    expect(board[0].isWedge).toBe(false);
  });

  it('funciona con cualquier número de categorías activas (2 a 6)', () => {
    for (let n = 2; n <= 6; n += 1) {
      const ids = CATEGORY_IDS.slice(0, n);
      const board = buildBoard(ids);
      for (const id of ids) {
        expect(board.filter((t) => t.isWedge && t.categoryId === id)).toHaveLength(3);
      }
    }
  });

  it('avanza en el anillo con módulo y resuelve casillas', () => {
    expect(nextRingPosition(35, 1)).toBe(0);
    expect(nextRingPosition(34, 6)).toBe(4);
    expect(tileAt(36).categoryId).toBe(tileAt(0).categoryId);
  });

  it('gestiona máscaras de quesitos y fase final', () => {
    expect(countBits(63)).toBe(6);
    expect(firstSetBit(0b010110)).toBe(1);
    expect(hasWedge(0, 3)).toBe(false);
    expect(hasWedge(1 << 3, 3)).toBe(true);
  });

  it('ofrece destinos alternativos y radios alcanzables con el dado', () => {
    const options = reachableMoves(0, 1, CATEGORY_IDS);
    expect(options.map((option) => option.position)).toEqual(expect.arrayContaining([1, 35, 37]));
    expect(boardTileAt(37, CATEGORY_IDS).isSpoke).toBe(true);
    expect(boardTileAt(CENTER_POSITION, CATEGORY_IDS).isCenter).toBe(true);
  });
});
