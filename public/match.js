import {all,change} from './data.js';
import {dateKey,reviewCard} from './model.js';
import {esc,btn,modal,toast} from './ui.js';
import {voiceToolbar,bindVoice,voiceMatches,voiceEnabled} from './voice-study.js';
import {tone} from './study.js';
function shuffle(a){const v=[...a];for(let i=v.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[v[i],v[j]]=[v[j],v[i]];}return v;}
export function matching(deck,paint){
 const distinct=new Set(),seen=new Set();
 const group=shuffle(all().filter(c=>c.type==='card'&&(!deck||(c.deck||'Genel')===deck))).filter(c=>{if(distinct.has(c.title)||seen.has(c.body))return false;distinct.add(c.title);seen.add(c.body);return true;}).slice(0,6);
 if(group.length<2){toast('Eşleştirme için farklı yanıtları olan en az iki kart ekle.');return;}
 const buttons=(side,list)=>'<div class="match-col">'+list.map(c=>'<button data-side="'+side+'" data-match="'+esc(c.id)+'">'+esc(side==='front'?c.title:c.body)+'</button>').join('')+'</div>';
 modal('Eşleştirme','<div id="match-voice">'+voiceToolbar()+'<small>Bir kelime seç ve karşılığını söyle veya iki kartı eşleştir.</small><div class="match-grid">'+buttons('front',group)+buttons('back',shuffle(group))+'</div><p id="match-status" role="status"></p></div>');
 const host=document.querySelector('.match-grid'),status=document.querySelector('#match-status');let chosen=null,count=0,busy=false,voiceControl;
 host.onclick=async e=>{const b=e.target.closest('[data-match]');if(!b||busy)return;if(chosen===b){voiceControl?.stop();chosen.classList.remove('selected');chosen=null;return;}
  if(!chosen||chosen.dataset.side===b.dataset.side){voiceControl?.stop();chosen?.classList.remove('selected');chosen=b;chosen.classList.add('selected');setupVoice();return;}
  voiceControl?.stop();const pair=chosen;chosen=null;pair.classList.remove('selected');const same=pair.dataset.match===b.dataset.match;const c=group.find(x=>x.id===(b.dataset.side==='front'?b:pair).dataset.match);
  busy=true;try{await change([{id:crypto.randomUUID(),...reviewCard(all(),c,same?2:1,dateKey())}]);tone(same);
   if(same){pair.disabled=b.disabled=true;status.textContent='Eşleşti.';count++;}else{status.textContent='Bu iki kart eşleşmiyor.';b.animate?.([{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'none'}],160);}
   if(count===group.length){paint();modal('Eşleştirme tamamlandı','<p>'+count+' çift tamamlandı.</p>'+btn('Kapat','close'));}
  }catch(err){toast(err.message);}finally{busy=false;}
 };
 function setupVoice(){const c=group.find(x=>x.id===chosen?.dataset.match),front=chosen?.dataset.side==='front',lang=(c?.lang||'en-US').startsWith('tr')?'tr-TR':'en-US';voiceControl=bindVoice(document.querySelector('#match-voice'),{lang:front?(lang==='tr-TR'?'en-US':'tr-TR'):lang,auto:!!chosen,canStart:()=>!!chosen&&!busy,onAnswer:text=>{const candidates=[...host.querySelectorAll('[data-match]:not(:disabled)')].filter(b=>b.dataset.side!==chosen?.dataset.side);const b=candidates.find(b=>voiceMatches(text,b.textContent,front?(lang==='tr-TR'?'en-US':'tr-TR'):lang));if(b)b.click();else status.textContent='Bu yanıt seçeneklerde yok: '+text;}});}
 setupVoice();
}
