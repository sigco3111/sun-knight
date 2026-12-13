uniform float uTime;
uniform vec4 wave, relic;
uniform float actorScale;
uniform sampler2D uGlass, uShadow;
uniform mat4 uSunVP;
const vec3 sunDir=vec3(-.6838,.52995,-.5019);
const vec3 fire=vec3(1.,.385,.091);

// Clip only the side of the nave between the exterior eye and the arena.
// Mirror views still receive the ceiling. Static light/shadow passes are uncut.
bool occludesView(vec3 p, bool floorProp, bool pier){
  float side=sign(cameraPosition.x)*p.x;
  float eyeX=abs(cameraPosition.x);
  if(floorProp)return cameraPosition.z< -16.64 && p.z< -16.62;
  return (!pier && side>7.98 && (eyeX>11.06 || side<eyeX+.1))
      || (cameraPosition.z>21.43 && p.z>21.41)
      || (cameraPosition.z< -16.64 && p.z< -16.62)
      || (cameraPosition.y>13.8 && p.y>13.79);
}
float visibility(vec3 p){
  vec3 q=(uSunVP*vec4(p,1.)).xyz*.5+.5;
  return step(q.z-.00032,textureLod(uShadow,q.xy,0.).x);
}
float sunVisibility(vec3 p){
  vec3 q=(uSunVP*vec4(p,1.)).xyz*.5+.5;
  vec2 i=vec2(textureSize(uShadow,0));
  vec2 uv=q.xy*i-.5, f=fract(uv);
  vec2 c=(floor(uv)+.5)/i;
  float z=q.z-.00033;
  vec2 h=1./i;
  return mix(mix(step(z,texture(uShadow,c).r),step(z,texture(uShadow,c+vec2(h.x,0.)).r),f.x),
             mix(step(z,texture(uShadow,c+vec2(0.,h.y)).r),step(z,texture(uShadow,c+h).r),f.x),f.y);
}
float cloudLight(){return .94+.11*sin(uTime*.36)+.055*sin(.117*uTime+2.);}
vec3 transmission(vec3 p,float lod){
  // Project through the left-hand lancets, in cathedral coordinates.
  float dx=p.x+11.7;
  vec2 wall=p.yz+dx*vec2(.775,-.734);
  float u=mod(-wall.y,7.7)-3.85;
  float k=floor(u/1.84+.5);
  float a=abs(k),s=u-k*1.84;
  float top=8.75-.65*a+sqrt(max(0.,2.394-1.99*abs(s)-s*s));
  float mask=(1.-smoothstep(.70,.818,abs(s)))*step(a,1.1)
     *smoothstep(2.04,2.19,wall.x)*(1.-smoothstep(top-.18,top,wall.x));
  float focus=exp(-.017*pow(abs(wall.y+9.8),2.))+.25*exp(-.028*pow(abs(wall.y-5.),2.))+.12;
  // Broken light from the high stone tracery and slowly moving clouds.
  float lattice=.62+.38*pow(abs(cos(wall.y*2.68+sin(wall.x*.8)*.41)),4.);
  float cloud=.74+.26*cos(wall.y*.96+wall.x*.51+uTime*.24+sin(uTime*.14));
  float aperture=mask*focus*(1.-smoothstep(4.18,9.14,dx))*smoothstep(-.03,.12,dx);
  aperture*=lattice*cloud;
  aperture*=1.-.7*smoothstep(-6.2,-2.,wall.y);
  vec2 uv=vec2(s/1.7+.5,(wall.x-2.06)/5.2+.13*a);
  vec3 tint=textureLod(uGlass,uv,lod).rgb;
  tint=mix(tint,tint.bgr*.85,.27*mod(floor(wall.y/7.7),2.));
  return (pow(tint,vec3(2.31))+.009)*vec3(1.59,1.65,3.49)*aperture;
}
float hash12(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p) {
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.,0.)),f.x),mix(hash12(i+vec2(0.,1.)),hash12(i+1.),f.x),f.y);
}
