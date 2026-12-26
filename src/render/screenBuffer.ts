/**
 * The picture's own 4x smoothed buffer. The scene is drawn into it with the canvas's colours and tone mapping, then
 * copied to the canvas with one triangle.
 *
 * Why the canvas does not smooth its own edges (`antialias: true` on the context): with that, Chrome's OpenGL path on
 * an NVIDIA driver (580, Linux) loses whole draw calls. The sky, the ground or a jet's body is missing for single
 * frames, about once a second, with no WebGL error and an unchanged draw list; drawing the same scene again at once
 * is right. A canvas without smoothing never showed it, and neither does this buffer.
 */
import {
  BufferGeometry, Camera, Float32BufferAttribute, Mesh, NearestFilter, RawShaderMaterial, Scene, SRGBColorSpace, WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

/** Edge samples per pixel (what browsers give an antialiased canvas). */
export const SCREEN_SAMPLES = 4;

export class ScreenBuffer {
  readonly target: WebGLRenderTarget;
  private readonly copy = new Scene();
  private readonly camera = new Camera();
  private readonly geometry = new BufferGeometry();
  private readonly material: RawShaderMaterial;

  constructor(private readonly renderer: WebGLRenderer) {
    this.target = new WebGLRenderTarget(1, 1, {
      samples: Math.min(SCREEN_SAMPLES, renderer.capabilities.maxSamples), depthBuffer: true, stencilBuffer: true,
      resolveDepthBuffer: false, resolveStencilBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false,
      // The shaders write finished sRGB values, as they do for the canvas: plain RGBA8, no conversion by the hardware.
      colorSpace: SRGBColorSpace, internalFormat: 'RGBA8',
    });
    this.target.texture.name = 'Stage picture';
    // three.js gives materials the canvas's tone mapping and colour space only for the canvas and for targets marked
    // this way (it marks its own WebXR target so): the picture stays the same to the last bit, blending included.
    (this.target as WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    this.material = new RawShaderMaterial({
      name: 'Stage picture copy',
      uniforms: { picture: { value: this.target.texture } },
      vertexShader: 'attribute vec3 position;\nvarying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp float;\nuniform sampler2D picture;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = vec4(texture2D(picture, vUv).rgb, 1.0); }',
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.copy.add(mesh);
  }

  /** Size in drawing-buffer pixels (CSS size x pixel ratio). */
  setSize(width: number, height: number): void { this.target.setSize(Math.max(1, width), Math.max(1, height)); }

  /** Draw the scene and show it. Leaves the renderer on the canvas. */
  render(scene: Scene, camera: Camera): void {
    const r = this.renderer;
    try {
      r.setRenderTarget(this.target);
      r.render(scene, camera);
    } finally {
      r.setRenderTarget(null);
    }
    // Keep the scene's own draw-call and triangle counts readable (renderer.info).
    const auto = r.info.autoReset;
    r.info.autoReset = false;
    try { r.render(this.copy, this.camera); } finally { r.info.autoReset = auto; }
  }

  dispose(): void {
    this.target.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
