
import {who} from './data.js';
import {icon} from './ui.js';
import {wav16,stopAzure,micError} from './azure-speech.js';
let active=null, session=null;
const key=()=> 'ml-study-voice-'+(who()||'local');
export const voiceEnabled=()=>localStorage.getItem(key())==='on';
export function voiceSettings(){return '<label style="display:inline-flex;align-items:center;gap:7px;font-size:.85rem;cursor:pointer"><input type="checkbox" data-voice-setting '+(voiceEnabled()?'checked':'')+'> Sesle çalış</label>';}
export function voiceToolbar(){return '<div class="tools" style="justify-content:flex-end">'+voiceSettings()+'<button type="button" data-study-mic aria-label="Sesle yanıtla (P)" title="Sesle yanıtla (P)" aria-pressed="false" style="display:inline-grid;place-items:center;width:40px;height:40px;min-width:0;padding:0;user-select:none;-webkit-user-select:none;touch-action:manipulation">'+icon('mic',15)+'</button></div><small data-study-heard role="status" aria-live="polite"></small>';}
export function speechNorm(value,lang='en-US'){return String(value||'').normalize('NFKC').toLocaleLowerCase(lang.startsWith('tr')?'tr':'en').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
export function voiceMatches(heard,expected,lang){const h=speechNorm(heard,lang);return !!h&&[expected,...String(expected||'').split(/[;\n]/)].some(x=>speechNorm(x,lang)===h);}
export function stopVoice(){const a=active;active=null;a?.cancel();}
export function releaseVoice(){stopVoice();session?.dispose();session=null;}
function setButton(b,on){b.innerHTML=icon(on?'stop':'mic',15);b.setAttribute('aria-pressed',String(on));b.style.color=on?'#dc2626':'';}
async function recognize(lang,report,button,valid,onResult){
 if(active){stopVoice();return;}
 stopAzure();
 const abort=new AbortController();let mic,ctx,node,source,gain,timer,rec,finished=false,spoken=false,quiet=0,elapsed=0,chunks=[];
 function cleanup(){clearTimeout(timer);if(node){node.onaudioprocess=null;try{node.disconnect();}catch{}}try{source?.disconnect();gain?.disconnect();}catch{}mic?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});}
 const a={cancel(){finished=true;abort.abort();try{rec?.abort();}catch{}cleanup();setButton(button,false);}};
 active=a;const live=()=>active===a&&valid()&&!document.hidden;
 const done=async text=>{if(!live())return;active=null;cleanup();setButton(button,false);if(!text?.trim()){report.textContent='Ses algılanmadı. P ile tekrar dene.';return;}report.textContent='Algılanan: '+text;await onResult(text);};
 const fail=e=>{if(active!==a)return;active=null;cleanup();setButton(button,false);report.textContent=micError(e);};
 setButton(button,true);report.textContent='Mikrofon açılıyor…';
 if(who()!=='1'){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R){fail(Error('Bu profilde tarayıcı ses tanımayı desteklemiyor.'));return;}
  try{rec=new R();rec.lang=lang;rec.interimResults=false;rec.onstart=()=>report.textContent='Dinliyorum…';rec.onresult=e=>void done(e.results[0][0].transcript).catch(err=>report.textContent=err.message);rec.onerror=e=>fail(Error('Ses tanıma: '+e.error));rec.onend=()=>{if(active===a)fail(Error('Ses algılanmadı. P ile tekrar dene.'));};rec.start();}catch(e){fail(e);}return;
 }
 const finish=async()=>{if(finished||!live())return;finished=true;const rate=ctx.sampleRate;cleanup();try{if(!spoken)throw Error('Ses algılanmadı. P ile tekrar dene.');report.textContent='Yanıt değerlendiriliyor…';const res=await fetch('/api/azure/recognize?lang='+encodeURIComponent(lang),{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav16(chunks,rate),signal:abort.signal});const data=await res.json();if(!res.ok)throw Error(data.error||'Ses tanınamadı.');await done(data.text);}catch(e){fail(e);}};
 try{
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error('Bu tarayıcı mikrofon kaydını desteklemiyor.');
  mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  if(!live()){cleanup();return;}ctx=new AudioContext();await ctx.resume();if(!live()){cleanup();return;}
  source=ctx.createMediaStreamSource(mic);node=ctx.createScriptProcessor(4096,1,1);gain=ctx.createGain();gain.gain.value=0;source.connect(node);node.connect(gain);gain.connect(ctx.destination);
  report.textContent='Dinliyorum… Cevabını söyle.';
  node.onaudioprocess=e=>{if(!live()){if(active===a)stopVoice();return;}const x=e.inputBuffer.getChannelData(0),sec=x.length/ctx.sampleRate;let sum=0;for(const v of x)sum+=v*v;const loud=Math.sqrt(sum/x.length)>.012;chunks.push(new Float32Array(x));elapsed+=sec;if(loud){spoken=true;quiet=0;}else if(spoken)quiet+=sec;if((spoken&&quiet>=1.3)||elapsed>=25||(!spoken&&elapsed>=10))void finish();};timer=setTimeout(finish,27000);
 }catch(e){fail(e);}
}
export function bindVoice(host,{lang='en-US',onAnswer,canStart=()=>true,customStart=null,customStop=null,waitAudio=null,auto=true}={}){
 releaseVoice();const owner=who(),button=host.querySelector('[data-study-mic]'),report=host.querySelector('[data-study-heard]'),setting=host.querySelector('[data-voice-setting]');if(!button||!report)return;
 let disposed=false,timer,attempt=0,running=false;const events=new AbortController();const dialog=host.closest('dialog');const valid=()=>!disposed&&host.isConnected&&(!dialog||dialog.open)&&who()===owner&&!document.hidden&&canStart();
 const stop=()=>{attempt++;clearTimeout(timer);stopVoice();customStop?.();running=false;setButton(button,false);};
 const start=async(manual=false)=>{if(!valid())return;if(running||active){stop();report.textContent='Dinleme durduruldu.';return;}const ticket=++attempt;running=true;
 try{if(waitAudio){await waitAudio();if(ticket!==attempt||!valid())return;}else if(!manual){while(window.speechSynthesis?.speaking&&valid()&&ticket===attempt)await new Promise(r=>setTimeout(r,100));}
 if(ticket!==attempt||!valid())return;
 if(customStart){await customStart(button,report);running=false;return;}
 await recognize(lang,report,button,valid,async text=>{running=false;await onAnswer?.(text);});
 }catch(e){report.textContent=e.message;}finally{running=false;}};
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(valid()&&voiceEnabled())void start();},250);};
 const toggle=()=>{if(!valid())return;if(running||active||button.getAttribute('aria-pressed')==='true'){setting.checked=false;localStorage.setItem(key(),'off');stop();report.textContent='Dinleme durduruldu.';}else{setting.checked=true;localStorage.setItem(key(),'on');void start(true);}};
 button.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();},{passive:false,signal:events.signal});
 button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggle();},{signal:events.signal});
 setting.onchange=()=>{localStorage.setItem(key(),setting.checked?'on':'off');if(setting.checked)void start(true);else stop();};
 const observer=new MutationObserver(()=>{if(!host.isConnected||dialog&&!dialog.open){if(session?.host===host)releaseVoice();}});observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
 session={host,toggle,stop,dispose(){disposed=true;events.abort();observer.disconnect();stop();}};
 if(auto&&voiceEnabled())schedule();
 return {stop,schedule,start};
}
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{if(e.target.matches?.('[data-voice-setting]'))localStorage.setItem(key(),e.target.checked?'on':'off');});
 document.addEventListener('keydown',e=>{if(!session||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.key.toLowerCase()!=='p')return;if(e.target.closest?.('input:not([type=checkbox]),textarea,[contenteditable=true]')&&!e.shiftKey&&(!voiceEnabled()||e.target.value))return;e.preventDefault();e.stopImmediatePropagation();session.toggle();},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)session?.stop();});window.addEventListener('pagehide',releaseVoice);
}
