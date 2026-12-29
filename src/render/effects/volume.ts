import { FIELD } from './field';

// Render just the back of a tight box. Reconstruct rays in local metres, including
// for a camera inside the box, and truncate each at this view's opaque surface.
export const BOX_VERTEX = /* glsl */ `
uniform vec3 lo, hi;
varying vec3 eye, point;
void main() {
  point=mix(lo,hi,position+.5);
  eye=inverse(modelViewMatrix)[3].xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}`;

export const VOLUME = FIELD + /* glsl */ `
varying vec3 eye, point;
uniform vec3 lo, hi, offset;
uniform float hit, clock, column, cap, fade, unit;
uniform bool air;
uniform int steps;
// Channels: soot, heat and suspended earth. All movement is a function of age.
float expansion(float t){return 1.-exp(-4.8*t);}
float headHeight(float t){return 2.+t*(8.7-.162*t);}
float radius(float t){return 1.4+14.*expansion(t)+1.16*t;}
vec3 wind(float t){return vec3(2.8*t,0.,-1.75*t);}
vec3 head(float t){return wind(t)+vec3(0.,headHeight(t),0.);}
// Wisps torn away from the fireball along a handful of diverging paths.
// Each path is a tapered noisy tube with a luminous leading tip.
vec2 streamers(vec3 p,float h){
 float age=h/(1.+1.47*h);
 vec3 delta=p-vec3(0.,1.6,0.);
 if(air)  delta.z+=36.*age;

 float span=length(delta);
 vec2 result=vec2(0.);
 if(h<.055||h>3.2||span<3.||span>85.*age+5.)return result;
 vec3 n=noise3d(p*.065+vec3(0.,-h*.141,0.))-.5;
 for(int j=0;j<8;j++){
   float a=2.4*float(j)+.47+offset.x*6.;
   float y=.32+.36*sin(7.*a);
   if(air)    y=sin(7.*a)*.66;

   vec3 axis=normalize(vec3(sin(a),y,cos(a)));
   float travel=dot(axis,delta);
   float end=(62.+17.*sin(a*3.))*age;
   vec3 q=delta-axis*clamp(travel,0.,end);
   float weight=1.-smoothstep(.5,3.1,h);
   float f=sat(1.-travel/end);
   float width=.75+f*1.84+h*.62;
   float density=sat(1.21-length(q)/width+.98*n.g)*weight;
   result+=vec2(density*.76,density*(1.-f)*max(0.,1.43-h*1.14+.64*n.r));
 }
 return result;
}
vec3 pyro(vec3 p,bool detail){
 float h=hit;
 vec3 center=head(h);
 float size=radius(h);
 vec3 q=p-center;
 if(air)  q.z+=7.8*expansion(h);

 vec3 pos=q/(size+3.);
 float dist=length(pos*vec3(.91,1.08,.89));
 float soot=0.,fire=0.,dust=0.;
 if(cap>0. && dist<1.87){
   // An expanding, rolling cap. The coarse eddies advect smaller structures.
   vec3 uv=offset+pos*.27+vec3(.43,-.025*clock,.56);
   vec3 swirl=noise3d(uv)-.5;
   vec3 v=uv*2.28+swirl*.208+vec3(.0,.064,.018)*clock;
   vec3 curl=noise3d(v)-.5;
   float shape=dist+.99*swirl.r+.62*curl.g;
   if(detail){
     shape+=.265*(noise3d(v*2.31+curl*.232).r-.5);
     shape+=.147*(noise3d(v*5.3).r-.5)+.083*(noise3d(v*11.).g-.5);

   }
   float fill=sat((1.02-shape)*4.14)*cap;
   soot=fill*(.83+.35*curl.r)*min(1.,2./size*11.);
   if(air)    soot*=1.-smoothstep(1.4,8.7,h);

   float temp=1.65-1.03*h-.91*shape+1.64*swirl.g+1.56*curl.r;
   fire=max(0.,temp)*fill;
 }
  if(!air) {
 // Oil fire, entrainment at the base, then the leaning column. No billboards
 // or ground intersection plane: the ray stops at the actual surface depth.
 float y=max(0.,p.y);
 float r=2.12+.218*y+1.38*sin(.366*y-2.19*clock);
 vec2 axis=vec2(.28,-.181)*max(0.,y-3.)+vec2(1.4*sin(.37*y-.58*clock),1.2*cos(.48*y-.59*clock));
 float d=length(p.xz-axis);
 if(column>0. && y<center.y+size*.95 && d<r*2.45+2.){
   vec3 rise=vec3(0.,clock*6.6,0.);
   vec3 w=noise3d((p-rise+offset)*.048)-.5;
   vec3 k=noise3d((p-rise+offset)*.097+w*.194)-.5;
   float shape=d/max(2.53,r)+w.r*1.38+k.g*.94;
   vec3 detailNoise=noise3d((p-rise+offset)*vec3(.38,.184,.38)+.25*k)-.5;
   if(detail)shape+=.47*detailNoise.r;
   float fill=column*sat((1.08-shape)*2.42)*smoothstep(-.6,1.7,p.y)*(1.-smoothstep(center.y-size*.32,center.y+size*.95,y+size*.5*w.r));
   float flame=max(0.,1.35-.124*y-.61*shape+1.09*k.r+.86*w.g+.78*detailNoise.b);
   soot+=fill*(1.-.51*sat(flame));fire+=fill*flame;
 }
 if(cap==1. && h<6. && y<14.){
   float ring=51.*(1.-exp(-h*1.39));
   vec3 dustPos=vec3(p.x-ring*.089,y*1.87,p.z);
   vec3 w=noise3d(dustPos*.022-vec3(.017,.073,0.)*h)-.5;
   float len=length(dustPos.xz);
   float edge=length(vec2((len-ring*.81)*.34,y));
   float front=1.-smoothstep(.68,1.12,len/(ring+1.)+.29*w.g);
   float haze=exp(-y*.47)*.23*front;
   float billow=sat(1.16-edge/(1.+4.1*sqrt(h))+1.34*w.r);
   if(detail)billow+=.66*(noise3d(dustPos*.091+w*.17).r-.5);
   dust=(haze+max(0.,billow)*front*.66)*exp(-h*.59)*smoothstep(0.,.166,h);
 }
 }
 return vec3(soot,fire,dust);
}
vec3 emission(float h){
 return vec3(17.*pow(h,2.8),5.2*pow(h,4.2),.56*pow(h,6.4));
}
void main() {
 vec3 ray=normalize(point-eye);
 vec3 a=min((lo-eye)/ray,(hi-eye)/ray);
 float t=max(0., max(max(a.x,a.y),a.z));
 float end=min(length(point-eye),sceneDepth()/max(.0000001,-(viewMatrix*vec4(ray,0.)).z*unit));
 if(t>=end) discard;
 vec3 c=head(hit), L=vec3(0.);
 float trans=1.;
 float ds=(end-t)/float(steps);
 t+=(.5+.44*(hash(gl_FragCoord.xy)-.5))*ds;
 for(int i=0;i<steps;i++) {
   vec3 p=eye+ray*t;
   vec3 field=pyro(p,true);
   if(hit<3.2 && cap==1.) field.xy+=streamers(p,hit);
   float dens=field.x+field.z;
   if(dens>.001){
     float dust=field.z/dens;
     float tau=.71*dens;
     tau+=1.14*dot(pyro(p+sun*1.82,false),vec3(1.,0.,1.));
     tau+=2.36*dot(pyro(p+sun*6.6,false),vec3(1.,0.,1.));
     float alpha=1.-exp(-dens*ds*mix(.74,.34,dust));
     vec3 albedo=mix(vec3(.116,.111,.103),vec3(.62,.445,.26),dust);
     vec3 col=albedo*(dayDirect*exp(-tau)+.29*dayAmbient*exp(-tau*.42)+uGroundRgb*.05);
     float nearFire=exp(-length(p-c)*.113-2.6*hit)+column*.17*exp(-length(p-vec3(0.,3.,0.))*.199);
     col+=vec3(2.8,.59,.044)*nearFire+emission(field.y);
     col+=exp(-hit*24.)*vec3(48.,26.,8.);
     L+=trans*alpha*col;trans*=1.-alpha;
     if(trans<.009)break;
   }
   t+=ds;
 }
 gl_FragColor=vec4(L,1.-trans)*fade;
}`;
