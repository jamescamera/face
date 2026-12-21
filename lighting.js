'use strict';
(()=>{
 const panel=$('#lighting'),toggle=$('#light'),render=$('#renderHD');
 const dialog=$('#renderDialog'),save=$('#saveHD'),close=$('#dismissHD');
 const preview=$('#renderDialog img'),progress=$('#renderDialog progress');
 const status=$('#renderDialog p'),title=$('#renderTitle');
 const choices=Array.from($('#lamps').children);
 let task=null;
 function open(on){
  panel.hidden=!on;
  toggle.setAttribute('aria-expanded',on);
  if(!on)return;
  hideHint();
  const reason=!document.body.classList.contains('ready')?'Wait for the portrait to load.':
   !$('#voice').hidden?'Close Voice to render a still.':
   !$('#game').hidden?'Close the game to render a still.':
   current!==models.gnm||mode!==0?'Select GNM and Photo to render a still.':
   !window.Worker?'HD unavailable here. Use the camera for a PNG.':'';
  render.disabled=!!reason;
  $('#hdNote').textContent=reason||'Ray-traced shadows · Transparent PNG';
  choices[lighting].focus({preventScroll:true});
 }
 toggle.onclick=()=>{if(!document.body.classList.contains('encoding'))open(panel.hidden)};
 $('#closeLight').onclick=()=>{open(false);toggle.focus()};
 document.addEventListener('pointerdown',e=>{
  if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))open(false);
 });
 document.addEventListener('focusin',e=>{
  if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))open(false);
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(!panel.hidden||dialog.open)){
   e.stopImmediatePropagation();e.preventDefault();
   if(dialog.open)cancel();else $('#closeLight').click();
  }
 },true);
 choices.forEach((button,i)=>button.onclick=()=>{
  lighting=i;
  choices.forEach((el,k)=>el.setAttribute('aria-pressed',k===i));
  document.body.dataset.light=i;
  $('#light span').textContent=lights[i].name;
  draw();
 });
 function cancel(resume=true){
  open(false);
  if(!task)return;
  const old=task;task=null;
  old.worker?.terminate();
  if(old.url)URL.revokeObjectURL(old.url);
  preview.removeAttribute('src');save.removeAttribute('href');
  dialog.close();
  if(resume){spin(old.spin);perform(old.play);toggle.focus()}
 }
 window.cancelRender=()=>cancel(false);
 close.onclick=()=>cancel();
 dialog.oncancel=e=>{e.preventDefault();cancel()};
 canvas.addEventListener('webglcontextlost',window.cancelRender);
 function failed(job){
  if(job!==task)return;
  job.worker?.terminate();
  title.textContent='Render unavailable';
  status.textContent='Try again or use the camera for a standard PNG.';
  close.textContent='Close';progress.hidden=true;
 }
 function finish(job,{matrix,depth,size}){
  if(job!==task)return;
  job.worker.terminate();
  status.textContent='Preparing transparent PNG…';progress.value=.94;
  const tex=gl.createTexture();
  try{
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,size,size,0,gl.RED,gl.FLOAT,depth);
   gl.activeTexture(gl.TEXTURE0);
   const side=Math.min(2048,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
   draw(side,false,{matrix,texture:tex});
   if(gl.getError()!==gl.NO_ERROR)throw Error('HD draw failed');
   canvas.toBlob(blob=>{
    if(job!==task)return;
    if(!blob){failed(job);return}
    title.textContent=lights[lighting].name;
    progress.hidden=true;
    status.textContent=side+' × '+side+' · Transparent PNG';
    close.textContent='Done';save.hidden=preview.hidden=false;
    save.download='Face-'+lights[lighting].name.replace(' ','-')+'-HD.png';
    save.href=preview.src=job.url=URL.createObjectURL(blob);
    save.focus({preventScroll:true});
   });
  }catch{failed(job)}
  finally{gl.activeTexture(gl.TEXTURE0);gl.deleteTexture(tex);draw()}
 }
 render.onclick=()=>{
  if(task||current!==models.gnm||!current.ready||mode!==0||!$('#voice').hidden||!$('#game').hidden)return;
  open(false);
  const rig=current.rigs[0],job=task={spin:spinning,play:performing};
  settle();spin(false);perform(false);
  title.textContent='Rendering '+lights[lighting].name;
  save.hidden=preview.hidden=true;progress.hidden=false;progress.value=.03;
  status.textContent='Tracing shadows…';close.textContent='Cancel';
  dialog.showModal();
  try{
   const worker=job.worker=new Worker('shadows.js?v=1');
   worker.onerror=worker.onmessageerror=()=>failed(job);
   worker.onmessage=({data})=>{
    if(job!==task)return;
    if(data.depth)finish(job,data);
    else progress.value=data.progress*.91;
   };
   // Positions and indices stay live in the viewer. Transfer copies to
   // the worker so cancellation leaves all animation buffers intact.
   const indices=new Uint32Array(rig.indices.reduce((n,ix)=>n+ix.length,0));
   let offset=0;
   for(const ix of rig.indices){indices.set(ix,offset);offset+=ix.length}
   const meshes=[
    {positions:rig.pos.slice(),indices},
    {positions:rig.hair.positions.slice(),indices:rig.hair.indices.slice(),transform:rig.head},
    {positions:rig.cap.positions.slice(),indices:rig.cap.indices.slice(),transform:rig.neck}
   ];
   worker.postMessage({meshes,light:lights[lighting].key,yaw,pitch,size:1152},
     meshes.flatMap(m=>[m.positions.buffer,m.indices.buffer]));
  }catch{failed(job)}
 };
})();
