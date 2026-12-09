import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundled=await build({stdin:{contents:"export * from './lib/playground-games';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const {clockHands,clockLabel,clockMissions,patternForRound}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
assert.deepEqual(clockHands(12,0),{hour:0,minute:0});
assert.deepEqual(clockHands(3,30),{hour:105,minute:180});
assert.deepEqual(clockHands(9,45),{hour:292.5,minute:270});
assert.equal(clockLabel(12,0),'12시 정각');assert.equal(clockLabel(7,30),'7시 30분');
assert.ok(clockMissions.every(({hour,minute})=>hour>=1&&hour<=12&&minute>=0&&minute<=55&&minute%5===0));
const expected=[9,25,5,50,'triangle','triangle','star','square'];
for(let round=0;round<80;round++){
 const task=patternForRound(round);assert.equal(new Set(task.choices).size,4);assert.ok(task.choices.includes(task.correct));assert.equal(task.choices.filter(v=>v===task.correct).length,1);assert.ok(task.sequence.length>=4);assert.ok(task.hint&&task.explanation);
 if(round<8)assert.equal(task.correct,expected[round]);
 if(typeof task.correct==='number'){assert.ok(task.sequence.every(v=>typeof v==='number'&&v>=0));assert.ok(task.choices.every(v=>typeof v==='number'&&v>=0));}
}
assert.equal(patternForRound(8).correct,10);
assert.equal(patternForRound(16).correct,11);
console.log('PASS: clock hour/minute geometry, valid clock missions, 80 pattern rounds with unique choices and one correct answer, changing number variants.');
