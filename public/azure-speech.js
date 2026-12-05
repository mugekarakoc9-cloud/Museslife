
import {change,who} from './data.js';
import {dateKey} from './model.js';
import {esc,icon} from './ui.js';

// Capture only while a pronunciation exercise is active. No raw audio is persisted.
let current=null;
export function stopAzure(){
 const active=current;if(!active)return;current=null;active.cancel();
}
export function wav16(chunks,rate){
 const size=chunks.reduce((n,c)=>n+c.length,0),samples=new Float32Array(size);let p=0;
 for(const c of chunks){samples.set(c,p);p+=c.length;}
 const ratio=rate/16000,n=Math.floor(size/ratio),out=new ArrayBuffer(44+2*n),v=new DataView(out);
 const tag=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i));};
 tag(0,'RIFF');v.setUint32(4,36+n*2,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio));let sum=0;for(let j=a;j<Math.min(b,size);j++)sum+=samples[j];const x=Math.max(-1,Math.min(1,sum/(b-a)));v.setInt16(44+i*2,x<0?x*32768:x*32767,true);}
 return new Blob([out],{type:'audio/wav'});
}
const num=n=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(100,n)):null;
function scoreRow(label,score){
 return num(score)===null?'':'<div class="between"><small>'+esc(label)+'</small><b>'+Math.round(score)+'/100</b></div><div class="bar"><i style="width:'+num(score)+'%"></i></div>';
}
export function showAzure(report,result){
 const names={Omission:'Atlanan kelime',Insertion:'Fazladan kelime',Mispronunciation:'Telaffuz hatası',UnexpectedBreak:'Gereksiz duraklama',MissingBreak:'Eksik duraklama',Monotone:'Monoton tonlama'};
 const score=n=>num(n)===null?'—':Math.round(n)+'/100';
 const color=n=>num(n)===null?'inherit':n<60?'#d94646':n<80?'#c38620':'#24945d';
 const s=result.scores||{},words=result.words||[];
 const weak=words.flatMap(w=>(w.phonemes||[]).map(p=>({...p,word:w.word}))).filter(p=>num(p.accuracy)!==null&&p.accuracy<80).sort((a,b)=>a.accuracy-b.accuracy).slice(0,5);
 const unit=(p,phoneme=false)=>'<span style="display:inline-block;vertical-align:top;border:1px solid currentColor;border-radius:7px;padding:5px;color:'+color(p.accuracy)+'"><b>'+esc(p.name)+'</b> '+score(p.accuracy)+(phoneme&&p.candidates?.length?'<small style="display:block;color:inherit">En olası: '+esc(p.candidates[0].name)+' ('+Math.round(p.candidates[0].score)+')</small><details><summary>Ses adayları</summary>'+p.candidates.map(c=>'<small style="display:block">'+esc(c.name)+' · '+Math.round(c.score)+'</small>').join('')+'</details>':'')+'</span>';
 const monotone=words.some(w=>w.feedback?.flags?.includes('Monotone')||w.error==='Monotone');
 report.innerHTML='<div class="form" style="font-size:14px;line-height:1.5"><h3>Azure · Telaffuz değerlendirmesi</h3><p>Algılanan: '+esc(result.text||'')+'</p>'+scoreRow('Genel',s.pronunciation)+scoreRow('Doğruluk',s.accuracy)+scoreRow('Akıcılık',s.fluency)+scoreRow('Tamlık',s.completeness)+scoreRow('Vurgu, ritim ve tonlama',s.prosody)+(s.prosody==null?'<small>Bu denemede prosodi puanı dönmedi.</small>':'')+(monotone?'<p>Tonlama: Azure monoton konuşma algıladı.</p>':'')+(weak.length?'<div><b>Öncelikle çalışılacak sesler</b>'+weak.map(p=>'<div>'+esc(p.word)+' · <b style="color:'+color(p.accuracy)+'">'+esc(p.name)+'</b> '+score(p.accuracy)+(p.candidates?.[0]?.name&&p.candidates[0].name!==p.name?' · olası söylenen ses: '+esc(p.candidates[0].name):'')+'</div>').join('')+'</div>':'')+words.map(w=>{const flags=[...new Set([w.error,...(w.feedback?.flags||[])])].filter(x=>x&&x!=='None'&&x!=='Monotone');return '<div class="item" style="display:block"><b>'+esc(w.word)+' · '+score(w.accuracy)+'</b>'+(flags.length?'<small style="display:block">'+flags.map(x=>esc(names[x]||x)).join(' · ')+'</small>':'')+(w.syllables?.length?'<small style="display:block">Heceler</small><div class="tools">'+w.syllables.map(p=>unit(p)).join('')+'</div>':'')+(w.phonemes?.length?'<small style="display:block">Fonemler (IPA)</small><div class="tools" aria-label="Fonem puanları">'+w.phonemes.map(p=>unit(p,true)).join('')+'</div>':'')+'</div>';}).join('')+'<small>Ses adayları Azure tahminidir; kesin ses tespiti değildir.'+(Number.isFinite(result.speechSeconds)?' · Konuşma süresi: '+result.speechSeconds.toFixed(1)+' sn':'')+'</small></div>';
}
export async function azureAttempt(card,report,button,{prosody=true,onResult=()=>{},onError=()=>{},isActive=()=>true,compact=false,recognize=false,lang='en-US'}={}){
 if(current){const same=current.button===button;if(same&&current.finish){current.finish();return;}stopAzure();if(same)return;}
 const owner=who();if(owner!=='1')throw Error('Azure yalnızca ana bulut profilinde kullanılabilir.');
 if(!recognize&&(!card?.title?.trim()||card.title.length>500))throw Error('1–500 karakterlik İngilizce metin gerekli.');
 if(!window.isSecureContext)throw Error('Mikrofon için uygulamayı HTTPS üzerinden aç.');
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error('Bu tarayıcı mikrofon kaydını desteklemiyor. Museslife bağlantısını doğrudan Chrome’da aç.');
 const label=(text,state='idle')=>{if(compact){button.innerHTML=icon(state==='listening'?'stop':'mic',14);button.title=text;button.setAttribute('aria-label',text);button.setAttribute('aria-pressed',String(state==='listening'));button.style.color=state==='listening'?'#dc2626':'';}else button.textContent=text;};
 let mic,ctx,node,source,gain,timer,stopped=false,spoken=false,quiet=0,elapsed=0,chunks=[];
 const abort=new AbortController();
 let observer;const cleanup=()=>{observer?.disconnect();clearTimeout(timer);if(node){node.onaudioprocess=null;try{node.disconnect();}catch{}}try{source?.disconnect();gain?.disconnect();}catch{}mic?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});};
 const active={button,cancel(){stopped=true;abort.abort();cleanup();if(button.isConnected){button.disabled=false;label('Azure ile konuş');}if(report.isConnected&&/^(Dinliyorum|Mikrofon açılıyor|Azure .*yor)/.test(report.textContent))report.textContent='Dinleme durduruldu.';}};
 current=active;
 observer=new MutationObserver(()=>{if(current===active&&!isActive())stopAzure();});observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 const valid=()=>current===active&&!stopped&&isActive()&&who()===owner;
 const finish=async()=>{
  if(stopped||current!==active)return;
  if(!ctx||!mic||!node){stopAzure();return;}
  const rate=ctx.sampleRate;stopped=true;cleanup();button.disabled=true;label('Puanlanıyor…','busy');
  try{
   if(!spoken||elapsed<.3)throw Error('Konuşma algılanmadı. Yeniden dene.');
   report.textContent=recognize?'Azure yanıtı tanıyor…':'Azure telaffuzu değerlendiriyor…';
   const endpoint=recognize?'/api/azure/recognize?'+new URLSearchParams({lang}):'/api/azure/assess?'+new URLSearchParams({text:card.title,prosody:prosody?'1':'0'});
   const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'audio/wav'},body:wav16(chunks,rate),signal:abort.signal});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Azure değerlendirmesi alınamadı.');
   if(current!==active||!isActive()||who()!==owner)return;
   if(recognize){report.textContent='Azure · Algılanan: '+result.text;}else{showAzure(report,result);try{await change([{id:crypto.randomUUID(),type:'pronunciation-attempt',ref:card.id,date:dateKey(),at:Date.now(),expected:card.title,...result}]);}catch(e){if(report.isConnected){const p=document.createElement('small');p.textContent='Puan alındı, kayıt eşitlenemedi: '+e.message;report.append(p);}}}
   if(current===active&&isActive()&&who()===owner){await onResult(result);}
  }catch(e){if(current===active&&isActive()){report.textContent=micError(e);onError(e);}}
  finally{if(current===active)current=null;if(button.isConnected&&(!current||current.button!==button)){button.disabled=false;label('Tekrar konuş');}}
 };
 active.finish=finish;
 try{
  window.speechSynthesis?.cancel();
  label('Dinlemeyi durdur','listening');report.textContent='Mikrofon açılıyor… İzin sorulursa İzin ver seç.';
  // Request microphone directly from the tap, before any network await.
  ctx=new AudioContext();const resume=ctx.resume().catch(()=>{});
  mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  if(!valid()){cleanup();return;}
  await resume;if(ctx.state!=='running')await ctx.resume();if(!valid()){cleanup();return;}
  // No preliminary recognition or network round trip; the assessment request validates configuration.
  source=ctx.createMediaStreamSource(mic);node=ctx.createScriptProcessor(4096,1,1);gain=ctx.createGain();gain.gain.value=0;source.connect(node);node.connect(gain);gain.connect(ctx.destination);
  report.textContent='Dinliyorum… Konuşmayı bitirdiğinde otomatik puanlanacak.';
  node.onaudioprocess=e=>{
   if(!valid()){if(current===active)stopAzure();return;}
   const a=e.inputBuffer.getChannelData(0),sec=a.length/ctx.sampleRate;let sum=0;for(const v of a)sum+=v*v;
   const loud=Math.sqrt(sum/a.length)>.007;
   chunks.push(new Float32Array(a));elapsed+=sec;
   if(loud){spoken=true;quiet=0;}else if(spoken)quiet+=sec;
   if((spoken&&quiet>=(recognize?1.3:1.6))||elapsed>=25||(!spoken&&elapsed>=10))void finish();
  };
  timer=setTimeout(finish,26000);
 }catch(e){if(current===active){stopAzure();report.textContent=micError(e);onError(e);}}
}

export function micError(e){
 const errors={NotAllowedError:'Mikrofon izni engellendi. Chrome’da adres çubuğundaki site ayarlarından Mikrofon → İzin ver seç. Android Ayarlar → Uygulamalar → Chrome → İzinler → Mikrofon ve hızlı ayarlardaki Mikrofon erişimini de kontrol et. Uygulama içi tarayıcı yerine doğrudan Chrome’da aç.',PermissionDeniedError:'Mikrofon izni reddedildi. Chrome site ayarlarından ve Android uygulama izinlerinden mikrofonu aç.',NotFoundError:'Mikrofon bulunamadı. Cihazın mikrofon bağlantısını kontrol et.',NotReadableError:'Mikrofon açılamadı. Mikrofonu kullanan diğer uygulamaları kapatıp tekrar dene.',AbortError:'Mikrofon kaydı kesildi. Yeniden dene.',SecurityError:'Tarayıcı mikrofon erişimini engelliyor. Uygulamayı doğrudan HTTPS adresinde Chrome ile aç.'};
 return errors[e?.name]||e?.message||'Mikrofon açılamadı.';
}
export function miniMic(card,text=card.title){
 const target=String(text||'').trim();
 if(who()!=='1'||!(card.lang||'en-US').toLowerCase().startsWith('en')||!target||target.length>500)return '';
 return '<span class="mini-pron" style="display:inline-block;vertical-align:middle;font-size:14px;font-weight:normal"><button type="button" data-pron-text="'+esc(target)+'" data-pron-ref="'+esc(card.id||'')+'" aria-label="Telaffuzunu puanla" aria-pressed="false" title="Telaffuzunu puanla" style="display:inline-grid;place-items:center;vertical-align:middle;user-select:none;-webkit-user-select:none;touch-action:manipulation;width:44px;height:44px;min-width:0;padding:0;border:0;border-radius:50%;background:transparent;color:inherit">'+icon('mic',14)+'</button></span>';
}
export function pronunciationLine(card,text){
 if(!String(text||'').trim())return '';
 return '<div style="font-size:1rem;font-weight:normal;overflow-wrap:anywhere">'+esc(text)+miniMic(card,text)+'</div>';
}
if(typeof document!=='undefined'){
 document.addEventListener('pointerdown',e=>{if(e.target.closest?.('[data-pron-text]'))e.stopPropagation();},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-pron-text]');if(!b)return;
  e.preventDefault();e.stopPropagation();
  const parent=b.closest('.mini-pron').parentElement;
  let report=parent.nextElementSibling;
  if(!report?.classList.contains('mini-pron-report')){report=document.createElement('div');report.className='mini-pron-report';report.setAttribute('role','status');report.style.cssText='font-size:14px;font-weight:normal;text-align:left;overflow-wrap:anywhere;margin:4px 0';parent.after(report);}
  const owner=who(),dialog=b.closest('dialog');
  if(current?.button!==b)window.speechSynthesis?.cancel();
  azureAttempt({id:b.dataset.pronRef,title:b.dataset.pronText},report,b,{compact:true,isActive:()=>b.isConnected&&(!dialog||dialog.open)&&who()===owner&&!document.hidden}).catch(err=>{report.textContent=err.message;});
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAzure();});
 window.addEventListener('pagehide',stopAzure);
}
