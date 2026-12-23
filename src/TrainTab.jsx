import SupersetControls from './SupersetControls';
import {sessionSupersets} from './supersets';
import {defaultEffortTarget,displayEffortTarget} from './effortTarget.js';
import ResistanceFields from './ResistanceFields';
import {isBodyweight} from './resistance';
import {createWorkoutSet,isIsometricSet,isSetComplete,repSetVolume,setTypes} from './workoutSets';
import {activeWorkoutNames,normalizeProgram} from './programLibrary';
import PreviousPerformance from './PreviousPerformance';
import {addSessionExercise,editSessionExercise,removeSessionExercise,moveSessionExercise} from './workoutOperations';
import React,{useState,useEffect} from 'react';
import {Dumbbell,Plus,Trash2,ChevronLeft,ChevronRight,ArrowUp,ArrowDown,Pencil} from 'lucide-react';
import {cycle,workouts,isoToday} from './data';
import {fromDisplayWeight,toDisplayWeight,unitName} from './units';
import CalorieSection from './CalorieSection';
import useEditFocus from './useEditFocus';

function exercisePrescription(fields){
  return {
    name:fields.name.trim(),
    range:String(fields.range??'').trim()||'8–12',
    target:displayEffortTarget(String(fields.target??'').trim()||defaultEffortTarget),
    resistance:fields.resistance,
  };
}

export default function TrainTab({db,patch,date,setDate,scheduled,session,updateSession,start,showManual,setShowManual,manualType,setManualType,changeDate}){
  const [newExerciseName,setNewExerciseName]=useState('');
  const [editingExerciseId,setEditingExerciseId]=useState(null);
  const inlineEditorRef=useEditFocus(editingExerciseId);
  const [exerciseDraft,setExerciseDraft]=useState(null);
  const [updateFuture,setUpdateFuture]=useState(false);
  const [exerciseError,setExerciseError]=useState('');
  const [removalFallback,setRemovalFallback]=useState(null);
  useEffect(()=>{setUpdateFuture(false);setExerciseError('');setEditingExerciseId(null);setExerciseDraft(null);setRemovalFallback(null);},[session?.id]);
  const units=unitName(db.settings.units),available=activeWorkoutNames(db),selectedManual=available.includes(manualType)?manualType:available[0]||'';
  const supersets=session?sessionSupersets(session):[];
  const supersetDescription=exercise=>{
    const index=supersets.findIndex(group=>group.exerciseIds.includes(exercise.id));
    if(index<0)return exercise.range+' reps';
    const group=supersets[index];
    const partner=session.exercises.find(value=>value.id===group.exerciseIds.find(id=>id!==exercise.id));
    return 'Superset '+String.fromCharCode(65+index)+(group.exerciseIds.indexOf(exercise.id)+1)+' · '+partner.name+' · '+exercise.range+' reps';
  };
  const allSets=session?.exercises.flatMap(e=>e.sets)||[];
  const completedSets=allSets.filter(isSetComplete);
  const completed=completedSets.length;
  const total=allSets.length;
  const totalVolumeLb=completedSets.reduce((sum,set)=>sum+repSetVolume(set),0);
  const totalVolume=toDisplayWeight(totalVolumeLb,units,0);
  const editEx=(ei,fn)=>updateSession(s=>({...s,exercises:s.exercises.map((e,i)=>i===ei?fn(e):e)}));
  const editSet=(ei,si,changes)=>editEx(ei,e=>({...e,sets:e.sets.map((set,i)=>i===si?{...set,...changes}:set)}));
  const setCell=(ei,si,key,value)=>{
    if(value!==''&&(!Number.isFinite(Number(value))||Number(value)<0))return;
    const set=session.exercises[ei].sets[si];
    const startsAutomaticCompletion=set.setType===undefined&&(key==='weight'||key==='reps');
    editSet(ei,si,startsAutomaticCompletion?{setType:'reps',[key]:value}:{[key]:value});
  };
  const changeExercise=(fn,options)=>{try{const next=normalizeProgram(fn(db),{newEntryDate:new Date().toISOString()});if(patch(()=>next,options)===false)return false;setExerciseError('');return true;}catch(e){setExerciseError(e.message);}};
  const addExercise=()=>{
    const name=newExerciseName.trim();
    if(!name||!session)return;
    const definition=db.exerciseLibrary?.find(e=>e.name.toLowerCase()===name.toLowerCase());
    if(changeExercise(value=>addSessionExercise(value,session.id,name,updateFuture,definition))){
      setNewExerciseName('');
    }
  };
  const editExercise=(ei)=>{
    const ex=session.exercises[ei];
    if(editingExerciseId===ex.id){setEditingExerciseId(null);setExerciseDraft(null);return;}
    setEditingExerciseId(ex.id);
    const original=exercisePrescription({...ex,resistance:isBodyweight(ex)?'bodyweight':'external'});
    setExerciseDraft({...original,original});
    setExerciseError('');
  };
  const saveExercise=(ex)=>{
    if(!exerciseDraft)return;
    const prescription=exercisePrescription(exerciseDraft);
    if(!prescription.name){setExerciseError('Enter an exercise name.');return;}
    const changes=Object.fromEntries(Object.entries(prescription).filter(([key,value])=>value!==exerciseDraft.original[key]));
    const changingResistance=changes.resistance!==undefined&&changes.resistance!==(isBodyweight(ex)?'bodyweight':'external');
    if(changingResistance&&ex.sets.some(v=>isSetComplete(v)||Number(v.weight)>0||Number(v.reps)>0||Number(v.durationSeconds)>0)&&
      !confirm('Change how this exercise interprets weight? Existing numbers will be retained as '+
        (changes.resistance==='bodyweight'?'added weight':'external load')+'. A recovery copy will be saved.'))return;
    try{
      if(Object.keys(changes).length){
        const next=normalizeProgram(editSessionExercise(db,session.id,ex.id,changes,updateFuture),{newEntryDate:new Date().toISOString()});
        const applied=patch(()=>next,changingResistance?{checkpoint:'Before changing exercise resistance'}:undefined);
        if(applied===false)return;
      }
      setEditingExerciseId(null);
      setExerciseDraft(null);
      setExerciseError('');
    }catch(e){setExerciseError(e.message);}
  };
  const moveExercise=(exerciseId,direction)=>{
    if(!session)return;
    changeExercise(value=>moveSessionExercise(value,session.id,exerciseId,direction,updateFuture));
  };
  const removeExercise=(ei)=>{
    const ex=session.exercises[ei];
    if(!confirm('Remove '+ex.name+' from this session'+(updateFuture?' and future '+session.type+' workouts':'')+'?'))return;
    try{const next=normalizeProgram(removeSessionExercise(db,session.id,ex.id,updateFuture));if(patch(()=>next,{checkpoint:'Before removing session exercise'})===false)return;setRemovalFallback(null);setExerciseError('');if(editingExerciseId===ex.id){setEditingExerciseId(null);setExerciseDraft(null);}}
    catch(error){setExerciseError(error.message);if(updateFuture)setRemovalFallback({id:ex.id,name:ex.name});}
  };

  return <>
    <div className="datebar"><button className="iconbtn" onClick={()=>changeDate(-1)}><ChevronLeft/></button><input aria-label="Workout date" type="date" value={date} onChange={e=>setDate(e.target.value)}/><button className="iconbtn" onClick={()=>changeDate(1)}><ChevronRight/></button><button className="secondary" onClick={()=>setDate(isoToday())}>Today</button><span className="spacer"/><span className="muted">Planned: <b>{scheduled||'Rest day'}</b></span></div>
    {!session?<CalorieSection title={scheduled||'Recovery day'} description="Start your scheduled session or choose another workout for the selected date." summary={scheduled||'Rest day'} className="train-empty-section"><div className="heroicon"><Dumbbell size={28}/></div><p>{scheduled?'Ready to train? Start this session to record every working set.':'Your split has a rest day. You can still log a workout manually.'}</p>{scheduled&&<button className="primary" onClick={()=>start(scheduled)}><Plus size={17}/> Start {scheduled}</button>}<button className="textbtn" onClick={()=>setShowManual(!showManual)}>{showManual?'Hide options':'Start another workout'}</button>{showManual&&<div className="manual"><select aria-label="Workout to start" value={selectedManual} onChange={e=>setManualType(e.target.value)}>{available.map(c=><option key={c}>{c}</option>)}</select><button className="secondary" disabled={!selectedManual} onClick={()=>start(selectedManual)}>Start selected</button></div>}</CalorieSection>:<>
      <CalorieSection title="Session overview" description="Entries save automatically as you type. Track completed sets and external-load volume." summary={completed+' / '+total+' sets · '+'Autosaved'}>
      <div className="summary"><div className="metric"><small>SESSION</small><strong>{session.type}</strong></div><div className="metric"><small>SETS COMPLETED</small><strong>{completed}<span> / {total}</span></strong></div><div className="metric"><small>EXTERNAL-LOAD VOLUME</small><strong>{Number(totalVolume||0).toLocaleString()} <span>{units}</span></strong></div><div className="metric"><small>STATUS</small><strong>{'Autosaved'}</strong></div></div>
      <label className="weekpick"><input type="checkbox" checked={updateFuture} onChange={e=>setUpdateFuture(e.target.checked)}/> Apply exercise changes to future sessions</label>
      <p className="muted">Off: exercise edits and order changes affect this session only. On: also update the matching {session.type} template; existing workout logs stay unchanged.</p>
      {exerciseError&&<p className="error" role="alert">{exerciseError}</p>}{removalFallback&&<div className="actions"><p className="muted">The future template could not be updated. You can still remove {removalFallback.name} from this session.</p><button className="secondary" onClick={()=>{if(changeExercise(value=>removeSessionExercise(value,session.id,removalFallback.id,false),{checkpoint:'Before removing unlinked session exercise'}))setRemovalFallback(null);}}>Remove from this session only</button><button className="textbtn" onClick={()=>{setRemovalFallback(null);setExerciseError('');}}>Cancel removal</button></div>}
      <p className="muted">Rep sets count once weight and reps are entered. Holds count once hold time is entered. Volume uses logged weight × reps.</p><p className="muted">Log actual effort as RPE. For rep sets, 10 = no reps left, 9 = about 1, 8 = about 2, 7 = about 3.</p>
      <SupersetControls key={session.id} db={db} session={session} changeExercise={changeExercise}/>
      </CalorieSection>
      {session.exercises.map((e,ei)=><CalorieSection key={e.id??ei} collapseKey={'exercise:'+(e.templateId||e.id||e.name)} title={e.name} description={supersetDescription(e)+(e.target?' · '+displayEffortTarget(e.target):'')} summary={e.sets.filter(isSetComplete).length+' / '+e.sets.length+' sets'} className="train-exercise-section" headerActions={<div className="train-order-controls" role="group" aria-label={'Reorder '+e.name}><button type="button" className="iconbtn subtle" title="Move exercise up" aria-label={'Move '+e.name+' up'} disabled={ei===0} onClick={()=>moveExercise(e.id,-1)}><ArrowUp size={16}/></button><button type="button" className="iconbtn subtle" title="Move exercise down" aria-label={'Move '+e.name+' down'} disabled={ei===session.exercises.length-1} onClick={()=>moveExercise(e.id,1)}><ArrowDown size={16}/></button></div>}><div className="exhead"><span className="muted">Exercise controls</span><div className="exactions"><button type="button" className="textbtn" title="Add drop set" onClick={()=>editEx(ei,x=>({...x,sets:[...x.sets,{...createWorkoutSet(isBodyweight(x)?0:''),setType:'drop'}]}))}>Drop +</button><button className="iconbtn subtle" title="Add a set" onClick={()=>editEx(ei,x=>({...x,sets:[...x.sets,createWorkoutSet(isBodyweight(x)?0:'')]}))}><Plus size={18}/></button><button className="iconbtn subtle" title="Edit exercise" onClick={()=>editExercise(ei)}><Pencil size={15}/></button><button className="iconbtn subtle" title="Remove exercise" onClick={()=>removeExercise(ei)}><Trash2 size={15}/></button></div></div>
      {editingExerciseId===e.id&&exerciseDraft&&<div ref={inlineEditorRef} className="inline-exercise-editor">
        <div className="between"><strong>Edit exercise</strong><span className="muted">Changes are saved only when you select Save.</span></div>
        <div className="formgrid">
          <label>Exercise name<input aria-label="Edit exercise name" value={exerciseDraft.name} onChange={ev=>setExerciseDraft(d=>({...d,name:ev.target.value}))}/></label>
          <label>Rep range<input aria-label="Edit exercise rep range" value={exerciseDraft.range} onChange={ev=>setExerciseDraft(d=>({...d,range:ev.target.value}))}/></label>
          <label>RPE target<input aria-label="Edit exercise RPE target" value={exerciseDraft.target} onChange={ev=>setExerciseDraft(d=>({...d,target:ev.target.value}))}/></label>
        </div>
        <ResistanceFields resistance={exerciseDraft.resistance} defaults={false} onChange={changes=>setExerciseDraft(d=>({...d,...changes}))}/>
        <div className="actions">
          <button type="button" className="primary" onClick={()=>saveExercise(e)}>Save exercise</button>
          <button type="button" className="secondary" onClick={()=>{setEditingExerciseId(null);setExerciseDraft(null);setExerciseError('');}}>Cancel</button>
        </div>
        {exerciseError&&<p className="error" role="alert">{exerciseError}</p>}
      </div>}
      <PreviousPerformance db={db} name={e.name} date={date} units={units} resistance={isBodyweight(e)?'bodyweight':'external'}/>
      <details className="exercise-notes">
        <summary>Exercise note{typeof e.notes==='string'&&e.notes.trim()?' · Saved':''}</summary>
        <textarea aria-label={'Exercise note for '+e.name} rows={2} placeholder="Technique, setup, cues…" value={typeof e.notes==='string'?e.notes:''} onChange={ev=>editEx(ei,x=>({...x,notes:ev.target.value}))}/>
      </details>
      <div className="settable">
        <div className="setrow headings">
          <span>SET</span><span>{isBodyweight(e)?'ADDED WEIGHT':'WEIGHT'} ({units})</span>
          <span>{e.sets.some(isIsometricSet)?'REPS / SEC':'REPS'}</span><span>RPE</span><span>TYPE</span><span/>
        </div>
        {e.sets.map((set,si)=>{
          const hold=isIsometricSet(set),number=si+1,bodyweight=isBodyweight(e);
          const measure=hold?'durationSeconds':'reps';
          return <div className={'setrow '+(isSetComplete(set)?'isdone':'')} key={si}>
            <span className="setnum">{number}{set.tag&&<small>{set.tag}</small>}</span>
            <input type="number" min="0" step={units==='kg'?'0.5':'2.5'} aria-label={(bodyweight?'Added weight':'Weight')+' set '+number+' ('+units+')'} placeholder={bodyweight?'0':'—'} value={toDisplayWeight(set.weight,units,1)} onChange={ev=>setCell(ei,si,'weight',fromDisplayWeight(ev.target.value,units))}/>
            <input type="number" min="0" step={hold?'any':'1'} aria-label={(hold?'Hold time (seconds)':'Reps')+' set '+number} placeholder={hold?'sec':'—'} value={set[measure]??''} onChange={ev=>setCell(ei,si,measure,ev.target.value)}/>
            <input type="number" min="1" max="10" step="0.5" aria-label={'RPE set '+number} placeholder="—" value={set.rpe??''} onChange={ev=>setCell(ei,si,'rpe',ev.target.value)}/>
            <select className="set-type-select" data-set-type={set.setType} aria-label={'Set type for set '+number} title="Set type (Reps, isometric hold or drop set)" value={set.setType??'reps'} onChange={ev=>editSet(ei,si,{setType:ev.target.value})}>
              {Object.entries(setTypes).map(([type,label])=><option key={type} value={type}>{label}</option>)}
            </select>
            <button className="iconbtn subtle" title="Remove set" onClick={()=>editEx(ei,x=>({...x,sets:x.sets.filter((_,i)=>i!==si)}))}><Trash2 size={15}/></button>
          </div>;
        })}
      </div>
      </CalorieSection>)}
      <CalorieSection title="Add exercise" description={updateFuture?"Add an exercise to this session and future "+session.type+" workouts.":"Add an exercise to this session only."} summary={session.exercises.length+" current exercises"}><div className="manual"><input list="saved-exercise-names" aria-label="New exercise name" placeholder="Exercise name" value={newExerciseName} onChange={e=>setNewExerciseName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addExercise()}}/><datalist id="saved-exercise-names">{(db.exerciseLibrary||[]).filter(e=>!e.archived).map(e=><option key={e.id} value={e.name}/>)}</datalist><button className="secondary" onClick={addExercise}><Plus size={16}/> Add exercise</button></div></CalorieSection>
      <CalorieSection title="Session notes" description="Record fatigue, technique, recovery and other details for this workout." summary={session.notes?.trim()?session.notes.trim().split(/\s+/).length+' words':'No notes yet'}><textarea placeholder="Sleep, fatigue, technique, soreness, sticking points..." value={session.notes||''} onChange={e=>updateSession(s=>({...s,notes:e.target.value}))}/><div className="actions"><button className="danger" onClick={()=>{if(confirm('Delete this workout and all its logged sets?'))patch(p=>({...p,sessions:p.sessions.filter(s=>s.id!==session.id)}))}}><Trash2 size={16}/> Delete workout</button></div></CalorieSection>
    </>}
  </>;
}
