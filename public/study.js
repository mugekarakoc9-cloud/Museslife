import {all,change,request,who} from './data.js';
import {dateKey,reviewCard,practiceAttempt,practiceQueue,normalize} from './model.js';
import {btn,esc,modal,toast} from './ui.js';
let stream,recorder,recognition,run=0,url,ctx,voiceAudio,voiceUrl,timeout;
export function tone(good=true){
  if(localStorage.getItem('ml-sound')==='off')return;
  try{ctx||=new AudioContext();ctx.resume().catch(()=>{});const o=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;
  o.type='sine';o.frequency.setValueAtTime(good?554:330,now);o.frequency.exponentialRampToValueAtTime(good?830:260,now+.085);g.gain.setValueAtTime(.045,now);g.gain.exponentialRampToValueAtTime(.001,now+.14);o.connect(g);g.connect(ctx.destination);o.start(now);o.stop(now+.15);}catch{}
}
export function cleanStudy(){run++;clearTimeout(timeout);voiceAudio?.pause();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceAudio=voiceUrl=null;try{recognition?.abort();if(recorder?.state==='recording')recorder.stop();}catch{}stream?.getTracks().forEach(t=>t.stop());if(url)URL.revokeObjectURL(url);stream=recorder=recognition=url=null;window.speechSynthesis?.cancel();}
function speak(text,lang){
  if(!window.speechSynthesis){toast('Bu tarayıcı sesli okumayı desteklemiyor.');return;}
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang||'en-US';const voices=speechSynthesis.getVoices();
  u.voice=voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase())||voices.find(v=>v.lang.slice(0,2)===u.lang.slice(0,2))||null;u.rate=.9;u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))toast('Ses çalınamadı. Cihazın ses ve konuşma dili ayarlarını kontrol et.');};speechSynthesis.speak(u);
}
function shuffled(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
async function record(card,report,b){
  const current=run;
  if(recorder?.state==='recording'){recorder.stop();return;}
  if(recognition){recognition.stop();return;}
  const Rec=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(Rec){
    const rec=new Rec();recognition=rec;rec.lang=card.lang||'en-US';rec.interimResults=false;
    rec.onresult=e=>{if(run!==current)return;const heard=e.results[0][0].transcript;report.textContent='Algılanan: '+heard+' · '+(normalize(heard)===normalize(card.title)?'Metin eşleşti.':'Metin farklı.');};
    rec.onerror=e=>{if(run===current)report.textContent=({'not-allowed':'Mikrofon izni kapalı. Adres çubuğundaki site izinlerinden mikrofonu aç.','no-speech':'Ses algılanamadı. Tekrar dene.',network:'Konuşma hizmetine ulaşılamadı. Ses kaydıyla dinleyebilirsin.'}[e.error]||'Konuşma algılanamadı.');};
    rec.onend=()=>{if(recognition===rec)recognition=null;if(run===current)b.textContent='Telaffuzu dene';};rec.start();b.textContent='Dinlemeyi bitir';return;
  }
  await recordAudio(report,b,current,card);
}
async function recordAudio(report,b,current,card){
  if(recorder?.state==='recording'){recorder.stop();return;}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){report.textContent='Bu tarayıcıda mikrofon kaydı kullanılamıyor.';return;}
  let s;try{s=await navigator.mediaDevices.getUserMedia({audio:true});}catch{report.textContent='Mikrofon açılamadı. Site iznini ve cihaz mikrofonunu kontrol et.';return;}
  if(run!==current){s.getTracks().forEach(t=>t.stop());return;}stream=s;const rec=new MediaRecorder(s);recorder=rec;const chunks=[];
  rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>{s.getTracks().forEach(t=>t.stop());if(run!==current)return;if(url)URL.revokeObjectURL(url);clearTimeout(timeout);const blob=new Blob(chunks,{type:rec.mimeType});url=URL.createObjectURL(blob);report.textContent='Kendi kaydın';const a=document.createElement('audio');a.controls=true;a.src=url;report.append(a);if(who()){
    const transcribe=document.createElement('button');transcribe.className='soft';transcribe.textContent='Kaydı Cloudflare ile tanı';report.append(transcribe);
    transcribe.onclick=async()=>{transcribe.disabled=true;try{const result=await request('transcribe?lang='+(card.lang?.startsWith('tr')?'tr':'en'),'POST',blob);if(run===current){const text=document.createElement('p');text.textContent=result.text?'Algılanan: '+result.text+' · '+(normalize(result.text)===normalize(card.title)?'Metin eşleşti.':'Metin farklı.'):'Konuşma algılanamadı.';report.append(text);}}catch(err){toast(err.message);}finally{transcribe.disabled=false;}};
  }b.textContent='Tekrar kaydet';};rec.start();timeout=setTimeout(()=>{if(rec.state==='recording')rec.stop();},30000);b.textContent='Kaydı bitir';
}
export function startStudy(deck,mode,onEnd){
  const items=all(),cards=items.filter(c=>c.type==='card'&&(!deck||(c.deck||'Genel')===deck)),queue=practiceQueue(items,cards,mode,deck);
  let index=0;
  function draw(){
    cleanStudy();
    if(index>=queue.length){modal('Oturum tamamlandı','<p class="subtitle">'+(index?index+' kart çalışıldı.':'Bugün tekrar edilecek kart yok.')+'</p>'+btn('Kapat','close'));onEnd();return;}
    const c=queue[index],opts=shuffled([...new Set([c.body,...shuffled(cards.filter(x=>x.id!==c.id)).map(x=>x.body)])].slice(0,4));
    modal(mode,'<div class="study"><small>'+esc(deck||(mode==='Tekrar'?'Tüm listeler':'Akıllı çalışma'))+' · '+(index+1)+' / '+queue.length+'</small><strong>'+esc(mode==='Dinleme'?'Dinle ve yaz':c.title)+'</strong><div class="tools">'+btn('Dinle','voice','sound')+(who()&&!(c.lang||'en').startsWith('tr')?btn('Buluttan dinle','cloud-voice','sound'):'')+(mode==='Telaffuz'?btn('Telaffuzu dene','mic','mic')+btn('Ses kaydı','record'):'')+'</div><div id="answer" style="margin:16px 0">'+(['Yazma','Dinleme'].includes(mode)?'<form id="typed" class="form"><label>'+ (mode==='Dinleme'?'Duyduğun kelime':'Arka yüzdeki yanıt')+'<input name="answer" autocomplete="off" required></label><button class="soft">Kontrol et</button></form>':mode==='Test'&&opts.length>1?'<div class="tools">'+opts.map(v=>btn(v,'choice','','soft','data-answer="'+esc(v)+'"')).join('')+'</div>':btn('Yanıtı göster','reveal'))+'</div><div id="heard" role="status"></div><div id="grade" class="tools"></div></div>');
    const container=document.querySelector('.study'),answer=container.querySelector('#answer'),grade=container.querySelector('#grade');
    let revealing=false;
    async function reveal(correct=null){
      if(revealing||grade.children.length)return;
      revealing=true;const active=run;
      const controls=[...answer.querySelectorAll('button,input')];controls.forEach(x=>x.disabled=true);
      if(correct!==null){try{await change([{id:crypto.randomUUID(),...practiceAttempt(c,mode,correct)}]);}catch(err){toast(err.message);controls.forEach(x=>x.disabled=false);revealing=false;return;}}
      if(run!==active)return;
      answer.innerHTML='<p>'+esc(c.body)+'</p>'+(correct===null?'':'<b>'+(correct?'Doğru':'Tekrar çalış')+'</b>');
      if(correct!==null)tone(correct);
      grade.innerHTML=[['Tekrar',1],['İyi',2],['Kolay',3]].map(([t,n])=>btn(t,'grade','','soft','data-grade="'+n+'"')).join('');
    }
    container.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
      try{switch(b.dataset.act){case 'voice':speak(c.title,c.lang);break;case 'cloud-voice':{
      const active=run;b.disabled=true;try{const resp=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:c.title})});if(!resp.ok)throw Error('Bulut sesi çalınamadı.');const blob=await resp.blob();if(run!==active)break;voiceAudio?.pause();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl=URL.createObjectURL(blob);voiceAudio=new Audio(voiceUrl);await voiceAudio.play();}finally{b.disabled=false;}break;}
      case 'mic':await record(c,container.querySelector('#heard'),b);break;case 'record':await recordAudio(container.querySelector('#heard'),b,run,c);break;case 'choice':await reveal(b.dataset.answer===c.body);break;case 'reveal':await reveal();break;case 'grade':{grade.querySelectorAll('button').forEach(x=>x.disabled=true);const rating=Number(b.dataset.grade),records=[{id:crypto.randomUUID(),...reviewCard(all(),c,rating,dateKey())}];if(mode==='Flashcard')records.push({id:crypto.randomUUID(),...practiceAttempt(c,mode,rating!==1)});await change(records);index++;draw();break;}}}catch(err){toast(err.message);grade.querySelectorAll('button').forEach(x=>x.disabled=false);}
    };
    const typed=container.querySelector('#typed');if(typed)typed.onsubmit=async e=>{e.preventDefault();await reveal(normalize(typed.elements.answer.value)===normalize(mode==='Dinleme'?c.title:c.body));};
  }
  draw();
}
