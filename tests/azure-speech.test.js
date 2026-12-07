import test from 'node:test';
import assert from 'node:assert/strict';
import {wav16,speechThreshold,speechEndDelay} from '../public/azure-speech.js';
test('WAV mono PCM header and sample count',async()=>{const b=await wav16([new Float32Array(48000).fill(.5)],48000).arrayBuffer();const v=new DataView(b);assert.equal(b.byteLength,32044);assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint16(22,true),1);assert.equal(v.getInt16(44,true),16383);});

import {parseAzureAssessment,api} from '../worker.js';
import {createHash} from 'node:crypto';
test('Azure REST flat scores and prosody feedback are preserved',()=>{
 const r=parseAzureAssessment({RecognitionStatus:'Success',Duration:12000000,DisplayText:'Good morning.',NBest:[{AccuracyScore:91,FluencyScore:86,CompletenessScore:100,PronScore:93,ProsodyScore:90,Words:[{Word:'good',AccuracyScore:91,ErrorType:'None',Feedback:{Prosody:{Break:{UnexpectedBreak:{Confidence:.9}},Intonation:{ErrorTypes:['Monotone']}}}}]}]});
 assert.equal(r.engine,'azure-pronunciation');assert.equal(r.scores.prosody,90);assert.equal(r.speechSeconds,1.2);assert.deepEqual(r.words[0].feedback.flags,['Monotone','UnexpectedBreak']);
});
test('Azure nested IPA phonemes and five candidates, missing score not fabricated',()=>{
 const r=parseAzureAssessment({RecognitionStatus:0,NBest:[{PronunciationAssessment:{AccuracyScore:85},Words:[{Word:'hello',Syllables:[{Syllable:'hɛ',PronunciationAssessment:{AccuracyScore:70}}],Phonemes:[{Phoneme:'ɛ',PronunciationAssessment:{AccuracyScore:47,NBestPhonemes:[{Phoneme:'ɛ',Score:47},{Phoneme:'ə',Score:52},{Phoneme:'e',Score:17},{Phoneme:'i',Score:2},{Phoneme:'æ',Score:1}]}}]}]}]});
 assert.equal(r.scores.fluency,null);assert.equal(r.words[0].syllables[0].accuracy,70);assert.equal(r.words[0].phonemes[0].candidates.length,5);assert.equal(r.words[0].phonemes[0].candidates[0].name,'ə');assert.equal(parseAzureAssessment({RecognitionStatus:'NoMatch'}),null);
});
test('retired transcription cannot call any external model',async()=>{
 const token='a'.repeat(64),sessionKey='sessions/'+createHash('sha256').update(token).digest('hex');
 const env={PRIVATE:{get:async key=>key===sessionKey?{json:async()=>({profile:'1',until:Date.now()+60000})}:null},AI:{run(){throw Error('Non-Azure speech engine invoked');}}};
 const req=new Request('https://museslife.example/api/transcribe',{method:'POST',headers:{Cookie:'__Host-museslife='+token,Origin:'https://museslife.example'},body:'old audio'});
 assert.equal((await api(req,env)).status,410);
});

test('missing Azure configuration fails closed instead of Whisper fallback',async()=>{
 const token='b'.repeat(64),sessionKey='sessions/'+createHash('sha256').update(token).digest('hex');
 const env={PRIVATE:{get:async key=>key===sessionKey?{json:async()=>({profile:'1',until:Date.now()+60000})}:null},AI:{run(){throw Error('Unexpected fallback');}}};
 const audio=wav16([new Float32Array(16000).fill(.1)],16000);
 const req=new Request('https://museslife.example/api/azure/recognize?lang=en-US',{method:'POST',headers:{Cookie:'__Host-museslife='+token,Origin:'https://museslife.example','Content-Type':'audio/wav'},body:audio});
 assert.equal((await api(req,env)).status,503);
});


test('microphone recognizes quiet voices and retains a bounded adaptive threshold',()=>{
 assert.ok(speechThreshold(.0003)<.003);
 assert.ok(speechThreshold(.001)>speechThreshold(.0003));
 assert.ok(speechThreshold(.1)<=.009);
});
test('short spoken answers end promptly without reducing multiword pause allowance to single-word levels',()=>{
 assert.equal(speechEndDelay(),.7);
 assert.equal(speechEndDelay({recognize:true}),.85);
 assert.equal(speechEndDelay({words:7}),1.15);
 assert.equal(speechEndDelay({verb:true}),1.55);
 assert.equal(speechEndDelay({override:2}),2);
});

import {pcmConverter,parseAzureAssessment as parseStreamingAssessment} from '../public/azure-stream.js';
test('stream PCM preserves sample rate over frame boundaries',()=>{for(const rate of [44100,48000]){const convert=pcmConverter(rate);let size=0;for(let n=0;n<rate;n+=1024)size+=convert(new Float32Array(Math.min(1024,rate-n)).fill(.5)).byteLength;assert.equal(size,32000);}});
test('streaming SDK detailed JSON retains true Azure phoneme scores',()=>{const raw={RecognitionStatus:'Success',NBest:[{Display:'Hello',PronunciationAssessment:{AccuracyScore:88},Words:[{Word:'hello',Phonemes:[{Phoneme:'h',PronunciationAssessment:{AccuracyScore:79}}]}]}]};assert.deepEqual(parseStreamingAssessment(raw),parseAzureAssessment(raw));});
test('Azure token endpoint is authenticated and returns no subscription key',async()=>{const req=new Request('https://museslife.example/api/azure/token',{method:'POST',headers:{Origin:'https://museslife.example'}});assert.equal((await api(req,{PRIVATE:{get:async()=>null}})).status,401);});
