import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { terrainRandom } from './heightmap';

const size = 1024;

/** A square kilometre of smallholdings, tiled under the much larger valley map.
 * One texel per metre. Store brightness, crop tint and leafy cover separately so
 * the same grain can shade fields, woods and cleared areas. Alpha holds tussocks
 * sampled at a second, finer scale. Mipmaps integrate all four over distant pixels. */
function paint(): Uint8Array {
  const mask = size - 1, random = terrainRandom(7259);
  const data = new Uint8ClampedArray(size * size * 4);
  const at = (x: number, z: number) => ((x & mask) + (z & mask) * size) * 4;
  for (let i = 0; i < data.length; i += 4) {
    data[i + 2] = 71 + random() * 80;
    data[i + 3] = 94 + random() * 74;
  }

  // Unequal parcels with parallel rows, pairs of wheel marks and uncut headlands.
  // Some margins carry a dirt track or a broken hedge with a short shadow.
  const cuts = (span: number) => {
    const result = [0];
    let x = 0;
    while (size - x > span * 1.6) result.push(x += Math.floor(span * (.55 + random() * .8)));
    result.push(size);
    return result;
  };
  const rows = cuts(166);
  for (let k = 1; k < rows.length; k++) {
    const cols = cuts(207), z0 = rows[k - 1], z1 = rows[k];
    const lane = random() < .38, bank = random() < .48;
    for (let j = 1; j < cols.length; j++) {
      const x0 = cols[j - 1], x1 = cols[j];
      const cross = random() < .43, warm = random(), light = 100 + random() * 46 + warm * 12;
      const hedge = random() < .45, path = random() < .16;
      const pitch = 4.5 + random() * 3.5, row = new Float32Array(Math.max(x1-x0, z1-z0));
      const strength = random() < .2 ? 3 : 10 + random() * 12;
      for (let i = 0; i < row.length; i++) {
        const r = i % 34;
        row[i] = Math.sin(i * 2 * Math.PI / pitch) * strength + (r === 8 || r === 11 ? -23 : 0);
      }
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const i = at(x,z), a = x-x0, b = z-z0;
        const edge = Math.min(a, b, x1-x, z1-z);
        const road = Math.min(path ? a : 99, lane ? b : 99);
        const border = Math.min(hedge ? x1-x : 99, bank ? z1-z : 99);
        const tuft = data[i+3] - 128;
        let value = light + (edge < 6 ? -7 : row[cross ? a : b]) + tuft * .7;
        let tint = warm * 136 + 56;
        if (road < 6) {
          value = (road === 1 || road === 4 ? 192 : 146) + tuft * .53;
          tint = 196;
        } else if (border < 5 + tuft * .045 && edge > 0) {
          value = (border <= 2 ? 47 : 81) + tuft;
          tint = 24;
        } else if (edge < 2) value *= .72;
        data[i] = value; data[i+1] = tint;
      }
    }
  }

  // Rounded crowns with dark gaps and lighter tips. Small clumps of dry grass
  // carry the same pattern of bright tops and shadowed roots in the fine layer.
  for (let k = 0; k < 56000; k++) {
    const x = Math.floor(random()*size), z = Math.floor(random()*size);
    const r = 2 + Math.floor(random()*4), tip = 140 + random()*95;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const f = (a*a+b*b)/(r*r);
      if (f > 1) continue;
      const i = at(x+a,z+b);
      data[i+2] = tip - 83*f + (a+b)*8 + (random()-.5)*68;
      if (k < 22000 && f < .67) data[i+3] = 111 + (a+b)*18 + (random()-.5)*94;
    }
  }
  return new Uint8Array(data.buffer);
}

// Reuse the pixels between lessons. Each Environment owns its own GPU handle.
let pixels: Uint8Array | undefined;
export function farmland(): DataTexture {
  const texture = new DataTexture(pixels ??= paint(), size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
