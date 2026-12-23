import React from 'react';
import {previousPerformance} from './trainingStats';
import {isIsometricSet} from './workoutSets';
import {formatWeight} from './units';

function setLabel(set,units){
 const weight=set.resistance==='bodyweight'?
   (Number(set.weight)>0?'BW + '+formatWeight(set.weight,units,1):'Bodyweight'):
   formatWeight(set.weight,units,1);
 const effort=set.rpe?' @ '+set.rpe+' RPE':'';
 if(isIsometricSet(set)){
  const loaded=set.resistance==='bodyweight'||Number(set.weight)>0;
  return (loaded?weight+' · ':'')+set.durationSeconds+' s hold'+effort;
 }
 return weight+' × '+set.reps+effort+(set.setType==='drop'?' · Drop':'');
}
function shortDate(date){
 const parts=String(date||'').split('-');
 return parts.length===3?Number(parts[1])+'/'+Number(parts[2])+'/'+parts[0]:date;
}

export default function PreviousPerformance({db,name,date,units,resistance}){
 const previous=previousPerformance(db,name,date,resistance);
 if(!previous)return null;
 const first=previous.sets[0];
 const remaining=previous.sets.length-1;
 return <details className="previous-performance">
   <summary aria-label={'Previous session for '+name}>
     <span className="previous-performance-label">Previous</span>
     <span className="previous-performance-date">{shortDate(previous.date)} · {previous.type}</span>
     <strong>{first?setLabel(first,units):'Exercise note'}{remaining>0?' · +'+remaining+' sets':''}</strong>
     {!!previous.notes?.length&&<span className="previous-performance-note-preview">{previous.notes.join(' · ')}</span>}
   </summary>
   {previous.notes?.map((note,i)=><p className="previous-performance-note" key={i}>{note}</p>)}
   <p className="previous-performance-sets">{previous.sets.map(s=>setLabel(s,units)).join(' · ')}</p>
 </details>;
}
