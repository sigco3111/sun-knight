varying vec2 vUv;
uniform sampler2D colorTex, depthTex;
uniform mat4 invVP;
uniform float focal;
uniform vec3 eye;

vec3 pointAt(vec2 uv){
  float d=texture2D(depthTex,uv).x;
  vec4 h=invVP*vec4(uv*2.-1.,d*2.-1.,1.);
  return h.xyz/h.w;
}

// One view-space bounce. Gather neighboring radiance from the visible hemisphere.
// Obscurance and color bleed share sample positions and the depth reconstruction.
vec4 gather(vec3 p,float distanceFromEye,float jitter){
  vec2 texel=1./vec2(textureSize(depthTex,0));
  vec3 left=p-pointAt(vUv-vec2(texel.x,0.));
  vec3 right=pointAt(vUv+vec2(texel.x,0.))-p;
  vec3 down=p-pointAt(vUv-vec2(0.,texel.y));
  vec3 up=pointAt(vUv+vec2(0.,texel.y))-p;
  vec3 dx=dot(left,left)<dot(right,right)?left:right;
  vec3 dy=dot(down,down)<dot(up,up)?down:up;
  vec3 n=normalize(cross(dx,dy)+vec3(.0000001));
  float occ=0.;
  vec3 bounce=vec3(0.);
  vec2 axis=vec2(cos(jitter*6.283),sin(jitter*6.283));
  float reach=min(166.,focal/max(distanceFromEye,1.));
  for(int i=0;i<SS_SAMPLES;i++){
    float scale=(float(i)+.73)/float(SS_SAMPLES);
    vec2 uv=vUv+axis*texel*(1.87+reach*scale*scale);
    vec3 delta=pointAt(uv)-p;
    float d2=dot(delta,delta);
    float weight=max(0.,(dot(n,delta)-.0065)*inversesqrt(d2+.00013)-.036);
    weight/=1.+d2*2.45;
    occ+=weight;
    bounce+=weight*min(textureLod(colorTex,uv,1.).rgb,vec3(2.));
    axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
  }
  return vec4(bounce*.68/float(SS_SAMPLES),max(.245,1.-occ*(4.82/float(SS_SAMPLES))));
}

vec3 scatter(vec3 dir,float distanceFromEye,float jitter){
  vec3 sum=vec3(0.);
  float front=0., back=distanceFromEye;
  // Skip the segment outside the window light volume.
  if(abs(dir.x)>.0001){
    float a=(-11.7-eye.x)/dir.x, b=(-1.61-eye.x)/dir.x;
    front=max(0.,min(a,b)); back=min(back,max(a,b));
  }
  if(back<=front||abs(dir.x)<.0001&&eye.x>-1.61)return sum;
  float ds=(back-front)/float(MARCH);
  vec3 p=eye+dir*(front+ds*jitter);
  for(int i=0;i<MARCH;i++){
    float vis=visibility(p);
    if(vis>.1){
      vec3 windowLight=transmission(p,4.1);
      float k=dot(windowLight,vec3(.24,.44,.32));
      vec3 beam=mix(vec3(.62,.74,1.18)*k,windowLight,.23);
      float mist=noise2(p.xz*.77+p.y*.41+vec2(.086,-.022)*uTime);
      // Narrower shafts where the illuminant skims the stone tracery.
      vec2 wall=p.yz+vec2(.775,-.734)*(p.x+11.7);
      float s=wall.y-1.34*wall.x;
      vec3 slit=(vec3(s)+vec3(18.7,17.37,15.72))*vec3(2.2,3.1,1.9);
      float shafts=dot(exp(-slit*slit),vec3(1.53,1.74,1.36));
      float density=(.32+1.24*mist)*(1.-.49*smoothstep(-8.,-2.,p.z));
      sum+=(beam*.74+vec3(.66,.81,1.25)*shafts*k)*density;
    }
    p+=dir*ds;
  }
  float phase=.82+.86*pow(max(0.,dot(sunDir,dir)),4.);
  return sum*ds*phase*cloudLight()*.088;
}
void main(){
  vec3 p=pointAt(vUv);
  vec3 dir=p-eye;
  float dist=length(dir);
  float jitter=fract(52.982*.99999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec4 gi=gather(p,dist,jitter);
  gl_FragColor=vec4(gi.rgb+scatter(dir/dist,dist,jitter),gi.a);
}
