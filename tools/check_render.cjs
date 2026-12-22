'use strict';
// Run with Node 22+. No network, account or credits.
const assert=require('node:assert/strict');
const cloud=require('../render-api.js');
const phone={kind:'phone',duration:4,seconds:4,duet:true};
const remote={kind:'link',duration:4,seconds:4,url:'https://example.org/shot.mp4',landscape:true};
const data='data:video/webm;base64,AQID';
const clip=cloud.request(phone,'clay','360p',data);
assert.equal(clip.model,'google/gemini-omni-1.2-flash');
assert.equal(clip.task,'edit');
assert.match(clip.prompt,/bottom half/);
assert.equal(clip.aspect_ratio,'9:16');
assert.equal(clip.input_references[0].video_url.url,data);
assert.equal(cloud.estimate(phone,'360p'),.023172*4);
const hosted=cloud.request(remote,'noir','480p');
assert.equal(hosted.model,'alibaba/happywan');
assert.equal(hosted.input_references[0].video_url.url,remote.url);
assert.equal(cloud.estimate(remote,'480p'),.4);
assert.equal(hosted.aspect_ratio,'16:9');
for(const url of ['file:///tmp/a','http://example.com','https://127.0.0.1/','https://test@example.org/',data])
 assert.throws(()=>cloud.request({...remote,url},'studio','480p'));
for(const duration of [0,1,2,3.5,16,NaN])
 assert.throws(()=>cloud.request({...phone,duration},'studio','360p',data));
assert.throws(()=>cloud.request(phone,'studio','480p',data));
assert.throws(()=>cloud.request(phone,'studio','360p',remote.url));
assert.throws(()=>cloud.jobPath('../keys'));
(async()=>{
 const auth=await cloud.authorize('https://example.org/render-connect.html');
 const params=new URL(auth.url).searchParams;
 assert.equal(params.get('limit'),'2');
 assert.equal(params.get('expiration'),'1-hour');
 assert.equal(params.get('state'),auth.state);
 assert(!auth.url.includes(auth.verifier));
 let creates=0,downloads=0,unsafe=false;
 global.fetch=async(url,options)=>{
  assert.equal(new URL(url).origin,'https://openrouter.ai');
  assert.equal(options.redirect,'error');
  assert.equal(options.credentials,'omit');
  if(url.endsWith('/auth/keys')){
   assert.equal(JSON.parse(options.body).code_verifier,auth.verifier);
   return Response.json({key:'offline'});
  }
  assert.equal(options.headers.Authorization,'Bearer offline');
  if(options.method==='POST'){creates++;return Response.json({id:'offline_1'})}
  if(url.includes('/content?')){
   downloads++;
   return new Response('test',{headers:{'Content-Type':'video/mp4'}});
  }
  return Response.json({status:'completed',unsigned_urls:[unsafe?'https://example.org/steal':url+'/content?index=0']});
 };
 const key=await cloud.exchange('test',auth.verifier);
 const id=await cloud.create(key,clip);
 assert.equal((await cloud.check(key,id)).blob.type,'video/mp4');
 unsafe=true;await assert.rejects(cloud.check(key,id),/Unexpected download/);
 assert.equal(creates,1);assert.equal(downloads,1);
 console.log('Render request, account and media checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
