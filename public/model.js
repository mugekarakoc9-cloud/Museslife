export const types = ['task','habit','goal','note','source','book','card','log','pin','check','review','asset'];
export const dateKey = (d = new Date()) => [d.getFullYear(),d.getMonth()+1,d.getDate()].map((v,i)=>i ? String(v).padStart(2,'0') : v).join('-');
export function shift(day, n) { const d = new Date(day+'T12:00:00'); d.setDate(d.getDate()+n); return dateKey(d); }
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
  const last=items.filter(r=>r.type==='review'&&r.ref===card.id).sort((a,b)=>b.at-a.at)[0];
  return {level:last?.level||0,next:last?.next||card.date};
}
export function reviewCard(items,card,grade,day) {
  const level=grade===1 ? 0 : Math.min(7,Math.max(1,reviewState(items,card).level+(grade===3?2:1)));
  return {type:'review',ref:card.id,date:day,at:Date.now(),level,next:shift(day,[1,1,3,7,14,30,60,90][level])};
}
export const normalize = s => s.toLocaleLowerCase('en').normalize('NFKC').replace(/[^\p{L}\p{N} ]/gu,' ').trim().replace(/\s+/g,' ');
export function duration(start,end){return (timeMin(end)-timeMin(start)+1440)%1440;}
export function sleepSlice(r,day){
  if(r.type!=='log'||r.kind!=='Uyku'||!r.time||!r.until)return null;
  const start=timeMin(r.time),end=timeMin(r.until);if(start===end)return null;
  if(day===r.date)return {time:r.time,duration:end>start?end-start:1440-start};
  if(end<start&&day===shift(r.date,1)&&end>0)return {time:'00:00',duration:end};
  return null;
}
export function classicDay(n){
 const w=Math.ceil(n/7),i=(n-1)%7;
 const plan=[4,8,13].includes(w)?[[4],[8],[6],[7],[8],[4],[]]:[5,6,7,10,12].includes(w)?[[9,12],[2],[10,12],[4],[5,12],[6],[]]:[[1,12],[2],[3,12],[4],[5,12],[6],[]];
 return n>=1&&n<=90?plan[i]:[];
}

export function habitAmount(items,r,day){const event=items.find(x=>x.type==='check'&&x.ref===r.id&&x.date===day);return event?Number(event.amount??1):0;}
