varying vec4 vPaint;
varying float pierCoverage;
varying vec3 vP,vN;
varying vec2 vUv;
uniform sampler2D rock,rockN,stoneMap,stoneN,stoneARM;
uniform sampler2D solar,brocade,pavingHeight;
uniform sampler2D reflectionMap,contactMap;
uniform sampler2D actorMask;
uniform float actorVisible;
uniform vec4 kneeling;
uniform vec3 fingertips[4];
uniform float giantScale;
uniform vec4 feet[12];
uniform vec2 footContact[12];
uniform mat4 actorVP;
uniform mat4 mirrorVP;
uniform vec4 lamps[24];
uniform vec4 ripples[6];
const vec3 weights=vec3(.299,.587,.114);

float sq(float x){return x*x;}
vec2 normalXY(sampler2D s,vec2 st){ return texture2D(s,st).rg*2.-1.; }
vec3 solarMetal(vec2 uv){
  // Align the optical centre of the stamped brass disc.
  return texture2D(solar,vec2(.499,.517)+(uv-.5)*vec2(.977,.97)).rgb;
}
vec3 wetReflection(vec3 p,vec3 n,float lod){
  vec4 q=mirrorVP*vec4(p.x,0.,p.z,1.);
  vec2 uv=q.xy/q.w*.5+.5;
  vec2 shift=(mat3(viewMatrix)*vec3(n.x,0.,n.z)).xy;
  uv+=shift*vec2(.084,.416);
  float f=smoothstep(0.,.05,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  return textureLod(reflectionMap,uv,lod).rgb*f;
}
vec2 drip(vec2 pos){
  vec2 ripple=vec2(0.);
  for(int i=0;i<6;i++){
    vec4 r=ripples[i];
    vec2 d=pos-r.xy;
    float t=uTime-r.z;
    if(t>0. && t<2. && dot(d,d)<4.){
      float l=length(d),x=l-1.11*t;
      ripple+=d/(l+.001)*sin(79.*x)*exp(-120.*x*x-1.8*t)*r.w;
    }
  }
  return ripple;
}
void main(){
  #ifndef FLOOR
    if(occludesView(vP,vPaint.a>1.5,pierCoverage>=0.))discard;
    if(pierCoverage>=0. && pierCoverage<1.){
      float coverage=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(pierCoverage<=coverage)discard;
    }
  #endif
  vec3 p=vP,n=normalize(vN),view=normalize(cameraPosition-p);
  vec3 base=vec3(1.),env=vec3(0.),glow=vec3(0.);
  float ao=1.,rough=.62,metal=0.,wet=0.,contact=1.;
  #ifdef GLASS
    vec2 guv=vUv;
    if(vPaint.a>.5){
      vec2 q=vUv-.5;
      if(length(q)>.5)discard;
      guv=vec2(.5+.46*cos(atan(q.y,q.x)*12.),length(q)*2.);
    }
    vec3 pane=texture2D(uGlass,guv).rgb;
    float ruby=mod(floor(p.z/7.7),2.);
    if(vPaint.a<.5)pane=mix(pane,pane.bgr*.85, .27*ruby);
    float brightness=vPaint.a>.5?1.25:(p.x<0.?2.78:.35);
    vec3 c=pow(pane,vec3(2.52))*vec3(1.45,1.6,2.88)+vec3(.004,.007,.009);
    c*=brightness*(.66+.34*cloudLight());
    gl_FragColor=vec4(c,1.); return;
  #endif
  #ifdef FLOOR
    vec2 ground=vec2(p.x,-p.z);
    vec2 planUV=(ground-vec2(0.,1.))/vec2(24.,49.)+.5;
    float near=textureLod(contactMap,planUV,1.25).r;
    float mid=textureLod(contactMap,planUV,3.8).r;
    float farAO=textureLod(contactMap,planUV,5.81).r;
    contact=(.17+.83*near)*(.31+.69*mid)*(.51+.49*farAO);
    if(actorVisible>.5 && abs(p.x)<10. && abs(p.z)<11.) {
      vec2 q=(actorVP*vec4(p,1.)).xy*.5+.5;
      float closest=10.;
      if(giantScale>.0){
        vec4 delta=p.xzxz-feet[0];
        float foot2=min(dot(delta.xy,delta.xy),dot(delta.zw,delta.zw));
        contact*=1.-.78*exp(-foot2*3.4);
        vec2 d=p.xz-kneeling.xy;
        contact*=1.-.77*giantScale*exp(-dot(d,d)*4.);
        d=p.xz-kneeling.zw;
        contact*=1.-.54*giantScale*exp(-dot(d,d)*7.);
        if(dot(d,d)<.32) {
          for(int j=0;j<4;j++){
            vec3 tip=fingertips[j];
            vec2 local=p.xz-tip.xz;
            float fade=1.-smoothstep(.01,.14,tip.y-p.y);
            contact*=1.-.86*fade*exp(-dot(local,local)*460.);
          }
        }
        vec2 base=p.xz-.5*(feet[0].xy+feet[0].zw);
        contact*=1.-.42*exp(-dot(base,base)*.32);
      }
      for(int i=0;i<12;i++){
        if(float(i)>=actorVisible)break;
        vec2 offset=p.xz-(feet[i].xy+feet[i].zw)*.5;
        float d2=dot(offset,offset);
        closest=min(closest,d2);
        if(d2<1.3) {
          vec4 d=p.xzxz-feet[i];
          contact*=1.-.52*exp(-d2*3.8);
          vec2 boot=footContact[i]*exp(-vec2(dot(d.xy,d.xy),dot(d.zw,d.zw))*40.);
          contact*=1.-.88*max(boot.x,boot.y);
        }
      }
      if(closest<6.){
        float blur=log2((.017+sqrt(closest)*.117)/actorScale);
        contact*=.41+.59*textureLod(actorMask,q,blur).r;
      }
    }
    float face=1.-smoothstep(.80,1.06,length(ground));
    vec2 uv=ground/7.62+vec2(.104,.227);
    vec2 small=mat2(.24,.97,-.97,.24)*ground/4.37;
    vec2 micro=ground/1.69;
    float h=texture2D(pavingHeight,uv).r;
    vec2 arm=texture2D(stoneARM,uv).rg;
    vec3 pave=texture2D(stoneMap,uv).rgb;
    vec3 chips=texture2D(rock,small).rgb;
    vec3 patina=texture2D(rock,micro).rgb;
    float pits=smoothstep(.02,.212,chips.g)*smoothstep(.06,.24,patina.g);
    float longNoise=noise2(ground*.86)+noise2(ground*1.97)*.38+noise2(ground*6.)*.12;
    float cracks=smoothstep(.105,.465,h)*smoothstep(.39,.835,arm.r);
    ao=(.35+.65*smoothstep(.19,.949,arm.r))*(.51+.49*cracks)*(.52+.48*pits);
    ao=mix(ao,.98,face);
    cracks=mix(cracks,1.,face);
    float grain=clamp(.99+2.51*(pave.g-.443)+2.25*(chips.g-.29)+1.17*(patina.g-.29),.22,2.2);
    grain=mix(grain,1.,face);
    base=vec3(.093,.087,.091)*grain*(.84+.22*longNoise);
    base*=1.+(pave-pave.g-vec3(.028,0.,-.067))*.96;
    base=mix(base,vec3(.082,.086,.026),smoothstep(.63,1.18,longNoise)*(1.-cracks)*.92);
    float puddle=longNoise+1.61*(chips.g-.27)-.33*(h-.61)-1.1*(arm.g-.96);
    wet=smoothstep(.53,.984,puddle)*smoothstep(.04,.39,h);
    float pool=smoothstep(.8,1.095,puddle);
    base*=1.-.419*wet;
    rough=mix(.42,.095,wet);
    vec2 slopes=normalXY(stoneN,uv)*.66 + normalXY(rockN,micro)*.23
      +mat2(.24,-.97,.97,.24)*normalXY(rockN,small)*.186;
    vec2 sunUV=ground/10.98+.5;
    vec3 ornament=solarMetal(clamp(sunUV,0.,1.));
    float disc=1.-smoothstep(.493,.501,length(sunUV-.5));
    float inlay=smoothstep(.062,.337,ornament.r)*disc;
    float wear=clamp(( .36+.64*cracks)*(.64+.36*pits)*(.64+.37*grain),.15,1.);
    float incised=smoothstep(.04,.15,ornament.r)*disc;
    ao*=1.-(incised-inlay)*.94;
    vec3 gilding=mix(ornament*ornament,ornament,.36)*vec3(.697,.602,.545);
    base=mix(base,gilding*wear,inlay);
    rough=mix(rough,.241,inlay);
    metal=inlay*.89;
    wet*=1.-.76*inlay;
    slopes*=mix(1.,.44,inlay)*(1.-face*.79);
    vec2 e=vec2(1./1254.,0.);
    vec2 bevel=vec2(solarMetal(sunUV-e).r-solarMetal(sunUV+e).r,
                     solarMetal(sunUV-e.yx).r-solarMetal(sunUV+e.yx).r);
    slopes+=bevel*.38*inlay;
    slopes*=1.-.81*pool*(1.-inlay);
    slopes+=drip(ground)*(.18+.82*wet);
    n=normalize(vec3(slopes.x,1.,-slopes.y));
    float fresnel=pow(1.-clamp(dot(view,n),.0,1.),4.);
    float fl=(.104+.69*fresnel)*(.18+1.36*wet)+.093*metal;
    vec3 planar=wetReflection(p,n,clamp(rough*8.-.3,.4,3.));
    env+=planar*fl*ao*mix(vec3(1.),vec3(1.,.68,.27),metal);
    env+=vec3(.015,.023,.035)*(.33+fresnel)*(.21+wet)*ao;
    // Broad overhead strip reflected in the chased edge, broken by age and wear.
    vec3 R=reflect(-view,n);
    float shine=pow(max(0.,dot(R,normalize(vec3(-.36,.52,-.79)))),11.);
    env+=base*metal*(.071+.58*shine)*wear;
    float cut=pow(max(.0,dot(R,normalize(vec3(-.055,.58,-.813)))),108.);
    env+=vec3(1.,.741,.39)*metal*cut*wear*.55;
    vec3 sheen=vec3(.068,.108,.197)*pow(max(.0,dot(R,normalize(vec3(-.36,.48,-.795)))),52.);
    sheen+=vec3(.16,.31,.62)*pow(max(.0,dot(R,normalize(vec3(.69,.41,-.599)))),61.);
    env+=sheen*ao*wet*(.18+.82*pool)*(.26+.74*smoothstep(3.6,7.4,length(ground)));
    // A broken strip of cool light across the wet facets of the paving.
    vec3 clerestory=normalize(vec3(.31,.30,-.88));
    float skySpot=pow(max(.0,dot(R,clerestory)),138.);
    float rightLight=pow(max(.0,dot(R,normalize(vec3(-.15,.73,-.66)))),181.);
    float water=wet*sq(.3+1.1*patina.g)*ao;
    env+=vec3(.42,.64,.94)*(skySpot+rightLight)*water;
  #endif
  #ifdef SOLID
    vec3 an=abs(n);
    vec3 side=(an.x>an.z?vec3(0.,0.,-sign(n.x)):vec3(sign(n.z),0.,0.));
    if(an.y>max(an.x,an.z))side=vec3(1.,0.,0.);
    vec3 up=normalize(cross(n,side));
    side=normalize(cross(up,n));
    vec2 stoneUV=vec2(dot(p,side),dot(p,up));
    // Keep masonry UVs fixed on the axis-aligned walls.
    if(an.y>max(an.x,an.z))stoneUV=vec2(p.x,-p.z);
    else if(an.x>an.z)stoneUV=vec2(-sign(n.x)*p.z,p.y);
    else stoneUV=vec2(sign(n.z)*p.x,p.y);
    vec2 uv=stoneUV/3.93, detail=stoneUV/2.15;
    vec3 brick=texture2D(stoneMap,uv).rgb;
    vec3 chips=texture2D(rock,detail).rgb;
    float groove=texture2D(stoneARM,uv).r;
    float stain=clamp(.94+6.12*(brick.g-.317)+2.64*(chips.g-.275),.27,1.65);
    vec2 slopes=normalXY(stoneN,uv)*.76+normalXY(rockN,detail)*.37;
    n=normalize(n+side*slopes.x+up*slopes.y);
    ao=smoothstep(.2,.99,groove)*mix(.44,1.,smoothstep(.05,.24,chips.g));
    base=vec3(.116,.107,.099)*vPaint.rgb*stain;
    if(vPaint.a>.5){
      metal=.86; base=vPaint.rgb*(.24+.32*stain);
      rough=.28;ao=.64+.36*ao;
      env+=base*(.036+.33*pow(abs(dot(reflect(-view,n),normalize(vec3(-.7,.65,.2)))),8.));
    }
    if(vPaint.a>1.5){
      metal=0.;base=vPaint.rgb*.41;ao=.81;rough=.6;glow=vec3(.061,.02,.006);
    }
  #endif
  #if defined(BANNER) || defined(CARPET)
    vec2 clothUV=vUv;
    float idx=vPaint.a;
    #ifdef CARPET
      idx=0.; clothUV.y=fract(clothUV.y);
    #endif
    vec2 st=vec2((clamp(clothUV.x,.006,.994)+idx)/3.,clothUV.y);
    vec3 thread=texture2D(brocade,st).rgb;
    #ifdef BANNER
      float trim=abs(clothUV.y-.044);
      float border=max(1.-smoothstep(.002,.013,trim),1.-smoothstep(.002,.013,abs(trim-.024)));
      float dots=smoothstep(.67,.97,cos(clothUV.x*111.))*step(trim,.012);
      thread=mix(thread,vec3(.64,.42,.15),max(border,dots));
    #endif
    float embroidery=smoothstep(.26,.48,thread.g);
    base=thread*thread*vec3(1.31,1.,1.);
    #ifdef CARPET
      base*=.71+.74*texture2D(rock,p.xz*.41).g;
      base+=embroidery*vec3(.096,.038,.009);
      base+=vec3(.038,.004,.005);
    #endif
    #ifdef BANNER
      n=normalize(mix(gl_FrontFacing?n:-n,normalize(cross(dFdx(p),dFdy(p))),.76));
      base+=.008;
      glow+=base*.149;
      float fold=.81+.19*cos(vUv.x*29.+.7*sin(vUv.y*10.+uTime*.6));
      base*=fold;
    #endif
    metal=.22*embroidery;rough=.68-.32*embroidery;
    glow+=base*.18*embroidery;
  #endif
  #ifdef SEAL
    vec3 icon=solarMetal(vUv);
    if(icon.r<.102||length(vUv-.5)>.5) discard;
    base=icon*icon;metal=.92;rough=.26;glow=base*1.4;
  #endif
  float nv=max(.054,dot(n,view));
  float highWall=smoothstep(4.,15.5,p.y);
  vec3 sky=vec3(.355,.414,.58)*(.54+.46*max(0.,n.y))*(1.-highWall*.62);
  sky+=vec3(.10,.155,.237)*max(0.,dot(n,normalize(vec3(-1.,.58,.38))));
  sky+=vec3(.067,.046,.033)*(1.-abs(n.y));
  float poolLight=.055+.125*exp(-dot(p.xz,p.xz)*.023);
  sky+=vec3(.92,.88,.81)*poolLight;
  float localAO=.61+.39*smoothstep(0.,.91,p.y);
  #ifdef FLOOR
    localAO=mix(1.,.47,smoothstep(7.88,11.6,abs(p.x)));
    vec2 pier=vec2(abs(p.x)-10.42,mod(p.z+3.85,7.7)-3.85);
    localAO*=mix(.26,1.,smoothstep(.89,2.,length(pier)));
    if(abs(p.x)<5.86)localAO*=.5+.5*smoothstep(-17.23,-16.55,p.z);
  #endif
  vec3 diffuse=sky*localAO;
  vec3 spec=env;
  vec3 f0=mix(vec3(.038),base,metal);
  if(p.x<-.93){
    float vis=sunVisibility(p+.012*n);
    vec3 sun=transmission(p,max(2.,log2(max(1.,length(cameraPosition-p)*.5))))*cloudLight()*vis;
    sun*=.74+.26*smoothstep(.22,.86,noise2(p.xz*3.));
    float nl=max(0.,dot(n,sunDir));
    diffuse+=sun*(.76+nl*21.);
    vec3 halfV=normalize(view+sunDir);
    spec+=sun*f0*pow(max(.0,dot(n,halfV)),36.)*nl*22.;
  }
  // Each group of votives has its own area falloff, wick flicker and specular lobe.
  for(int i=0;i<24;i++){
    vec3 l=lamps[i].xyz-p;
    float d2=dot(l,l);
    if(d2>32.)continue;
    float lum=lamps[i].w*sq(max(0.,1.-d2/32.));
    vec3 ld=l*inversesqrt(max(d2,.0001));
    float nl=max(0.,dot(n,ld));
    diffuse+=fire*(lum*(.18+1.41*nl)/(.23+d2));
    vec3 hv=normalize(view+ld);
    float nh=max(dot(n,hv),0.);
    float a2=max(.004,sq(sq(rough))+.063/(1.+d2));
    float d=a2/sq(sq(nh)*(a2-1.)+1.);
    vec3 f=f0+(1.-f0)*pow(1.-max(0.,dot(view,hv)),5.);
    spec+=fire*f*lum*(d*nl*1.96)/((.48+d2)*(.18+nv));
    #ifdef FLOOR
      vec3 axis=normalize(vec3(l.x,0.,l.z));
      float align=sq(max(0.,dot(axis,normalize(vec3(-view.x,0.,-view.z)))));
      spec+=fire*(.11+wet)*(lum*pow(align,58.)/(1.+d2))*.91;
    #endif
  }
  vec3 lit=(base*diffuse*(1.-.34*metal)*ao+spec*sqrt(ao))*contact+glow;
  #ifdef FLOOR
    if(relic.w>0.){
      float r=length(p.xz-relic.xz);
      vec3 l=normalize(relic.xyz-p);
      float specular=pow(max(dot(n,normalize(l+view)),.0),mix(122.,21.,rough));
      lit+=vec3(1.,.495,.109)*relic.w*(base*.81+specular*(metal*.19+wet*.71+.056))*contact/(1.+r*r);
      float radius=length(p.xz-wave.xy);
      float band=radius-wave.z;
      float arc=exp(-abs(band)*4.)+.78*exp(-abs(band+.32)*10.);
      lit+=vec3(1.6,.69,.124)*wave.w*arc*(.41+noise2(p.xz*11.))*ao;
    }
  #endif
  gl_FragColor=vec4(lit,1.);
}
