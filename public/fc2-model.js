import {sentenceTranslationMatches} from './model.js';
export const stages=['Tanıma','Hatırlama','Bağlam','Kelime ağı','Kalıplar','Kalıcılık'];
export const fields={meaning:'Türkçe anlam',definition:'English definition',example:'İngilizce örnek cümle',translation:'Örnek cümlenin Türkçesi',synonyms:'Eş anlamlılar',antonyms:'Zıt anlamlılar',root:'Kök',derived:'Türemiş sözcükler',phrasal:'Phrasal verbs',idioms:'Idioms',collocations:'Collocations',usage:'Kullanım kalıpları',grammar:'Gramer notları',ipa:'IPA',pos:'Sözcük türü',etymology:'Etimoloji',prefix:'Prefix',suffix:'Suffix'};
export const modes={review:'Gözden geçirme',writing:'Yazma',listening:'Dinleme',test:'Test',matching:'Eşleştirme',definition:'English definition',sentence:'Cümle oluşturma',gap:'Boşluk doldurma',synonyms:'Eş anlam',antonyms:'Zıt anlam',root:'Kök',derived:'Türemiş sözcükler',phrasal:'Phrasal verbs',idioms:'Idioms',collocations:'Collocations'};
const stageModes=[['review','test'],['writing','listening'],['definition','sentence','gap'],['synonyms','antonyms','root','derived'],['phrasal','idioms','collocations'],['writing','listening','test','sentence','definition']];
export const split=s=>String(s||'').split(/[;\n]/).map(v=>v.trim()).filter(Boolean);
export const norm=s=>String(s||'').normalize('NFKC').toLocaleLowerCase('en').trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
export const unique=a=>[...new Map(a.filter(Boolean).map(v=>[norm(v),v])).values()];
export function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;}
export function material(entry,source){const data={};for(const k of Object.keys(fields)){const aliases={usage:['usagePatterns','patterns','usagePattern'],grammar:['grammarNotes','grammarNote'],pos:['partOfSpeech','wordType'],etymology:['origin'],prefix:['prefixes'],suffix:['suffixes']};const v=entry.fields?.[k]??source?.[k]??(aliases[k]||[]).map(a=>source?.[a]).find(v=>v!=null);data[k]=Array.isArray(v)?v.join('; '):String(v||'');}data.meaning ||= source?.body||entry.meaning||'';return {...data,word:source?.title||entry.word||'',lang:source?.lang||entry.lang||'en-US'};}
export function available(d,mode){switch(mode){case 'review':case 'writing':case 'test':case 'matching':return !!(d.word&&d.meaning);case 'listening':return !!d.word;case 'definition':return !!d.definition;case 'sentence':return !!(d.example&&d.translation&&d.example.trim().split(/\s+/).length>1);case 'gap':return !!(d.example&&d.word&&d.example.toLowerCase().includes(d.word.toLowerCase()));default:return split(d[mode]).length>0;}}
export function status(events,d,now=Date.now()){
 const sorted=[...events].sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)));
 let stage=0,done=new Set(),due=0,correct=0,streak=0,mastered=false;
 for(const e of sorted){if(e.correct){correct++;streak++;}else{streak=0;done.delete(e.mode);due=e.at+600000;}
  if(e.correct&&stageModes[stage].includes(e.mode))done.add(e.mode);
  const required=stageModes[stage].filter(m=>available(d,m));
  if(required.length&&required.every(m=>done.has(m))){if(stage<stages.length-1){stage++;done=new Set();due=0;}else{mastered=true;done=new Set();due=e.at+86400000*7;}}
  if(mastered&&!e.correct){mastered=false;due=e.at+600000;}
 }
 const required=stageModes[stage].filter(m=>available(d,m));
 const next=required.filter(m=>!done.has(m));
 return {stage,done:[...done],due,correct,total:sorted.length,streak,mastered,next,ready:due<=now,percent:mastered?100:Math.round((stage+(required.length?done.size/required.length:0))*100/stages.length)};
}
export function question(d,mode,pool){
 if(!available(d,mode))return null;
 if(mode==='review')return {prompt:d.word,answer:d.meaning,kind:'review'};
 if(mode==='writing')return {prompt:d.meaning,answer:d.word,kind:'typed'};
 if(mode==='listening')return {prompt:'Duyduğun kelimeyi yaz',answer:d.word,kind:'typed',audio:true};
 if(mode==='definition')return {prompt:d.definition,answer:d.word,kind:'typed'};
 if(mode==='sentence')return {mode:'sentence',prompt:d.translation,answer:d.example,kind:'order',options:shuffle(d.example.trim().split(/\s+/))};
 if(mode==='gap'){const i=d.example.toLowerCase().indexOf(d.word.toLowerCase());return {prompt:d.example.slice(0,i)+' ____ '+d.example.slice(i+d.word.length),answer:d.example.slice(i,i+d.word.length),kind:'typed'};}
 if(mode==='test'||mode==='matching'){const opts=unique(pool.filter(p=>norm(p.word)!==norm(d.word)).map(p=>p.meaning)).filter(x=>norm(x)!==norm(d.meaning));return opts.length?{prompt:d.word,answer:d.meaning,kind:'choice',options:shuffle([d.meaning,...shuffle(opts).slice(0,3)])}:{prompt:d.meaning,answer:d.word,kind:'typed'};}
 const answers=unique(split(d[mode]));const wrong=unique(pool.filter(p=>norm(p.word)!==norm(d.word)).flatMap(p=>split(p[mode]))).filter(x=>!answers.some(a=>norm(a)===norm(x)));
 return wrong.length?{prompt:d.word+' · '+modes[mode]+' (kayıtlı tüm karşılıkları seç)',answer:answers.join('; '),answers,kind:'multi',options:shuffle([...answers,...shuffle(wrong).slice(0,4)])}:{prompt:d.word+' · '+modes[mode]+' (noktalı virgülle ayır)',answer:answers.join('; '),answers,kind:'typed'};
}
export function check(q,value){if(q.mode==='sentence')return sentenceTranslationMatches(value,q.answer,q.prompt);if(q.answers){const a=unique(Array.isArray(value)?value:split(value)).map(norm).sort(),b=q.answers.map(norm).sort();return a.length===b.length&&a.every((v,i)=>v===b[i]);}return norm(value)===norm(q.answer);}
