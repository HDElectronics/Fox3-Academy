import { Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Stage } from '../stage';
import { createEffectUniforms } from '../shared';
import { setGraphicsChoice } from '../graphics';
import { burst, effectsFor } from './index';
import { shows } from '../picture';
import { RibbonGeometry } from '../ribbon';

it('holds the full smoke trail on pause, even when the stored time rounds up', () => {
  const trail = new RibbonGeometry(16, .1);
  try {
    for (const t of [119, 120, 120.2, 120.4]) trail.track(t, 0, 0, t, 1);
    const count = trail.geometry.drawRange.count;
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) trail.track(120.4, 0, 0, 120.4, 1);
    expect(trail.geometry.drawRange.count).toBe(count);
    trail.track(0, 0, 0, 0, 1);
    expect(trail.geometry.drawRange.count).toBe(0);
  } finally { trail.dispose(); }
});

function scene() {
  const effects = new Scene(), camera = new PerspectiveCamera(45,1,.001,100);
  const off = vi.fn();
  let draw!: () => void;
  const stage = {
    effects, camera, fx: createEffectUniforms(), track: vi.fn(),
    onFrame(fn: () => void) { draw = fn; return off; }, pxPerUnit: (km: number) => 800/km,
  } as unknown as Stage;
  const fx = effectsFor(stage);
  const volumes = () => effects.children[0].children.filter(o => o instanceof Mesh && o.visible && o.material.uniforms.hit);
  return { stage, fx, effects, off, draw, volumes };
}

describe('stage effects', () => {
  it('spends the three close slots on visible bursts, retaining a cheap 40 km cue', () => {
    const { fx, effects, draw, volumes } = scene();
    try {
      fx.show(burst('air',new Vector3(0,0,112),0),.6); // closer, behind the eye
      for (let i=0; i<4; i++) fx.show(burst('bomb',new Vector3(0,0,-140-i*20),0),.6);
      draw();
      expect(volumes()).toHaveLength(3);
      expect(volumes().every(o => o.position.z<0)).toBe(true);
      fx.show(burst('air',new Vector3(0,0,-40000),0),.6);
      draw();
      expect(volumes()).toHaveLength(0);
      expect(fx.cloud.geometry.instanceCount).toBeGreaterThan(0);
      draw();
      expect(shows(effects)).toBe(false);
    } finally { fx.dispose(); }
  });

  it('produces the same billows after rewinding, pausing or redrawing a crowded frame', () => {
    const { fx, draw } = scene();
    const e = burst('air',new Vector3(100,1500,-4000),3);
    const sample = (t: number) => {
      fx.show(e,t);
      draw();
      const g = fx.cloud.geometry;
      return ['centre','style'].flatMap(k => Array.from(g.getAttribute(k).array.slice(0,4*g.instanceCount)));
    };
    try {
      const before = sample(3.75);
      expect(before.length).toBeGreaterThan(0);
      expect(sample(3.75)).toEqual(before);
      expect(sample(4.8)).not.toEqual(before);
      expect(sample(2)).toEqual([]);
      expect(sample(3.75)).toEqual(before);
    } finally { fx.dispose(); }
  });

  it('changes quality on an existing Stage and releases shared resources when disposed', () => {
    const { stage, fx, off, effects, draw, volumes } = scene();
    const dispose = vi.spyOn(fx.uniforms.eddy.value,'dispose');
    try {
      expect(effectsFor(stage)).toBe(fx);
      setGraphicsChoice('low');
      for (let i=0; i<80; i++) fx.show(burst('bomb',new Vector3(i,0,-180),0),.6);
      draw();
      expect(volumes()).toHaveLength(0);
      expect(fx.cloud.geometry.instanceCount).toBeLessThanOrEqual(512);
      setGraphicsChoice('high');
      fx.show(burst('bomb',new Vector3(0,0,-180),0),.6);
      draw(); expect(volumes()).toHaveLength(1);
    } finally { fx.dispose(); setGraphicsChoice('auto'); }
    expect(off).toHaveBeenCalledOnce();
    expect(effects.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledOnce();
  });
});
