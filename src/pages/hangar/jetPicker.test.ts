import { describe, expect, it } from 'vitest';
import { AIRCRAFT_ORDER } from '../../data/aircraft';
import { SOURCES } from '../../data';
import { jetGroups, jetLine } from './jetPicker';
import { SILHOUETTES } from './silhouettes';

describe('pick your jet', () => {
  it('shows every jet once, with an outline', () => {
    const shown = jetGroups().flatMap(g => g.jets);
    expect([...shown].sort()).toEqual([...AIRCRAFT_ORDER].sort());
    for (const id of AIRCRAFT_ORDER) expect(SILHOUETTES[id].d, id).toMatch(/^M[\d.]+ [\d.]+L.+Z$/);
  });
  it('says what sets a jet apart', () => {
    expect(jetLine('fa18c')).toBe('10 lessons · carrier · HARM & SEAD, ATFLIR, JDAM');
    expect(jetLine('f16c')).toBe('7 lessons');
    expect(jetLine('su33')).toBe('7 lessons · carrier');
    expect(jetLine('su25t')).toBe('2 lessons · Shkval & Vikhr, CAS & JTAC');
  });
  it('has a source for the free Su-25T', () => {
    expect(SOURCES.some(s => s.url.includes('store.steampowered.com/app/223750'))).toBe(true);
  });
});
