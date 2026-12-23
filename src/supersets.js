import {addSessionExercise} from './workoutOperations.js';

export function sessionSupersets(session){
 const ids=new Set(session.exercises.map(exercise=>exercise.id));
 return (session.supersets||[]).filter(group=>group.exerciseIds.length===2&&group.exerciseIds[0]!==group.exerciseIds[1]&&group.exerciseIds.every(id=>ids.has(id)));
}

export function pairSessionExercises(db,sessionId,firstId,secondId){
 const session=db.sessions.find(value=>value.id===sessionId);
 if(!session)throw Error('Workout session no longer exists.');
 const first=session.exercises.find(exercise=>exercise.id===firstId);
 const second=session.exercises.find(exercise=>exercise.id===secondId);
 if(!first||!second||firstId===secondId)throw Error('Choose two different exercises in this session.');
 const groups=sessionSupersets(session);
 if(groups.some(group=>group.exerciseIds.includes(firstId)||group.exerciseIds.includes(secondId)))throw Error('Unpair the existing superset before pairing these exercises.');
 const exercises=session.exercises.filter(exercise=>exercise.id!==secondId);
 exercises.splice(exercises.indexOf(first)+1,0,second);
 const group={id:globalThis.crypto.randomUUID(),exerciseIds:[firstId,secondId]};
 return {...db,sessions:db.sessions.map(value=>value.id===sessionId?{...value,exercises,supersets:[...groups,group]}:value)};
}

export function unpairSessionExercises(db,sessionId,groupId){
 return {...db,sessions:db.sessions.map(session=>session.id===sessionId?{...session,supersets:(session.supersets||[]).filter(group=>group.id!==groupId)}:session)};
}

export function addSessionSuperset(db,sessionId,firstName,secondName){
 if(!firstName.trim()||!secondName.trim())throw Error('Enter both exercise names.');
 let next=db;
 const ids=[];
 for(const name of [firstName,secondName]){
  const definition=db.exerciseLibrary?.find(exercise=>exercise.name.toLowerCase()===name.trim().toLowerCase()&&!exercise.archived);
  next=addSessionExercise(next,sessionId,name,false,definition);
  const session=next.sessions.find(value=>value.id===sessionId);
  if(!session)throw Error('Workout session no longer exists.');
  ids.push(session.exercises.at(-1).id);
 }
 return pairSessionExercises(next,sessionId,...ids);
}
