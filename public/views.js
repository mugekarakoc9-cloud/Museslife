import {miniMic} from './azure-speech.js';
import {confusionPairs,soundStats,contrastLabel} from './listening.js';
import {modes,overview} from './calendar.js';
import {all,get,who} from './data.js';
import {dateKey,week,shift,due,checked,progress,dayStats,timeMin,clock,reviewState,reviewDue,sleepSlice,sleepDuration,sleepDayMinutes,sleepLabel,habitAmount,agendaHours,sleepWeek} from './model.js';
import {esc,icon,btn,ib,add,pretty,empty,names,sections} from './ui.js';
import {fcView} from './flashcard2.js';
export const state={page:'today',day:dateKey(),query:'',deck:'',timer:null,calendarMode:sessionStorage.getItem('ml-calendar')||'day'};
const archiveBtn=(label,key)=>who()==='1'?btn(label,'archive','folder','soft','data-key="'+key+'"'):'';
const attr=r=>'data-id="'+esc(r.id)+'"';
const title=(name,action='',sub='')=>'<div class="title between"><div><h1>'+esc(name)+'</h1>'+(sub?'<p class="subtitle">'+esc(sub)+'</p>':'')+'</div><div class="tools">'+action+'</div></div>';
const panel=(name,body,action='')=>'<section class="panel"><div class="between"><h2>'+name+'</h2>'+action+'</div>'+body+'</section>';
const present=r=>r.type==='habit'?'Alışkanlık':r.time||'Saati serbest';
function tick(r,d){return '<button data-act="toggle" '+attr(r)+' data-day="'+d+'" class="tick '+(checked(all(),r,d)?'on':'')+'" aria-label="'+esc(r.title)+' tamamlanma durumunu değiştir" aria-pressed="'+checked(all(),r,d)+'">'+(checked(all(),r,d)?icon('check',16):'')+'</button>';}
function counter(r,d){
 if(r.type!=='habit'||!(r.quantity>1))return '';
 return '<div class="tools count"><button data-act="minus" '+attr(r)+' data-day="'+d+'" aria-label="Azalt">−</button><small>'+habitAmount(all(),r,d)+' / '+r.quantity+' '+esc(r.unit||'kez')+'</small><button data-act="plus-habit" '+attr(r)+' data-day="'+d+'" aria-label="Artır">+</button></div>';
}
const srsButton=r=>r.type==='task'&&!r.taskSrsParent?'<button class="soft" data-act="task-srs" '+attr(r)+' aria-label="Aralıklı tekrar ayarları" title="Aralıklı tekrar">'+(r.taskSrsGrade?'↻ '+r.taskSrsGrade:'↻ SRS')+'</button>':'';
function list(rows,d){return rows.length?'<div class="list">'+rows.map(r=>'<div class="item">'+tick(r,d)+'<div class="copy"><button data-act="edit" '+attr(r)+' class="'+(checked(all(),r,d)?'done':'')+'">'+esc(r.title)+'</button><small>'+esc(present(r))+(get(r.goal)?.title?' · '+esc(get(r.goal).title):'')+'</small></div>'+counter(r,d)+srsButton(r)+'</div>').join('')+'</div>':empty('Planında boş yer var.','İlk görevini ekleyebilir veya ajandadan bir saat seçebilirsin.');}
const dayTasks=d=>all().filter(r=>['task','habit'].includes(r.type)&&due(r,d)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
const metric=(name,n,ico,i)=>'<div class="metric"><span class="token c'+i+'">'+icon(ico)+'</span><div><small>'+esc(name)+'</small><b>'+esc(n)+'</b></div></div>';
function chart(day){
  const series=Array.from({length:7},(_,i)=>{const date=shift(day,i-6);return {date,...dayStats(all(),date)};});
  const max=Math.max(1,...series.map(s=>s.planned));
  return '<div class="chart" aria-label="Son yedi günün tamamlanan ve planlanan görevleri">'+series.map(s=>'<div class="barcol"><small>'+s.done+'/'+s.planned+'</small><i style="height:'+Math.max(2,Math.round(s.done/max*91))+'px"></i><small>'+pretty(s.date,{weekday:'short'})+'</small></div>').join('')+'</div>';
}
function sleepChart(day){const series=sleepWeek(all(),day);return '<div class="chart" aria-label="Son yedi günün gerçek uyku süreleri">'+series.map(s=>'<div class="barcol"><small>'+sleepLabel(s.minutes)+'</small><i style="background:#9672db;height:'+Math.round(s.minutes/1440*120)+'px"></i><small>'+pretty(s.date,{weekday:'short'})+'</small></div>').join('')+'</div>';}
function sleepDayChart(day){const n=sleepDayMinutes(all(),day);return '<div class="bar" aria-label="24 saat içinde kayıtlı uyku"><i style="background:#9672db;width:'+(n/1440*100)+'%"></i></div><div class="between"><small>Uyku: '+sleepLabel(n)+'</small><small>Kalan: '+sleepLabel(1440-n)+'</small></div>';}
function goals(rows){return rows.length?'<div class="list">'+rows.map(r=>{const value=progress(all(),r);return '<div class="tile"><div class="between"><button data-act="edit" '+attr(r)+'><b>'+esc(r.title)+'</b></button><small>'+value+' / '+Number(r.target||1)+' '+esc(r.unit)+'</small></div><div class="bar"><i style="width:'+Math.min(100,value*100/(r.target||1))+'%"></i></div>'+(r.end?'<small>'+esc(pretty(r.end,{day:'numeric',month:'long'}))+' tarihine kadar</small>':'')+'</div>';}).join('')+'</div>':empty('Henüz hedef yok.','Bir hedef oluşturup görevlerini, kaynaklarını ve alışkanlıklarını ona bağla.');}
function today(){
  const d=dateKey(),s=dayStats(all(),d),rows=dayTasks(d),next=rows.find(r=>!checked(all(),r,d));
  return '<section class="hero"><div class="copy"><div class="eyebrow">'+esc(pretty(d,{weekday:'long'}))+'</div><h1>Bugün</h1><p class="subtitle">'+esc(pretty(d,{day:'numeric',month:'long',year:'numeric'}))+'</p></div><div class="hero-art" aria-hidden="true">'+Array.from({length:6},(_,i)=>'<i style="--n:'+i+'"></i>').join('')+'</div></section><div class="metrics">'+metric('Tamamlanan',s.done+' / '+s.planned,'check',0)+metric('Odak süresi',s.focus+' dk','clock',1)+metric('Alışkanlık',rows.filter(r=>r.type==='habit').length,'habits',2)+metric('Uyku',sleepLabel(sleepDayMinutes(all(),d)),'clock',1)+'</div>'+panel('24 saat · Uyku',sleepDayChart(d),btn('Uyku kaydet','new','clock','soft','data-type="log" data-kind="Uyku"'))+'<div class="two">'+panel('Günün planı',list(rows,d),add('task','Görev ekle'))+panel('Odak zamanı',(next?'<p class="subtitle">Sıradaki görev</p><h3>'+esc(next.title)+'</h3>':'')+'<p id="focus" class="display" style="font-size:2.4rem;margin:12px 0">25:00</p><div class="tools">'+btn(state.timer?'Odak oturumu':'Odaklan','focus','clock')+btn('Ajandayı aç','goto','agenda','soft','data-page="agenda"')+'</div>')+'</div>';
}
function pinBits(r){return '<span class="emoji">'+esc(r.emoji||'')+'</span>'+(r.file?'<img data-file="'+esc(r.file.id)+'" alt="Ajanda görseli">':'');}
function focusCaption(r){
  if(r.type!=='log'||r.kind!=='Odak')return '';
  const task=get(r.focusTask),source=get(r.focusSource);
  const t=[task&&!task.deleted?task.title:r.focusTaskTitle,r.focusSubTitle].filter(Boolean).join(' › ');
  const s=[source&&!source.deleted?source.title:r.focusSourceTitle,r.focusUnitTitle].filter(Boolean).join(' › ');
  return '<small style="display:block">'+esc([t,s].filter(Boolean).join(' · ')||'Görev / kaynak bağla')+'</small>';
}
function entry(r,d){
  const decorations=all().filter(x=>x.type==='pin'&&x.ref===r.id);
  return '<div class="planitem" data-entry="'+esc(r.id)+'">'+(['task','pin'].includes(r.type)?ib('Taşımak için sürükle','drag','drag',attr(r)).replace('class="icon"','class="icon drag"'):'')+(r.type==='task'||r.type==='habit'?tick(r,d):'')+(r.type==='pin'?pinBits(r):'')+'<button class="titlebtn" data-act="edit" '+attr(r)+'><strong>'+esc(r.title||names[r.type]||r.kind)+'</strong> <small>'+esc(r.time||'')+(r.duration?' · '+r.duration+' dk':r.type==='log'&&r.kind==='Odak'?' · '+Number(r.amount||0)+' dk':'')+'</small>'+focusCaption(r)+'</button>'+srsButton(r)+decorations.map(p=>'<button data-act="edit" '+attr(p)+' aria-label="Görev süsünü düzenle">'+pinBits(p)+'</button>').join('')+'</div>';
}
function agenda(){
  const d=state.day,rows=all().flatMap(r=>{const sleep=sleepSlice(r,d);if(sleep)return [{...r,...sleep,title:'☾ '+r.title}];if(r.type==='log'&&r.kind==='Uyku')return [];return due(r,d)&&(['task','habit'].includes(r.type)||r.type==='pin'&&!r.ref||r.type==='log'&&r.time)?[r]:[];});
  const head=title('Ajanda',btn('Uyku kaydet','new','clock','soft','data-type="log" data-kind="Uyku"')+add('task','Görev')+add('pin','Süs ekle'),pretty(d))+modes(state.calendarMode);
  if(state.calendarMode!=='day')return head+overview(d,state.calendarMode,all());
  const untimed=rows.filter(r=>!r.time);
  const sleepRows=rows.filter(r=>r.type==='log'&&r.kind==='Uyku');
  const overlaps=(r,h)=>timeMin(r.time)<(h+1)*60&&timeMin(r.time)+r.duration>h*60;
  const hours=agendaHours();
  const sleepBlock=(r,h)=>{
    const start=Math.max(timeMin(r.time),h*60),end=Math.min(timeMin(r.time)+r.duration,(h+1)*60);
    const label=clock(start)+'–'+(end===1440?'24:00':clock(end));
    return '<button data-act="edit" '+attr(r)+' style="display:block;text-align:left;width:100%;background:#9672db33;border-left:4px solid #9672db;border-radius:6px;padding:8px;margin:2px 0"><strong>☾ Uyku</strong> · '+label+'</button>';
  };
  return head+'<div class="between"><div class="tools">'+ib('Önceki hafta','weekback','left')+btn('Bugüne dön','now')+ib('Sonraki hafta','weeknext','right')+'</div><input aria-label="Ajanda tarihi" type="date" id="agenda-date" value="'+d+'"></div><div class="week">'+week(d).map(k=>'<button data-act="day" data-day="'+k+'" data-dropday="'+k+'" class="'+(d===k?'active':'')+'">'+pretty(k,{weekday:'short'})+'<b>'+Number(k.slice(-2))+'</b></button>').join('')+'</div><div class="between"><h2>Gün akışı · Uyku: '+sleepLabel(sleepDayMinutes(all(),d))+'</h2>'+'<small>00:00–23:59</small>'+'</div><div class="timeline" style="margin-top:12px">'+hours.map(h=>{const t=clock(h*60);return '<div class="slot" data-time="'+t+'"><button class="slottime" data-act="at" data-time="'+t+'">'+t+'</button><div class="slotbody">'+sleepRows.filter(r=>overlaps(r,h)).map(r=>sleepBlock(r,h)).join('')+rows.filter(r=>r.kind!=='Uyku'&&r.time&&Math.floor(timeMin(r.time)/60)===h).sort((a,b)=>a.time.localeCompare(b.time)).map(r=>entry(r,d)).join('')+'</div></div>';}).join('')+'<div class="slot" data-time=""><button class="slottime" data-act="at" data-time="">Serbest</button><div class="slotbody">'+untimed.map(r=>entry(r,d)).join('')+'</div></div></div>';
}
function card(r){
  const review=r.type==='card'?reviewState(all(),r):null;
  const status=review?(review.reviewed?'Çalışılmış'+(review.grade===1?' · Çok zor':review.grade===3?' · Çok kolay':review.grade===2?' · İyi':''):'Yeni'):'';
  const info=[r.deck,r.category,r.kind,status,r.type==='log'&&r.date,r.type==='log'&&r.kind==='Uyku'?sleepLabel(sleepDuration(r)):r.type==='log'&&r.amount?String(r.amount)+' '+(r.unit||''):'',r.target&&(r.type==='source'||r.type==='book')?(r.position||0)+' / '+r.target+' '+(r.type==='book'?'sayfa':'bölüm'):''].filter(Boolean).map(esc).join(' · ');
  return '<article class="tile"><small>'+esc(names[r.type])+(info?' · '+info:'')+'</small><h3>'+esc(r.title)+(r.type==='card'?miniMic(r):'')+'</h3>'+(r.body?'<p>'+esc(r.body.slice(0,150))+'</p>':'')+'<div class="tools">'+btn('Düzenle','edit','','soft',attr(r))+(r.type==='card'?btn('Flashcard 2’ye al','fc2-add','','soft',attr(r)):'')+(r.archiveSource!==undefined?btn('Bölümler','branches','folder','soft',attr(r)):'')+(r.archiveBook!==undefined?btn('Oku','archive-read','library','soft',attr(r)):'')+(r.pages?.length?btn('Oku','reader','library','soft',attr(r)):'')+(r.file?btn('Aç','openfile','folder','soft',attr(r)):'')+'</div></article>';
}
export function catalog(items,blank='Henüz kayıt yok.'){return items.length?'<div class="grid">'+items.map(card).join('')+'</div>':empty(blank,'İlk kaydı üstteki ekleme düğmesinden oluşturabilirsin.');}
export function view(){
  const r=all(),p=state.page,d=dateKey();
  if(p==='today')return today();
  if(p==='agenda')return agenda();
  if(p==='habits')return title(sections[p],add('habit'))+panel('Bugünkü alışkanlıklar',list(dayTasks(d).filter(x=>x.type==='habit'),d))+'<h2 style="margin:24px 0 12px">Tüm alışkanlıklar</h2>'+catalog(r.filter(x=>x.type==='habit'));
  if(p==='goals')return title(sections[p],add('goal'))+goals(r.filter(x=>x.type==='goal'));
  if(p==='library')return title(sections[p],archiveBtn('Okuma arşivi','books')+archiveBtn('Kaynak arşivi','sources')+add('book')+add('source'))+catalog(r.filter(x=>['book','source'].includes(x.type)));
  if(p==='notes')return title(sections[p],add('note'))+catalog(r.filter(x=>x.type==='note'));
  if(p==='logs'||p==='fitness')return title(sections[p],(p==='fitness'?btn('90 günlük plan','program','agenda')+archiveBtn('Pole atlası','atlas'):'')+(p==='fitness'&&who()==='1'?btn('P90X videoları','workouts','play'):'')+btn(p==='fitness'?'Antrenman kaydet':'Kayıt ekle','new','plus','primary','data-type="log" '+(p==='fitness'?'data-kind="Antrenman"':'')))+catalog(r.filter(x=>x.type==='log'&&(p!=='fitness'||x.kind==='Antrenman')).sort((a,b)=>b.date.localeCompare(a.date)));
  if(p==='cards2')return fcView();
  if(p==='cards'){
    const personal=confusionPairs(r),sounds=soundStats(r);
    const personalPanel=panel('Benzer sesler · Kişisel listem','<p class="subtitle">Dinlemede karıştırdığın kelimeler otomatik birikir. Ses farkları Amerikan İngilizcesi sözlüğüne göre olası farklardır; kesin işitme ölçümü değildir.</p>'+btn('Sesleri ayırt et','personal-listening','sound','soft')+(sounds.length?'<h3>En sık karışan sesler</h3><div class="list">'+sounds.map(([s,n])=>'<p>'+esc(s)+' · '+n+' hata</p>').join('')+'</div>':'')+(personal.length?'<h3>Karıştırdığım kelimeler</h3><div class="list">'+personal.map(p=>'<div class="panel"><b>'+esc(p.expected)+' → '+esc(p.answer)+'</b><p class="subtitle">'+esc(contrastLabel(p))+' · '+p.count+' hata'+(p.attempts?' · Ayırt etme: '+p.correct+'/'+p.attempts:'')+'</p>'+((p.expectedIPA&&p.answerIPA)?'<small>/'+esc(p.expectedIPA)+'/ · /'+esc(p.answerIPA)+'/</small>':'')+'</div>').join('')+'</div>':empty('Henüz karıştırılan kelime yok.','Dinleme sırasında yanlış bir İngilizce kelime yazınca burada görünecek.')));

    const cards=r.filter(x=>x.type==='card'),decks=[...new Set(cards.map(x=>x.deck||'Genel'))];
    const selection=cards.filter(x=>!state.deck||(x.deck||'Genel')===state.deck);
    if(state.deck==='__personal-listening')return title('Benzer sesler · Kişisel listem',btn('Tüm listelere dön','deck','','soft','data-deck=""'))+personalPanel;
    return title(sections[p],archiveBtn('Kelime arşivi','words')+add('card'))+'<div class="tools" style="margin-bottom:16px">'+['',...decks,'__personal-listening'].map(v=>btn(v==='__personal-listening'?'Karıştırdığım Sesler ('+personal.length+')':v||'Tüm listeler','deck','','chip '+(state.deck===v?'on':''),'data-deck="'+esc(v)+'"')).join('')+'</div>'+panel('Çalışma',selection.length?'<p class="subtitle">'+selection.length+' kart · '+selection.filter(c=>reviewState(r,c).reviewed).length+' çalışılmış · '+selection.filter(c=>!reviewState(r,c).reviewed).length+' yeni · '+'<span id="srs-due-count">'+selection.filter(c=>reviewDue(r,c)).length+'</span> tekrar zamanı geldi</p><div class="tools" style="margin-top:12px"><label style="display:inline-flex;align-items:center;gap:7px"><input type="checkbox" data-voice-setting '+(localStorage.getItem('ml-study-voice-'+(who()||'local'))==='on'?'checked':'')+'> Sesle çalış</label>'+['Tekrar','Yazma','Dinleme','Test','Eşleştirme','Telaffuz'].map(m=>btn(m,'study','','soft','data-mode="'+m+'"')).join('')+'</div>':empty('Bu listede kart yok.','Bir kelime ile karşılığını ekle.'))+'<div style="margin-top:16px">'+catalog(selection)+'</div>';
  }
  if(p==='chart'){const logs=r.filter(x=>x.type==='log');return title(sections[p])+'<div class="two">'+panel('Tamamlanma',chart(d))+panel('Günlük uyku · Son 7 gün',sleepChart(d))+panel('24 saat · Bugün',sleepDayChart(d))+panel('Son 7 gün',['Odak','Uyku','Antrenman','Yürüyüş','Su','Ruh hali'].map(k=>{if(k==='Uyku'){const days=Array.from({length:7},(_,i)=>shift(d,i-6)),total=days.reduce((n,day)=>n+sleepDayMinutes(logs,day),0);return '<div class="between item"><b>Uyku</b><small>'+sleepLabel(total)+'</small></div>';}const group=logs.filter(x=>x.kind===k&&x.date>=shift(d,-6)&&x.date<=d);const totals=new Map();for(const log of group){if(log.unit&&log.amount)totals.set(log.unit,(totals.get(log.unit)||0)+Number(log.amount));}const total=[...totals].map(([unit,n])=>esc(n.toLocaleString('tr-TR')+' '+unit)).join(' · ');return '<div class="between item"><b>'+k+'</b><small>'+(total?total+' · ':'')+group.length+' kayıt</small></div>';}).join(''))+'</div>';}
  if(p==='garden'){const n=r.filter(x=>x.type==='check'||x.type==='task'&&x.done).length;return title('Bahçe')+panel('Bahçenin gelişimi',(who()==='1'?'<div class="pet"><img id="garden-pet" src="/api/collection/cat-pet" alt="Bahçedeki kedi"><div class="tools">'+[['Sarıl','hug'],['Besle','feed'],['Dinlen','rest-yawn'],['Kutla','celebrate']].map(([label,key])=>btn(label,'pet','','soft','data-key="'+key+'"')).join('')+'</div></div>':'')+'<div class="growing" aria-hidden="true">'+(n>=20?'🌳':n>=5?'🪴':'🌱')+'</div><div class="study"><h2>'+['Tohum','Filiz','Ağaç'][n>=20?2:n>=5?1:0]+'</h2><p class="subtitle">'+n+' tamamlama · '+(n<20?(n<5?5-n:20-n)+' tamamlamada sonraki aşama':'Ağacın büyüdü')+'</p></div>');}
  return title('Ayarlar')+panel('Görünüm ve ses','<div class="form"><label>Tema<select id="theme">'+['Keten','Leylak','Adaçayı'].map((s,i)=>'<option value="'+['linen','lavender','sage'][i]+'" '+((localStorage.getItem('ml-theme')||'linen')===['linen','lavender','sage'][i]?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label class="fit"><span>İşlem sesleri</span><input id="sounds" type="checkbox" '+(localStorage.getItem('ml-sound')!=='off'?'checked':'')+'></label><div class="tools">'+btn('Profiller','profile','profile')+btn('Güncellemeleri denetle','update','habits')+'</div></div>')+'<div style="margin:16px 0">'+panel('Veriler','<p class="subtitle">'+(who()?'Bu profil Cloudflare ile eşitleniyor.':'Bu cihazdaki kayıtlar bu tarayıcıda tutuluyor.')+'</p><div class="tools">'+btn('Kayıtları dışa aktar','export')+btn('Yedek içe aktar','import')+'</div><small>JSON yedeği kayıt metinlerini ve planları içerir. Medya dosyaları ayrıca saklanır.</small>')+'</div>';
}
