import test from 'node:test';
import assert from 'node:assert/strict';
import {searchEmoji,norm} from '../public/media-picker.js';
test('Turkish and English fish queries include fish and fishing',()=>{for(const q of ['balık','BALIK','fish'])assert.ok(searchEmoji(q).some(x=>x.emoji==='🐟'));assert.ok(searchEmoji('balık').some(x=>x.emoji==='🎣'));});
test('categories and accents filter without changing catalogue',()=>{assert.equal(norm('ÇİÇEK'),'cicek');assert.ok(searchEmoji('çiçek','Doğa').length);assert.equal(searchEmoji('balık','Doğa').length,0);assert.ok(searchEmoji().length>100);});
