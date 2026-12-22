'use strict';

// Live shadows and baked ambient occlusion, both from depth maps on the GPU.
// The key light follows the camera, so its map is redrawn when the pose or the
// view changes. Occlusion is baked once per vertex in the resting pose.
// shadows.js remains the reference for HD stills and shares this projection.
const SHADOW_SPAN=.54,SHADOW_DEPTH=.3;
// Shared by every vertex shader that follows the full figure's skeleton.
const SKELETON=`
 layout(location=5) in vec4 joints;
 layout(location=6) in vec4 weights;
 layout(location=7) in vec3 shift;
 uniform highp sampler2D bones;
 uniform float shiftScale;
 mat4 skeleton(){
  mat4 m=mat4(0.);
  for(int i=0;i<4;i++){
   if(weights[i]==0.)continue;
   int j=int(joints[i]+.5);
   m+=weights[i]*mat4(texelFetch(bones,ivec2(0,j),0),texelFetch(bones,ivec2(1,j),0),texelFetch(bones,ivec2(2,j),0),vec4(0.,0.,0.,1.));
  }
  return transpose(m);
 }`;
function lightMatrix(light){
 const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
 const z=unit(light),x=unit(Math.abs(z[1])>.999?[1,0,0]:[z[2],0,-z[0]]);
 const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
 return new Float32Array([x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]]);
}
function link(vertex,fragment){
 const p=gl.createProgram();
 for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const sh=gl.createShader(kind);
  gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(p,sh);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const names={};
 return {p,loc:n=>n in names?names[n]:names[n]=gl.getUniformLocation(p,n)};
}
// The full figure passes its own scale, resolution and skeleton.
function createOcclusion({span=SHADOW_SPAN,range=SHADOW_DEPTH,grain=1,live:LIVE=1024,bake:BAKE=512,matrix:follow=null,prepare=null}={}){
 const ROW=1024;
 const place=`${follow?SKELETON:''}
 uniform vec3 centre;
 uniform mat4 bind;
 uniform vec2 camera;
 uniform mat3 light;
 vec3 turn(vec3 a){
  float s=sin(camera.x),c=cos(camera.x),d=sin(camera.y),f=cos(camera.y);
  vec3 b=vec3(c*a.x+s*a.z,a.y,c*a.z-s*a.x);
  return vec3(b.x,f*b.y-d*b.z,d*b.y+f*b.z);
 }
 vec3 project(vec3 p){return light*turn(${follow?'(skeleton()*vec4((bind*vec4(p,1.)).xyz+shift*shiftScale,1.)).xyz':'(bind*vec4(p,1.)).xyz'}-centre);}`;
 const caster=link(`layout(location=0) in vec3 p;${place}
 void main(){vec3 q=project(p);gl_Position=vec4(q.xy/${(span/2).toFixed(4)},-q.z/${range.toFixed(4)},1.);}`,
 'void main(){}');
 // One point per vertex, written to its own texel. Additive blending sums the
 // directions, so no pixels are read back to the CPU.
 const gather=link(`layout(location=0) in vec3 p;
 layout(location=1) in vec3 n;${place}
 uniform highp sampler2D depths;
 uniform vec2 size;
 uniform int base;
 uniform bool volume;
 uniform vec3 toward;
 uniform float weight;
 flat out float value;
 void main(){
  int i=gl_VertexID+base;
  gl_Position=vec4((vec2(i%${ROW},i/${ROW})+.5)/size*2.-1.,0.,1.);
  gl_PointSize=1.;
  vec3 N=normalize(volume?vec3(p.x*1.4,.5*(p.y-.009+sqrt((p.y-.009)*(p.y-.009)+.0016))-.038,p.z):n);
  float facing=dot(N,toward);
  vec3 q=project(p+N*${(.0011*grain).toFixed(5)});
  float z=${range.toFixed(4)}*(1.-2.*texture(depths,q.xy/${span.toFixed(4)}+.5).r);
  float open=1.-smoothstep(${(.0008*grain).toFixed(5)},volume?.010:${(.0028*grain).toFixed(5)},z-q.z);
  value=weight*open*(volume?.67*(.5+.5*facing):max(facing,0.));
 }`,`flat in float value;out vec4 frag;void main(){frag=vec4(value);}`);
 function target(size){
  const texture=gl.createTexture(),frame=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],
   [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {texture,frame,size};
 }
 const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 const ready=(c,centre)=>{if(prepare)prepare(c,centre);else gl.uniform3f(c.loc('centre'),0,.023,0)};
 const bound=(part,rig)=>follow?follow(part):rig?part.surface===9?rig.neck:part.solid?rig.head:identity:identity;
 function cast(map,parts,rig,matrix,yaw,pitch,centre){
  gl.useProgram(caster.p);ready(caster,centre);
  gl.bindFramebuffer(gl.FRAMEBUFFER,map.frame);
  gl.viewport(0,0,map.size,map.size);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(caster.loc('camera'),yaw,pitch);
  gl.uniformMatrix3fv(caster.loc('light'),false,matrix);
  for(const part of parts){
   // Eyes and mouth sit behind the lids and lips. They receive shadows only.
   if([1,2,3,7,8].includes(part.surface))continue;
   gl.uniformMatrix4fv(caster.loc('bind'),false,bound(part,rig));
   gl.bindVertexArray(part.vao);
   gl.drawElements(gl.TRIANGLES,part.solid||part.idx.count,part.solid?gl.UNSIGNED_INT:part.idx.componentType,0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 const live=target(LIVE);
 // Occlusion for each group of vertices: the red channel without the hair for
 // Clay, the green channel with it for Photo.
 function bake(parts,rig,groups){
  const total=groups.reduce((n,g)=>{g.part.aoBase=n;for(const p of g.shared||[])p.aoBase=n;return n+g.count},0);
  const height=Math.ceil(total/ROW),texture=gl.createTexture(),frame=gl.createFramebuffer();
  const float=gl.getExtension('EXT_color_buffer_float');
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,float?gl.RGBA16F:gl.RGBA8,ROW,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const map=target(BAKE),hair=parts.filter(p=>p.solid),bare=parts.filter(p=>!p.solid);
  const count=56;
  for(let i=0;i<count;i++){
   // A Fibonacci sphere spreads the directions evenly.
   const y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),a=i*2.399963;
   const toward=[r*Math.cos(a),y,r*Math.sin(a)],matrix=lightMatrix(toward);
   for(let pass=0;pass<(hair.length?2:1);pass++){
    cast(map,pass?parts:bare,rig,matrix,0,0);
    gl.useProgram(gather.p);ready(gather);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.viewport(0,0,ROW,height);
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.colorMask(!pass,!!pass||!hair.length,false,false);
    gl.bindTexture(gl.TEXTURE_2D,map.texture);
    gl.uniform1i(gather.loc('depths'),0);
    gl.uniform2f(gather.loc('camera'),0,0);
    gl.uniform2f(gather.loc('size'),ROW,height);
    gl.uniform3fv(gather.loc('toward'),toward);
    gl.uniform1f(gather.loc('weight'),4/count);
    gl.uniformMatrix3fv(gather.loc('light'),false,matrix);
    for(const {part,count} of groups){
     if(part.solid&&!pass)continue;
     gl.uniformMatrix4fv(gather.loc('bind'),false,bound(part,rig));
     gl.uniform1i(gather.loc('base'),part.aoBase);
     gl.uniform1i(gather.loc('volume'),!!part.solid);
     gl.bindVertexArray(part.vao);
     gl.drawArrays(gl.POINTS,0,count);
    }
    gl.colorMask(true,true,true,true);
    gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
   }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.deleteFramebuffer(frame);gl.deleteFramebuffer(map.frame);gl.deleteTexture(map.texture);
  return texture;
 }
 return {live,cast,bake};
}
