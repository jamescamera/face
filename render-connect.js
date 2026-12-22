'use strict';
(()=>{
 const params=new URLSearchParams(location.search);
 history.replaceState(null,'',location.pathname);
 const state=params.get('state'),code=params.get('code'),notice=document.getElementById('notice');
 if(!code||!state||!/^[-_A-Za-z0-9]{32}$/.test(state)){
  notice.textContent='No account connected. Return to Face and try again.';return;
 }
 // No key or verifier is sent between tabs. The original tab alone can redeem the code.
 const channel=new BroadcastChannel('face-render-'+state);
 channel.onmessage=e=>{
  if(e.data!=='received')return;
  channel.close();notice.textContent='Return to Face. You can close this tab.';window.close();
 };
 channel.postMessage({state,code});
})();
