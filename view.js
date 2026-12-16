'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
const parts=[],images=[];
let yaw=.105,pitch=0,scale=1,mode=0,spinning=false,model,program,offset=0;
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
async function parse(bytes){
 const len=new DataView(bytes).getUint32(12,true),start=len+28;
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len)));
 function data(i){const b=doc.bufferViews[i];return new Uint8Array(bytes,start+b.byteOffset,b.byteLength)}
 const textures=await Promise.all(doc.images.map(i=>texture(new Blob([data(i.bufferView)],{type:i.mimeType}))));
 const white=await texture();
 function buffer(type,data){gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,data,gl.STATIC_DRAW)}
 for(const mesh of doc.meshes){
 const p=mesh.primitives[0],a=p.attributes,idx=doc.accessors[p.indices],m=doc.materials[p.material].pbrMetallicRoughness;
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 [a.POSITION,a.NORMAL,a.TEXCOORD_0].forEach((id,i)=>{
 if(id===undefined)return;buffer(gl.ARRAY_BUFFER,data(doc.accessors[id].bufferView));
 gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,0,0); gl.enableVertexAttribArray(i)});
 buffer(gl.ELEMENT_ARRAY_BUFFER,data(idx.bufferView));
 parts.push({vao,idx,tex:m.baseColorTexture?textures[m.baseColorTexture.index]:white,values:[...m.baseColorFactor.slice(0,3),m.roughnessFactor]});
 }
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
async function load(){
 if(!gl)throw Error('WebGL 2 is unavailable');
 setup();
 const embedded=$('#model');
 if(embedded){const src=atob(embedded.textContent.trim());const a=new Uint8Array(src.length);for(let i=0;i<a.length;i++)a[i]=src.charCodeAt(i);model=a.buffer}
 else{const r=await fetch('portrait.glb');if(!r.ok)throw Error('Model missing');model=await r.arrayBuffer()}
 $('#download').href=URL.createObjectURL(new Blob([model],{type:'model/gltf-binary'}));
 await parse(model);draw();document.body.classList.add('ready');
}
load().catch(e=>{console.error(e);$('#info').textContent=e.message})
let last=0,frame=0;
const pointers=new Map(),clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
function hideHint(){$('#hint').style.opacity=0}
function loop(time){
 if(!spinning)return;
 yaw+=Math.min(time-last,60)*.00035;last=time;draw();frame=requestAnimationFrame(loop)
}
function spin(on){
 cancelAnimationFrame(frame);spinning=on;
 $('#spin').setAttribute('aria-pressed',on);hideHint();
 if(on){last=performance.now();frame=requestAnimationFrame(loop)}
}
function reset(){spin(false);pitch=yaw=offset=0;scale=1;draw()}
$('#spin').onclick=()=>spin(!spinning);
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
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();spin(false)});
canvas.addEventListener('webglcontextrestored',()=>{parts.length=0;setup();parse(model).then(draw)});
