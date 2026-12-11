import { describe, expect, it } from 'vitest';
import { LESSONS, LESSON_MODULES, nextLesson } from '../src/academy/lessons';
import { VIOLIN_PATH } from '../src/academy/curriculum';
import { LIBRARY } from '../src/songs/library';
import { mergeAcademy, emptyAcademy } from '../src/academy/coach';

describe('leçons violon', () => {
  it('ids uniques, chaque module a des leçons', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const m of LESSON_MODULES) expect(LESSONS.some((l) => l.module === m.id), m.id).toBe(true);
  });
  it('les exercices et morceaux liés existent', () => {
    for (const l of LESSONS) {
      for (const t of l.exercises ?? []) expect(VIOLIN_PATH.some((e) => e.title === t), `${l.id} → ${t}`).toBe(true);
      for (const id of l.pieces ?? []) expect(LIBRARY.some((s) => s.id === id), `${l.id} → ${id}`).toBe(true);
    }
  });
  it('les réponses des quiz sont valides', () => {
    for (const l of LESSONS) for (const q of l.quiz ?? []) expect(q.answer).toBeLessThan(q.options.length);
  });
  it('leçon conseillée : première non faite au palier', () => {
    expect(nextLesson([], 1)?.id).toBe('posture');
    expect(nextLesson(['posture'], 1)?.id).toBe('relax');
    expect(nextLesson(LESSONS.map((l) => l.id), 12)).toBeUndefined();
  });
  it('synchronisation : union des leçons faites', () => {
    const a = { ...emptyAcademy(), lessons: ['posture'], updatedAt: 1 };
    const b = { ...emptyAcademy(), lessons: ['bow-hold'], updatedAt: 2 };
    expect(mergeAcademy(a, b)!.lessons!.sort()).toEqual(['bow-hold', 'posture']);
  });
});
