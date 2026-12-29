import { DirectionalLight, PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { AssetVisual, exteriors } from './assets';
import { SunShadow } from './sunShadow';

/** No browser or loader: a ten metre exterior with the same scale dependency as the loaded mesh. */
class Exterior extends AssetVisual {
  override get ready(): boolean { return true; }
  override worldRadius(): number { return 5 * this.matrixWorld.getMaxScaleOnAxis(); }
}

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
