
import {change,who,all,storeFile,dropFile} from './data.js';
import {dateKey} from './model.js';
import {esc,icon} from './ui.js';
import {azureStream,warmAzureStream} from './azure-stream.js';

// Capture only while an exercise is active; studio recordings may be saved to the user's profile.
let current=null,prepared=null;
// Warm up only on an explicit microphone action or an enabled hands-free question.
// No samples are read or sent until an actual assessment starts.
const micOptions={audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}};
function discardPrepared(){
 const p=prepared;if(!p)return;prepared=null;clearTimeout(p.timer);
 p.promise.then(stream=>stream.getTracks().forEach(t=>t.stop()),()=>{});
}
export function prepareAzureMic(){
 if(typeof document==='undefined'||document.hidden||who()!=='1'||!navigator.mediaDevices?.getUserMedia)return;
 warmAzureStream();if(prepared||current)return;
 const p={promise:navigator.mediaDevices.getUserMedia(micOptions)};
 prepared=p;p.promise.catch(()=>{if(prepared===p){prepared=null;clearTimeout(p.timer);}});
 p.timer=setTimeout(()=>{if(prepared===p)discardPrepared();},22000);
}
function takeMic(){
 const p=prepared;if(p){prepared=null;clearTimeout(p.timer);return p.promise;}
 return navigator.mediaDevices.getUserMedia(micOptions);
}
export function stopAzure(){
 discardPrepared();const active=current;if(!active)return;current=null;active.cancel();
}
export function finishAzure(button){
 const a=current;if(!a||a.button!==button||!a.ready||a.stopped?.())return false;
 void a.finish();return true;
}
// Keep quiet consonants and low-level voices; adapt to the noise floor only
// while there has not yet been speech, or during a genuine quiet interval.
export function speechThreshold(noise){return Math.max(.00065,Math.min(.009,noise*2.2+.00025));}
export function speechEndDelay({recognize=false,verb=false,words=1,override=0}={}){
 return override>0?Math.max(.55,Math.min(5,override)):verb?1.55:words>4?1.15:recognize ? .85 : .7;
}
export function wav16(chunks,rate){
 const size=chunks.reduce((n,c)=>n+c.length,0),samples=new Float32Array(size);let p=0;
 for(const c of chunks){samples.set(c,p);p+=c.length;}
 const ratio=rate/16000,n=Math.floor(size/ratio),out=new ArrayBuffer(44+2*n),v=new DataView(out);
 const tag=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i));};
 tag(0,'RIFF');v.setUint32(4,36+n*2,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio));let sum=0;for(let j=a;j<Math.min(b,size);j++)sum+=samples[j];const x=Math.max(-1,Math.min(1,sum/(b-a)));v.setInt16(44+i*2,x<0?x*32768:x*32767,true);}
 return new Blob([out],{type:'audio/wav'});
}
const num=n=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(100,n)):null;
function scoreRow(label,score){
 return num(score)===null?'':'<div class="between"><small>'+esc(label)+'</small><b>'+Math.round(score)+'/100</b></div><div class="bar"><i style="width:'+num(score)+'%"></i></div>';
}
export function pronunciationHistory(ref,expected=null,field=null){
 const normalize=x=>String(x||'').trim().toLowerCase();
 return all().filter(x=>x.type==='pronunciation-attempt'&&x.ref===ref&&(field===null||!x.field||x.field===field)&&(expected===null||normalize(x.expected)===normalize(expected))).sort((a,b)=>Number(a.at||0)-Number(b.at||0));
}
export function historyMarkup(ref,expected=null,field=null){
 const rows=pronunciationHistory(ref,expected,field), valid=rows.filter(r=>num(r.scores?.accuracy)!==null), last=valid.slice(-12);
 if(!last.length)return '';
 const sounds=new Map();for(const r of rows)for(const w of r.words||[])for(const p of w.phonemes||[]){if(!p.name||num(p.accuracy)===null)continue;const t=sounds.get(p.name)||{n:0,weak:0,sum:0};t.n++;t.sum+=p.accuracy;if(p.accuracy<80)t.weak++;sounds.set(p.name,t);}
 return '<details style="margin-top:8px"><summary>Gelişim · '+rows.length+' deneme · Son doğruluk '+Math.round(last.at(-1).scores.accuracy)+'%</summary><div style="display:flex;align-items:end;gap:5px;height:88px;margin:8px 0">'+last.map(r=>'<div style="flex:1;min-width:0;text-align:center;font-size:10px"><span>'+Math.round(r.scores.accuracy)+'</span><div style="background:currentColor;opacity:.65;height:'+Math.max(2,r.scores.accuracy*.65)+'px;border-radius:4px"></div></div>').join('')+'</div>'+[...sounds.entries()].filter(([,t])=>t.weak).sort((a,b)=>b[1].weak-a[1].weak).slice(0,8).map(([p,t])=>'<div>'+esc(p)+' · '+t.weak+'/'+t.n+' zorlanma · ortalama '+Math.round(t.sum/t.n)+'/100</div>').join('')+'</details>';
}
const tips={'θ':'Dil ucunu dişlerin arasına hafifçe getir, ses tellerini titreştirmeden hava ver.','ð':'Dil ucunu dişlerin arasına getir ve ses tellerini titreştir.','ɹ':'Dil ucunu damağa değdirmeden geriye yaklaştır.','r':'Amerikan İngilizcesinde dil ucunu damağa değdirmeden geriye yaklaştır.','w':'Dudaklarını yuvarla, ardından gelen ünlüye doğru aç.','v':'Üst dişlerini alt dudağa hafifçe değdir ve ses tellerini titreştir.','ɪ':'Dili öne ve yukarı yaklaştır, sesi kısa ve gevşek tut.','i':'Dili öne ve yukarı kaldır; dudakları hafifçe yay.','æ':'Ağzını geniş aç, dili önde ve alçakta tut.','ŋ':'Dilin arkasını yumuşak damağa getir, hava burundan çıksın.'};

// Schematic side-view articulation hints. These depict the reference sound,
// not a measurement of the learner's mouth or tongue position.
export function mouthGuide(sound){
 const p=String(sound||'').replace(/[ːˈˌ]/g,'');
 let group='',tip='',tongue='M38 98 Q72 72 116 92 Q140 98 151 94',lips='M155 56 Q167 61 155 68 M155 91 Q167 85 155 79',mark='';
 if(['θ','ð'].includes(p)){group='Dental';tip='Dil ucunu üst ve alt dişlerin arasına hafifçe uzat; hava akışını kesme.';tongue='M38 98 Q76 76 112 89 Q143 87 164 76';mark='<circle cx="156" cy="77" r="5" fill="#d97706"/>';}
 else if(['f','v'].includes(p)){group='Labiodental';tip='Alt dudağı üst dişlere hafifçe değdir.';lips='M155 56 Q167 61 155 68 M155 91 Q163 79 150 72';mark='<circle cx="151" cy="72" r="5" fill="#d97706"/>';}
 else if(['p','b','m'].includes(p)){group='Bilabial';tip='İki dudağı birbirine kapat.';lips='M155 56 Q169 64 158 76 M155 91 Q169 83 158 76';mark='<circle cx="158" cy="76" r="5" fill="#d97706"/>';}
 else if(['t','d','n','l','s','z'].includes(p)){group='Alveolar';tip=['s','z'].includes(p)?'Dil ucunu üst dişlerin arkasındaki diş etine yaklaştır; ince bir hava kanalı bırak.':'Dil ucunu üst dişlerin arkasındaki diş etine yaklaştır veya değdir.';tongue='M38 98 Q78 89 116 80 Q136 67 140 54';mark='<circle cx="140" cy="54" r="5" fill="#d97706"/>';}
 else if(['ʃ','ʒ','tʃ','dʒ','ɹ','r'].includes(p)){group='Postalveolar';tip=['ɹ','r'].includes(p)?'Dili diş etinin arkasına doğru kaldır; damağa değdirme.':'Dilin ön kısmını diş etinin arkasına yaklaştır.';tongue='M38 98 Q70 87 100 64 Q119 57 130 70';mark='<circle cx="117" cy="60" r="5" fill="#d97706"/>';}
 else if(['k','g','ɡ','ŋ'].includes(p)){group='Velar';tip='Dilin arka kısmını yumuşak damağa kaldır.';tongue='M38 98 Q55 42 81 48 Q110 85 151 94';mark='<circle cx="73" cy="49" r="5" fill="#d97706"/>';}
 else if(['w','u','ʊ','o','ɔ'].includes(p)){group='Rounded';tip='Dudaklarını yuvarla; dilin arka kısmını kaldır.';lips='M155 56 Q180 63 169 71 M155 91 Q180 84 169 79';tongue='M38 98 Q65 55 93 66 Q124 98 151 94';}
 else if(['i','ɪ','j','e','ɛ'].includes(p)){group='Front vowel';tip='Dilin ön bölümünü öne ve yukarı kaldır; dudaklar yuvarlanmasın.';tongue='M38 98 Q80 99 118 56 Q138 58 151 94';}
 else if(['æ','a','ɑ','ɒ','ʌ','ə','ɚ','ɝ','ɜ'].includes(p)){group='Open / central vowel';tip='Ağzı gevşet; bu şemada dil ve çene daha alçakta gösterilir. Sesin özel konumunu örnek sesle karşılaştır.';tongue='M38 98 Q77 94 110 101 Q136 104 151 94';}
 else if(['h'].includes(p)){group='Glottal';tip='Boğazdan hafif hava ver, sesin ardından gelen ünlüye göre ağız şeklini al.';mark='<circle cx="38" cy="100" r="5" fill="#d97706"/>';}
 else return '';
 return '<figure style="margin:6px 0;max-width:230px"><svg viewBox="0 0 185 125" role="img" aria-label="'+esc(group+' ağız ve dil şeması')+'" style="width:100%;max-height:130px"><path d="M38 111 L30 81 Q28 45 60 32 Q100 15 140 39 L153 48 L155 56 M155 91 Q136 115 100 116 L38 111" fill="#f1d6c6" stroke="#826357" stroke-width="2"/><path d="M42 74 Q38 39 67 38 Q115 35 146 52 L151 66 L151 87 Q111 107 45 99Z" fill="#612f3c"/><path d="M45 47 Q84 29 140 49" fill="none" stroke="#c9947d" stroke-width="5"/><path d="M146 54 L154 57 L153 69 L145 67Z M146 87 L154 86 L154 96 L145 97Z" fill="#fff8ef" stroke="#9a8178"/><path d="'+tongue+'" fill="none" stroke="#ee8b99" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="'+lips+'" fill="none" stroke="#b45f6e" stroke-width="5" stroke-linecap="round"/>'+mark+'</svg><figcaption style="font-size:12px">'+esc(tip)+' · Şematik referans</figcaption></figure>';
}
export function showAzure(report,result,card=null){
 const names={Omission:'Atlanan kelime',Insertion:'Fazladan kelime',Mispronunciation:'Telaffuz hatası',UnexpectedBreak:'Gereksiz duraklama',MissingBreak:'Eksik duraklama',Monotone:'Monoton tonlama'};
 const score=n=>num(n)===null?'—':Math.round(n)+'/100';
 const color=n=>num(n)===null?'inherit':n<80?'#d94646':'#24945d';
 const s=result.scores||{},words=result.words||[];
 const weak=words.flatMap(w=>(w.phonemes||[]).map(p=>({...p,word:w.word}))).filter(p=>num(p.accuracy)!==null&&p.accuracy<80).sort((a,b)=>a.accuracy-b.accuracy).slice(0,5);
 const unit=(p,phoneme=false)=>'<span style="display:inline-block;vertical-align:top;border-radius:7px;padding:5px 8px;background:color-mix(in srgb,currentColor 7%,transparent);color:'+color(p.accuracy)+'"><b>'+esc(p.name)+'</b> '+score(p.accuracy)+(phoneme&&p.candidates?.length?'<small style="display:block;color:inherit">En olası ses adayı: '+esc(p.candidates[0].name)+' ('+Math.round(p.candidates[0].score)+')</small><details><summary>Ses adayları</summary>'+p.candidates.map(c=>'<small style="display:block">'+esc(c.name)+' · '+Math.round(c.score)+'</small>').join('')+'</details>':'')+'</span>';
 const detail=words.flatMap(w=>(w.phonemes||[]).map(p=>({...p,word:w.word})));
 const focus=weak.map(p=>{const candidate=p.candidates?.[0];return '<div style="border-inline-start:3px solid '+color(p.accuracy)+';padding:6px 9px"><b>'+esc(p.word)+' · '+esc(p.name)+' · '+score(p.accuracy)+'</b>'+(candidate&&candidate.name!==p.name?' <small>Olası ses: '+esc(candidate.name)+'</small>':'')+(tips[p.name]?'<p style="margin:4px 0">'+esc(tips[p.name])+'</p>':'')+mouthGuide(p.name)+'</div>';}).join('');
 const soundOverview=words.map(w=>'<div style="display:inline-block;vertical-align:top;margin:4px 12px 8px 0"><b style="font-size:1.15rem;color:'+color(w.accuracy)+'">'+esc(w.word)+'</b><div style="display:flex;flex-wrap:wrap;gap:5px">'+(w.phonemes||[]).map(p=>'<span title="'+esc(p.name)+' '+score(p.accuracy)+'" style="display:inline-flex;flex-direction:column;align-items:center;border-bottom:3px solid '+color(p.accuracy)+';padding:3px;color:'+color(p.accuracy)+'"><b style="font-size:1.1rem">'+esc(p.name)+'</b><small>'+score(p.accuracy)+'</small></span>').join('')+'</div></div>').join('');
 const monotone=words.some(w=>w.feedback?.flags?.includes('Monotone')||w.error==='Monotone');
 report.innerHTML='<div class="form" style="font-size:14px;line-height:1.5"><h3>Azure · Telaffuz değerlendirmesi</h3><div style="font-size:2rem;font-weight:700;color:'+color(s.pronunciation??s.accuracy)+'">'+score(s.pronunciation??s.accuracy)+'</div><p>Algılanan: '+esc(result.text||'')+'</p>'+scoreRow('Genel',s.pronunciation)+scoreRow('Doğruluk',s.accuracy)+scoreRow('Akıcılık',s.fluency)+scoreRow('Tamlık',s.completeness)+scoreRow('Vurgu, ritim ve tonlama',s.prosody)+(s.prosody==null?'<small>Bu denemede prosodi puanı dönmedi.</small>':'')+'<div><b>Ses ses analiz</b><p style="font-size:12px">Yeşil ≥ 80 · kırmızı 0–79 · ses (fonem) puanı</p>'+soundOverview+(!detail.length?'<p>Azure bu kayıtta fonem verisi döndürmedi; ses puanı uydurulmadı.</p>':'')+'</div>'+(focus?'<div><b>Nasıl düzeltebilirsin?</b>'+focus+'</div>':'')+(monotone?'<p>Tonlama: Azure monoton konuşma algıladı.</p>':'')+(weak.length?'<div><b>Öncelikle çalışılacak sesler</b>'+weak.map(p=>'<div>'+esc(p.word)+' · <b style="color:'+color(p.accuracy)+'">'+esc(p.name)+'</b> '+score(p.accuracy)+(p.candidates?.[0]?.name&&p.candidates[0].name!==p.name?' · olası söylenen ses: '+esc(p.candidates[0].name):'')+'</div>').join('')+'</div>':'')+'<details class="ps-word-detail"><summary>Kelime, hece ve fonem ayrıntıları</summary>'+words.map(w=>{const flags=[...new Set([w.error,...(w.feedback?.flags||[])])].filter(x=>x&&x!=='None'&&x!=='Monotone');return '<div class="item" style="display:block"><b>'+esc(w.word)+' · '+score(w.accuracy)+'</b>'+(flags.length?'<small style="display:block">'+flags.map(x=>esc(names[x]||x)).join(' · ')+'</small>':'')+(w.syllables?.length?'<small style="display:block">Heceler</small><div class="tools">'+w.syllables.map(p=>unit(p)).join('')+'</div>':'')+(w.phonemes?.length?'<small style="display:block">Fonemler (IPA)</small><div class="tools" aria-label="Fonem puanları">'+w.phonemes.map(p=>unit(p,true)).join('')+'</div>':'')+'</div>';}).join('')+'</details><small>Ses adayları Azure tahminidir; kesin ses tespiti değildir.'+(Number.isFinite(result.speechSeconds)?' · Konuşma süresi: '+result.speechSeconds.toFixed(1)+' sn':'')+'</small></div>';
}
export async function azureAttempt(card,report,button,{prosody=false,onResult=()=>{},onError=()=>{},isActive=()=>true,compact=false,recognize=false,lang='en-US',onAudio=()=>{},field='',saveAudio=false,silenceSeconds=0,onLevel=()=>{},onStage=()=>{}}={}){
 if(current){const same=current.button===button;if(same&&current.finish){current.finish();return;}stopAzure();if(same)return;}
 const owner=who();if(owner!=='1')throw Error('Azure yalnızca ana bulut profilinde kullanılabilir.');
 if(!recognize&&(!card?.title?.trim()||card.title.length>500))throw Error('1–500 karakterlik İngilizce metin gerekli.');
 if(!window.isSecureContext)throw Error('Mikrofon için uygulamayı HTTPS üzerinden aç.');
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error('Bu tarayıcı mikrofon kaydını desteklemiyor. Museslife bağlantısını doğrudan Chrome’da aç.');
 const label=(text,state='idle')=>{if(compact){button.innerHTML=icon(state==='listening'?'stop':'mic',14);button.title=text;button.setAttribute('aria-label',text);button.setAttribute('aria-pressed',String(state==='listening'));button.style.color=state==='listening'?'#dc2626':'';}else button.textContent=text;};
 let mic,ctx,node,source,gain,timer,stopped=false,spoken=false,quiet=0,elapsed=0,chunks=[],preRoll=[],lastLoud=0,noise=.0003,frameSeconds=0,ready=false;const endDelay=speechEndDelay({recognize,verb:card?.field==='verb',words:card?.title?.trim().split(/\s+/).length||1,override:silenceSeconds});
 const abort=new AbortController();let streaming=null;
 let observer;const cleanup=()=>{observer?.disconnect();clearTimeout(timer);if(node){node.onaudioprocess=null;try{node.disconnect();}catch{}}try{source?.disconnect();gain?.disconnect();}catch{}mic?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});};
 const active={button,ready:false,stopped:()=>stopped,cancel(){stopped=true;abort.abort();streaming?.cancel();cleanup();if(button.isConnected){button.disabled=false;label('Azure ile konuş');}if(report.isConnected&&/^(Dinliyorum|Mikrofon hazırlanıyor|Azure .*yor)/.test(report.textContent))report.textContent='Dinleme durduruldu.';}};
 current=active;
 observer=new MutationObserver(()=>{if(current===active&&!isActive())stopAzure();});observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 const valid=()=>current===active&&!stopped&&isActive()&&who()===owner;
 const finish=async()=>{
  if(stopped||current!==active)return;
  if(!ctx||!mic||!node||!ready){return;}
  const rate=ctx.sampleRate;stopped=true;cleanup();button.disabled=true;label('Puanlanıyor…','busy');
  try{
   if(!spoken||elapsed<.1)throw Error('Konuşma algılanmadı. Mikrofon hazır olduğunda tekrar konuş.');
   onStage('scoring');report.textContent=recognize?'Azure yanıtı tanıyor…':'Azure telaffuzu değerlendiriyor…';
   const endpoint=recognize?'/api/azure/recognize?'+new URLSearchParams({lang}):'/api/azure/assess?'+new URLSearchParams({text:card.title,prosody:prosody?'1':'0'});
   const audioChunks=chunks.slice(0,Math.min(chunks.length,lastLoud+Math.ceil(.25/Math.max(frameSeconds,.001))));const blob=wav16(audioChunks,rate);try{onAudio(blob);}catch{}let result=await streaming?.finish();
   if(current!==active||!isActive()||who()!==owner)return;
   if(!result){const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'audio/wav'},body:blob,signal:abort.signal});result=await response.json();if(!response.ok)throw Error(result.error||'Azure değerlendirmesi alınamadı.');result={...result,transport:'rest'};}
   if(current!==active||!isActive()||who()!==owner)return;
   if(!recognize&&(result.engine!=='azure-pronunciation'||num(result.scores?.accuracy)===null))throw Error('Azure gerçek telaffuz puanı döndürmedi.');
   if(recognize){report.textContent='Azure · Algılanan: '+result.text;}else{showAzure(report,result,card);try{let audio=null;if(saveAudio){try{audio=await storeFile(new File([blob],'pronunciation.wav',{type:'audio/wav'}));}catch(e){const p=document.createElement('small');p.textContent='Ses kaydı saklanamadı: '+e.message;report.append(p);}}if(current!==active||!isActive()||who()!==owner){if(audio&&who()===owner)await dropFile(audio.id).catch(()=>{});return;}try{await change([{id:crypto.randomUUID(),type:'pronunciation-attempt',ref:card.id,date:dateKey(),at:Date.now(),expected:card.title,field:field||card.field||'',...result,...(audio?{audio}:{})}]);}catch(e){if(audio)await dropFile(audio.id).catch(()=>{});throw e;}if(report.isConnected&&!saveAudio)report.insertAdjacentHTML('beforeend',historyMarkup(card.id,card.title));}catch(e){if(report.isConnected){const p=document.createElement('small');p.textContent='Puan alındı, kayıt eşitlenemedi: '+e.message;report.append(p);}}}
   if(current===active&&isActive()&&who()===owner){await onResult(result);}
  }catch(e){if(current===active&&isActive()){report.textContent=micError(e);onError(e);}}
  finally{streaming?.cancel();if(current===active)current=null;if(button.isConnected&&(!current||current.button!==button)){button.disabled=false;label('Tekrar konuş');}}
 };
 active.finish=finish;
 try{
  window.speechSynthesis?.cancel();
  label('Mikrofon hazırlanıyor','listening');report.textContent='Mikrofon hazırlanıyor…';onStage('preparing');
  // Request microphone directly from the tap, before any network await.
  streaming=azureStream({reference:card?.title||'',recognize,lang,prosody,silence:endDelay,onPartial:text=>{if(valid()&&ready)report.textContent='Dinliyorum… '+text;}});
  ctx=new AudioContext({latencyHint:'interactive'});const resume=ctx.resume().catch(()=>{});
  mic=await takeMic();
  if(!valid()){cleanup();return;}
  await resume;if(ctx.state!=='running')await ctx.resume();if(!valid()){cleanup();return;}
  // No preliminary recognition or network round trip; the assessment request validates configuration.
  source=ctx.createMediaStreamSource(mic);node=ctx.createScriptProcessor(1024,1,1);gain=ctx.createGain();gain.gain.value=0;source.connect(node);node.connect(gain);gain.connect(ctx.destination);
  node.onaudioprocess=e=>{
   if(!valid()){if(current===active)stopAzure();return;}
   const a=e.inputBuffer.getChannelData(0),sec=a.length/ctx.sampleRate;let sum=0;for(const v of a)sum+=v*v;
   if(!ready){ready=true;active.ready=true;label('Dinlemeyi durdur','listening');onStage('listening');report.textContent='Dinliyorum… Şimdi konuşabilirsin.';}
   frameSeconds=sec;const rms=Math.sqrt(sum/a.length),loud=rms>speechThreshold(noise);if(!loud)noise=noise*.96+rms*.04;try{onLevel(Math.min(1,rms*24));}catch{}
   const frame=new Float32Array(a);elapsed+=sec;
   if(!spoken){preRoll.push(frame);while(preRoll.length>Math.ceil(.65/sec))preRoll.shift();if(loud){spoken=true;chunks.push(...preRoll);for(const f of preRoll)streaming?.push(f,ctx.sampleRate,{loud:f===frame});preRoll=[];lastLoud=chunks.length;}}
   else{chunks.push(frame);streaming?.push(frame,ctx.sampleRate,{loud});if(loud){quiet=0;lastLoud=chunks.length;}else quiet+=sec;}
   if((spoken&&quiet>=endDelay)||elapsed>=25||(!spoken&&elapsed>=15))void finish();
  };
  timer=setTimeout(()=>{if(!ready&&current===active){stopAzure();const e=Error('Mikrofon açıldı ancak ses verisi gelmedi. Mikrofon girişini kontrol et.');report.textContent=e.message;onError(e);}else void finish();},26000);
 }catch(e){if(current===active){stopAzure();report.textContent=micError(e);onError(e);}}
}

export function micError(e){
 const errors={NotAllowedError:'Mikrofon izni engellendi. Chrome’da adres çubuğundaki site ayarlarından Mikrofon → İzin ver seç. Android Ayarlar → Uygulamalar → Chrome → İzinler → Mikrofon ve hızlı ayarlardaki Mikrofon erişimini de kontrol et. Uygulama içi tarayıcı yerine doğrudan Chrome’da aç.',PermissionDeniedError:'Mikrofon izni reddedildi. Chrome site ayarlarından ve Android uygulama izinlerinden mikrofonu aç.',NotFoundError:'Mikrofon bulunamadı. Cihazın mikrofon bağlantısını kontrol et.',NotReadableError:'Mikrofon açılamadı. Mikrofonu kullanan diğer uygulamaları kapatıp tekrar dene.',AbortError:'Mikrofon kaydı kesildi. Yeniden dene.',SecurityError:'Tarayıcı mikrofon erişimini engelliyor. Uygulamayı doğrudan HTTPS adresinde Chrome ile aç.'};
 return errors[e?.name]||e?.message||'Mikrofon açılamadı.';
}
export function miniMic(card,text=card.title){
 const target=String(text||'').trim();
 if(who()!=='1'||!(card.lang||'en-US').toLowerCase().startsWith('en')||!target||target.length>500)return '';
 return '<span class="mini-pron" style="display:inline-block;vertical-align:middle;font-size:14px;font-weight:normal"><button type="button" data-pron-text="'+esc(target)+'" data-pron-ref="'+esc(card.id||'')+'" aria-label="Telaffuzunu puanla" aria-pressed="false" title="Telaffuzunu puanla" style="display:inline-grid;place-items:center;vertical-align:middle;user-select:none;-webkit-user-select:none;touch-action:manipulation;width:44px;height:44px;min-width:0;padding:0;border:0;border-radius:50%;background:transparent;color:inherit">'+icon('mic',14)+'</button></span>';
}
export function pronunciationLine(card,text){
 if(!String(text||'').trim())return '';
 return '<div style="font-size:1rem;font-weight:normal;overflow-wrap:anywhere">'+esc(text)+miniMic(card,text)+'</div>';
}
if(typeof document!=='undefined'){
 document.addEventListener('pointerdown',e=>{if(e.target.closest?.('[data-pron-text]')){e.stopPropagation();prepareAzureMic();}},true);
 document.addEventListener('click',e=>{
  const history=e.target.closest?.('[data-pron-history]');if(history){e.preventDefault();e.stopPropagation();const out=history.parentElement.querySelector('[data-pron-history-output]');if(!out)return;if(!out.hidden){out.hidden=true;return;}out.innerHTML=historyMarkup(history.dataset.pronHistory)||'<small>Henüz telaffuz denemesi yok.</small>';out.hidden=false;out.querySelector('details')?.setAttribute('open','');return;}
  const free=e.target.closest?.('[data-pron-free]');if(free){e.preventDefault();e.stopPropagation();const host=free.closest('[data-pron-studio]'),input=host.querySelector('textarea'),out=host.querySelector('[data-pron-output]'),target=input.value.trim();if(!target){out.textContent='Önce okumak istediğin İngilizce metni gir.';return;}const owner=who();azureAttempt({id:'custom-pronunciation',title:target},out,free,{compact:true,prosody:host.querySelector('[data-pron-prosody]').checked,isActive:()=>host.isConnected&&who()===owner&&!document.hidden}).catch(err=>{out.textContent=micError(err);});return;}
  const b=e.target.closest?.('[data-pron-text]');if(!b)return;
  e.preventDefault();e.stopPropagation();
  const parent=b.closest('.mini-pron').parentElement;
  let report=parent.nextElementSibling;
  if(!report?.classList.contains('mini-pron-report')){report=document.createElement('div');report.className='mini-pron-report';report.setAttribute('role','status');report.style.cssText='font-size:14px;font-weight:normal;text-align:left;overflow-wrap:anywhere;margin:4px 0';parent.after(report);}
  const owner=who(),dialog=b.closest('dialog');
  if(current?.button!==b)window.speechSynthesis?.cancel();
  azureAttempt({id:b.dataset.pronRef,title:b.dataset.pronText},report,b,{compact:true,isActive:()=>b.isConnected&&(!dialog||dialog.open)&&who()===owner&&!document.hidden}).catch(err=>{report.textContent=err.message;});
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAzure();});
 window.addEventListener('pagehide',stopAzure);
}
