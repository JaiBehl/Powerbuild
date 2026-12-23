export const setTypes={reps:'Reps',isometric:'Hold',drop:'Drop'};
export const isIsometricSet=set=>set.setType==='isometric';

export function createWorkoutSet(weight='',tag=''){
 return {setType:'reps',weight,reps:'',rpe:'',tag};
}

const isBlank=value=>value===''||value===null||value===undefined;
const nonnegative=value=>Number.isFinite(Number(value))&&Number(value)>=0;

export function hasSetPerformance(set){
 if(isIsometricSet(set)){
  return Number.isFinite(Number(set.durationSeconds))&&Number(set.durationSeconds)>0&&
    (isBlank(set.weight)||nonnegative(set.weight));
 }
 return !isBlank(set.weight)&&nonnegative(set.weight)&&Number.isInteger(Number(set.reps))&&Number(set.reps)>0;
}

export function isSetComplete(set){
 // Historical rows keep their explicit completion until edited in the new logger.
 return set.setType===undefined?Boolean(set.done):hasSetPerformance(set);
}

// Callers sum completed sets. A hold contributes no repetition-based volume.
export function repSetVolume(set){
 if(isIsometricSet(set)||!nonnegative(set.weight)||!nonnegative(set.reps))return 0;
 return Number(set.weight)*Number(set.reps);
}
