import {defaultEffortTarget,displayEffortTarget} from './effortTarget.js';
import {resistanceConfig} from './resistance.js';
import {createWorkoutSet} from './workoutSets.js';
// Template IDs are stable across renames/reordering; old sessions resolve only by a unique name.
const id=()=>globalThis.crypto?.randomUUID?.()||'exercise-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const nameKey=value=>String(value||'').trim().toLowerCase();
export function normalizeTemplates(templates={}){
 return Object.fromEntries(Object.entries(templates).map(([type,list])=>[type,(Array.isArray(list)?list:[]).map((row,i)=>{
  const tuple=[...row];tuple[4]=tuple[4]||'accessory';tuple[5]=tuple[5]||'template:'+encodeURIComponent(type)+':'+i+':'+encodeURIComponent(row[0]);return tuple;
 })]));
}
export function sessionTemplateName(db,session){
 const linked=session.workoutId&&Object.entries(db.workoutMeta||{}).find(([,m])=>m.id===session.workoutId)?.[0];
 if(linked)return linked;
 if(!session.workoutId&&Object.hasOwn(db.templates||{},session.type))return session.type;
 throw Error('This workout is no longer linked to a saved template. Edit this session only.');
}
export function replaceWorkoutRows(db,type,rows){
 const old=db.workoutMeta?.[type]||{id:'workout:'+encodeURIComponent(type),name:type,description:'',createdAt:null,archived:false,revisions:[]};
 const at=new Date().toISOString(),revision={at,name:type,description:old.description||'',exercises:structuredClone(db.templates[type]||[])};
 return {...db,templates:{...db.templates,[type]:structuredClone(rows)},workoutMeta:{...db.workoutMeta,[type]:{...old,updatedAt:at,revisions:[...(old.revisions||[]),revision].slice(-10)}}};
}
function targetTemplate(list,exercise,sessionExercises){
 if(exercise.templateId===null)throw Error('This exercise was added to this session only. Turn off future-template changes to edit it.');
 const matches=exercise.templateId?list.map((row,i)=>row[5]===exercise.templateId?i:-1).filter(i=>i>=0):list.map((row,i)=>nameKey(row[0])===nameKey(exercise.name)?i:-1).filter(i=>i>=0);
 if(matches.length!==1||(!exercise.templateId&&sessionExercises.some(e=>e.templateId===list[matches[0]][5])))throw Error('This exercise is not uniquely linked to a current template. Edit this session only, or add it explicitly to future workouts.');
 return matches[0];
}
export function editSessionExercise(db,sessionId,exerciseId,changes,updateFuture=false){
 const session=db.sessions.find(s=>s.id===sessionId),exercise=session?.exercises.find(e=>e.id===exerciseId);
 if(!exercise)throw Error('Exercise no longer exists.');
 if(changes.resistance!==undefined&&!['bodyweight','external'].includes(changes.resistance))throw Error('Choose a valid exercise resistance.');
 if(changes.target!==undefined)changes={...changes,target:displayEffortTarget(changes.target)};
 let templates=db.templates,templateId=exercise.templateId,next=db;
 if(updateFuture){
  templates=normalizeTemplates(db.templates);const type=sessionTemplateName(db,session),list=[...(templates[type]||[])];const index=targetTemplate(list,exercise,session.exercises),row=[...list[index]];
  if(changes.resistance!==undefined){if(!['bodyweight','external'].includes(changes.resistance))throw Error('Choose a valid exercise resistance.');row[6]={...row[6],resistance:changes.resistance,defaultAddedWeight:row[6]?.defaultAddedWeight||0};}
  if(changes.name&&changes.name!==row[0])row[6]={...row[6],exerciseId:undefined};row[0]=changes.name??row[0];row[2]=changes.range??row[2];row[3]=changes.target??row[3];templateId=row[5];list[index]=row;templates={...templates,[type]:list};next=replaceWorkoutRows({...db,templates:normalizeTemplates(db.templates)},type,list);
 }
 return {...next,templates,sessions:db.sessions.map(s=>s.id!==sessionId?s:{...s,exercises:s.exercises.map(e=>e.id!==exerciseId?e:{...e,...changes,...(changes.resistance==='bodyweight'&&e.resistance!=='bodyweight'?{sets:e.sets.map(s=>s.weight===''?{...s,weight:0}:s)}:{}),...(templateId?{templateId}:{})})})};
}
export function removeSessionExercise(db,sessionId,exerciseId,updateFuture=false){
 const session=db.sessions.find(s=>s.id===sessionId),exercise=session?.exercises.find(e=>e.id===exerciseId);
 if(!exercise)throw Error('Exercise no longer exists.');
 let templates=db.templates,next=db;
 if(updateFuture){templates=normalizeTemplates(db.templates);const type=sessionTemplateName(db,session),list=templates[type]||[];const index=targetTemplate(list,exercise,session.exercises);templates={...templates,[type]:list.filter((_,i)=>i!==index)};next=replaceWorkoutRows({...db,templates:normalizeTemplates(db.templates)},type,templates[type]);}
 return {...next,templates,sessions:db.sessions.map(s=>s.id!==sessionId?s:{...s,exercises:s.exercises.filter(e=>e.id!==exerciseId),...(s.supersets?{supersets:s.supersets.filter(group=>!group.exerciseIds.includes(exerciseId))}:{})})};
}
export function addSessionExercise(db,sessionId,name,updateFuture=false,definition=null){
 const session=db.sessions.find(s=>s.id===sessionId);if(!session||!name.trim())return db;
 const exerciseId=id(),templateId=id(),config=resistanceConfig(definition||{},name);
 const exercise={id:exerciseId,resistance:config.resistance,name:name.trim(),range:definition?.range||'8–12',target:displayEffortTarget(definition?.target||defaultEffortTarget),kind:definition?.kind||'accessory',...(definition?{libraryExerciseId:definition.id}:{}),templateId:updateFuture?templateId:null,sets:Array.from({length:definition?.sets||3},()=>createWorkoutSet(config.resistance==='bodyweight'?config.defaultAddedWeight:''))};
 let templates=db.templates,next=db;
 if(updateFuture){templates=normalizeTemplates(db.templates);const type=sessionTemplateName(db,session);templates={...templates,[type]:[...(templates[type]||[]),[exercise.name,definition?.sets||3,exercise.range,exercise.target,exercise.kind,templateId,{...config,...(definition?{exerciseId:definition.id}:{})}]]};next=replaceWorkoutRows({...db,templates:normalizeTemplates(db.templates)},type,templates[type]);}
 return {...next,templates,sessions:db.sessions.map(s=>s.id!==sessionId?s:{...s,exercises:[...s.exercises,exercise]})};
}


// Move one exercise within a dated workout without rewriting any sets or other
// sessions. Opting into future-template changes uses stable template IDs, or a
// uniquely matching legacy name; never assumes that a session index is a
// template index.
export function moveSessionExercise(db,sessionId,exerciseId,direction,updateFuture=false){
 if(direction!==-1&&direction!==1)throw Error('Choose to move the exercise up or down.');
 const session=db.sessions.find(s=>s.id===sessionId);
 if(!session)throw Error('Workout session not found.');
 const from=session.exercises.findIndex(e=>e.id===exerciseId);
 if(from<0)throw Error('Exercise no longer exists.');
 const to=from+direction;
 if(to<0||to>=session.exercises.length)return db;
 const neighbor=session.exercises[to];
 const exercises=[...session.exercises];
 [exercises[from],exercises[to]]=[exercises[to],exercises[from]];

 let next=db;
 if(updateFuture){
  const templates=normalizeTemplates(db.templates);
  const type=sessionTemplateName(db,session);
  const rows=templates[type];
  if(!rows)throw Error('This workout template no longer exists. Reorder this session only.');
  const first=targetTemplate(rows,session.exercises[from],session.exercises);
  const second=targetTemplate(rows,neighbor,session.exercises);
  if(first===second)throw Error('Both exercises refer to one template entry. Reorder this session only.');
  // If the reusable template already places this pair in the desired order,
  // do not undo that relationship just because this session was reordered
  // separately on an earlier day.
  const alreadyOrdered=direction===1?first>second:first<second;
  if(!alreadyOrdered){
   const reordered=[...rows];
   const [moving]=reordered.splice(first,1);
   const adjustedNeighbor=second-(first<second?1:0);
   reordered.splice(direction===1?adjustedNeighbor+1:adjustedNeighbor,0,moving);
   next=replaceWorkoutRows({...db,templates},type,reordered);
  }
 }
 return {
  ...next,
  sessions:db.sessions.map(s=>s.id===sessionId?{...s,exercises}:s),
 };
}
