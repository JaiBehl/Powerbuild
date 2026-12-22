import test from 'node:test';import assert from 'node:assert/strict';
import {makeDb} from '../fixtures.js';
import {mergeHistoricalImport,normalizeHistoricalImport} from '../../src/historicalImport.js';
import {saveRecoveryPoint,listRecoveryPoints} from '../../src/recovery.js';
import {validateProfileDb} from '../../src/backupSafety.js';
const archive=(reps=5)=>({format:'powerbuild-historical-import-v1',metadata:{importId:'batch'},sessions:[{date:'2026-01-01',notes:'Source',exercises:[{name:'Bench',sets:[{weight:100,reps,done:true}]}]}],weights:[{date:'2026-01-01',weight:180}]});
test('missing IDs become stable and fractional reps floor without mutating source',()=>{const raw=archive(5.9),a=normalizeHistoricalImport(raw);assert.equal(a.sessions[0].exercises[0].sets[0].reps,5);assert.equal(raw.sessions[0].exercises[0].sets[0].reps,5.9);assert.deepEqual(normalizeHistoricalImport(raw),a);});
test('correction updates owned sets while plain merge keeps them',()=>{const db=mergeHistoricalImport(makeDb(),archive()).db;assert.equal(mergeHistoricalImport(db,archive(8)).db.sessions[0].exercises[0].sets[0].reps,5);assert.equal(mergeHistoricalImport(db,archive(8),{mode:'correct'}).db.sessions[0].exercises[0].sets[0].reps,8);});
test('correction removes discarded batch records while preserving manual work and other data',()=>{let db=mergeHistoricalImport(makeDb(),archive()).db;db.sessions[0].exercises.push({id:'manual',name:'Manual curl',sets:[]});db.calories=[{date:'2026-01-01',items:[{id:'keep'}]}];const empty={...archive(),sessions:[],weights:[]};const a=mergeHistoricalImport(db,empty,{mode:'correct',removeMissing:true}).db;assert.equal(a.sessions[0].exercises[0].name,'Manual curl');assert.equal(a.weights.length,0);assert.deepEqual(a.calories,db.calories);});
test('unowned same-name data and unrelated batches are never corrected by default',()=>{const db=makeDb({sessions:[{id:'manual',date:'2026-01-01',notes:'Keep',exercises:[{id:'x',name:'Bench',sets:[{weight:50,reps:4}]}]}]});assert.equal(mergeHistoricalImport(db,archive(10),{mode:'correct'}).db.sessions[0].exercises[0].sets[0].reps,4);});
test('legacy marked sessions require explicit opt-in for correction',()=>{const db=makeDb({sessions:[{id:'old',date:'2026-01-01',notes:'[Apple Notes import: batch / 2026-01-01]',exercises:[{id:'x',name:'Bench',sets:[{weight:50,reps:4}]}]}]});assert.equal(mergeHistoricalImport(db,archive(10),{mode:'correct',includeLegacy:true}).db.sessions[0].exercises[0].sets[0].reps,10);});
test('corrected import repeats without data or note duplication',()=>{const a=mergeHistoricalImport(makeDb(),archive()).db,b=mergeHistoricalImport(a,archive(10),{mode:'correct'}).db;assert.deepEqual(mergeHistoricalImport(b,archive(10),{mode:'correct'}).db,b);});
test('real calendar dates and finite sets are validated',()=>{const a=archive();a.sessions[0].date='2026-02-30';assert.throws(()=>normalizeHistoricalImport(a));const b=archive();b.sessions[0].exercises[0].sets[0].weight='NaN';assert.throws(()=>normalizeHistoricalImport(b));});
test('historical RPE cannot create a profile that fails backup validation',()=>{
 for(const rpe of [-1,Infinity,'Infinity','invalid',true,{},[]]){
  const raw=archive();raw.sessions[0].exercises[0].sets[0].rpe=rpe;const before=structuredClone(raw),db=makeDb();
  assert.throws(()=>mergeHistoricalImport(db,raw),/Imported set RPE/);
  assert.deepEqual(raw,before);assert.deepEqual(db,makeDb());
 }
 for(const rpe of [undefined,null,'',0,8.5,'9.5',11]){
  const raw=archive();raw.sessions[0].exercises[0].sets[0].rpe=rpe;
  const db=mergeHistoricalImport(makeDb(),raw).db;
  assert.equal(db.sessions[0].exercises[0].sets[0].rpe,rpe);
  assert.doesNotThrow(()=>validateProfileDb(JSON.parse(JSON.stringify(db))));
 }
});
test('recovery snapshots are independent and storage failure blocks replacement',()=>{const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};const db=makeDb();saveRecoveryPoint('profile:test','Before import',db,storage);db.weights.push({date:'2026-01-01',weight:190});assert.equal(listRecoveryPoints('profile:test',storage)[0].data.weights.length,0);assert.throws(()=>saveRecoveryPoint('x','Test',db,{getItem:()=>null,setItem:()=>{throw Error('quota');}}),/Could not save a recovery/);});

test('historical imports reject duplicate workout IDs across dates, including generated ID collisions',()=>{
 const raw=archive();raw.sessions[0].id='shared';raw.sessions.push({...structuredClone(raw.sessions[0]),date:'2026-01-02'});
 assert.throws(()=>normalizeHistoricalImport(raw),/workout identifiers must be unique/);
 delete raw.sessions[0].id;raw.sessions[1].id='import:batch:session:2026-01-01';
 assert.throws(()=>normalizeHistoricalImport(raw),/workout identifiers must be unique/);
});
test('historical merge rejects cross-date ID collisions without mutation but retains same-date identity and repeat safety',()=>{
 const db=makeDb({sessions:[{id:'shared',date:'2025-12-31',notes:'Manual note',exercises:[]}]});
 const before=structuredClone(db),raw=archive();raw.sessions[0].id='shared';
 assert.throws(()=>mergeHistoricalImport(db,raw),/conflict with existing workouts/);assert.deepEqual(db,before);
 raw.sessions[0].date='2025-12-31';raw.sessions[0].id='incoming-different-id';
 const merged=mergeHistoricalImport(db,raw).db;
 assert.equal(merged.sessions[0].id,'shared');assert.match(merged.sessions[0].notes,/Manual note/);
 assert.deepEqual(mergeHistoricalImport(merged,raw).db,merged);
});

test('historical import rejects set data that cannot be restored from a profile backup',()=>{
 const db=makeDb();
 for(const [fields,error] of [
  [{setType:'isometric',durationSeconds:-12},/Set duration in seconds/],
  [{setType:'isometric',durationSeconds:true},/Set duration in seconds/],
  [{setType:'unsupported'},/Workout set type/],
 ]){
  const raw=archive();
  Object.assign(raw.sessions[0].exercises[0].sets[0],fields);
  assert.throws(()=>mergeHistoricalImport(db,raw),error);
  assert.deepEqual(db,makeDb());
 }
 const raw=archive(0);
 const hold=raw.sessions[0].exercises[0].sets[0];
 Object.assign(hold,{setType:'isometric',durationSeconds:27.5,rpe:8.5});
 const saved=mergeHistoricalImport(db,raw).db;
 const restored=validateProfileDb(JSON.parse(JSON.stringify(saved)));
 assert.deepEqual(restored.sessions[0].exercises[0].sets[0],hold);
});
