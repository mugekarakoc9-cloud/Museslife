
import {who} from './data.js';
import {icon} from './ui.js';
import {azureAttempt,stopAzure,micError,prepareAzureMic,finishAzure} from './azure-speech.js';
let session=null;
const key=()=> 'ml-study-voice-'+(who()||'local');
export const voiceEnabled=()=>localStorage.getItem(key())==='on';
export function voiceSettings(){return '<label style="display:inline-flex;align-items:center;gap:7px;font-size:.85rem;cursor:pointer"><input type="checkbox" data-voice-setting '+(voiceEnabled()?'checked':'')+'> Eller serbest · Azure</label>';}
export function voiceToolbar(pronunciation=false){return '<div class="tools" style="justify-content:flex-end">'+voiceSettings()+'<button type="button" data-study-mic aria-label="'+(pronunciation?'Azure ile telaffuzu puanla (P)':'Azure ile sesli yanıtla (P)')+'" title="'+(pronunciation?'Azure ile telaffuzu puanla (P)':'Azure ile sesli yanıtla (P)')+'" aria-pressed="false" style="display:inline-grid;place-items:center;width:40px;height:40px;min-width:0;padding:0;user-select:none;-webkit-user-select:none;touch-action:manipulation">'+icon('mic',15)+'</button></div><div data-study-heard role="status" aria-live="polite" style="font-size:14px;overflow-wrap:anywhere"></div>';}
export function speechNorm(value,lang='en-US'){return String(value||'').normalize('NFKC').toLocaleLowerCase(lang.startsWith('tr')?'tr':'en').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
export function voiceMatches(heard,expected,lang){const h=speechNorm(heard,lang);return !!h&&[expected,...String(expected||'').split(/[;\n]/)].some(x=>speechNorm(x,lang)===h);}
export const voiceFeedbackDelay=correct=>correct===true?1000:correct===false?5000:3000;
export function stopVoice(){stopAzure();}
export function releaseVoice(){stopVoice();session?.dispose();session=null;}
function setButton(b,on){b.innerHTML=icon(on?'stop':'mic',15);b.setAttribute('aria-pressed',String(on));b.style.color=on?'#dc2626':'';}
async function recognize(lang,report,button,valid,onResult){
 return azureAttempt(null,report,button,{recognize:true,lang,compact:true,isActive:valid,onResult:r=>onResult(r.text)});
}
export function bindVoice(host,{lang='en-US',onAnswer,canStart=()=>true,customStart=null,customStop=null,waitAudio=null,auto=true,assessment=null}={}){
 releaseVoice();const owner=who(),button=host.querySelector('[data-study-mic]'),report=host.querySelector('[data-study-heard]'),setting=host.querySelector('[data-voice-setting]');if(!button||!report)return;
 let disposed=false,timer,attempt=0,running=false,waitingForQuestion=false;const events=new AbortController();const dialog=host.closest('dialog');const valid=()=>!disposed&&host.isConnected&&(!dialog||dialog.open)&&who()===owner&&!document.hidden&&canStart();
 const stop=()=>{attempt++;waitingForQuestion=false;clearTimeout(timer);stopVoice();customStop?.();running=false;setButton(button,false);};
 const start=async(manual=false)=>{if(!valid())return;clearTimeout(timer);if(waitingForQuestion&&manual){attempt++;waitingForQuestion=false;running=false;window.speechSynthesis?.cancel();}if(running||button.getAttribute('aria-pressed')==='true')return;const ticket=++attempt;running=true;
 try{prepareAzureMic();if(!manual){waitingForQuestion=true;if(waitAudio)await waitAudio();else while(window.speechSynthesis?.speaking&&valid()&&ticket===attempt)await new Promise(r=>setTimeout(r,40));if(ticket!==attempt||!valid())return;waitingForQuestion=false;}else window.speechSynthesis?.cancel();
 if(ticket!==attempt||!valid())return;
 if(customStart){await customStart(button,report);running=false;return;}
 if(assessment&&lang==='en-US'){await azureAttempt(assessment,report,button,{compact:true,isActive:valid,onResult:r=>{running=false;return onAnswer?.(r.text,r);}});return;}
 await recognize(lang,report,button,valid,async text=>{running=false;if(String(text||'').trim())await onAnswer?.(text);else report.textContent='Konuşma algılanmadı. Tekrar konuşmak için P veya mikrofonu kullan.';});
 }catch(e){if(ticket===attempt&&valid())report.textContent=micError(e);}finally{if(ticket===attempt){running=false;waitingForQuestion=false;}}};
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(valid()&&voiceEnabled()&&!running&&button.getAttribute('aria-pressed')!=='true')void start();},40);};
 const toggle=()=>{if(!valid()||button.disabled)return;if(waitingForQuestion){void start(true);return;}if(finishAzure(button))return;if(running||button.getAttribute('aria-pressed')==='true')return;void start(true);};
 button.addEventListener('pointerdown',e=>{e.stopPropagation();if(valid()&&!button.disabled)prepareAzureMic();},{signal:events.signal});
 button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggle();},{signal:events.signal});
 setting.onchange=()=>{localStorage.setItem(key(),setting.checked?'on':'off');if(setting.checked)void start(false);else stop();};
 const observer=new MutationObserver(()=>{if(!host.isConnected||dialog&&!dialog.open){if(session?.host===host)releaseVoice();}});observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
 session={host,toggle,stop,dispose(){disposed=true;events.abort();observer.disconnect();stop();}};
 if(auto&&voiceEnabled())schedule();
 return {stop,schedule,start};
}
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{if(e.target.matches?.('[data-voice-setting]'))localStorage.setItem(key(),e.target.checked?'on':'off');});
 document.addEventListener('keydown',e=>{if(!session||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.key.toLowerCase()!=='p')return;if(e.target.closest?.('input:not([type=checkbox]),textarea,[contenteditable=true]')&&(session.host?.id==='fc2-deep'||!e.shiftKey&&(!voiceEnabled()||e.target.value)))return;e.preventDefault();e.stopImmediatePropagation();session.toggle();},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)session?.stop();});window.addEventListener('pagehide',releaseVoice);
}
