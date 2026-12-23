import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb,makeSession,DAY} from '../fixtures.js';
import {validateProfileDb} from '../../src/backupSafety.js';
import {validCloudSnapshot} from '../../src/syncMerge.js';
import {buildStrengthHistory} from '../../src/exerciseCatalog.js';
import {personalRecords,previousPerformance} from '../../src/trainingStats.js';
import {weeklySummary} from '../../src/trends.js';

test('valid holds count as completed and appear in previous performance without contributing reps, volume, or strength records',()=>{
 const session=makeSession();
 const name=session.exercises[0].name;
 session.exercises[0].sets=[
  {setType:'isometric',weight:300,reps:1,durationSeconds:30.5,rpe:9},
  {setType:'isometric',weight:'',durationSeconds:20,rpe:''},
  {setType:'isometric',weight:400,reps:1,durationSeconds:'',done:true},
  {setType:'reps',weight:125,reps:1,rpe:10},
  {weight:500,reps:1,rpe:10,done:false},
  {weight:100,reps:5,rpe:10,done:true},
 ];
 const db=makeDb({sessions:[session]});
 const summary=weeklySummary(db,DAY);
 assert.equal(summary.sets,4);
 assert.equal(summary.volume,625);
 const sets=previousPerformance(db,name,'2026-10-31').sets;
 assert.equal(sets.length,5);
 assert.equal(sets[0].durationSeconds,30.5);
 assert.equal(sets[1].durationSeconds,20);
 const {all}=personalRecords(db,name,DAY);
 assert.equal(all.count,2);
 assert.equal(all.single.value,125);
 assert.deepEqual(Object.values(buildStrengthHistory(db.sessions))[0],{[DAY]:125});
});

test('profile backups and cloud snapshots preserve hold duration and validate invalid set data',()=>{
 const session=makeSession();
 session.exercises[0].sets[0]={setType:'isometric',weight:0,durationSeconds:'42.5',rpe:'8.5'};
 const db=makeDb({sessions:[session]});
 const backup=validateProfileDb(JSON.parse(JSON.stringify(db)));
 assert.deepEqual(backup.sessions,db.sessions);
 const snapshot={profileState:{profiles:[{id:'example'}]},profileData:{example:backup}};
 assert.equal(validCloudSnapshot(snapshot),true);
 const set=backup.sessions[0].exercises[0].sets[0];
 for(const invalid of [-1,Infinity,'n/a']){
  set.durationSeconds=invalid;
  assert.throws(()=>validateProfileDb(backup),/Set duration/);
 }
 set.durationSeconds='';
 assert.equal(validCloudSnapshot(snapshot),true);
 set.setType='unknown';
 assert.throws(()=>validateProfileDb(backup),/Workout set type/);
});

test('drop rows retain their own effort and participate in rep volume and records after backup restore',()=>{
 const session=makeSession();
 session.exercises[0].sets=[
  {setType:'reps',weight:100,reps:8,rpe:8},
  {setType:'drop',weight:75,reps:10,rpe:9},
  {setType:'drop',weight:50,reps:12,rpe:10},
 ];
 const db=validateProfileDb(JSON.parse(JSON.stringify(makeDb({sessions:[session]}))));
 assert.equal(weeklySummary(db,DAY).sets,3);
 assert.equal(weeklySummary(db,DAY).volume,2150);
 assert.equal(personalRecords(db,session.exercises[0].name,DAY).all.repPRs[10].value,75);
 const previous=previousPerformance(db,session.exercises[0].name,'2026-10-31');
 assert.equal(previous.sets[1].setType,'drop');
 assert.equal(previous.sets[1].rpe,9);
});
