import { describe, expect, it } from 'vitest';
import { LaserDeliverySession } from './delivery';
import { lgbHudView, lgbStoresView } from './views';

describe('ATFLIR lessons on the shared Hornet displays', () => {
  it('puts CODE at PB1 and the bomb code under the bomb (ED guide p. 322)', () => {
    const d = new LaserDeliverySession('delivery');
    expect(lgbStoresView(d).legends.map(l => [l.pb, l.text])).toEqual([[6, '82LG'], [5, 'MODE'], [4, 'MFUZ'], [3, 'EFUZ'], [1, 'CODE']]);
    expect(lgbStoresView(d).store).toMatchObject({ label: '82LG', code: 'XXXX' });
    d.setBombCode('1688');
    expect(lgbStoresView(d).store?.code).toBe('1688');
    d.phase = 'flight';
    expect(lgbStoresView(d).store).toBeNull();
    expect(lgbStoresView(null)).toMatchObject({ legends: [], store: null });
  });
  it('brings the release cue down the steering line during the approach only', () => {
    const d = new LaserDeliverySession('delivery');
    expect(lgbHudView(d, false).asl).toBeNull();
    expect(lgbHudView(d, true).asl).toEqual({ xDeg: 0, releaseCue: null });
    d.masterArm = true; d.setBombCode('1688');
    d.startRun();
    const early = lgbHudView(d, true);
    d.step(6, { onTarget: true });
    const late = lgbHudView(d, true);
    expect(early.asl!.releaseCue!).toBeCloseTo(0);
    expect(late.asl!.releaseCue!).toBeCloseTo(0.75);
    expect(late.block).toEqual(['REL 2', 'AUTO', '82LG']);
    expect(late.steer).toMatchObject({ name: 'TGT', tgt: true });
  });
});
