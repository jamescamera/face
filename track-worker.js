// Finds a face and its expression in each camera frame, away from the drawing.
// MediaPipe reads the pictures on the device. Its library would also report
// usage to Google, so nothing in this worker may contact another site.
const here=new URL('./mediapipe/',self.location.href),plain=self.fetch.bind(self);
self.fetch=(input,options)=>{
 const url=new URL(input?.url||input,self.location.href);
 return ['blob:','data:'].includes(url.protocol)||url.origin===self.location.origin?plain(input,options):Promise.resolve(new Response(null,{status:204}));
};
for(const name of ['XMLHttpRequest','WebSocket','EventSource','WebTransport'])try{self[name]=undefined}catch{/* Read only here. */}

let finder=null;
async function start(){
 const {FaceLandmarker}=await import(new URL('vision_bundle.mjs',here).href);
 const files={wasmLoaderPath:new URL('vision_wasm_module_internal.js',here).href,wasmBinaryPath:new URL('vision_wasm_module_internal.wasm',here).href};
 const model=new Uint8Array(await (await fetch(new URL('face_landmarker.task',here))).arrayBuffer());
 const make=delegate=>FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetBuffer:model.slice(),delegate},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true});
 let delegate='GPU';
 try{finder=await make('GPU')}catch{delegate='CPU';finder=await make('CPU')}
 postMessage({ready:true,delegate});
}
self.onmessage=async({data})=>{
 if(data.start){try{await start()}catch(e){postMessage({failed:String(e?.message||e)})}return}
 const {frame,time}=data,from=performance.now();
 try{
  const found=finder.detectForVideo(frame,time),shapes=found.faceBlendshapes[0]?.categories,matrix=found.facialTransformationMatrixes[0]?.data;
  if(!shapes||!matrix){postMessage({time,face:null});return}
  const values={};for(const c of shapes)values[c.categoryName]=c.score;
  const points=new Float32Array(2*found.faceLandmarks[0].length);
  found.faceLandmarks[0].forEach((p,i)=>{points[2*i]=p.x;points[2*i+1]=p.y});
  postMessage({time,face:{values,matrix:Array.from(matrix),points},took:performance.now()-from},[points.buffer]);
 }catch(e){postMessage({time,face:null,error:String(e?.message||e)})}
 finally{frame.close()}
};
