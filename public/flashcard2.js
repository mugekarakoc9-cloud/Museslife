import {miniMic,stopAzure} from './azure-speech.js';
import {voiceToolbar,voiceSettings,bindVoice,voiceEnabled,voiceMatches,releaseVoice,voiceFeedbackDelay} from './voice-study.js';
import * as db from './data.js';
import {esc,btn,modal,close,toast} from './ui.js';
import {fields,modes,stages,material,status,available,question,check,shuffle,norm} from './fc2-model.js';
import {dateKey} from './model.js';
import {tone} from './study.js';
let filter='',search='',onlyDue=false,owner,stageFilter=null,weekOffset=0;
const attr=(k,v)=>'data-'+k+'="'+esc(v)+'"';
const id=()=>crypto.randomUUID();
function records(){const rows=db.all();const sources=new Map(rows.filter(r=>r.type==='card').map(r=>[r.id,r]));const events=new Map();for(const r of rows){if(r.type==='fc2-attempt'){if(!events.has(r.ref))events.set(r.ref,[]);events.get(r.ref).push(r);}}const lists=rows.filter(r=>r.type==='fc2-list');const related=new Map([...sources.values()].map(c=>{const d=material({},c);return [norm(d.word),d];}));const entries=rows.filter(r=>r.type==='fc2-entry').map(r=>{const data=material(r,sources.get(r.source));const es=events.get(r.id)||[],old=status(es.filter(e=>typeof e.correct==='boolean'&&!e.exerciseKey),data);const qs=deepQuestions(data,related),p=deepProgress(qs,es),due=weeklyReady({r,data},qs,p);const attempts=es.filter(e=>typeof e.correct==='boolean');const dates=r.weeklyStart?learningDates(r,qs,es):{};return {r:r.weeklyStart?{...r,weeklyActualStart:dates.start,weeklyActualEnd:dates.end}:r,data,s:{...old,stage:p.stage,ready:due.length>0,percent:p.percent,mastered:p.total>0&&p.mastered===p.total,correct:attempts.filter(e=>e.correct).length,total:attempts.length,due:due.length?0:r.weeklyStart?Math.max(Date.now(),dayNumber(r.weeklyStart)*86400000):0},events:es};});return {lists,entries,sources};}
const act=(label,a,value='',key='id')=>btn(label,'fc2-'+a,'','soft',attr(key,value));
const panel=(name,body)=>'<section class="panel"><h2>'+esc(name)+'</h2>'+body+'</section>';
function selected(entries){return entries.filter(({r,data,s})=>(!filter||r.list===filter)&&(!onlyDue||s.ready)&&(!search||[data.word,data.meaning].join(' ').toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr'))));}


/* Context-specific practice: stable IDs depend on the content, not the row order. */

const weeklyNames=['Türkçe anlam','Bağlam ve tanım','Eş ve zıt anlam','Türemişler','Gramer ve kalıplar','Aktif kullanım','Kök ve değerlendirme'];
const dayNumber=s=>Date.parse(s+'T00:00:00Z')/86400000;
const shiftDay=(s,n)=>new Date((dayNumber(s)+n)*86400000).toISOString().slice(0,10);
const weeklyDay=(r,today=dateKey())=>r.weeklyStart?Math.min(7,1+dayNumber(today)-dayNumber(r.weeklyStart)):0;

export function allocateLearningDates(start,end,number,existing=[]){
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(dayNumber(d))&&shiftDay(d,0)===d;
 if(!valid(start)||!valid(end)||end<start||!Number.isInteger(number)||number<1||number>70)return null;
 const counts=new Map();for(const d of existing)counts.set(d,(counts.get(d)||0)+1);
 const out=[];for(let i=0;i<7&&shiftDay(start,i+6)<=end;i++){const d=shiftDay(start,i);for(let n=counts.get(d)||0;n<10&&out.length<number;n++)out.push(d);}
 return out.length===number?out:null;
}
export function learningDates(r,questions,events){
 const sorted=events.filter(e=>e.exerciseKey&&Number.isFinite(e.at)).slice().sort((a,b)=>a.at-b.at);
 const first=sorted.find(e=>e.at>=(r.weeklyPlannedAt||0));
 const required=new Set(questions.filter(q=>q.kind!=='own').map(q=>q.key)),done=new Set();
 let finished=r.weeklyActualEnd||'';
 if(!finished&&required.size)for(const e of sorted){if(e.correct===true&&required.has(e.exerciseKey))done.add(e.exerciseKey);if(done.size===required.size&&e.at>=(r.weeklyPlannedAt||0)){finished=e.date||dateKey(new Date(e.at));break;}}
 return {start:r.weeklyActualStart||(first?(first.date||dateKey(new Date(first.at))):''),end:finished};
}
const plannedEnd=r=>r.weeklyEnd||(r.weeklyStart?shiftDay(r.weeklyStart,6):'');
function dateSummary(r){const end=plannedEnd(r),actual=r.weeklyActualEnd||'';return !r.weeklyStart?'': 'Plan: '+r.weeklyStart+' → '+end+' · Gerçek: '+(r.weeklyActualStart||'—')+' → '+(actual||'—')+(actual?' · '+(actual<end?'Erken':actual===end?'Zamanında':'Geç tamamlandı'):dateKey()>end?' · Gecikmiş':'');}
export function deepKeyAction({key,editing=false,alt=false,shift=false,ctrl=false,meta=false}){
 const k=String(key||'').toLowerCase();
 if(ctrl||meta)return null;
 if(alt)return ({p:'mic',l:'listen',g:'skip'})[k]||null;
 if(k==='enter')return shift&&editing?null:editing?'submit':'next';
 if(editing)return null;
 if(k===' ')return 'next';
 if(k==='p')return 'mic';
 if(/^[1-9]$/.test(k))return 'option';
 return null;
}
function setupDeepKeys(host,actions){
 host.tabIndex=-1;
 const help=document.createElement('small');help.className='fc2-key-hint';help.textContent='Enter: kontrol / devam · Space: sonraki · Shift+Enter: yeni satır · 1–9: seçenek · Alt+P: mikrofon · Alt+L: dinle · Alt+G: geç / geri al · Esc: çık';host.append(help);
 const click=b=>{if(!b||b.disabled)return false;b.click();return true;};
 const dialog=host.closest('dialog');
 const handle=e=>{
  if(!host.isConnected||!dialog?.open||e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229)return;
  const target=e.target,editing=!!target.closest?.('input:not([type=checkbox]),textarea,[contenteditable=true]'),select=target.closest?.('select');
  if(select&&!e.altKey)return;
  const action=deepKeyAction({key:e.key,editing,alt:e.altKey,shift:e.shiftKey,ctrl:e.ctrlKey,meta:e.metaKey});
  let handled=false;
  if(action==='submit'){const form=target.closest?.('form');if(form){e.preventDefault();e.stopImmediatePropagation();const answer=form.elements.answer;if(answer?.disabled)return;if(!answer?.value.trim()){answer?.focus();return;}if(form.requestSubmit)form.requestSubmit();else click(form.querySelector('button.primary'));return;}}
  if(action==='next'){const focused=target.closest?.('button,summary');const next=actions.next?.();if(e.key===' '&&focused&&focused!==next&&!host.querySelector('#fc2-deep-next'))return;handled=click(next);if(!handled&&e.key==='Enter'&&focused)handled=click(focused);}
  if(action==='mic')handled=click(host.querySelector('[data-study-mic]'));
  if(action==='listen')handled=click(host.querySelector('#fc2-deep-audio,#fc2-learn-audio'));
  if(action==='skip')handled=click(host.querySelector('#fc2-deep-skip,#fc2-deep-undo'));
  if(action==='option')handled=click(actions.options?.()[Number(e.key)-1]);
  if(handled){e.preventDefault();e.stopImmediatePropagation();}
 };
 host.addEventListener('keydown',handle,true);
}

function questionDay(q){
 const g=q.group;
 if(q.kind==='own'||q.mode==='compose')return 6;
 if(/^(Eş anlam|Zıt anlam)/.test(g))return 3;
 if(/^Türemiş/.test(g))return 4;
 if(/^(Kök|Etimoloji|Prefix|Suffix)/.test(g))return 7;
 if(/^(Phrasal|Idioms|Deyim)/i.test(g))return 6;
 if(/^(Collocation|Gramer|Kullanım kalıbı)/i.test(g))return 5;
 if(q.mode==='gap')return 5;
 if(/^Bağlam|^Tanım/.test(g))return 2;
 return 1;
}
function weeklyReady(x,qs,p){
 const day=weeklyDay(x.r);if(day<1)return [];
 return p.ready.filter(q=>{
  if(questionDay(q)>day)return false;
  if(q.kind==='own')return qs.some(other=>other.group===q.group&&other.kind!=='own'&&other.kind!=='review'&&p.map.get(other.key)?.streak>0);
  return true;
 });
}
function weeklyQueue(items,related){
 const buckets=items.map(x=>{const qs=deepQuestions(x.data,related),p=deepProgress(qs,x.events),day=weeklyDay(x.r);const ready=weeklyReady(x,qs,p);const rank=q=>p.map.get(q.key)?.streak===0&&!p.map.get(q.key)?.pending?0:p.map.has(q.key)?1:questionDay(q)<day?2:3;
 return {x,day,last:Math.max(0,...x.events.map(e=>Number(e.at)||0)),qs:ready.sort((a,b)=>rank(a)-rank(b)||(a.kind==='own')-(b.kind==='own'))};}).filter(b=>b.qs.length);
 buckets.sort((a,b)=>(a.day===1?1:0)-(b.day===1?1:0)||a.last-b.last);
 const result=[],limit=Math.max(30,buckets.length);while(result.length<limit&&buckets.some(b=>b.qs.length)){for(const b of buckets){if(result.length>=limit)break;if(b.qs.length)result.push({x:b.x,q:b.qs.shift()});}}return result;
}
const cleanMarkup=s=>String(s||'').replace(/\*\*([^*]+)\*\*/g,'$1');
const boldMarkup=s=>String(s||'').split(/(\*\*[^*]+\*\*)/g).map(t=>t.startsWith('**')&&t.endsWith('**')?'<b>'+esc(t.slice(2,-2))+'</b>':esc(t)).join('');
function agendaPanel(items){
 const today=dateKey(),start=shiftDay(today,-((new Date(today+'T12:00:00').getDay()+6)%7)+weekOffset*7);
 const daily=items.filter(x=>x.r.weeklyStart===today).length,due=items.filter(x=>x.s.ready).length,old=items.filter(x=>x.r.weeklyStart<today&&x.r.weeklyStart&&x.s.ready).length;
 const plans=new Map();for(const x of items){if(!x.r.weeklyStart)continue;const k=x.r.weeklyPlanId||'legacy:'+x.r.weeklyStart;if(!plans.has(k))plans.set(k,[]);plans.get(k).push(x.r);}
 const summaries=[...plans.values()].filter(rows=>rows.some(r=>(r.weeklyPlanStart||r.weeklyStart)<=shiftDay(start,6)&&(r.weeklyPlanEnd||plannedEnd(r))>=start||[r.weeklyActualStart,r.weeklyActualEnd].some(d=>d&&d>=start&&d<=shiftDay(start,6)))).map(rows=>{const a=rows[0],pstart=a.weeklyPlanStart||a.weeklyStart,pend=a.weeklyPlanEnd||plannedEnd(a),starts=rows.map(r=>r.weeklyActualStart).filter(Boolean).sort(),ends=rows.map(r=>r.weeklyActualEnd).filter(Boolean).sort();return '<div class="between item"><div><b>'+esc(pstart)+' → '+esc(pend)+'</b><small style="display:block">Gerçek: '+esc(starts[0]||'—')+' → '+esc(ends.length===rows.length?ends[ends.length-1]:'—')+'</small></div><small>'+ends.length+'/'+rows.length+' tamamlandı</small></div>';}).join('');
 return '<div class="fc2-week-head"><div><small>HAFTALIK ÖĞRENME MOTORU</small><h3>Bugünün öğrenme yolu</h3><p>'+daily+' yeni · '+old+' önceki kart · '+due+' hazır kart</p></div>'+act('Yeni plan','weekly-plan')+'</div><div class="between"><div class="tools">'+act('‹','week-nav','prev')+act('Bugün','week-nav','today')+act('›','week-nav','next')+'</div><small>'+esc(start)+' – '+esc(shiftDay(start,6))+'</small></div><div class="fc2-week-grid">'+Array.from({length:7},(_,i)=>{const date=shiftDay(start,i),n=items.filter(x=>x.r.weeklyStart===date).length,finished=items.filter(x=>x.r.weeklyActualEnd===date).length;return '<button type="button" class="soft fc2-day '+(date===today?'fc2-today':'')+'" data-act="fc2-week-day" data-id="'+date+'" '+(date===today?'aria-current="date"':'')+'><small>'+['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'][i]+'</small><b>'+date.slice(8)+'</b><small>'+n+' yeni'+(finished?' · '+finished+' bitti':'')+'</small></button>';}).join('')+'</div>'+(summaries?'<details class="ml-disclosure" open><summary>Planlanan ve gerçekleşen tarihler</summary><div class="list">'+summaries+'</div></details>':'')+'<div class="fc2-path-mini"><span>1 · Öğren</span><span>2 · Hatırla</span><span>3 · Oyna</span><span>4 · Kullan</span></div><small>Günde en fazla 10 yeni kelime; her kart için 7 günlük öğrenme yolu. SRS tekrarları tamamlanma sonrasında da devam eder.</small>';
}
function weeklyPlan(items,paint){
 const today=dateKey(),pool=items.filter(x=>!x.r.weeklyStart);
 if(!pool.length){toast('Bu listede planlanmamış kelime yok.');return;}
 modal('Öğrenme planı','<form id="fc2-week-plan" class="form"><label>Planlanan başlangıç<input type="date" name="start" min="'+today+'" value="'+today+'" required></label><label>Planlanan bitiş<input type="date" name="end" min="'+shiftDay(today,6)+'" value="'+shiftDay(today,6)+'" required></label><small>Her kelime için 7 günlük yol korunur. 70 kelime, en az 13 takvim günü gerektirir. Gerçek tarihler otomatik tutulur.</small><label>Kelime ara<input type="search" id="fc2-plan-search" placeholder="Kelime"></label><div class="tools"><button type="button" id="fc2-select70" class="soft">İlk 70 kelimeyi seç</button><button type="button" id="fc2-clear70" class="soft">Temizle</button></div><p id="fc2-plan-count" role="status">0 / 70 seçildi</p><div style="max-height:45vh;overflow:auto" class="list">'+pool.map((x,i)=>'<label class="between item"><span>'+esc(x.data.word)+'</span><input type="checkbox" name="word" value="'+i+'"></label>').join('')+'</div><button class="primary" type="submit" disabled>Planı kaydet</button><p role="alert"></p></form>');
 const form=document.querySelector('#fc2-week-plan'),boxes=[...form.querySelectorAll('[name=word]')],startInput=form.elements.start,endInput=form.elements.end,save=form.querySelector('button.primary');let manualEnd=false;
 const chosen=()=>boxes.filter(b=>b.checked).map(b=>pool[Number(b.value)]);
 const update=()=>{const n=chosen().length;form.querySelector('#fc2-plan-count').textContent=n+' / 70 seçildi';save.disabled=!n||n>70;if(startInput.value){endInput.min=shiftDay(startInput.value,6);if(!manualEnd)endInput.value=shiftDay(startInput.value,6+Math.max(0,Math.ceil(n/10)-1));}};
 startInput.onchange=update;endInput.onchange=()=>{manualEnd=true;};boxes.forEach(b=>b.onchange=update);
 form.querySelector('#fc2-plan-search').oninput=e=>{const q=e.target.value.toLocaleLowerCase('tr');boxes.forEach((b,i)=>{const label=b.closest('label');label.hidden=!pool[i].data.word.toLocaleLowerCase('tr').includes(q);label.style.display=label.hidden?'none':'';});};
 form.querySelector('#fc2-select70').onclick=()=>{let n=chosen().length;for(const b of boxes)if(!b.checked&&!b.closest('label').hidden&&n<70){b.checked=true;n++;}update();};
 form.querySelector('#fc2-clear70').onclick=()=>{boxes.forEach(b=>b.checked=false);update();};
 form.onsubmit=async e=>{e.preventDefault();if(save.disabled)return;const selected=chosen(),msg=form.querySelector('[role=alert]'),start=startInput.value,end=endInput.value;if(start<today){msg.textContent='Başlangıç bugünden önce olamaz.';return;}const current=records().entries;if(selected.some(x=>current.find(y=>y.r.id===x.r.id)?.r.weeklyStart)){msg.textContent='Bazı kartlar başka bir plana eklendi. Pencereyi yeniden aç.';return;}const dates=allocateLearningDates(start,end,selected.length,current.map(x=>x.r.weeklyStart).filter(Boolean));if(!dates){msg.textContent='Bu tarih aralığında yeterli yer yok. Bitişi uzat veya daha az kelime seç (her kart için 7 gün, günde en fazla 10 yeni kart).';return;}const planId=id(),plannedAt=Date.now(),changes=selected.map((x,i)=>({...x.r,weeklyPlannedAt:plannedAt,weeklyStart:dates[i],weeklyEnd:shiftDay(dates[i],6),weeklyPlanId:planId,weeklyPlanStart:start,weeklyPlanEnd:end,weeklyActualStart:'',weeklyActualEnd:''}));save.disabled=true;try{await db.change(changes);close();paint();toast(changes.length+' kelime planlandı.');}catch(err){msg.textContent=err.message;save.disabled=false;}};
}

const deepLabels={...modes,compose:'Çevir ve yaz',audioChoice:'Ses avı',own:'Kendi cümlen',contrast:'Bağlam seçimi',translate:'Çeviri',form:'Sözcük türü'};
const lines=v=>String(v||'').split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);
const lexical=v=>{const s=String(v).trim(),m=s.match(/^(.+?)\s*\((n\.|v\.|adj\.|adv\.|prep\.|pron\.|conj\.|det\.|noun|verb|adjective|adverb)\)\s*[,–: -]*\s*(.*)$/i);if(m)return {term:m[1].trim(),pos:m[2],tr:m[3].trim()};const i=s.indexOf(',');return i>0?{term:s.slice(0,i).trim(),pos:'',tr:s.slice(i+1).trim()}:{term:s,pos:'',tr:''};};
const stable=(...parts)=>JSON.stringify(parts.map(norm));
export function deepQuestions(d,related=new Map()){
 const qs=[],seen=new Set(),w=d.word; if(!w)return qs;
 function add(group,mode,prompt,answer,extra={}){const key=stable(group,mode,prompt,answer);if(seen.has(key))return;seen.add(key);qs.push({key,group,mode,prompt,answer,kind:'typed',...extra});}
 const own=(g,term,context)=>add(g,'own','Kendi cümleni kur: '+term+(context?' · '+context:''),'',{kind:'own',term,context});
 if(d.meaning)add('Anlamlar · '+w,'review',w+' · Türkçe anlamları',d.meaning,{kind:'review'});if(d.pos)add('Sözcük türü · '+w,'review',w+' · Sözcük türü',d.pos,{kind:'review'});if(d.ipa)add('Ses · '+w,'review',w+' · IPA',d.ipa,{kind:'review'});for(const raw of lines(d.meaning)){const g='Anlam · '+raw;add(g,'writing',raw,w);add(g,'test',raw,w,{kind:'choice'});own(g,w,raw);}
 for(const raw of lines(d.definition)){const g='Tanım · '+raw;add(g,'definition',raw,w);}
 if(w){add('Ses · '+w,'listening','Duyduğun kelimeyi yaz',w,{audio:w});add('Ses · '+w,'audioChoice','Duyduğun kelimeyi seç',w,{audio:w,kind:'choice'});}
 const tr=lines(d.translation), examples=lines(d.example);
 for(let i=0;i<examples.length;i++){
  let en=examples[i],translation=tr[i]||'';const inline=en.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if(inline&&(!translation||norm(translation)===norm(inline[2]))){en=inline[1].trim();translation=translation||inline[2].trim();}
  if(!en)continue;const marked=[...en.matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]);let formatted=en;en=cleanMarkup(en);if(!marked.length){const candidates=[...lines(d.collocations),...lines(d.usage)].map(v=>cleanMarkup(lexical(v).term)).filter(v=>v.includes(' ')&&en.toLowerCase().includes(v.toLowerCase())).sort((a,b)=>b.length-a.length);if(candidates.length){const phrase=candidates[0],i=en.toLowerCase().indexOf(phrase.toLowerCase());marked.push(en.slice(i,i+phrase.length));formatted=en.slice(0,i)+'**'+en.slice(i,i+phrase.length)+'**'+en.slice(i+phrase.length);}}const g='Bağlam · '+en;
  if(translation&&en.split(/\s+/).length>1){add(g,'sentence',translation,en,{kind:'order',context:translation,lesson:formatted});add(g,'compose',translation,en,{context:translation,lesson:formatted});own(g,w,translation);add(g,'translate',en,translation,{kind:'review',lesson:formatted});}
   for(const phrase of [...new Set(marked)]){const start=en.toLowerCase().indexOf(phrase.toLowerCase());if(start>=0)add(g,'gap',en.slice(0,start)+' ____ '+en.slice(start+phrase.length),en.slice(start,start+phrase.length),{context:translation,lesson:formatted});}
  add(g,'listening','Duyduğun örnek cümleyi yaz',en,{audio:en,lesson:formatted});
  own(g,w,translation||en);
 }
 for(const field of ['synonyms','antonyms','derived','root','phrasal','idioms','collocations']){
  for(const raw of lines(d[field])){
   const {term,pos,tr}=lexical(raw);if(!term)continue;const g=deepLabels[field]+' · '+term+(tr?' · '+tr:'');
   add(g,field,w+' · '+deepLabels[field]+(tr?' · '+tr:''),term,{kind:tr?'typed':'review'});
   if(tr){add(g,'review',term+(pos?' ('+pos+')':''),tr,{kind:'review'});add(g,'listening','Duyduğun ifadeyi yaz',term,{audio:term});}
   if(field!=='root'){
    const linked=related instanceof Map?related.get(norm(term)):related.find(x=>norm(x.word)===norm(term));
    for(const sample of lines(linked?.example)){
     const match=sample.match(/^(.*?)\s*\(([^()]+)\)\s*$/);const en=cleanMarkup(match?match[1].trim():sample);
     const index=lines(linked.example).indexOf(sample);const translation=match?.[2]||lines(linked.translation)[index]||'';
     if(translation&&en.split(/\s+/).length>1){add(g,'sentence',translation,en,{kind:'order',context:translation,lesson:match?match[1].trim():sample});add(g,'compose',translation,en,{context:translation,lesson:match?match[1].trim():sample});}
    }
    own(g,term,tr||(field=== 'synonyms'?'Eş anlam ilişkisi: '+w:field==='antonyms'?'Zıt anlam ilişkisi: '+w:''));
   }
  }
 }
 for(const [field,label] of [['usage','Kullanım kalıbı'],['grammar','Gramer'],['etymology','Etimoloji'],['prefix','Prefix'],['suffix','Suffix']]){
  for(const raw of lines(d[field])){const g=label+' · '+raw;add(g,'review',w+' · '+label,cleanMarkup(raw),{kind:'review'});const {term,tr}=lexical(raw);if(field==='usage'&&tr&&term.includes(' '))add(g,'writing','Kayıtlı kullanım kalıbını yaz · '+tr,term,{lesson:raw});}
 }
 return qs;
}
export function deepProgress(qs,events,now=Date.now()){
 const map=new Map();for(const e of [...events].sort((a,b)=>a.at-b.at)){if(!e.exerciseKey)continue;const old=map.get(e.exerciseKey)||{streak:0};if(e.pending){map.set(e.exerciseKey,{streak:0,pending:true,due:e.at+604800000});continue;}if(typeof e.correct!=='boolean')continue;const streak=e.correct?old.streak+1:0;map.set(e.exerciseKey,{streak,due:e.at+(e.correct?[86400000,259200000,604800000,2592000000][Math.min(streak-1,3)]:600000),pending:false});}
 const objective=qs.filter(q=>q.kind!=='own'), mastered=objective.filter(q=>(map.get(q.key)?.streak||0)>=2).length;const groups=[['review','test'],['writing','listening','audioChoice'],['definition','sentence','compose','gap','translate'],['synonyms','antonyms','root','derived'],['phrasal','idioms','collocations']];const missing=groups.findIndex(ms=>objective.some(q=>ms.includes(q.mode)&&!(map.get(q.key)?.streak>0)));const stage=missing<0?5:missing;
 const ready=qs.filter(q=>(map.get(q.key)?.due??0)<=now);
 return {map,ready,mastered,stage,total:objective.length,pending:qs.filter(q=>map.get(q.key)?.pending).length,percent:objective.length?Math.round(100*mastered/objective.length):0};
}

function lessonContent(q,d,related){
 const section=(name,values)=>values?'<div class="fc2-lesson-part"><small>'+esc(name)+'</small><div>'+values+'</div></div>':'';
 const showLines=v=>lines(v).map(t=>'<div>'+boldMarkup(t)+'</div>').join('');
 const group=q.group.split(' · ')[0],lexicalGroup=/^(Eş anlam|Zıt anlam|Türemiş|Phrasal|Idioms|Collocations)/.test(group);
 const linked=lexicalGroup?related.get(norm(q.group.split(' · ')[1]||'')):null;
 const context=q.context||(q.group.startsWith('Anlam · ')?q.group.slice(8):'');
 const samples=lines(d.example), meanings=lines(d.meaning), definitions=lines(d.definition);
 const sense=q.group.startsWith('Anlam · ')?meanings.indexOf(q.group.slice(8)):q.group.startsWith('Tanım · ')?definitions.indexOf(q.group.slice(8)):-1;
 const aligned=sense>=0&&samples.length===meanings.length&&meanings.length===definitions.length;
 let examples=q.lesson?boldMarkup(q.lesson):linked?showLines(linked.example):aligned?boldMarkup(samples[sense]):'';
 return '<div class="fc2-lesson">'+section('Anlam / bağlam',esc(context||q.group))+
 section('Hedef',boldMarkup(q.answer))+section('Sözcük türü ve IPA',esc([linked?.pos||(!lexicalGroup?d.pos:''),linked?.ipa||(!lexicalGroup?d.ipa:'')].filter(Boolean).join(' · ')))+
 section('Örnek kullanım',examples)+(!examples&&!lexicalGroup&&samples.length?section('Diğer kayıtlı örnekler (anlam eşleşmesi doğrulanmadı)',showLines(d.example)):'')+
 section('İngilizce tanım',linked?showLines(linked.definition):aligned?boldMarkup(definitions[sense]):'')+
 (lexicalGroup?section('İlişki',esc(q.group)):section('Kullanım kalıpları · kartın kayıtlı notları',showLines(d.usage))+section('Gramer',showLines(d.grammar)))+
 (!examples&&!samples.length&&!linked?.example?'<small>Bu alanda doğrulanmış örnek eksik. Kart alanlarından tamamlanabilir.</small>':'')+'</div>';
}
const deepCheck=(q,v)=>check(q.mode==='compose'?{...q,mode:'sentence'}:q,v);
const readKey=()=> 'ml-fc2-read-'+(db.who()||'local');
const readEnabled=()=>localStorage.getItem(readKey())!=='off';
let questionAudio=null,questionAbort=null,questionUrl='',questionGeneration=0,questionReading=Promise.resolve();
const questionCache=new Map();
function stopQuestionAudio(){
 questionGeneration++;questionAbort?.abort();questionAbort=null;questionAudio?.pause();questionAudio=null;
 if(questionUrl){URL.revokeObjectURL(questionUrl);questionUrl='';}
 window.speechSynthesis?.cancel();questionReading=Promise.resolve();
}
function questionLanguage(q){
 if(q.audio)return 'en-US';
 if(['definition','gap','translate'].includes(q.mode))return 'en-US';
 if(q.group.startsWith('Tanım'))return 'en-US';
 return 'tr-TR';
}
function readQuestion(q,host,{force=false,lesson=false}={}){
 if(!force&&!readEnabled()&&!q.audio)return Promise.resolve();
 stopQuestionAudio();const ticket=questionGeneration,lang=lesson&&q.lesson&&!q.audio?'en-US':questionLanguage(q),text=String(lesson?(q.audio||q.lesson||q.prompt):(q.audio||q.prompt)).replace(/\*\*/g,'').replace(/_{2,}/g,lang==='tr-TR'?' boşluk ':' blank ').trim().slice(0,1200);
 if(!text)return Promise.resolve();
 const valid=()=>ticket===questionGeneration&&host.isConnected&&host.closest('dialog')?.open&&!document.hidden;
 const status=host.querySelector('[data-fc2-reading]');
 const report=value=>{if(valid()&&status)status.textContent=value;};
 questionReading=(async()=>{
  try{
   report('Soru okunuyor…');
   if(db.who()!=='1')throw Error('local');
   const key=lang+'|'+text;let blob=questionCache.get(key);
   if(!blob){const abort=new AbortController();questionAbort=abort;const timeout=setTimeout(()=>abort.abort(),10000);try{const response=await fetch('/api/azure/tts',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,lang}),signal:abort.signal});if(!response.ok)throw Error('Azure TTS '+response.status);blob=await response.blob();}finally{clearTimeout(timeout);}if(!valid())return;questionCache.set(key,blob);if(questionCache.size>40)questionCache.delete(questionCache.keys().next().value);}
   if(!valid())return;questionUrl=URL.createObjectURL(blob);const audio=new Audio(questionUrl);questionAudio=audio;
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{audio.pause();resolve();},30000);const done=()=>{clearTimeout(timer);resolve();};audio.onended=done;audio.onpause=done;audio.onerror=()=>{clearTimeout(timer);reject(Error('playback'));};audio.play().catch(e=>{clearTimeout(timer);reject(e);});});
  }catch(e){
   if(!valid())return;report('Cihaz sesi kullanılıyor');
   if(!window.speechSynthesis){report('Sesli okuma kullanılamıyor');return;}
   await new Promise(resolve=>{const u=new SpeechSynthesisUtterance(text);u.lang=lang;u.rate=.9;const timer=setTimeout(resolve,20000);u.onend=u.onerror=()=>{clearTimeout(timer);resolve();};window.speechSynthesis.speak(u);});
  }finally{if(valid()){if(questionUrl){URL.revokeObjectURL(questionUrl);questionUrl='';}questionAudio=null;if(status&&status.textContent!=='Sesli okuma kullanılamıyor')status.textContent='';}}
 })();return questionReading;
}
function readingControls(){return '<div class="tools"><label><input type="checkbox" data-fc2-read '+(readEnabled()?'checked':'')+'> Soruyu sesli oku</label><button type="button" class="soft" id="fc2-deep-audio">Dinle (Alt+L)</button></div><small data-fc2-reading role="status" aria-live="polite"></small>';}
function bindReading(host,q,{lesson=false}={}){
 const toggle=host.querySelector('[data-fc2-read]'),button=host.querySelector('#fc2-deep-audio');
 toggle.onchange=()=>{localStorage.setItem(readKey(),toggle.checked?'on':'off');if(toggle.checked)void readQuestion(q,host,{lesson});else stopQuestionAudio();};
 button.onclick=()=>{stopAzure();void readQuestion(q,host,{force:true,lesson});};
 if(readEnabled()||q.audio||(!lesson&&voiceEnabled()))void readQuestion(q,host,{lesson,force:!lesson&&voiceEnabled()});
 const observer=new MutationObserver(()=>{if(!host.isConnected||!host.closest('dialog')?.open){observer.disconnect();if(!document.querySelector('#fc2-deep'))stopQuestionAudio();else if(!document.querySelector('dialog')?.open)stopQuestionAudio();}});
 observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
}
function choiceWords(q,items){
 const clean=v=>norm(v).replace(/^\([^)]*\)\s*/,'');
 return shuffle([q.answer,...shuffle([...new Set(items.filter(y=>norm(y.data.word)!==norm(q.answer)&&!lines(y.data.meaning).some(m=>clean(m)===clean(q.prompt))).map(y=>y.data.word).filter(Boolean))]).slice(0,3)]);
}

function deepSession(mode,items,paint){
 const profile=db.who(),sessionId=id(),all=records(),related=new Map([...all.sources.values()].map(s=>{const d=material({},s);return [norm(d.word),d];}));let cursor=0,score=0,answered=0,saved=0,errors=0;const taught=new Set(),retried=new Set(),queue=mode==='auto'?weeklyQueue(items,related):[];
 if(mode!=='auto')for(const x of items){const qs=deepQuestions(x.data,related),p=deepProgress(qs,x.events);const batch=qs.filter(q=>q.mode===mode&&(q.kind!=='own'||weeklyDay(x.r)>=6&&qs.some(a=>a.group===q.group&&a.kind!=='own'&&a.kind!=='review'&&p.map.get(a.key)?.streak>0)));for(const q of batch)queue.push({x,q});}
 if(!queue.length){modal('Çalışma hazır değil','<p>Bugün için hazır alıştırma yok. Planlanmamış kelimeleri haftana ekleyebilirsin.</p>'+act('Haftayı planla','weekly-plan')+act('Kapat','finish'));return;}
 const active=()=>db.who()===profile&&document.querySelector('#fc2-deep')?.dataset.session===sessionId&&document.querySelector('dialog')?.open;
 function draw(){
  releaseVoice();stopAzure();stopQuestionAudio();
  if(cursor>=queue.length){modal('Oturum tamamlandı','<h2>'+score+' / '+answered+' doğru</h2><p>'+errors+' hata · '+saved+' kişisel cümle inceleme için kaydedildi.</p>'+act('Kapat','finish'));paint();return;}
  const {x,q}=queue[cursor];const variant=(x.events.filter(e=>e.exerciseKey===q.key).length+cursor)%3;let busy=false,voice,spoken=false,selected=[],tiles=shuffle(q.kind==='order'?q.answer.trim().split(/\s+/).map((word,i)=>({word,i})):[]);
  const lessonKey=x.r.id+'|'+q.group;
   if(mode==='auto'&&q.kind!=='own'&&!taught.has(lessonKey)&&!x.events.some(e=>e.group===q.group&&typeof e.correct==='boolean')){
     const show=lessonContent(q,x.data,related);
     modal('Önce öğren','<div class="study form" id="fc2-deep" data-session="'+sessionId+'"><small>Gün '+weeklyDay(x.r)+' · '+esc(weeklyNames[questionDay(q)-1])+' · '+(cursor+1)+' / '+queue.length+'</small><h2>'+esc(x.data.word)+'</h2><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+show+'</div>'+(q.context?'<p>'+esc(q.context)+'</p>':'')+readingControls()+'<button type="button" class="primary" id="fc2-learn-next">Pratik yap</button></div>');
     bindReading(document.querySelector('#fc2-deep'),q,{lesson:true});
     document.querySelector('#fc2-learn-next').onclick=()=>{taught.add(lessonKey);draw();};const learnHost=document.querySelector('#fc2-deep');setupDeepKeys(learnHost,{next:()=>learnHost.querySelector('#fc2-learn-next')});learnHost.querySelector('#fc2-learn-next').focus();return;
   }
   const group=q.group.startsWith('Bağlam')?'Örnek cümle':q.group.startsWith('Anlam')?'Anlam':q.group.split(' · ')[0];
  modal(deepLabels[q.mode]||q.mode,'<div id="fc2-deep" class="study form" data-session="'+sessionId+'"><div class="between"><small>'+esc(group)+' · '+(cursor+1)+' / '+queue.length+'</small><small>'+score+' doğru · '+gameStats(eventsAll()).xp+' XP</small></div>'+meter(cursor/queue.length*100,'#a78bfa')+'<h3 style="overflow-wrap:anywhere">'+esc(q.prompt)+'</h3>' +readingControls()+(q.kind!=='review'?voiceToolbar():'')+'<div class="form" id="fc2-deep-answer"></div><div role="status" id="fc2-deep-feedback"></div></div>');
  const box=document.querySelector('#fc2-deep-answer'),feedback=document.querySelector('#fc2-deep-feedback');
  async function submit(value,ok){
   if(busy||!active())return;busy=true;voice?.stop();stopQuestionAudio();feedback.textContent='Yanıt kontrol ediliyor…';box.querySelectorAll('button,input,textarea').forEach(b=>b.disabled=true);
   try{const pending=q.kind==='own';const e={id:id(),type:'fc2-attempt',ref:x.r.id,mode:q.mode,exerciseKey:q.key,group:q.group,prompt:q.prompt,answer:q.answer,response:String(value||'').slice(0,4000),session:sessionId,at:Date.now(),date:dateKey(),...(pending?{pending:true,term:q.term,context:q.context}:{correct:ok})};
    const latest=db.get(x.r.id);const changes=[e];if(latest?.weeklyStart){const history=db.all().filter(a=>a.type==='fc2-attempt'&&a.ref===latest.id);const dates=learningDates(latest,deepQuestions(x.data,related),[...history,e]);if(dates.start!==latest.weeklyActualStart||dates.end!==latest.weeklyActualEnd)changes.push({...latest,weeklyActualStart:dates.start,weeklyActualEnd:dates.end});}await db.change(changes);if(!active())return;if(!pending)tone(ok);
    if(pending)saved++;else{answered++;if(ok)score++;else{errors++;const retryKey=x.r.id+'|'+q.key;if(!retried.has(retryKey)&&(mode!=='auto'||queue.length<35)){retried.add(retryKey);queue.splice(Math.min(queue.length,cursor+4),0,{x,q});}}}
    box.innerHTML='';feedback.innerHTML='<p class="fc2-feedback '+(pending?'':ok?'fc2-correct':'fc2-wrong')+'"><b>'+(pending?'Kaydedildi · değerlendirme bekliyor':ok?'✓ Doğru':'Tekrar deneyelim')+'</b></p>'+(pending?'<p>'+esc(value)+'</p>':'<p>'+(q.lesson?boldMarkup(q.lesson)+'<br>'+esc(q.answer):esc(q.answer))+'</p>')+(!pending&&q.context?'<small>'+esc(q.context)+'</small>':'')+(!pending&&!ok?'<p><small>Senin yanıtın: '+esc(value||'—')+'</small></p><details open><summary>Neden / kullanım notu</summary>'+lessonContent(q,x.data,related)+'</details>':'')+'<button type="button" class="primary" id="fc2-deep-next">Sonraki</button>';
    const next=feedback.querySelector('button');next.onclick=()=>{if(!next.isConnected||!active())return;cursor++;draw();};next.focus();if(spoken&&voiceEnabled())setTimeout(()=>{if(next.isConnected&&active()&&voiceEnabled())next.click();},voiceFeedbackDelay(pending?null:ok));
   }catch(err){if(!active())return;feedback.textContent='Kayıt başarısız: '+err.message+' · tekrar Enter ile deneyebilirsin.';busy=false;box.querySelectorAll('button,input,textarea').forEach(b=>b.disabled=false);box.querySelector('[name=answer]')?.focus();}
  }
  
  if(q.kind==='review'){box.innerHTML='<button type="button" class="soft">Yanıtı göster</button>';box.firstChild.onclick=()=>{box.innerHTML='<p>'+esc(q.answer)+'</p><div class="tools"><button class="soft">1 · Bilemedim</button><button class="primary">2 · Bildim</button></div>';const bs=box.querySelectorAll('button');bs[0].onclick=()=>submit('',false);bs[1].onclick=()=>submit(q.answer,true);box.closest('.study').focus();};}
  else if(q.kind==='choice'){const options=choiceWords(q,items);if(options.length>1){const balloon=mode==='auto'&&variant===1;box.innerHTML='<div class="fc2-game-label">'+(q.audio?'Ses avı · dinle ve seç':balloon?'Kelime balonları · doğru balona dokun':mode==='auto'&&variant===2?'Çifti bul · ipucunun karşılığını seç':'Doğru karşılığı seç')+'</div><div class="fc2-choice-grid '+(balloon?'fc2-balloon-grid':'')+'">'+options.map((v,i)=>'<button class="soft '+(balloon?'fc2-balloon':'')+'" data-choice="'+i+'"><small aria-hidden="true">'+(i+1)+' · </small>'+esc(v)+'</button>').join('')+'</div>';box.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const v=options[Number(b.dataset.choice)],ok=deepCheck(q,v);if(balloon&&ok&&b.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){box.querySelectorAll('button').forEach(k=>k.disabled=true);b.animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.22)',opacity:0}],{duration:180,fill:'forwards'}).finished.catch(()=>{}).then(()=>{if(active())submit(v,ok);});}else submit(v,ok);});}else{box.innerHTML='<form class="form"><label>Yanıt<input name="answer" required autocomplete="off"></label><button class="primary">Kontrol et</button></form>';const f=box.querySelector('form');f.onsubmit=e=>{e.preventDefault();submit(f.elements.answer.value,deepCheck(q,f.elements.answer.value));};f.elements.answer.focus();}}
  else if(q.kind==='order'){
   function order(){box.innerHTML='<p aria-live="polite">'+esc(selected.map(t=>t.word).join(' '))+'</p><div class="tools">'+tiles.map((t,i)=>'<button class="soft" data-token="'+t.i+'">'+(i<9?'<small aria-hidden="true">'+(i+1)+' · </small>':'')+esc(t.word)+'</button>').join('')+'</div><div class="tools"><button class="soft" id="fc2-deep-undo">Geri al</button><button class="primary" id="fc2-deep-check" '+(tiles.length?'disabled':'')+'>Kontrol et</button></div>';box.querySelectorAll('[data-token]').forEach(b=>b.onclick=()=>{const n=Number(b.dataset.token);selected.push(tiles.find(t=>t.i===n));tiles=tiles.filter(t=>t.i!==n);order();box.closest('.study').focus();});box.querySelector('#fc2-deep-undo').onclick=()=>{if(selected.length){tiles.push(selected.pop());order();box.closest('.study').focus();}};box.querySelector('#fc2-deep-check').onclick=()=>{const text=selected.map(t=>t.word).join(' ');submit(text,deepCheck(q,text));};}order();
  }else{
   const own=q.kind==='own';box.innerHTML='<form class="form"><label>'+(own?'İngilizce kendi cümlen<textarea name="answer" rows="3" maxlength="4000" required></textarea>':'Yanıt<input name="answer" autocomplete="off" autocapitalize="off" required>')+'</label><button class="primary">'+(own?'Cümleyi kaydet':'Kontrol et')+'</button>'+(own?'<button type="button" class="soft" id="fc2-deep-skip">Şimdilik geç</button>':'')+'</form>';
   const form=box.querySelector('form');form.onsubmit=e=>{e.preventDefault();const v=form.elements.answer.value.trim();if(v)submit(v,own?null:deepCheck(q,v));};form.elements.answer.focus();if(own)box.querySelector('#fc2-deep-skip').onclick=()=>{cursor++;draw();};
  }
  const host=box.closest('.study'),autoReadAtDraw=voiceEnabled();setupDeepKeys(host,{options:()=>[...box.querySelectorAll(q.kind==='review'?'button':'[data-choice],[data-token]')],next:()=>feedback.querySelector('#fc2-deep-next')||box.querySelector('#fc2-deep-check')||box.querySelector('form button[type=submit],form button.primary')||(q.kind==='review'&&box.querySelectorAll('button').length===1?box.querySelector('button'):null)});if(!host.contains(document.activeElement))host.focus();if(q.kind!=='review')voice=bindVoice(host,{lang:x.data.lang||'en-US',canStart:()=>!busy&&active()&&host.isConnected,waitAudio:async()=>{await questionReading;if(!host.isConnected)return;if(!readEnabled()&&!q.audio&&!autoReadAtDraw)await readQuestion(q,host,{force:true});},onAnswer:t=>{if(!t.trim()||!host.isConnected)return;spoken=true;const input=box.querySelector('[name=answer]');if(input)input.value=t;return submit(t,q.kind==='own'?null:deepCheck(q,t));}});bindReading(host,q);
 }
 draw();
}
function deepHistory(x,paint){
 const events=x.events.filter(e=>e.mode==='own'&&e.pending).sort((a,b)=>b.at-a.at);modal(x.data.word+' · Kendi cümlelerim','<div class="list">'+(events.map(e=>'<article class="item"><small>'+esc(e.date)+' · '+esc(e.context||e.term||'')+'</small><p>'+esc(e.response)+'</p><small>İnceleme bekliyor</small></article>').join('')||'<p>Henüz kişisel cümle yok.</p>')+'</div>'+(events.length?'<button class="soft" id="fc2-copy-sentences">İnceleme için kopyala</button>':'')+act('Kapat','finish'));
 const b=document.querySelector('#fc2-copy-sentences');if(b)b.onclick=async()=>{try{await navigator.clipboard.writeText(events.map(e=>e.date+' | '+e.term+' | '+(e.context||'')+'\n'+e.response).join('\n\n'));toast('Cümleler kopyalandı.');}catch{toast('Kopyalama izni yok.');}};
}

const xpValues={review:5,test:10,compose:20,audioChoice:10,writing:15,listening:15,matching:10,definition:15,sentence:20,gap:15,synonyms:15,antonyms:15,root:15,derived:15,phrasal:20,idioms:20,collocations:20};
const ranks=['Word Seed','Word Explorer','Word Builder','Word Navigator','Word Master','Language Architect'];
export function gameStats(events,today=dateKey()){
 const seen=new Set(),combos=new Map();let xp=0,daily=0,best=0,last=0;const awards=new Map();
 for(const e of [...events].sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)))){if(e.pending||typeof e.correct!=='boolean')continue;
  const session=e.session||'legacy:'+e.date;
  const combo=e.correct?(combos.get(session)||0)+1:0;combos.set(session,combo);best=Math.max(best,combo);last=combo;
  const key=JSON.stringify([e.date,e.ref,e.exerciseKey||e.matchKey||e.mode]);let points=0;
  if(e.correct&&!seen.has(key)){seen.add(key);points=(xpValues[e.mode]||10)+(combo>=10?5:combo>=5?3:combo>=3?2:0);}
  xp+=points;if(e.date===today)daily+=points;awards.set(e.id,{points,combo});
 }
 const level=1+Math.floor(xp/250);
 return {xp,daily,best,last,level,rank:ranks[Math.min(ranks.length-1,Math.floor((level-1)/5))],percent:(xp%250)/2.5,remaining:250-xp%250,awards};
}
const eventsAll=()=>db.all().filter(r=>r.type==='fc2-attempt');
const stageColors=['#64748b','#d97706','#ca8a04','#059669','#0284c7','#9333ea'];
const meter=(value,color)=>'<div class="bar" style="height:8px"><i style="width:'+Math.max(0,Math.min(100,value))+'%;background:'+color+'"></i></div>';
function gamePanel(){const g=gameStats(eventsAll());return panel('XP · Learning Universe','<div class="between"><div><small>LEVEL '+g.level+'</small><h3>'+esc(g.rank)+'</h3></div><strong style="font-size:1.65rem">'+g.xp+' XP</strong></div>'+meter(g.percent,'#a78bfa')+'<p class="subtitle">Sonraki seviyeye '+g.remaining+' XP</p><div class="metrics">'+[['Son kombo',g.last],['Rekor kombo',g.best],['Bugünkü XP','+'+g.daily]].map(([t,v])=>'<div class="metric"><div><small>'+t+'</small><b>'+v+'</b></div></div>').join('')+'</div><small>Her bağımsız alıştırma için günde bir kez XP; 3/5/10 doğru serilerinde bonus.</small>');}
function learningMap(items){const n=items.length;return '<div style="display:grid;gap:10px;max-width:740px;margin:16px auto">'+stages.map((t,i)=>{const at=items.filter(x=>x.s.stage===i&&!x.s.mastered),passed=items.filter(x=>x.s.stage>i||x.s.mastered).length,p=n?Math.round(passed/n*100):0;return '<button data-act="fc2-stage" data-id="'+i+'" class="soft" aria-pressed="'+(stageFilter===i)+'" style="display:grid;grid-template-columns:42px minmax(0,1fr);gap:12px;text-align:left;width:100%;padding:12px;border-inline-start:4px solid '+stageColors[i]+';'+(stageFilter===i?'outline:2px solid '+stageColors[i]+';':'')+'"><span style="display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:'+stageColors[i]+';color:white;font-weight:800">'+(i+1)+'</span><span style="min-width:0"><b>'+esc(t)+'</b><br><small>'+at.length+' bu aşamada · '+passed+'/'+n+' geçmiş</small>'+meter(p,stageColors[i])+'</span></button>';}).join('<div aria-hidden="true" style="height:9px;border-left:2px dashed #94a3b8;margin-left:32px"></div>')+'<button class="soft" data-act="fc2-stage" data-id="mastered" aria-pressed="'+(stageFilter==='mastered')+'">🏆 Ustalaşılan · '+items.filter(x=>x.s.mastered).length+'</button>'+act('Tüm aşamalar','stage','all')+'</div>';}
export function matchPairs(items,field='meaning',limit=6){
 const candidates=shuffle(items.flatMap(x=>{if(field==='example'){return deepQuestions(x.data).filter(q=>q.mode==='sentence').map(q=>({...x,left:q.answer,right:q.prompt}));}return lines(x.data[field]).map(raw=>{const lex=lexical(raw);return {...x,left:field==='meaning'||field==='definition'||field==='root'?x.data.word:lex.term,right:field==='meaning'||field==='definition'||field==='root'?raw:lex.tr};});}).filter(x=>norm(x.left)&&norm(x.right)));
 const words=new Set(),answers=new Set(),pairs=[];
 for(const x of candidates){const w=norm(x.left),a=norm(x.right);if(words.has(w)||answers.has(a)||w===a)continue;words.add(w);answers.add(a);pairs.push({key:stable(x.r.id,field,x.left,x.right),left:x.left,right:x.right,entry:x});if(pairs.length>=limit)break;}return pairs;
}
function weeklyGame(items,paint,kind){
 const candidates=[];
 for(const x of items){if(weeklyDay(x.r)<1)continue;const qs=deepQuestions(x.data),p=deepProgress(qs,x.events);for(const q of qs){if(q.mode!=='test'||!p.map.get(q.key)?.streak)continue;candidates.push({key:stable(x.r.id,'weekly-match',q.answer,q.prompt),left:q.answer,right:q.prompt,entry:x,exerciseKey:q.key,group:q.group});}}
 const words=new Set(),meanings=new Set(),pairs=[];for(const p of shuffle(candidates)){const a=norm(p.left),b=norm(p.right).replace(/^\([^)]*\)\s*/,'');if(words.has(a)||meanings.has(b))continue;if(candidates.some(c=>norm(c.left)!==a&&norm(c.right).replace(/^\([^)]*\)\s*/,'')===b))continue;words.add(a);meanings.add(b);pairs.push(p);if(pairs.length>=6)break;}
 if(pairs.length<2){toast('Önce en az iki kelimenin anlam testini doğru tamamla.');return;}matchingGame(pairs,kind,'meaning',paint);
}
function gameSetup(items,paint){
 modal('Eşleştirme oyunları','<form id="fc2-game-setup" class="form"><label>Oyun<select name="kind"><option value="pairs">Çift bul · Açık kartlar</option><option value="memory">Hafıza · Kapalı kartlar</option></select></label><label>Eşleştirilecek bilgi<select name="field"><option value="meaning">Kelime ↔ Türkçe</option><option value="definition">Kelime ↔ English definition</option><option value="synonyms">Eş anlamlı kelime ↔ Türkçe</option><option value="antonyms">Zıt anlamlı kelime ↔ Türkçe</option><option value="root">Kelime ↔ Kök</option><option value="collocations">Collocation ↔ Türkçe</option><option value="derived">Türemiş kelime ↔ Türkçe</option><option value="phrasal">Phrasal verb ↔ Türkçe</option><option value="idioms">Deyim ↔ Türkçe</option><option value="example">Örnek cümle ↔ Türkçe</option></select></label><label>Çift sayısı<select name="size"><option>4</option><option selected>6</option><option>8</option></select></label><button class="primary">Oyunu başlat</button><p role="alert"></p></form>');
 const f=document.querySelector('#fc2-game-setup');f.onsubmit=e=>{e.preventDefault();const pairs=matchPairs(items,f.elements.field.value,Number(f.elements.size.value));if(pairs.length<2){f.querySelector('[role=alert]').textContent='Bu bilgi türünde en az iki farklı kelime ve karşılık gerekli.';return;}matchingGame(pairs,f.elements.kind.value,f.elements.field.value,paint);};
}
function matchingGame(pairs,kind,field,paint){
 const sessionId=id(),profile=db.who(),memory=kind==='memory',start=Date.now(),found=new Set();let first=null,second=null,busy=false,moves=0,mistakes=0,earned=0,combo=0,message='',timer=null;
 const cards=shuffle(pairs.flatMap(p=>[{pair:p,side:'left',text:p.left},{pair:p,side:'right',text:p.right}])).map((v,i)=>({...v,i}));
 const active=()=>document.querySelector('#fc2-game')?.dataset.session===sessionId&&document.querySelector('dialog').open&&db.who()===profile;
 const cardHtml=v=>{const done=found.has(v.pair.key),open=!memory||done||first?.i===v.i||second?.i===v.i;return '<button type="button" class="soft" data-card="'+v.i+'" aria-pressed="'+(first?.i===v.i)+'" '+(done||busy?'disabled':'')+' style="min-height:70px;white-space:normal;overflow-wrap:anywhere;padding:9px;'+(done?'opacity:.55;background:#166534;color:white;':open?'border:1px solid #a78bfa;':'background:#5b3b83;color:white;')+(first?.i===v.i?'outline:2px solid #c084fc;':'')+'">'+(done?'✓ ': '')+esc(open?v.text:'?')+'</button>';};
 function render(){if(!active())return;releaseVoice();const g=document.querySelector('#fc2-game');const gridStyle='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;';g.innerHTML=(memory?'':voiceToolbar())+'<div class="between"><b>'+found.size+'/'+pairs.length+' çift</b><b>🔥 '+combo+' · +'+earned+' XP</b></div>'+meter(found.size/pairs.length*100,'#a78bfa')+'<p class="subtitle">'+moves+' hamle · '+mistakes+' hata</p><p role="status">'+esc(message||'İki kart seç')+'</p>'+(memory?'<div style="'+gridStyle+'">'+cards.map(cardHtml).join('')+'</div>':'<div style="'+gridStyle+'">'+['left','right'].map(side=>'<div style="display:grid;gap:8px;align-content:start">'+cards.filter(v=>v.side===side).map(cardHtml).join('')+'</div>').join('')+'</div>');g.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>choose(cards[Number(b.dataset.card)]));if(!memory){const lang=(first?.pair.entry.data.lang||'en-US').startsWith('tr')?'tr-TR':'en-US';const answerLang=first?.side==='left'&&['meaning','example','synonyms','antonyms','derived','phrasal','idioms','collocations'].includes(field)?(lang==='tr-TR'?'en-US':'tr-TR'):lang;bindVoice(g,{lang:answerLang,auto:!!first&&!busy,canStart:()=>!!first&&!busy&&active(),onAnswer:text=>{const v=cards.find(c=>c.side!==first?.side&&!found.has(c.pair.key)&&voiceMatches(text,c.text,answerLang));if(v)return choose(v);g.querySelector('[data-study-heard]').textContent='Yanıt seçeneklerde yok: '+text;}});}}
 function finish(){if(!active())return;modal('Oyun tamamlandı!','<h2>🏆 '+pairs.length+' çift</h2><p>'+moves+' hamle · '+mistakes+' hata · '+Math.round((Date.now()-start)/1000)+' sn</p><p><b>+'+earned+' XP</b></p><div class="tools">'+act('Kapat','finish')+act('Yeni oyun','start','matching','mode')+'</div>');paint();}
 async function choose(v){
  if(busy||!active()||found.has(v.pair.key))return;
  if(first?.i===v.i){first=null;render();return;}
  if(!first||(!memory&&first.side===v.side)){first=v;render();return;}
  second=v;busy=true;render();
  const a=first,b=second,ok=a.pair.key===b.pair.key&&a.side!==b.side;
  const word=a.side==='left'?a:b.side==='left'?b:a;
  const e={id:id(),type:'fc2-attempt',ref:word.pair.entry.r.id,mode:'matching',matchKey:word.pair.key,...(word.pair.exerciseKey?{exerciseKey:word.pair.exerciseKey,group:word.pair.group,prompt:word.pair.right,answer:word.pair.left,response:ok?word.pair.left:(word===a?b.text:a.text)}:{}),game:kind,field,session:sessionId,correct:ok,at:Date.now(),date:dateKey()};
  try{await db.change([e]);if(!active())return;const award=gameStats(eventsAll()).awards.get(e.id);earned+=award?.points||0;combo=award?.combo||0;moves++;if(ok){found.add(a.pair.key);message='✓ Doğru çift';first=null;second=null;busy=false;render();if(found.size===pairs.length)finish();}else{mistakes++;message='Tekrar dene';render();timer=setTimeout(()=>{if(!active())return;first=null;second=null;busy=false;render();},memory?850:450);}}catch(err){if(!active())return;message=err.message;first=null;second=null;busy=false;render();}
 }
 modal(memory?'Hafıza oyunu':'Çift bulma','<div id="fc2-game" data-session="'+sessionId+'" class="form"></div>');render();
}

export function fcView(){if(owner!==db.who()){owner=db.who();filter='';search='';onlyDue=false;stageFilter=null;weekOffset=0;}const {lists,entries}=records(),base=selected(entries),shown=base.filter(x=>stageFilter===null||(stageFilter==='mastered'?x.s.mastered:x.s.stage===stageFilter&&!x.s.mastered)),ready=shown.filter(x=>x.s.ready).length;
return '<div class="title between"><div><h1>Flashcard 2</h1><p class="subtitle">Kalıcı öğrenme laboratuvarı · Ana kartlara bağlı</p></div><div class="tools">'+act('Liste oluştur','list')+act('Kelime ekle','pick')+(db.who()==='1'?'<button type="button" class="soft" data-open-pron-studio data-deck="'+esc(filter?'Flashcard 2 · '+(lists.find(l=>l.id===filter)?.title||'Genel'):'')+'">Pronunciation Studio</button>':'')+'</div></div>'+
'<div class="metrics">'+[['Kelime',shown.length],['Hazır',ready],['Ustalaşılan',shown.filter(x=>x.s.mastered).length],['Doğruluk',Math.round(shown.reduce((n,x)=>n+x.s.correct,0)*100/Math.max(1,shown.reduce((n,x)=>n+x.s.total,0)))+'%']].map(([t,v])=>'<div class="metric"><div><small>'+t+'</small><b>'+v+'</b></div></div>').join('')+'</div>'+
'<div class="ml-filterbar"><label class="ml-filter-label">Liste<select data-ui-fc2-filter>'+['',...lists.map(l=>l.id)].map(l=>'<option value="'+esc(l)+'" '+(filter===l?'selected':'')+'>'+esc(lists.find(x=>x.id===l)?.title||'Tümü')+' ('+entries.filter(x=>!l||x.r.list===l).length+')</option>').join('')+'</select></label><div class="tools">'+act(search?'Ara: '+search:'Listelerde ara','search')+act(onlyDue?'Tümünü göster':'Sadece hazır olanlar','due')+'</div></div>'+
panel('Haftalık ajanda',agendaPanel(entries.filter(x=>!filter||x.r.list===filter))) + panel('Çalışma','<div class="ml-study-controls">'+btn('Kelime seç ve çalış','fc2-start','play','primary',attr('mode','auto'))+'<div class="tools">'+act('Bugünün çiftleri','weekly-game','pairs')+act('Hafıza oyunu','weekly-game','memory')+'</div></div><details data-ui-key="fc2-modes" class="ml-disclosure"><summary>Serbest çalışma ve ses ayarları</summary>'+voiceSettings()+''+[['Temel',['review','writing','listening','audioChoice','test','matching']],['Cümle ve tanım',['definition','sentence','compose','gap','translate','own']],['Kelime ilişkileri',['synonyms','antonyms','root','derived']],['Kalıplar',['phrasal','idioms','collocations']]].map(([title,keys])=>'<div class="ml-mode-group"><h3>'+title+'</h3><div class="ml-mode-grid">'+keys.map(k=>act(deepLabels[k],'start',k,'mode')).join('')+'</div></div>').join('')+'</details><small>Her bağlam ayrı çalışılır. Yanlışlar oturumda tekrar gelir ve 10 dakika sonra hazır olur. Kendi cümlelerin değerlendirme için kaydedilir.</small>')+'<details data-ui-key="fc2-path" class="ml-disclosure ml-section"><summary>Öğrenme yolu'+(stageFilter!==null?' · filtre etkin':'')+'</summary>'+learningMap(base)+'</details><details data-ui-key="fc2-xp" class="ml-disclosure ml-section"><summary>XP ve oyun istatistikleri</summary>'+gamePanel()+'</details><h2 class="ml-section">Kelimeler <small>('+shown.length+')</small></h2>'+
'<div class="grid">'+shown.map(({r,data,s})=>'<article class="tile"><small>'+esc(lists.find(l=>l.id===r.list)?.title||'Genel')+' · '+esc(r.weeklyStart?(weeklyDay(r)<1?'Planlandı · '+r.weeklyStart:'Gün '+weeklyDay(r)+' · '+weeklyNames[weeklyDay(r)-1]):'Planlanmadı')+'</small><h3>'+esc(data.word)+miniMic({id:r.source||r.id,lang:data.lang,title:data.word})+'</h3><p>'+esc(data.meaning.slice(0,160))+'</p><div class="bar"><i style="width:'+s.percent+'%"></i></div><small>'+s.percent+'% · '+s.correct+'/'+s.total+' doğru · '+(s.ready?'Hazır':r.weeklyStart?'Planlı':'Planlanmadı')+'</small>'+(r.weeklyStart?'<small style="display:block;overflow-wrap:anywhere">'+esc(dateSummary(r))+'</small>':'')+'<div class="tools">'+btn('Çalış','fc2-one','play','primary',attr('id',r.id))+'<details class="ml-card-more" data-ui-key="fc2-card-'+esc(r.id)+'"><summary>Diğer işlemler</summary><div class="ml-menu-actions">'+act('Alanları düzenle','edit',r.id)+act('İlerleme','detail',r.id)+act('Kendi cümlelerim','history',r.id)+'</div></details>'+'</div></article>').join('')+'</div>'+(shown.length?'':'<p class="subtitle">Henüz kelime yok. Ana listelerden bir kelime seç.</p>');}

function studyPicker(items,paint){
 if(!items.length){toast('Bu görünümde çalışılacak kelime yok.');return;}
 modal('Çalışılacak kelimeleri seç','<form id="fc2-study-picker" class="form"><label>Çalışma türü<select name="mode"><option value="auto">Bugünün öğrenme yolu</option><option value="review">Serbest gözden geçirme</option><option value="writing">Serbest yazma</option><option value="listening">Serbest dinleme</option></select></label><small id="fc2-picker-note"></small><label>Kelime ara<input type="search" name="query" placeholder="Kelime veya anlam"></label><div class="tools"><button type="button" class="soft" data-pick-all>Görünen uygun kelimeleri seç</button><button type="button" class="soft" data-pick-clear>Seçimi temizle</button></div><p role="status" id="fc2-picker-count"></p><div class="list" style="max-height:45vh;overflow:auto">'+items.map((x,i)=>'<label class="between item"><span><b>'+esc(x.data.word)+'</b><small style="display:block">'+esc(x.s.ready?'Hazır · Gün '+weeklyDay(x.r):x.r.weeklyStart?(weeklyDay(x.r)<1?'Gelecekte planlı':'Bugün hazır değil'):'Planlanmadı')+'</small></span><input type="checkbox" name="word" value="'+i+'"></label>').join('')+'</div><button type="submit" class="primary" disabled>Çalışmayı başlat</button><p role="alert"></p></form>');
 const form=document.querySelector('#fc2-study-picker'),boxes=[...form.querySelectorAll('[name=word]')],submit=form.querySelector('[type=submit]');
 const picked=()=>boxes.filter(b=>b.checked&&!b.disabled).map(b=>items[Number(b.value)]);
 const allowed=x=>form.elements.mode.value==='auto'?x.s.ready:deepQuestions(x.data).some(q=>q.mode===form.elements.mode.value);
 const refresh=()=>{const query=form.elements.query.value.toLocaleLowerCase('tr').trim();for(const b of boxes){const x=items[Number(b.value)],row=b.closest('label');b.disabled=!allowed(x);if(b.disabled)b.checked=false;row.hidden=!!query&&!(x.data.word+' '+x.data.meaning).toLocaleLowerCase('tr').includes(query);row.style.display=row.hidden?'none':'';}const n=picked().length;form.querySelector('#fc2-picker-count').textContent=n+' kelime seçildi · '+boxes.filter(b=>!b.disabled).length+' uygun';submit.disabled=!n;submit.textContent=n?n+' kelimeyle çalışmayı başlat':'Çalışmayı başlat';form.querySelector('#fc2-picker-note').textContent=form.elements.mode.value==='auto'?'Yalnızca bugün hazır olan kartlar. Seçilen her hazır karttan en az bir soru gelir; kalan sorular sonraki oturumda hazır kalır.':'Plan gününden bağımsız ek pratik; sonuçlar normal çalışma geçmişine kaydedilir.';};
 form.elements.mode.onchange=refresh;form.elements.query.oninput=refresh;boxes.forEach(b=>b.onchange=refresh);
 form.querySelector('[data-pick-all]').onclick=()=>{for(const b of boxes)if(!b.disabled&&!b.closest('label').hidden)b.checked=true;refresh();};
 form.querySelector('[data-pick-clear]').onclick=()=>{boxes.forEach(b=>b.checked=false);refresh();};
 form.onsubmit=e=>{e.preventDefault();const ids=new Set(picked().map(x=>x.r.id)),mode=form.elements.mode.value;const current=records().entries.filter(x=>ids.has(x.r.id)&&(mode!=='auto'||x.s.ready));if(!current.length){form.querySelector('[role=alert]').textContent='Seçilen kartlar artık hazır değil. Seçimi yeniden aç.';return;}if(current.length!==ids.size){form.querySelector('[role=alert]').textContent='Bazı kartların durumu değişti. Seçimi yeniden aç.';return;}session(mode,current,paint);};
 refresh();for(const b of boxes)if(!b.disabled)b.checked=true;refresh();
}

function listForm(paint){modal('Kalıcı liste oluştur','<form id="fc2-form" class="form"><label>Liste adı<input name="title" required maxlength="120"></label><button class="primary">Kaydet</button><p role="alert"></p></form>');const f=document.querySelector('#fc2-form');f.onsubmit=async e=>{e.preventDefault();f.querySelector('button').disabled=true;try{const title=f.elements.title.value.trim();if(!title)throw Error('Liste adı gerekli.');if(records().lists.some(x=>x.title.toLocaleLowerCase('tr')===title.toLocaleLowerCase('tr')))throw Error('Bu liste zaten var.');const row={id:id(),type:'fc2-list',title,date:dateKey()};await db.change([row]);filter=row.id;close();paint();}catch(err){f.querySelector('[role=alert]').textContent=err.message;f.querySelector('button').disabled=false;}};}
function edit(source,entry,paint){const {lists}=records();const d=material(entry||{},source);modal(entry?'Kelime alanları':'Flashcard 2’ye ekle','<form id="fc2-form" class="form"><h3>'+esc(d.word)+'</h3><label>Liste<select name="list"><option value="">Genel</option>'+lists.map(l=>'<option value="'+esc(l.id)+'" '+((entry?.list??filter)===l.id?'selected':'')+'>'+esc(l.title)+'</option>').join('')+'</select></label>'+Object.entries(fields).map(([k,label])=>'<label>'+esc(label)+'<textarea name="'+k+'" rows="2" maxlength="4000">'+esc(d[k])+'</textarea></label>').join('')+'<small>Her anlamı, örneği ve ilişkili kelimeyi ayrı satıra yaz. Örnek: run (v.) koşmak. Cümle (Türkçe çevirisi). Boş alanlar uydurulmaz.</small><button class="primary">Kaydet</button><p role="alert"></p></form>');const f=document.querySelector('#fc2-form');f.onsubmit=async e=>{e.preventDefault();f.querySelector('button').disabled=true;try{const list=f.elements.list.value;const old=records().entries.find(x=>x.r.source===(source?.id||entry?.source)&&x.r.list===list&&x.r.id!==entry?.id);if(old)throw Error('Bu kelime bu listede zaten var.');const data=Object.fromEntries(Object.keys(fields).map(k=>[k,f.elements[k].value.trim()]));await db.change([{...entry,id:entry?.id||id(),type:'fc2-entry',source:source?.id||entry?.source,word:d.word,lang:d.lang,list,fields:data,date:entry?.date||dateKey()}]);close();paint();toast('Flashcard 2 kaydedildi.');}catch(err){f.querySelector('[role=alert]').textContent=err.message;f.querySelector('button').disabled=false;}};}
function pick(){modal('Ana kartlardan kelime seç','<label>Tüm listelerde ara<input id="fc2-pick" class="searchbox" placeholder="Kelime veya liste" autofocus></label><div id="fc2-results" class="list"></div>');const input=document.querySelector('#fc2-pick');const draw=()=>{const q=input.value.trim().toLocaleLowerCase('tr');document.querySelector('#fc2-results').innerHTML=[...records().sources.values()].filter(c=>[c.title,c.deck,c.body].join(' ').toLocaleLowerCase('tr').includes(q)).slice(0,60).map(c=>act(c.title+' · '+(c.deck||'Genel'),'add',c.id)).join('')||'<p>Sonuç yok.</p>';};input.oninput=draw;draw();}
function speak(d){if(!window.speechSynthesis){toast('Bu cihazda sesli okuma yok.');return;}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(d.word);u.lang=d.lang;speechSynthesis.speak(u);}
function session(mode,items,paint){if(mode==='matching')return gameSetup(items,paint);if(mode==='auto'||mode==='own'||mode==='translate'||mode==='compose'||mode==='audioChoice'||['review','writing','listening','test','definition','sentence','gap','synonyms','antonyms','root','derived','phrasal','idioms','collocations'].includes(mode))return deepSession(mode,items,paint);const sessionId=id(),profile=db.who();let combo=0,earned=0;const pool=items.map(x=>x.data),queue=items.flatMap(x=>{const m=mode==='auto'?(x.s.ready?x.s.next[0]:null):mode;return m&&available(x.data,m)?[{...x,mode:m}]:[];});if(mode!=='auto')queue.sort((a,b)=>{const errors=x=>x.events.filter(e=>e.mode===mode&&!e.correct).length;return errors(b)-errors(a);});else queue.sort((a,b)=>a.s.stage-b.s.stage||b.s.total-b.s.correct-(a.s.total-a.s.correct));let i=0,score=0;
function draw(){releaseVoice();stopAzure();if(i>=queue.length){modal('Oturum tamamlandı','<p>'+i+' soru · '+score+' doğru</p><h3>+'+earned+' XP</h3><p>🔥 '+combo+' son kombo</p>'+act('Kapat','finish'));paint();return;}const x=queue[i],q=question(x.data,x.mode,pool);if(!q){i++;draw();return;}let chosen=[],remaining=q.options?.map((v,i)=>({v,i}))||[],selected=[],busy=false,voiceControl,spoken=false;
modal(modes[x.mode],'<div class="study">'+voiceToolbar()+'<small>'+esc(stages[x.s.stage])+' · '+(i+1)+' / '+queue.length+' · 🔥 '+combo+' · +'+earned+' XP</small><h3 style="overflow-wrap:anywhere">'+esc(q.prompt)+(['review','definition'].includes(x.mode)?miniMic({id:x.r.source||x.r.id,lang:x.data.lang,title:q.prompt}):'')+'</h3>'+(q.audio?'<button id="fc2-audio" class="soft">Dinle</button>':'')+'<div id="fc2-answer" class="form"></div><div id="fc2-feedback" role="status"></div></div>');const box=document.querySelector('#fc2-answer'),feedback=document.querySelector('#fc2-feedback');
async function submit(ok){if(busy)return;busy=true;voiceControl?.stop();box.querySelectorAll('button,input').forEach(b=>b.disabled=true);try{if(db.who()!==profile)throw Error('Profil değişti.');const e={id:id(),type:'fc2-attempt',ref:x.r.id,mode:x.mode,session:sessionId,correct:ok,at:Date.now(),date:dateKey()};await db.change([e]);if(db.who()!==profile)return;const award=gameStats(eventsAll()).awards.get(e.id);combo=award?.combo||0;earned+=award?.points||0;if(ok)score++;box.innerHTML='';feedback.innerHTML='<b>'+(ok?'✓ Doğru · +'+(award?.points||0)+' XP · 🔥 '+combo:'Tekrar çalış · 10 dk')+'</b><p>'+esc(q.answer)+(['writing','listening','definition','sentence','gap'].includes(x.mode)?miniMic({id:x.r.source||x.r.id,lang:x.data.lang,title:q.answer}):'')+'</p><button class="primary" id="fc2-next">Sonraki</button>';const next=feedback.querySelector('button');next.onclick=()=>{i++;draw();};if(spoken&&voiceEnabled())setTimeout(()=>{if(next.isConnected&&next.closest('dialog')?.open&&voiceEnabled())next.click();},voiceFeedbackDelay(ok));else next.focus();next.onkeydown=e=>{if(e.code==='Space'){e.preventDefault();next.click();}};}catch(err){feedback.textContent=err.message;busy=false;box.querySelectorAll('button,input').forEach(b=>b.disabled=false);}}
if(q.audio){document.querySelector('#fc2-audio').onclick=()=>{voiceControl?.stop();speak(x.data);};speak(x.data);}
if(q.kind==='review'){box.innerHTML='<button class="soft">Yanıtı göster</button>';box.firstChild.onclick=()=>{box.innerHTML='<p>'+esc(q.answer)+'</p><div class="tools"><button class="soft">Bilemedim</button><button class="primary">Bildim</button></div>';const bs=box.querySelectorAll('button');bs[0].onclick=()=>submit(false);bs[1].onclick=()=>submit(true);};}
else if(q.kind==='choice'||q.kind==='multi'){box.innerHTML=q.options.map((v,n)=>'<button class="soft" data-option="'+n+'" aria-pressed="false">'+esc(v)+'</button>').join('')+(q.kind==='multi'?'<button id="fc2-check" class="primary">Kontrol et</button>':'');box.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{const v=q.options[Number(b.dataset.option)];if(q.kind==='choice')submit(check(q,v));else{chosen=chosen.includes(v)?chosen.filter(t=>t!==v):[...chosen,v];b.setAttribute('aria-pressed',String(chosen.includes(v)));b.classList.toggle('primary',chosen.includes(v));}});if(q.kind==='multi')box.querySelector('#fc2-check').onclick=()=>submit(check(q,chosen));}
else if(q.kind==='order'){function order(){box.innerHTML='<p aria-live="polite">'+esc(selected.map(t=>t.v).join(' '))+'</p><div class="tools">'+remaining.map(t=>'<button class="soft" data-word="'+t.i+'">'+esc(t.v)+'</button>').join('')+'</div><div class="tools"><button id="fc2-undo" class="soft">Geri al</button><button id="fc2-check" class="primary" '+(remaining.length?'disabled':'')+'>Kontrol et</button></div>';box.querySelectorAll('[data-word]').forEach(b=>b.onclick=()=>{const k=Number(b.dataset.word);selected.push(remaining.find(t=>t.i===k));remaining=remaining.filter(t=>t.i!==k);order();});box.querySelector('#fc2-undo').onclick=()=>{if(selected.length){remaining.push(selected.pop());order();}};box.querySelector('#fc2-check').onclick=()=>submit(check(q,selected.map(t=>t.v).join(' ')));}order();}
else{box.innerHTML='<form class="form"><label>Yanıt<input autocomplete="off" autocapitalize="off" required name="answer"></label><button class="primary">Kontrol et</button></form>';const f=box.querySelector('form');f.onsubmit=e=>{e.preventDefault();submit(check(q,f.elements.answer.value));};f.elements.answer.focus();}
const targetLang=(x.data.lang||'en-US').startsWith('tr')?'tr-TR':'en-US';
const answerLang=q.answer===x.data.meaning?(targetLang==='tr-TR'?'en-US':'tr-TR'):targetLang;
voiceControl=bindVoice(box.closest('.study'),{lang:answerLang,canStart:()=>!busy,waitAudio:q.audio?async()=>{while(window.speechSynthesis?.speaking&&box.isConnected)await new Promise(r=>setTimeout(r,100));}:null,onAnswer:text=>{spoken=true;const value=q.answers?text.split(/[,;]|\s+(?:and|ve)\s+/i):text;return submit(q.answers?check(q,value):voiceMatches(text,q.answer,answerLang));}});
}draw();}
export async function fcAction(b,paint){const a=b.dataset.act.slice(4),key=b.dataset.id,{entries,sources}=records(),x=entries.find(v=>v.r.id===key);if(a==='week-nav'){weekOffset=key==='today'?0:weekOffset+(key==='prev'?-1:1);paint();return;}if(a==='week-day'){const pool=entries.filter(x=>(!filter||x.r.list===filter)&&x.r.weeklyStart&&((x.r.weeklyStart<=key&&dayNumber(key)-dayNumber(x.r.weeklyStart)<7)||x.r.weeklyActualStart===key||x.r.weeklyActualEnd===key));return modal(key+' · Öğrenme ajandası','<div class="list">'+(pool.map(x=>'<div class="item"><b>'+esc(x.data.word)+'</b><small> · Gün '+weeklyDay(x.r,key)+' · '+esc(weeklyNames[weeklyDay(x.r,key)-1]||'')+'</small><small style="display:block">'+esc(dateSummary(x.r))+'</small></div>').join('')||'<p>Bu gün için planlanmış kelime yok.</p>')+'</div>'+act('Kapat','finish'));}if(a==='weekly-game')return weeklyGame(selected(entries),paint,key==='memory'?'memory':'pairs');if(a==='weekly-plan')return weeklyPlan(entries.filter(x=>!filter||x.r.list===filter),paint);if(a==='list')return listForm(paint);if(a==='pick')return pick();if(a==='add'){const source=sources.get(key);if(source)return edit(source,null,paint);}if(a==='edit'&&x)return edit(sources.get(x.r.source),x.r,paint);if(a==='filter'){filter=key;stageFilter=null;paint();}if(a==='stage'){stageFilter=key==='all'?null:key==='mastered'?'mastered':Number(key);paint();}if(a==='due'){onlyDue=!onlyDue;paint();}if(a==='finish'){close();paint();}if(a==='search'){modal('Flashcard 2’de ara','<form id="fc2-search" class="form"><label>Kelime<input name="q" value="'+esc(search)+'"></label><button class="primary">Ara</button></form>');const f=document.querySelector('#fc2-search');f.onsubmit=e=>{e.preventDefault();search=f.elements.q.value.trim();close();paint();};}if(a==='history'&&x)return deepHistory(x,paint);if(a==='detail'&&x){const related=new Map([...sources.values()].map(c=>{const d=material({},c);return [norm(d.word),d];}));const qs=deepQuestions(x.data,related),p=deepProgress(qs,x.events);const byGroup=new Map();for(const q of qs){if(!byGroup.has(q.group))byGroup.set(q.group,[]);byGroup.get(q.group).push(q);}const breakdown='<h3>Bağlam ve beceri ilerlemesi</h3><div class="list">'+[...byGroup].map(([g,items])=>{const objective=items.filter(q=>q.kind!=='own'),done=objective.filter(q=>(p.map.get(q.key)?.streak||0)>=2).length;return '<div class="item"><b>'+esc(g)+'</b><p>'+done+'/'+objective.length+' kalıcı · '+items.filter(q=>p.ready.includes(q)).length+' hazır</p>'+meter(objective.length?done/objective.length*100:0,'#a78bfa')+'</div>';}).join('')+'</div>';modal(x.data.word,'<div class="bar"><i style="width:'+x.s.percent+'%"></i></div><p>'+x.s.percent+'% · '+esc(stages[x.s.stage])+'</p>'+breakdown+'<div class="list">'+Object.entries(modes).map(([m,t])=>{const es=x.events.filter(e=>e.mode===m&&typeof e.correct==='boolean');return '<div class="between item"><b>'+esc(t)+'</b><small>'+(available(x.data,m)?es.filter(e=>e.correct).length+'/'+es.length:'Eksik alan')+'</small></div>';}).join('')+'</div>');}if(a==='start'){const pool=selected(entries).filter(x=>stageFilter===null||(stageFilter==='mastered'?x.s.mastered:x.s.stage===stageFilter&&!x.s.mastered));if(b.dataset.mode==='auto')return studyPicker(pool,paint);return session(b.dataset.mode,pool,paint);}if(a==='one'&&x){if(!x.r.weeklyStart)return weeklyPlan([x],paint);session('auto',[x],paint);}}
