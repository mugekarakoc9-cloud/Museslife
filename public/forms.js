import {all,get,change,storeFile,dropFile,fileUrl} from './data.js';
import {mountMedia} from './media-picker.js';
import {dateKey,duration,shift,sleepEndDate,sleepDuration,sleepLabel,taskSrsLevels,taskSrsDates,taskSrsChanges} from './model.js';
import {state} from './views.js';
import {esc,btn,modal,close,toast,names} from './ui.js';
const field=(label,name,value='',type='text',extra='')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
const opts=(list,selected)=>list.map(([v,t])=>'<option value="'+esc(v)+'" '+(Array.isArray(selected)?(selected.includes(v)?'selected':''):v===selected?'selected':'')+'>'+esc(t)+'</option>').join('');
const select=(label,name,list,v,extra='')=>'<label>'+label+'<select name="'+name+'" '+extra+'>'+opts(list,v)+'</select></label>';
const area=(label,name,value,extra='')=>'<label>'+label+'<textarea name="'+name+'" '+extra+'>'+esc(value)+'</textarea></label>';
const kinds=['Ruh hali','Uyku','Odak','Yürüyüş','Su','Antrenman','Diğer'];
// Focus links are metadata on the existing log, never a new session.
function focusLinks(form,row){
  const f=form.elements,host=form.querySelector('#focus-links'),status=host.querySelector('small');
  const task=f.focusTask,sub=f.focusSub,source=f.focusSource,unit=f.focusUnit;
  const tasks=all().filter(x=>x.type==='task'),sources=all().filter(x=>x.type==='source'||x.type==='book');
  const fill=(el,rows,selected='',fallback='')=>{
    const list=[['','Bağlantı yok'],...rows];
    if(selected&&!list.some(([id])=>id===selected))list.push([selected,fallback||'Önceki bağlantı']);
    el.innerHTML=opts(list,selected);
  };
  fill(task,tasks.map(x=>[x.id,x.title]),row.focusTask||'',row.focusTaskTitle);
  fill(source,sources.map(x=>[x.id,x.title]),row.focusSource||'',row.focusSourceTitle);
  function taskSubs(selected=''){
    const t=tasks.find(x=>x.id===task.value);
    const rows=(t?.subs||[]).map((x,i)=>[String(x.id||('legacy:'+i+':'+x.title)),x.title]);
    if(selected&&/^\d+$/.test(selected)&&t?.subs?.[Number(selected)]?.title===row.focusSubTitle)selected=rows[Number(selected)][0];
    fill(sub,rows,selected,row.focusSubTitle);sub.disabled=!task.value;
  }
  let request=0;
  async function sourceUnits(selected=''){
    const seq=++request,s=sources.find(x=>x.id===source.value);
    const rows=new Map();
    const add=(id,title)=>rows.set(String(id),String(title));
    for(const t of tasks)if(s&&t.sourceRef===s.id&&t.unitRef!=null)add(t.unitRef,t.title);
    if(s?.pages?.length)s.pages.forEach((p,i)=>add(i+1,p.title||'Sayfa '+(i+1)));
    if(s?.archiveSource===undefined&&!rows.size&&s?.target>0)
      for(let i=1;i<=Math.min(2000,Number(s.target));i++)add(i,(s.type==='book'?'Sayfa ':'Bölüm ')+i);
    fill(unit,[...rows],selected,row.focusUnitTitle);unit.disabled=!source.value;
    status.textContent='';
    if(s?.archiveSource!==undefined){
      status.textContent='Kaynak bölümleri yükleniyor…';
      try{
        const {collection}=await import('./collection.js');
        const nodes=await collection('source-'+s.archiveSource);
        if(seq!==request)return;
        let i=0;
        function walk(ns,prefix=''){
          for(const n of ns){const index=i++,label=prefix?prefix+' › '+n.title:n.title;add(n.id||index,label);if(n.children?.length)walk(n.children,label);}
        }
        walk(nodes);fill(unit,[...rows],unit.value,row.focusUnitTitle);status.textContent='';
      }catch{if(seq===request)status.textContent='Arşiv açılamadı; mevcut bağlantılar ve planlanmış bölümler korunur.';}
    }
  }
  task.addEventListener('change',()=>taskSubs());
  source.addEventListener('change',()=>sourceUnits());
  f.kind.addEventListener('input',()=>{host.hidden=f.kind.value!=='Odak';});
  host.hidden=f.kind.value!=='Odak';taskSubs(row.focusSub||'');sourceUnits(row.focusUnit||'');
}
function saveFocusLinks(form,next){
  const f=form.elements;
  for(const key of ['focusTask','focusSub','focusSource','focusUnit']){
    const el=f[key],value=el.disabled?'':el.value;
    if(value){next[key]=value;next[key+'Title']=el.selectedOptions[0]?.textContent||'';}
    else{delete next[key];delete next[key+'Title'];}
  }
}
export function editor(type,initial={},onSave){
  const row={date:state.page==='agenda'?state.day:dateKey(),...initial},exists=!!get(row.id);
  if(type==='log'&&row.kind==='Uyku'&&!row.title)row.title='Uyku';
  let html=field(type==='card'?'Ön yüz':type==='pin'?'Ad (isteğe bağlı)':'Başlık','title',row.title||'', 'text',(type==='pin'?'':'required ')+'maxlength="500" autofocus');
  if(['task','habit','pin','goal','log'].includes(type))html+='<div class="cols">'+field(type==='goal'||type==='habit'?'Başlangıç':'Tarih','date',row.date,'date','required')+(['task','habit','pin','log'].includes(type)?field('Saat','time',row.time||'','time'):field('Bitiş','end',row.end||'','date'))+'</div>';
  if(type==='task')html+=field('Süre (dakika)','duration',row.duration||30,'number','min="1" max="1440" required')+'<details class="ml-disclosure" '+(row.subs?.length?'open':'')+'><summary>Alt görevler</summary>'+area('Her satıra bir görev','subs',(row.subs||[]).map(x=>x.title).join('\n'))+'</details>';
  if(type==='task'&&!row.taskSrsParent)html+='<details class="ml-disclosure" '+(row.taskSrsGrade||initial.openTaskSrs?'open':'')+'><summary>Aralıklı tekrar (SRS)</summary>'+select('Zorluk','taskSrsGrade',taskSrsLevels,String(row.taskSrsGrade||''))+'<small id="task-srs-preview" aria-live="polite"></small></details>';
  if(type==='task'&&row.taskSrsParent)html+='<small>↻ SRS tekrar görevi · Ana görevden bağımsız tamamlanır.</small>';
  if(type==='habit')html+='<label>Tekrar günleri</label><div class="fit">'+['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((s,i)=>{const d=(i+1)%7;return '<label><input name="days" type="checkbox" value="'+d+'" '+(!row.days?.length||row.days.includes(d)?'checked':'')+'>'+s+'</label>';}).join('')+'</div>';
  if(type==='habit')html+='<div class="cols">'+field('Günlük miktar','quantity',row.quantity||1,'number','min="1" step="1" max="10000" required')+field('Birim','unit',row.unit||'kez')+'</div>';
  if(type==='pin')html+='<div id="ml-media"></div>'+field('Özel emoji (isteğe bağlı)','emoji',row.emoji??'','text','maxlength="32"')+select('Göreve tuttur','ref',[['','Bağımsız süs'],...all().filter(x=>x.type==='task').map(x=>[x.id,x.date+' '+(x.time||'')+' · '+x.title])],row.ref||'');
  if(['task','habit','source','book','log'].includes(type))html+='<details class="ml-disclosure" '+(row.goal?'open':'')+'><summary>Hedef bağlantısı</summary>'+select('Bağlı hedef','goal',[['','Hedef seçmeden devam et'],...all().filter(x=>x.type==='goal').map(x=>[x.id,x.title])],row.goal||'')+'</details>';
  if(type==='goal'){
    html+='<div class="cols">'+field('Hedef miktarı','target',row.target||1,'number','min="1" step="any" required')+field('Birim','unit',row.unit||'adım')+'</div><div class="cols">'+field('Elle eklenen ilerleme','amount',row.amount||0,'number','min="0" step="any"')+field('Günlük miktar','pace',row.pace||'','number','min="0.01" step="any"')+'</div>'+btn('Bitişi hesapla','pace')+select('Bağlı kayıtlar (çoklu seçim)','links',all().filter(x=>['task','habit','book','source','log'].includes(x.type)).map(x=>[x.id,names[x.type]+' · '+x.title]),row.links||[],'multiple size="5"');
  }
  if(type==='source'||type==='book')html+='<div class="cols">'+field(type==='book'?'Toplam sayfa':'Toplam bölüm','target',row.target||'','number','min="1"')+field(type==='book'?'Okunan sayfa':'Biten bölüm','position',row.position||0,'number','min="0"')+'</div>';
  if(type==='log')html+=select('Kayıt türü','kind',kinds.map(v=>[v,v]),row.kind||'Ruh hali')+'<div class="cols">'+field('Miktar','amount',row.amount??'','number','min="0" step="any"')+field('Birim','unit',row.unit||'')+'</div>'+field('Bitiş saati (uyku / antrenman)','until',row.until||'','time')+'<div id="sleep-fields">'+field('Uyanış tarihi (otomatik, istersen değiştir)','untilDate',row.untilDate===sleepEndDate({...row,untilDate:''})?'':row.untilDate||'','date')+'<small id="sleep-preview" aria-live="polite"></small></div>';
  if(type==='log')html+='<details class="ml-disclosure" '+(row.focusTask||row.focusSource?'open':'')+'><summary>Pomodoro bağlantıları</summary><div id="focus-links" class="form">'+select('Görev','focusTask',[],'')+select('Görev alt bölümü','focusSub',[],'')+select('Kaynak / kitap','focusSource',[],'')+select('Kaynak alt bölümü','focusUnit',[],'')+'<small aria-live="polite"></small><p>Bağlantılar isteğe bağlıdır. Süre ve tamamlanma durumu değişmez.</p></div></details>';
  if(type==='card')html+=field('Liste','deck',row.deck||state.deck||'Genel','text','required maxlength="120"')+select('Ön yüzün dili','lang',[['en-US','İngilizce (ABD)'],['en-GB','İngilizce (BK)'],['tr-TR','Türkçe']],row.lang||'en-US');
  if(type==='note'||type==='source'||type==='book')html+=field('Klasör','category',row.category||'');
  if(type!=='pin')html+=area(type==='card'?'Arka yüz':'Notlar','body',row.body||'',type==='card'?'required maxlength="60000"':'maxlength="60000"');
  if(['pin','book','source','note','log'].includes(type))html+='<label>'+(type==='pin'?'Galeriden görsel veya GIF':'Dosya ekle')+'<input name="attachment" type="file" '+(type==='pin'?'accept="image/png,image/jpeg,image/gif,image/webp,image/avif"':'accept="image/*,audio/*,video/*,.pdf,.txt,.epub,.zip"')+'></label>'+(row.file?'<small>'+esc(row.file.name)+'</small>':'')+(type==='pin'&&row.mediaSource?.url?.startsWith('https://commons.wikimedia.org/')?'<small>Kaynak: <a target="_blank" rel="noopener noreferrer" href="'+esc(row.mediaSource.url)+'">'+esc(row.mediaSource.license||'Wikimedia Commons')+'</a> · '+esc(row.mediaSource.artist||'')+'</small>':'');
  if(type==='pin')html+='<label class="fit"><input type="checkbox" name="saveSticker"> Seçilen görseli Stickerlarım arşivine de kaydet</label>';
  if(type==='task'&&row.subs?.length)html+='<div class="fit">'+row.subs.map((x,i)=>'<label><input name="subDone" type="checkbox" value="'+i+'" '+(x.done?'checked':'')+'>'+esc(x.title)+'</label>').join('')+'</div>';
  modal((names[type]||'Kayıt')+(exists?' düzenle':' ekle'),'<form id="editor" class="form">'+html+'<p class="error" role="alert"></p><div class="ml-form-footer">'+(exists?btn('Sil','remove','','ml-danger'):'')+'<button class="primary" type="submit">Kaydet</button></div></form>');
  const form=document.querySelector('#editor');
  form.querySelectorAll('button[data-act]').forEach(b=>b.type='button');
  const media=type==='pin'?mountMedia(form,row):null;
  if(media){
    const f=form.elements;
    const target=()=>{const r=get(f.ref.value);if(r&&!r.deleted){f.date.value=r.date;f.time.value=r.time||'';f.date.disabled=true;f.time.disabled=true;}else{f.date.disabled=false;f.time.disabled=false;}};
    f.ref.addEventListener('change',target);target();
  }
  if(type==='task'&&!row.taskSrsParent){
    const f=form.elements,preview=form.querySelector('#task-srs-preview');
    const show=()=>{
      const dates=taskSrsDates({date:f.date.value,time:f.time.value,duration:Number(f.duration.value)},f.taskSrsGrade.value);
      preview.textContent=dates.length?'↻ '+dates.length+' tekrar · '+dates.map(x=>x.date+(x.time?' '+x.time:'')).join(' · ')+' | Tekrarlar 10 dk. Süre ve tarih düzenlenebilir.':'Tekrar planı oluşturulmayacak.';
    };
    for(const k of ['date','time','duration','taskSrsGrade'])f[k].addEventListener('input',show);
    show();
    if(initial.openTaskSrs){f.taskSrsGrade.focus();f.taskSrsGrade.scrollIntoView({block:'nearest'});}
  }
  if(type==='log'){
    const fields=form.elements,extra=form.querySelector('#sleep-fields');
    const label=(el,txt)=>{const label=el.closest('label');if(label?.firstChild?.nodeType===Node.TEXT_NODE)label.firstChild.textContent=txt;};
    const preview=()=>{
      const isSleep=fields.kind.value==='Uyku';extra.hidden=!isSleep;fields.untilDate.disabled=!isSleep;
      fields.time.required=isSleep;fields.until.required=isSleep;
      label(fields.date,isSleep?'Uyuduğun tarih':'Tarih');label(fields.time,isSleep?'Uyuduğun saat':'Saat');label(fields.until,isSleep?'Uyandığın saat':'Bitiş saati (antrenman)');
      for(const k of ['amount','unit']){fields[k].parentElement.hidden=isSleep;fields[k].disabled=isSleep;}
      if(!isSleep)return;
      if(!fields.title.value)fields.title.value='Uyku';
      const record={date:fields.date.value,time:fields.time.value,until:fields.until.value,untilDate:fields.untilDate.value};
      const n=sleepDuration(record),end=sleepEndDate(record);
      fields.untilDate.min=fields.date.value;fields.untilDate.placeholder=end||'';
      form.querySelector('#sleep-preview').textContent=n?'Uyanış: '+end+' · '+sleepLabel(n)+' · Gece 00:00 yeni günün başlangıcıdır.':'Başlangıç ve uyanış tarih/saatini kontrol et.';
    };
    for(const key of ['kind','date','time','until','untilDate'])fields[key].addEventListener('input',preview);
    preview();focusLinks(form,row);
  }
  form.querySelector('[data-act="pace"]')?.addEventListener('click',()=>{
    const f=form.elements,pace=Number(f.pace.value);if(pace>0&&f.date.value)f.end.value=shift(f.date.value,Math.max(0,Math.ceil((Number(f.target.value)-Number(f.amount.value))/pace)-1));else toast('Başlangıç tarihi ve günlük miktar gir.');
  });
  form.querySelector('[data-act="remove"]')?.addEventListener('click',async e=>{
    const b=e.currentTarget;if(b.dataset.confirm!=='yes'){b.dataset.confirm='yes';b.textContent='Silmeyi onayla';return;}
    b.disabled=true;
    try{const linked=all().filter(x=>(x.ref===row.id&&['check','review','pin'].includes(x.type))||(x.type==='task'&&x.taskSrsParent===row.id&&!x.done));await change([], [row.id,...linked.map(x=>x.id)]);for(const x of [row,...linked])if(x.file)await dropFile(x.file.id).catch(()=>{});close();onSave();toast('Silindi.');}catch(err){b.disabled=false;form.querySelector('.error').textContent=err.message;}
  });
  form.onsubmit=async e=>{
    e.preventDefault();const submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;
    let uploaded,archiveFile,saved=false;
    try{
      const data=new FormData(form),next={...row,type,id:row.id||crypto.randomUUID()};
      for(const key of ['title','date','end','time','body','emoji','ref','goal','category','unit','kind','until','untilDate','deck','lang'])if(data.has(key))next[key]=String(data.get(key)).trim();
      for(const key of ['target','position','pace','amount','duration','quantity'])if(data.has(key))next[key]=Number(data.get(key)||0);
      if(type!=='pin'&&!next.title)throw Error('Başlık gir.');
      if(type==='habit'){next.days=data.getAll('days').map(Number);if(!next.days.length)throw Error('En az bir tekrar günü seç.');}
      if(type==='task'){const used=new Set(),done=new Set(data.getAll('subDone').map(Number));next.subs=String(data.get('subs')||'').split('\n').map(x=>x.trim()).filter(Boolean).map(t=>{const i=(row.subs||[]).findIndex((s,j)=>s.title===t&&!used.has(j));if(i>=0)used.add(i);return {id:i>=0?(row.subs[i].id||('legacy:'+i+':'+t)):crypto.randomUUID(),title:t,done:done.has(i)};});}
      if(type==='goal'){next.links=data.getAll('links');if(next.end&&next.end<next.date)throw Error('Bitiş başlangıçtan önce olamaz.');}
      if(['book','source'].includes(type)&&next.target&&next.position>next.target)throw Error('İlerleme toplam miktarı aşamaz.');
      if(type==='log'&&next.kind==='Uyku'){
        const minutes=sleepDuration(next);if(!minutes)throw Error('Uyanış, uyku başlangıcından sonra olmalı. Tarih ve saatleri kontrol et.');
        next.untilDate=sleepEndDate(next);next.duration=minutes;next.amount=minutes;next.unit='dk';
      }else if(type==='log'){
        delete next.untilDate;
        if(next.until&&next.time&&next.kind==='Antrenman'){next.duration=duration(next.time,next.until);next.amount=next.duration;next.unit='dk';}
      }
      if(type==='log'&&next.kind==='Odak'){next.unit='dk';saveFocusLinks(form,next);}
      const picked=media?.selection;
      if(type==='pin'&&next.ref){const target=get(next.ref);if(!target||target.deleted||target.type!=='task')throw Error('Bağlı görev artık mevcut değil.');next.date=target.date;next.time=target.time||'';}
      if(picked){if(picked.emoji||picked.clear){delete next.file;delete next.mediaSource;delete next.mediaQuery;}else{next.emoji='';next.mediaQuery=picked.query||'';if(picked.source)next.mediaSource={url:picked.source,license:picked.license,artist:picked.artist};else delete next.mediaSource;}}
      const file=picked?await media.selectedFile():data.get('attachment');if(file?.size){uploaded=await storeFile(file);next.file=uploaded;}
      let archiveRecord;
      if(type==='pin'&&file?.size&&data.has('saveSticker')&&!picked?.personal){archiveFile=await storeFile(file);archiveRecord={id:crypto.randomUUID(),type:'asset',title:next.title||picked?.title||file.name,category:'Stickerlarım',date:next.date,file:archiveFile,mediaQuery:next.mediaQuery||'',...(next.mediaSource?{mediaSource:next.mediaSource}:{})};}
      if(type==='pin'&&!next.emoji&&!next.file&&!next.title)throw Error('Bir emoji, görsel veya ad ekle.');
      delete next.openTaskSrs;
      if(type==='task'&&!next.taskSrsParent)next.taskSrsGrade=Number(data.get('taskSrsGrade')||0);
      const changes=type==='task'?taskSrsChanges(all(),exists?row:null,next):{values:[next],removes:[]};
      if(archiveRecord)changes.values.push(archiveRecord);await change(changes.values,changes.removes);saved=true;if(row.file&&(uploaded||!next.file))await dropFile(row.file.id).catch(()=>{});
      close();onSave();toast('Kaydedildi.');
    }catch(err){if(!saved){if(uploaded)await dropFile(uploaded.id).catch(()=>{});if(archiveFile)await dropFile(archiveFile.id).catch(()=>{});}form.querySelector('.error').textContent=err.message;}finally{submit.disabled=false;}
  };
}
export async function openFile(row){
  const f=row.file,url=await fileUrl(f.id);if(!url)throw Error('Bu dosya bu cihazda bulunamadı.');
  const u=esc(url),mime=f.mime||'';let html='';
  if(/^image\/(png|jpeg|gif|webp|avif)$/.test(mime))html='<img class="attachment" src="'+u+'" alt="'+esc(f.name)+'">';
  if(mime.startsWith('audio/'))html='<audio class="attachment" controls src="'+u+'"></audio>';
  if(mime.startsWith('video/'))html='<video class="attachment" controls playsinline src="'+u+'"></video>';
  if(mime==='application/pdf')html='<iframe class="pdfview" title="PDF" src="'+u+'"></iframe>';
  if(mime==='text/plain')html='<pre style="white-space:pre-wrap">'+esc((await (await fetch(url)).text()).slice(0,500000))+'</pre>';
  modal(row.title,html+'<a class="soft" download="'+esc(f.name)+'" href="'+u+'">Dosyayı indir</a>');
}
