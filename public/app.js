import './pickers.js';
import {advancePeriod} from './calendar.js';
import {archive,sourceTree,readArchived} from './collection.js';
import {reader,workouts,program} from './activities.js';
import * as db from './data.js';
import {dateKey,timeKey,shift,checked,types,habitAmount,reviewDue,taskSrsChanges} from './model.js';
import {icon,esc,sections,btn,modal,close,toast} from './ui.js';
import {state,view,catalog} from './views.js';
import {editor,openFile} from './forms.js';
import {startStudy,cleanStudy,tone,personalListening} from './study.js';
import {fcAction} from './flashcard2.js';
const main=document.querySelector('main'),dialog=document.querySelector('dialog');
const groups=[['Plan',['today','agenda','habits','goals']],['Koleksiyon',['library','notes','cards','cards2']],['Gelişim',['logs','fitness','chart','garden']],['Tercihler',['settings']]];
const nav=(p,mobile=false)=>'<a href="#'+p+'" class="nav '+(state.page===p?'active':'')+'" '+(state.page===p?'aria-current="page"':'')+'>'+icon(p)+'<span>'+esc(mobile&&p==='habits'?'Rutinler':sections[p])+'</span></a>';
function paint(){
  document.title=sections[state.page]+' · Museslife';
  document.querySelector('#side').innerHTML=groups.map(([t,ps])=>'<div class="navgroup">'+t+'</div>'+ps.map(p=>nav(p)).join('')).join('');
  document.querySelector('#bottom').innerHTML=['today','agenda','habits','goals'].map(p=>nav(p,true)).join('')+'<button class="nav" data-act="more">'+icon('more')+'<span>Diğer</span></button>';
  document.querySelector('#section').textContent=sections[state.page];document.querySelector('#who').textContent=db.who()?'Profil '+db.who():'Bu cihaz';
  const disclosures=new Map([...main.querySelectorAll('details[data-ui-key]')].map(d=>[d.dataset.uiKey,d.open]));
  main.innerHTML=view();for(const d of main.querySelectorAll('details[data-ui-key]'))if(disclosures.has(d.dataset.uiKey))d.open=disclosures.get(d.dataset.uiKey);for(const img of main.querySelectorAll('img[data-file]'))db.fileUrl(img.dataset.file).then(url=>{if(url&&img.isConnected)img.src=url;}).catch(()=>{});
  updateClock();
}
const focusKey=()=> 'ml-focus-'+(db.who()||'device');
function applyProfile(){
  state.timer=Number(sessionStorage.getItem(focusKey())||0)||null;state.deck='';db.releaseUrls();paint();
}
function persistAgenda(){sessionStorage.setItem('ml-day',state.day);}
const savedDay=sessionStorage.getItem('ml-day');if(/^\d{4}-\d\d-\d\d$/.test(savedDay||''))state.day=savedDay;
window.addEventListener('pagehide',persistAgenda);
function navigate(){
  const hash=location.hash.slice(1),page=Object.hasOwn(sections,hash)?hash:'today';
  if(dialog.open)close();state.page=page;sessionStorage.setItem('ml-page',page);paint();window.scrollTo(0,0);
}
function profile(p='1',code=''){
  if(db.who()){modal('Oturum','<p class="subtitle">Profil '+esc(db.who())+' · Cloudflare eşitlemesi açık</p><div class="tools">'+btn('Şimdi eşitle','sync')+btn('Oturumu kapat','logout')+'</div>');return;}
  modal(code?'Profilini etkinleştir':'Oturum aç','<form id="auth" class="form"><label>Profil<select name="profile">'+['1','2','3'].map(n=>'<option '+(n===p?'selected':'')+' value="'+n+'">Profil '+n+'</option>').join('')+'</select></label><label>'+(code?'Yeni parolan':'Parola')+'<input name="password" type="password" autocomplete="'+(code?'new-password':'current-password')+'" required minlength="12" maxlength="200"></label><label class="fit"><input type="checkbox" id="showpass">Parolayı göster</label><small>'+(code?'Bu tek kullanımlık davet ile profil için bir parola belirle.':'İlk girişte profilinin özel davet bağlantısını kullan.')+'</small><p class="error" role="alert"></p><button class="primary">'+(code?'Profili etkinleştir':'Giriş yap')+'</button></form>');
  const f=document.querySelector('#auth');if(code)f.elements.profile.disabled=true;f.querySelector('#showpass').onchange=e=>f.elements.password.type=e.target.checked?'text':'password';
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{await db.login(f.elements.profile.value,f.elements.password.value,code);close();applyProfile();toast('Profil açıldı.');}catch(err){f.querySelector('.error').textContent=err.message;}finally{b.disabled=false;}};
}
async function toggle(id,day){
  const r=db.get(id);
  if(r.type==='task'){
    const records=[{...r,done:!r.done,doneDay:r.done?'':dateKey()}],source=r.sourceRef&&db.get(r.sourceRef);
    if(source){const units=new Set(source.completedUnits||[]);if(r.done)units.delete(r.unitRef);else units.add(r.unitRef);records.push({...source,completedUnits:[...units],position:units.size});}
    await db.change(records);
  }
  if(r.type==='habit'){const key='check_'+r.id+'_'+day;if(checked(db.all(),r,day))await db.change([],[key]);else await db.change([{id:key,type:'check',ref:r.id,date:day,amount:r.quantity||1}]);}
  tone();paint();
}
function updateClock(){if(!state.timer)return;const secs=Math.max(0,Math.ceil((state.timer-Date.now())/1000)),t=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');for(const x of document.querySelectorAll('#focus,#focus-count'))x.textContent=t;}
function focus(){
  modal('Odak zamanı','<div class="form">'+(state.timer?'<p class="display" style="font-size:3rem" id="focus-count"></p>':'<label>Süre (dakika)<input id="minutes" type="number" min="1" max="240" value="25"></label>')+'<div class="tools">'+(state.timer?btn('Süreyi kaydet','finish','check')+btn('Vazgeç','cancel-focus'):btn('Başlat','start','play','primary'))+'</div></div>');updateClock();
}
function syncTimerReset(){sessionStorage.removeItem(focusKey());sessionStorage.removeItem(focusKey()+'start');state.timer=null;}
function search(){
  modal('Ara','<input id="query" class="searchbox" autofocus placeholder="Görev, not, kitap veya kart ara"><div id="matches" class="list"></div>');
  const input=document.querySelector('#query');input.oninput=()=>{const q=input.value.trim().toLocaleLowerCase('tr');document.querySelector('#matches').innerHTML=q?db.all().filter(r=>r.title&&(r.title+' '+(r.body||'')).toLocaleLowerCase('tr').includes(q)).slice(0,60).map(r=>btn(r.title,'edit','','soft','data-id="'+esc(r.id)+'"')).join(''):'';};
}
function exportData(){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({format:'museslife-1',records:db.all()},null,2)],{type:'application/json'}));a.href=url;a.download='museslife-'+dateKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function importData(){
  modal('Yedeği içe aktar','<form class="form" id="importer"><label>Museslife JSON yedeği<input required name="file" type="file" accept=".json"></label><small>Yeni kayıtlar eklenir. Mevcut kayıtlar korunur.</small><p class="error"></p><button class="primary">İçe aktar</button></form>');
  const f=document.querySelector('#importer');f.onsubmit=async e=>{e.preventDefault();try{const {format,records}=JSON.parse(await f.elements.file.files[0].text());if(format!=='museslife-1'||!Array.isArray(records))throw Error('Museslife yedeği seç.');
    const fresh=records.filter(x=>x&&types.includes(x.type)&&typeof x.id==='string'&&/^[a-zA-Z0-9_-]{1,110}$/.test(x.id)&&!db.get(x.id)).map(({rev,...r})=>r);
    for(let i=0;i<fresh.length;i+=500)await db.change(fresh.slice(i,i+500));close();paint();toast(fresh.length+' kayıt eklendi.');}catch(err){f.querySelector('.error').textContent=err.message;}};
}
async function action(b){
  const a=b.dataset.act,r=db.get(b.dataset.id),p=b.dataset.page;
  if(a.startsWith('fc2-')){await fcAction(b,paint);return;}
  switch(a){
    case 'new':editor(b.dataset.type,{kind:b.dataset.kind},paint);break;
    case 'edit':if(r)editor(r.type,r,paint);break;
    case 'task-srs':if(r?.type==='task'&&!r.deleted){const parent=r.taskSrsParent?db.get(r.taskSrsParent):r;if(parent&&!parent.deleted)editor('task',{...parent,openTaskSrs:true},paint);else toast('Ana görev artık mevcut değil.');}break;
    case 'at':editor('task',{date:state.day,time:b.dataset.time},paint);break;
    case 'pin-at':editor('pin',{date:state.day,time:b.dataset.time||''},paint);break;
    case 'pin-task':if(r?.type==='task'&&!r.deleted)editor('pin',{ref:r.id,date:r.date,time:r.time||''},paint);break;
    case 'minus':case 'plus-habit':{
      const day=b.dataset.day,id='check_'+r.id+'_'+day,amount=Math.max(0,habitAmount(db.all(),r,day)+(a==='minus'?-1:1));
      if(amount)await db.change([{id,type:'check',ref:r.id,date:day,amount}]);else if(db.get(id)&&!db.get(id).deleted)await db.change([],[id]);tone();paint();break;
    }
    case 'toggle':await toggle(b.dataset.id,b.dataset.day);break;
    case 'goto':location.hash=p;break;
    case 'calendar-mode':state.calendarMode=b.dataset.mode;sessionStorage.setItem('ml-calendar',state.calendarMode);paint();break;
    case 'cal-day':case 'cal-month':state.day=b.dataset.day;state.calendarMode=a==='cal-day'?'day':'month';sessionStorage.setItem('ml-calendar',state.calendarMode);paint();break;
    case 'period-prev':case 'period-next':state.day=advancePeriod(state.day,state.calendarMode,a==='period-prev'?-1:1);paint();break;
    case 'day':state.day=b.dataset.day;paint();break;
    case 'now':state.day=dateKey();paint();break;
    case 'weekback':case 'weeknext':state.day=shift(state.day,a==='weeknext'?7:-7);paint();break;
    case 'close':close();break;
    case 'more':modal('Bölümler',groups.map(([name,items])=>'<section class="ml-menu-group"><div class="navgroup">'+esc(name)+'</div>'+items.map(x=>nav(x)).join('')+'</section>').join(''));break;
    case 'profile':profile();break;
    case 'sync':await db.load();close();paint();toast('Eşitlendi.');break;
    case 'logout':await db.logout();close();applyProfile();toast('Oturum kapatıldı.');break;
    case 'search':search();break;
    case 'focus':focus();break;
    case 'start':{const minutes=Number(document.querySelector('#minutes').value);if(!Number.isFinite(minutes)||minutes<1||minutes>240)throw Error('1–240 dakika seç.');const start=Date.now();state.timer=start+minutes*60000;sessionStorage.setItem(focusKey(),state.timer);sessionStorage.setItem(focusKey()+'start',start);close();paint();break;}
    case 'finish':{const start=Number(sessionStorage.getItem(focusKey()+'start')),mins=Math.max(0,Math.round((Math.min(Date.now(),state.timer)-start)/60000));if(mins)await db.change([{id:'focus_'+start,type:'log',title:'Odak oturumu',kind:'Odak',unit:'dk',amount:mins,date:dateKey(new Date(start)),time:timeKey(new Date(start))}]);syncTimerReset();close();paint();toast(mins+' dakika kaydedildi.');break;}
    case 'cancel-focus':syncTimerReset();close();paint();break;
    case 'archive':await archive(b.dataset.key,paint);break;
    case 'archive-read':await readArchived(r,paint);break;
    case 'branches':await sourceTree(r,paint);break;
    case 'pet':document.querySelector('#garden-pet').src='/api/collection/cat-'+b.dataset.key;tone();break;
    case 'program':await program(paint);break;
    case 'reader':reader(r,paint);break;
    case 'workouts':await workouts(paint);break;
    case 'openfile':await openFile(r);break;
    case 'deck':state.deck=b.dataset.deck;paint();break;
    case 'personal-listening':personalListening(paint);break;
    case 'study':if(b.dataset.mode==='Telaffuz'&&db.who()==='1'){(await import('./pron-studio.js')).openStudio(state.deck?'Flashcard · '+state.deck:'');break;}if(b.dataset.mode==='Eşleştirme'){(await import('./match.js')).matching(state.deck,paint);break;}startStudy(state.deck,b.dataset.mode,paint);break;
    case 'import':importData();break;case 'export':exportData();break;
    case 'update':{const reg=await navigator.serviceWorker?.getRegistration();if(reg){await reg.update();toast('Güncelleme denetlendi.');}else toast('Bu tarayıcıda çevrimdışı kurulum etkin değil.');break;}
  }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)action(b).catch(err=>toast(err.message));if(dialog.open&&e.target.closest('a.nav'))close();});
main.addEventListener('contextmenu',e=>{
  if(state.page!=='agenda'&&state.page!=='today')return;
  const entry=e.target.closest('[data-entry],.item');
  const id=entry?.dataset.entry||entry?.querySelector('[data-act="edit"]')?.dataset.id;
  const r=db.get(id);if(!r||r.deleted||r.type!=='task'){const slot=e.target.closest('.slot[data-time]');if(slot&&state.page==='agenda'){e.preventDefault();editor('pin',{date:state.day,time:slot.dataset.time},paint);}return;}
  e.preventDefault();
  modal(r.title,'<div class="form">'+btn('Görevi düzenle','edit','','soft','data-id="'+esc(r.id)+'"')+btn('Emoji, sticker veya GIF ekle','pin-task','spark','soft','data-id="'+esc(r.id)+'"')+btn('SRS · Aralıklı tekrar','task-srs','','primary','data-id="'+esc(r.id)+'"')+'</div>');
});
document.addEventListener('change',e=>{if(e.target.matches('[data-ui-deck]')){state.deck=e.target.value;paint();return;}if(e.target.matches('[data-ui-fc2-filter]')){fcAction({dataset:{act:'fc2-filter',id:e.target.value}},paint).catch(err=>toast(err.message));return;}if(e.target.id==='agenda-date'&&e.target.value){state.day=e.target.value;paint();}if(e.target.id==='theme'){document.body.dataset.theme=e.target.value;localStorage.setItem('ml-theme',e.target.value);}if(e.target.id==='sounds')localStorage.setItem('ml-sound',e.target.checked?'on':'off');});
dialog.addEventListener('close',()=>{cleanStudy();refreshSrsCount();});
function refreshSrsCount(){const el=document.querySelector('#srs-due-count');if(!el)return;const rows=db.all(),now=Date.now();el.textContent=String(rows.filter(c=>c.type==='card'&&(!state.deck||(c.deck||'Genel')===state.deck)&&reviewDue(rows,c,now)).length);}
setInterval(refreshSrsCount,5000);document.addEventListener('visibilitychange',refreshSrsCount);
let drag=null;
main.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.drag');if(!handle||e.button!==0)return;e.preventDefault();handle.setPointerCapture(e.pointerId);drag={id:handle.dataset.id,x:e.clientX,y:e.clientY,handle,pointer:e.pointerId};
});
function targetAt(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-dropday],.slot[data-time]');}
main.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5&&!drag.active)return;
  drag.active=true;drag.handle.closest('.planitem').classList.add('dragging');drag.target?.classList.remove('over');drag.target=targetAt(e);drag.target?.classList.add('over');
  if(e.clientY>innerHeight-90)window.scrollBy(0,18);else if(e.clientY<110)window.scrollBy(0,-18);
});
async function endDrag(e){
  if(!drag||drag.pointer!==e.pointerId)return;const info=drag;drag=null;info.target?.classList.remove('over');info.handle.closest('.planitem')?.classList.remove('dragging');
  if(e.type==='pointercancel'||!info.active)return;const t=targetAt(e);if(!t)return;
  const r=db.get(info.id);if(!r)return;
  const next=t.hasAttribute('data-dropday')?{...r,date:t.dataset.dropday}:{...r,date:state.day,time:t.dataset.time};
  const changes=taskSrsChanges(db.all(),r,next);
  await db.change(changes.values,changes.removes);paint();tone();toast('Ajanda güncellendi.');
}
for(const event of ['pointerup','pointercancel'])main.addEventListener(event,e=>endDrag(e).catch(err=>toast(err.message)));
document.querySelector('header [data-act=search]').innerHTML=icon('search');document.querySelector('header [data-act=profile]').innerHTML=icon('profile');
document.body.dataset.theme=localStorage.getItem('ml-theme')||'linen';
const invite=location.hash.match(/^#kur=([123])\.([a-f0-9]{48})$/);
if(invite)history.replaceState(null,'','#today');else if(!location.hash&&Object.hasOwn(sections,sessionStorage.getItem('ml-page')))history.replaceState(null,'','#'+sessionStorage.getItem('ml-page'));
try{await db.init();navigate();applyProfile();if(invite)profile(invite[1],invite[2]);}catch(err){main.textContent='Kayıtlar açılamadı. Bağlantını kontrol edip sayfayı yenile. '+err.message;}
window.addEventListener('hashchange',navigate);
setInterval(updateClock,1000);
let currentDay=dateKey();function midnightRefresh(){const now=dateKey();if(now===currentDay||dialog.open||drag)return;if(state.day===currentDay)state.day=now;currentDay=now;paint();}setInterval(midnightRefresh,1000);document.addEventListener('visibilitychange',midnightRefresh);dialog.addEventListener('close',midnightRefresh);
let syncing=false;
async function refresh(){if(!db.who()||dialog.open||drag||document.hidden||syncing)return;syncing=true;const p=db.who();try{await db.load(p);paint();}catch(e){if(e.status===401){localStorage.removeItem('museslife-cloud');await db.load(null);applyProfile();profile();toast('Oturum sona erdi. Tekrar giriş yap.');}}finally{syncing=false;}}
setInterval(refresh,30000);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
if('serviceWorker' in navigator){const had=navigator.serviceWorker.controller;let pending=false;const reload=()=>{if(pending&&!dialog.open&&!drag){sessionStorage.setItem('ml-page',state.page);location.reload();}};navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){pending=true;reload();}});dialog.addEventListener('close',reload);navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>{document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{});});}).catch(()=>{});}
