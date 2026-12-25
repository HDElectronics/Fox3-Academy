import { PerspectiveCamera, Scene, SRGBColorSpace, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { SCREEN_SAMPLES, ScreenBuffer } from './screenBuffer';

/** A renderer that only writes down what it is asked to do. */
function recorder(maxSamples = 8, fail = false) {
  const log: string[] = [];
  let target: unknown = null;
  const r = {
    capabilities: { maxSamples }, info: { autoReset: true },
    setRenderTarget(t: unknown) { target = t; log.push(t ? 'target' : 'canvas'); },
    getRenderTarget: () => target,
    render(scene: Scene) {
      if (fail) throw new Error('lost');
      log.push(`draw ${scene.name || 'copy'} to ${target ? 'target' : 'canvas'}${r.info.autoReset ? '' : ', counts kept'}`);
    },
  };
  return { r, log, renderer: r as unknown as WebGLRenderer };
}

describe('ScreenBuffer', () => {
  it('draws the scene into its own smoothed buffer, then copies it to the canvas', () => {
    const { log, renderer, r } = recorder();
    const b = new ScreenBuffer(renderer);
    const scene = new Scene(); scene.name = 'world';
    b.render(scene, new PerspectiveCamera());
    expect(log).toEqual(['target', 'draw world to target', 'canvas', 'draw copy to canvas, counts kept']);
    expect(r.info.autoReset).toBe(true);
    b.dispose();
  });

  it('has the size, smoothing, depth, stencil and colours of an antialiased canvas', () => {
    const b = new ScreenBuffer(recorder().renderer);
    b.setSize(1031, 448);
    expect([b.target.width, b.target.height, b.target.samples]).toEqual([1031, 448, SCREEN_SAMPLES]);
    expect(b.target.depthBuffer && b.target.stencilBuffer).toBe(true);
    expect(b.target.texture.colorSpace).toBe(SRGBColorSpace);
    expect(b.target.texture.internalFormat).toBe('RGBA8');
    expect((b.target as { isXRRenderTarget?: boolean }).isXRRenderTarget).toBe(true); // three.js: canvas tone mapping and colours
    b.setSize(0, 0);
    expect([b.target.width, b.target.height]).toEqual([1, 1]);
    b.dispose();
  });

  it('asks for no more samples than the graphics card has', () => {
    const b = new ScreenBuffer(recorder(2).renderer);
    expect(b.target.samples).toBe(2);
    b.dispose();
  });

  it('gives the canvas back when the scene fails to draw', () => {
    const { log, renderer } = recorder(8, true);
    const b = new ScreenBuffer(renderer);
    expect(() => b.render(new Scene(), new PerspectiveCamera())).toThrow('lost');
    expect(log).toEqual(['target', 'canvas']);
    b.dispose();
  });
});
