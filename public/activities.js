import {all,get,change,request,who} from './data.js';
import {esc,btn,modal,toast,close} from './ui.js';
import {dateKey} from './model.js';
export async function workouts(paint){
 if(who()!=='1'){modal('Antrenman videoları','<p class="subtitle">Kişisel DVD arşivi ana profilde açılır. Diğer profiller kendi antrenman kayıtlarına video ekleyebilir.</p>');return;}
 const {videos}=await request('workouts');
 modal('Antrenman videoları','<div id="dvd" class="list">'+(videos.length?videos.map((v,i)=>btn(v.name,'dvd','','soft','data-n="'+i+'"')).join(''):'<p>Arşivde video yok.</p>')+'</div>');
 document.querySelector('#dvd').onclick=async e=>{const b=e.target.closest('[data-n]');if(!b)return;const video=videos[Number(b.dataset.n)];try{const {collection}=await import('./collection.js');const moves=await collection('moves');player(video,paint,moves);}catch{player(video,paint,{});}};
}
function player(v,paint,moves){
 const dvd=Number(v.name.match(/(?:dvd\s*[-_ ]*)?(\d{1,2})/i)?.[1]),options=(moves[String(dvd)]||[]).map(m=>'<option value="'+esc(m)+'"></option>').join('');
 modal(v.name,'<div class="ml-subnav">'+btn('‹ Video listesi','video-back')+'</div><video class="attachment training-video" controls playsinline preload="metadata" src="'+esc(v.url)+'"></video><form class="form" id="setform"><h3>Hareket kaydı</h3><label>Hareket<input required name="move" list="p90-moves" maxlength="180"><datalist id="p90-moves">'+options+'</datalist></label><div class="cols"><label>Tekrar<input type="number" name="reps" min="0" max="9999"></label><label>Ağırlık (kg)<input type="number" name="weight" min="0" max="999" step=".1"></label></div><label>Form notu<textarea name="note"></textarea></label><button class="primary">Seti kaydet</button><p class="error"></p></form><div id="sets" class="list"></div>');
 document.querySelector('[data-act=video-back]').onclick=()=>workouts(paint).catch(e=>toast(e.message));
 const vid=document.querySelector('.training-video'),f=document.querySelector('#setform'),sets=document.querySelector('#sets');
 const key='ml-video-'+who()+'-'+v.name;vid.onloadedmetadata=()=>{const n=Number(sessionStorage.getItem(key));if(n>0&&n<vid.duration)vid.currentTime=n;};vid.ontimeupdate=()=>sessionStorage.setItem(key,Math.floor(vid.currentTime));
 function show(){sets.innerHTML=all().filter(r=>r.type==='log'&&r.video===v.name&&r.date===dateKey()).map(r=>btn(r.title+' · '+r.reps+' tekrar','seek','','soft','data-sec="'+Number(r.seconds||0)+'"')).join('');}
 sets.onclick=e=>{const b=e.target.closest('[data-sec]');if(b)vid.currentTime=Number(b.dataset.sec);};show();
 f.onsubmit=async e=>{e.preventDefault();const submit=f.querySelector('button');submit.disabled=true;try{const d=new FormData(f);await change([{id:crypto.randomUUID(),type:'log',kind:'Antrenman',title:d.get('move'),date:dateKey(),time:new Date().toTimeString().slice(0,5),video:v.name,seconds:Math.floor(vid.currentTime),reps:Number(d.get('reps')),weight:Number(d.get('weight')),body:String(d.get('note')||''),amount:Number(d.get('reps')),unit:'tekrar'}]);f.reset();show();paint();toast('Hareket kaydedildi.');}catch(err){f.querySelector('.error').textContent=err.message;}finally{submit.disabled=false;}};
}
export function reader(row,paint,externalPages=null){
 const pages=externalPages||row.pages;let i=Math.min(pages.length-1,Math.max(0,row.bookmark||0));
 function draw(){
  const page=pages[i];modal(row.title,'<div class="reader"><small>'+esc(row.category||'Kitaplık')+'</small><h3>'+esc(page.title||'Bölüm '+(i+1))+'</h3><p>'+esc(page.text)+'</p></div><div class="between"><div class="tools">'+btn('Önceki','read-prev')+'<span>'+(i+1)+' / '+pages.length+'</span>'+btn('Sonraki','read-next')+'</div>'+btn('Okundu','read-done','check','primary')+'</div><label class="form">Sayfa notu<textarea id="page-note">'+esc(row.annotations?.[i]||'')+'</textarea></label>'+btn('Notu kaydet','read-note'));
  document.querySelector('[data-act=read-prev]').disabled=i===0;document.querySelector('[data-act=read-next]').disabled=i===pages.length-1;
  for(const b of document.querySelectorAll('#fields [data-act^="read-"]'))b.onclick=async()=>{b.disabled=true;try{
   const rowNow=get(row.id),note=document.querySelector('#page-note').value;
   const next={...rowNow,annotations:{...rowNow.annotations,[i]:note}};
   if(b.dataset.act==='read-done')next.position=Math.max(rowNow.position||0,i+1);
   i+=b.dataset.act==='read-next'?1:b.dataset.act==='read-prev'?-1:0;next.bookmark=i;await change([next]);row=get(row.id);paint();draw();if(b.dataset.act==='read-done')toast('Okuma ilerlemesi kaydedildi.');}catch(e){toast(e.message);b.disabled=false;}};
 }
 draw();
}
export async function program(paint){
 const {classicDay,shift}=await import('./model.js');
 const rootId='p90_classic_start',stored=get(rootId);
 if(!stored||stored.deleted){
  modal('P90X Classic','<form id="start90" class="form"><label>Tur başlangıcı<input type="date" name="date" required value="'+dateKey()+'"></label><button class="primary">90 günlük takvimi oluştur</button><p class="error"></p></form>');
  const f=document.querySelector('#start90');f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{
   const start=f.elements.date.value,items=[{id:rootId,type:'source',title:'P90X Classic',date:start,target:90,category:'Antrenman',position:0}];
   for(let n=1;n<=90;n++){const dvds=classicDay(n);items.push({id:'p90_day_'+n,type:'task',date:shift(start,n-1),title:'P90X '+n+'. gün · '+(dvds.length?'DVD '+dvds.join(' + '):'Dinlenme'),duration:dvds.length?60:15,sourceRef:rootId,unitRef:String(n),dvds,done:false});}
   await change(items);paint();await program(paint);
  }catch(err){f.querySelector('.error').textContent=err.message;}finally{b.disabled=false;}};return;
 }
 const days=all().filter(x=>x.type==='task'&&x.sourceRef===rootId).sort((a,b)=>Number(a.unitRef)-Number(b.unitRef));
 modal('P90X Classic','<p class="subtitle">'+days.filter(x=>x.done).length+' / '+days.length+' gün tamamlandı</p><div class="program">'+days.map(t=>'<button data-pday="'+esc(t.id)+'" class="'+(t.done?'finished':'')+'" title="'+esc(t.title)+'">'+esc(t.unitRef)+'</button>').join('')+'</div>');
 document.querySelector('.program').onclick=e=>{const b=e.target.closest('[data-pday]');if(!b)return;const t=get(b.dataset.pday);modal(t.title,'<div class="ml-subnav">'+btn('‹ 90 günlük plan','p90-back')+'</div><p class="subtitle">'+esc(t.date)+'</p><div class="tools">'+btn('Ajandada aç','p90-day','agenda')+(who()==='1'&&t.dvds?.length?btn('Video seç','workouts','play'):'')+'</div>');document.querySelector('[data-act=p90-back]').onclick=()=>program(paint).catch(e=>toast(e.message));document.querySelector('[data-act=p90-day]').onclick=()=>{import('./views.js').then(({state})=>{state.day=t.date;close();location.hash='agenda';paint();});};};
}
