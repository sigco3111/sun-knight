varying vec2 vUv;
uniform sampler2D colorTex, depthTex, lightTex;
uniform float exposure;
uniform vec2 focus;
uniform vec3 shock;
vec3 blurred(vec2 uv, float level,vec2 spread){
  vec3 c=textureLod(colorTex,uv+spread,level).rgb;
  c+=textureLod(colorTex,uv-spread,level).rgb;
  c+=textureLod(colorTex,uv+vec2(spread.x,-spread.y),level).rgb;
  c+=textureLod(colorTex,uv+vec2(-spread.x,spread.y),level).rgb;
  return c*.25;
}
vec3 film(vec3 x){
  x=max(x,vec3(.0));
  vec3 f=(x*(2.51*x+.031))/(x*(2.43*x+.59)+.14);
  return clamp(f,0.,1.);
}
void main(){
  vec2 uv=vUv;
  vec2 px=1./vec2(textureSize(colorTex,0)), t=1./vec2(textureSize(lightTex,0));
  vec3 c=textureLod(colorTex,uv,0.).rgb;
  // Keep silhouettes sharp at the point of contact. The short outward
  // streak only affects the scene beyond the two fighters, never the HUD.
  if(shock.z>.025){
    vec2 d=uv-shock.xy;
    float r=length(d*vec2(px.y/px.x,1.));
    float amount=min(1.,shock.z)*smoothstep(.14,.6,r);
    vec2 v=d*amount*.029;
    vec3 radial=textureLod(colorTex,uv-v*.19,0.).rgb;
    radial+=textureLod(colorTex,uv-v*.42,.42).rgb;
    radial+=textureLod(colorTex,uv-v*.70,.82).rgb;
    radial+=textureLod(colorTex,uv-v,1.12).rgb;
    c=mix(c,radial*.25,.73*amount);
    c*=1.-.19*amount;
  }
  vec4 light=texture2D(lightTex,uv)*.32;
  light+=.17*texture2D(lightTex,uv+t*vec2(.45,.83));
  light+=.17*texture2D(lightTex,uv-t*vec2(.45,.83));
  light+=.17*texture2D(lightTex,uv+t*vec2(-.83,.45));
  light+=.17*texture2D(lightTex,uv-t*vec2(-.83,.45));
  vec3 fine=textureLod(colorTex,uv,1.).rgb;
  c+=clamp(c-fine,-.22*c,.22*c)*.21;
  c=c*light.a+light.rgb;
  float z=.15/(1.-texture2D(depthTex,uv).r*(1.-.15/96.));
  // Use the HDR pyramid to soften only the distant background in the
  // character shots. Foreground detail stays sharp as the camera orbits.
  if(focus.y>0. && z>focus.x+.65){
    float amount=focus.y*smoothstep(.65,6.,z-focus.x);
    float radius=max(1.,amount*float(textureSize(colorTex,0).y)*.0078);
    float level=max(.0,log2(radius)-.64);
    vec3 farLight=blurred(uv,level,px*radius*.4);
    c=mix(c,(.93*farLight*light.a+light.rgb)*.83,smoothstep(.0,.27,amount));
  }
  float fog=smoothstep(6.,58.,z);
  c=mix(c,vec3(.072,.093,.14),fog*.115);
  vec3 inner=blurred(uv,2.27,px*2.14);
  vec3 mid=blurred(uv,4.14,px*7.7);
  vec3 outer=blurred(uv,5.65,px*22.3);
  c+=max(inner-.165,vec3(0.))*.052+max(mid-.099,vec3(0.))*.072+max(outer-.096,vec3(0.))*.069;
  float vignette=dot(uv-.5,uv-.5);
  c*=1.-.53*vignette;
  c=film(c*exposure);
  c=pow(c,vec3(.454545));
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  c+=(dither-.5)*.006;
  gl_FragColor=vec4(c,1.);
}
