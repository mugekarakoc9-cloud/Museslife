import { importOwner } from './legacy.js';
const enc=new TextEncoder();
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0};
async function passwordHash(password,salt){
  const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}
const read=async(bucket,key)=>(await bucket.get(key))?.json();
const sessionCookie=(token,age)=>'__Host-museslife='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
async function sessionKey(req){
  const t=(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-museslife=([a-f0-9]{64})(?:;|$)/)?.[1];
  return t ? 'sessions/'+await sha(t):null;
}
async function session(req,bucket){const key=await sessionKey(req);const s=key&&await read(bucket,key);return s?.until>Date.now()?s:null;}
async function issue(bucket,profile){
  const token=rand(32),age=21*86400;
  await bucket.put('sessions/'+await sha(token),JSON.stringify({profile,until:Date.now()+age*1000}));
  return json({profile},200,{'set-cookie':sessionCookie(token,age)});
}
const idPattern=/^[a-zA-Z0-9_-]{1,110}$/;
async function auth(req,bucket,path) {
  const data=await req.json(),p=String(data.profile),pass=data.password;
  if(!/^[123]$/.test(p)||typeof pass!=='string'||pass.length>200||pass.length<12)return json({error:'Profil veya parola geçersiz. Parola en az 12 karakter içermeli.'},400);
  const key='profiles/'+p+'/auth';
  if(path==='/api/claim'){
    if(typeof data.code!=='string'||data.code.length>150)return json({error:'Davet geçersiz.'},403);
    const setup=await read(bucket,'setup/'+p);
    if(!setup||!equal(setup.hash,await sha(data.code)))return json({error:'Davet geçersiz.'},403);
    const salt=rand(24);
    const created=await bucket.put(key,JSON.stringify({salt,hash:await passwordHash(pass,salt)}),{onlyIf:{etagDoesNotMatch:'*'}});
    if(!created)return json({error:'Bu profil etkinleştirilmiş. Parolanla giriş yap.'},409);
    await bucket.delete('setup/'+p);
    return issue(bucket,p);
  }
  const ip=await sha(req.headers.get('CF-Connecting-IP')||'local');
  const rate='attempts/'+p+'/'+ip, now=Date.now(),attempt=await read(bucket,rate);
  if(attempt?.end>now&&attempt.count>=8)return json({error:'Çok fazla deneme. 15 dakika sonra tekrar dene.'},429);
  const info=await read(bucket,key);
  if(!info||!equal(await passwordHash(pass,info.salt),info.hash)){
    await bucket.put(rate,JSON.stringify({end:attempt?.end>now?attempt.end:now+900000,count:attempt?.end>now?attempt.count+1:1}));
    return json({error:'Profil veya parola geçersiz.'},401);
  }
  await bucket.delete(rate);
  return issue(bucket,p);
}
const allowedTypes=new Set(['task','habit','goal','note','source','book','card','log','pin','check','review','asset','listening-confusion','listening-practice','fc2-list','fc2-entry','fc2-attempt','pronunciation-attempt','pronunciation-state']);
async function records(req,bucket,prefix){
  const key=prefix+'records.json', obj=await bucket.get(key);
  const rows=obj?await obj.json():{};
  if(req.method==='GET')return json({records:Object.values(rows)});
  if(req.method!=='PATCH')return json({},405);
  const {changes}=await req.json();
  if(!Array.isArray(changes)||!changes.length||changes.length>1000)return json({error:'Geçersiz kayıt listesi.'},400);
  for(const ch of changes){
    if(!ch||!idPattern.test(ch.id)||['__proto__','constructor','prototype'].includes(ch.id)||ch.id!==ch.value?.id&&!ch.remove)return json({},400);
    const old=Object.hasOwn(rows,ch.id)?rows[ch.id]:null;
    if((old?.rev||0)!==ch.base)return json({error:'Kayıt başka bir cihazda değişti. Güncel kayıtları yükleyip yeniden dene.'},409);
    if(!ch.remove&&(!allowedTypes.has(ch.value.type)||JSON.stringify(ch.value).length>150000))return json({},400);
    rows[ch.id]=ch.remove?{id:ch.id,deleted:true,rev:ch.base+1}:{...ch.value,deleted:false,rev:ch.base+1};
  }
  const body=JSON.stringify(rows);
  if(enc.encode(body).length>18000000)return json({error:'Kayıt alanı dolu.'},413);
  const saved=await bucket.put(key,body,{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}});
  return saved?json({records:changes.map(c=>rows[c.id])}):json({error:'Eşzamanlı değişiklik. Yeniden dene.'},409);
}
// Both the REST (flat) and SDK-style (nested) response formats are supported.
export function parseAzureAssessment(data,{prosody=true,audioSeconds=0}={}){
 const best=data?.NBest?.[0];
 if(![0,'Success'].includes(data?.RecognitionStatus)||!best)return null;
 const num=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(max,n)):null;
 const pick=(x,k)=>num(x?.PronunciationAssessment?.[k]??x?.[k]);
 const seconds=n=>Number.isFinite(Number(n))&&n!=null?Math.max(0,Number(n)/1e7):null;
 const str=(x,n=100)=>String(x??'').slice(0,n);
 const arr=(x,n)=>Array.isArray(x)?x.slice(0,n):[];
 const scores={accuracy:pick(best,'AccuracyScore'),fluency:pick(best,'FluencyScore'),completeness:pick(best,'CompletenessScore'),pronunciation:pick(best,'PronScore'),prosody:prosody?pick(best,'ProsodyScore'):null};
 if(scores.accuracy===null)return null;
 const units=(rows,key)=>arr(rows,100).map(x=>({name:str(x[key],50),accuracy:pick(x,'AccuracyScore'),offset:seconds(x.Offset),duration:seconds(x.Duration),...(key==='Phoneme'?{candidates:arr(x.PronunciationAssessment?.NBestPhonemes??x.NBestPhonemes,5).map(p=>({name:str(p.Phoneme,50),score:num(p.Score)})).filter(p=>p.name&&p.score!==null).sort((a,b)=>b.score-a.score)}:{})}));
 const words=arr(best.Words,100).map(w=>{
  const feedback=w.PronunciationAssessment?.Feedback??w.Feedback??{},p=feedback.Prosody??{},b=p.Break??{},i=p.Intonation??{};
  const error=str(w.PronunciationAssessment?.ErrorType??w.ErrorType),flags=new Set([...arr(b.ErrorTypes,8),...arr(i.ErrorTypes,8)].filter(x=>['UnexpectedBreak','MissingBreak','Monotone'].includes(x)));
  if(prosody){if((b.UnexpectedBreak?.Confidence??0)>.75)flags.add('UnexpectedBreak');if((b.MissingBreak?.Confidence??0)>.75)flags.add('MissingBreak');}
  return {word:str(w.Word,200),accuracy:pick(w,'AccuracyScore'),error,offset:seconds(w.Offset),duration:seconds(w.Duration),syllables:units(w.Syllables,'Syllable'),phonemes:units(w.Phonemes,'Phoneme'),feedback:prosody?{flags:[...flags],breakLength:seconds(b.BreakLength),unexpectedBreak:num(b.UnexpectedBreak?.Confidence,1),missingBreak:num(b.MissingBreak?.Confidence,1),monotone:num(i.Monotone?.Confidence,1)}:null};
 });
 return {engine:'azure-pronunciation',text:str(best.Display||data.DisplayText,1000),lexical:str(best.Lexical,1000),scores,words,locale:'en-US',audioSeconds,speechSeconds:seconds(data.Duration),confidence:num(best.Confidence,1),snr:typeof data.SNR==='number'&&Number.isFinite(data.SNR)?data.SNR:null};
}
export async function api(req,env){
  const url=new URL(req.url),path=url.pathname,b=env.PRIVATE;
  if(!['GET','HEAD'].includes(req.method)&&req.headers.get('Origin')!==url.origin)return json({},403);
  if(path==='/api/meta')return json({service:'Museslife',profiles:3});
  if(['/api/claim','/api/login'].includes(path)&&req.method==='POST')return auth(req,b,path);
  if(path==='/api/logout'&&req.method==='POST'){
    const key=await sessionKey(req);if(key)await b.delete(key);
    return json({},200,{'set-cookie':sessionCookie('',0)});
  }
  const s=await session(req,b);
  if(!s)return json({error:'Oturum açman gerekiyor.'},401);
  if(path==='/api/me')return json({profile:s.profile});
  const prefix='profiles/'+s.profile+'/data/';

  // Shared server-side Azure credentials. Support the existing runtime secret name muses.
  const azureKey=env.AZURE_SPEECH_KEY||env.muses;
  const azureRegion=env.AZURE_SPEECH_REGION||(env.muses?'eastus':'');
  if(path==='/api/azure/status'&&req.method==='GET'&&s.profile==='1'){
    const configured=Boolean(azureKey&&/^[a-z0-9]+$/.test(azureRegion||''));
    if(!configured||url.searchParams.get('verify')!=='1')return json({configured});
    try{const resp=await fetch('https://'+azureRegion+'.api.cognitive.microsoft.com/sts/v1.0/issueToken',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':azureKey},body:''});return json({configured,verified:resp.ok,region:azureRegion,status:resp.status});}catch{return json({configured,verified:false,error:'Azure bağlantısı kurulamadı.'});}
  }
  if(path==='/api/azure/token'&&req.method==='POST'&&s.profile==='1'){
    if(!azureKey||!/^[a-z0-9]+$/.test(azureRegion||''))return json({error:'Azure Speech yapılandırılmadı.'},503);
    try{const response=await fetch('https://'+azureRegion+'.api.cognitive.microsoft.com/sts/v1.0/issueToken',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':azureKey},body:'',signal:AbortSignal.timeout(8000)});if(!response.ok)return json({error:'Azure bağlantı anahtarı alınamadı ('+response.status+').'},response.status===429?429:502);return json({token:await response.text(),region:azureRegion});}catch{return json({error:'Azure bağlantısı kurulamadı.'},502);}
  }
  if(path==='/api/azure/tts'&&req.method==='POST'&&s.profile==='1'){
    if(!azureKey||!azureRegion||!/^[a-z0-9]+$/.test(azureRegion))return json({error:'Azure Speech yapılandırılmadı.'},503);
    const data=await req.json().catch(()=>null),text=typeof data?.text==='string'?data.text.trim():'';
    if(!text||text.length>1200)return json({error:'1–1200 karakterlik metin gerekli.'},400);
    const lang=data.lang==='tr-TR'?'tr-TR':'en-US',voice=lang==='tr-TR'?'tr-TR-EmelNeural':'en-US-JennyNeural';
    const safe=text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const ssml='<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="'+lang+'"><voice name="'+voice+'"><prosody rate="-10%">'+safe+'</prosody></voice></speak>';
    const resp=await fetch('https://'+azureRegion+'.tts.speech.microsoft.com/cognitiveservices/v1',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':azureKey,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'Museslife'},body:ssml});
    if(!resp.ok)return json({error:'Azure seslendirme hatası ('+resp.status+').'},resp.status===429?429:502);
    return new Response(resp.body,{headers:{'content-type':'audio/mpeg','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(path==='/api/azure/recognize'&&req.method==='POST'&&s.profile==='1'){
    const region=azureRegion,key=azureKey;
    const lang=url.searchParams.get('lang')==='tr-TR'?'tr-TR':'en-US',body=await req.arrayBuffer();
    if(body.byteLength<3244||body.byteLength>960044||!/^audio\/wav(;|$)/i.test(req.headers.get('content-type')||''))return json({error:'Kısa WAV kaydı gerekli.'},400);
    const v=new DataView(body);
    if(v.getUint32(0,false)!==0x52494646||v.getUint32(8,false)!==0x57415645||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==16000||v.getUint16(34,true)!==16||v.getUint32(40,true)!==body.byteLength-44)return json({error:'16 kHz mono PCM WAV gerekli.'},400);
    if(!key||!region||!/^[a-z0-9]+$/.test(region))return json({error:'Azure Speech anahtarı veya bölgesi eksik. Başka sağlayıcıya geçilmiyor.'},503);
    const resp=await fetch('https://'+region+'.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language='+lang+'&format=detailed',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000','Accept':'application/json'},body});
    if(!resp.ok)return json({error:'Azure ses tanıma hatası ('+resp.status+').'},resp.status===429?429:502);
    const data=await resp.json(),text=String(data.NBest?.[0]?.Display||data.DisplayText||'').trim();
    if(data.RecognitionStatus!=='Success'||!text)return json({error:'Konuşma algılanamadı. P ile tekrar dene.'},422);
    return json({text,locale:lang,engine:'azure-recognition'});
  }
  if(path==='/api/azure/assess'&&req.method==='POST'&&s.profile==='1'){
    const region=azureRegion,key=azureKey;
    if(!key||!region||!/^[a-z0-9]+$/.test(region))return json({error:'Azure Speech henüz yapılandırılmadı.'},503);
    const text=(url.searchParams.get('text')||'').trim(),prosody=url.searchParams.get('prosody')!=='0';
    if(!text||text.length>500||!/^audio\/wav(;|$)/i.test(req.headers.get('content-type')||''))return json({error:'En fazla 500 karakterlik İngilizce metin ve WAV kaydı gerekli.'},400);
    const max=44+16000*2*30,body=await req.arrayBuffer();
    if(body.byteLength<44+3200||body.byteLength>max)return json({error:'Ses kaydı 30 saniyeden kısa olmalı.'},400);
    const v=new DataView(body);
    if(v.getUint32(0,false)!==0x52494646||v.getUint32(8,false)!==0x57415645||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==16000||v.getUint16(34,true)!==16||v.getUint32(40,true)!==body.byteLength-44)return json({error:'16 kHz mono PCM WAV gerekli.'},400);
    const options={ReferenceText:text,GradingSystem:'HundredMark',Granularity:'Phoneme',Dimension:'Comprehensive',EnableMiscue:'True',PhonemeAlphabet:'IPA',NBestPhonemeCount:5,...(prosody?{EnableProsodyAssessment:'True'}:{})};
    const header=btoa(Array.from(enc.encode(JSON.stringify(options)),x=>String.fromCharCode(x)).join(''));
    const resp=await fetch('https://'+region+'.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Pronunciation-Assessment':header,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000','Accept':'application/json'},body});
    if(!resp.ok)return json({error:resp.status===429?'Azure kotası doldu veya hız sınırı aşıldı.':resp.status===401||resp.status===403?'Azure anahtarı veya bölgesi geçersiz.':'Azure değerlendirmesi başarısız ('+resp.status+').' },resp.status===429?429:502);
    const data=await resp.json();
    const result=parseAzureAssessment(data,{prosody,audioSeconds:(body.byteLength-44)/32000});
    if(!result)return json({error:['Success',0].includes(data.RecognitionStatus)?'Azure telaffuz puanı döndürmedi.':'Azure konuşmayı algılayamadı. Tekrar dene.'},['Success',0].includes(data.RecognitionStatus)?502:422);
    return json(result);
  }
  if(path==='/api/translate'&&req.method==='POST'){
    const {text}=await req.json();
    if(typeof text!=='string'||!text.trim()||text.length>1000)return json({error:'Geçerli bir metin seç (en fazla 1000 karakter).'},400);
    if(!env.AI)return json({error:'Bulut çevirisi kullanılamıyor.'},503);
    const result=await env.AI.run('@cf/meta/m2m100-1.2b',{text:text.trim(),source_lang:'en',target_lang:'tr'});
    if(typeof result?.translated_text!=='string'||!result.translated_text.trim())return json({error:'Çeviri alınamadı.'},502);
    return json({translation:result.translated_text});
  }
  if(path==='/api/voice'&&req.method==='POST'){
    const {text}=await req.json();
    if(typeof text!=='string'||text.trim().length<1||text.length>500)return json({error:'En fazla 500 karakter seç.'},400);
    if(!env.AI)return json({error:'Bulut sesi kullanılamıyor.'},503);
    const audio=await env.AI.run('@cf/deepgram/aura-2-en',{text:text.trim(),speaker:'luna',encoding:'mp3'});
    return new Response(audio,{headers:{'content-type':'audio/mpeg','cache-control':'private, no-store'}});
  }
  // Retired legacy transcription: never forward microphone audio to another provider.
  if(path==='/api/transcribe'&&req.method==='POST')return json({error:'Eski ses tanıma kaldırıldı. Azure kullanmak için uygulamayı güncelle.'},410);
  if(path.startsWith('/api/collection/')&&req.method==='GET'&&s.profile==='1'){
    const name=path.slice('/api/collection/'.length);if(!/^[a-z0-9-]{1,45}$/.test(name))return json({},404);
    const manifest=await read(b,'profiles/1/catalog.json');
    if(!manifest||!Object.hasOwn(manifest,name))return json({},404);
    const entry=manifest[name],object=await b.get(prefix+'media/'+entry.id);if(!object)return json({},404);
    const headers={'content-type':entry.mime,'cache-control':'private, no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'};
    if(entry.encoding)headers['content-encoding']=entry.encoding;
    return new Response(object.body,{headers,encodeBody:'manual'});
  }
  if(path==='/api/import-muses'&&req.method==='POST'&&s.profile==='1'){
    const result=await importOwner(env,prefix);return json(result,result.conflict?409:200);
  }
  if(path==='/api/workouts'&&req.method==='GET'&&s.profile==='1'){
    if(!env.WORKOUT_LIBRARY)return json({videos:[]});
    const list=await env.WORKOUT_LIBRARY.list({prefix:'p90x/',limit:1000});
    return json({videos:list.objects.filter(o=>/^p90x\/[^/]+\.mp4$/i.test(o.key)).map(o=>({name:o.key.slice(5,-4),url:'/api/workout-video?file='+encodeURIComponent(o.key.slice(5))})).sort((a,b)=>a.name.localeCompare(b.name,'tr',{numeric:true}))});
  }
  if(path==='/api/workout-video'&&['GET','HEAD'].includes(req.method)&&s.profile==='1'&&env.WORKOUT_LIBRARY){
    const file=url.searchParams.get('file')||'';
    if(!/^[^/\\]{1,240}\.mp4$/i.test(file))return json({},400);
    const key='p90x/'+file,meta=await env.WORKOUT_LIBRARY.head(key);if(!meta)return json({},404);
    const range=req.headers.get('range'),m=range?.match(/^bytes=(\d+)-(\d*)$/);
    let lo=0,hi=meta.size-1;
    if(range){if(!m)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+meta.size}});lo=Number(m[1]);hi=m[2]?Math.min(hi,Number(m[2])):hi;if(lo>hi)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+meta.size}});}
    const headers={'content-type':'video/mp4','accept-ranges':'bytes','content-length':String(hi-lo+1),'cache-control':'private, no-store'};
    if(range)headers['content-range']='bytes '+lo+'-'+hi+'/'+meta.size;
    const body=req.method==='HEAD'?null:(await env.WORKOUT_LIBRARY.get(key,range?{range:{offset:lo,length:hi-lo+1}}:undefined))?.body;
    return new Response(body,{status:range?206:200,headers});
  }
  if(path==='/api/records')return records(req,b,prefix);
  const id=path.match(/^\/api\/media\/([a-f0-9-]{36})$/)?.[1];
  if(id){
    const key=prefix+'media/'+id;
    if(req.method==='PUT'){
      const size=Number(req.headers.get('content-length'));
      if(!Number.isSafeInteger(size)||size<=0||size>95*1024*1024)return json({error:'Dosya sınırı 95 MB.'},413);
      const type=req.headers.get('Content-Type')||'application/octet-stream';
      if(!/^(image\/(png|jpeg|gif|webp|avif)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+|application\/(pdf|epub\+zip|zip|octet-stream)|text\/plain)(;.*)?$/i.test(type))return json({error:'Dosya türü desteklenmiyor.'},415);
      const saved=await b.put(key,req.body,{httpMetadata:{contentType:type},onlyIf:{etagDoesNotMatch:'*'}});
      return json({},saved?201:409);
    }
    if(req.method==='DELETE'){await b.delete(key);return json({});}
    if(req.method==='GET'||req.method==='HEAD'){
      const obj=req.method==='HEAD'?await b.head(key):await b.get(key,{range:req.headers});
      if(!obj)return json({},404);
      const h=new Headers({'cache-control':'private, no-store','accept-ranges':'bytes','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'",'cross-origin-resource-policy':'same-origin'});
      obj.writeHttpMetadata(h);let status=200;
      if(obj.range&&typeof obj.range.offset==='number'&&typeof obj.range.length==='number'){
        h.set('Content-Range','bytes '+obj.range.offset+'-'+(obj.range.offset+obj.range.length-1)+'/'+obj.size);h.set('Content-Length',obj.range.length);status=206;
      }else h.set('Content-Length',obj.size);
      return new Response(obj.body||null,{status,headers:h});
    }
  }
  return json({},404);
}
const mime={png:'image/png',html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
export default {async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith('/api/')){
    try{return await api(req,env);}catch(e){return json({error:e instanceof SyntaxError?'Geçersiz istek.':'İşlem tamamlanamadı. Tekrar dene.'},e instanceof SyntaxError?400:500);}
  }
  const file=path==='/'?'/index.html':path;
  if(!['GET','HEAD'].includes(req.method)||!Object.hasOwn(STATIC,file))return new Response(null,{status:404});
  const binary=file.endsWith('.png');const body=req.method==='HEAD'?null:binary?Uint8Array.from(atob(STATIC[file]),c=>c.charCodeAt(0)):STATIC[file];
  return new Response(body,{headers:{'content-type':mime[file.split('.').pop()]+(binary?'':'; charset=utf-8'),'cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer','permissions-policy':'microphone=(self), camera=(), geolocation=()','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src 'self' blob:; connect-src 'self' https://*.speech.microsoft.com wss://*.speech.microsoft.com https://*.cognitiveservices.azure.com wss://*.cognitiveservices.azure.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
}};
