// Azure SDK streaming, with an in-memory, short-lived authorization token.
// A failure never loses the local recording; the caller may retry the same WAV via Azure REST.
let sdkPromise,tokenPromise,tokenCache;
function sdkLoad(){
 if(globalThis.SpeechSDK?.SpeechRecognizer)return Promise.resolve(globalThis.SpeechSDK);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/azure-sdk.js';script.async=true;
  const fail=()=>{clearTimeout(timer);script.remove();sdkPromise=null;reject(Error('Azure SDK yüklenemedi.'));};
  const timer=setTimeout(fail,8000);
  script.onerror=fail;script.onload=()=>{clearTimeout(timer);if(globalThis.SpeechSDK?.SpeechRecognizer){globalThis.SpeechSDK.Recognizer?.enableTelemetry(false);resolve(globalThis.SpeechSDK);}else fail();};document.head.append(script);
 });
 return sdkPromise;
}
async function credential(){
 if(tokenCache&&Date.now()<tokenCache.expiresAt)return tokenCache;
 if(!tokenPromise)tokenPromise=(async()=>{
  const response=await fetch('/api/azure/token',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
  const value=await response.json();
  if(!response.ok||!value.token||!value.region)throw Error(value.error||'Azure bağlantısı hazırlanamadı.');
  return tokenCache={token:value.token,region:value.region,expiresAt:Date.now()+7*60*1000};
 })().finally(()=>{tokenPromise=null;});
 return tokenPromise;
}
export function warmAzureStream(){if(typeof document!=='undefined')void Promise.all([sdkLoad(),credential()]).catch(()=>{});}
// Downsample in a continuous time base, not independently per microphone frame.
export function pcmConverter(rate){
 let pending=0,sum=0,weight=0;
 const ratio=rate/16000;
 return frame=>{
  const output=[];
  for(let i=0;i<frame.length;i++){let left=1;const sample=frame[i];
   while(left>1e-8){const take=Math.min(left,ratio-pending);sum+=sample*take;weight+=take;pending+=take;left-=take;
    if(pending>=ratio-1e-8){const v=Math.max(-1,Math.min(1,sum/weight));output.push(v<0?Math.round(v*32768):Math.round(v*32767));pending=0;sum=0;weight=0;}
   }
  }
  const bytes=new ArrayBuffer(output.length*2),view=new DataView(bytes);output.forEach((n,i)=>view.setInt16(i*2,n,true));return bytes;
 };
}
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
export function azureStream({reference='',recognize=false,lang='en-US',prosody=false,silence=.85,onPartial=()=>{}}={}){
 let stream,rec,connection,converter,rate=0,queue=[],ending=false,closed=false,settled=false,finishedEarly=false,earlyAt=0,voiceAt=0,bytes=0,resolveResult;
 const resultPromise=new Promise(resolve=>{resolveResult=resolve;});
 const settle=(value)=>{if(!settled){settled=true;resolveResult(value);}};
 const release=()=>{try{stream?.close();}catch{}try{rec?.close();}catch{}try{connection?.close();}catch{}stream=rec=connection=null;queue=[];};
 const fail=()=>{settle(null);release();};
 function send(frame){if(closed||settled)return;if(!stream){queue.push(frame);return;}const pcm=converter(frame);if(pcm.byteLength){bytes+=pcm.byteLength;stream.write(pcm);}}
 const ready=(async()=>{
  const [sdk,auth]=await Promise.all([sdkLoad(),credential()]);if(closed||settled)return;
  const config=sdk.SpeechConfig.fromAuthorizationToken(auth.token,auth.region);
  config.speechRecognitionLanguage=recognize?lang:'en-US';config.outputFormat=sdk.OutputFormat.Detailed;
  config.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,'15000');
  config.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs,String(Math.max(1000,Math.min(4500,Math.round((silence+.35)*1000)))));
  stream=sdk.AudioInputStream.createPushStream(sdk.AudioStreamFormat.getWaveFormatPCM(16000,16,1));
  const audio=sdk.AudioConfig.fromStreamInput(stream);rec=new sdk.SpeechRecognizer(config,audio);
  if(!recognize){const pa=new sdk.PronunciationAssessmentConfig(reference,sdk.PronunciationAssessmentGradingSystem.HundredMark,sdk.PronunciationAssessmentGranularity.Phoneme,true);pa.phonemeAlphabet='IPA';pa.nbestPhonemeCount=5;if(prosody)pa.enableProsodyAssessment();pa.applyTo(rec);}
  connection=sdk.Connection.fromRecognizer(rec);try{connection.openConnection(false);}catch{}
  rec.recognizing=(_,e)=>{if(!closed&&!ending&&e.result?.text)onPartial(e.result.text);};
  rec.recognizeOnceAsync(r=>{
   if(closed)return;
   if(r.reason!==sdk.ResultReason.RecognizedSpeech){fail();return;}
   finishedEarly=!ending;earlyAt=voiceAt;
   try{const raw=JSON.parse(r.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult)||'{}');
    const data=recognize?{engine:'azure-recognition',text:String(raw.NBest?.[0]?.Display||r.text||'').trim(),locale:lang}:parseAzureAssessment(raw,{prosody,audioSeconds:bytes/32000});
    settle(data?.text?{...data,transport:'sdk'}:null);
   }catch{settle(null);}
   release();
  },fail);
  if(rate)converter=pcmConverter(rate);
  if(converter){const q=queue;queue=[];for(const frame of q)send(frame);}
  if(ending)try{stream?.close();}catch{}
 })().catch(fail);
 return {
  push(frame,sampleRate,{loud=false}={}){
   if(closed||ending)return;if(loud)voiceAt+=frame.length/sampleRate;
   if(!rate){rate=sampleRate;converter=pcmConverter(rate);}
   if(settled)return;
   try{send(frame);}catch{fail();}
  },
  async finish(){
   ending=true;if(stream)try{stream.close();}catch{fail();}
   let timer;const outcome=await Promise.race([resultPromise,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000);})]);clearTimeout(timer);
   // If Azure finalized a partial phrase while the user continued speaking,
   // do not grade truncated speech. Reuse the full original WAV instead.
   const valid=outcome&&(!finishedEarly||voiceAt-earlyAt<.08);
   closed=true;release();settle(null);return valid?outcome:null;
  },
  cancel(){closed=true;settle(null);release();}
 };
}
