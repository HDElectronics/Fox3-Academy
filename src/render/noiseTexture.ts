import { Data3DTexture, LinearFilter, RepeatWrapping } from 'three';
import eddy from '../assets/ground/eddy.png?url';

/** Periodic RGB turbulence. Pixels can be shared across contexts; each owner disposes its own texture. */
let pixels: Promise<Uint8Array> | undefined;
async function readVolume(): Promise<Uint8Array> {
  const res = await fetch(eddy);
  if (!res.ok) throw new Error(`Cloud volume: ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0); image.close();
  return new Uint8Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
}

export async function noiseVolume(): Promise<Data3DTexture> {
  const data = await (pixels ??= readVolume());
  const n = Math.round(Math.cbrt(data.length / 4));
  const volume = new Data3DTexture(data, n, n, n);
  volume.magFilter = volume.minFilter = LinearFilter;
  volume.wrapR = volume.wrapT = volume.wrapS = RepeatWrapping;
  volume.needsUpdate = true;
  return volume;
}
