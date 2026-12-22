'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
const models={scan:{file:'portrait.glb',parts:[],rigs:[]},gnm:{file:'gnm.glb',parts:[],rigs:[]},body:{file:'body.bin',parts:[],rigs:[]},play:{file:'body.bin',parts:[],rigs:[]},fling:{file:'body.bin',parts:[],rigs:[]},keeper:{file:'body.bin',parts:[],rigs:[]},lift:{file:'body.bin',parts:[],rigs:[]}};
const games={play:b=>createWallGame(b),fling:b=>createFlingGame(b),keeper:b=>createKeeperGame(b),lift:b=>createLiftGame(b)};
let current=models.gnm,parts=current.parts;
let yaw=0,pitch=0,scale=1,mode=0,spinning=false,performing=false,clock=0,program,offset=0;
// Camera-space lighting. The worker uses the same direction as the shader.
const lights=[
 {name:'Studio',key:[-.52,.61,.84]},
 {name:'Golden Hour',key:[.93,.24,.47]},
 {name:'Noir',key:[-1,.54,.33]}
];
let lighting=0;
let occlusion=null,poseVersion=0;
const uniforms=new Map();
function loc(name){
 let id=uniforms.get(name);
 if(id===undefined)uniforms.set(name,id=gl.getUniformLocation(program,name));
 return id;
}
function shader(p,kind,src){
 const sh=gl.createShader(kind); gl.shaderSource(sh,'#version 300 es\n'+src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh);
}
// The same shaders draw the portrait and the full figure. Each has its own
// camera, shadow scale and way of placing a vertex.
const HEAD_VIEW={distance:.71,near:.1714,far:3.6,span:.54,range:.3,grain:1,centre:'vec3(0.,.023,0.)',lift:.023};
function buildProgram(view){
 const f=x=>x.toFixed(6),figure=view!==HEAD_VIEW,{near:n,far}=view;
 const defines=`#define DISTANCE ${f(view.distance)}
 #define SPAN ${f(view.span)}
 #define RANGE ${f(view.range)}
 #define GRAIN ${f(view.grain)}
 #define CENTRE ${view.centre}
 #define LIFT ${f(view.lift)}
 #define DEPTH_A ${f((far+n)/(far-n))}
 #define DEPTH_B ${f(2*far*n/(far-n))}
 ${figure?'#define FIGURE':''}
`;
 const p=gl.createProgram();
 shader(p,gl.VERTEX_SHADER,defines+(figure?'uniform vec2 lens;uniform vec3 origin,sway;uniform mat4 place;'+SKELETON:'')+`
 layout(location=0) in vec3 p;
 layout(location=1) in vec3 n;
 layout(location=2) in vec2 uv;
 layout(location=3) in vec3 rest;
 layout(location=4) in float jaw;
 uniform vec4 camera;
 uniform highp int surface;
 uniform mat4 head,neck;
 out vec3 strand;
 uniform vec3 eyeL,eyeR;
 out vec3 eye,cornea;
 out vec2 socket;
 out vec3 local;
 out vec3 bindPoint;
 #ifdef FIGURE
 out vec3 pattern;
 #endif
 flat out float lowerTooth;
 uniform vec2 frame;
 centroid out vec2 tex;
 out vec3 normal;
 out vec3 position;
 uniform highp sampler2D aoMap;
 uniform int aoBase;
 uniform vec2 viewport;
 out vec2 ao;
 out float coverage;
 // Overall shape of the hair, flattening smoothly below the ears.
 vec3 volume(vec3 p){
  float h=p.y-.009;
  return normalize(vec3(p.x*1.4,.5*(h+sqrt(h*h+.0016))-.038,p.z));
 }
 vec3 turn(vec3 a){
 float s=sin(camera.x),c=cos(camera.x),d=sin(camera.y),f=cos(camera.y);
 vec3 b=vec3(c*a.x+s*a.z,a.y,c*a.z-s*a.x);
 return vec3(b.x,f*b.y-d*b.z,d*b.y+f*b.z);
 }
 #ifdef FIGURE
 mat4 limb;
 // Directions on the head go through its joint before the camera.
 vec3 facing(vec3 a){return turn(mat3(limb)*(mat3(place)*a));}
 #else
 #define facing turn
 #endif
 void main(){
 #ifdef FIGURE
 limb=surface==-6?mat4(1.):skeleton();pattern=p;
 #endif
 vec3 point=p;
 normal=facing(n);tex=uv;
 #ifdef FIGURE
 // A stretched sleeve needs the inverse transpose. Cofactors also work
 // at a folded elbow, where a blend of joints may be nearly singular.
 if(surface<0&&surface!=-6){
  vec3 a=limb[0].xyz,b=limb[1].xyz,c=limb[2].xyz;
  normal=turn(mat3(cross(b,c),cross(c,a),cross(a,b))*n);
 }
 #endif
 strand=vec3(0.);bindPoint=rest;
 if(surface==9){point=(neck*vec4(p,1.)).xyz;normal=facing(mat3(neck)*n);}
 else if(surface==4){
  point=(head*vec4(p,1.)).xyz;
  normal=facing(mat3(head)*n);
  strand=facing(mat3(head)*rest);
  // Use the overall volume for broad light and individual strands for glints.
  bindPoint=facing(mat3(head)*volume(p));
 }else if(surface==10){
  point=(head*vec4(p,1.)).xyz;
  strand=facing(mat3(head)*rest);
  normal=bindPoint=facing(mat3(head)*volume(p));
 }else if(surface==11){
  // Moustache and brows arrive already posed with the skin.
  strand=facing(rest);
  vec3 q=transpose(mat3(head))*(p-head[3].xyz);
  normal=bindPoint=facing(mat3(head)*normalize(vec3(q.x*1.5,q.y*.1,q.z)));
 }
 // Bind-space coordinates follow the eye through both joint rotations.
 vec3 centre=rest.x>0.?eyeL:eyeR;
 eye=(rest-centre)/.0056;
 vec3 delta=point-(head*vec4(centre,1.)).xyz;
 cornea=facing(delta);
 socket=(transpose(mat3(head))*delta).xy/.0056;
 local=transpose(mat3(head))*(point-head[3].xyz);
 lowerTooth=step(.001,-jaw);
 #ifdef FIGURE
 vec3 world=(place*vec4(point,1.)).xyz+shift*shiftScale;
 if(surface==4||surface==10)world+=(transpose(mat3(limb))*sway)*smoothstep(.02,-.10,p.y);
 point=(limb*vec4(world,1.)).xyz;
 #endif
 vec3 pos=turn(point-CENTRE)+vec3(0.,LIFT+camera.w,0.);
 position=pos;
 float depth=DISTANCE-pos.z;
 gl_Position=vec4(pos.xy*frame*camera.z,DEPTH_A*depth-DEPTH_B,depth);
 #ifdef FIGURE
 gl_Position.xy+=lens*depth;
 #endif
 #ifdef FIGURE
 if(surface==-6)tex=p.xz;
 #endif
 int texel=gl_VertexID+aoBase;
 ao=aoBase<0?vec2(1.):min(texelFetch(aoMap,ivec2(texel%1024,texel/1024),0).rg,1.);
 coverage=1.;
 if(surface>=10){
  // Turn the ribbon towards the camera, at least about a pixel wide.
  vec2 along=strand.xy/depth+pos.xy*strand.z/(depth*depth);
  along/=max(length(along),1e-6);
  float px=n.y*frame.y*camera.z/depth*viewport.y*.5;
  float wide=max(px,.62);
  coverage=min(px/wide,1.)*n.z;
  gl_Position.xy+=vec2(-along.y,along.x)*n.x*wide/(viewport*.5)*depth;
 }
 }`);
 shader(p,gl.FRAGMENT_SHADER,defines+`
 precision highp float;
 uniform sampler2D img;
 uniform highp sampler2D occluders;
 uniform mat3 lightSpace;
 uniform vec3 keyDirection;
 uniform bool floatingHead;
 uniform int lighting;
 // Shadows come from the live depth map, or from traced rays in HD stills.
 uniform bool shadowed,traced;
 uniform bool clayOcclusion;
 in vec2 ao;
 in float coverage;
 uniform float verticalShift;
 uniform int mode;
 uniform vec4 mat;
 uniform highp int surface;
 in vec3 eye,cornea;
 in vec2 socket;
 in vec3 local;
 in vec3 bindPoint;
 #ifdef FIGURE
 in vec3 pattern;
 uniform bool keeper,bellhop;
 #endif
 flat in float lowerTooth;
 uniform vec4 lids;
 uniform vec2 lips;
 in vec3 strand;
 centroid in vec2 tex;
 in vec3 normal,position;
 out vec4 frag;
 // Depth increases toward the light. Use a slope bias on grazing surfaces.
 float shadowDepth(vec2 uv){
  float d=texture(occluders,uv).r;
  return traced?d:RANGE*(1.-2.*d);
 }
 float contact(float ndl){
  vec3 p=lightSpace*(position-vec3(0.,LIFT+verticalShift,0.));
  vec2 uv=p.xy/SPAN+.5;
  float z=p.z+GRAIN*((traced?.00048:.0007)+(traced?.0011:.0017)*(1.-ndl));
  if(surface==4||surface>=10){
   // Light filters through the outer hairs before the locks block it.
   float sum=0.;
   for(int i=0;i<4;i++)sum+=smoothstep(.0006*GRAIN,.009*GRAIN,shadowDepth(uv+vec2(i&1,i>>1)*.004-.002)-z);
   return sum*.25;
  }
  // Search both sides of a shadow edge before choosing the penumbra.
  // A single centre ray would leave a hard outline at the hairline.
  float gap=0.;
  // Rotate the live samples per pixel. Fewer taps then blend into a soft edge.
  float turnBy=traced?0.:6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  int taps=traced?32:16;
  vec2 disc=vec2(cos(turnBy),sin(turnBy));
  const mat2 stepAngle=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<9;i++){
   float r=.0035*GRAIN*sqrt(float(i)/8.);
   gap+=clamp(shadowDepth(uv+disc*r/SPAN)-z-r*(1.-ndl),0.,.030*GRAIN);
   disc=stepAngle*disc;
  }
  if(!traced&&gap==0.)return 0.;
  float radius=clamp(.0011*GRAIN+gap*(lighting==0?.040:.024),.0011*GRAIN,.005*GRAIN);
  float amount=0.;
  for(int j=0;j<32;j++){
   if(j>=taps)break;
   float r=radius*sqrt((float(j)+.5)/float(taps));
   float d=shadowDepth(uv+disc*r/SPAN)-z;
   amount+=smoothstep(.0,.00065*GRAIN,d-r*(1.-ndl)*1.75);
   disc=stepAngle*disc;
  }
  return amount/float(taps);
 }
 // Height of the knitted collar in millimetres. See portraitShape in hair.js.
 float collar(vec3 mm){
  vec2 q=normalize(vec2(mm.z+4.,mm.x));
  return -86.75-23.5*q.x-6.75*(2.*q.x*q.x-1.);
 }
 // Relief from the colour map: pores, whiskers and knitted ribs.
 vec3 relief(vec3 N,float amount){
  vec2 du=dFdx(tex),dv=dFdy(tex);
  const vec3 y=vec3(.25,.65,.1);
  float h=dot(texture(img,tex).rgb,y);
  vec2 slope=vec2(dot(texture(img,tex+du).rgb,y),dot(texture(img,tex+dv).rgb,y))-h;
  slope=clamp(slope,-.12,.12);
  vec3 px=dFdx(position),py=dFdy(position),a=cross(py,N),b=cross(N,px);
  float det=dot(px,a);
  return normalize(abs(det)*N-amount*sign(det)*(slope.x*a+slope.y*b));
 }
 #ifdef FIGURE
 uniform vec4 soles;
 uniform vec2 lifted;
 float grainOf(vec2 p){return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453);}
 // Bend the normal by a height in metres worked out in the shader.
 vec3 crumple(vec3 N,float h){
  vec3 px=dFdx(position),py=dFdy(position),a=cross(py,N),b=cross(N,px);
  float det=dot(px,a);
  return normalize(abs(det)*N-sign(det)*(dFdx(h)*a+dFdy(h)*b));
 }
 // Ribs fade out as they shrink towards a pixel.
 float ribs(float angle,float count){
  float w=count*length(fwidth(normalize(tex)));
  return cos(angle*count)*(1.-smoothstep(.6,1.9,w));
 }
 // The figure's clothes and hands. tex holds the direction around the limb and
 // bindPoint how far along it a point lies. See tools/build_body.py.
 vec4 dressed(vec3 N,vec3 V,vec3 L){
  bool warm=lighting==1,noir=lighting==2;
  vec3 lamp=warm?vec3(1.55,.87,.42):vec3(1.04,1.,.97),bounce=warm?vec3(.87,.83,1.04):vec3(.91,.96,1.09);
  vec3 c=bindPoint;
  float around=atan(tex.y,tex.x);
  vec3 ink=vec3(.008,.018,.054),lime=vec3(.76,.98,.022),chalk=vec3(.91,.88,.74);
  vec3 pigment=vec3(.5),face=N;
  float cloth=1.,sheen=0.,shine=0.;
  if(surface==-1){
   bool sleeve=c.x>-.95;
   float band=sleeve?smoothstep(-.058,-.052,c.x):1.-smoothstep(.052,.058,c.y);
   float yoke=c.z>-.9?smoothstep(-.139,-.135,c.z):0.;
   band=max(band,yoke);
   float r=ribs(around,sleeve?mix(34.,30.,band):mix(120.,112.,band));
   float fold=.0016*sin(c.x*62.+2.*sin(around*2.))*float(sleeve)*(1.-band)*(.35+.65*sin(around+c.x*9.));
   vec2 p=pattern.xy;
   float front=step(.035,pattern.z)*(1.-float(sleeve));
   float zip=front*(1.-smoothstep(.005,.008,abs(p.x)))*smoothstep(2.09,2.10,p.y);
   float drape=.0026*sin(61.*c.y+2.4*cos(around*2.8))*exp(-21.*(c.y-.10)*(c.y-.10))*(1.-band);
   N=crumple(N,(.0009+.0010*band)*r+fold+drape+.0018*zip);
   pigment=vec3(.014,.026,.051)*(1.+.32*r)*(1.-.22*band);
   float trim=step(.035,-c.x)*step(-c.x,.043)*float(sleeve);
   pigment=mix(pigment,vec3(.31,.34,.36),trim);
   pigment=mix(pigment,vec3(.11,.14,.16)*(.78+.21*sin(1340.*p.y)*(1.-smoothstep(.001,.004,fwidth(p.y)))),zip);
   float tag=front*(1.-smoothstep(.008,.010,abs(p.x-.006)))*step(abs(p.y-2.277),.019);
   pigment=mix(pigment,vec3(.93,.19,.025),tag);
   // A small woven globe on the chest, in the space of the unposed knit.
   vec2 badge=(p-vec2(.082,2.147))*vec2(36.,33.);
   float mark=min(abs(length(badge)-.93),abs(length(badge*vec2(1.9,1.))-.91));
   mark=min(mark,max(abs(badge.y-.13*badge.x*badge.x),abs(badge.x)-.88));
   if(keeper){
    float chevron=p.y-abs(p.x)*.42;
    float panel=float(sleeve)*step(c.x,-.67)+float(!sleeve)*smoothstep(2.18,2.19,chevron);
    pigment=mix(lime,ink,clamp(panel+band,0.,1.));
    if(sleeve&&abs(c.x+.62)<.012||!sleeve&&abs(chevron-2.14)<.009)pigment=ink;
    if(!sleeve&&abs(chevron-2.175)<.01)pigment=chalk;
    if(front>.5&&abs(p.x-.006)<.019&&abs(p.y-1.953)<.091)pigment=ink;
    if(front>.5&&abs(p.y-2.017-p.x*.62)<.018&&abs(p.x+.019)<.023)pigment=ink;
    pigment*=1.+.065*r;
   }
   if(bellhop){
    // Double-breasted scarlet tunic, with piping at cuffs and hem.
    vec3 gold=vec3(1.,.55,.098);
    float braid=float(sleeve&&abs(c.x+.074)<.011||!sleeve&&abs(p.y-1.694)<.009);
    pigment=mix(vec3(.67,.024,.042),vec3(.165,.01,.025),band)*(1.+.13*r);
    if(front>.5){
     float d=abs(abs(p.x)-.066);
     float buttons=length(vec2(d,mod(p.y-1.72,.105)-.0525));
     if(p.y>1.73&&p.y<2.22&&buttons<.016){braid=1.;shine=.31;}
     if(abs(p.x-.093)<.004&&p.y<2.23)braid=.78;
    }
    if(!sleeve&&abs(p.y-2.24)<.009)braid=.87;
    pigment=mix(pigment,gold,braid);
   }else pigment=mix(pigment,keeper?ink:chalk,front*(1.-smoothstep(.06,.16,mark)));
   sheen=.033;
  }else if(surface==-3){
   float knee=exp(-90.*c.x*c.x),hem=exp(-60.*c.y*c.y);
   float h=.0034*knee*sin(c.x*88.+3.*sin(around))*(.5+.5*cos(around-1.6))+.0026*hem*sin(c.y*74.+2.4*sin(around+1.));
   N=crumple(N,h);
   float edge=1.-smoothstep(.0,.0016,abs(c.y-.022));
   float weave=.94+.12*grainOf(vec2(around*170.,c.y*900.))*(1.-smoothstep(.2,1.4,fwidth(c.y*900.)));
   pigment=vec3(.215,.172,.118)*weave*(1.-.28*edge*step(c.y,.03));
   float seam=1.-smoothstep(.018,.038,abs(abs(tex.x)-1.));
   if(keeper){
    pigment=mix(ink,lime,step(.965,abs(tex.x))*step(.15,abs(c.z)));
    if(abs(c.x)<.14)pigment*=.52;
   }else if(bellhop){
    pigment=mix(vec3(.025,.024,.055),vec3(.96,.44,.06),step(.955,abs(tex.x))*step(.15,abs(c.z)));
   }else pigment*=1.-.18*seam;
   sheen=.022;
  }else if(surface==-4){
   float r=ribs(around,30.);
   N=crumple(N,.0007*r);
   float stripe=smoothstep(-.001,.001,c.y+.030)*smoothstep(-.001,.001,-.016-c.y)+smoothstep(-.001,.001,c.y+.058)*smoothstep(-.001,.001,-.044-c.y);
   pigment=mix(keeper?lime:vec3(.80,.105,.022),keeper?ink:chalk,stripe)*(1.+.12*r);
   sheen=.02;
  }else if(surface==-5){
   float sole=1.-smoothstep(.0205,.0215,c.x);
   float toe=smoothstep(.800,.806,c.y)*smoothstep(.030,.031,c.x);
   float laces=smoothstep(.35,.36,c.y)*(1.-smoothstep(.66,.67,c.y))*step(.052,c.x)*(1.-smoothstep(.50,.56,abs(c.z)));
   float lace=laces*smoothstep(-.1,.25,sin(c.y*104.)-.25*abs(c.z));
   pigment=mix(vec3(.62,.60,.555),vec3(.70,.68,.63),max(sole,toe));
   pigment*=1.-.42*exp(-pow((c.x-.0215)*900.,2.));
   pigment=mix(pigment,vec3(.80,.79,.76),lace);pigment*=1.-.35*laces*(1.-lace);
   float tread=1.-smoothstep(.007,.011,c.x);
   pigment=mix(pigment,ink,tread);
   if(c.y<.16&&c.x>.055)pigment=keeper?lime:ink;
   if(keeper&&max(sole,max(toe,lace))<.1)pigment=vec3(.99,.095,.025);
   N=crumple(N,.0022*lace);
   if(c.x>.0975&&c.y<.3)pigment*=.25;
   if(bellhop){pigment=mix(vec3(.032,.016,.023),vec3(.11,.054,.027),sole);}
   shine=bellhop?.24:.05;cloth=.6;
  }else{
   cloth=0.;
   pigment=vec3(.545,.292,.205);
   shine=.018;
  }
  float l=dot(N,L),key=max(0.,l),shadow=shadowed?contact(max(0.,dot(face,L))):0.;
  float open=ao.r,fill=max(0.,dot(N,normalize(vec3(-L.x,.18,.4))));
  float rim=pow(max(0.,dot(N,normalize(vec3(warm?-.65:.7,.33,-.6)))),3.),fres=pow(1.-max(dot(N,V),0.),3.);
  if(mode==1){
   vec3 clay=vec3(.71,.66,.58)*((.27+.22*fill+.16*N.y)*open+.70*key*(1.-.9*shadow))+(.19*rim+.03*fres)*open;
   return vec4(clay*mix(bounce,lamp,key),1.);
  }
  if(mode==3)return vec4(vec3(.016,.03,.029)*(.55+.6*key+.28*fill),1.);
  if(mode==2)return vec4(vec3(.48,.63,.57)*(.43+.52*key+.12*fill),1.);
  vec3 sky=mix(vec3(.29,.25,.23),vec3(.48,.5,.57),N.y*.5+.5);
  vec3 dim=mix(pow(vec3(open),vec3(.62,.92,1.)),vec3(open),cloth);
  vec3 soft=mix(vec3(max(0.,(l+.46)/1.46),max(0.,(l+.24)/1.24),max(0.,(l+.18)/1.18)),vec3(max(0.,(l+.12)/1.12)),cloth);
  vec3 lit=1.-shadow*mix(vec3(.74,.87,.90),vec3(.90),cloth);
  vec3 col=pigment*((sky+.16*fill)*bounce*(noir?.29:1.)*dim*1.05+lamp*soft*lit*(noir?1.6:warm?1.1:.83));
  col+=lamp*shine*pow(max(0.,dot(N,normalize(L+V))),26.)*(1.-shadow);
  col+=bounce*(sheen*fres+.03*rim)*(noir?.4:1.)*(.3+.7*open);
  // The inside of a sleeve or trouser leg.
  if(!gl_FrontFacing&&surface!=-2)col*=.22;
  return vec4(col,1.);
 }
 float ground(){
  // Shoes darken the floor where they touch it. The key light adds the rest.
  vec2 at=tex;
  float near=0.;
  for(int i=0;i<2;i++){
   vec2 d=(at-(i==0?soles.xy:soles.zw)-vec2(0.,.075))*vec2(8.5,4.6);
   float up=i==0?lifted.x:lifted.y;
   near=max(near,exp(-dot(d,d)*(1.-.6*smoothstep(.1,.6,up)))*(1.-smoothstep(.12,.9,up)));
  }
  float fade=1.-smoothstep(.75,1.55,length(at-(soles.xy+soles.zw)*.5));
  // Beyond the shadow map there is nothing to cast one.
  vec3 q=lightSpace*(position-vec3(0.,LIFT+verticalShift,0.));
  float key=max(abs(q.x),abs(q.y))<SPAN*.495&&abs(q.z)<RANGE*.98?contact(.55):0.;
  return (1.-(1.-.52*near)*(1.-(lighting==2?.55:.30)*key))*fade;
 }
 #endif
 void main(){
 #ifdef FIGURE
 if(surface==-6){frag=vec4(vec3(.02,.018,.015),ground());return;}
 #endif
 if(floatingHead && (surface==9 || (surface==5 && bindPoint.y < -.041-.056*smoothstep(.016,.099,bindPoint.z))))discard;
 if(surface==6){frag=vec4(lighting==2?vec3(.075):vec3(.155,.103,.086),.57);return;}
 vec3 N=normalize(normal),V=normalize(vec3(0.,0.,DISTANCE)-position);
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(keyDirection),H=normalize(L+V);
 #ifdef FIGURE
 if(surface<0){
  vec4 c=dressed(N,V,L);
  if(lighting==2&&mode<2)c.rgb=vec3(pow(max(0.,dot(c.rgb,vec3(.25,.66,.09))),1.08)*1.16);
  frag=vec4(pow(max(c.rgb,vec3(0.)),vec3(1./2.2)),1.);
  return;
 }
 // The jumper covers the cut edge of the portrait's neck.
 if(surface==5&&bindPoint.y<-.150)discard;
 #endif
 bool warm=lighting==1,noir=lighting==2;
 vec3 lamp=warm?vec3(1.55,.87,.42):vec3(1.04,1.,.97);
 vec3 bounce=warm?vec3(.87,.83,1.04):vec3(.91,.96,1.09);
 vec3 kicker=normalize(vec3(warm?-.65:.7,.33,-.6));
 float key=max(0.,dot(N,L)),fill=max(0.,dot(N,normalize(vec3(-L.x,.18,.4))));
 float rim=pow(max(0.,dot(N,kicker)),3.);
 float fres=pow(1.-max(dot(N,V),0.),3.);
 vec3 C=texture(img,tex).rgb;
 float gloss=pow(max(dot(N,H),0.),mix(120.,16.,mat.a));
 vec3 base=pow(C,vec3(2.2))*mat.rgb;
 float shadow=shadowed?contact(key):0.;
 float open=clayOcclusion?ao.r:ao.g;
 vec3 col=base*((.58+.17*fill+.10*N.y)*mix(1.,open,.7)+.44*key*(1.-.8*shadow))+vec3(.95,.9,.82)*(.059*rim+.013*fres)+(.012*gloss*(1.-mat.a));
 // The fitted mesh ships with flat-colour eyes and mouth interiors.
 if(surface==1){
   float r=length(eye.xy);
   float theta=atan(eye.y,eye.x+1e-7);
   float detail=1.-smoothstep(.04,.23,fwidth(r));
   float fibre=sin(57.*theta+3.*r)+.56*sin(91.*theta-7.*r)+.4*sin(128.*theta+6.*r);
   vec3 iris=mix(vec3(.046,.021,.011),vec3(.018,.011,.009),smoothstep(.44,.97,r));
   iris*=1.+.16*detail*fibre;
   iris*=1.-.6*smoothstep(.82,1.,r);
   iris=mix(vec3(.003,.002,.002),iris,smoothstep(.44,.5,r));
   vec3 sphere=normalize(cornea);
   float corner=smoothstep(1.,2.16,abs(socket.x));
   vec2 margins=bindPoint.x>0.?lids.xy:lids.zw;
   float x=socket.x*socket.x;
   float gap=(margins.x-local.y)*1000.-.64*x;
   float lower=(local.y-margins.y)*1000.-.31*x;
   float lid=1.-smoothstep(-.5,5.4,gap);
   float water=(1.-smoothstep(.05,.6,abs(lower-.35)))*(1.-corner);
   float exposed=smoothstep(.0,1.6,gap)*smoothstep(.0,1.,lower);
   vec3 white=mix(vec3(.36,.282,.25),vec3(.35,.155,.13),corner);
   white*=.4+.46*max(0.,dot(sphere,L));
   col=mix(iris,white,smoothstep(.98,1.09,r));
   col*=(1.-.68*lid)*(1.-.52*corner)*(.70+.30*exposed);
   col+=lamp*(.052+.095*pow(max(0.,dot(sphere,H)),14.))*water*(1.-lid);
   // The softbox stays in the room as the iris turns behind the cornea.
   vec3 R=reflect(-V,sphere);
   float aa=clamp(fwidth(R.x)*.42,.009,.1);
   vec2 glass=R.xy-L.xy*vec2(.69,.48);
   float window=length(glass*vec2(1.08,.83));
   float glint=1.-smoothstep(.062-aa,.125+aa,window);
   float sheen=exp(-8.*dot(glass,glass));
   float catchlight=exp(-75.*dot(R.xy+vec2(L.x*.7,-.16),R.xy+vec2(L.x*.7,-.16)));
   col+=(lamp*(.97*glint+.04*sheen)+bounce*.095*catchlight)
      *(1.-.49*lid)*exposed*smoothstep(.06,.55,R.z);
   // A narrow fill strip reflected near the pupil stays visible at
   // phone size even when the main softbox is obscured by the top lid.
   vec2 strip=(eye.xy-vec2(-.52*L.x,.14))*vec2(1.3,.81);
   float spark=1.-smoothstep(.036-aa,.112+aa,length(strip));
   col+=bounce*(spark*.46+.022*exp(-9.*dot(strip,strip)))*exposed
     *smoothstep(0.,.33,sphere.z)*(1.-.44*lid);
   col*=1.-.31*shadow;
 }else if(surface==5){
   vec3 mm=bindPoint*1000.;
   float knit=smoothstep(-.25,.25,collar(mm)-mm.y)*step(mm.y,-60.);
   if(mode==0)N=relief(N,mix(.0011,.0042,knit));
   key=max(0.,dot(N,L));
   // Soft diffuse wrap with warmer shadow transitions and broad skin highlights.
   float l=dot(N,L);
   float skin=smoothstep(.18,.46,C.r)*smoothstep(.0,.073,C.r-C.b)*(1.-knit);
   float bright=dot(C,vec3(.25,.65,.1));
   float oily=smoothstep(.38,.68,bright)*skin;
   // Approximate soft tissue by widening red's diffuse lobe. Light
   // through the ear and nostril rims is strongest with the key behind.
   float ear=smoothstep(64.,78.,abs(mm.x))*(1.-smoothstep(18.,48.,abs(mm.z)))
     *(1.-smoothstep(25.,51.,abs(mm.y)));
   float nose=smoothstep(110.,123.,mm.z)*(1.-smoothstep(6.,17.,abs(mm.y)));
   float through=max(-l,0.)*(.32*ear+.12*nose)*skin;
   vec3 sky=mix(vec3(.29,.25,.23),vec3(.48,.5,.57),N.y*.5+.5);
   // The lids fold over in the resting pose, so ease occlusion off around the
   // eyes. Light that bounces between nearby skin comes back warmer.
   vec2 lidArea=(vec2(abs(mm.x),mm.y)-vec2(31.,35.))/vec2(23.,17.);
   float cavity=mix(open,1.,.72*exp(-1.4*dot(lidArea,lidArea))*step(60.,mm.z));
   vec3 occluded=mix(vec3(cavity),pow(vec3(cavity),vec3(.62,.92,1.)),skin);
   vec3 ambient=(sky+.16*fill)*bounce*(noir?.29:1.)*mix(vec3(1.),occluded,.92);
   vec3 diffuse=mix(vec3(key),vec3(max(0.,(l+.46)/1.46),max(0.,(l+.24)/1.24),
      max(0.,(l+.18)/1.18)),skin);
   vec3 direct=lamp*diffuse*(noir?1.42:warm?.99:.74);
   // Blood under the surface colours the edge of a shadow.
   vec3 lit=1.-shadow*mix(vec3(.90),vec3(.74,.87,.90),skin);
   col=base*(ambient*1.05+direct*lit*1.12+vec3(.063,.013,.005)*skin*(1.-key)*cavity);
   col+=through*vec3(.56,.074,.027)*(1.-.66*shadow);
   float nh=max(0.,dot(N,H));
   float highlight=(.019*pow(nh,17.)+.040*pow(nh,74.))*(.13+.87*oily)*(1.-knit);
   col+=lamp*highlight*(1.-shadow)+bounce*(.04*rim+.006*fres)*cavity;
   // Loose wool fibres catch light at a glancing angle.
   col+=bounce*knit*(noir?.35:1.)*(.010*fres+.006*rim)*(.4+.6*cavity);
   // Lift deep shadows already baked into the eye sockets.
   vec2 orbit=(abs(tex-vec2(.50,.37))-vec2(.074,.0))*vec2(14.,19.);
   col+=vec3(.014,.009,.007)*exp(-dot(orbit,orbit))*skin;
 }else if(surface==4||surface>=10){
   vec3 T=normalize(strand);
   vec3 bulk=normalize(bindPoint);
   float sun=max(0.,dot(bulk,L));
   float direct=1.-.86*shadow,cavity=surface==11?1.:mix(.16,1.,smoothstep(.02,.72,open));
   float light=(.31+.10*fill+.13*bulk.y)*cavity+(.52*sun+.26*key)*direct;
   // The texture runs across a lock. Mipmaps merge fine fibres as they
   // approach a pixel in width, including during rotation and GIF export.
   vec2 fibre=C.rg-.5;
   if(tex.x<0.)fibre=vec2(.04,0.);
   float h=dot(T,H)+.16*fibre.g;
   // Two lobes: a tight white glint from the surface and, shifted towards the
   // tip, a wide coloured one from light that has passed through the fibre.
   float shine=exp(-54.*(h-.09)*(h-.09));
   float soft=exp(-14.*(h+.24)*(h+.24));
   float edge=pow(max(0.,dot(bulk,kicker)),3.);
   vec3 pigment=(surface==11?vec3(.036,.0205,.0125):vec3(.041,.0228,.0120))*(1.+1.48*fibre.r);
   vec3 glossHair=vec3(.043,.034,.027)*shine+vec3(.030,.0142,.0060)*soft;
   if(surface==11)glossHair*=.8;
   col=(pigment*light*mix(bounce,lamp,sun)+lamp*glossHair*(.13+.64*sun+.23*key)*(1.+1.52*fibre.r)*direct*(.35+.65*cavity)
       +vec3(.041,.028,.018)*(.78*edge+.22*rim)*cavity)*tex.y;
 }else if(surface==9){
   col=vec3(.0038,.0038,.0068)*((.58+.12*fill)*open+.6*key*(1.-shadow))+.004*rim*open;
 }else if(surface>=2){
   // Light entering the mouth falls off towards the corners and throat.
   vec3 mm=local*1000.;
   float arch=smoothstep(5.,27.,abs(mm.x));
   float depth=smoothstep(79.,121.,mm.z);
   float top=1000.*lips.x-mm.y;
   float bottom=mm.y-1000.*lips.y;
   float opening=clamp((top+bottom)/16.,0.,1.);
   float edge=smoothstep(-1.4,5.,min(top,bottom));
   float light=(.072+.928*depth*depth)*(.3+.70*edge)*(1.-.94*arch);
   if(surface==2){
    vec3 enamel=mix(vec3(.67,.51,.36),vec3(.91,.84,.72),smoothstep(.28,.94,abs(N.z)));
    float wet=pow(max(0.,dot(N,H)),50.);
    float value=mix(.69+.13*opening,.13+.19*opening,lowerTooth);
    col=(enamel*(.43+.47*key+.10*fill)+.12*wet)*light*value;
   }else if(surface==7){
    float groove=exp(-.09*mm.x*mm.x);
    float wet=pow(max(0.,dot(N,H)),24.);
    col=(vec3(.29,.052,.047)*(.56+.44*key)*(1.-.18*groove)+.046*wet)*light;
   }else if(surface==8){
    col=vec3(.29,.061,.056)*light;
   }else{
    col=vec3(.013,.0026,.003)*(.36+.64*light);
   }
 }
 if(mode==0&&surface!=5&&surface!=4&&surface<10)col*=mix(bounce,lamp,key);
 if(mode==1){
 col=vec3(.71,.66,.58)*((.27+.22*fill+.16*N.y)*open+.70*key*(1.-.9*shadow))+(.19*rim+.03*fres)*open+.07*gloss*(1.-shadow);
 }else if(mode==2){
 col=vec3(.48,.63,.57)*(.43+.52*key+.12*fill);
 }else if(mode==3){col=vec3(.016,.03,.029)*(.55+.6*key+.28*fill);
 }
 if(mode==1)col*=mix(bounce,lamp,key);
 if(noir&&mode<2){
   float y=dot(col,vec3(.25,.66,.09));
   float contrast=surface==5&&mode==0?1.:.28+1.27*key+.44*rim;
   col=vec3(pow(max(0.,y*contrast),1.08)*1.16);
 }
 frag=vec4(pow(max(col,vec3(0.)),vec3(1./2.2)),coverage);
 }`);
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const names=new Map();
 return {p,loc(name){if(!names.has(name))names.set(name,gl.getUniformLocation(p,name));return names.get(name)}};
}
function setup(){
 const main=buildProgram(HEAD_VIEW);
 uniforms.clear();occlusion=createOcclusion();
 program=main.p;gl.useProgram(program);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
}
// A repeatable strip of pigment and highlight offsets shared by every lock.
function fibreTexture(){
 const pixels=new Uint8Array(96*2);
 let seed=1739;
 for(let i=0;i<pixels.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  pixels[i]=seed>>>24;
 }
 const t=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,96,1,0,gl.RG,gl.UNSIGNED_BYTE,pixels);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 return t;
}
async function texture(blob){
 const t=gl.createTexture(),im=blob?await createImageBitmap(blob):null;
 gl.bindTexture(gl.TEXTURE_2D,t);
 if(im){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);im.close()}
 else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 const ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 return t;
}
async function pixels(blob){
 const im=await createImageBitmap(blob),c=document.createElement('canvas');
 c.width=c.height=1024;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(im,0,0,1024,1024);im.close();
 return ctx.getImageData(0,0,1024,1024);
}
const SIZE={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},TYPED={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
async function parse(bytes,target,detail){
 const len=new DataView(bytes).getUint32(12,true),start=len+28;
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len)));
 function data(i){const b=doc.bufferViews[i];return new Uint8Array(bytes,start+(b.byteOffset||0),b.byteLength)}
 function view(i,T,n,extra=0){const v=doc.bufferViews[i],o=start+(v.byteOffset||0)+extra;return new T(bytes.slice(o,o+n*T.BYTES_PER_ELEMENT))}
 function read(id){
  const a=doc.accessors[id],T=TYPED[a.componentType],n=SIZE[a.type];
  const out=a.bufferView===undefined?new T(a.count*n):view(a.bufferView,T,a.count*n,a.byteOffset||0);
  if(a.sparse){ // sparse accessor, used for the named expression shapes
   const sp=a.sparse,idx=view(sp.indices.bufferView,TYPED[sp.indices.componentType],sp.count,sp.indices.byteOffset||0),val=view(sp.values.bufferView,T,sp.count*n,sp.values.byteOffset||0);
   for(let i=0;i<sp.count;i++)for(let k=0;k<n;k++)out[idx[i]*n+k]=val[i*n+k];
  }
  return out;
 }
 let skinDetail=null;
 const textures=await Promise.all((doc.images||[]).map(async i=>{
  if(i.name==='Skin'&&detail){
   const bytes=await detail;
   if(bytes)try{
    const tex=await texture(new Blob([bytes],{type:'image/jpeg'}));
    skinDetail=bytes;
    return tex;
   }catch{ /* Keep the embedded map available offline. */ }
  }
  return texture(new Blob([data(i.bufferView)],{type:i.mimeType}));
 }));
 // The moustache and brows are planted from the darkness of the skin map.
 const skinImage=detail&&(doc.images||[]).find(i=>i.name==='Skin');
 const skinMap=skinImage?await pixels(new Blob([skinDetail||data(skinImage.bufferView)],{type:skinImage.mimeType})):null;
 const white=await texture(),cache=new Map(),groups=new Map();
 function buffer(type,src,usage=gl.STATIC_DRAW){const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,src,usage);return b}
 const owner=new Map((doc.nodes||[]).map(n=>[n.mesh,n]));
 doc.meshes.forEach((mesh,mi)=>{
  const node=owner.get(mi)||{},a0=mesh.primitives[0].attributes,targets=mesh.primitives[0].targets||[];
  let rig=null;
  if(targets.length||node.skin!==undefined){
   const base=read(a0.POSITION),pos=new Float32Array(base),nrm=new Float32Array(read(a0.NORMAL));
   rig={base,pos,nrm,targets:targets.map(t=>read(t.POSITION)),weights:new Float32Array(mesh.weights||targets.map(()=>0)),
    names:(mesh.extras&&mesh.extras.targetNames)||[],extra:new Float32Array(targets.length),
    indices:mesh.primitives.map(p=>read(p.indices)),posBuf:buffer(gl.ARRAY_BUFFER,pos,gl.DYNAMIC_DRAW),nrmBuf:buffer(gl.ARRAY_BUFFER,nrm,gl.DYNAMIC_DRAW)};
   if(node.skin!==undefined){
    const sk=doc.skins[node.skin];
    rig.joints=read(a0.JOINTS_0);rig.jw=read(a0.WEIGHTS_0);rig.ibm=read(sk.inverseBindMatrices);
    rig.nodes=sk.joints;rig.local=doc.nodes.map(n=>({t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1]}));
    rig.parent=doc.nodes.map(()=>-1);doc.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>rig.parent[c]=i));
   }
   const anim=(doc.animations||[])[0];
   if(anim){
    rig.channels=anim.channels.map(c=>{const sm=anim.samplers[c.sampler];return{node:c.target.node,path:c.target.path,times:read(sm.input),values:read(sm.output)}});
    rig.duration=Math.max(...rig.channels.map(c=>c.times[c.times.length-1]));
    rig.fps=(doc.extras&&doc.extras.fps)||rig.channels[0].times.length/rig.duration;
   }
   // The final turn has a sustained partial blink in the fitted data.
   // Blend just the eyelids towards the two reliable surrounding samples.
   // Manual expressions, winks and speech use independent morph targets.
   for(let f=33;f<40;f++){
    const t=(f-32)/8,w=[.36,.87,.92,.85,.72,.54,.29][f-33];
    const frame=rig.targets[f];
    for(let k=0;k<base.length;k+=3){
     const dx=(Math.abs(base[k])-.031)/.023,dy=(base[k+1]-.035)/.018;
     const a=w*clamp((1-dx*dx-dy*dy)*1.65,0,1)*clamp((base[k+2]-.085)/.015,0,1);
     if(!a)continue;
     for(let j=k;j<k+3;j++)frame[j]+=a*((1-t)*rig.targets[32][j]+t*rig.targets[40][j]-frame[j]);
    }
   }
   // Smooth normals across duplicate vertices created by the UV unwrap.
   rig.seams=[];
   const seen=new Map();
   for(let i=0;i<base.length;i+=3){
    const key=base[i]+','+base[i+1]+','+base[i+2];
    if(seen.has(key))rig.seams.push([seen.get(key),i]);
    else seen.set(key,i);
   }
   rig.eyeNodes=['left_eye','right_eye'].map(name=>doc.nodes.findIndex(n=>n.name===name));
   rig.centres=rig.eyeNodes.map(node=>{
    const j=rig.nodes.indexOf(node)*16;
    return [-rig.ibm[j+12],-rig.ibm[j+13],-rig.ibm[j+14]];
   });
   rig.neckJoint=rig.nodes.findIndex(n=>doc.nodes[n].name==='neck');
   rig.cap=repairBust(base,rig.jw,rig.indices[mesh.primitives.findIndex(p=>doc.materials[p.material].name==='Skin')],rig.joints);
   rig.headJoint=rig.nodes.findIndex(n=>doc.nodes[n].name==='head');
   target.rigs.push(rig);
  }
  for(const p of mesh.primitives){
   if(doc.materials[p.material].alphaMode==='BLEND')continue; // e.g. GNM's clear cornea shell; this viewer draws opaque surfaces only
   const a=p.attributes,idx=doc.accessors[p.indices],mat=doc.materials[p.material].pbrMetallicRoughness;
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);
   [a.POSITION,a.NORMAL,a.TEXCOORD_0].forEach((id,i)=>{
    if(id===undefined)return;
    if(rig&&i<2)gl.bindBuffer(gl.ARRAY_BUFFER,i?rig.nrmBuf:rig.posBuf);
    else{if(!cache.has(id))cache.set(id,buffer(gl.ARRAY_BUFFER,read(id)));gl.bindBuffer(gl.ARRAY_BUFFER,cache.get(id))}
    gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(i)});
   if(rig){
    if(!cache.has(a.POSITION))cache.set(a.POSITION,buffer(gl.ARRAY_BUFFER,rig.base));
    gl.bindBuffer(gl.ARRAY_BUFFER,cache.get(a.POSITION));
    gl.vertexAttribPointer(3,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(3);
   }
   const name=doc.materials[p.material].name;
   const surface=rig&&name==='Skin'?5:['Pupils','Irises','Eyes'].includes(name)?1:name==='Teeth'?2:name==='Tongue'?7:name==='Gums'?8:name==='Mouth'?3:0;
   const indices=read(p.indices),triangles=buffer(gl.ELEMENT_ARRAY_BUFFER,indices);
   if(surface===2&&rig){
    // Use the jaw morph to distinguish upper and lower teeth at every angle.
    const jaw=rig.targets[rig.names.indexOf('jaw_drop')];
    if(jaw){
     buffer(gl.ARRAY_BUFFER,jaw);
     gl.vertexAttribPointer(4,1,gl.FLOAT,false,12,4);gl.enableVertexAttribArray(4);
    }
   }
   if(surface===5){
    rig.fitted=portraitShape(rig.base,indices);
    if(skinMap)rig.skin={indices,uv:read(a.TEXCOORD_0)};
   }
   const part={vao,idx,indices,triangles,surface,tex:mat.baseColorTexture?textures[mat.baseColorTexture.index]:white,values:[...(mat.baseColorFactor||[1,1,1,1]).slice(0,3),mat.roughnessFactor??1]};
   target.parts.push(part);
   // Primitives of the rigged mesh share vertices, and so share occlusion.
   const group=groups.get(a.POSITION);
   if(group)group.shared.push(part);
   else groups.set(a.POSITION,{part,shared:[],count:doc.accessors[a.POSITION].count});
  }
 });
 const rig=target.rigs[0];
 if(rig&&rig.headJoint>=0&&typeof portraitHair==='function'){
  const cap=rig.cap,baseVAO=gl.createVertexArray();
  gl.bindVertexArray(baseVAO);
  [cap.positions,cap.normals].forEach((array,i)=>{
   buffer(gl.ARRAY_BUFFER,array);
   gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(i);
  });
  const under={vao:baseVAO,idx:{count:cap.indices.length,componentType:gl.UNSIGNED_SHORT},
   indices:cap.indices,triangles:buffer(gl.ELEMENT_ARRAY_BUFFER,cap.indices),
   surface:9,tex:white,values:[1,1,1,1]};
  target.parts.push(under);
  groups.set('base',{part:under,count:cap.positions.length/3});
  const {vertices,indices,solid,strands}=portraitHair();
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  buffer(gl.ARRAY_BUFFER,vertices);
  for(const [slot,size,offset] of [[0,3,0],[1,3,3],[2,2,6],[3,3,8]]){
   gl.vertexAttribPointer(slot,size,gl.FLOAT,false,44,offset*4);gl.enableVertexAttribArray(slot);
  }
  buffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  const hairPos=new Float32Array(vertices.length/11*3);
  for(let i=0,j=0;i<vertices.length;i+=11){
   hairPos[j++]=vertices[i];hairPos[j++]=vertices[i+1];hairPos[j++]=vertices[i+2];
  }
  rig.hair={vao,solid,surface:4,tex:fibreTexture(),positions:hairPos,indices};
  rig.flyaways={...createFlyaways(strands),solid};
  if(rig.skin)rig.whiskers=createWhiskers(rig,rig.skin.indices,rig.skin.uv,skinMap);
  groups.set('hair',{part:rig.hair,count:vertices.length/11});
  groups.set('flyaways',{part:rig.flyaways,count:strands.reduce((n,s)=>n+s.points.length/3*2,0)});
  rig.lids=new Float32Array(4);
  rig.lashes=createLashes(rig);
  // Keep the original model available in Clay and Mesh.
  const blocks=hairGLB(new Uint8Array(bytes),{vertices,indices},skinDetail);
  target.hairUrl=URL.createObjectURL(new Blob(blocks,{type:'model/gltf-binary'}));
 }
 if(rig){
  // Most shapes move a small part of the face. Keep only what changes.
  rig.targets=rig.targets.map(t=>{
   const at=[];
   for(let i=0;i<t.length;i+=3)if(t[i]||t[i+1]||t[i+2])at.push(i);
   const delta=new Float32Array(at.length*3);
   at.forEach((i,k)=>{delta[3*k]=t[i];delta[3*k+1]=t[i+1];delta[3*k+2]=t[i+2]});
   return {at:Uint32Array.from(at),delta};
  });
  pose(rig,0,true);
 }
 target.ao=occlusion.bake(rig?.hair?[...target.parts,rig.hair]:target.parts,rig,[...groups.values()]);
 target.ready=true;
}
// Calibrated landmarks on this GNM mesh, following the upper lid margin
// from the inner to the outer corner. Positions already include expression
// and skeletal animation. The local offsets rotate with the head.
function createLashes(rig){
 const rows=[
  [566,605,1274,1275,1276,1156,1157,1158,1159,1160,1163,1171,1168,1167,1293],
  [6722,6761,7430,7431,7432,7312,7313,7314,7315,7316,7319,7327,7324,7323,7449]
 ];
 const count=58,steps=4,points=new Float32Array(2*count*(steps+1)*2*3);
 const triangles=[],strands=[];
 let seed=321;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let side=0;side<2;side++)for(let j=0;j<count;j++){
  const t=(j+.8*random())/count,u=t*(rows[side].length-1),k=Math.floor(u);
  const length=(.0016+.0023*Math.sin(t*2.53))*(.67+.56*random());
  const first=strands.length*(steps+1)*2;
  strands.push({side,a:rows[side][k]*3,b:rows[side][k+1]*3,mix:u-k,length,
   sweep:(.04+.56*t+random()*.23)*(side?-1:1),curl:.50+.47*random()});
  for(let i=0;i<steps;i++){
   const v=first+i*2;
   triangles.push(v,v+1,v+2,v+1,v+3,v+2);
  }
 }
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,points.byteLength,gl.DYNAMIC_DRAW);
 gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(0);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
 function update(){
  const {pos,head:H,lids}=rig;
  let n=0;
  for(const {a,b,mix,side,length,sweep,curl} of strands){
   const x=pos[a]+(pos[b]-pos[a])*mix;
   const y=pos[a+1]+(pos[b+1]-pos[a+1])*mix;
   const z=pos[a+2]+(pos[b+2]-pos[a+2])*mix;
   const open=clamp((lids[side*2]-lids[side*2+1])/.0096,0,1);
   for(let k=0;k<=steps;k++){
    const t=k/steps,w=.000150*(1-.76*t*t);
    const dy=length*t*(curl*t-.25-.79*(1-open));
    const dz=length*t*(.86-.24*t)-.00014;
    for(let e=-1;e<=1;e+=2){
     const dx=length*t*sweep+e*w;
     points[n++]=x+H[0]*dx+H[4]*dy+H[8]*dz;
     points[n++]=y+H[1]*dx+H[5]*dy+H[9]*dz;
     points[n++]=z+H[2]*dx+H[6]*dy+H[10]*dz;
    }
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,points);
 }
 return {vao,update,count:triangles.length};
}

// Column-major 4x4 helpers for the GNM rig.
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o}
function trs(t,q){const[x,y,z,w]=q;return new Float32Array([1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,t[0],t[1],t[2],1])}
function sample(c,time){
 const T=c.times,n=c.values.length/T.length;let i=0;
 while(i<T.length-2&&T[i+1]<=time)i++;
 const k=T.length>1?Math.min(1,Math.max(0,(time-T[i])/(T[i+1]-T[i]))):0,o=new Float32Array(n);
 const j=Math.min(i+1,T.length-1);let sgn=1;
 if(n===4){let d=0;for(let m=0;m<4;m++)d+=c.values[i*4+m]*c.values[j*4+m];if(d<0)sgn=-1}
 for(let m=0;m<n;m++)o[m]=c.values[i*n+m]*(1-k)+sgn*c.values[j*n+m]*k;
 if(n===4){const l=Math.hypot(...o);for(let m=0;m<4;m++)o[m]/=l}
 return o;
}
function product([x,y,z,w],[a,b,c,d]){
 return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b,w*d-x*a-y*b-z*c];
}
function pose(rig,time,neutral=false){
 const local=rig.local.map(l=>({t:l.t,r:l.r}));
 rig.weights.fill(0);
 if(rig.speech){
  // Keep speech independent of the sliders and the captured performance.
  const head=rig.nodes[rig.headJoint];
  local[head].r=rig.speech.rotation;
  rig.weights.set(rig.speech.weights);
 }else if(!neutral)for(const c of rig.channels||[]){
  const v=sample(c,time);
  if(c.path==='weights')rig.weights.set(v);else if(c.path==='rotation')local[c.node]={...local[c.node],r:v};
 }
 const eyes=follow.amount>0&&!rig.speech?aim():null;
 if(eyes){
  const head=rig.nodes[rig.headJoint],a=.12*eyes.x*eyes.k,b=.09*eyes.y*eyes.k;
  local[head].r=product(local[head].r,product([0,Math.sin(a),0,Math.cos(a)],[Math.sin(b),0,0,Math.cos(b)]));
 }
 // OpenXR gaze shapes move the lids only. Rotate the eyeball joints too.
 if(rig.gaze){
  const x=clamp(rig.gaze[0]+(rig.speech?.look||0),-.34,.34),y=rig.gaze[1];
  const gaze=product([0,Math.sin(x),0,Math.cos(x)],[Math.sin(y),0,0,Math.cos(y)]);
  const [left,right]=rig.eyeNodes;
  // The two tracked eyes sometimes diverge. Blend the common motion with
  // a shared fixation point in the recorded camera's coordinate system.
  if(left>=0&&right>=0){
   const mid=local[left].r.map((v,k)=>(v+local[right].r[k])*.5);
   const captured=!neutral&&!rig.speech;
   const head=rig.nodes[rig.headJoint],neck=rig.parent[head];
   const rot=product(local[neck].r,local[head].r);
   const R=trs([0,0,0],rot);
   const pan=clamp(Math.atan2(R[2],R[10]),-.52,.52)*.5;
   const tilt=clamp(-Math.asin(clamp(R[6],-1,1)),-.34,.34)*.5;
   const target=product([0,Math.sin(pan),0,Math.cos(pan)],[Math.sin(tilt),0,0,Math.cos(tilt)]);
   let look=null;
   if(eyes){
    // Bring the point of interest into head space, then turn eyes and lids.
    const d=[Math.sin(eyes.x)*Math.cos(eyes.y),-Math.sin(eyes.y),Math.cos(eyes.x)*Math.cos(eyes.y)];
    const [u,v,w]=[0,4,8].map(i=>R[i]*d[0]+R[i+1]*d[1]+R[i+2]*d[2]);
    const ex=clamp(Math.atan2(u,w),-.5,.5),ey=clamp(-Math.asin(clamp(v,-1,1)),-.34,.34);
    look=product([0,Math.sin(ex/2),0,Math.cos(ex/2)],[Math.sin(ey/2),0,0,Math.cos(ey/2)]);
    for(const [name,value] of [['left',ex/.5],['right',-ex/.5],['up',-ey/.34],['down',ey/.34]])for(const side of ['l','r']){
     const k=rig.names.indexOf('eyes_look_'+name+'_'+side);
     if(k>=0)rig.weights[k]=rig.weights[k]*(1-eyes.k)+.75*eyes.k*Math.max(0,value);
    }
   }
   for(const node of rig.eyeNodes){
    let q=captured?mid.map((v,k)=>.36*v+.64*target[k]):mid;
    if(look)q=q.map((v,k)=>v+(look[k]-v)*eyes.k);
    const length=Math.hypot(...q);
    const fix=captured ? .012 : .035;
    const inward=node===left?-.016:.016;
    const align=product([Math.sin(fix),0,0,Math.cos(fix)],[0,Math.sin(inward),0,Math.cos(inward)]);
    local[node].r=product(q.map(v=>v/length),product(align,gaze));
   }
  }
 }
 const {base,pos,nrm}=rig;pos.set(mode===0&&rig.fitted?rig.fitted:base);
 rig.targets.forEach((t,k)=>{const w=rig.speech?Math.min(1,rig.weights[k]+rig.extra[k]*(1-rig.speech.mask[k])):rig.weights[k]+rig.extra[k];if(w>1e-4)if(w>1e-4){
  const {at,delta}=t;
  for(let i=0,j=0;i<at.length;i++,j+=3){const p=at[i];pos[p]+=w*delta[j];pos[p+1]+=w*delta[j+1];pos[p+2]+=w*delta[j+2]}
 }});
 if(rig.joints){
  const world=[];const get=n=>world[n]||(world[n]=rig.parent[n]<0?trs(local[n].t,local[n].r):mul(get(rig.parent[n]),trs(local[n].t,local[n].r)));
  const skin=rig.nodes.map((n,j)=>mul(get(n),rig.ibm.subarray(j*16,j*16+16)));
  rig.head=skin[rig.headJoint];rig.neck=skin[rig.neckJoint];
  const J=rig.joints,W=rig.jw,m=new Float32Array(12);
  for(let v=0;v<pos.length/3;v++){
   m.fill(0);
   for(let k=0;k<4;k++){
    const w=W[v*4+k];if(!w)continue;
    const s=skin[J[v*4+k]];
    m[0]+=w*s[0];m[1]+=w*s[1];m[2]+=w*s[2];m[3]+=w*s[4];m[4]+=w*s[5];m[5]+=w*s[6];
    m[6]+=w*s[8];m[7]+=w*s[9];m[8]+=w*s[10];m[9]+=w*s[12];m[10]+=w*s[13];m[11]+=w*s[14];
   }
   const x=pos[v*3],y=pos[v*3+1],z=pos[v*3+2];
   pos[v*3]=m[0]*x+m[3]*y+m[6]*z+m[9];pos[v*3+1]=m[1]*x+m[4]*y+m[7]*z+m[10];pos[v*3+2]=m[2]*x+m[5]*y+m[8]*z+m[11];
  }
 }
 // Measure the animated lid and lip margins in head space before rendering.
 if(rig.lashes&&mode===0){
  const H=rig.head;
  const height=i=>(pos[i*3]-H[12])*H[4]+(pos[i*3+1]-H[13])*H[5]+(pos[i*3+2]-H[14])*H[6];
  rig.lids.set([height(1157),height(1183),height(7313),height(6760)]);
  rig.lipTop=height(12343);rig.lipBottom=height(12340);
  rig.lashes.update();
 }
 nrm.fill(0);
 for(const ix of rig.indices)for(let f=0;f<ix.length;f+=3){
  const a=ix[f]*3,b=ix[f+1]*3,c=ix[f+2]*3;
  const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  nrm[a]+=nx;nrm[a+1]+=ny;nrm[a+2]+=nz;nrm[b]+=nx;nrm[b+1]+=ny;nrm[b+2]+=nz;nrm[c]+=nx;nrm[c+1]+=ny;nrm[c+2]+=nz;
 }
 for(const [a,b] of rig.seams)for(let k=0;k<3;k++)nrm[a+k]+=nrm[b+k];
 for(const [a,b] of rig.seams)for(let k=0;k<3;k++)nrm[b+k]=nrm[a+k];
 if(mode===0)rig.whiskers?.update();
 poseVersion++;
 gl.bindBuffer(gl.ARRAY_BUFFER,rig.posBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,pos);
 gl.bindBuffer(gl.ARRAY_BUFFER,rig.nrmBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,nrm);
}
// A triangle index stream cannot be drawn as independent pairs of lines.
// Expand the three edges lazily, once per primitive, on the first Mesh view.
function drawEdges(part){
 if(!part.edges){
  const I=part.indices,edges=new I.constructor(I.length*2);
  for(let i=0;i<I.length;i+=3){
   edges[2*i]=I[i];edges[2*i+1]=I[i+1];edges[2*i+2]=I[i+1];
   edges[2*i+3]=I[i+2];edges[2*i+4]=I[i+2];edges[2*i+5]=I[i];
  }
  part.edges=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.edges);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
 }else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.edges);
 gl.drawElements(gl.LINES,part.idx.count*2,part.idx.componentType,0);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.triangles);
}
function draw(exportSize=0,sticker=false,hd=null,captureGuide=false){
 if(current.body&&current.ready){current.body.paint(exportSize);return}
 if(!current.ready||!parts.length)return;
 const w=exportSize||canvas.clientWidth,h=exportSize||canvas.clientHeight;
 if(!w||!h)return;
 const dpr=exportSize?1:Math.min(devicePixelRatio,2.5,2600/Math.max(w,h))*(animating?quality:1);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 const shadowed=mode<2;
 if(shadowed&&!hd){
  const rig=current.rigs[0],key=[current.file,poseVersion,mode,yaw,pitch,lighting].join();
  if(key!==occlusion.key){
   occlusion.key=key;
   occlusion.matrix=lightMatrix(lights[lighting].key);
   occlusion.cast(occlusion.live,mode===0&&rig?.hair?[...parts,rig.hair]:parts,rig,occlusion.matrix,yaw,pitch);
  }
 }
 gl.useProgram(program);
 gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const rig=current.rigs[0];
 const z=Math.min(w*(rig ? 4.27 : 3.72),h*(rig ? 3.12 : 3.37));
 if(rig){
  gl.uniformMatrix4fv(loc('head'),false,rig.head);gl.uniformMatrix4fv(loc('neck'),false,rig.neck);
  gl.uniform3fv(loc('eyeL'),rig.centres[0]);
  gl.uniform3fv(loc('eyeR'),rig.centres[1]);
  if(rig.lids){
   gl.uniform4fv(loc('lids'),rig.lids);
   gl.uniform2f(loc('lips'),rig.lipTop,rig.lipBottom);
  }
 }
 const deg=((Math.round(yaw*180/Math.PI)%360)+360)%360;
 $('#deg').textContent=String(deg).padStart(3,'0')+'°';
 $('#dial').style.transform='rotate('+deg+'deg)';
 // Keep the viewer camera intact when a timed close-up finishes.
 const zoomCue=rig?.speech?.zoom||0;
 // Keep the entire sticker silhouette in frame even on a close-up.
 const portrait=captureGuide==='portrait';
 const split=portrait||rig&&!$('#marks').hidden&&(!exportSize||captureGuide);
 const framing=split ? 1.17*scale*(1+.35*zoomCue) : sticker ? .86+.15*zoomCue : scale*(1+.61*zoomCue);
 const ground=$('#shadow').style;
 ground.top=(h*.5+(rig ? .143 : .138)*z*framing)+'px';
 ground.width=((rig ? .21 : .28)*z*framing)+'px';ground.opacity=clamp(1-Math.abs(pitch)*3-Math.abs(offset)*20-3*zoomCue,0,1);
 const shift=split ? offset-.018 : sticker ? .026 : offset+(rig ? .029 : .022)-(framing-1)*.049;
 gl.uniform4f(loc('camera'),yaw,pitch,framing,shift);
 if(split&&!portrait){
  drawMarks($('#marks'),rig,canvas.width,canvas.height,z*dpr,framing,shift,yaw,pitch);
  if($('#stage').dataset.view==='dots')return;
 }
 gl.uniform1i(loc('floatingHead'),!!split);
 gl.uniform1i(loc('lighting'),lighting);
 gl.uniform3fv(loc('keyDirection'),lights[lighting].key);
 gl.uniform1i(loc('shadowed'),shadowed);
 gl.uniform1i(loc('traced'),!!hd);
 gl.uniform1i(loc('clayOcclusion'),mode!==0);
 gl.uniform1i(loc('occluders'),1);
 gl.uniform1i(loc('aoMap'),2);
 gl.uniform2f(loc('viewport'),canvas.width,canvas.height);
 gl.uniform1f(loc('verticalShift'),shift);
 gl.uniformMatrix3fv(loc('lightSpace'),false,hd?hd.matrix:occlusion.matrix||lightMatrix(lights[lighting].key));
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,hd?hd.texture:occlusion.live.texture);
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,current.ao);
 gl.activeTexture(gl.TEXTURE0);
 gl.uniform2f(loc('frame'),z/w,z/h);
 gl.uniform1i(loc('surface'),0);
 if(mode===2){
 gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);gl.uniform1i(loc('mode'),3);
 for(const part of parts){
 gl.uniform1i(loc('surface'),part.surface===9?9:0);
 gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.tex);
 gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0)
 }
 gl.disable(gl.POLYGON_OFFSET_FILL)
 }
 gl.uniform1i(loc('mode'),mode);
 if(rig?.hair&&mode===0){
  // Hair first. It hides the scalp, which then costs no shading.
  gl.uniform1i(loc('surface'),4);gl.uniform1i(loc('aoBase'),rig.hair.aoBase);
  gl.bindTexture(gl.TEXTURE_2D,rig.hair.tex);
  gl.bindVertexArray(rig.hair.vao);
  gl.drawElements(gl.TRIANGLES,rig.hair.solid,gl.UNSIGNED_INT,0);
 }
 for(const part of parts){
 gl.uniform1i(loc('surface'),part.surface);gl.uniform1i(loc('aoBase'),part.aoBase);
 gl.uniform4fv(loc('mat'),part.values);gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.tex);
 if(mode===2)drawEdges(part);
 else gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0)
 }
 if(rig?.hair&&mode===0){
  gl.uniform1i(loc('surface'),6);
  gl.bindVertexArray(rig.lashes.vao);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.drawElements(gl.TRIANGLES,rig.lashes.count,gl.UNSIGNED_SHORT,0);
  gl.uniform1i(loc('surface'),11);gl.uniform1i(loc('aoBase'),-1);
  if(rig.whiskers){
   gl.bindVertexArray(rig.whiskers.vao);
   gl.drawElements(gl.TRIANGLES,rig.whiskers.count,gl.UNSIGNED_INT,0);
  }
  gl.uniform1i(loc('surface'),10);gl.uniform1i(loc('aoBase'),rig.flyaways.aoBase);
  gl.bindVertexArray(rig.flyaways.vao);
  gl.drawElements(gl.TRIANGLES,rig.flyaways.count,gl.UNSIGNED_INT,0);
  gl.depthMask(true);gl.disable(gl.BLEND);
 }

}
const pointers=new Map(),clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const modelButtons=[...document.querySelectorAll('#models button')];
const looks=[...document.querySelectorAll('#looks button')];
const seek=$('#seek'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
// Camera inertia, the eased reset and the expression blend share one loop.
let glide=null,home=null,zoomGoal=null,tween=null;
// Eye contact. x and y are the pointer's offset from the eyes in metres.
const follow={on:false,amount:0,x:0,y:0,toX:0,toY:0};
function aim(){
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const x=wrap(Math.atan2(follow.x,.3)-yaw),y=pitch-Math.atan2(follow.y,.3);
 // Let go gradually when the camera moves round behind the shoulder.
 const side=clamp((1.75-Math.abs(x))/.75,0,1);
 return {x:clamp(x,-1.1,1.1),y:clamp(y,-.7,.7),k:follow.amount*side*side*(3-2*side)};
}
const followGap=()=>Math.abs(follow.toX-follow.x)+Math.abs(follow.toY-follow.y)+Math.abs(follow.on-follow.amount);
const moving=()=>glide||home||zoomGoal!==null||tween||followGap()>.002||current.body?.awake;
function settle(){
 const last=tween;
 glide=home=zoomGoal=tween=null;
 follow.toX=follow.x;follow.toY=follow.y;follow.amount=+follow.on;
 if(last)setSliders(last.to);
}
// Slow GPUs drop resolution while the picture moves. The last frame of any
// movement is always drawn at full size.
let quality=1,animating=false,slow=0;
function pace(dt){
 slow=dt>42?slow+1:Math.max(0,slow-2);
 if(slow>14&&quality>.5){quality=Math.max(.5,quality*.8);slow=0}
}
let last=0,frame=0,speed=1,direction=1,neutral=false,selection=0;
function hideHint(){$('#hint').style.opacity=0}
function frameLabel(){
 const rig=current.rigs[0];
 const index=clamp(Math.round(clock*rig.fps)+1,1,+seek.max);
 seek.value=index;
 seek.style.setProperty('--progress',100*(index-1)/(seek.max-1)+'%');
 const label=neutral?(rig.extra.some(v=>v>0)?'Pose':'Neutral'):String(index).padStart(2,'0')+' / '+seek.max;
 seek.setAttribute('aria-valuetext',label);
 $('#frame').textContent=label;
}
function updatePose(){
 const rig=current.rigs[0];
 if(!rig)return;
 pose(rig,clock,neutral);
 frameLabel();
}
function tick(time){
 const dt=clamp(time-last,0,120);last=time;
 if(frame)pace(dt);
 if(spinning)yaw+=dt*.00035;
 const rig=current.rigs[0],turning=spinning||glide||home;
 if(glide){
  yaw+=glide.x*dt;tilt(glide.y*dt);
  const fade=Math.exp(-dt/240);glide.x*=fade;glide.y*=fade;
  if(Math.hypot(glide.x,glide.y)<.00004)glide=null;
 }
 if(home){
  home.t=Math.min(1,home.t+dt/520);
  const k=(1-home.t)**3;
  yaw=home.yaw*k;pitch=home.pitch*k;offset=home.offset*k;scale=1+(home.scale-1)*k;
  if(home.t===1)home=null;
 }
 if(zoomGoal!==null){
  scale+=(zoomGoal-scale)*(1-Math.exp(-dt/55));
  if(Math.abs(zoomGoal-scale)<.0015){scale=zoomGoal;zoomGoal=null}
 }
 const looking=followGap()>.002;
 if(looking){
  // Eyes jump and then settle. The head takes a little longer to catch up.
  const k=1-Math.exp(-dt/75);
  follow.x+=(follow.toX-follow.x)*k;follow.y+=(follow.toY-follow.y)*k;
  follow.amount+=(follow.on-follow.amount)*k;
  if(followGap()<=.002){follow.x=follow.toX;follow.y=follow.toY;follow.amount=+follow.on}
 }
 if(tween){
  tween.t=Math.min(1,tween.t+dt/260);
  const k=tween.t*tween.t*(3-2*tween.t),{from,to}=tween,values={};
  for(const {label} of sliders)values[label]=from[label]+((to[label]||0)-from[label])*k;
  if(tween.t===1)tween=null;
  setSliders(values);
 }else if(!performing&&rig&&(looking||turning&&follow.amount>0))updatePose();
 if(performing&&rig){
  // Reverse at the ends. The last captured head turn doesn't match frame one.
  clock+=direction*speed*dt/1000;
  if(clock>=rig.duration||clock<=0){
   clock=clamp(clock,0,rig.duration);
   direction=clock===0?1:-1;
  }
  updatePose();
 }
 current.body?.step(dt);
 animating=!!(spinning||performing||moving());
 draw();
 frame=animating?requestAnimationFrame(tick):0;
}
function run(){
 cancelAnimationFrame(frame);
 frame=0;animating=false;
 if(spinning||performing||moving()){
  last=performance.now();
  frame=requestAnimationFrame(tick);
 }
}
function spin(on){
 spinning=on;
 $('#spin').setAttribute('aria-pressed',on);
 if(on)hideHint();
 run();
}
function perform(on){
 performing=on&&current.rigs.length>0;
 if(performing)neutral=false;
 const btn=$('#perform');
 btn.setAttribute('aria-pressed',performing);
 btn.title=performing?'Pause performance':'Play performance';
 btn.setAttribute('aria-label',btn.title);
 run();
}
function reset(){
 glide=zoomGoal=null;
 home={yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch,offset,scale,t:reduced.matches?1:0};
 spin(false);
}
function repaint(){if(follow.amount>0&&!performing&&!current.rigs[0]?.speech)updatePose();draw()}
$('#spin').onclick=()=>spin(!spinning);
$('#perform').onclick=()=>{hideHint();perform(!performing)};
$('#reset').onclick=reset;
$('#speed').onclick=()=>{
 speed=speed===1 ? .5 : speed===.5 ? .25 : speed===.25 ? 2 : 1;
 $('#speed').textContent=speed+'×';
 $('#speed').setAttribute('aria-label','Playback speed '+speed+'×');
};
function scrub(){
 const rig=current.rigs[0];
 if(!rig)return;
 perform(false);hideHint();
 neutral=false;
 clock=Math.min(rig.duration,(seek.value-1)/rig.fps);
 direction=+seek.value===+seek.max?-1:1;
 updatePose();draw();
}
seek.oninput=scrub;
seek.onpointerdown=()=>perform(false);
seek.onchange=scrub;
seek.onclick=()=>{if(neutral)scrub()};
looks.forEach((btn,i)=>btn.onclick=()=>{
 mode=i;updatePose();setDownload(current);looks.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));hideHint();draw();
});

function setDownload(m){
 const dl=$('#download'),hair=mode===0&&m.hairUrl;
 dl.download=hair?'Face-Hair.glb':m.file;
 dl.href=hair||m.url||m.file;
 dl.title=hair?'Download GLB with 3D hair':'Download original GLB';
 dl.setAttribute('aria-label',dl.title);
}
async function fetchModel(m){
 const embedded=m===models.scan&&$('#model');
 if(embedded){
  const src=atob(embedded.textContent.trim()),a=new Uint8Array(src.length);
  for(let i=0;i<a.length;i++)a[i]=src.charCodeAt(i);
  m.url=URL.createObjectURL(new Blob([a],{type:'model/gltf-binary'}));
  return a.buffer;
 }
 const r=await fetch(m.file);
 if(!r.ok)throw Error('Model unavailable');
 const bytes=await r.arrayBuffer();
 // Reuse the bytes already fetched, including if the phone goes offline.
 m.url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
 return bytes;
}
function showError(message,retry=true){
 document.body.classList.remove('ready');
 $('#photo').disabled=true;
 $('#info span').textContent=message;
 $('#retry').hidden=!retry;
}
const canvasLabel=canvas.getAttribute('aria-label');
async function show(name){
 window.cancelRender?.();
 window.closeVoice?.();window.closeGame?.();window.closeTrack?.();
 const id=++selection,m=models[name];
 settle();perform(false);spin(false);openPanel(false);
 document.body.dataset.model=name;
 canvas.setAttribute('aria-label',m===models.lift?'Lift Off. Hold the screen or Space to fart while Yoshi sleeps. Let go before he opens his eyes. P pauses.':m===models.keeper?'Keeper. Tap the rings to save. Q, A, Z cover the left, E, D, C the right. P pauses.':canvasLabel);
 modelButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.model===name));
 setDownload(m);
 if(!gl){
  const fallback=name==='gnm';
  $('#info').hidden=fallback;$('#noGL').hidden=!fallback;
  if(fallback){
   const movie=$('#noGL video');
   if(!movie.src){movie.preload='auto';movie.src='perform/Face-Beat.mp4'}
  }else{
   $('#noGL video').pause();
   showError('WebGL 2 is unavailable. You can still download the model.',false);
  }
  return;
 }
 if(!m.ready){
  showError('Loading '+{gnm:'GNM Head',scan:'scan',body:'body',play:'game',fling:'game',keeper:'Keeper',lift:'Lift Off'}[name]+'…',false);
  try{
   await loadModel(m);
  }catch(e){
   if(m.url)URL.revokeObjectURL(m.url);
   m.url=null;
   m.parts.length=m.rigs.length=0;
   if(id===selection)showError('Couldn’t load the portrait.');
   return;
  }
 }
 if(id!==selection)return;
 if(current.body&&current!==m)current.body.leave();
 const arrived=current!==m;
 current=m;parts=m.parts;
 if(m.body&&arrived)m.body.enter();
 setDownload(m);
 if(m.rigs.length){
  const rig=m.rigs[0];
  seek.max=Math.round(rig.duration*rig.fps)+1;
  seek.style.setProperty('--ticks',seek.max-1);
  buildSliders();
  refresh();
  if(!m.visited&&!reduced.matches)perform(true);
  m.visited=true;
 }
 $('#photo').disabled=false;
 document.body.classList.add('ready');
 draw();if(m.body)run();window.dispatchEvent(new Event('portraitready'));
}
function selectedModel(){return {'#scan':'scan','#body':'body','#play':'play','#fling':'fling','#keeper':'keeper','#lift':'lift'}[location.hash]||'gnm'}
// The full figure borrows the portrait's head, so that has to load first.
async function loadModel(m){
 if(m.ready)return;
 // Rapid model switches share one fetch and cannot replace a later selection.
 m.pending??=(async()=>{
  const game=Object.keys(games).find(name=>models[name]===m);
  if(game){
   await loadModel(models.body);
   m.body=games[game](models.body.body);m.ready=true;
   return;
  }
  if(m===models.body){
   await loadModel(models.gnm);
   m.body=await createBody(models.gnm.rigs[0],models.gnm);m.ready=true;
   return;
  }
  const detail=m===models.gnm&&fetch('skin-detail.jpg?v=3').then(async r=>r.ok?new Uint8Array(await r.arrayBuffer()):null).catch(()=>null);
  await parse(await fetchModel(m),m,detail);
 })().finally(()=>{m.pending=null});
 await m.pending;
}
modelButtons.forEach(b=>b.onclick=()=>{
 hideHint();
 const name=b.dataset.model;
 history.replaceState(null,'','#'+name);
 if(document.body.dataset.model!==name||!document.body.classList.contains('ready'))show(name);
});
$('#tilt').onclick=()=>current.body?.tilt();
$('#retry').onclick=()=>show(selectedModel());
window.addEventListener('hashchange',()=>show(selectedModel()));
new ResizeObserver(()=>{if(!document.body.classList.contains('encoding'))draw()}).observe(canvas);
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();window.closeVoice?.();window.closeGame?.();window.closeTrack?.();selection++;
 // Nothing made in the old context may be drawn in the new one.
 current.body?.leave();current={parts:[],rigs:[]};parts=current.parts;
 spin(false);perform(false);
 showError('Restoring 3D view…',false);
});
canvas.addEventListener('webglcontextrestored',()=>{
 for(const key of Object.keys(models)){
  if(models[key].url)URL.revokeObjectURL(models[key].url);
  if(models[key].hairUrl)URL.revokeObjectURL(models[key].hairUrl);
  models[key]={file:models[key].file,parts:[],rigs:[]};
 }
 load();
});
$('#photo').onclick=()=>{
 if(!current.ready)return;
 const name=document.body.dataset.model+'-'+looks[mode].textContent.toLowerCase()+'.png';
 const size=Math.min(2048,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 // Capture the current pose before the next animation frame. Keep the alpha channel.
 try{
  draw(size);
  canvas.toBlob(blob=>{
   if(!blob){showNotice('Couldn’t save the PNG.');return}
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);link.download=name;
   link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  });
 }finally{draw()}
};
function showNotice(message){
 const hint=$('#hint');
 hint.textContent=message;
 hint.style.display='block';
 hint.style.opacity=1;
 setTimeout(hideHint,3200);
}

const nearest=()=>current.body?7:3.35;
function zoom(k){home=zoomGoal=null;scale=clamp(scale*k,.68,nearest())}
function easeZoom(k){
 if(reduced.matches){zoom(k);repaint();return}
 home=null;zoomGoal=clamp((zoomGoal??scale)*k,.68,nearest());
 if(!frame)run();
}
// Aim at the pointer, or back at the camera once it leaves the page.
$('#gaze').onclick=()=>{
 follow.on=!follow.on;follow.toX=follow.toY=0;
 if(follow.on)hideHint();
 $('#gaze').setAttribute('aria-pressed',follow.on);
 if(reduced.matches)follow.amount=+follow.on;
 if(!frame)run();
 if(reduced.matches)updatePose(),draw();
};
function watch(e){
 if(!follow.on||e.pointerType==='touch'||$('#renderDialog').open||!$('#voice').hidden||!$('#game').hidden)return;
 const box=canvas.getBoundingClientRect(),perMetre=Math.min(box.width*4.27,box.height*3.12)*scale/1.22;
 follow.toX=clamp((e.clientX-box.left-box.width/2)/perMetre,-.5,.5);
 follow.toY=clamp((box.top+box.height*.42-e.clientY)/perMetre,-.4,.4);
 if(!frame)run();
}
window.addEventListener('pointermove',watch);
document.documentElement.addEventListener('pointerleave',()=>{
 if(follow.on){follow.toX=follow.toY=0;if(!frame)run()}
});
function tilt(y){pitch=clamp(pitch+y,-1.26,1.32)}
function distance(){
 const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
}
const velocity={x:0,y:0,time:0};
canvas.onpointerdown=e=>{
 if(!pointers.size&&current.body?.grab(e)){hideHint();canvas.setPointerCapture(e.pointerId);return}
 hideHint();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
 glide=home=zoomGoal=null;velocity.x=velocity.y=0;spin(false)
};
canvas.onpointermove=e=>{
 if(current.body?.drag(e))return;
 const prev=pointers.get(e.pointerId);if(!prev)return;
 if(pointers.size===2){
 const d=distance();pointers.set(e.pointerId,e);
 if(d>1)zoom(distance()/d);
 offset=clamp(offset-(e.clientY-prev.clientY)*.00019/scale,-.11,.12)
 }else{
 const x=(e.clientX-prev.clientX)*.008,y=(e.clientY-prev.clientY)*.006,dt=Math.max(4,e.timeStamp-prev.timeStamp);
 yaw+=x;tilt(y);
 velocity.x+=(x/dt-velocity.x)*.45;velocity.y+=(y/dt-velocity.y)*.45;velocity.time=e.timeStamp;
 pointers.set(e.pointerId,e)
 }
 repaint()
};
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
 if(current.body?.drop(e))return;
 if(!pointers.delete(e.pointerId)||pointers.size||e.type!=='pointerup')return;
 // Carry a flick on, but stop dead if the pointer was held still first.
 if(!reduced.matches&&e.timeStamp-velocity.time<70&&Math.hypot(velocity.x,velocity.y)>.0004){
  glide={x:clamp(velocity.x,-.012,.012),y:clamp(velocity.y,-.008,.008)};
  if(!frame)run();
 }
};
canvas.ondblclick=()=>{if(!current.body?.inner)reset()};
canvas.onwheel=e=>{e.preventDefault();if(current.body?.inner)return;hideHint();easeZoom(Math.exp(-e.deltaY*.0012))};
canvas.onkeydown=e=>{
 if(current.body?.inner)return;
 if(e.key===' '&&!($('#voice').hidden&&$('#game').hidden)){e.preventDefault();return}
 const action={ArrowRight:()=>yaw+=.14,ArrowLeft:()=>yaw-=.14,ArrowUp:()=>tilt(-.1),ArrowDown:()=>tilt(.1),'+':()=>zoom(1.1),'=':()=>zoom(1.1),'-':()=>zoom(.91),Home:reset,' ':()=>spin(!spinning)}[e.key];
 if(typeof action==='function'){e.preventDefault();hideHint();if(action!==reset)glide=home=null;action();repaint()}
};
// Expression sliders: friendly controls over GNM's named OpenXR shapes.
// Two-way controls map the left half of the slider to the first set.
const both=(n,w=1)=>({[n+'_l']:w,[n+'_r']:w});
const CONTROLS=[
 ['Jaw open',{jaw_drop:1}],
 ['Smile',{...both('lip_corner_puller'),...both('cheek_raiser',.4)}],
 ['Frown',both('lip_corner_depressor')],
 ['Pucker',both('lip_pucker')],
 ['Oo',{lip_funneler_lb:1,lip_funneler_lt:1,lip_funneler_rb:1,lip_funneler_rt:1}],
 ['Stretch',both('lip_stretcher')],
 ['Press lips',both('lip_pressor')],
 ['Puff cheeks',both('cheek_puff')],
 ['Sneer',{...both('nose_wrinkler'),...both('upper_lip_raiser',.6)}],
 ['Brows up',{...both('inner_brow_raiser'),...both('outer_brow_raiser')}],
 ['Brows down',both('brow_lowerer')],
 ['Wide eyes',both('upper_lid_raiser')],
 ['Blink',both('eyes_closed')],
 ['Wink',{eyes_closed_r:1}],
 ['Tongue out',{tongue_out:1}],
 ['Look',both('eyes_look_right'),both('eyes_look_left')],
 ['Look up',both('eyes_look_down'),both('eyes_look_up')],
 ['Mouth',{mouth_right:1},{mouth_left:1}],
 ['Jaw side',{jaw_sideways_right:1},{jaw_sideways_left:1}],
];
const PRESETS={
 Grin:{Smile:.68,'Jaw open':.11,Blink:.13},
 Wink:{Wink:1,Smile:.42,Mouth:-.16},
 Shock:{'Brows up':.75,'Wide eyes':.36,'Jaw open':.56,Oo:.29},
 Doubt:{'Brows down':.44,Look:.7,'Look up':.15,Mouth:.38,'Press lips':.36},
 Kiss:{Pucker:.74,Oo:.32,Blink:.42}
};
const sliders=[];
function refresh(){
 const rig=current.rigs[0];if(!rig)return;
 rig.extra.fill(0);
 const values={};
 for(const {input,label,pos,neg} of sliders){
  const v=values[label]=+input.value;
  input.style.setProperty('--progress',v*100+'%');
  input.parentElement.classList.toggle('changed',v!==0);
  input.nextElementSibling.textContent=Math.round(100*v);
  for(const [n,w] of Object.entries(v>=0?pos:neg)){
   const k=rig.names.indexOf(n);
   if(k>=0)rig.extra[k]=Math.min(1,rig.extra[k]+w*Math.abs(v));
  }
 }
 rig.gaze=[values.Look*.26,-values['Look up']*.19];
 for(const button of $('#presets').children){
  const preset=PRESETS[button.textContent];
  const goal=tween?.to||values;
  button.setAttribute('aria-pressed',sliders.every(s=>(goal[s.label]||0)===(preset[s.label]||0)));
 }
 updatePose();draw();
}
function applyPreset(values){
 perform(false);neutral=true;
 if(reduced.matches){tween=null;setSliders(values);return}
 tween={from:Object.fromEntries(sliders.map(s=>[s.label,+s.input.value])),to:values,t:0};
 refresh();run();
}
function setSliders(values){
 for(const {label,input} of sliders)input.value=values[label]||0;
 refresh();
}
function buildSliders(){
 if(sliders.length)return;
 for(const [name,values] of Object.entries(PRESETS)){
  const btn=document.createElement('button');
  btn.textContent=name;btn.onclick=()=>applyPreset(values);
  $('#presets').append(btn);
 }
 CONTROLS.forEach(([label,a,b],i)=>{
  const two=!!b,row=document.createElement('label'),input=document.createElement('input');
  row.className='slider'+(two?' two':'');
  input.type='range';input.min=two?-1:0;input.max=1;input.step=.01;input.value=0;input.id='x'+i;
  input.setAttribute('aria-label',label);
  const number=document.createElement('small');
  number.setAttribute('aria-hidden','true');
  row.append(label,input,number);$('#sliders').append(row);
  sliders.push({label,input,pos:two?b:a,neg:two?a:{}});
  input.oninput=()=>{tween=null;perform(false);refresh()};
  input.ondblclick=()=>{tween=null;input.value=0;refresh()};
 });
}
function openPanel(on){
 $('#express').setAttribute('aria-expanded',on);
 $('#expr').hidden=!on;document.body.classList.toggle('expr-open',on);
 if(on){
  hideHint();spin(false);
  if(performing){perform(false);neutral=true;refresh()}
  $('#zero').focus({preventScroll:true});
 }
}
$('#express').onclick=()=>openPanel($('#expr').hidden);
$('#close').onclick=()=>{openPanel(false);$('#express').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#expr').hidden)$('#close').click()});
$('#zero').onclick=()=>applyPreset({});
function load(){
 try{
  if(gl)setup();
  show(selectedModel());
  setTimeout(hideHint,4800);
 }catch(e){console.error(e);showError('Unable to start the 3D viewer.',false)}
}
load();
