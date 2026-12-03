import {all,get,change,storeFile,dropFile,fileUrl} from './data.js';
import {dateKey,duration,shift,sleepEndDate,sleepDuration,sleepLabel} from './model.js';
import {state} from './views.js';
import {esc,btn,modal,close,toast,names} from './ui.js';
const field=(label,name,value='',type='text',extra='')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
const opts=(list,selected)=>list.map(([v,t])=>'<option value="'+esc(v)+'" '+(Array.isArray(selected)?(selected.includes(v)?'selected':''):v===selected?'selected':'')+'>'+esc(t)+'</option>').join('');
const select=(label,name,list,v,extra='')=>'<label>'+label+'<select name="'+name+'" '+extra+'>'+opts(list,v)+'</select></label>';
const area=(label,name,value,extra='')=>'<label>'+label+'<textarea name="'+name+'" '+extra+'>'+esc(value)+'</textarea></label>';
const kinds=['Ruh hali','Uyku','Odak','Yürüyüş','Su','Antrenman','Diğer'];
export function editor(type,initial={},onSave){
  const row={date:state.page==='agenda'?state.day:dateKey(),...initial},exists=!!get(row.id);
  let html=field(type==='card'?'Ön yüz':type==='pin'?'Ad (isteğe bağlı)':'Başlık','title',row.title||'', 'text',(type==='pin'?'':'required ')+'maxlength="500" autofocus');
  if(['task','habit','pin','goal','log'].includes(type))html+='<div class="cols">'+field(type==='goal'||type==='habit'?'Başlangıç':'Tarih','date',row.date,'date','required')+(['task','habit','pin','log'].includes(type)?field('Saat','time',row.time||'','time'):field('Bitiş','end',row.end||'','date'))+'</div>';
  if(type==='task')html+=field('Süre (dakika)','duration',row.duration||30,'number','min="1" max="1440" required')+area('Alt görevler (her satıra bir tane)','subs',(row.subs||[]).map(x=>x.title).join('\n'));
  if(type==='habit')html+='<label>Tekrar günleri</label><div class="fit">'+['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((s,i)=>{const d=(i+1)%7;return '<label><input name="days" type="checkbox" value="'+d+'" '+(!row.days?.length||row.days.includes(d)?'checked':'')+'>'+s+'</label>';}).join('')+'</div>';
  if(type==='habit')html+='<div class="cols">'+field('Günlük miktar','quantity',row.quantity||1,'number','min="1" step="1" max="10000" required')+field('Birim','unit',row.unit||'kez')+'</div>';
  if(type==='pin')html+=field('Emoji','emoji',row.emoji??'✦','text','maxlength="32"')+select('Göreve tuttur','ref',[['','Bağımsız süs'],...all().filter(x=>x.type==='task').map(x=>[x.id,x.title])],row.ref||'');
  if(['task','habit','source','book','log'].includes(type))html+=select('Bağlı hedef','goal',[['','Hedef seçmeden devam et'],...all().filter(x=>x.type==='goal').map(x=>[x.id,x.title])],row.goal||'');
  if(type==='goal'){
    html+='<div class="cols">'+field('Hedef miktarı','target',row.target||1,'number','min="1" step="any" required')+field('Birim','unit',row.unit||'adım')+'</div><div class="cols">'+field('Elle eklenen ilerleme','amount',row.amount||0,'number','min="0" step="any"')+field('Günlük miktar','pace',row.pace||'','number','min="0.01" step="any"')+'</div>'+btn('Bitişi hesapla','pace')+select('Bağlı kayıtlar (çoklu seçim)','links',all().filter(x=>['task','habit','book','source','log'].includes(x.type)).map(x=>[x.id,names[x.type]+' · '+x.title]),row.links||[],'multiple size="5"');
  }
  if(type==='source'||type==='book')html+='<div class="cols">'+field(type==='book'?'Toplam sayfa':'Toplam bölüm','target',row.target||'','number','min="1"')+field(type==='book'?'Okunan sayfa':'Biten bölüm','position',row.position||0,'number','min="0"')+'</div>';
  if(type==='log')html+=select('Kayıt türü','kind',kinds.map(v=>[v,v]),row.kind||'Ruh hali')+'<div class="cols">'+field('Miktar','amount',row.amount??'','number','min="0" step="any"')+field('Birim','unit',row.unit||'')+'</div>'+field('Bitiş saati (uyku / antrenman)','until',row.until||'','time')+'<div id="sleep-fields">'+field('Uyanış tarihi (boşsa otomatik)','untilDate',row.untilDate||'','date')+'<small id="sleep-preview" aria-live="polite"></small></div>';
  if(type==='card')html+=field('Liste','deck',row.deck||state.deck||'Genel','text','required maxlength="120"')+select('Ön yüzün dili','lang',[['en-US','İngilizce (ABD)'],['en-GB','İngilizce (BK)'],['tr-TR','Türkçe']],row.lang||'en-US');
  if(type==='note'||type==='source'||type==='book')html+=field('Klasör','category',row.category||'');
  if(type!=='pin')html+=area(type==='card'?'Arka yüz':'Notlar','body',row.body||'',type==='card'?'required maxlength="60000"':'maxlength="60000"');
  if(['pin','book','source','note','log'].includes(type))html+='<label>'+(type==='pin'?'Galeriden görsel veya GIF':'Dosya ekle')+'<input name="attachment" type="file" '+(type==='pin'?'accept="image/png,image/jpeg,image/gif,image/webp,image/avif"':'accept="image/*,audio/*,video/*,.pdf,.txt,.epub,.zip"')+'></label>'+(row.file?'<small>'+esc(row.file.name)+'</small>':'');
  if(type==='task'&&row.subs?.length)html+='<div class="fit">'+row.subs.map((x,i)=>'<label><input name="subDone" type="checkbox" value="'+i+'" '+(x.done?'checked':'')+'>'+esc(x.title)+'</label>').join('')+'</div>';
  modal((names[type]||'Kayıt')+(exists?' düzenle':' ekle'),'<form id="editor" class="form">'+html+'<p class="error" role="alert"></p><div class="between">'+(exists?btn('Sil','remove','','soft'):'<span></span>')+'<button class="primary" type="submit">Kaydet</button></div></form>');
  const form=document.querySelector('#editor');
  form.querySelectorAll('button[data-act]').forEach(b=>b.type='button');
  if(type==='log'){
    const fields=form.elements,extra=form.querySelector('#sleep-fields');
    const preview=()=>{
      const isSleep=fields.kind.value==='Uyku';extra.hidden=!isSleep;fields.untilDate.disabled=!isSleep;
      fields.time.required=isSleep;fields.until.required=isSleep;
      if(!isSleep)return;
      const record={date:fields.date.value,time:fields.time.value,until:fields.until.value,untilDate:fields.untilDate.value};
      const n=sleepDuration(record),end=sleepEndDate(record);
      form.querySelector('#sleep-preview').textContent=n?'Uyanış: '+end+' · '+sleepLabel(n):'Başlangıç ve uyanış tarih/saatini kontrol et.';
    };
    for(const key of ['kind','date','time','until','untilDate'])fields[key].addEventListener('input',preview);
    preview();
  }
  form.querySelector('[data-act="pace"]')?.addEventListener('click',()=>{
    const f=form.elements,pace=Number(f.pace.value);if(pace>0&&f.date.value)f.end.value=shift(f.date.value,Math.max(0,Math.ceil((Number(f.target.value)-Number(f.amount.value))/pace)-1));else toast('Başlangıç tarihi ve günlük miktar gir.');
  });
  form.querySelector('[data-act="remove"]')?.addEventListener('click',async e=>{
    const b=e.currentTarget;if(b.dataset.confirm!=='yes'){b.dataset.confirm='yes';b.textContent='Silmeyi onayla';return;}
    b.disabled=true;
    try{const linked=all().filter(x=>x.ref===row.id&&['check','review','pin'].includes(x.type));await change([], [row.id,...linked.map(x=>x.id)]);for(const x of [row,...linked])if(x.file)await dropFile(x.file.id).catch(()=>{});close();onSave();toast('Silindi.');}catch(err){b.disabled=false;form.querySelector('.error').textContent=err.message;}
  });
  form.onsubmit=async e=>{
    e.preventDefault();const submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;
    let uploaded;
    try{
      const data=new FormData(form),next={...row,type,id:row.id||crypto.randomUUID()};
      for(const key of ['title','date','end','time','body','emoji','ref','goal','category','unit','kind','until','untilDate','deck','lang'])if(data.has(key))next[key]=String(data.get(key)).trim();
      for(const key of ['target','position','pace','amount','duration','quantity'])if(data.has(key))next[key]=Number(data.get(key)||0);
      if(type!=='pin'&&!next.title)throw Error('Başlık gir.');
      if(type==='habit'){next.days=data.getAll('days').map(Number);if(!next.days.length)throw Error('En az bir tekrar günü seç.');}
      if(type==='task'){next.subs=String(data.get('subs')||'').split('\n').map(x=>x.trim()).filter(Boolean).map(t=>({title:t,done:data.getAll('subDone').some(i=>row.subs?.[Number(i)]?.title===t)}));}
      if(type==='goal'){next.links=data.getAll('links');if(next.end&&next.end<next.date)throw Error('Bitiş başlangıçtan önce olamaz.');}
      if(['book','source'].includes(type)&&next.target&&next.position>next.target)throw Error('İlerleme toplam miktarı aşamaz.');
      if(type==='log'&&next.kind==='Uyku'){
        const minutes=sleepDuration(next);if(!minutes)throw Error('Uyanış, uyku başlangıcından sonra olmalı. Tarih ve saatleri kontrol et.');
        next.untilDate=sleepEndDate(next);next.duration=minutes;next.amount=minutes;next.unit='dk';
      }else if(type==='log'){
        delete next.untilDate;
        if(next.until&&next.time&&next.kind==='Antrenman'){next.duration=duration(next.time,next.until);next.amount=next.duration;next.unit='dk';}
      }
      if(type==='log'&&next.kind==='Odak')next.unit='dk';
      const file=data.get('attachment');if(file?.size){uploaded=await storeFile(file);next.file=uploaded;}
      if(type==='pin'&&!next.emoji&&!next.file&&!next.title)throw Error('Bir emoji, görsel veya ad ekle.');
      await change([next]);if(uploaded&&row.file)await dropFile(row.file.id).catch(()=>{});
      close();onSave();toast('Kaydedildi.');
    }catch(err){if(uploaded)await dropFile(uploaded.id).catch(()=>{});form.querySelector('.error').textContent=err.message;}finally{submit.disabled=false;}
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
