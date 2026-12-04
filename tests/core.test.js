import test from 'node:test';
import assert from 'node:assert/strict';
import {due,dayStats,progress,reviewCard,reviewState,reviewDue,duration,week} from '../public/model.js';
import {api} from '../worker.js';
import {createHash} from 'node:crypto';
test('actual completions, linked goals, recurring days and overnight sleep',()=>{
  const day='2026-12-02',habit={id:'h',type:'habit',date:day,days:[3],goal:'g'},task={id:'t',type:'task',date:day,done:true,goal:'g'};
  const rows=[habit,task,{id:'ch',type:'check',ref:'h',date:day},{id:'b',type:'book',position:17},{id:'g',type:'goal',links:['t','b']}];
  assert.equal(progress(rows,rows.at(-1)),19);assert.deepEqual(dayStats(rows,day),{planned:2,done:2,focus:0});assert.equal(due(habit,'2026-12-03'),false);
  assert.equal(duration('23:00','07:15'),495);assert.equal(week(day)[0],'2026-11-30');
  const c={id:'c',date:day};const review=reviewCard([],c,3,day);assert.deepEqual(reviewState([review],c),{level:2,next:'2026-12-05',reviewed:true,grade:3});
});
class Bucket {
  map=new Map();
  async get(k){const v=this.map.get(k);return v&&{etag:v.etag,json:async()=>JSON.parse(v.body),size:v.body.length,body:v.body,writeHttpMetadata:h=>h.set('Content-Type','text/plain')};}
  async put(k,body,options={}){const old=this.map.get(k),cond=options.onlyIf;if(cond?.etagDoesNotMatch==='*'&&old||cond?.etagMatches&&cond.etagMatches!==old?.etag)return null;
    const v={etag:crypto.randomUUID(),body:typeof body==='string'?body:await new Response(body).text()};this.map.set(k,v);return v;}
  async delete(k){this.map.delete(k);}
}
test('three separate profiles, invite consumption, conflicting edits and private files',async()=>{
  const env={PRIVATE:new Bucket()},origin='https://museslife.example';
  const call=(path,method='GET',body,token='',extra={})=>api(new Request(origin+'/api/'+path,{method,headers:{Origin:origin,Cookie:token,...extra},body:body===undefined?null:typeof body==='string'?body:JSON.stringify(body)}),env);
  const tokens=[];
  for(const p of ['1','2','3']){
    const code=crypto.randomUUID();await env.PRIVATE.put('setup/'+p,JSON.stringify({hash:createHash('sha256').update(code).digest('hex')}));
    const data={profile:p,code,password:'sample-unit-passphrase'};
    const claim=await call('claim','POST',data);assert.equal(claim.status,200);
    tokens.push(claim.headers.get('set-cookie').split(';')[0]);assert.equal((await call('claim','POST',data)).status,403);
  }
  assert.equal((await call('records')).status,401);
  const edit={changes:[{id:'x',base:0,value:{id:'x',type:'note',title:'Private'}}]};
  assert.equal((await call('records','PATCH',edit,tokens[0])).status,200);
  assert.equal((await call('records','PATCH',edit,tokens[0])).status,409);
  for(const t of tokens.slice(1))assert.deepEqual(await (await call('records','GET',undefined,t)).json(),{records:[]});
  const id=crypto.randomUUID();
  assert.equal((await call('media/'+id,'PUT','test',tokens[0],{'content-length':'4','content-type':'text/plain'})).status,201);
  assert.equal((await call('media/'+id,'GET',undefined,tokens[1])).status,404);
  assert.equal((await call('records','PATCH',edit,tokens[0],{origin:'https://other.example'})).status,403);
  await call('logout','POST',{},tokens[0]);assert.equal((await call('me','GET',undefined,tokens[0])).status,401);
});
import {sleepSlice,sleepDuration,sleepEndDate,sleepDayMinutes,classicDay} from '../public/model.js';
import {convertSnapshot} from '../legacy.js';
test('sleep crosses midnight and training calendar stops at day 90',()=>{
 const r={type:'log',kind:'Uyku',date:'2026-11-30',time:'23:45',until:'07:15'};
 assert.deepEqual(sleepSlice(r,'2026-11-30'),{time:'23:45',duration:15});
 assert.deepEqual(sleepSlice(r,'2026-12-01'),{time:'00:00',duration:435});
 assert.equal(sleepSlice(r,'2026-12-02'),null);assert.deepEqual(classicDay(1),[1,12]);assert.deepEqual(classicDay(91),[]);
});
test('migration preserves stable identifiers, notes, media deduplication and counter history',async()=>{
 const sample={state:{habits:{'2026-12-01':{Water:2}},tasks:[{id:'a',title:'One',done:true,date:'2026-12-01'}],mxNotes:{books:[{id:'n',title:'Book',pages:[{id:'p',text:'Notes'}]}]}},media:{x:{hash:'a'.repeat(64),type:'image/gif'},y:{hash:'a'.repeat(64),type:'image/gif'}}};
 const a=await convertSnapshot(sample);assert.deepEqual(a,await convertSnapshot(sample));assert.equal(a.files.length,1);assert.equal(a.rows.find(x=>x.type==='note').body,'Notes');assert.equal(a.rows.find(x=>x.kind==='Sayaç').amount,2);
});

test('sleep uses actual dates, splits midnight and counts overlaps only once',()=>{
 const day='2026-12-03',row={type:'log',kind:'Uyku',date:day,time:'04:00',until:'14:00'};
 assert.equal(sleepEndDate(row),day);assert.equal(sleepDuration(row),600);
 assert.deepEqual(sleepSlice(row,day),{time:'04:00',duration:600});
 assert.equal(sleepSlice(row,'2026-12-02'),null);assert.equal(sleepSlice(row,'2026-12-04'),null);
 const overnight={...row,date:'2026-12-02',time:'23:00',until:'07:00',untilDate:day};
 assert.equal(sleepDuration(overnight),480);assert.equal(sleepDayMinutes([overnight],'2026-12-02'),60);
 assert.equal(sleepDayMinutes([overnight,row],day),840);
 assert.equal(sleepDuration({...row,untilDate:'2026-12-02'}),0);
 assert.equal(sleepDuration({...row,until:'04:00'}),0);
 assert.equal(sleepDuration({...row,until:'04:00',untilDate:'2026-12-04'}),1440);
 assert.deepEqual(sleepSlice({...row,untilDate:'2026-12-04'},'2026-12-04'),{time:'00:00',duration:840});
 assert.equal(sleepDuration({...row,time:'24:00'}),0);
});

import {dateKey,timeKey,agendaHours,sleepWeek} from '../public/model.js';
test('Istanbul midnight begins a new day and agenda always starts at zero',()=>{
 assert.equal(dateKey(new Date('2026-12-03T20:59:00Z')),'2026-12-03');
 assert.equal(dateKey(new Date('2026-12-03T21:00:00Z')),'2026-12-04');
 assert.equal(timeKey(new Date('2026-12-03T21:00:00Z')),'00:00');
 assert.deepEqual(agendaHours(),Array.from({length:24},(_,i)=>i));
 const r={type:'log',kind:'Uyku',date:'2026-12-03',time:'23:30',until:'08:00'};
 assert.equal(sleepDayMinutes([r],'2026-12-03'),30);assert.equal(sleepDayMinutes([r],'2026-12-04'),480);
 assert.equal(sleepWeek([r],'2026-12-04').at(-1).minutes,480);
 const after={...r,date:'2026-12-04',time:'02:00',until:'10:00'};
 assert.equal(sleepDayMinutes([after],'2026-12-03'),0);assert.equal(sleepDayMinutes([after],'2026-12-04'),480);
});

test('very hard returns after exactly ten minutes, including Istanbul midnight; old dates stay intact',()=>{
 const day='2026-12-05',c={id:'c',date:day},now=Date.parse('2026-12-05T20:55:00Z');
 const hard=reviewCard([],c,1,day,now);
 assert.equal(hard.dueAt,now+600000);assert.equal(hard.next,'2026-12-06');
 assert.equal(reviewState([hard],c).reviewed,true);
 assert.equal(reviewDue([hard],c,now+599999),false);
 assert.equal(reviewDue([hard],c,now+600000),true);
 const again=reviewCard([hard],c,1,'2026-12-06',now+600000);
 assert.equal(reviewDue([hard,again],c,now+600000),false);
 const easy=reviewCard([hard],c,3,'2026-12-06',now+600001);
 assert.equal(easy.dueAt,undefined);assert.equal(easy.next,'2026-12-09');
 assert.equal(reviewDue([hard,easy],c,now+1200000),false);
 const legacy={type:'review',ref:c.id,grade:1,level:0,at:now,next:'2026-12-07'};
 assert.equal(reviewDue([legacy],c,now+600000),false);
 assert.equal(reviewDue([legacy],c,Date.parse('2026-12-06T21:00:00Z')),true);
 const daytime=reviewCard([],c,1,day,Date.parse('2026-12-05T10:00:00Z'));
 assert.equal(daytime.next,day);assert.equal(reviewDue([daytime],c,daytime.dueAt-1),false);
 assert.equal(reviewDue([daytime],c,daytime.dueAt),true);
});
