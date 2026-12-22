'use strict';
// Local previews never create a job. A completed sign-in only enables review.
const FaceRender=(()=>{
 const el=id=>document.getElementById('ai'+id),dialog=el(''),video=el('Video'),quality=el('Quality');
 const show=(id,on)=>{el(id).hidden=!on},say=msg=>{el('Status').textContent=msg};
 const money=n=>'$'+(Math.ceil(n*100-1e-7)/100).toFixed(2);
 const storage='face.video.job.v1';
 let hasConnected=false,key='',auth,channel,authTimer,authSeq=0;
 let own,source,objectURL,style='studio',phase='pick',confirmed=false,selection=0;
 let reviewTimer;
 let job='',pollTimer,pollSeq=0,result;
 function remember(id){
  job=id;
  try{if(id)sessionStorage.setItem(storage,id);else sessionStorage.removeItem(storage)}catch{}
 }
 try{const id=sessionStorage.getItem(storage);if(id){FaceCloud.jobPath(id);job=id;phase='paused'}}catch{}
 function controls(){
  const pick=phase==='pick',review=pick&&!!source,finished=phase==='done',paused=phase==='paused';
  const busy=['sending','polling'].includes(phase);
  show('Screen',pick||finished||!!source);
  show('Account',key&&!busy);show('Setup',pick);show('Own',own);
  show('Review',review);show('Progress',busy);
  show('Connect',!key&&(review||paused)&&auth);show('Go',key&&review);
  show('History',!pick);show('Keys',key||!pick||hasConnected);
  show('Resume',key&&paused);show('Restart',finished||phase==='error'||paused);
  show('Download',finished);show('Share',finished&&result?.share);
  if(!confirmed){clearTimeout(reviewTimer);el('Go').disabled=false}
  if(review){
   const phone=source.kind==='phone',price=money(FaceCloud.estimate(source,quality.value));
   el('Terms').textContent=(source.duet?'“Me too” includes your camera footage. ':'')+
    (phone?'Pay & send uploads this clip and its sound to OpenRouter and Google.':
    'Pay & send shares this link, video and sound with OpenRouter and Alibaba.')+
    ' Estimated '+price+' USD. Actual cost can vary.';
   el('Go').textContent=confirmed?'Pay & send · ≈'+price:'Review render';
  }
 }
 function endAuth(){
  ++authSeq;clearTimeout(authTimer);channel?.close();channel=auth=null;
  el('Connect').removeAttribute('href');show('Connect',false);
 }
 async function prepare(){
  if(key||channel||auth||!dialog.open)return;
  endAuth();const seq=authSeq;
  try{
   if(!window.BroadcastChannel||!window.AbortSignal?.timeout)throw Error();
   const info=await FaceCloud.authorize(new URL('render-connect.html',location.href).href);
   if(seq!==authSeq)return;
   auth=info;el('Connect').href=info.url;controls();
  }catch{say('Open Face over HTTPS in an up-to-date browser to connect.')}
 }
 el('Connect').onclick=e=>{
  if(!auth||key){e.preventDefault();return}
  const pending=auth;auth=null;show('Connect',false);
  const seq=authSeq;
  channel=new BroadcastChannel('face-render-'+pending.state);
  say('Finish signing in, then return to this tab. No video has been sent.');
  show('Retry',true);
  authTimer=setTimeout(()=>resetAuth('Sign-in timed out. Try connecting again.'),600000);
  channel.onmessage=async({data})=>{
   if(!data?.code||data.state!==pending.state||seq!==authSeq)return;
   channel.postMessage('received');channel.close();channel=null;clearTimeout(authTimer);
   show('Retry',false);say('Finishing sign-in…');
   try{
    const token=await FaceCloud.exchange(data.code,pending.verifier);
    if(seq!==authSeq)return;
    hasConnected=true;key=token;confirmed=false;controls();
    say(job?'Connected. Check your existing job without starting another.':'Connected for this tab. No video sent. Disconnect clears the key here. Manage keys revokes it.');
   }catch{if(seq===authSeq)resetAuth('Couldn’t connect. Reopen sign-in and try again.')}
  };
 };
 function resetAuth(message){
  endAuth();show('Retry',false);key='';confirmed=false;controls();say(message);
  if(source||job)prepare();
 }
 el('Retry').onclick=()=>resetAuth('Ready to reconnect. Only the latest sign-in will work.');
 el('Account').onclick=()=>resetAuth('Key removed from this tab. Revoke it at OpenRouter under Manage keys.');
 function clean(){
  selection++;source=result=null;confirmed=false;
  video.onloadedmetadata=video.onerror=null;video.pause();video.removeAttribute('src');video.load();
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=null;el('Download').removeAttribute('href');
  show('Video',false);show('Empty',true);
 }
 function explain(){
  confirmed=false;controls();
  if(!key&&!channel){
   say('Use OpenRouter credits. Sign-in suggests a $2 limit for one hour. Connecting sends no clip.');prepare();
  }else if(key)say('Check your preview before paying. AI can change faces and sound.');
 }
 function invalid(message){clean();controls();say(message)}
 function preview(take){
  clean();controls();const seq=selection,phone=!!take.file;
  let path;
  if(phone){
   const type=take.file.type.split(';')[0].toLowerCase();
   if(!['video/mp4','video/webm'].includes(type))return invalid('Choose an MP4 or WebM file.');
   if(take.file.size>15*1024*1024)return invalid('Choose a smaller video, up to 15 MB.');
   take={...take,file:take.file.slice(0,take.file.size,type)};
   path=objectURL=URL.createObjectURL(take.file);
  }else{
   try{path=FaceCloud.link(take.url)}catch{return invalid('Use a direct public HTTPS video link.')}
  }
  show('URL',false);say('Reading video…');
  video.onerror=()=>{if(seq===selection&&phase==='pick')invalid('Can’t play this video. Try a direct MP4 or WebM that opens in this browser.')};
  video.onloadedmetadata=()=>{
   if(seq!==selection||phase!=='pick')return;
   const seconds=take.seconds||video.duration,width=video.videoWidth,height=video.videoHeight;
   if(!width||!height||!Number.isFinite(seconds)||seconds<(phone?3:2)-.05||seconds>(phone?15:45)+.05)
    return invalid(phone?'Choose a 3–15 second video with a known length. Trim longer takes on your phone.':'HappyWan needs a 2–45 second video with a known length.');
   source={...take,kind:phone?'phone':'link',seconds,duration:Math.round(seconds),landscape:width>height&&!take.demo,square:width===height||take.demo};
   const engine=FaceCloud.engines[source.kind];
   el('Engine').textContent=engine.name;el('Time').textContent=(take.source||'Video')+' · '+(+seconds.toFixed(1))+'s';
   el('Rate').href='https://openrouter.ai/'+engine.model;
   quality.replaceChildren(...Object.keys(engine.rates).map((res,i)=>new Option(res+(i?' · HD':' · Draft'),res)));
   show('Empty',false);show('Video',true);explain();
  };
  video.src=path;
 }
 el('File').onclick=()=>el('Input').click();
 el('Input').onchange=()=>{
  const f=el('Input').files[0];el('Input').value='';
  if(f)preview({file:f,source:'Device'});
 };
 el('Hosted').onclick=()=>{
  if(!el('URL').hidden){show('URL',false);return}
  clean();controls();show('URL',true);el('Link').focus();
  say('Preview loads the link from its host. Use a public video URL without private access tokens.');
 };
 el('URL').onsubmit=e=>{e.preventDefault();preview({url:el('Link').value.trim(),source:'Link'})};
 el('Demo').onclick=()=>preview({url:'https://jamescamera.github.io/face/perform/Face-Beat.mp4',demo:true,source:'Demo'});
 el('Own').onclick=()=>preview(own);
 quality.onchange=explain;
 for(const b of el('Looks').children)b.onclick=()=>{
  style=b.dataset.style;for(const c of el('Looks').children)c.setAttribute('aria-pressed',c===b);
  explain();
 };
 const read=file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);reader.onerror=reader.onabort=()=>reject(Error());
  reader.readAsDataURL(file);
 });
 el('Go').onclick=async()=>{
  if(!key||!source||phase!=='pick'||job||el('Go').disabled)return;
  if(!confirmed){
   confirmed=true;controls();
   // Do not let a double tap on Review spend credits.
   el('Go').disabled=true;reviewTimer=setTimeout(()=>{el('Go').disabled=false},800);
   say('Paid render · '+el('Engine').textContent+' · '+style+' · '+quality.value+'. Once sent, closing Face won’t cancel the charge.');
   return;
  }
  phase='sending';confirmed=false;video.pause();controls();say('Sending your video. Keep this tab open…');
  let submitted=false;
  try{
   const body=FaceCloud.request(source,style,quality.value,source.file?await read(source.file):null);
   submitted=true;
   remember(await FaceCloud.create(key,body,AbortSignal.timeout(120000)));
   poll();
  }catch(e){
   phase='error';controls();
   const warning=submitted&&(!e.status||e.status>=500)?'Submission unconfirmed. Check account activity before trying again to avoid a second charge.':
    e.status?e.message:'Unable to prepare the video.';
   if(e.status===401)resetAuth(warning);else say(warning);
  }
 };
 async function poll(){
  const seq=++pollSeq;clearTimeout(pollTimer);
  phase='polling';controls();say('Checking your render…');
  try{
   const data=await FaceCloud.check(key,job,AbortSignal.timeout(90000));
   if(seq!==pollSeq)return;
   if(['pending','in_progress'].includes(data.status)){
    say((data.status==='pending'?'Queued. ':'Rendering. ')+'You can close this panel and reopen AI Render in this tab. Closing won’t cancel the job.');
    pollTimer=setTimeout(poll,5000);return;
   }
   if(['failed','cancelled','expired'].includes(data.status)){
    remember('');phase='error';controls();say('Render '+data.status+'. Check account activity for details.');return;
   }
   if(!data.blob)throw Error();
   clean();phase='done';
   const webm=data.blob.type.includes('webm');
   const file=new File([data.blob],webm?'Face-render.webm':'Face-render.mp4',{type:webm?'video/webm':'video/mp4'});
   objectURL=URL.createObjectURL(file);
   video.src=objectURL;show('Empty',false);show('Video',true);
   el('Download').href=objectURL;el('Download').download=file.name;
   result={file,share:false};
   try{result.share=!!navigator.share&&navigator.canShare?.({files:[file]})}catch{}
   say('Render ready.'+(Number.isFinite(data.cost)?' Cost $'+data.cost.toFixed(3)+'.':'')+' Save it before leaving this tab.');controls();
  }catch(e){
   if(seq!==pollSeq)return;
   phase='paused';controls();
   if(e.status===401)resetAuth('Reconnect to check the existing render.');
   else say((e.status?e.message:'Connection interrupted.')+' Check again without starting another job.');
  }
 }
 el('Resume').onclick=()=>{if(phase==='paused'&&job&&key)poll()};
 el('Share').onclick=async()=>{
  try{await navigator.share({files:[result.file]})}catch(e){if(e.name!=='AbortError')say('Sharing failed. Use Save video.')}
 };
 function start(take){
  clean();phase='pick';own=take;controls();show('URL',false);el('Link').value='';
  say('Preview free on this device. Rendering uses OpenRouter credits.');
  if(own)preview(own);
 }
 el('Restart').onclick=()=>{
  if(phase==='paused'&&!confirm('Forget the saved job? This won’t cancel it or prevent charges.'))return;
  if(phase==='done'&&!confirm('Clear this result? Save the video first if you want to keep it.'))return;
  ++pollSeq;clearTimeout(pollTimer);remember('');start(own);
 };
 function open(take){
  if(dialog.open)return;
  document.querySelector('#noGL video')?.pause();
  dialog.showModal();dialog.scrollTop=0;
  if(phase==='pick')start(take);
  else if(phase==='paused'&&!key){controls();say('Reconnect to check your saved render. This won’t create a new job.');prepare()}
  else controls();
 }
 function reopen(){if(phase==='pick')return false;open();return true}
 function close(){
  video.pause();endAuth();show('Retry',false);
  if(phase==='pick'||phase==='error'){start(null);el('Input').value=''}
  else if(phase==='done')own=null;
  dialog.close();
 }
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.oncancel=e=>{e.preventDefault();close()};
 el('Close').onclick=close;
 el('Fallback').onclick=()=>open();
 function visit(){if(location.hash==='#render')open()}
 window.addEventListener('hashchange',visit);visit();
 return {open,reopen};
})();
