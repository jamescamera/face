'use strict';
// All authenticated requests stay on one origin. Never follow a provider-supplied
// polling URL with the account key, or automatically retry a creation request.
const FaceCloud=(()=>{
 const host='https://openrouter.ai', endpoint=host+'/api/v1';
 const looks={
  studio:'Photoreal editorial portrait. Softbox from camera left, natural skin texture, individual hair strands and a muted teal studio backdrop.',
  chrome:'Liquid silver sculpture. Mirror-polished chrome skin and hair, white strip lights reflected in the contours, black gallery background.',
  clay:'Hand-crafted stop-motion portrait in coloured modelling clay. Visible thumbprints, sculpted hair, warm paper backdrop and soft miniature studio lighting.',
  noir:'Photographic black and white film portrait. A hard sidelight through blinds, fine 35mm grain and a deep charcoal background.'
 };
 const engines={
  phone:{model:'google/gemini-omni-1.2-flash',name:'Gemini Omni 1.2 Flash',rates:{'360p':.023172,'720p':.069504}},
  link:{model:'alibaba/happywan',name:'HappyWan',rates:{'480p':.05,'720p':.10}}
 };
 function link(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||
    /^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\.|^0\.|\.local$|\.localhost$/i.test(u.hostname))throw Error('Use a hosted HTTPS video link.');
  return u.href;
 }
 function estimate(src,res){
  const rate=engines[src.kind].rates[res];
  if(!rate||!Number.isFinite(src.seconds))throw Error('Check duration and resolution.');
  return rate*(src.duration+(src.kind==='link'?src.seconds:0));
 }
 function request(src,look,res,video){
  const phone=src.kind==='phone',engine=engines[src.kind];
  if(!engine||!Object.hasOwn(looks,look)||!Object.hasOwn(engine.rates,res)||
     !Number.isInteger(src.duration)||src.duration<(phone?3:2)||src.duration>(phone?15:45))throw Error('Check clip settings.');
  if(phone&&!/^data:video\/(mp4|webm);base64,/.test(video))throw Error('Choose an MP4 or WebM.');
  const subject=src.duet?'Use the animated subject in the bottom half only. Remove the top panel completely. ':
   src.demo?'Use only the portrait on the right of Video 1. Remove the left motion guide. ':'Use the main subject of the video. ';
  const prompt=subject+'One continuous shot of a single floating head, framed from hair to just below the chin. Keep the same identity, proportions, hairstyle and facial hair. Match the original head turns, gaze, blinks and lip movements precisely, in sync with the original sound. Preserve any speech and pauses. No new speech, music, titles or cuts. '+looks[look];
  return {model:engine.model,task:phone?'edit':'generate',prompt,duration:src.duration,resolution:res,
   aspect_ratio:phone?(src.landscape?'16:9':'9:16'):src.landscape?'16:9':src.square?'1:1':'9:16',
   generate_audio:true,input_references:[{type:'video_url',video_url:{url:phone?video:link(src.url)}}]};
 }
 function b64(bytes){return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')}
 async function authorize(callback){
  const verifier=b64(crypto.getRandomValues(new Uint8Array(48))),state=b64(crypto.getRandomValues(new Uint8Array(24)));
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const query=new URLSearchParams({callback_url:callback,code_challenge:b64(new Uint8Array(digest)),code_challenge_method:'S256',
   state,key_label:'Face Perform',limit:'2',expiration:'1-hour'});
  return {url:host+'/auth?'+query,state,verifier};
 }
 async function call(path,key,body,signal){
  const headers={};
  if(key)headers.Authorization='Bearer '+key;
  if(body)headers['Content-Type']='application/json';
  const r=await fetch(endpoint+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
   referrerPolicy:'no-referrer',redirect:'error',credentials:'omit',cache:'no-store',signal});
  if(!r.ok){
   const message=({400:'Check the video format, length and settings.',401:'Reconnect your OpenRouter account.',
    402:'Check your OpenRouter balance and key limit.',403:'Check your account and model permissions.',
    404:'Job or model unavailable.',410:'This download has expired.',413:'Use a smaller clip.',422:'Try a shorter video or another format.',429:'Rate limit reached. Wait a minute.'})[r.status]||'The provider is temporarily unavailable.';
   throw Object.assign(Error(message),{status:r.status});
  }
  return r;
 }
 async function exchange(code,verifier){
  const response=await call('/auth/keys',null,{code,code_verifier:verifier,code_challenge_method:'S256'},AbortSignal.timeout(30000));
  const {key}=await response.json();
  if(typeof key!=='string'||!key)throw Error('Connection failed.');
  return key;
 }
 function jobPath(id){
  if(typeof id!=='string'||!/^[-_a-zA-Z0-9]{1,200}$/.test(id))throw Error('Unexpected job reference.');
  return '/videos/'+id;
 }
 async function create(key,body,signal){
  const result=await (await call('/videos',key,body,signal)).json();
  jobPath(result.id);return result.id;
 }
 async function check(key,id,signal){
  const path=jobPath(id);
  const data=await (await call(path,key,null,signal)).json();
  if(data.status!=='completed')return {status:data.status};
  const u=new URL(data.unsigned_urls?.[0]||endpoint+path+'/content?index=0',host);
  if(u.origin!==host||u.pathname!=='/api/v1'+path+'/content'||u.username||u.password)throw Error('Unexpected download address.');
  const media=await call(path+'/content'+u.search,key,null,signal);
  const blob=await media.blob();
  if(!blob.size||!/^video\/|^application\/octet-stream/.test(blob.type))throw Error('The download was not a video.');
  return {status:data.status,blob,cost:data.usage?.cost};
 }
 return {engines,link,estimate,request,authorize,exchange,create,check,jobPath};
})();
if(typeof module!=='undefined')module.exports=FaceCloud;
