varying vec3 vP,vN,vRest;
varying vec2 vUv;
varying vec4 vT;
varying float vAO;
#ifdef INSIGNIA
varying vec3 vPaint;
#endif
uniform sampler2D albedo, detail, orm, actorDepth;
uniform mat4 actorVP;
uniform vec4 lamps[24];
uniform vec3 eyeOrigin, soulColor;
uniform float flare;
#if defined(REGALIA) || defined(SUNBLADE)
uniform float charge;
#endif

float sq(float x){return x*x;}
float shadow(vec3 p, vec3 n) {
  vec3 q=(actorVP*vec4(p+.004*n,1.)).xyz*.5+.5;
  float sum=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    sum+=step(q.z-max(.000085,actorScale*.026),texture2D(actorDepth,q.xy+vec2(float(i),float(j))/vec2(textureSize(actorDepth,0))).x);
  }
  return sum/9.;
}
vec3 lobe(vec3 n,vec3 v,vec3 l,vec3 base,vec3 f0,float a2){
  vec3 h=normalize(v+l);
  float nv=max(.08,dot(n,v)), nl=max(0.,dot(n,l)), nh=max(0.,dot(n,h));
  float D=a2/sq(1.+nh*nh*(a2-1.));
  float G=.5/(nv*sqrt(a2+(1.-a2)*sq(nl))+nl*sqrt(a2+(1.-a2)*sq(nv)));
  vec3 F=mix(f0,vec3(1.),pow(1.-max(0.,dot(v,h)),5.));
  return nl*(base*(1.-F)+min(vec3(5.),F*D*G));
}
void main(){
  vec3 p=vP, v=normalize(cameraPosition-p);
  vec3 n=normalize(vN);
  #ifdef INSIGNIA
  vec2 grain=vRest.xy+vec2(.57,-.73)*vRest.z;
  float fine=1.-smoothstep(.0006,.004,length(fwidth(vRest)));
  float pits=noise2(86.*grain)*.65+noise2(18.*grain)*.35;
  float marks=noise2(vec2(grain.x+.27*grain.y,grain.y)*vec2(1040.,89.))-.5;
  vec3 color=vPaint*(1.24-.51*pits+.44*fine*marks);
  float metal=mix(.28,.85,smoothstep(.026,.12,max(color.b,color.g)));
  float rough=clamp(.32+.26*pits+.19*marks*fine,.26,.69);
  vec3 n2=normalize(n+fine*.07*vec3(marks,noise2(grain*750.)-.5,marks));
  #else
  vec3 norm=texture2D(detail,vUv).xyz*2.-1.;
  norm.xy*=.83;
  vec3 t=normalize(vT.xyz-n*dot(vT.xyz,n));
  vec3 n2=normalize(mat3(t,cross(n,t)*vT.w,n)*norm);
  vec3 color=texture2D(albedo,vUv).rgb;
  vec2 rm=texture2D(orm,vUv).gb;
  float metal=clamp(rm.y,0.,1.);
  float wear=noise2(vUv*1536.)-.5;
  float fade=1.-smoothstep(.00062,.002,length(fwidth(vUv)));
  color*=1.+.29*wear*fade;
  color*=mix(vec3(.95,.91,.89),vec3(.71,.73,.76),metal);
  float rough=clamp(rm.x+wear*fade*.18,.27,.91);
  #endif
  #ifdef ECLIPSE
  // Close inspection of the original glove. Keep the grain attached to
  // bind coordinates across UV seams and fade it out below a pixel.
  float fine = 1.-smoothstep(.00065,.0022,length(fwidth(vRest)));
  if(fine>0. && abs(vRest.x)>.39 && vRest.y<1.11) {
    vec2 grain = vRest.xy + vRest.z*vec2(.73,-.56);
    float micro = noise2(grain*1280.)-.5;
    float scuff = noise2(vec2(grain.x+.32*grain.y,grain.y)*vec2(2330.,147.))-.5;
    float marks = smoothstep(.8,.94,scuff+.5);
    n2=normalize(n2 + fine*(t*(micro*.18+scuff*.12)+cross(n,t)*.15*(noise2(grain*841.)-.5)));
    rough=clamp(rough+fine*(micro*.18+scuff*.15-.053),.27,.91);
    color*=1.+fine*(.36*micro+.16*scuff+.25*marks);
  }
  #endif
  #ifdef REGALIA
  // Soot and oxidized metal keep the line troops below the sovereign's gold.
  float gem=smoothstep(1.32,2.35,color.g/max(.002,color.r))*smoothstep(.022,.11,color.g);
  vec2 surface=vRest.xy+vRest.zy*.63;
  float scaleNoise=noise2(surface*9.)*.48+noise2(surface*39.)*.29+noise2(surface*163.)*.23;
  float pits=smoothstep(.43,.65,scaleNoise+.12*wear*fade);
  float rust=smoothstep(.48,.68,scaleNoise+.09*wear*fade);
  float gray=dot(color,vec3(.25,.63,.12));
  color=mix(vec3(gray)*vec3(.88,.94,1.02),color,.26)*vec3(.55,.57,.59);
  color=mix(color,vec3(.065,.026,.011),rust*.78);
  color*=1.-.47*pits;
  rough=clamp(rough+.165+.13*pits,.52,.95);
  metal*=.76-.64*rust;
  #endif
  #ifdef AUREATE
    #ifdef INSIGNIA
        color=mix(color,color*vec3(2.83,2.42,1.87)+.19,smoothstep(.18,.39,vRest.y));
      rough*=.83;
    #else
      float cloth=smoothstep(1.82,4.,color.r/max(color.g,.004));
      float gilding=smoothstep(1.08,1.68,(color.r+.005)/(color.b+.005))*(1.-cloth);
      color*=mix(vec3(1.25,1.23,1.22),vec3(1.52,1.19,.81),gilding);
      color*=mix(vec3(1.),vec3(1.25,.75,.79),cloth);
      rough=clamp(rough*.94,.28,.85);
    #endif
  #endif
  float a2=sq(sq(rough));
  vec3 f0=mix(vec3(.036),color,metal);
  vec3 base=color*(1.-metal*.91);
  vec3 ref=reflect(-v,n2);
  float nv=clamp(dot(n2,v),0.,1.);
  float f=pow(1.-nv,4.);
  vec3 env=mix(vec3(.129,.079,.052),vec3(.356,.436,.581),smoothstep(-.35,.9,ref.y));
  float window=pow(max(0.,dot(ref,normalize(vec3(-1.,.6,-.22)))),mix(28.,4.,rough));
  env+=vec3(.96,1.43,2.33)*window;
  vec3 sky=mix(vec3(.168,.119,.105),vec3(.437,.518,.726),n2.y*.5+.5);
  vec3 lit=base*sky+env*(f0+f*(1.-f0)*.41)*(1.-.57*rough);
  float vis=shadow(p,n);
  vec3 key=normalize(vec3(-2.65,3.39,1.84));
  lit+=lobe(n2,v,key,base,f0,a2+.016)*vec3(1.20,1.38,1.78)*(.13+.87*vis)*cloudLight();
  lit+=lobe(n2,v,normalize(vec3(.79,.31,.53)),base,f0,a2+.039)*vec3(.89,.51,.25);
  lit+=lobe(n2,v,normalize(vec3(.51,.56,-.67)),base,f0,a2+.023)*vec3(.57,.89,1.55);
  for(int i=0;i<24;i++){
    vec3 l=lamps[i].xyz-p;
    float d2=dot(l,l);
    if(d2<36.) lit+=fire*lamps[i].w*sq(1.-d2/36.)*lobe(n2,v,normalize(l),base,f0,a2+.018)/(.28+d2);
  }
  lit*=pow(vAO,1.4)*(.47+.53*smoothstep(.015,.37,p.y));
  if(relic.w>0.){
    vec3 l=relic.xyz-p;
    vec3 fireLight=vec3(1.,.49,.111)*relic.w/(.32+dot(l,l));
    lit+=fireLight*(lobe(n2,v,normalize(l),base,f0,a2+.046)+base*.16)*vAO;
  }
  lit+=vec3(1.5,.59,.089)*flare*(.17+1.3*f+color.r);
  #ifdef AUREATE
  lit+=vec3(.16,.089,.028)*f+vec3(.09,.072,.046)*color;
  #ifdef INSIGNIA
  lit+=vec3(1.,.53,.11)*smoothstep(.3,1.19,vRest.y)*(.42+flare);
  #endif
  #elif defined(SUNBLADE)
  lit+=vec3(.11,.84,2.4)*charge*(.2+f+.5*color.b);
  #elif defined(ECLIPSE)
  vec3 d=vec3(abs(vRest.x),vRest.yz)-eyeOrigin;
  d.y-=.43*d.x;
  lit+=vec3(.023,.37,1.45)*exp(-dot(d,d)*870.)*(.87+.13*sin(6.*uTime));
  lit*=vec3(.68,.733,.815);
  lit+=vec3(.04,.17,.42)*f*smoothstep(1.27,1.87,vRest.y);
  #elif defined(REGALIA)
  lit+=gem*soulColor*.11*charge;
  #elif defined(INSIGNIA)
  lit+=vec3(.097,.126,.17)*f*metal;
  #else
  vec3 d=vec3(abs(vRest.x),vRest.yz)-eyeOrigin;
  float energy=.91+.09*sin(uTime*3.1);
  lit+=energy*soulColor*.074*exp(-dot(d,d)*3100.);
  #endif
  gl_FragColor=vec4(lit,1.);
}
