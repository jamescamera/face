// Open the Yoshi page in Chromium and exercise every control.
// node tools/check_yoshi.cjs [screenshot folder] [desktop|phone|flat]
// With the argument "turn" it rebuilds yoshi/turn.webp instead.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const root=path.join(__dirname,'..'),out=process.argv[2],only=process.argv[3];
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.bin':'application/octet-stream'};
(async()=>{
  const server=http.createServer((q,r)=>{
    let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';
    fs.readFile(p,(e,b)=>{r.writeHead(e?404:200,{'content-type':types[path.extname(p)]||'text/plain'});r.end(b)});
  }).listen(0);
  await new Promise(r=>server.on('listening',r));
  const url='http://localhost:'+server.address().port+'/yoshi/';
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  async function open(options,init){
    const context=await browser.newContext({acceptDownloads:true,...options}),page=await context.newPage(),errors=[];
    // The first full coat and 2048 px capture can take longer on software GL.
    page.setDefaultTimeout(120000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.status()+' '+r.url())});
    if(init)await page.addInitScript(init);
    await page.goto(url);await page.waitForFunction(()=>document.body.classList.contains('ready'),null,{timeout:60000});
    return {page,errors,shot:n=>out&&page.screenshot({path:path.join(out,n+'.png')})};
  }
  function checkGLB(file){
    const b=fs.readFileSync(file);assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
    const n=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+n)),bin=b.readUInt32LE(20+n);
    assert.equal(doc.buffers[0].byteLength,bin);
    for(const a of doc.accessors){
      const v=doc.bufferViews[a.bufferView],size={5121:1,5125:4,5126:4}[a.componentType]*{SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
      assert(v.byteOffset%4===0&&v.byteLength===a.count*size&&v.byteOffset+v.byteLength<=bin);
    }
    for(const m of doc.meshes)for(const p of m.primitives){
      const count=doc.accessors[p.attributes.POSITION].count;
      if(p.indices===undefined){assert.equal(count%3,0);continue}
      const a=doc.accessors[p.indices],v=doc.bufferViews[a.bufferView];let top=0;
      for(let i=0;i<a.count;i++)top=Math.max(top,b.readUInt32LE(28+n+v.byteOffset+i*4));
      assert(top<count,m.name+' index range');
    }
    return doc.meshes.map(m=>m.name).join(', ')+' '+(b.length/1e6).toFixed(1)+' MB';
  }
  const download=async(page,button)=>{const [d]=await Promise.all([page.waitForEvent('download'),page.click(button)]);return d.path()};
  const still={reducedMotion:'reduce'};
  const tests={
    async desktop(){
      const {page,errors,shot}=await open({viewport:{width:1280,height:800},...still});
      await page.waitForTimeout(500);await shot('desktop');
      const image=()=>page.evaluate(()=>canvas.toDataURL());
      const before=await image();
      await page.click('#face');await page.waitForTimeout(900);await shot('desktop-face');assert.notEqual(await image(),before);
      await page.click('#reset');await page.focus('canvas');await page.keyboard.press('ArrowRight');
      assert(await page.evaluate(()=>state.face===0&&state.yaw>home.yaw));
      const png=fs.readFileSync(await download(page,'#photo'));assert.equal(png.readUInt32BE(16),2048);
      if(out)fs.writeFileSync(path.join(out,'photo.png'),png);
      console.log('glb',checkGLB(await download(page,'#download')));
      assert.deepEqual(errors,[]);
    },
    async phone(){
      const {page,errors,shot}=await open({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
      // Software rendering cannot animate the full coat, so thin it for this pass.
      await page.evaluate(()=>{detail=.10;sharp=.7;awake=-1e9;size()});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');
      assert(await page.evaluate(()=>[...document.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})),'controls fit');
      await page.waitForTimeout(500);await shot('phone');
      await page.click('#bubbles');await page.waitForTimeout(3500);await shot('phone-bubbles');
      assert(await page.evaluate(()=>state.face>.5&&frame.look.some(v=>Math.abs(v)>.02)),'follows the bubble');
      await page.click('#reset');
      await page.evaluate(()=>{state.yaw=1;state.face=0;look.next=0;Math.random=()=>.3});
      await page.waitForFunction(()=>look.now[0]<-.75,null,{timeout:15000});await shot('phone-shoulder'); // looks back at you
      await page.click('#theme');await page.click('#surfaces button:nth-child(2)');await page.waitForTimeout(600);await shot('phone-clay');
      await page.setViewportSize({width:320,height:568});await page.waitForTimeout(500);await shot('small');
      assert(await page.evaluate(()=>[...document.querySelectorAll('footer button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})),'controls fit at 320');
      assert.deepEqual(errors,[]);
    },
    async flat(){
      const {page,errors,shot}=await open({viewport:{width:900,height:700}},()=>{
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...a){return type==='webgl2'?null:get.call(this,type,...a)};
      });
      assert(await page.locator('.fallback').isVisible());assert(!await page.locator('#face').isVisible());
      await page.waitForTimeout(300);await shot('flat');
      console.log('flat glb',checkGLB(await download(page,'#download')));
      assert.deepEqual(errors,[]);
    },
    async turn(){
      const {page}=await open({viewport:{width:400,height:400},...still});
      const data=await page.evaluate(()=>{
        const sheet=document.createElement('canvas'),x=sheet.getContext('2d');sheet.width=sheet.height=2560;x.imageSmoothingQuality='high';
        canvas.width=canvas.height=1280;
        for(let i=0;i<16;i++){draw({yaw:i*PI/8,pitch:.106});x.drawImage(canvas,i%4*640,Math.floor(i/4)*640,640,640)}
        return sheet.toDataURL('image/webp',.91);
      });
      fs.writeFileSync(path.join(root,'yoshi/turn.webp'),Buffer.from(data.split(',')[1],'base64'));
    }
  };
  const list=out==='turn'?['turn']:only?[only]:['desktop','phone','flat'];
  for(const t of list){await tests[t]();console.log('ok',t)}
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1)});
