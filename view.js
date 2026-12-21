'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
const models={scan:{file:'portrait.glb',parts:[],rigs:[]},gnm:{file:'gnm.glb',parts:[],rigs:[]}};
let current=models.gnm,parts=current.parts;
let yaw=0,pitch=0,scale=1,mode=0,spinning=false,performing=false,clock=0,program,offset=0;
// Camera-space lighting. The worker uses the same direction as the shader.
const lights=[
 {name:'Studio',key:[-.52,.61,.84]},
 {name:'Golden Hour',key:[.93,.24,.47]},
 {name:'Noir',key:[-1,.54,.33]}
];
let lighting=0;
function shader(kind,src){
 const sh=gl.createShader(kind); gl.shaderSource(sh,'#version 300 es\n'+src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh);
}
function setup(){
 program=gl.createProgram();
 shader(gl.VERTEX_SHADER,`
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
 flat out float lowerTooth;
 uniform vec2 frame;
 centroid out vec2 tex;
 out vec3 normal;
 out vec3 position;
 vec3 turn(vec3 a){
 float s=sin(camera.x),c=cos(camera.x),d=sin(camera.y),f=cos(camera.y);
 vec3 b=vec3(c*a.x+s*a.z,a.y,c*a.z-s*a.x);
 return vec3(b.x,f*b.y-d*b.z,d*b.y+f*b.z);
 }
 void main(){
 vec3 point=p;
 normal=turn(n);tex=uv;
 strand=vec3(0.);bindPoint=rest;
 if(surface==9){point=(neck*vec4(p,1.)).xyz;normal=turn(mat3(neck)*n);}
 else if(surface==4){
  point=(head*vec4(p,1.)).xyz;
  normal=turn(mat3(head)*n);
  strand=turn(mat3(head)*rest);
  // Use the overall volume for broad light and individual strands for glints.
  bindPoint=turn(mat3(head)*normalize(vec3(p.x*1.4,max(p.y-.047,-.038),p.z)));
 }
 // Bind-space coordinates follow the eye through both joint rotations.
 vec3 centre=rest.x>0.?eyeL:eyeR;
 eye=(rest-centre)/.0056;
 vec3 delta=point-(head*vec4(centre,1.)).xyz;
 cornea=turn(delta);
 socket=(transpose(mat3(head))*delta).xy/.0056;
 local=transpose(mat3(head))*(point-head[3].xyz);
 lowerTooth=step(.001,-jaw);
 vec3 pos=turn(point-vec3(0.,.023,0.))+vec3(0.,.023+camera.w,0.);
 position=pos;
 float depth=.71-pos.z;
 gl_Position=vec4(pos.xy*frame*camera.z,(1.1*depth-.36),depth);
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 uniform sampler2D img;
 uniform highp sampler2D occluders;
 uniform mat3 lightSpace;
 uniform vec3 keyDirection;
 uniform bool floatingHead;
 uniform int lighting;
 uniform bool renderHD;
 uniform float verticalShift;
 uniform int mode;
 uniform vec4 mat;
 uniform highp int surface;
 in vec3 eye,cornea;
 in vec2 socket;
 in vec3 local;
 in vec3 bindPoint;
 flat in float lowerTooth;
 uniform vec4 lids;
 uniform vec2 lips;
 in vec3 strand;
 centroid in vec2 tex;
 in vec3 normal,position;
 out vec4 frag;
 // Depth increases toward the light. Use a slope bias on grazing surfaces.
 float shadowDepth(vec2 uv){
  return texture(occluders,uv).r;
 }
 float contact(float ndl){
  vec3 p=lightSpace*(position-vec3(0.,.023+verticalShift,0.));
  vec2 uv=p.xy/.54+.5;
  float z=p.z+.00048+.0011*(1.-ndl);
  if(surface==4)return smoothstep(.0004,.006,shadowDepth(uv)-z);
  // Search both sides of a shadow edge before choosing the penumbra.
  // A single centre ray would leave a hard outline at the hairline.
  float gap=0.;
  vec2 disc=vec2(1.,0.);
  const mat2 stepAngle=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<9;i++){
   float r=.0035*sqrt(float(i)/8.);
   gap+=clamp(shadowDepth(uv+disc*r/.54)-z-r*(1.-ndl),0.,.030);
   disc=stepAngle*disc;
  }
  float radius=clamp(.0011+gap*(lighting==0?.040:.024),.0011,.005);
  float amount=0.;
  for(int j=0;j<32;j++){
   float r=radius*sqrt((float(j)+.5)/32.);
   float d=shadowDepth(uv+disc*r/.54)-z;
   amount+=smoothstep(.0,.00065,d-r*(1.-ndl)*1.75);
   disc=stepAngle*disc;
  }
  return amount/32.;
 }
 void main(){
 if(floatingHead && (surface==9 || (surface==5 && bindPoint.y < -.041-.056*smoothstep(.016,.099,bindPoint.z))))discard;
 if(surface==6){frag=vec4(lighting==2?vec3(.075):vec3(.155,.103,.086),.57);return;}
 vec3 N=normalize(normal),V=normalize(vec3(0.,0.,.71)-position);
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(keyDirection),H=normalize(L+V);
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
 vec3 col=base*(.58+.44*key+.17*fill+.10*N.y)+vec3(.95,.9,.82)*(.059*rim+.013*fres)+(.012*gloss*(1.-mat.a));
 float shadow=renderHD?contact(key):0.;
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
   // Soft diffuse wrap with warmer shadow transitions and broad skin highlights.
   float l=dot(N,L);
   float skin=smoothstep(.18,.46,C.r)*smoothstep(.0,.073,C.r-C.b);
   float bright=dot(C,vec3(.25,.65,.1));
   float oily=smoothstep(.38,.68,bright)*skin;
   // Approximate soft tissue by widening red's diffuse lobe. Light
   // through the ear and nostril rims is strongest with the key behind.
   vec3 mm=bindPoint*1000.;
   float ear=smoothstep(64.,78.,abs(mm.x))*(1.-smoothstep(18.,48.,abs(mm.z)))
     *(1.-smoothstep(25.,51.,abs(mm.y)));
   float nose=smoothstep(110.,123.,mm.z)*(1.-smoothstep(6.,17.,abs(mm.y)));
   float through=max(-l,0.)*(.32*ear+.12*nose)*skin;
   vec3 sky=mix(vec3(.29,.25,.23),vec3(.48,.5,.57),N.y*.5+.5);
   vec3 ambient=(sky+.16*fill)*bounce*(noir?.29:1.);
   vec3 diffuse=mix(vec3(key),vec3(max(0.,(l+.46)/1.46),max(0.,(l+.24)/1.24),
      max(0.,(l+.18)/1.18)),skin);
   vec3 direct=lamp*diffuse*(noir?1.42:warm?.99:.74);
   col=base*(ambient+direct*(1.-shadow*.72)+vec3(.063,.013,.005)*skin*(1.-key));
   col+=through*vec3(.56,.074,.027)*(1.-.66*shadow);
   float nh=max(0.,dot(N,H));
   float highlight=(.016*pow(nh,19.)+.031*pow(nh,83.))*(.13+.87*oily);
   col+=lamp*highlight*(1.-shadow)+bounce*(.04*rim+.006*fres);
   // Contact tone in the live view, replaced by geometry shadows in HD.
   float hairline=103.-.014*pow(abs(mm.x-9.),2.);
   float shade=smoothstep(hairline-12.,hairline+6.,mm.y)*smoothstep(55.,98.,mm.z);
   float jaw=smoothstep(53.,79.,-mm.y)*(1.-smoothstep(83.,118.,-mm.y))
      *smoothstep(-4.,29.,mm.z)*(1.-smoothstep(49.,79.,mm.z));
   col*=1.-(shade*.30+jaw*.32)*(renderHD?.37:1.);
   // Lift deep shadows already baked into the eye sockets.
   vec2 orbit=(abs(tex-vec2(.50,.37))-vec2(.074,.0))*vec2(14.,19.);
   col+=vec3(.014,.009,.007)*exp(-dot(orbit,orbit))*skin;
 }else if(surface==4){
   vec3 T=normalize(strand);
   vec3 bulk=normalize(bindPoint);
   float sun=max(0.,dot(bulk,L));
   float light=.31+.42*sun+.23*key+.10*fill+.13*bulk.y;
   // The texture runs across a lock. Mipmaps merge fine fibres as they
   // approach a pixel in width, including during rotation and GIF export.
   vec2 fibre=C.rg-.5;
   if(tex.x<0.)fibre=vec2(.04,0.);
   float h=dot(T,H)+.16*fibre.g;
   float shine=exp(-54.*(h-.09)*(h-.09));
   float soft=exp(-14.*(h+.24)*(h+.24));
   float edge=pow(max(0.,dot(bulk,kicker)),3.);
   vec3 pigment=vec3(.052,.034,.022)*(1.+1.48*fibre.r);
   vec3 glossHair=vec3(.037,.032,.028)*shine+vec3(.017,.009,.005)*soft;
   col=(pigment*light*mix(bounce,lamp,sun)+lamp*glossHair*(.13+.64*sun+.23*key)*(1.+1.52*fibre.r)
       +vec3(.041,.028,.018)*(.78*edge+.22*rim))*tex.y*(1.-.45*shadow);
 }else if(surface==9){
   col=vec3(.0045,.0038,.0065)*(.58+.45*key+.12*fill)+.004*rim;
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
 if(mode==0&&surface!=5&&surface!=4)col*=mix(bounce,lamp,key);
 if(mode==1){
 col=vec3(.71,.66,.58)*(.21+.65*key+.18*fill+.16*N.y)+.19*rim+.07*gloss;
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
 frag=vec4(pow(max(col,vec3(0.)),vec3(1./2.2)),1.);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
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
 const white=await texture(),cache=new Map();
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
   if(surface===5)rig.fitted=portraitShape(rig.base,indices);
   target.parts.push({vao,idx,indices,triangles,surface,tex:mat.baseColorTexture?textures[mat.baseColorTexture.index]:white,values:[...(mat.baseColorFactor||[1,1,1,1]).slice(0,3),mat.roughnessFactor??1]});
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
  target.parts.push({vao:baseVAO,idx:{count:cap.indices.length,componentType:gl.UNSIGNED_SHORT},
   indices:cap.indices,triangles:buffer(gl.ELEMENT_ARRAY_BUFFER,cap.indices),
   surface:9,tex:white,values:[1,1,1,1]});
  const {vertices,indices}=portraitHair();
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
  rig.hair={vao,count:indices.length,tex:fibreTexture(),positions:hairPos,indices};
  rig.lids=new Float32Array(4);
  rig.lashes=createLashes(rig);
  // Keep the original model available in Clay and Mesh.
  const blocks=hairGLB(new Uint8Array(bytes),{vertices,indices},skinDetail);
  target.hairUrl=URL.createObjectURL(new Blob(blocks,{type:'model/gltf-binary'}));
 }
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
   for(const node of rig.eyeNodes){
    const q=captured?mid.map((v,k)=>.36*v+.64*target[k]):mid;
    const length=Math.hypot(...q);
    const fix=captured ? .012 : .035;
    const inward=node===left?-.016:.016;
    const align=product([Math.sin(fix),0,0,Math.cos(fix)],[0,Math.sin(inward),0,Math.cos(inward)]);
    local[node].r=product(q.map(v=>v/length),product(align,gaze));
   }
  }
 }
 const {base,pos,nrm}=rig;pos.set(mode===0&&rig.fitted?rig.fitted:base);
 rig.targets.forEach((t,k)=>{const w=rig.speech?Math.min(1,rig.weights[k]+rig.extra[k]*(1-rig.speech.mask[k])):rig.weights[k]+rig.extra[k];if(w>1e-4)for(let i=0;i<pos.length;i++)pos[i]+=w*t[i]});
 if(rig.joints){
  const world=[];const get=n=>world[n]||(world[n]=rig.parent[n]<0?trs(local[n].t,local[n].r):mul(get(rig.parent[n]),trs(local[n].t,local[n].r)));
  const skin=rig.nodes.map((n,j)=>mul(get(n),rig.ibm.subarray(j*16,j*16+16)));
  rig.head=skin[rig.headJoint];rig.neck=skin[rig.neckJoint];
  const J=rig.joints,W=rig.jw,m=new Float32Array(12);
  for(let v=0;v<pos.length/3;v++){
   m.fill(0);
   for(let k=0;k<4;k++){const w=W[v*4+k];if(!w)continue;const s=skin[J[v*4+k]];for(let e=0;e<12;e++)m[e]+=w*s[e+(e/3|0)]}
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
  for(const p of[a,b,c]){nrm[p]+=nx;nrm[p+1]+=ny;nrm[p+2]+=nz}
 }
 for(const [a,b] of rig.seams)for(let k=0;k<3;k++)nrm[a+k]+=nrm[b+k];
 for(const [a,b] of rig.seams)for(let k=0;k<3;k++)nrm[b+k]=nrm[a+k];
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
 if(!current.ready||!parts.length)return;
 const w=exportSize||canvas.clientWidth,h=exportSize||canvas.clientHeight;
 if(!w||!h)return;
 const dpr=exportSize?1:Math.min(devicePixelRatio,2.5,2600/Math.max(w,h));
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const loc=n=>gl.getUniformLocation(program,n);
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
 const split=rig&&!$('#marks').hidden&&(!exportSize||captureGuide);
 const framing=split ? 1.17*scale*(1+.35*zoomCue) : sticker ? .86+.15*zoomCue : scale*(1+.61*zoomCue);
 const ground=$('#shadow').style;
 ground.top=(h*.5+(rig ? .143 : .138)*z*framing)+'px';
 ground.width=((rig ? .21 : .28)*z*framing)+'px';ground.opacity=clamp(1-Math.abs(pitch)*3-Math.abs(offset)*20-3*zoomCue,0,1);
 const shift=split ? offset-.018 : sticker ? .026 : offset+(rig ? .029 : .022)-(framing-1)*.049;
 gl.uniform4f(loc('camera'),yaw,pitch,framing,shift);
 if(split){
  drawMarks($('#marks'),rig,canvas.width,canvas.height,z*dpr,framing,shift,yaw,pitch);
  if($('#stage').dataset.view==='dots')return;
 }
 gl.uniform1i(loc('floatingHead'),!!split);
 gl.uniform1i(loc('lighting'),lighting);
 gl.uniform3fv(loc('keyDirection'),lights[lighting].key);
 gl.uniform1i(loc('renderHD'),!!hd);
 gl.uniform1i(loc('occluders'),hd?1:0);
 if(hd){
  gl.uniform1f(loc('verticalShift'),shift);
  gl.uniformMatrix3fv(loc('lightSpace'),false,hd.matrix);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,hd.texture);
  gl.activeTexture(gl.TEXTURE0);
 }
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
 for(const part of parts){
 gl.uniform1i(loc('surface'),part.surface);
 gl.uniform4fv(loc('mat'),part.values);gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.tex);
 if(mode===2)drawEdges(part);
 else gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0)
 }
 if(rig?.hair&&mode===0){
  gl.uniform1i(loc('surface'),4);
  gl.bindTexture(gl.TEXTURE_2D,rig.hair.tex);
  gl.bindVertexArray(rig.hair.vao);
  gl.drawElements(gl.TRIANGLES,rig.hair.count,gl.UNSIGNED_INT,0);
  gl.uniform1i(loc('surface'),6);
  gl.bindVertexArray(rig.lashes.vao);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.drawElements(gl.TRIANGLES,rig.lashes.count,gl.UNSIGNED_SHORT,0);
  gl.depthMask(true);gl.disable(gl.BLEND);
 }

}
const pointers=new Map(),clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const modelButtons=[...document.querySelectorAll('#models button')];
const looks=[...document.querySelectorAll('#looks button')];
const seek=$('#seek'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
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
 if(spinning)yaw+=dt*.00035;
 const rig=current.rigs[0];
 if(performing&&rig){
  // Reverse at the ends. The last captured head turn doesn't match frame one.
  clock+=direction*speed*dt/1000;
  if(clock>=rig.duration||clock<=0){
   clock=clamp(clock,0,rig.duration);
   direction=clock===0?1:-1;
  }
  updatePose();
 }
 draw();
 frame=spinning||performing?requestAnimationFrame(tick):0;
}
function run(){
 cancelAnimationFrame(frame);
 if(spinning||performing){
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
function reset(){spin(false);pitch=yaw=offset=0;scale=1;draw()}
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
async function show(name){
 window.cancelRender?.();
 window.closeVoice?.();
 const id=++selection,m=models[name];
 perform(false);spin(false);openPanel(false);
 document.body.dataset.model=name;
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
  showError('Loading '+(name==='gnm'?'GNM Head':'scan')+'…',false);
  try{
   // Rapid model switches share one fetch and cannot replace a later selection.
   if(!m.pending){
    const detail=m===models.gnm&&fetch('skin-detail.jpg?v=2').then(async r=>r.ok?new Uint8Array(await r.arrayBuffer()):null).catch(()=>null);
    m.pending=fetchModel(m).then(bytes=>parse(bytes,m,detail)).finally(()=>{m.pending=null});
   }
   await m.pending;
  }catch(e){
   if(m.url)URL.revokeObjectURL(m.url);
   m.url=null;
   m.parts.length=m.rigs.length=0;
   if(id===selection)showError('Couldn’t load the portrait.');
   return;
  }
 }
 if(id!==selection)return;
 current=m;parts=m.parts;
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
 draw();window.dispatchEvent(new Event('portraitready'));
}
function selectedModel(){return location.hash==='#scan'?'scan':'gnm'}
modelButtons.forEach(b=>b.onclick=()=>{
 hideHint();
 const name=b.dataset.model;
 history.replaceState(null,'','#'+name);
 if(document.body.dataset.model!==name||!document.body.classList.contains('ready'))show(name);
});
$('#retry').onclick=()=>show(selectedModel());
window.addEventListener('hashchange',()=>show(selectedModel()));
new ResizeObserver(()=>{if(!document.body.classList.contains('encoding'))draw()}).observe(canvas);
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();window.closeVoice?.();selection++;spin(false);perform(false);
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

function zoom(k){scale=clamp(scale*k,.68,3.35)}
function tilt(y){pitch=clamp(pitch+y,-1.26,1.32)}
function distance(){
 const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
}
canvas.onpointerdown=e=>{
 hideHint();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);spin(false)
};
canvas.onpointermove=e=>{
 const prev=pointers.get(e.pointerId);if(!prev)return;
 if(pointers.size===2){
 const d=distance();pointers.set(e.pointerId,e);
 if(d>1)zoom(distance()/d);
 offset=clamp(offset-(e.clientY-prev.clientY)*.00019/scale,-.11,.12)
 }else{
 yaw+=(e.clientX-prev.clientX)*.008;tilt((e.clientY-prev.clientY)*.006);
 pointers.set(e.pointerId,e)
 }
 draw()
};
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId);
canvas.ondblclick=reset;
canvas.onwheel=e=>{e.preventDefault();hideHint();zoom(Math.exp(-e.deltaY*.0012));draw()};
canvas.onkeydown=e=>{
 if(e.key===' '&&!$('#voice').hidden){e.preventDefault();return}
 const action={ArrowRight:()=>yaw+=.14,ArrowLeft:()=>yaw-=.14,ArrowUp:()=>tilt(-.1),ArrowDown:()=>tilt(.1),'+':()=>zoom(1.1),'=':()=>zoom(1.1),'-':()=>zoom(.91),Home:reset,' ':()=>spin(!spinning)}[e.key];
 if(typeof action==='function'){e.preventDefault();hideHint();action();draw()}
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
  button.setAttribute('aria-pressed',sliders.every(s=>values[s.label]===(preset[s.label]||0)));
 }
 updatePose();draw();
}
function applyPreset(values){
 perform(false);neutral=true;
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
  input.oninput=()=>{perform(false);refresh()};
  input.ondblclick=()=>{input.value=0;refresh()};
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
