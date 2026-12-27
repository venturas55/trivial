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
      expect(path.slice(0, 2)).toEqual([43 + spoke * 2, 44 + spoke * 2]);
      path.slice(0, 5).forEach((position, index) => {
        positions.add(position);
        expect(boardTileAt(position).categoryId).toBe(CATEGORY_IDS[(spoke + index + 1) % CATEGORY_IDS.length]);
        expect(reachableMoves(position, 1).map((move) => move.position)).toContain(index ? path[index - 1] : entry);
      });
    });
    expect(positions.size).toBe(30);
  });

  it('tiene 42 casillas en el anillo y la central a continuación', () => {
    expect(RING_TILES).toBe(42);
    expect(CENTER_POSITION).toBe(42);
    expect(buildBoard()).toHaveLength(42);
  });

  it('coloca los quesitos solo donde desembocan los pasillos, uno por categoría', () => {
    const wedges = buildBoard().filter((tile) => tile.isWedge);
    expect(wedges.map((tile) => tile.index)).toEqual(SPOKE_ENTRY_POSITIONS);
    expect(wedges.map((tile) => tile.categoryId)).toEqual(CATEGORY_IDS);
  });

  it('reparte 12 casillas de vuelve a tirar y 4 de cada categoría, sin repetir contiguas', () => {
    const board = buildBoard();
    expect(board.filter((tile) => tile.isRollAgain)).toHaveLength(12);
    for (const id of CATEGORY_IDS) {
      const plain = board.filter((t) => !t.isWedge && !t.isRollAgain && t.categoryId === id);
      expect(plain).toHaveLength(4);
    }
    board.forEach((tile, index) => {
      const next = board[(index + 1) % board.length];
      expect(tile.isRollAgain ? 'roll' : tile.categoryId).not.toBe(
        next.isRollAgain ? 'roll' : next.categoryId,
      );
    });
  });

  it('todas las categorías activas (2 a 6) tienen al menos un quesito', () => {
    for (let n = 2; n <= 6; n += 1) {
      const ids = CATEGORY_IDS.slice(0, n);
      const wedges = buildBoard(ids).filter((tile) => tile.isWedge);
      expect(new Set(wedges.map((tile) => tile.categoryId)).size).toBe(n);
    }
  });

  it('desde la central un 6 lleva a los seis quesitos y un 1 a los seis pasillos', () => {
    const six = reachableMoves(CENTER_POSITION, 6).map((move) => move.position);
    expect(six.sort((a, b) => a - b)).toEqual(SPOKE_ENTRY_POSITIONS);
    const one = reachableMoves(CENTER_POSITION, 1);
    expect(one).toHaveLength(6);
    expect(one.every((move) => move.tile.isSpoke)).toBe(true);
  });

  it('avanza en el anillo con módulo y resuelve casillas', () => {
    expect(nextRingPosition(41, 1)).toBe(0);
    expect(nextRingPosition(40, 6)).toBe(4);
    expect(tileAt(42).categoryId).toBe(tileAt(0).categoryId);
  });

  it('gestiona máscaras de quesitos y fase final', () => {
    expect(countBits(63)).toBe(6);
    expect(firstSetBit(0b010110)).toBe(1);
    expect(hasWedge(0, 3)).toBe(false);
    expect(hasWedge(1 << 3, 3)).toBe(true);
  });

  it('ofrece destinos alternativos y radios alcanzables con el dado', () => {
    const options = reachableMoves(0, 1, CATEGORY_IDS);
    expect(options.map((option) => option.position)).toEqual(expect.arrayContaining([1, 41, 43]));
    expect(boardTileAt(43, CATEGORY_IDS).isSpoke).toBe(true);
    expect(boardTileAt(CENTER_POSITION, CATEGORY_IDS).isCenter).toBe(true);
  });
});
