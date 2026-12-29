import { BackSide, BoxGeometry, Matrix4, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import { FIELD, type acquireField } from './field';
import { BOX_VERTEX } from './volume';

const fragmentShader = FIELD + /* glsl */ `
varying vec3 eye, point;
uniform float radius, extent, clock, power;
uniform bool missile;
uniform vec3 lo,hi;
uniform mat4 modelViewMatrix;
void main() {
 vec3 ray=normalize(point-eye);
 vec3 start=min((lo-eye)/ray,(hi-eye)/ray);
 float t0=max(0.,max(max(start.x,start.y),start.z));
 float t1=min(length(point-eye),sceneDepth()/max(.00000001,-(modelViewMatrix*vec4(ray,0.)).z));
 if(t1<=t0) discard;
 #ifdef FAST
 const int steps=6;
 #else
 const int steps=24;
 #endif
 float dt=(t1-t0)/float(steps);
 vec3 c=vec3(0.);
 float jitter=.35+.3*hash(gl_FragCoord.xy);
 for(int i=0;i<steps;i++){
   vec3 p=eye+ray*(t0+(float(i)+jitter)*dt);
   float z=p.z/extent;
   vec3 cloud=noise3d(vec3(p.xy/radius*.29,z*1.33-clock*2.));
   float r=length(p.xy/radius+z*(cloud.rg-.5)*.44);
   float waves=cos(z*32.+2.3*z*z);
   float band=abs(r-.73-.18*waves);
   float flame=sat(1.-z+(cloud.g-.5)*z*.9);
   float core=exp(-r*r*(3.1+waves*1.45));
   float detail=pow(max(0.,cloud.r*1.47+.32),1.7);
     vec3 lum;
   if(missile){
   lum=vec3(14.,6.4,1.46)*core*sq(flame)+vec3(3.,.71,.09)*exp(-r*r*1.48)*flame;
   lum+=vec3(1.4,.35,.04)*exp(-band*7.)*flame*flame;
   }else{
   lum=vec3(.62,.46,1.15)*exp(-band*8.5)*flame;
   lum+=vec3(1.74,.53,.131)*core*flame*(1.7-.6*waves)+vec3(.92,.25,.12)*exp(-r*r)*sq(flame);
   }
   c+=lum*detail*(1.-smoothstep(.58,1.,z))*(1.-smoothstep(.81+z*.41,1.22+z*.6,r));
 }
 c*=dt/radius;
 c/=1.+.115*max(0.,t1-t0-2.*radius)/radius;
 c=min(c,vec3(24.,13.,6.));
 gl_FragColor=vec4(c*power,0.);
}`;

/** An emitter is drawn on the effects layer with the exterior's full world
 * transform (including the tactical size boost and any parent metre scale). */
export function plumeSlot(field: ReturnType<typeof acquireField>, low: boolean) {
  const u = { ...field.uniforms, clock: { value: 0 }, radius: { value: 1 }, extent: { value: 1 },
    missile: { value: false }, power: { value: 1 }, lo: { value: new Vector3() }, hi: { value: new Vector3() } };
  const mesh = new Mesh(new BoxGeometry(), new ShaderMaterial({
    uniforms: u, vertexShader: BOX_VERTEX, fragmentShader, defines: low ? { FAST: 1 } : {},
    side: BackSide, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true,
  }));
  mesh.matrixAutoUpdate = mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const translation = new Matrix4();
  return { mesh, draw(model: Object3D, x: number, y: number, z: number, r: number, length: number, t: number, missile: boolean, power: number) {
    model.updateWorldMatrix(true,false);
    mesh.matrix.multiplyMatrices(model.matrixWorld,translation.makeTranslation(x,y,z));
    mesh.matrixWorldNeedsUpdate = true;
    mesh.visible = true;
    u.clock.value = t; u.missile.value = missile; u.power.value = power;
    u.radius.value = r; u.extent.value = length;
    u.lo.value.set(-2*r,-2*r,0); u.hi.value.set(2*r,2*r,length);
  }, dispose() { mesh.geometry.dispose(); mesh.material.dispose(); mesh.removeFromParent(); } };
}
