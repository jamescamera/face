'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
const models={scan:{file:'portrait.glb',parts:[],rigs:[]},gnm:{file:'gnm.glb',parts:[],rigs:[]}};
let current=models.scan,parts=current.parts;
let yaw=.105,pitch=0,scale=1,mode=0,spinning=false,performing=false,clock=0,program,offset=0;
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
 uniform vec4 camera;
 uniform vec2 frame;
 out vec2 tex;
 out vec3 normal;
 out vec3 position;
 vec3 turn(vec3 a){
 float s=sin(camera.x),c=cos(camera.x),d=sin(camera.y),f=cos(camera.y);
 vec3 b=vec3(c*a.x+s*a.z,a.y,c*a.z-s*a.x);
 return vec3(b.x,f*b.y-d*b.z,d*b.y+f*b.z);
 }
 void main(){
 normal=turn(n);tex=uv;
 vec3 pos=turn(p-vec3(0.,.023,0.))+vec3(0.,.023+camera.w,0.);
 position=pos;
 float depth=.71-pos.z;
 gl_Position=vec4(pos.xy*frame*camera.z,(1.1*depth-.36),depth);
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 uniform sampler2D img;
 uniform int mode;
 uniform vec4 mat;
 in vec2 tex;
 in vec3 normal,position;
 out vec4 frag;
 void main(){
 vec3 N=normalize(normal),V=normalize(vec3(0.,0.,.71)-position);
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(vec3(-.45,.63,.84)),H=normalize(L+V);
 float key=max(0.,dot(N,L)),fill=max(0.,dot(N,normalize(vec3(.73,.2,.48))));
 float rim=pow(max(0.,dot(N,normalize(vec3(.7,.33,-.6)))),3.);
 float fres=pow(1.-max(dot(N,V),0.),3.);
 vec3 C=texture(img,tex).rgb;
 float gloss=pow(max(dot(N,H),0.),mix(120.,16.,mat.a));
 vec3 base=pow(C,vec3(2.2))*mat.rgb;
 vec3 col=base*(.58+.44*key+.17*fill+.10*N.y)+vec3(.95,.9,.82)*(.059*rim+.013*fres)+(.012*gloss*(1.-mat.a));
 if(mode==1){
 col=vec3(.68,.61,.52)*(.25+.62*key+.22*fill+.17*N.y)+.13*rim+.055*gloss;
 }else if(mode==2){
 col=vec3(.035,.055,.05)*(.32+.52*key+.11*fill);
 }else if(mode==3){col=vec3(.44,.54,.5)*(.6+.46*key+.24*fill);
 }
 frag=vec4(pow(max(col,vec3(0.)),vec3(1./2.2)),1.);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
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
async function parse(bytes,target){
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
 const textures=await Promise.all((doc.images||[]).map(i=>texture(new Blob([data(i.bufferView)],{type:i.mimeType}))));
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
   buffer(gl.ELEMENT_ARRAY_BUFFER,read(p.indices));
   target.parts.push({vao,idx,tex:mat.baseColorTexture?textures[mat.baseColorTexture.index]:white,values:[...(mat.baseColorFactor||[1,1,1,1]).slice(0,3),mat.roughnessFactor??1]});
  }
 });
 target.ready=true;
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
function pose(rig,time,neutral=false){
 const local=rig.local.map(l=>({t:l.t,r:l.r}));
 rig.weights.fill(0);
 if(!neutral)for(const c of rig.channels||[]){
  const v=sample(c,time);
  if(c.path==='weights')rig.weights.set(v);else if(c.path==='rotation')local[c.node]={...local[c.node],r:v};
 }
 const {base,pos,nrm}=rig;pos.set(base);
 rig.targets.forEach((t,k)=>{const w=rig.weights[k]+rig.extra[k];if(w>1e-4)for(let i=0;i<pos.length;i++)pos[i]+=w*t[i]});
 if(rig.joints){
  const world=[];const get=n=>world[n]||(world[n]=rig.parent[n]<0?trs(local[n].t,local[n].r):mul(get(rig.parent[n]),trs(local[n].t,local[n].r)));
  const skin=rig.nodes.map((n,j)=>mul(get(n),rig.ibm.subarray(j*16,j*16+16)));
  const J=rig.joints,W=rig.jw,m=new Float32Array(12);
  for(let v=0;v<pos.length/3;v++){
   m.fill(0);
   for(let k=0;k<4;k++){const w=W[v*4+k];if(!w)continue;const s=skin[J[v*4+k]];for(let e=0;e<12;e++)m[e]+=w*s[e+(e/3|0)]}
   const x=pos[v*3],y=pos[v*3+1],z=pos[v*3+2];
   pos[v*3]=m[0]*x+m[3]*y+m[6]*z+m[9];pos[v*3+1]=m[1]*x+m[4]*y+m[7]*z+m[10];pos[v*3+2]=m[2]*x+m[5]*y+m[8]*z+m[11];
  }
 }
 nrm.fill(0);
 for(const ix of rig.indices)for(let f=0;f<ix.length;f+=3){
  const a=ix[f]*3,b=ix[f+1]*3,c=ix[f+2]*3;
  const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  for(const p of[a,b,c]){nrm[p]+=nx;nrm[p+1]+=ny;nrm[p+2]+=nz}
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,rig.posBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,pos);
 gl.bindBuffer(gl.ARRAY_BUFFER,rig.nrmBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,nrm);
}
function frameLabel(){
 const rig=current.rigs[0];if(!rig||!rig.duration)return;
 if(neutralView()){$('#frame').textContent='NEUTRAL';return}
 $('#frame').textContent=String(Math.floor(clock*rig.fps)%Math.round(rig.duration*rig.fps+1)+1).padStart(2,'0')+' / '+Math.round(rig.duration*rig.fps+1);
}
function draw(){
 if(!parts.length)return;
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2.5,2600/Math.max(w,h));
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const loc=n=>gl.getUniformLocation(program,n);
 let z=Math.min(w*3.58,h<551?h*2.34:Math.min(h*2.84,(h-212)*3.56+16));
 const deg=((Math.round(yaw*180/Math.PI)%360)+360)%360;
 $('#deg').textContent=String(deg).padStart(3,'0')+'°';
 $('#dial').style.transform='rotate('+deg+'deg)';
 const ground=$('#shadow').style;
 ground.top=(h*.5+.141*z*scale)+'px';
 ground.width=(.28*z*scale)+'px';ground.opacity=clamp(1-Math.abs(pitch)*3,0,1);
 gl.uniform4f(loc('camera'),yaw,pitch,scale,offset+.018-(scale-1)*.049);
 gl.uniform2f(loc('frame'),z/w,z/h);
 if(mode===2){
 gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);gl.uniform1i(loc('mode'),3);
 for(const part of parts){
 gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.tex);
 gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0)
 }
 gl.disable(gl.POLYGON_OFFSET_FILL)
 }
 gl.uniform1i(loc('mode'),mode);
 for(const part of parts){
 gl.uniform4fv(loc('mat'),part.values);gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.tex);
 gl.drawElements(mode===2?gl.LINES:gl.TRIANGLES,part.idx.count,part.idx.componentType,0)
 }
}
async function fetchModel(m){
 if(m.bytes)return m.bytes;
 const embedded=m===models.scan&&$('#model');
 if(embedded){const src=atob(embedded.textContent.trim());const a=new Uint8Array(src.length);for(let i=0;i<a.length;i++)a[i]=src.charCodeAt(i);m.bytes=a.buffer}
 else{const r=await fetch(m.file);if(!r.ok)throw Error('Model missing');m.bytes=await r.arrayBuffer()}
 m.url=URL.createObjectURL(new Blob([m.bytes],{type:'model/gltf-binary'}));
 return m.bytes;
}
async function show(name){
 const m=models[name];
 document.body.dataset.model=name;
 modelButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.model===name));
 if(!m.ready){$('#info').textContent='Loading model…';document.body.classList.remove('ready');await parse(await fetchModel(m),m)}
 current=m;parts=m.parts;
 const dl=$('#download');dl.href=m.url;dl.download=m.file;
 if(m.rigs.length){clock=0;pose(m.rigs[0],0);frameLabel();perform(true)}else{perform(false);if(panelOpen)openPanel(false)}
 document.body.classList.add('ready');draw();
}
async function load(){
 if(!gl)throw Error('WebGL 2 is unavailable');
 setup();await show(location.hash==='#gnm'?'gnm':'scan');
}
let last=0,frame=0;
const pointers=new Map(),clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const modelButtons=[...document.querySelectorAll('#models button')];
function hideHint(){$('#hint').style.opacity=0}
function tick(time){
 const dt=Math.min(time-last,60);last=time;
 if(spinning)yaw+=dt*.00035;
 const rig=current.rigs[0];
 if(performing&&rig){clock=(clock+dt/1000)%(rig.duration+1/rig.fps);pose(rig,Math.min(clock,rig.duration));frameLabel()}
 draw();frame=(spinning||performing)?requestAnimationFrame(tick):0;
}
function run(){cancelAnimationFrame(frame);if(spinning||performing){last=performance.now();frame=requestAnimationFrame(tick)}}
function spin(on){spinning=on;$('#spin').setAttribute('aria-pressed',on);hideHint();run()}
function perform(on){performing=on&&current.rigs.length>0;$('#perform').setAttribute('aria-pressed',performing);if(!performing&&current.rigs.length&&panelOpen)refresh();run()}
function reset(){spin(false);pitch=yaw=offset=0;scale=1;draw()}
$('#spin').onclick=()=>spin(!spinning);
$('#perform').onclick=()=>perform(!performing);
modelButtons.forEach(b=>b.onclick=()=>{hideHint();history.replaceState(null,'',b.dataset.model==='gnm'?'#gnm':location.pathname);show(b.dataset.model).catch(e=>{console.error(e);$('#info').textContent=e.message})});
$('#reset').onclick=reset;
const looks=[...document.querySelectorAll('#looks button')];
looks.forEach((btn,i)=>btn.onclick=()=>{
 mode=i;looks.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));hideHint();draw()
});
function zoom(k){scale=clamp(scale*k,.68,3.35)}
function tilt(y){pitch=clamp(pitch+y,-1.26,1.32)}
function distance(){
 const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);spin(false)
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
 const action={ArrowRight:()=>yaw+=.14,ArrowLeft:()=>yaw-=.14,ArrowUp:()=>tilt(-.1),ArrowDown:()=>tilt(.1),'+':()=>zoom(1.1),'=':()=>zoom(1.1),'-':()=>zoom(.91),Home:reset,' ':()=>spin(!spinning)}[e.key];
 if(action){e.preventDefault();hideHint();action();draw()}
};
window.addEventListener('resize',draw);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();spin(false);perform(false)});
canvas.addEventListener('webglcontextrestored',()=>{for(const m of Object.values(models)){m.parts.length=0;m.rigs.length=0;m.ready=false}setup();const name=current===models.gnm?'gnm':'scan';show(name)});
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
const sliders=[];let panelOpen=false;
function neutralView(){return panelOpen&&!performing}
function refresh(){
 const rig=current.rigs[0];if(!rig)return;
 rig.extra.fill(0);
 for(const {input,pos,neg} of sliders){
  const v=+input.value;
  for(const [n,w] of Object.entries(v>=0?pos:neg)){const k=rig.names.indexOf(n);if(k>=0)rig.extra[k]+=w*Math.abs(v)}
 }
 if(!performing){pose(rig,Math.min(clock,rig.duration||0),neutralView());frameLabel();draw()}
}
function buildSliders(){
 const list=$('#sliders');if(sliders.length)return;
 CONTROLS.forEach(([label,a,b],i)=>{
  const two=!!b,row=document.createElement('label'),input=document.createElement('input');
  row.className='slider'+(two?' two':'');
  input.type='range';input.min=two?-1:0;input.max=1;input.step=.01;input.value=0;input.id='x'+i;
  row.innerHTML=`<span>${label}</span>`;row.append(input);list.append(row);
  sliders.push({input,pos:two?b:a,neg:two?a:{}});
  input.oninput=()=>{hideHint();if(performing)perform(false);refresh()};
  input.ondblclick=()=>{input.value=0;refresh()};
 });
}
function openPanel(on){
 panelOpen=on&&current.rigs.length>0;$('#express').setAttribute('aria-pressed',panelOpen);$('#expr').hidden=!panelOpen;document.body.classList.toggle('expr-open',panelOpen);
 if(panelOpen){buildSliders();if(performing)perform(false)}
 refresh();
}
$('#express').onclick=()=>{hideHint();openPanel(!panelOpen)};
$('#zero').onclick=()=>{sliders.forEach(s=>s.input.value=0);refresh()};
load().catch(e=>{console.error(e);$('#info').textContent=e.message});
