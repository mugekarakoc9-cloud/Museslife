import {all,get,who,change} from './data.js';
import {btn,esc,modal,close,toast} from './ui.js';
import {dateKey} from './model.js';
import {editor} from './forms.js';
const collator=new Intl.Collator('tr',{sensitivity:'base',numeric:true});
export async function collection(key){
 if(who()!=='1')throw Error('Kişisel arşiv ana profile ait.');
 const res=await fetch('/api/collection/'+key,{cache:'no-store'});if(!res.ok)throw Error('Arşiv açılamadı. Bağlantını kontrol et.');return res.json();
}
function picker(title,rows,sub,onChoose,tools=''){
 let page=0;
 modal(title,'<div class="form"><input class="searchbox" id="archive-q" aria-label="Arşivde ara" placeholder="Başlık veya içerikte ara" autofocus>'+tools+'<div class="between"><small id="archive-count"></small><div class="tools">'+btn('Önceki','prev')+btn('Sonraki','next')+'</div></div><div id="archive-list" class="list"></div></div>');
 const host=document.querySelector('#fields'),q=host.querySelector('#archive-q');
 function render(){
  const filter=host.querySelector('#archive-filter')?.value||'',term=q.value.trim().toLocaleLowerCase('tr');
  const found=rows.filter(r=>(!filter||r.decks?.includes(filter))&&(!term||(r.title+' '+(r.body||'')+' '+sub(r)).toLocaleLowerCase('tr').includes(term)));
  page=Math.max(0,Math.min(page,Math.ceil(found.length/24)-1));host.querySelector('#archive-count').textContent=found.length+' kayıt'+(found.length?' · '+(page+1)+' / '+Math.ceil(found.length/24):'');
  host.querySelector('[data-act=prev]').disabled=!page;host.querySelector('[data-act=next]').disabled=(page+1)*24>=found.length;
  const visible=found.slice(page*24,page*24+24);host.querySelector('#archive-list').innerHTML=visible.map((r,i)=>'<button class="archive-item" data-k="'+i+'"><b>'+esc(r.title)+'</b><small>'+esc(sub(r))+'</small></button>').join('');
  host.querySelector('#archive-list').onclick=e=>{const b=e.target.closest('[data-k]');if(b)Promise.resolve(onChoose(visible[Number(b.dataset.k)])).catch(err=>toast(err.message));};
 }
 q.oninput=()=>{page=0;render();};if(host.querySelector('select'))host.querySelector('select').onchange=()=>{page=0;render();};
 for(const [act,dir] of [['prev',-1],['next',1]])host.querySelector('[data-act='+act+']').onclick=()=>{page+=dir;render();};render();
}
async function stable(prefix,key){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(key)));return prefix+Array.from(new Uint8Array(digest).slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function archive(kind,paint){
 let rows=await collection(kind);if(!Array.isArray(rows))throw Error('Arşiv açılamadı.');
 if(kind==='words'){
  const decks=[...new Set(rows.flatMap(r=>r.decks||[]))].sort(collator.compare);
  picker('Kelime arşivi',rows,r=>r.body||'',async r=>{
   const id=await stable('vocab_',r.key);
   editor('card',get(id)||{id,title:r.title,body:r.body,deck:r.decks?.[0]||'Arşiv',lang:'en-US'},paint);
  },'<label>Liste<select id="archive-filter"><option value="">Tüm listeler</option>'+decks.map(d=>'<option>'+esc(d)+'</option>').join('')+'</select></label>');return;
 }
 if(kind==='atlas'){
  picker('Pole hareket atlası',rows,r=>[r.level,r.mode].filter(Boolean).join(' · '),r=>{
   modal(r.title,'<div class="form"><p class="subtitle">'+esc(r.level)+' · '+esc(r.mode)+'</p>'+Object.entries(r.detail||{}).map(([k,v])=>'<div><b>'+esc(k)+'</b><p>'+esc(v)+'</p></div>').join('')+btn('Antrenmana kaydet','atlas-log','plus','primary')+'</div>');
   document.querySelector('[data-act=atlas-log]').onclick=()=>editor('log',{title:r.title,kind:'Antrenman',category:'Pole',date:dateKey()},paint);
  });return;
 }
 if(kind==='books'){
  picker('Okuma arşivi',rows,r=>(r.author||'')+' · '+r.pages+' sayfa',async r=>{
   const id='archive_book_'+r.id;
   if(!get(id)||get(id).deleted)await change([{id,type:'book',title:r.title,date:dateKey(),position:0,target:r.pages,archiveBook:r.id}]);
   paint();await readArchived(get(id),paint);
  });return;
 }
 picker('Kaynak arşivi',rows,r=>r.sections+' ana bölüm',async r=>{
  const id='archive_source_'+r.id;
  if(!get(id)||get(id).deleted)await change([{id,type:'source',title:r.title,date:dateKey(),position:0,archiveSource:r.id}]);
  paint();await sourceTree(get(id),paint);
 });
}
export async function readArchived(r,paint){
 const pages=await collection('book-'+r.archiveBook);
 const {reader}=await import('./activities.js');reader({...r,pages},paint,pages);
}
export async function sourceTree(r,paint){
 const nodes=await collection('source-'+r.archiveSource),flat=[];
 function tree(ns,depth=0){return ns.map((n,i)=>{const index=flat.push(n)-1,id=String(n.id||index),has=n.children?.length,done=r.completedUnits?.includes(id);
  const line='<div class="source-row"><button class="tick '+(done?'on':'')+'" data-complete="'+index+'" aria-pressed="'+!!done+'" aria-label="'+esc(n.title)+' tamamla">'+(done?'✓':'')+'</button><span>'+esc(has?'Ana bölüm':n.title)+'</span>'+btn('Planla','plan','','soft','data-unit="'+index+'"')+'</div>';
  return has?'<details '+(depth===0&&ns.length===1?'open':'')+'><summary>'+esc(n.title)+'</summary>'+line+tree(n.children,depth+1)+'</details>':line;}).join('');}
 modal(r.title,'<div id="source-tree" class="ml-source-tree">'+tree(nodes)+'</div>');const host=document.querySelector('#source-tree');
 host.onclick=async e=>{const b=e.target.closest('[data-complete],[data-unit]');if(!b)return;const n=flat[Number(b.dataset.complete??b.dataset.unit)],unit=String(n.id||flat.indexOf(n));try{
  if(b.dataset.unit!==undefined){const id=await stable('unit_task_',r.id+'/'+unit);editor('task',get(id)||{id,title:n.title,goal:r.goal,sourceRef:r.id,unitRef:unit,body:r.title,date:dateKey()},paint);return;}
  b.disabled=true;const current=get(r.id),units=new Set(current.completedUnits||[]);if(units.has(unit))units.delete(unit);else units.add(unit);
  const task=all().find(t=>t.type==='task'&&t.sourceRef===r.id&&t.unitRef===unit);
  const updated={...current,completedUnits:[...units],position:units.size,target:flat.length};
  await change([updated,...(task?[{...task,done:units.has(unit),doneDay:units.has(unit)?dateKey():''}]:[])]);r=get(r.id);paint();b.classList.toggle('on',units.has(unit));b.ariaPressed=String(units.has(unit));b.textContent=units.has(unit)?'✓':'';
 }catch(err){toast(err.message);}finally{b.disabled=false;}};
}
