import {normalize} from './model.js';
const ipa={AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',B:'b',CH:'tʃ',D:'d',DH:'ð',EH:'ɛ',ER:'ɝ',EY:'eɪ',F:'f',G:'ɡ',HH:'h',IH:'ɪ',IY:'iː',JH:'dʒ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',UH:'ʊ',UW:'uː',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ'};
const phone=p=>p==='AH0'?'ə':p==='ER0'?'ɚ':ipa[p.replace(/[012]/g,'')]||p;
const word=s=>String(s||'').trim().toLowerCase().replace(/[’]/g,"'");
function variants(dict,w){if(!/^[a-z]+(?:'[a-z]+)?$/.test(w))return [];const res=[];for(let i=0;i<12;i++){const k=i?w+'('+ (i+1)+')':w;if(Object.hasOwn(dict,k))res.push(dict[k].split(' ').map(phone));else if(i>1)break;}return res;}
function align(a,b){const d=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i===0?j:j===0?i:0));for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));let i=a.length,j=b.length,edits=[];while(i||j){if(i&&j&&d[i][j]===d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)){if(a[i-1]!==b[j-1])edits.push([a[i-1],b[j-1]]);i--;j--;}else if(i&&d[i][j]===d[i-1][j]+1){edits.push([a[--i],'∅']);}else{edits.push(['∅',b[--j]]);}}return edits.reverse();}
export function classify(expected,answer,dict={}){
 const a=word(expected),b=word(answer);if(!a||!b||normalize(a)===normalize(b))return {kind:'unclassified',edits:[]};
 const as=variants(dict,a),bs=variants(dict,b);if(!as.length||!bs.length)return {kind:'unclassified',edits:[]};
 const candidates=as.flatMap(x=>bs.map(y=>({expectedIPA:x.join(''),answerIPA:y.join(''),edits:align(x,y)}))).sort((x,y)=>x.edits.length-y.edits.length);
 const best=candidates[0];if(!best.edits.length)return {...best,kind:'homophone'};
 const tied=candidates.filter(x=>x.edits.length===best.edits.length);if(tied.some(x=>JSON.stringify(x.edits)!==JSON.stringify(best.edits)))return {...best,kind:'ambiguous',edits:[]};
 return {...best,kind:'contrast'};
}
let dictPromise;
export async function analyze(expected,answer,lang){
 if(lang?.startsWith('tr'))return {kind:'unclassified',edits:[]};
 try{const {dictionary}=await (dictPromise||=import('./cmu.js').catch(e=>{dictPromise=null;throw e;}));return classify(expected,answer,dictionary);}catch{return {kind:'unclassified',edits:[]};}
}
export function confusionPairs(rows){
 const pairs=new Map();for(const r of rows.filter(r=>r.type==='listening-confusion'&&!r.deleted)){
  const key=JSON.stringify([word(r.expected),word(r.answer),r.lang||'en-US']);let x=pairs.get(key);
  if(!x){x={...r,count:0,correct:0,attempts:0};pairs.set(key,x);}
  x.count++;if(r.at>x.at){Object.assign(x,{at:r.at,kind:r.kind,edits:r.edits,expectedIPA:r.expectedIPA,answerIPA:r.answerIPA});}
 }
 for(const r of rows.filter(r=>r.type==='listening-practice'&&!r.deleted)){const p=pairs.get(r.pair);if(p){p.attempts++;if(r.correct)p.correct++;}}
 return [...pairs.entries()].map(([key,p])=>({...p,key})).sort((a,b)=>b.count-a.count||b.at-a.at);
}
export function soundStats(rows){const map=new Map();for(const p of confusionPairs(rows)){if(p.kind!=='contrast')continue;for(const [a,b] of new Map((p.edits||[]).map(e=>[JSON.stringify(e),e])).values()){const key=a+' → '+b;map.set(key,(map.get(key)||0)+p.count);}}return [...map.entries()].sort((a,b)=>b[1]-a[1]);}
export const contrastLabel=p=>p.kind==='homophone'?'Aynı telaffuz: yazım / bağlam':p.kind==='contrast'?(p.edits||[]).map(e=>'/'+e[0]+'/ → /'+e[1]+'/').join(' · '):p.kind==='ambiguous'?'Birden fazla telaffuz olası':'Ses farkı doğrulanamadı (yazım hatası olabilir)';
