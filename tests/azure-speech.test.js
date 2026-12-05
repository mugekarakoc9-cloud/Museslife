import test from 'node:test';
import assert from 'node:assert/strict';
import {wav16} from '../public/azure-speech.js';
test('WAV mono PCM header and sample count',async()=>{const b=await wav16([new Float32Array(48000).fill(.5)],48000).arrayBuffer();const v=new DataView(b);assert.equal(b.byteLength,32044);assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint16(22,true),1);assert.equal(v.getInt16(44,true),16383);});
