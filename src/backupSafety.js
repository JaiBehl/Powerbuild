import {validateSchedule} from './scheduleLibrary.js';
import {isISODate} from './dates.js';
import {setTypes} from './workoutSets.js';
const array=(value,label)=>{if(!Array.isArray(value))throw Error(label+' must be an array.');};
const number=(value,label)=>{if(value!==''&&value!==undefined&&value!==null&&((typeof value!=='string'&&typeof value!=='number')||!Number.isFinite(Number(value))||Number(value)<0))throw Error(label+' must be a nonnegative number.');};
const checkResistance=value=>{if(!value)return;if(value.resistance!==undefined&&!['external','bodyweight'].includes(value.resistance))throw Error('Exercise resistance is invalid.');if(value.defaultAddedWeight!==undefined&&(value.defaultAddedWeight===''||value.defaultAddedWeight===null||!Number.isFinite(Number(value.defaultAddedWeight))||Number(value.defaultAddedWeight)<0))throw Error('Default added weight is invalid.');};
export function validateProfileDb(value){
 if(!value||typeof value!=='object'||!value.settings||typeof value.settings!=='object'||Array.isArray(value.settings))throw Error('Not a valid Powerbuild profile backup.');
 for(const key of ['deletedExerciseIds','deletedExerciseNames'])if(value[key]!==undefined){array(value[key],key);if(value[key].length>100000||value[key].some(x=>typeof x!=='string'||!x))throw Error('Deleted exercise identifiers are invalid.');}
 if(value.settings.weightGoalEnabled!==undefined&&typeof value.settings.weightGoalEnabled!=='boolean')throw Error('Bodyweight goal setting must be true or false.');
 array(value.sessions,'Workouts');array(value.weights,'Weigh-ins');
 if(value.settings.schedule!==undefined&&(!Array.isArray(value.settings.schedule)||value.settings.schedule.some(n=>!Number.isInteger(n)||n<1||n>7)))throw Error('Training weekdays are invalid.');
 const sessionIds=new Set();
 for(const session of value.sessions){
  if(session?.id===undefined||session.id===null)continue;
  if(sessionIds.has(session.id))throw Error('Workout identifiers must be unique.');
  sessionIds.add(session.id);
 }
 for(const session of value.sessions){
  if(!session||!isISODate(session.date))throw Error('A workout date is invalid.');
  array(session.exercises,'Workout exercises');
  if(session.supersets!==undefined){
   array(session.supersets,'Supersets');
   const groups=new Set(),paired=new Set();
   for(const group of session.supersets){
    if(!group||typeof group.id!=='string'||!group.id||groups.has(group.id)||!Array.isArray(group.exerciseIds)||group.exerciseIds.length!==2)throw Error('A superset is invalid.');
    groups.add(group.id);
    for(const id of group.exerciseIds){
     if(typeof id!=='string'||paired.has(id)||session.exercises.filter(exercise=>exercise.id===id).length!==1)throw Error('Superset exercises must be distinct and belong to this workout.');
     paired.add(id);
    }
   }
  }
  for(const exercise of session.exercises){
   if(!exercise||typeof exercise.name!=='string')throw Error('Exercise names are invalid.');
   array(exercise.sets,'Exercise sets');
   for(const set of exercise.sets){
    if(!set||typeof set!=='object')throw Error('A set is invalid.');
    if(set.setType!==undefined&&(typeof set.setType!=='string'||!Object.hasOwn(setTypes,set.setType)))throw Error('Workout set type is invalid.');
    number(set.weight,'Set weight');
    number(set.reps,'Set reps');
    number(set.rpe,'Set RPE');
    number(set.durationSeconds,'Set duration in seconds');
   }
  }
 }
 for(const w of value.weights)if(!w||!isISODate(w.date)||!Number.isFinite(Number(w.weight))||Number(w.weight)<=0)throw Error('A weigh-in is invalid.');
 for(const key of ['calories','savedFoods','strengthGoals'])if(value[key]!==undefined)array(value[key],key);
 for(const day of value.calories||[]){if(!day||!isISODate(day.date))throw Error('A nutrition date is invalid.');for(const key of ['items','cardio'])if(day[key]!==undefined){array(day[key],key);for(const item of day[key]){if(!item||typeof item!=='object')throw Error('A food/cardio record is invalid.');for(const nutrient of ['calories','protein','carbs','fat','durationMinutes'])number(item[nutrient],nutrient);}}}
 if(value.templates!==undefined){if(!value.templates||typeof value.templates!=='object'||Array.isArray(value.templates))throw Error('Workout templates are invalid.');for(const list of Object.values(value.templates)){array(list,'Template exercises');for(const e of list)if(!Array.isArray(e)||typeof e[0]!=='string'||!Number.isInteger(Number(e[1]))||Number(e[1])<0||Number(e[1])>100)throw Error('A template prescription is invalid.');}}
 if(value.settings.workoutCycle!==undefined){array(value.settings.workoutCycle,'Workout rotation');if(value.settings.workoutCycle.length>100||value.settings.workoutCycle.some(name=>name!==null&&(typeof name!=='string'||!Object.hasOwn(value.templates||{},name))))throw Error('Workout rotation references an unknown workout.');}
 if(value.settings.scheduleMode!==undefined)validateSchedule(value.settings,value.templates||{});
 const validateSnapshot=s=>{if(!s||!s.settings||!s.templates||!s.workoutMeta||!Array.isArray(s.exerciseLibrary))throw Error('Saved split snapshot is invalid.');validateProfileDb({settings:s.settings,templates:s.templates,workoutMeta:s.workoutMeta,exerciseLibrary:s.exerciseLibrary,sessions:[],weights:[]});};
 if(value.savedSchedules!==undefined){array(value.savedSchedules,'Saved splits');if(value.savedSchedules.length>500)throw Error('Too many saved splits.');const ids=new Set(),names=new Set();for(const e of value.savedSchedules){if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||names.has(e.name.toLowerCase())||typeof e.description!=='string'||typeof e.archived!=='boolean'||!Number.isFinite(Date.parse(e.createdAt))||!Number.isFinite(Date.parse(e.updatedAt)))throw Error('A saved split entry is invalid.');ids.add(e.id);names.add(e.name.toLowerCase());validateSnapshot(e.snapshot);array(e.revisions,'Split revisions');if(e.revisions.length>10)throw Error('Too many split revisions.');for(const r of e.revisions){if(!r||!Number.isFinite(Date.parse(r.at))||typeof r.name!=='string'||typeof r.description!=='string')throw Error('A split revision is invalid.');validateSnapshot(r.snapshot);}}}
 if(value.scheduleLog!==undefined){array(value.scheduleLog,'Split application log');if(value.scheduleLog.length>100)throw Error('Split log is too large.');for(const e of value.scheduleLog){if(!e||typeof e.id!=='string'||typeof e.name!=='string'||!Number.isFinite(Date.parse(e.at)))throw Error('A split log entry is invalid.');validateSnapshot(e.snapshot);}}
 if(value.workoutMeta!==undefined){
  if(!value.workoutMeta||typeof value.workoutMeta!=='object'||Array.isArray(value.workoutMeta))throw Error('Workout library metadata is invalid.');
  const ids=new Set();for(const [name,m] of Object.entries(value.workoutMeta)){
   if(!Object.hasOwn(value.templates||{},name)||!m||m.name!==name||typeof m.id!=='string'||!m.id||ids.has(m.id)||typeof m.description!=='string'||typeof m.archived!=='boolean')throw Error('A workout library entry is invalid.');ids.add(m.id);
   for(const key of ['createdAt','updatedAt'])if(m[key]!=null&&(typeof m[key]!=='string'||!Number.isFinite(Date.parse(m[key]))))throw Error('A workout library date is invalid.');
   array(m.revisions,'Workout revisions');if(m.revisions.length>10)throw Error('Too many workout revisions.');for(const r of m.revisions){if(!r||typeof r.name!=='string'||typeof r.description!=='string'||!Number.isFinite(Date.parse(r.at)))throw Error('A workout revision is invalid.');array(r.exercises,'Revision exercises');for(const row of r.exercises)if(!Array.isArray(row)||typeof row[0]!=='string'||!Number.isInteger(Number(row[1]))||Number(row[1])<0||Number(row[1])>100)throw Error('A revision exercise is invalid.');}
  }
 }
 if(value.exerciseLibrary!==undefined){array(value.exerciseLibrary,'Exercise library');if(value.exerciseLibrary.length>10000)throw Error('Exercise library is too large.');const ids=new Set(),names=new Set();for(const e of value.exerciseLibrary){if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||names.has(e.name.trim().toLowerCase())||!Number.isInteger(Number(e.sets))||Number(e.sets)<1||Number(e.sets)>100||typeof e.range!=='string'||typeof e.target!=='string'||typeof e.archived!=='boolean')throw Error('An exercise library entry is invalid.');ids.add(e.id);names.add(e.name.trim().toLowerCase());array(e.revisions,'Exercise revisions');if(e.revisions.length>10)throw Error('Too many exercise revisions.');for(const r of e.revisions)if(!r||!Number.isFinite(Date.parse(r.at))||!r.data||typeof r.data.name!=='string'||!Number.isInteger(Number(r.data.sets)))throw Error('An exercise revision is invalid.');}}
 for(const s of value.sessions)for(const e of s.exercises)checkResistance(e);
 for(const rows of Object.values(value.templates||{}))for(const row of rows)checkResistance(row[6]);
 for(const m of Object.values(value.workoutMeta||{}))for(const r of m.revisions)for(const row of r.exercises)checkResistance(row[6]);
 for(const e of value.exerciseLibrary||[]){checkResistance(e);for(const k of ['createdAt','updatedAt'])if(e[k]!=null&&!Number.isFinite(Date.parse(e[k])))throw Error('Exercise library date is invalid.');for(const r of e.revisions)checkResistance(r.data);}
 for(const goal of value.strengthGoals||[]){if(!goal||typeof goal.exercise!=='string')throw Error('A strength goal exercise is invalid.');number(goal.targetWeight,'Goal weight');}
 for(const food of value.savedFoods||[]){if(!food||typeof food!=='object')throw Error('A saved food is invalid.');for(const field of ['calories','protein','carbs','fat'])number(food[field],field);}
 const checkSettings=settings=>{
  if(settings!==undefined&&(!settings||typeof settings!=='object'||Array.isArray(settings)))throw Error('Calorie settings are invalid.');
  if(!settings)return;
  for(const key of ['customBaseline','heightIn','bodyWeight','age','milesWalked','milesRun','liftHours','proteinPerLb','fatPerLb','customCalorieTarget','customProtein','customCarbs','customFat','baselineFactor','customMaintenance','walkMinutesPerMile','liftMet'])number(settings[key],key);
  if(settings.lifted!==undefined&&typeof settings.lifted!=='boolean')throw Error('Lifted setting must be true or false.');
 };
 checkSettings(value.calorieSettings);
 for(const day of value.calories||[]){if(day.plan!==undefined&&(!day.plan||typeof day.plan!=='object'||Array.isArray(day.plan)))throw Error('A daily plan is invalid.');checkSettings(day.plan?.calorieSettings);}
 return value;
}
const counts=db=>({
 sessions:(db.sessions||[]).length,exercises:(db.sessions||[]).reduce((n,s)=>n+(s.exercises||[]).length,0),sets:(db.sessions||[]).reduce((n,s)=>n+(s.exercises||[]).reduce((m,e)=>m+(e.sets||[]).length,0),0),weights:(db.weights||[]).length,foods:(db.calories||[]).reduce((n,d)=>n+(d.items||[]).length,0),cardio:(db.calories||[]).reduce((n,d)=>n+(d.cardio||[]).length,0),savedFoods:(db.savedFoods||[]).length,goals:(db.strengthGoals||[]).length,libraryExercises:(db.exerciseLibrary||[]).length,savedSchedules:(db.savedSchedules||[]).length,scheduleChanges:(db.scheduleLog||[]).length,workoutTemplates:Object.keys(db.templates||{}).length,templateExercises:Object.values(db.templates||{}).reduce((n,list)=>n+(Array.isArray(list)?list.length:0),0),
});
export function removesData(before,after){const a=counts(before),b=counts(after);return Object.keys(a).some(key=>b[key]<a[key]);}
