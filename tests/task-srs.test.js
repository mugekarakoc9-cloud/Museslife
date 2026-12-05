import test from 'node:test';
import assert from 'node:assert/strict';
import {taskSrsDates,taskSrsChanges} from '../public/model.js';
const task={id:'a',type:'task',title:'English File',date:'2026-12-05',time:'23:40',duration:15,taskSrsGrade:1};
let i=0;const uid=()=> 'review_'+(++i);
test('five grades and Istanbul midnight, offsets relative to end',()=>{
  assert.deepEqual([1,2,3,4,5].map(g=>taskSrsDates(task,g).length),[8,7,6,5,4]);
  assert.deepEqual(taskSrsDates(task)[0],{step:1,date:'2026-12-06',time:'00:05',offset:0});
  assert.equal(taskSrsDates(task)[1].date,'2026-12-06');
  assert.equal(taskSrsDates({...task,time:''},2)[0].time,'');
  assert.deepEqual(taskSrsDates({...task,taskSrsParent:'x'}),[]);
});
test('ordinary review tasks, idempotent unchanged edits, reschedule and preserve history',()=>{
  const first=taskSrsChanges([],null,task,uid);
  assert.equal(first.values.length,9);
  const children=first.values.slice(1);
  assert.ok(children.every(x=>x.taskSrsParent==='a'&&x.type==='task'&&!x.sourceRef&&!x.goal&&!x.done));
  assert.equal(taskSrsChanges(children,task,task,uid).values.length,1);
  children[0].done=true;
  const next={...task,taskSrsGrade:5};
  const changed=taskSrsChanges(children,task,next,uid);
  assert.equal(changed.removes.length,7);
  assert.ok(!changed.removes.includes(children[0].id));
  assert.equal(changed.values.length,5);
  const disabled=taskSrsChanges(children,task,{...task,taskSrsGrade:0},uid);
  assert.equal(disabled.removes.length,7);
});
