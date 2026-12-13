#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 res;
uniform float beat;
uniform sampler2D chart;
#define TAU 6.283185307
#define sat(x) clamp(x,0.,1.)
mat2 turn(float x){float c=cos(x),s=sin(x);return mat2(c,s,-s,c);}
float hash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float nebula(vec2 p){
    float val=0.,weight=.51;
    for(int i=0;i<6;i++){
        val+=weight*noise(p);
        p=mat2(1.65,1.22,-1.22,1.65)*p+10.1;
        weight*=.5;
    }
    return val;
}
float edge(float d, float w){return 1.-smoothstep(w*.3,w*1.6,abs(d));}
float bell(float p,float w){return exp(-p*p/(w*w));}
vec3 flare(vec2 p){
    vec2 a=abs(p);
    float star=pow(1.+31.*length(p),-4.)*9.;
    float streak=bell(p.y,.00085+a.x*.004)*exp(-a.x*4.3)
                +.38*bell(p.x,.0013+a.y*.012)*exp(-a.y*26.);
    return vec3(1.,.80,.4)*(star+streak*1.28)+vec3(1.,.37,.08)*exp(-6.*length(p))*.83;
}
float tick(float a,float n,float k){
    return 1.-smoothstep(.004,k,abs(fract(n*(a/TAU)+.5)-.5));
}
void main(){
    float t=beat/60.;
    float tall=step(res.x,res.y);
    vec2 p=(gl_FragCoord.xy-res*.5)/min(res.x,res.y);
    float before=smoothstep(-1.08,-.025,t);
    float hit=max(t,0.),fly=1.-exp(-hit*5.3);
    float rush=pow(sat(hit/1.8),.59);
    float burst=exp(-abs(t)*(t<0.?25.:10.5));
    float r=length(p);
    float a=atan(p.y,p.x);
    vec2 n=p/max(r,.00001);
    float R=.305-.058*before+(.283-.052*tall)*fly+.039*rush+.005*sin(.8*hit);
    float d=r-R;
    float outer=smoothstep(-.0015,.0015,d);
    float f=nebula(p*2.8+vec2(.31,-.045*t));
    float storm=nebula(p*4.65+vec2(.08*t,.6*f-.09*t)+1.62*f);
    float tendril=nebula(n*6.85+vec2(1.7,.9)*d*.87+.06*t);
    float folds=nebula(n*19.-d*vec2(1.5,-1.5)+f-.08*t);
    float wall=sat(1.-.55*r);
    vec3 c=mix(vec3(.002,.003,.009),vec3(.022,.040,.072),pow(storm,1.3));
    c+=vec3(.12,.051,.012)*max(0.,(storm+f-.82)*.68)*wall;
    vec3 amber=vec3(1.04,.486,.112), pearl=vec3(1.,.857,.59);
    // The stellar limb, fine radial rays and tangled hot gas share one radius.
    float radial=pow(max(.0,tendril*folds),1.9);
    float jets=pow(noise(n*159.+d*4.+t*.22),3.)*.24+.75*pow(folds,3.);
    float ledge=pow(max(0.,noise(n*55.+f*4.+t*.15)),3.);
    float intensity=.19+.86*before+1.84*burst-.87*fly;
    float arc=pow(sat(dot(n,vec2(cos(1.9-1.34*before),sin(1.9-1.34*before)))*.5+.5),5.);
    float radiance=((.11+jets)*.55+1.76*radial)*exp(-abs(d)*(7.4-1.87*jets));
    radiance+=exp(-abs(d)*(65.-33.*folds-17.*ledge))*(.25+.82*tendril+.38*ledge);
    radiance+=.47*exp(-abs(d)*5.)*pow(storm,2.2);
    c+=intensity*outer*amber*radiance*(.72+arc);
    c+=intensity*pearl*((.72+.48*ledge)*edge(d,.00112)+.92*bell(d,.0041)*outer);
    c+=intensity*amber*(.12+.34*arc)*exp(-abs(d)*17.);
    c*=mix(1.,.53+.18*f,1.-smoothstep(-.11,.0,d));
    // The actual floor engraving: turn the calendar and fluted rim independently.
    float size=mix(.51,mix(.784,.705,tall),fly)+.021*rush;
    vec2 uv=p/size;
    float l=length(uv);
    float band=mix(.088,-.075,smoothstep(.782,.803,l));
    float z=band*t+.12*(1.-fly)*sign(band);
    vec2 st=turn(z)*uv*.500+vec2(.498,.528);
    vec3 glyph=texture(chart,st).rgb*step(max(abs(st.x-.5),abs(st.y-.5)),.499);
    float graze=pow(.5+.5*cos(2.*a+2.43-t*.78),5.);
    float visibility=(.18+.67*fly)*(.13+.42*graze+burst)*smoothstep(.34,.90,l);
    visibility*=.54+.7*storm;
    visibility+=.037*fly;
    c+=glyph*vec3(.77,.66,.51)*visibility;
    float ring=edge(l-1.003,.00122)+.45*edge(l-1.025,.00079)+.39*edge(l-.631,.001);
    ring+=tick(a-t*.061,180.,.087)*step(.983,l)*step(l,.996);
    ring+=tick(a+t*.08,72.,.038)*step(1.031,l)*step(l,1.074);
    ring+=tick(a+t*.08,12.,.008)*step(1.026,l)*step(l,1.101);
    c+=amber*ring*(.12+.52*graze)*(.39+.52*fly);
    // Small-scale moving smoke, grain, and a prismatic corona highlight.
    c+=vec3(.24,.095,.026)*max(0.,storm-.38)*smoothstep(.18,.7,r)*(.52+tendril);
    float theta=1.92-before*1.36+.44*fly+.24*t;
    vec2 lamp=vec2(cos(theta),sin(theta))*R;
    c+=flare(p-lamp)*(.07+before*before*1.54+burst*3.15)*(1.-.967*fly);
    c+=flare(p+lamp)*(.19+burst)*(.92-.84*fly);
    c+=amber*bell(r-.245-hit*1.46,.012+.17*hit)*exp(-hit*8.)*step(0.,t)*1.69;
    c+=(amber+.34)*burst*(.16+3.7*exp(-4.7*r));
    c+=vec3(.114,.074,.022)*bell(p.y,.053)*exp(-p.x*p.x*.57)*(.6+burst*5.);
    // A quiet band for the wordmark. Keep detail near the rim.
    c*=1.-fly*.66*(1.-smoothstep(.18,.81,r))*bell(p.y+.049,.26);
    c*=sat(1.16-.46*r);
    c=1.-exp(-c*1.28);
    c=pow(max(c,0.),vec3(.845,.88,.89));
    c+=(hash(gl_FragCoord.xy+floor(beat*.34))-.5)*.018;
    frag=vec4(c,1.);
}
