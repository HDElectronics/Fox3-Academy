import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three';
import { FIELD, type acquireField } from './field';
import { UNIT_PER_M } from '../units';

export const enum Kind { Soot, Dust, White, Spark, Metal, Spray }
const vertexShader = /* glsl */ `
#ifdef DIRECT
#include <common>
#include <logdepthbuf_pars_vertex>
#endif
attribute vec4 centre, style, drift;
varying vec2 xy;
varying vec4 look;
varying float depth, radius;
void main() {
  vec4 p=modelViewMatrix*vec4(centre.xyz,1.);
  radius=centre.w*length(modelMatrix[0].xyz);
  depth=-p.z;
  xy=position.xy*2.; look=style;
  vec2 v=(modelViewMatrix*vec4(drift.xyz,0.)).xy;
  vec2 axis=length(v)>.0000001 ? normalize(v) : vec2(1.,0.);
  p.xy+=axis*xy.x*(radius+length(v))+vec2(-axis.y,axis.x)*xy.y*radius;
  gl_Position=projectionMatrix*p;
  #ifdef DIRECT
  #include <logdepthbuf_vertex>
  #endif
}`;
const fragmentShader = FIELD + /* glsl */ `
#ifdef DIRECT
#include <logdepthbuf_pars_fragment>
#endif
varying vec2 xy;
varying vec4 look;
varying float depth, radius;
void main() {
  float r2=dot(xy,xy);
  if(r2>=1.) discard;
  float h=sqrt(1.-r2);
  float cut=sat((sceneDepth()-depth)/max(radius,1e-7)+h);
  if(cut<=.001) discard;
  float kind=look.x, heat=look.y, alpha=look.z, seed=look.w;
  vec3 c;
  if(kind>2.5 && kind<4.5) {
    c=kind<3.5 ? vec3(30.,8.,1.1)*heat : vec3(.035)+heat*vec3(2.1,2.3,2.6);
    alpha*=sq(1.-r2);
  } else {
    vec3 normal=vec3(xy,h)*mat3(viewMatrix);
    vec3 uv=normal*.34+vec3(seed,seed*.61,seed*.38);
    vec3 n=noise3d(uv)-.5;
    float detail=n.r+.61*n.g;
    #ifndef FAST
      detail+=.34*(noise3d(uv*3.1+n*.18).r-.5);
    #elif !defined(DIRECT)
      detail+=.45*n.b;
    #endif
    float light=sat(.36+.62*dot(normal,sun)+1.29*n.g+.72*n.b);
    vec3 base=kind<.5 ? vec3(.122,.114,.11) : kind<1.5 ? vec3(.63,.48,.29) : vec3(.91,.95,1.);
    c=base*(dayDirect*light+dayAmbient*(kind<.5?.21:.71));
    float f=max(0.,heat*(.54+detail*2.06+.33*h));
    #if defined(FAST) && !defined(DIRECT)
      // Low blends into RGBA8 before grading. Roll off the hottest parts
      // before all three channels clip and the flame turns into a white disc.
      f/=1.+1.04*f;
    #endif
    c+=vec3(12.,3.38,.39)*vec3(f*f,f*f*f,f*f*f*f);
    alpha*=sat((1.-r2)*2.24-.68+1.52*detail)*h;
  }
  gl_FragColor=vec4(c,1.)*(alpha*cut);
  #ifdef DIRECT
  #include <logdepthbuf_fragment>
  #endif
}`;

/** One bounded draw for distant bursts, drifting smoke and luminous specks. Inputs in metres. */
export class Cloud extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  private readonly attrs: InstancedBufferAttribute[];
  private used = 0;
  limit: number;
  constructor(field: ReturnType<typeof acquireField>, low: boolean, private capacity = 1536, direct = false) {
    const plane = new PlaneGeometry(), geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.attributes.position);
    const material = new ShaderMaterial({ uniforms: field.uniforms, defines: { ...(low && { FAST: 1 }), ...(direct && { DIRECT: 1 }) },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: direct, premultipliedAlpha: true });
    super(geometry, material);
    this.limit = capacity;
    this.attrs = ['centre', 'style', 'drift'].map(key => {
      const a = new InstancedBufferAttribute(new Float32Array(4*capacity), 4).setUsage(DynamicDrawUsage);
      geometry.setAttribute(key, a);
      return a;
    });
    this.visible = this.frustumCulled = false;
    this.scale.setScalar(direct ? 1 : UNIT_PER_M);
  }
  setLow(low: boolean): void {
    this.material.defines = low ? { FAST: 1 } : {};
    this.material.needsUpdate = true;
  }
  begin(): void { this.used = 0; }
  put(kind: Kind, x: number, y: number, z: number, radius: number, alpha: number, heat: number, seed: number,
      dx = 0, dy = 0, dz = 0): void {
    if (this.used >= Math.min(this.capacity,this.limit) || alpha < .002 || radius <= 0) return;
    const i = this.used++;
    this.attrs[0].setXYZW(i,x,y,z,radius);
    this.attrs[1].setXYZW(i,kind,heat,alpha,seed);
    this.attrs[2].setXYZW(i,dx,dy,dz,0);
  }
  end(): void {
    this.visible = this.used > 0;
    this.geometry.instanceCount = this.used;
    if (this.visible) for (const a of this.attrs) {
      a.clearUpdateRanges(); a.addUpdateRange(0, this.used * 4); a.needsUpdate = true;
    }
  }
  override dispose(): void { this.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
