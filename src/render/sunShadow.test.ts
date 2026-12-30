import { DirectionalLight, PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { AssetVisual, exteriors } from './assets';
import { SunShadow } from './sunShadow';

/** No browser or loader: a ten metre exterior with the same scale dependency as the loaded mesh. */
class Exterior extends AssetVisual {
  override get ready(): boolean { return true; }
  override worldRadius(): number { return 5 * this.matrixWorld.getMaxScaleOnAxis(); }
}

it('softens the last shadow before culling without a second-frame jump', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(90), sun = new DirectionalLight();
  const jet = new Exterior('fa18c'), direction = new Vector3(1,1,1).normalize();
  jet.scale.setScalar(.001); scene.add(jet); exteriors.add(jet);
  const shadows = new SunShadow(sun, 'high');
  const intensity = (distance: number) => {
    jet.position.z = -distance;
    shadows.update(scene, camera, direction);
    return sun.shadow.intensity;
  };
  try {
    expect(intensity(.2)).toBe(1);
    const middle = intensity(.35);
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(1);
    expect(intensity(.5)).toBe(0);
    expect(intensity(.35)).toBe(middle);
    expect(intensity(.35)).toBe(middle);
  } finally { jet.dispose(); sun.dispose(); }
});

it('frames the real exterior at its first displayed size, ignoring the flattened copy on the ground', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(), sun = new DirectionalLight();
  const jet = new Exterior('fa18c'), projected = new Exterior('fa18c');
  jet.position.set(.03, .01, -.06); jet.scale.setScalar(.001);
  projected.position.set(0, 0, -.01); projected.scale.set(.001, 1e-8, .001);
  scene.add(jet, projected); exteriors.add(jet); exteriors.add(projected);
  const shadows = new SunShadow(sun, 'high'), direction = new Vector3(1, 1, 1).normalize();
  try {
    shadows.update(scene, camera, direction);
    expect(sun.target.position).toEqual(jet.position);
    expect(sun.shadow.camera.right).toBeGreaterThan(.005);
    expect(sun.shadow.camera.right).toBeLessThan(.01);
    jet.visible = false;
    shadows.update(scene, camera, direction);
    expect(sun.shadow.intensity).toBe(0);
  } finally { jet.dispose(); projected.dispose(); sun.dispose(); }
});
