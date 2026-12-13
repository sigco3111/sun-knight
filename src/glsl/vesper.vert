#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
varying vec3 vP,vN,vRest;
varying vec2 vUv;
varying vec4 vT;
varying float vAO;
#ifdef INSIGNIA
varying vec3 vPaint;
#endif
void main(){
  vec3 transformed=position,objectNormal=normal;
  #ifdef INSIGNIA
  vPaint=color.rgb;
  vT=vec4(0.);
  vAO=1.;
  #else
  vec3 objectTangent=tangent.xyz;
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vT=vec4(mat3(modelMatrix)*objectTangent,tangent.w);
  vAO=color.r;
  #endif
  vRest=position;
  vP=(modelMatrix*vec4(transformed,1.)).xyz;
  vN=mat3(modelMatrix)*objectNormal;
  vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
