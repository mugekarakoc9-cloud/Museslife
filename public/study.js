import {all,change,request,who} from './data.js';
import {dateKey,reviewCard,reviewDue,normalize} from './model.js';
import {btn,esc,modal,toast,icon} from './ui.js';
import {analyze,confusionPairs,contrastLabel} from './listening.js';
import {azureAttempt,stopAzure,miniMic,pronunciationLine} from './azure-speech.js';
import {voiceToolbar,bindVoice,releaseVoice,voiceEnabled,voiceMatches} from './voice-study.js';
let stream,recorder,recognition,run=0,url,ctx,voiceAudio,voiceUrl,timeout,listeningNavigation;
export function tone(good=true){
  if(localStorage.getItem('ml-sound')==='off')return;
  try{ctx||=new AudioContext();ctx.resume().catch(()=>{});const o=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;
  o.type='sine';o.frequency.setValueAtTime(good?554:330,now);o.frequency.exponentialRampToValueAtTime(good?830:260,now+.085);g.gain.setValueAtTime(.045,now);g.gain.exponentialRampToValueAtTime(.001,now+.14);o.connect(g);g.connect(ctx.destination);o.start(now);o.stop(now+.15);}catch{}
}
export function cleanStudy(){releaseVoice();stopAzure();listeningNavigation?.abort();listeningNavigation=null;run++;clearTimeout(timeout);voiceAudio?.pause();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceAudio=voiceUrl=null;try{recognition?.abort();if(recorder?.state==='recording')recorder.stop();}catch{}stream?.getTracks().forEach(t=>t.stop());if(url)URL.revokeObjectURL(url);stream=recorder=recognition=url=null;window.speechSynthesis?.cancel();}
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

// Translate only the selected text on the revealed side, never the entire deck.
function enableBackTranslation(answer){
  const body=answer.querySelector('.study-back-text');
  const result=answer.querySelector('.study-translation');
  const menu=answer.querySelector('.study-translate-menu');
  const mobile=answer.querySelector('.study-translate-selection');
  if(!body||!result||!menu||!mobile)return;
  let selected='',ticket=0;
  const selection=()=>{
    const sel=window.getSelection();
    if(!sel||sel.isCollapsed||!sel.rangeCount)return '';
    const range=sel.getRangeAt(0);
    return body.contains(range.startContainer)&&body.contains(range.endContainer)?sel.toString().trim():'';
  };
  const hide=()=>{menu.hidden=true;};
  const cache=new Map();
  async function translate(text){
    hide();
    if(!text){result.textContent='Önce çevirmek istediğin İngilizce metni seç.';return;}
    if(text.length>1000){result.textContent='En fazla 1000 karakter seçebilirsin.';return;}
    const current=++ticket;
    result.textContent='Çevriliyor…';
    try{
      let translated=cache.get(text);
      if(!translated&&globalThis.Translator){
        try{
          const opts={sourceLanguage:'en',targetLanguage:'tr'};
          const availability=await globalThis.Translator.availability(opts);
          if(availability!=='unavailable'){
            const translator=await globalThis.Translator.create(opts);
            try{translated=await translator.translate(text);}finally{translator.destroy?.();}
          }
        }catch{}
      }
      if(!translated&&who())translated=(await request('translate','POST',{text})).translation;
      if(!translated)throw Error('Çeviri için desteklenen bir tarayıcı veya bulut profili gerekli.');
      cache.set(text,translated);
      if(current===ticket&&result.isConnected)result.textContent=translated;
    }catch(e){if(current===ticket&&result.isConnected)result.textContent=e.message||'Çeviri yapılamadı.';}
  }
  body.addEventListener('contextmenu',e=>{
    const text=selection();
    if(!text)return;
    e.preventDefault();e.stopPropagation();selected=text;
    menu.hidden=false;
    const rect=menu.getBoundingClientRect();
    menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-rect.width-4))+'px';
    menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-rect.height-4))+'px';
  });
  for(const button of [menu.querySelector('button'),mobile]){
    button.addEventListener('pointerdown',e=>{const text=selection();if(text){selected=text;e.preventDefault();}});
    button.addEventListener('click',e=>{e.stopPropagation();const text=button===mobile?(selection()||selected):selected;selected='';translate(text);});
  }
  body.addEventListener('pointerdown',()=>{hide();selected='';});
  answer.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation();hide();}});
}

function enableListeningNext(container,advance){
  listeningNavigation?.abort();
  const controller=new AbortController(),{signal}=controller;
  listeningNavigation=controller;
  let start=null;
  const ready=()=>!signal.aborted&&container.isConnected&&container.closest('dialog')?.open;
  const selected=()=>Boolean(window.getSelection()?.toString());
  const editable=target=>target instanceof Element&&Boolean(target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'));
  document.addEventListener('keydown',e=>{
    if(!ready()||e.defaultPrevented||e.isComposing||e.code!=='Space'&&e.key!==' '||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||editable(e.target)||selected())return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat)advance();
  },{capture:true,signal});
  container.style.touchAction='pan-y pinch-zoom';
  container.addEventListener('touchstart',e=>{
    start=null;
    if(!ready()||e.touches.length!==1||editable(e.target))return;
    const t=e.touches[0];start={id:t.identifier,x:t.clientX,y:t.clientY};
  },{passive:true,signal});
  container.addEventListener('touchmove',e=>{if(e.touches.length!==1)start=null;},{passive:true,signal});
  container.addEventListener('touchcancel',()=>{start=null;},{passive:true,signal});
  container.addEventListener('touchend',e=>{
    const from=start;start=null;
    if(!from||!ready()||e.touches.length||selected())return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===from.id);
    if(!t)return;
    const dx=from.x-t.clientX,dy=Math.abs(from.y-t.clientY);
    if(dx>=60&&dx>dy*1.5){if(e.cancelable)e.preventDefault();advance();}
  },{passive:false,signal});
}

export function startStudy(deck,mode,onEnd){
  const cards=all().filter(c=>c.type==='card'&&(!deck||(c.deck||'Genel')===deck)),queue=shuffled(mode==='Tekrar'?cards.filter(c=>reviewDue(all(),c)):cards);
  let index=0,azureAuto=false,azureProsody=false,azureAdvance;
  function draw(){
    clearTimeout(azureAdvance);
    cleanStudy();
    if(mode==='Tekrar'){
      const rows=all(),now=Date.now(),pending=new Set(queue.slice(index).map(c=>c.id));
      queue.push(...shuffled(cards.filter(c=>!pending.has(c.id)&&reviewDue(rows,c,now))));
    }
    if(index>=queue.length){modal('Oturum tamamlandı','<p class="subtitle">'+(index?index+' kart çalışıldı.':'Bugün tekrar edilecek kart yok.')+'</p>'+btn('Kapat','close'));onEnd();return;}
    const c=queue[index],opts=shuffled([...new Set([c.body,...shuffled(cards.filter(x=>x.id!==c.id)).map(x=>x.body)])].slice(0,4));
    modal(mode,'<div class="study">'+voiceToolbar()+'<small>'+esc(deck||'Tüm listeler')+' · '+(index+1)+' / '+queue.length+'</small><strong>'+esc(mode==='Dinleme'?'Dinle ve yaz':c.title)+(!['Dinleme','Telaffuz','Tekrar'].includes(mode)?miniMic(c):'')+(mode==='Tekrar'&&who()==='1'&&!(c.lang||'en').startsWith('tr')?'<button type="button" data-act="azure-mic" class="icon" aria-label="Telaffuzu puanla" title="Telaffuzu puanla" style="display:inline-grid;place-items:center;width:44px;height:44px;vertical-align:middle">'+icon('mic',14)+'</button>':'')+'</strong><div class="tools">'+btn('Dinle','voice','sound')+(who()&&!(c.lang||'en').startsWith('tr')?btn('Buluttan dinle','cloud-voice','sound'):'')+(mode==='Telaffuz'?(who()==='1'&&!(c.lang||'en').startsWith('tr')?btn('Azure ile konuş','azure-mic','mic')+btn('Cihazla tanı','mic'):btn('Telaffuzu dene','mic','mic'))+btn('Ses kaydı','record'):'')+'</div><div id="answer" style="margin:16px 0">'+(['Yazma','Dinleme'].includes(mode)?'<form id="typed" class="form"><label>'+ (mode==='Dinleme'?'Duyduğun kelime':'Arka yüzdeki yanıt')+'<input name="answer" autocomplete="off" required></label><button class="soft">Kontrol et</button></form>':mode==='Test'&&opts.length>1?'<div class="tools">'+opts.map(v=>btn(v,'choice','','soft','data-answer="'+esc(v)+'"')).join('')+'</div>':btn('Yanıtı göster','reveal'))+'</div>'+(['Telaffuz','Tekrar'].includes(mode)&&who()==='1'&&!(c.lang||'en').startsWith('tr')?'<div class="form"><label><input id="azure-auto" type="checkbox" '+(azureAuto?'checked':'')+'> '+(mode==='Telaffuz'?'Otomatik dinle ve 2,5 sn sonra sonraki karta geç':'Kart açılınca otomatik telaffuz değerlendir')+'</label><label><input id="azure-prosody" type="checkbox" '+(azureProsody?'checked':'')+'> Vurgu ve tonlama (ek ücret olabilir)</label></div>':'')+'<div id="heard" role="status"></div><div id="grade" class="tools"></div></div>');
    const container=document.querySelector('.study'),answer=container.querySelector('#answer'),grade=container.querySelector('#grade');
    let advancing=false,voiceControl,answered=false,voiceSubmitted=false;
    const azureButton=container.querySelector('[data-act="azure-mic"]'),auto=container.querySelector('#azure-auto'),prosody=container.querySelector('#azure-prosody');
    const startAzure=()=>azureAttempt(c,container.querySelector('#heard'),azureButton,{prosody:azureProsody,compact:mode==='Tekrar',isActive:()=>container.isConnected&&container.closest('dialog')?.open&&!advancing,onResult:()=>{if(azureAuto&&mode==='Telaffuz')azureAdvance=setTimeout(()=>{if(azureAuto)advance();},2500);}}).catch(e=>{azureAuto=false;if(auto)auto.checked=false;toast(e.message);});
    if(auto)auto.onchange=()=>{azureAuto=auto.checked;if(!azureAuto){clearTimeout(azureAdvance);stopAzure();}else startAzure();};
    if(prosody)prosody.onchange=()=>{azureProsody=prosody.checked;};
    if(azureAuto&&azureButton)setTimeout(()=>{if(container.isConnected&&container.closest('dialog')?.open)startAzure();},150);
    function advance(){if(advancing||!container.isConnected||!container.closest('dialog')?.open)return;advancing=true;index++;draw();}
    function reveal(correct=null,submitted='',analysis=null){
      answered=true;voiceControl?.stop();
      answer.innerHTML=(mode==='Dinleme'?'<h2>'+esc(c.title)+miniMic(c)+'</h2>'+(submitted&&!correct?'<p>Senin yanıtın: '+esc(submitted)+'</p>':'')+(analysis?'<p class="subtitle">'+esc(contrastLabel(analysis))+'</p>':''):'')+'<p class="study-back-text">'+esc(c.body)+'</p><div class="study-translate-menu" hidden><button type="button" class="soft">Çevir</button></div><button type="button" class="soft study-translate-selection">Seçili metni çevir</button><div class="study-translation" role="status" aria-live="polite"></div>'+(correct===null?'':'<b>'+(correct?'Doğru':'Tekrar çalış')+'</b>');
      if(!(c.lang||'en').startsWith('tr')){const example=Array.isArray(c.example)?c.example.join(' '):c.example;if(example&&typeof example==='string')answer.insertAdjacentHTML('beforeend',pronunciationLine(c,example));}
      enableBackTranslation(answer);
      if(correct!==null)tone(correct);
      grade.innerHTML=['Yazma','Dinleme'].includes(mode)&&correct!==null?'<span role="status">'+(correct?'Çok kolay':'Çok zor · 10 dk sonra tekrar')+' · Çalışılmış</span>'+btn('Sonraki','study-next','','soft'):[['Çok zor · 10 dk',1],['İyi',2],['Kolay',3]].map(([t,n])=>btn(t,'grade','','soft','data-grade="'+n+'"')).join('');
      if(mode==='Dinleme'&&correct!==null)enableListeningNext(container,advance);
    }
    container.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
      try{switch(b.dataset.act){case 'voice':stopAzure();speak(c.title,c.lang);break;case 'cloud-voice':{stopAzure();
      const active=run;b.disabled=true;try{const resp=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:c.title})});if(!resp.ok)throw Error('Bulut sesi çalınamadı.');const blob=await resp.blob();if(run!==active)break;voiceAudio?.pause();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl=URL.createObjectURL(blob);voiceAudio=new Audio(voiceUrl);await voiceAudio.play();}finally{b.disabled=false;}break;}
      case 'azure-mic':clearTimeout(azureAdvance);await startAzure();break;case 'mic':azureAuto=false;if(auto)auto.checked=false;clearTimeout(azureAdvance);stopAzure();await record(c,container.querySelector('#heard'),b);break;case 'record':azureAuto=false;if(auto)auto.checked=false;clearTimeout(azureAdvance);stopAzure();await recordAudio(container.querySelector('#heard'),b,run,c);break;case 'choice':reveal(b.dataset.answer===c.body);break;case 'reveal':reveal();break;case 'study-next':b.disabled=true;advance();break;case 'grade':{grade.querySelectorAll('button').forEach(x=>x.disabled=true);await change([{id:crypto.randomUUID(),...reviewCard(all(),c,Number(b.dataset.grade),dateKey())}]);index++;draw();break;}}}catch(err){toast(err.message);grade.querySelectorAll('button').forEach(x=>x.disabled=false);}
    };
    const typed=container.querySelector('#typed');
    if(typed){
      const input=typed.elements.answer,submit=typed.querySelector('button');input.focus();
      let saved=false;
      typed.onsubmit=async e=>{
        e.preventDefault();if(input.disabled||saved)return;
        const submitted=input.value.trim();if(!submitted)return;
        const correct=voiceSubmitted?voiceMatches(submitted,mode==='Dinleme'?c.title:c.body,mode==='Dinleme'?(c.lang||'en-US'):((c.lang||'en-US').startsWith('tr')?'en-US':'tr-TR')):normalize(submitted)===normalize(mode==='Dinleme'?c.title:c.body);
        const active=run,owner=who();input.disabled=true;submit.disabled=true;
        try{
          let analysis=null;
          const records=[];
          if(mode==='Dinleme'&&!correct&&/^[a-z]{1,60}(?:['’][a-z]+)?$/i.test(submitted)&&/^[a-z]{1,60}(?:['’][a-z]+)?$/i.test(c.title.trim())&&!(c.lang||'en').startsWith('tr')){
            analysis=await analyze(c.title,submitted,c.lang);
            records.push({id:crypto.randomUUID(),type:'listening-confusion',ref:c.id,expected:c.title,answer:submitted,lang:c.lang||'en-US',date:dateKey(),at:Date.now(),...analysis});
          }
          if(run!==active||who()!==owner)return;
          records.push({id:crypto.randomUUID(),...reviewCard(all(),c,correct?3:1,dateKey()),mode,correct});
          await change(records);
          saved=true;
          if(run===active){reveal(correct,submitted,analysis);if(voiceSubmitted&&voiceEnabled())azureAdvance=setTimeout(advance,2500);}
        }catch(err){
          if(run===active){toast('Çalışma kaydedilemedi: '+err.message);if(!saved){input.disabled=false;submit.disabled=false;input.focus();}}
        }
      };
    }
    const targetLang=(c.lang||'en-US').startsWith('tr')?'tr-TR':'en-US';
    const answerLang=mode==='Dinleme'||mode==='Telaffuz'?targetLang:targetLang==='tr-TR'?'en-US':'tr-TR';
    voiceControl=bindVoice(container,{lang:answerLang,canStart:()=>!advancing&&!answered,
      customStart:mode==='Telaffuz'&&who()==='1'&&targetLang==='en-US'?(b,report)=>azureAttempt(c,report,b,{compact:true,prosody:azureProsody,isActive:()=>container.isConnected&&container.closest('dialog')?.open&&!advancing,onResult:()=>{if(voiceEnabled())azureAdvance=setTimeout(advance,2500);}}):null,
      customStop:mode==='Telaffuz'?stopAzure:null,
      waitAudio:mode==='Dinleme'?async()=>{if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(c.title);u.lang=targetLang;await new Promise(resolve=>{u.onend=u.onerror=resolve;setTimeout(resolve,12000);speechSynthesis.speak(u);});}:null,
      onAnswer:async text=>{
        if(typed){voiceSubmitted=true;typed.elements.answer.value=text;typed.requestSubmit();return;}
        if(answered||advancing)return;answered=true;
        const expected=mode==='Telaffuz'?c.title:c.body,correct=voiceMatches(text,expected,answerLang);
        try{await change([{id:crypto.randomUUID(),...reviewCard(all(),c,correct?3:1,dateKey()),mode,correct}]);if(!container.isConnected)return;reveal(correct,text);grade.innerHTML='<small>'+esc(text)+' · '+(correct?'Doğru':'Tekrar çalış')+'</small>'+btn('Sonraki','study-next');if(voiceEnabled())azureAdvance=setTimeout(advance,2500);}catch(err){answered=false;toast(err.message);}
      }});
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
