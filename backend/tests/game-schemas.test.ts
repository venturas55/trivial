import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  CATEGORY_IDS,
  allCategoriesMask,
  categoryIndex,
  categoryLabel,
} from '../src/modules/questions/categories.js';
import {
  gameActionSchema,
  gameConfigSchema,
} from '../src/modules/games/service.js';

describe('categorías canónicas', () => {
  it('define exactamente 6 categorías con colores y etiquetas', () => {
    expect(CATEGORIES).toHaveLength(6);
    expect(new Set(CATEGORY_IDS).size).toBe(6);
    for (const c of CATEGORIES) {
      expect(c.label.length).toBeGreaterThan(0);
      expect(c.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('calcula máscaras de quesitos y resuelve índices', () => {
    expect(allCategoriesMask(6)).toBe(63);
    expect(allCategoriesMask(2)).toBe(3);
    expect(categoryIndex('geography')).toBe(0);
    expect(categoryLabel('science')).toBe('Ciencia y Naturaleza');
  });
});

describe('validación de configuración de partida', () => {
  it('aplica valores por defecto', () => {
    const config = gameConfigSchema.parse({});
    expect(config.turnTimeSec).toBe(25);
    expect(config.difficulty).toBe('RANDOM');
    expect(config.provider).toBe('THE_TRIVIA_API');
    expect(config.maxPlayers).toBe(6);
    expect(config.categories).toEqual([...CATEGORY_IDS]);
  });

  it('rechaza categorías inválidas y menos de dos categorías', () => {
    expect(() => gameConfigSchema.parse({ categories: ['desconocida', 'history'] })).toThrow();
    expect(() => gameConfigSchema.parse({ categories: ['history'] })).toThrow();
    expect(() => gameConfigSchema.parse({ maxPlayers: 7 })).toThrow();
    expect(() => gameConfigSchema.parse({ turnTimeSec: 5 })).toThrow();
  });

  it('acepta una configuración personalizada válida', () => {
    const config = gameConfigSchema.parse({
      turnTimeSec: 45,
      difficulty: 'HARD',
      provider: 'OPENTDB',
      maxPlayers: 4,
      categories: ['history', 'geography', 'science'],
    });
    expect(config.categories).toHaveLength(3);
    expect(config.targetWedges).toBeUndefined(); // se deriva de categories.length
  });
});

describe('acciones del anfitrión', () => {
  it('acepta start, pause, resume y finish', () => {
    for (const action of ['start', 'pause', 'resume', 'finish']) {
      expect(gameActionSchema.parse({ action }).action).toBe(action);
    }
    expect(() => gameActionSchema.parse({ action: 'delete' })).toThrow();
  });
});
