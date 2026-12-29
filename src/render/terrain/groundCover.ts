/** Small-scale ground cover around parked vehicles. Positions are fixed in metres,
 * so orbiting or pausing cannot move a stone. Keep the hull footprint clear. */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3, type Scene } from 'three';
import { exteriors, type AssetVisual } from '../assets';
import { heightAt, terrainRandom, type HeightField } from './heightmap';
import type { GraphicsLevel } from '../graphics';

const vehicles = /^(tank|truck|apc|aaa|sam-site|sa\d+(-[a-z]+)?)$/;
const eye = new Vector3();

export function groundCover(origin: Vector3, field: HeightField | undefined, low: boolean): BufferGeometry {
  const random = terrainRandom(7309 + Math.round(origin.x * 71 + origin.z * 29));
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let i = 0; i < (low ? 420 : 1850); i++) {
    const theta = random() * 2 * Math.PI, r = 2.4 + random() ** 1.5 * 37;
    const x = Math.cos(theta) * r, z = Math.sin(theta) * r;
    if (r < 4.8 && Math.abs(x) < 2.3) continue;
    const y = field ? heightAt(field, origin.x + x, origin.z + z) : 0;
    const size = (.018 + random() ** 2 * .118) * (1 + r * .014);
    const tint = .47 + random() * .74;
    if (random() < .47) {
      const n = vertices.length / 3;
      vertices.push(x, y + size * .71, z);
      colors.push(.34 * tint, .241 * tint, .16 * tint);
      for (let j = 0; j < 5; j++) {
        const a = theta + j * 1.257;
        vertices.push(x + size * Math.cos(a), y - .008, z + size * Math.sin(a));
        colors.push(.091, .062, .042);
        indices.push(n, n + (j + 1) % 5 + 1, n + j + 1);
      }
    } else {
      for (let k = 0; k < (low ? 6 : 15); k++) {
        const n = vertices.length / 3, a = random() * 6.28, f = random();
        const px = x + size * Math.sin(a) * f, pz = z + size * Math.cos(a) * f;
        const dx = size * .105 * Math.cos(a), dz = -size * .105 * Math.sin(a);
        vertices.push(px - dx, y - .005, pz - dz, px + dx, y - .005, pz + dz,
          px + size * (.4 + f * Math.sin(a)), y + size * (1.96 - f * .8) * (.44 + random()), pz + size * f * Math.cos(a));
        colors.push(.064, .051, .025, .066, .058, .028, .499 * tint, .394 * tint, .129 * tint);
        indices.push(n, n + 1, n + 2);
      }
    }
  }
  const g = new BufferGeometry(); g.setIndex(indices);
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** TerrainMesh registers only its own field. Stages without terrain use a horizontal plane at sea level. */
export const relief = new WeakMap<object, HeightField>();

export class GroundCover {
  private readonly material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  private readonly patches = new Map<AssetVisual, Mesh>();

  constructor() {
    this.material.onBeforeCompile = shader => {
      // Sink the blades into their own terrain surface before the patch is
      // culled. Use the centre distance so every blade in a patch agrees.
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float rangeM = length(modelViewMatrix[3].xyz) / length(modelMatrix[0].xyz);
        transformed.y -= smoothstep(72., 114., rangeM) * .8;
      `);
    };
  }

  update(scene: Scene, camera: Vector3, metre: number, level: GraphicsLevel, field?: HeightField): void {
    for (const [v, mesh] of this.patches) {
      if (exteriors.has(v) && v.getWorldPosition(eye).distanceTo(camera) < metre * 145) continue;
      mesh.removeFromParent(); mesh.geometry.dispose(); this.patches.delete(v);
    }
    if (camera.y > (130 + (field?.maxReliefM ?? 0)) * metre) return;
    for (const v of exteriors) {
      if (!vehicles.test(v.assetId) || this.patches.has(v)) continue;
      let parent = v.parent;
      while (parent && parent !== scene && parent.visible) parent = parent.parent;
      if (!v.visible || parent !== scene || v.getWorldPosition(eye).distanceTo(camera) > 115 * metre) continue;
      eye.divideScalar(metre);
      // Only real-size vehicles on the ground, never enlarged tactical icons.
      if (v.worldRadius() > 15 * metre || Math.abs(eye.y - (field ? heightAt(field, eye.x, eye.z) : 0)) > 4) continue;
      const geometry = groundCover(eye, field, level === 'low');
      geometry.translate(0, -eye.y, 0);
      const mesh = new Mesh(geometry, this.material);
      mesh.position.copy(eye).multiplyScalar(metre); mesh.scale.setScalar(metre);
      mesh.receiveShadow = true; this.patches.set(v, mesh); scene.add(mesh);
    }
  }

  dispose(): void {
    for (const m of this.patches.values()) { m.removeFromParent(); m.geometry.dispose(); }
    this.patches.clear(); this.material.dispose();
  }
}
