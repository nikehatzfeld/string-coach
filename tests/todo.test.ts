import { describe, expect, it } from 'vitest';
import { TODO_SEED } from '../src/state/todo';
import { LIBRARY } from '../src/songs/library';

describe('registre À faire', () => {
  it('chaque morceau de la bibliothèque existe', () => {
    for (const t of TODO_SEED) if (t.songId) expect(LIBRARY.some((s) => s.id === t.songId), t.songId).toBe(true);
  });
  it('6 morceaux au programme, ids uniques', () => {
    expect(TODO_SEED.filter((t) => t.group === 'plan')).toHaveLength(6);
    expect(new Set(TODO_SEED.map((t) => t.id)).size).toBe(TODO_SEED.length);
  });
});
