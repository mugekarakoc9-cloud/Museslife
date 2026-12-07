export const types = ['task','habit','goal','note','source','book','card','log','pin','check','review','asset','listening-confusion','listening-practice','fc2-list','fc2-entry','fc2-attempt','pronunciation-attempt','pronunciation-state'];
export const calendarZone = 'Europe/Istanbul';
const dayFormat = new Intl.DateTimeFormat('en-CA',{timeZone:calendarZone,year:'numeric',month:'2-digit',day:'2-digit'});
const timeFormat = new Intl.DateTimeFormat('en-GB',{timeZone:calendarZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const dateKey = (d = new Date()) => { const p=Object.fromEntries(dayFormat.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day; };
export const timeKey = (d = new Date()) => timeFormat.format(d);
export function shift(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export const agendaHours=()=>Array.from({length:24},(_,i)=>i);
export function monday(day) { return shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7)); }
export function week(day) { return Array.from({length:7},(_,i)=>shift(monday(day),i)); }
export function timeMin(time) { const [h,m]=time.split(':').map(Number); return h*60+m; }
export function clock(n) { n=Math.min(1439,Math.max(0,Math.round(n))); return [Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':'); }
export function due(r,day) {
  if(r.type==='habit') return day>=r.date && (!r.days?.length || r.days.includes(new Date(day+'T12:00:00').getDay()));
  return r.date===day;
}
export function checked(items,r,day) {
  return r.type==='task' ? Boolean(r.done) : habitAmount(items,r,day)>=(r.quantity||1);
}
export function progress(items,goal) {
  const linked=items.filter(r=>r.goal===goal.id || goal.links?.includes(r.id));
  return linked.reduce((n,r)=>n+(r.type==='task'?Number(!!r.done&&!linked.some(source=>source.id===r.sourceRef&&source.completedUnits?.includes(r.unitRef))):r.type==='habit'?items.filter(x=>x.type==='check'&&x.ref===r.id).reduce((sum,x)=>sum+Number(x.amount??1),0):r.type==='book'||r.type==='source'?Number(r.position||0):r.type==='log'?Number(r.amount||0):0),Number(goal.amount||0));
}
export function dayStats(items,day) {
  const plan=items.filter(r=>['task','habit'].includes(r.type)&&due(r,day));
  const logs=items.filter(r=>r.type==='log' && r.date===day);
  return {planned:plan.length,done:plan.filter(r=>checked(items,r,day)).length,focus:logs.filter(r=>r.kind==='Odak').reduce((a,r)=>a+Number(r.amount||0),0)};
}
export function reviewState(items,card) {
  const last=items.filter(r=>r.type==='review'&&r.ref===card.id&&!r.deleted).sort((a,b)=>b.at-a.at)[0];
  return {level:last?.level||0,next:last?.next||card.date,reviewed:Boolean(last),grade:last?.grade??(last?.level===0?1:null),...(Number.isFinite(last?.dueAt)?{dueAt:last.dueAt}:{})};
}
export function reviewDue(items,card,now=Date.now()){
  const state=reviewState(items,card);
  return Number.isFinite(state.dueAt)?state.dueAt<=now:state.next<=dateKey(new Date(now));
}
export function reviewCard(items,card,grade,day,now=Date.now()) {
  const level=grade===1 ? 0 : Math.min(7,Math.max(1,reviewState(items,card).level+(grade===3?2:1)));
  const dueAt=grade===1?now+600000:null;
  return {type:'review',ref:card.id,date:day,at:now,grade,level,next:dueAt!==null?dateKey(new Date(dueAt)):shift(day,[1,1,3,7,14,30,60,90][level]),...(dueAt!==null?{dueAt}:{})};
}
export const normalize = s => s.toLocaleLowerCase('en').normalize('NFKC').replace(/[^\p{L}\p{N} ]/gu,' ').trim().replace(/\s+/g,' ');
export function duration(start,end){return (timeMin(end)-timeMin(start)+1440)%1440;}
// Calendar dates and wall-clock times are stored separately (Turkey local time).
// UTC arithmetic here prevents device timezone shifts from changing saved dates.
function wallMinute(day,time){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return NaN;
  const ms=Date.parse(day+'T'+time+':00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===day?ms/60000:NaN;
}
export function sleepEndDate(r){
  if(r.untilDate)return r.untilDate;
  if(!Number.isFinite(wallMinute(r.date,r.time))||!Number.isFinite(wallMinute(r.date,r.until)))return '';
  return r.until<r.time?shift(r.date,1):r.date;
}
export function sleepDuration(r){
  const n=wallMinute(sleepEndDate(r),r.until)-wallMinute(r.date,r.time);
  return Number.isFinite(n)&&n>0?n:0;
}
export function sleepSlice(r,day){
  if(r.type!=='log'||r.kind!=='Uyku'||!sleepDuration(r))return null;
  const midnight=wallMinute(day,'00:00');
  const start=Math.max(midnight,wallMinute(r.date,r.time)),end=Math.min(midnight+1440,wallMinute(sleepEndDate(r),r.until));
  return end>start?{time:clock(start-midnight),duration:end-start}:null;
}
export function sleepDayMinutes(items,day){
  const intervals=items.map(r=>sleepSlice(r,day)).filter(Boolean).map(s=>[timeMin(s.time),timeMin(s.time)+s.duration]).sort((a,b)=>a[0]-b[0]);
  let total=0,end=0;
  for(const [a,b] of intervals){total+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  return total;
}
export function sleepWeek(items,day){return Array.from({length:7},(_,i)=>{const date=shift(day,i-6);return {date,minutes:sleepDayMinutes(items,date)};});}
export function sleepLabel(n){return Math.floor(n/60)+' sa '+(n%60)+' dk';}
export function classicDay(n){
 const w=Math.ceil(n/7),i=(n-1)%7;
 const plan=[4,8,13].includes(w)?[[4],[8],[6],[7],[8],[4],[]]:[5,6,7,10,12].includes(w)?[[9,12],[2],[10,12],[4],[5,12],[6],[]]:[[1,12],[2],[3,12],[4],[5,12],[6],[]];
 return n>=1&&n<=90?plan[i]:[];
}

export function habitAmount(items,r,day){const event=items.find(x=>x.type==='check'&&x.ref===r.id&&x.date===day);return event?Number(event.amount??1):0;}

 
// Task reviews are ordinary agenda tasks, not flashcard reviews or source completions.
// The offsets are absolute from the end of the original scheduled task.
export const taskSrsLevels = [
  ['', 'SRS kapalı'],
  ['1','Çok zor · 10 dk'],
  ['2','Zor · 1 gün'],
  ['3','Orta · 3 gün'],
  ['4','Kolay · 7 gün'],
  ['5','Çok kolay · 14 gün']
];
const taskSrsOffsets = {1:[0,1,3,7,14,30,60,90],2:[1,3,7,14,30,60,90],3:[3,7,14,30,60,90],4:[7,14,30,60,90],5:[14,30,60,90]};
export function taskSrsDates(task,grade=task.taskSrsGrade){
  const offsets=taskSrsOffsets[Number(grade)];
  if(!offsets||!task.date||task.taskSrsParent)return [];
  // Istanbul currently uses UTC+03 year-round. Untimed tasks use 09:00 only as
  // the reference for the ten-minute review; their later reviews stay untimed.
  const anchor=Date.parse(task.date+'T'+(task.time||'09:00')+':00+03:00')+(task.time?Number(task.duration||30)*60000:0);
  if(!Number.isFinite(anchor))return [];
  return offsets.map((n,i)=>{
    const at=new Date(anchor+(n===0?600000:n*86400000));
    return {step:i+1,date:dateKey(at),time:task.time||n===0?timeKey(at):'',offset:n};
  });
}
// Completed reviews are immutable history. Save, edit and drag use this same
// reconciliation function; unchanged settings never regenerate missing reviews.
export function taskSrsChanges(items,previous,next,idFactory=()=>crypto.randomUUID()){
  if(next.type!=='task'||next.taskSrsParent)return {values:[next],removes:[]};
  const pending=items.filter(x=>x.type==='task'&&x.taskSrsParent===next.id&&!x.done&&!x.deleted);
  const grade=Number(next.taskSrsGrade)||0;
  const changed=Number(previous?.taskSrsGrade||0)!==grade||previous?.date!==next.date||previous?.time!==next.time||Number(previous?.duration||30)!==Number(next.duration||30);
  if(!grade)return {values:[next],removes:pending.map(x=>x.id)};
  if(!changed)return {values:[next,...pending.filter(x=>x.title!=='SRS · '+next.title||x.body!==(next.body||'')).map(x=>({...x,title:'SRS · '+next.title,body:next.body||''}))],removes:[]};
  const history=items.filter(x=>x.type==='task'&&x.taskSrsParent===next.id&&x.done&&!x.deleted);
  const values=taskSrsDates(next,grade).filter(s=>!history.some(x=>x.date===s.date&&x.time===s.time)).map(s=>({
    id:idFactory(),type:'task',title:'SRS · '+next.title,body:next.body||'',date:s.date,time:s.time,duration:10,done:false,
    taskSrsParent:next.id,taskSrsStep:s.step,taskSrsOriginalGrade:grade
  }));
  return {values:[next,...values],removes:pending.map(x=>x.id)};
}

// Only for Turkish-to-English sentence translation, not word spelling or dictation.
export function sentenceTranslationMatches(value,expected,turkish=''){
  const clean=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('en').replace(/[’‘ʼ`´]/gu,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim().replace(/\s+/gu,' ');
  const plain=s=>clean(s).replace(/'/g,'');
  if(!plain(value)||!plain(expected))return false;
  if(plain(value)===plain(expected))return true;
  const fixed={"i'm":"i am","you're":"you are","we're":"we are","they're":"they are","can't":"cannot","won't":"will not","shan't":"shall not","don't":"do not","doesn't":"does not","didn't":"did not","isn't":"is not","aren't":"are not","wasn't":"was not","weren't":"were not","haven't":"have not","hasn't":"has not","hadn't":"had not","couldn't":"could not","wouldn't":"would not","shouldn't":"should not","mustn't":"must not","needn't":"need not","mightn't":"might not"};
  const unmarked=Object.fromEntries(Object.entries(fixed).filter(([k])=>k!=="we're").map(([k,v])=>[k.replace(/'/g,''),v]));
  function alternatives(s){
    let out=[[]];
    for(const token of clean(s).replace(/\bcan not\b/g,'cannot').split(' ')){
      const options=[[token.replace(/'/g,'')]];
      const expansion=fixed[token]||unmarked[token];
      if(expansion)options.push(expansion.split(' '));
      const m=token.match(/^(i|you|he|she|it|we|they|that|there|who)'(m|re|s|ve|ll|d)$/);
      if(m){
        const endings={m:['am'],re:['are'],s:['is','has'],ve:['have'],ll:['will'],d:['had','would']};
        options.push(...endings[m[2]].map(x=>[m[1],x]));
      }else{
        const unambiguous={hes:['he is','he has'],shes:['she is','she has'],im:['i am'],youre:['you are'],theyre:['they are'],ive:['i have'],youve:['you have'],weve:['we have'],theyve:['they have'],youll:['you will'],theyll:['they will'],youd:['you had','you would'],hed:['he had','he would'],theyd:['they had','they would']};
        options.push(...(unambiguous[token]||[]).map(x=>x.split(' ')));
      }
      out=out.flatMap(a=>options.map(b=>[...a,...b])).slice(0,128);
    }
    return out;
  }
  const tr=String(turkish??'').normalize('NFKC').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const genderWord=/(?:^| )(?:kadın|erkek|kız|oğlan|adam|baba|anne|oğul|oğl|hanım|bey|abla|abi|ağabey|dede|nine|teyze|amca|dayı|gelin|damat|koca|karı)(?:lar|ler|ı|i|u|ü|a|e|ın|in|un|ün|nın|nin|sı|si|su|sü|dan|den|ya|ye|yı|yi|yu|yü|m|mız|miz|nız|niz)*(?= |$)/u;
  const allowGender=!!tr&&!genderWord.test(tr);
  const explicitPossessive=/(?:^| )onun(?= |$)/u.test(tr);
  const boundary=new Set('a an the my your his her its our their this that these those some any another each to for from with at in on of by about after before into over under through without as and or but because if when while than then there here today yesterday tomorrow now again already always often sometimes together away back home too also not very well much more less quickly slowly happily recently later soon'.split(' '));
  const objectHer=(tokens,i)=>!tokens[i+1]||boundary.has(tokens[i+1])||/ly$/.test(tokens[i+1]);
  function genderPair(a,b,i){
    const x=a[i],y=b[i];
    if(allowGender&&(x==='he'&&y==='she'||x==='she'&&y==='he'||x==='himself'&&y==='herself'||x==='herself'&&y==='himself'))return true;
    if(allowGender&&x==='him'&&y==='her')return objectHer(b,i);
    if(allowGender&&x==='her'&&y==='him')return objectHer(a,i);
    if((allowGender||explicitPossessive)&&x==='his'&&y==='her')return !objectHer(b,i);
    if((allowGender||explicitPossessive)&&x==='her'&&y==='his')return !objectHer(a,i);
    if((allowGender||explicitPossessive)&&x==='his'&&y==='hers')return objectHer(a,i);
    if((allowGender||explicitPossessive)&&x==='hers'&&y==='his')return objectHer(b,i);
    return false;
  }
  const a=alternatives(value),b=alternatives(expected);
  return a.some(x=>b.some(y=>x.length===y.length&&x.every((t,i)=>t===y[i]||genderPair(x,y,i))));
}
