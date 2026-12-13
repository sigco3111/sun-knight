attribute vec4 paint;
varying vec4 vPaint;
varying float pierCoverage;
varying vec3 vP, vN;
varying vec2 vUv;
uniform float uTime;
#ifdef FLOOR
uniform sampler2D pavingHeight;
#endif
void main(){
  vPaint=paint;
  // A standard and its supporting pier should fade as a single object as
  // the eye approaches the column. Keep the window behind them intact.
  vec2 origin=modelMatrix[3].xz;
  pierCoverage=-1.;
  if(abs(origin.x)>9. && abs(origin.x)<10.65){
    vec2 pier=vec2(sign(origin.x)*10.42,round(origin.y/7.7)*7.7);
    float d=length(cameraPosition.xz-pier);
    float side=sign(pier.x)*cameraPosition.x;
    float threshold=10.35-1.8*(1.-smoothstep(10.,15.,d));
    pierCoverage=smoothstep(5.5,7.2,d)*(1.-smoothstep(threshold-.85,threshold,side));
  }
  vUv=uv;
  vec3 p=position;
  #ifdef BANNER
    float w=1.-uv.y;
    p.z+=w*w*(.108*sin(1.67*uTime+5.*uv.x+3.*w+paint.a)+.06*sin(2.53*uTime+8.7*uv.x-w*4.6)+.16);
    p.x+=.064*w*sin(1.17*uTime+w*3.+paint.a*6.);
  #endif
  vP=(modelMatrix*vec4(p,1.)).xyz;
  #ifdef FLOOR
    float h=textureLod(pavingHeight,vec2(vP.x,-vP.z)/7.62+vec2(.104,.227),1.1).r;
    float seal=smoothstep(.85,1.18,length(vP.xz));
    vP.y=mix(.015,(h-.638)*.085,seal);
  #endif
  vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
