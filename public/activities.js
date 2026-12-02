import {all,get,change,request,who} from './data.js';
import {esc,btn,modal,toast,close} from './ui.js';
import {dateKey} from './model.js';
export async function workouts(paint){
 if(who()!=='1'){modal('Antrenman videoları','<p class="subtitle">Kişisel DVD arşivi ana profilde açılır. Diğer profiller kendi antrenman kayıtlarına video ekleyebilir.</p>');return;}
 const {videos}=await request('workouts');
 modal('Antrenman videoları','<div id="dvd" class="list">'+(videos.length?videos.map((v,i)=>btn(v.name,'dvd','','soft','data-n="'+i+'"')).join(''):'<p>Arşivde video yok.</p>')+'</div>');
 document.querySelector('#dvd').onclick=e=>{const b=e.target.closest('[data-n]');if(b)player(videos[Number(b.dataset.n)],paint);};
}
function player(v,paint){
 modal(v.name,'<video class="attachment training-video" controls playsinline preload="metadata" src="'+esc(v.url)+'"></video><form class="form" id="setform"><h3>Hareket kaydı</h3><label>Hareket<input required name="move" maxlength="180"></label><div class="cols"><label>Tekrar<input type="number" name="reps" min="0" max="9999"></label><label>Ağırlık (kg)<input type="number" name="weight" min="0" max="999" step=".1"></label></div><label>Form notu<textarea name="note"></textarea></label><button class="primary">Seti kaydet</button><p class="error"></p></form><div id="sets" class="list"></div>');
 const vid=document.querySelector('.training-video'),f=document.querySelector('#setform'),sets=document.querySelector('#sets');
 const key='ml-video-'+who()+'-'+v.name;vid.onloadedmetadata=()=>{const n=Number(sessionStorage.getItem(key));if(n>0&&n<vid.duration)vid.currentTime=n;};vid.ontimeupdate=()=>sessionStorage.setItem(key,Math.floor(vid.currentTime));
 function show(){sets.innerHTML=all().filter(r=>r.type==='log'&&r.video===v.name&&r.date===dateKey()).map(r=>btn(r.title+' · '+r.reps+' tekrar','seek','','soft','data-sec="'+Number(r.seconds||0)+'"')).join('');}
 sets.onclick=e=>{const b=e.target.closest('[data-sec]');if(b)vid.currentTime=Number(b.dataset.sec);};show();
 f.onsubmit=async e=>{e.preventDefault();const submit=f.querySelector('button');submit.disabled=true;try{const d=new FormData(f);await change([{id:crypto.randomUUID(),type:'log',kind:'Antrenman',title:d.get('move'),date:dateKey(),time:new Date().toTimeString().slice(0,5),video:v.name,seconds:Math.floor(vid.currentTime),reps:Number(d.get('reps')),weight:Number(d.get('weight')),body:String(d.get('note')||''),amount:Number(d.get('reps')),unit:'tekrar'}]);f.reset();show();paint();toast('Hareket kaydedildi.');}catch(err){f.querySelector('.error').textContent=err.message;}finally{submit.disabled=false;}};
}
export function reader(row,paint){
 let i=Math.min(row.pages.length-1,Math.max(0,row.bookmark||0));
 function draw(){
  const page=row.pages[i];modal(row.title,'<div class="reader"><small>'+esc(row.category||'Kitaplık')+'</small><h3>'+esc(page.title||'Bölüm '+(i+1))+'</h3><p>'+esc(page.text)+'</p></div><div class="between"><div class="tools">'+btn('Önceki','read-prev')+'<span>'+(i+1)+' / '+row.pages.length+'</span>'+btn('Sonraki','read-next')+'</div>'+btn('Okundu','read-done','check','primary')+'</div><label class="form">Sayfa notu<textarea id="page-note">'+esc(row.annotations?.[i]||'')+'</textarea></label>'+btn('Notu kaydet','read-note'));
  document.querySelector('[data-act=read-prev]').disabled=i===0;document.querySelector('[data-act=read-next]').disabled=i===row.pages.length-1;
  for(const b of document.querySelectorAll('#fields [data-act^="read-"]'))b.onclick=async()=>{b.disabled=true;try{
   const rowNow=get(row.id),note=document.querySelector('#page-note').value;
   const next={...rowNow,annotations:{...rowNow.annotations,[i]:note}};
   if(b.dataset.act==='read-done')next.position=Math.max(rowNow.position||0,i+1);
   i+=b.dataset.act==='read-next'?1:b.dataset.act==='read-prev'?-1:0;next.bookmark=i;await change([next]);row=get(row.id);paint();draw();if(b.dataset.act==='read-done')toast('Okuma ilerlemesi kaydedildi.');}catch(e){toast(e.message);b.disabled=false;}};
 }
 draw();
}
