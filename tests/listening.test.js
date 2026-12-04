import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,confusionPairs,soundStats} from '../public/listening.js';
import {dictionary} from 'cmu-pronouncing-dictionary';
test('known sound contrasts, homophones and unknown spelling',()=>{
 assert.deepEqual(classify('ship','sheep',dictionary).edits,[['ɪ','iː']]);
 assert.deepEqual(classify('think','sink',dictionary).edits,[['θ','s']]);
 assert.equal(classify('write','right',dictionary).kind,'homophone');
 assert.equal(classify('ship','shppzzz',dictionary).kind,'unclassified');
});
test('repeated mistakes grouped, practice tracked separately',()=>{
 const r={type:'listening-confusion',expected:'ship',answer:'sheep',lang:'en-US',kind:'contrast',edits:[['ɪ','iː']],at:1};
 const rows=[r,{...r,at:2}];const p=confusionPairs(rows)[0];
 rows.push({type:'listening-practice',pair:p.key,correct:true});
 assert.equal(confusionPairs(rows)[0].count,2);assert.equal(confusionPairs(rows)[0].correct,1);
 assert.deepEqual(soundStats(rows),[['ɪ → iː',2]]);
});
