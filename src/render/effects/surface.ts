import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { FIELD, type acquireField } from './field';
import { radiusM, type Burst } from './burst';
import { UNIT_PER_M } from '../units';

// Surface stains and short-lived rings. Limit each to the ground depth, so a
// vehicle or a foreground ridge crossing the footprint stays clean.
const vertexShader = /* glsl */ `
attribute vec4 centre;
attribute vec3 settings;
varying vec2 xy;
varying vec3 style;
varying float depth;
void main(){
  xy=position.xy*2.; style=settings;
  vec4 p=modelViewMatrix*vec4(centre.xyz+vec3(xy.x,0.,-xy.y)*centre.w,1.);
  depth=-p.z;
  gl_Position=projectionMatrix*p;
}`;
const fragmentShader = FIELD + /* glsl */ `
varying vec2 xy;
varying vec3 style;
varying float depth;
void main(){
  float d=length(xy);
  if(d>=1.) discard;
  float seed=style.x, a=style.y, water=style.z;
  float gap=abs(sceneDepth()-depth);
  a*=1.-smoothstep(.00035,.0012+fwidth(depth),gap);
  vec3 n=noise3d(vec3(xy*.48,seed))-.5;
  float edge=d+.27*n.r+.12*n.g;
  if(water>0.) {
    a*=sat(.7+.47*cos(edge*54.)+n.g)*smoothstep(.36,.73,d)*(1.-smoothstep(.76,1.,d));
  }else{
    a*=(1.-smoothstep(.25,.9,edge))*(.87+.33*n.b);
  }
  gl_FragColor=vec4(water>0. ? dayAmbient+dayDirect*.4 : vec3(.032,.022,.015),1.)*a;
}`;

export class SurfaceMarks extends Mesh<InstancedBufferGeometry,ShaderMaterial> {
  private readonly centres = new InstancedBufferAttribute(new Float32Array(64*4),4);
  private readonly settings = new InstancedBufferAttribute(new Float32Array(64*3),3);
  private used = 0;
  constructor(field: ReturnType<typeof acquireField>) {
    const plane = new PlaneGeometry(), geo = new InstancedBufferGeometry();
    geo.index = plane.index; geo.setAttribute('position',plane.attributes.position);
    super(geo,new ShaderMaterial({ uniforms: field.uniforms, vertexShader, fragmentShader,
      transparent:true, premultipliedAlpha:true, depthTest:false, depthWrite:false }));
    geo.setAttribute('centre',this.centres); geo.setAttribute('settings',this.settings);
    this.visible = this.frustumCulled = false;
    this.renderOrder = -1;
    this.scale.setScalar(UNIT_PER_M);
  }
  put(b: Burst, age: number): void {
    if (this.used === 64 || age < 0) return;
    const water = b.kind === 'water';
    const r = radiusM(b)*(water ? 1+age*.56 : .74);
    const fade = Math.min(1,age*6,water ? 1-age/5 : (45-age)/8);
    if (fade<=0) return;
    this.centres.setXYZW(this.used,b.x,b.y,b.z,r);
    this.settings.setXYZ(this.used++,b.seed,fade*.86,water ? 1 : 0);
  }
  commit(): void {
    this.geometry.instanceCount = this.used;
    this.visible = this.used>0;
    if (this.visible) this.centres.needsUpdate = this.settings.needsUpdate = true;
    this.used = 0;
  }
  override dispose(): void { this.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
