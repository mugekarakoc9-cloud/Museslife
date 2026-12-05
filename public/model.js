export const types = ['task','habit','goal','note','source','book','card','log','pin','check','review','asset','listening-confusion','listening-practice','fc2-list','fc2-entry','fc2-attempt'];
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
