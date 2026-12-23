import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
export async function inspectProduction(origin,fetcher=fetch){
 const base=new URL(origin),htmlResponse=await fetcher(base.href,{signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!htmlResponse.ok)throw Error('Production HTML returned '+htmlResponse.status);
 const html=await htmlResponse.text(),scripts=[...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)];
 const asset=scripts.map(match=>new URL(match[1],base)).find(url=>url.origin===base.origin&&url.pathname.startsWith('/assets/')&&url.pathname.endsWith('.js'));
 if(!asset)throw Error('Production HTML does not reference a Vite application bundle.');
 const bundleResponse=await fetcher(asset.href,{signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!bundleResponse.ok)throw Error('Production bundle returned '+bundleResponse.status);
 const bundle=await bundleResponse.text(),required=['Exercise note','Entries save automatically as you type.','Hold time (seconds)','Superset action','Add drop set','Show projected 1RM','Archive all unused','Delete permanently','Remove from this session only','Workout library','Exercise library','Split editor','Saved splits','Default RPE target','Bodyweight exercise','ADDED WEIGHT','Absolute strength records','% BW','Relative strength records','Est. BW','Weekly review','Recovery copies','Follow weigh-ins','Calculator date','Weigh-in used:','Weekly goal pace:','Enable bodyweight goal','No daily calorie goal','Saved Foods','RPE-aware','Resting metabolism formula'];
 const missing=required.filter(label=>!bundle.includes(label));if(missing.length)throw Error('Production bundle is missing release features: '+missing.join(', '));
 return {origin:base.origin,asset:asset.pathname,features:required};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 let last;
 for(let attempt=1;attempt<=12;attempt++){
  try{console.log(JSON.stringify(await inspectProduction(process.argv[2]||'https://powerbuild-flexible-goals.vercel.app')));last=null;break;}
  catch(error){last=error;console.log('Waiting for production ('+attempt+'/12): '+error.message);if(attempt<12)await new Promise(resolve=>setTimeout(resolve,10000));}
 }
 if(last){console.error(last.message);process.exitCode=1;}
}
