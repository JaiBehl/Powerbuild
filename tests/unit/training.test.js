import test from 'node:test';import assert from 'node:assert/strict';
import {makeDb,makeSession} from '../fixtures.js';import {previousPerformance} from '../../src/trainingStats.js';
test('previous performance finds latest earlier entered movement across aliases',()=>{const a=makeSession('Push B','2026-10-28'),b=makeSession('Push A','2026-10-29');a.finished=true;a.exercises.find(e=>e.name==='Touch-and-go bench press').sets[0]={weight:180,reps:5,done:true};b.exercises[0].sets[0]={weight:190,reps:5,done:true};const result=previousPerformance(makeDb({sessions:[a,b]}),'Barbell bench press','2026-10-30');assert.equal(result.date,'2026-10-29');assert.equal(result.sets[0].weight,190);});
test('same-day/future sessions and incomplete sets are excluded',()=>{const a=makeSession('Push A','2026-10-30');a.finished=true;a.exercises[0].sets[0]={weight:180,reps:5,done:true};const db=makeDb({sessions:[a]});assert.equal(previousPerformance(db,'Barbell bench press','2026-10-30'),null);assert.equal(previousPerformance(db,'Paused bench press','2026-10-31'),null);a.exercises[0].sets[0].reps='';assert.equal(previousPerformance(db,'Barbell bench press','2026-10-31'),null);});

import {personalRecords} from '../../src/trainingStats.js';
const liftSession=(date,weight,reps,name='Barbell bench press')=>({date,exercises:[{name,sets:[{weight,reps,done:true}]}]});
test('actual singles and estimated multi-rep records remain separate',()=>{const db=makeDb({sessions:[liftSession('2026-01-01',225,1),liftSession('2026-10-29',200,5,'Touch-and-go bench press'),liftSession('2026-10-30',215,1)]});const r=personalRecords(db,'Barbell bench press','2026-10-30');assert.equal(r.all.single.value,225);assert.equal(r.recent.single.value,215);assert.equal(r.all.estimated.value,227.52884357392006);assert.equal(r.all.repPRs[5].value,200);});
test('future, failed and invalid sets never create PRs',()=>{const db=makeDb({sessions:[liftSession('2026-10-31',500,1),liftSession('2026-10-30',200,0),liftSession('2026-10-30',Infinity,5)]});assert.equal(personalRecords(db,'Barbell bench press','2026-10-30').all.count,0);});
test('equal records retain the first achievement date',()=>{const db=makeDb({sessions:[liftSession('2026-10-29',225,1),liftSession('2026-10-01',225,1)]});assert.equal(personalRecords(db,'Barbell bench press','2026-10-30').all.single.date,'2026-10-01');});

test('previous exercise notes follow movement and resistance without requiring finished sets',()=>{
 const old=makeSession('Push B','2026-10-28'),recent=makeSession('Push A','2026-10-29'),future=makeSession('Push A','2026-10-31');
 old.exercises.find(e=>e.name==='Touch-and-go bench press').notes='Older setup';
 recent.exercises[0].notes='  Synthetic setup cue\nSecond line  ';future.exercises[0].notes='Future cue';
 const db=makeDb({sessions:[old,recent,future]}),before=structuredClone(db);
 const result=previousPerformance(db,'Touch-and-go bench press','2026-10-30','external');
 assert.equal(result.date,'2026-10-29');assert.deepEqual(result.notes,['Synthetic setup cue\nSecond line']);assert.deepEqual(result.sets,[]);
 assert.equal(previousPerformance(db,'Barbell bench press','2026-10-30','bodyweight'),null);
 assert.deepEqual(db,before);
});

test('exercise notes survive session edits, reordering and validated backup round trips without entering templates',async()=>{
 const {editSessionExercise,moveSessionExercise}=await import('../../src/workoutOperations.js');
 const {normalizeProgram}=await import('../../src/programLibrary.js');const {validateProfileDb}=await import('../../src/backupSafety.js');
 const s=makeSession();s.exercises[0].notes='Synthetic dated cue';
 let db=normalizeProgram(makeDb({sessions:[s]}));const templates=structuredClone(db.templates);
 db=editSessionExercise(db,s.id,s.exercises[0].id,{range:'4–6'});db=moveSessionExercise(db,s.id,s.exercises[0].id,1);
 assert.equal(db.sessions[0].exercises[1].notes,'Synthetic dated cue');assert.deepEqual(db.templates,templates);
 assert.deepEqual(validateProfileDb(JSON.parse(JSON.stringify(db))),db);
});
