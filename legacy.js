// Import runs inside the owner's Worker. Only the destination binding accepts writes.
async function legacyId(label){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(label)));
 const h=Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
const array=x=>Array.isArray(x)?x:[];
const isoDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d/.test(x)?x.slice(0,10):'';
export async function convertSnapshot(snapshot){
 const s=snapshot.state||{},rows=[],files=[],today=new Date().toISOString().slice(0,10);
 async function add(type,key,values){const row={id:await legacyId('r/'+type+'/'+key),type,...values};rows.push(row);return row;}
 for(const [i,t] of array(s.tasks).entries())if(t.title)await add('task',t.id||i,{title:t.title,date:isoDay(t.date)||today,time:/^\d\d:\d\d$/.test(t.time)?t.time:'',duration:Number(t.duration)||30,done:!!t.done,body:t.note||'',category:t.category||''});
 for(const [i,w] of array(s.words).entries()){
  const title=w['Word / Phrase']||w.word,body=w['Türkçe Anlam']||w.meaning;
  if(title&&body)await add('card',i+'-'+title,{title,body,deck:w.Source||'Muses',date:today,lang:'en-US'});
 }
 const habits=new Map();
 for(const [date,day] of Object.entries(s.habits||{}).sort()){
  if(!isoDay(date)||!day||typeof day!=='object')continue;
  for(const [title,count] of Object.entries(day)){
   if(!Number.isFinite(Number(count)))continue;
   if(!habits.has(title))habits.set(title,await add('habit',title,{title,date,days:[0,1,2,3,4,5,6],body:''}));
   if(Number(count)>0){
    const ref=habits.get(title).id;rows.push({id:'check_'+ref+'_'+date,type:'check',date,ref});
    await add('log',date+title,{title,kind:'Sayaç',date,amount:Number(count),unit:'adet'});
   }
  }
 }
 for(const [date,mood] of Object.entries(s.mxDailyRhythm69?.moods||{}))if(isoDay(date)&&typeof mood==='string')await add('log','mood'+date,{title:mood,kind:'Ruh hali',date});
 for(const [i,f] of array(s.mxFocus?.history).entries()){
  const start=new Date(f.started),minutes=Math.round(Number(f.seconds)/60);if(!minutes||!Number.isFinite(+start))continue;
  await add('log','focus'+(f.id||i),{title:f.title||'Odak',kind:'Odak',amount:minutes,unit:'dk',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(start),time:new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'}).format(start)});
 }
 for(const [i,n] of array(s.mxNotes?.books).entries())for(const [k,page] of array(n.pages).entries()){
  await add('note','notebook/'+(n.id||i)+'/'+(page.id||k),{title:page.title||n.title+' · '+(k+1),category:n.title,body:String(page.text||''),date:isoDay(page.mx134Updated)||today});
 }
 const readers=new Set();
 for(const [i,b] of array(s.v9?.customReaders).entries()){
  if(!b.title)continue;readers.add(b.title);
  const pages=array(b.pages).map(p=>({title:String(p.title||''),text:String(p.text||'')}));
  const r=await add('book','reader/'+(b.id||i),{title:b.title,category:b.folder||b.category||'',target:pages.length,position:Math.min(pages.length,Math.max(0,Number(s.v9?.read?.[b.id]?.page)||0)),pages,date:today});
  const media=snapshot.media?.['mx-original-'+b.id];if(media?.hash)r.file=await attachment(media,b.title);
 }
 for(const [i,b] of array(s.v2?.books).entries()){
  const title=typeof b==='string'?b:b?.title;if(title&&!readers.has(title)){await add('book','book/'+i,{title,date:today,position:0});readers.add(title);}
 }
 async function attachment(m,name){
  if(!/^[0-9a-f]{64}$/i.test(m.hash))return undefined;
  const id=await legacyId('media/'+m.hash);if(!files.some(x=>x.id===id))files.push({id,hash:m.hash});
  return {id,name:String(m.name||name||'Dosya'),mime:m.type||'application/octet-stream',size:m.size||0};
 }
 for(const [k,m] of Object.entries(snapshot.media||{})){
  if(!m||!m.hash||files.some(f=>f.hash===m.hash))continue;
  const file=await attachment(m,m.name);if(file)await add('source','media/'+k,{title:m.name||'Arşiv dosyası',category:'Muses medya',date:today,file});
 }
 return {rows,files};
}
export async function importOwner(env,prefix){
 if(!env.SOURCE_ARCHIVE)throw Error('Arşiv bağlı değil.');
 const head=(await (await env.SOURCE_ARCHIVE.get('muses/v1/head'))?.text())?.trim();
 if(!/^[a-f0-9-]{36}$/.test(head||''))throw Error('Arşiv başlığı bulunamadı.');
 const snapshot=await (await env.SOURCE_ARCHIVE.get('muses/v1/snapshot/'+head))?.json();if(!snapshot?.state)throw Error('Arşiv okunamadı.');
 const {rows,files}=await convertSnapshot(snapshot);
 for(const f of files){const dest=prefix+'media/'+f.id;if(await env.PRIVATE.head(dest))continue;
  const src=await env.SOURCE_ARCHIVE.get('muses/v1/media/'+f.hash);if(!src)throw Error('Kaynak dosyası bulunamadı.');
  const meta=Object.values(snapshot.media).find(m=>m.hash===f.hash);
  await env.PRIVATE.put(dest,src.body,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:meta?.type||'application/octet-stream'}});
 }
 const key=prefix+'records.json',obj=await env.PRIVATE.get(key),values=obj?await obj.json():{};let added=0;
 for(const r of rows){if(!Object.hasOwn(values,r.id)){values[r.id]={...r,rev:1,deleted:false};added++;}}
 if(added&&!await env.PRIVATE.put(key,JSON.stringify(values),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}}))return {conflict:true};
 return {added,total:rows.length,files:files.length};
}
