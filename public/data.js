let dbPromise, rows=new Map(), profile=null, generation=0;
export const who=()=>profile;
export const all=()=>Array.from(rows.values()).filter(x=>!x.deleted);
export const get=id=>rows.get(id);
export async function request(path,method='GET',payload){
  const options={method,credentials:'same-origin',cache:'no-store'};
  if(payload instanceof Blob){options.body=payload;options.headers={'Content-Type':payload.type||'application/octet-stream'};}
  else if(payload!==undefined){options.body=JSON.stringify(payload);options.headers={'Content-Type':'application/json'};}
  const res=await fetch('/api/'+path,options);
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(new Error(data.error||'İşlem kaydedilemedi.'),{status:res.status});
  return data;
}
function database(){
  return dbPromise ||= new Promise((resolve,reject)=>{
    const open=indexedDB.open('museslife-device-v1',1);
    open.onupgradeneeded=()=>{open.result.createObjectStore('records',{keyPath:'id'});open.result.createObjectStore('media');};
    open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
  });
}
async function transaction(store,mode,fn){
  const db=await database();return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode),result=fn(tx.objectStore(store));
    tx.oncomplete=()=>resolve(result?.result);tx.onerror=tx.onabort=()=>reject(tx.error||new Error('Kayıt başarısız.'));
  });
}
export async function load(p=profile){
  const ticket=++generation,previous=profile;
  const list=p?(await request('records')).records:await transaction('records','readonly',s=>s.getAll());
  if(ticket!==generation)return;
  const incoming=new Map(list.map(r=>[r.id,r]));
  if(previous===p)for(const [id,r] of rows)if(r.rev>(incoming.get(id)?.rev||0))incoming.set(id,r);
  rows=incoming;profile=p;
}
export async function init(){
  if(localStorage.getItem('museslife-cloud')==='1'){
    try{const s=await request('me');await load(s.profile);return;}catch(e){if(e.status!==401)throw e;}
  }
  await load(null);
}
export async function change(values=[],removes=[]){
  const owner=profile;
  const edits=[...values.map(v=>({id:v.id,value:v,base:v.rev??get(v.id)?.rev??0})),...removes.map(id=>({id,base:get(id)?.rev||0,remove:true}))];
  if(!edits.length)return;
  let records;
  if(profile){
    try{records=(await request('records','PATCH',{changes:edits})).records;}
    catch(e){if(e.status===409)await load();throw e;}
  }else{
    records=edits.map(e=>e.remove?{id:e.id,rev:e.base+1,deleted:true}:{...e.value,rev:e.base+1,deleted:false});
    await transaction('records','readwrite',s=>{for(const r of records)s.put(r);});
  }
  if(profile===owner)for(const r of records)if(r.rev>=(rows.get(r.id)?.rev||0))rows.set(r.id,r);
}
export async function login(p,password,code){
  await request(code?'claim':'login','POST',{profile:p,password,code});await load(p);localStorage.setItem('museslife-cloud','1');
}
export async function logout(){if(profile)await request('logout','POST');localStorage.removeItem('museslife-cloud');await load(null);}
export async function storeFile(file){
  const id=crypto.randomUUID();
  if(profile)await request('media/'+id,'PUT',file);
  else await transaction('media','readwrite',s=>s.put(file,id));
  return {id,name:file.name||'Dosya',mime:file.type||'application/octet-stream',size:file.size};
}
export async function dropFile(id){
  if(profile)await request('media/'+id,'DELETE');else await transaction('media','readwrite',s=>s.delete(id));
}
const urls=new Map();
export function releaseUrls(){for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();}
export async function fileUrl(id){
  if(profile)return '/api/media/'+id;
  if(!urls.has(id)){const file=await transaction('media','readonly',s=>s.get(id));if(file)urls.set(id,URL.createObjectURL(file));}return urls.get(id);
}
