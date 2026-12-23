import React,{useState} from 'react';
import {addSessionSuperset,pairSessionExercises,sessionSupersets,unpairSessionExercises} from './supersets';

export default function SupersetControls({db,session,changeExercise}){
 const [mode,setMode]=useState('existing');
 const [first,setFirst]=useState('');
 const [second,setSecond]=useState('');
 const [firstName,setFirstName]=useState('');
 const [secondName,setSecondName]=useState('');
 const groups=sessionSupersets(session);
 const paired=new Set(groups.flatMap(group=>group.exerciseIds));
 const available=session.exercises.filter(exercise=>!paired.has(exercise.id));
 const apply=()=>{
  const action=mode==='existing'?
   value=>pairSessionExercises(value,session.id,first,second):
   value=>addSessionSuperset(value,session.id,firstName,secondName);
  if(changeExercise(action)){
   setFirst('');setSecond('');setFirstName('');setSecondName('');
  }
 };
 return <details className="superset-controls">
  <summary>Supersets{groups.length?' · '+groups.length:''}</summary>
  <p className="muted">Alternate between the two exercises each round. Superset changes apply to this session.</p>
  {groups.map((group,index)=><div className="between" key={group.id}>
   <span>Superset {String.fromCharCode(65+index)} · {group.exerciseIds.map(id=>session.exercises.find(exercise=>exercise.id===id).name).join(' + ')}</span>
   <button type="button" className="textbtn" onClick={()=>changeExercise(value=>unpairSessionExercises(value,session.id,group.id))}>Unpair superset {String.fromCharCode(65+index)}</button>
  </div>)}
  <label>Superset action<select aria-label="Superset action" value={mode} onChange={event=>setMode(event.target.value)}>
   <option value="existing">Pair existing exercises</option><option value="new">Add two exercises</option>
  </select></label>
  <div className="formgrid">
   {mode==='existing'?<>
    <label>First exercise<select aria-label="First superset exercise" value={available.some(exercise=>exercise.id===first)?first:''} onChange={event=>setFirst(event.target.value)}><option value="">Choose exercise</option>{available.map(exercise=><option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</select></label>
    <label>Second exercise<select aria-label="Second superset exercise" value={available.some(exercise=>exercise.id===second)?second:''} onChange={event=>setSecond(event.target.value)}><option value="">Choose exercise</option>{available.map(exercise=><option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</select></label>
   </>:<>
    <label>First exercise<input aria-label="First new superset exercise" list="saved-exercise-names" value={firstName} onChange={event=>setFirstName(event.target.value)}/></label>
    <label>Second exercise<input aria-label="Second new superset exercise" list="saved-exercise-names" value={secondName} onChange={event=>setSecondName(event.target.value)}/></label>
   </>}
  </div>
  <button type="button" className="secondary" onClick={apply}>{mode==='existing'?'Pair exercises':'Add superset'}</button>
 </details>;
}
