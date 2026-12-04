import {all,change,request,who} from './data.js';
import {dateKey,reviewCard,reviewState,normalize} from './model.js';
import {btn,esc,modal,toast} from './ui.js';
import {analyze,confusionPairs,contrastLabel} from './listening.js';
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
  const cards=all().filter(c=>c.type==='card'&&(!deck||(c.deck||'Genel')===deck)),queue=shuffled(mode==='Tekrar'?cards.filter(c=>reviewState(all(),c).next<=dateKey()):cards);
  let index=0;
  function draw(){
    cleanStudy();
    if(index>=queue.length){modal('Oturum tamamlandı','<p class="subtitle">'+(index?index+' kart çalışıldı.':'Bugün tekrar edilecek kart yok.')+'</p>'+btn('Kapat','close'));onEnd();return;}
    const c=queue[index],opts=shuffled([...new Set([c.body,...shuffled(cards.filter(x=>x.id!==c.id)).map(x=>x.body)])].slice(0,4));
    modal(mode,'<div class="study"><small>'+esc(deck||'Tüm listeler')+' · '+(index+1)+' / '+queue.length+'</small><strong>'+esc(mode==='Dinleme'?'Dinle ve yaz':c.title)+'</strong><div class="tools">'+btn('Dinle','voice','sound')+(who()&&!(c.lang||'en').startsWith('tr')?btn('Buluttan dinle','cloud-voice','sound'):'')+(mode==='Telaffuz'?btn('Telaffuzu dene','mic','mic')+btn('Ses kaydı','record'):'')+'</div><div id="answer" style="margin:16px 0">'+(['Yazma','Dinleme'].includes(mode)?'<form id="typed" class="form"><label>'+ (mode==='Dinleme'?'Duyduğun kelime':'Arka yüzdeki yanıt')+'<input name="answer" autocomplete="off" required></label><button class="soft">Kontrol et</button></form>':mode==='Test'&&opts.length>1?'<div class="tools">'+opts.map(v=>btn(v,'choice','','soft','data-answer="'+esc(v)+'"')).join('')+'</div>':btn('Yanıtı göster','reveal'))+'</div><div id="heard" role="status"></div><div id="grade" class="tools"></div></div>');
    const container=document.querySelector('.study'),answer=container.querySelector('#answer'),grade=container.querySelector('#grade');
    function reveal(correct=null,submitted='',analysis=null){
      answer.innerHTML=(mode==='Dinleme'?'<h2>'+esc(c.title)+'</h2>'+(submitted&&!correct?'<p>Senin yanıtın: '+esc(submitted)+'</p>':'')+(analysis?'<p class="subtitle">'+esc(contrastLabel(analysis))+'</p>':''):'')+'<p>'+esc(c.body)+'</p>'+(correct===null?'':'<b>'+(correct?'Doğru':'Tekrar çalış')+'</b>');
      if(correct!==null)tone(correct);
      grade.innerHTML=[['Tekrar',1],['İyi',2],['Kolay',3]].map(([t,n])=>btn(t,'grade','','soft','data-grade="'+n+'"')).join('');
    }
    container.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
      try{switch(b.dataset.act){case 'voice':speak(c.title,c.lang);break;case 'cloud-voice':{
      const active=run;b.disabled=true;try{const resp=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:c.title})});if(!resp.ok)throw Error('Bulut sesi çalınamadı.');const blob=await resp.blob();if(run!==active)break;voiceAudio?.pause();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl=URL.createObjectURL(blob);voiceAudio=new Audio(voiceUrl);await voiceAudio.play();}finally{b.disabled=false;}break;}
      case 'mic':await record(c,container.querySelector('#heard'),b);break;case 'record':await recordAudio(container.querySelector('#heard'),b,run,c);break;case 'choice':reveal(b.dataset.answer===c.body);break;case 'reveal':reveal();break;case 'grade':{grade.querySelectorAll('button').forEach(x=>x.disabled=true);await change([{id:crypto.randomUUID(),...reviewCard(all(),c,Number(b.dataset.grade),dateKey())}]);index++;draw();break;}}}catch(err){toast(err.message);grade.querySelectorAll('button').forEach(x=>x.disabled=false);}
    };
    const typed=container.querySelector('#typed');if(typed){const input=typed.elements.answer;input.focus();typed.onsubmit=async e=>{e.preventDefault();if(input.disabled)return;const submitted=input.value.trim();if(!submitted)return;const correct=normalize(submitted)===normalize(mode==='Dinleme'?c.title:c.body);
      if(mode!=='Dinleme'||correct){reveal(correct,submitted);return;}
      if(!/^[a-z]{1,60}(?:['’][a-z]+)?$/i.test(submitted)||!/^[a-z]{1,60}(?:['’][a-z]+)?$/i.test(c.title.trim())||(c.lang||'en').startsWith('tr')){reveal(false,submitted);return;}
      const active=run;input.disabled=true;typed.querySelector('button').disabled=true;const id=crypto.randomUUID();
      try{const analysis=await analyze(c.title,submitted,c.lang);if(run!==active)return;await change([{id,type:'listening-confusion',ref:c.id,expected:c.title,answer:submitted,lang:c.lang||'en-US',date:dateKey(),at:Date.now(),...analysis}]);if(run===active)reveal(false,submitted,analysis);}
      catch(err){if(run===active){toast('Dinleme hatası kaydedilemedi: '+err.message);input.disabled=false;typed.querySelector('button').disabled=false;input.focus();}}
    };}
  }
  draw();
}

export function personalListening(onEnd){
 const pairs=shuffled(confusionPairs(all()).filter(p=>p.kind==='contrast'&&p.edits?.length>0)),queue=shuffled(pairs.flatMap(p=>[{p,target:p.expected},{p,target:p.answer}]));let index=0;
 function draw(){cleanStudy();if(index>=queue.length){modal('Ses ayırt etme','<p class="subtitle">'+(index?index+' soru tamamlandı.':'Henüz sözlükte doğrulanmış ses farkı yok. Dinleme çalışmasındaki hatalar burada birikir.')+'</p>'+btn('Kapat','close'));onEnd();return;}
  const {p,target}=queue[index],words=shuffled([p.expected,p.answer]),active=run;
  modal('Kişisel benzer sesler','<div class="study"><small>'+ (index+1)+' / '+queue.length+'</small><h2>Hangisini duydun?</h2><div class="tools">'+btn('Sesi dinle','personal-replay','sound')+'</div><div id="personal-options" class="tools">'+words.map((w,i)=>btn(w,'personal-choice','','soft','data-choice="'+i+'"')).join('')+'</div><div id="personal-feedback" role="status"></div></div>');
  const el=document.querySelector('.study'),feedback=el.querySelector('#personal-feedback');let busy=false,answered=false;
  el.onclick=async e=>{const b=e.target.closest('button');if(!b)return;switch(b.dataset.act){
   case 'personal-replay':speak(target,p.lang);break;
   case 'personal-example':speak(words[Number(b.dataset.choice)],p.lang);break;
   case 'personal-next':if(answered){index++;draw();}break;
   case 'personal-choice':if(busy||answered)return;busy=true;const correct=words[Number(b.dataset.choice)]===target;try{await change([{id:crypto.randomUUID(),type:'listening-practice',pair:p.key,date:dateKey(),at:Date.now(),correct}]);if(run!==active)return;answered=true;tone(correct);el.querySelectorAll('[data-act="personal-choice"]').forEach(x=>x.disabled=true);feedback.innerHTML='<p><b>'+ (correct?'Doğru':'Doğru yanıt: '+esc(target))+'</b></p><p>'+esc(contrastLabel(p))+'</p><div class="tools">'+words.map((w,i)=>btn(w,'personal-example','sound','soft','data-choice="'+i+'"')).join('')+btn('Sonraki','personal-next')+'</div>';}catch(err){toast(err.message);}finally{busy=false;}break;
  }};speak(target,p.lang);
 }draw();
}
