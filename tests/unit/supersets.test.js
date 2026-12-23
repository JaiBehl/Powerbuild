import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb,makeSession} from '../fixtures.js';
import {pairSessionExercises,unpairSessionExercises,addSessionSuperset} from '../../src/supersets.js';
import {removeSessionExercise} from '../../src/workoutOperations.js';
import {validateProfileDb} from '../../src/backupSafety.js';

test('pairing moves whole exercises together, keeps other sessions and templates, and unpairing keeps sets',()=>{
 const session=makeSession(),other=makeSession('Push A','2026-10-29');
 session.exercises[2].notes='Synthetic cue';
 session.exercises[2].sets[0]={weight:100,reps:8,rpe:8,done:true};
 const db=makeDb({sessions:[session,other]}),before=structuredClone(db);
 const [first,,second]=session.exercises;
 const next=pairSessionExercises(db,session.id,first.id,second.id);
 assert.deepEqual(db,before);
 assert.deepEqual(next.sessions[0].exercises[1],second);
 assert.deepEqual(next.templates,db.templates);
 assert.deepEqual(next.sessions[1],other);
 assert.doesNotThrow(()=>validateProfileDb(JSON.parse(JSON.stringify(next))));
 assert.throws(()=>pairSessionExercises(next,session.id,first.id,second.id),/Unpair/);
 const unpaired=unpairSessionExercises(next,session.id,next.sessions[0].supersets[0].id);
 assert.deepEqual(unpaired.sessions[0].exercises,next.sessions[0].exercises);
 assert.equal(unpaired.sessions[0].supersets.length,0);
 const removed=removeSessionExercise(next,session.id,first.id);
 assert.equal(removed.sessions[0].supersets.length,0);
 assert.deepEqual(removed.sessions[0].exercises[0],second);
});

test('adding a superset is atomic and uses independent saved exercise defaults',()=>{
 const session=makeSession(),db=makeDb({sessions:[session]});
 assert.throws(()=>addSessionSuperset(db,session.id,'Synthetic curl',''),/both/);
 const next=addSessionSuperset(db,session.id,'Synthetic curl','Synthetic extension');
 assert.equal(db.sessions[0].exercises.length,session.exercises.length);
 const added=next.sessions[0].exercises.slice(-2);
 assert.equal(next.sessions[0].supersets.length,1);
 assert.deepEqual(next.sessions[0].supersets[0].exerciseIds,added.map(exercise=>exercise.id));
 assert.notEqual(added[0].sets,added[1].sets);
 assert.doesNotThrow(()=>validateProfileDb(next));
});

test('concurrent superset edits require a choice while unrelated device changes still merge',async()=>{
 const {mergeCloudSnapshots,validCloudSnapshot}=await import('../../src/syncMerge.js');
 const session=makeSession();
 const db=makeDb({sessions:[session]});
 const wrap=value=>({profileState:{profiles:[{id:'test',name:'Synthetic'}]},profileData:{test:value}});
 const [first,second,third]=session.exercises;
 const local=pairSessionExercises(db,session.id,first.id,second.id);
 const remote=pairSessionExercises(db,session.id,first.id,third.id);
 const conflict=mergeCloudSnapshots(wrap(db),wrap(local),wrap(remote));
 assert.ok(conflict.conflicts.some(path=>path.endsWith('.supersets')));
 assert.equal(validCloudSnapshot(conflict.snapshot),true);
 const unrelated=structuredClone(db);
 unrelated.weights.push({date:'2026-10-30',weight:180});
 const merged=mergeCloudSnapshots(wrap(db),wrap(local),wrap(unrelated));
 assert.deepEqual(merged.conflicts,[]);
 assert.equal(validCloudSnapshot(merged.snapshot),true);
 assert.equal(merged.snapshot.profileData.test.sessions[0].supersets.length,1);
 assert.equal(merged.snapshot.profileData.test.weights.length,1);
});
