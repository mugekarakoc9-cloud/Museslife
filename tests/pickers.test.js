import test from 'node:test';
import assert from 'node:assert/strict';
import {wrap} from '../public/pickers.js';
test('clock wheels wrap in both directions without altering date',()=>{
 assert.equal(wrap(24,24),0);assert.equal(wrap(-1,24),23);
 assert.equal(wrap(60,60),0);assert.equal(wrap(-1,60),59);
 assert.equal(wrap(65,60),5);assert.equal(wrap(-62,60),58);
});
