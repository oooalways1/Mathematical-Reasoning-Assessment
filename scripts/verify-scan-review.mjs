import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './lib/scan-review';export {scoreEvaluation} from './lib/evaluations';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const items=[{id:'q1',number:1,type:'short',answers:['4']},{id:'q2',number:2,type:'short',answers:['12']},{id:'q3',number:3,type:'choice',choiceCount:4,answers:['2']},{id:'q4',number:4,type:'matching',leftOptions:['a','b'],rightOptions:['가','나'],answers:['1-가,2-나']}];
const answers={q1:'16',q2:'',q3:'2',q4:'1-가'},reviewed={};
assert.deepEqual(api.scanReviewSummary(items,answers,reviewed),{remaining:4,reviewed:0,blank:1,ready:false});
assert.equal(api.canConfirmScanAnswer(items[3],answers.q4),false);
assert.equal(api.canConfirmScanAnswer(items[2],'정답: 2'),false);
assert.equal(api.canConfirmScanAnswer(items[0],''),false);
answers.q1='4';reviewed.q1={value:'4',blank:false};
reviewed.q2={value:'',blank:false};assert.equal(api.isScanAnswerReviewed(items[1],answers,reviewed),false);
reviewed.q2={value:'',blank:true};assert.equal(api.isScanAnswerReviewed(items[1],answers,reviewed),true);
reviewed.q3={value:'2',blank:false};reviewed.q4={value:'1-가',blank:false};
assert.equal(api.scanReviewSummary(items,answers,reviewed).ready,false);
answers.q4='1-가,2-나';reviewed.q4={value:answers.q4,blank:false};assert.equal(api.scanReviewSummary(items,answers,reviewed).ready,true);
answers.q1='5';assert.equal(api.isScanAnswerReviewed(items[0],answers,reviewed),false);
answers.q2='12';assert.equal(api.isScanAnswerReviewed(items[1],answers,reviewed),false);
answers.q1='4';reviewed.q1={value:'4',blank:false};reviewed.q2={value:'12',blank:false};
assert.equal(api.scanReviewSummary(items,answers,reviewed).ready,true);
const form={title:'로컬 검증',code:'review',grade:1,items:items.map(item=>({...item,choiceCount:item.choiceCount??4,domain:'수와 연산',guidance:'',topic:'가상 문항'}))};
assert.equal(api.scoreEvaluation(form,answers).totalScore,100);
answers.q2='';reviewed.q2={value:'',blank:true};assert.equal(api.scanReviewSummary(items,answers,reviewed).ready,true);assert.equal(api.scoreEvaluation(form,answers).totalScore,75);
delete reviewed.q3;assert.equal(api.scanReviewSummary(items,answers,reviewed).ready,false);
assert.equal(api.scanReviewSummary([],{},{}).ready,false);
// Missing or incorrect OCR confidence flags never mark any answer as reviewed.
const messyItems=Array.from({length:20},(_,i)=>({id:'q'+(i+1),number:i+1,type:'short'}));
const messyAnswers={q1:'16',q3:'융',q7:'75',q16:'으',q18:'0',q20:'AQ'};
assert.deepEqual(api.scanReviewSummary(messyItems,messyAnswers,{}),{remaining:20,reviewed:0,blank:14,ready:false});
console.log('PASS: OCR drafts require review of every item, missing answers require explicit blank confirmation, edits invalidate review, incomplete choice/matching cannot be confirmed, and only corrected answers are graded.');

// Bulk confirmation must skip blank/invalid answers and remain invalidated by later edits.
const bulkItems=[...items],bulkAnswers={q1:'4',q2:'',q3:'99',q4:'1-가'};
const bulk=api.confirmScanAnswers(bulkItems,bulkAnswers,{},['q1','q2','q3','q4','unknown','q1']);
assert.deepEqual(Object.keys(bulk),['q1']);assert.equal(bulk.q1.blank,false);
bulkAnswers.q1='5';assert.equal(api.isScanAnswerReviewed(bulkItems[0],bulkAnswers,bulk),false);
console.log('PASS: bulk confirmation excludes blanks, incomplete matching, invalid choices and unknown IDs; later edits require confirmation again.');
