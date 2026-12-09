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

import { mergeTodos, type TodoItem } from '../src/state/todo';
describe('synchronisation du registre', () => {
  const item = (id: string, status: TodoItem['status'], updatedAt?: number): TodoItem => ({ id, title: id, group: 'plan', status, updatedAt });
  it('la modification la plus récente gagne, ordre local conservé', () => {
    const out = mergeTodos([item('a', 'todo', 0), item('b', 'done', 50)], [item('a', 'doing', 100), item('b', 'todo', 10), item('c', 'todo', 5)], []);
    expect(out.map((x) => `${x.id}:${x.status}`)).toEqual(['a:doing', 'b:done', 'c:todo']);
  });
  it('les retraits faits sur un appareil sont respectés partout', () => {
    expect(mergeTodos([item('a', 'todo', 0)], [item('a', 'doing', 100)], ['a'])).toEqual([]);
  });
  it('entrée ancienne sans date mais déjà avancée : prioritaire sur une entrée de départ', () => {
    expect(mergeTodos([item('a', 'todo', 0)], [item('a', 'done')], [])[0].status).toBe('done');
  });
});
