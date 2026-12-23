import {test,expect} from '@playwright/test';
import {seed,openTab,card,readDb} from '../fixtures.js';
test('invalid historical RPE leaves the profile intact and a corrected upload can be applied',async({page})=>{
 await seed(page);await openTab(page,'Settings & backup');const panel=card(page,'Import Apple Notes workout history'),original=await readDb(page);
 const data={format:'powerbuild-historical-import-v1',metadata:{importId:'synthetic-rpe'},sessions:[{date:'2026-01-01',exercises:[{name:'Synthetic press',sets:[{weight:100,reps:5,rpe:'invalid',done:true}]}]}],weights:[]};
 const upload=()=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({name:'synthetic-rpe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await upload();await expect(panel).toContainText('Imported set RPE must be a nonnegative finite number or blank');
 await expect(panel.getByRole('button',{name:'Apply previewed import',exact:true})).toHaveCount(0);expect(await readDb(page)).toEqual(original);
 await page.reload();expect(await readDb(page)).toEqual(original);await openTab(page,'Settings & backup');
 data.sessions[0].exercises[0].sets[0].rpe=8.5;await upload();await expect(panel).toContainText('Add workout');
 page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions[0]?.exercises[0].sets[0].rpe).toBe(8.5);
 await page.reload();expect((await readDb(page)).sessions[0].exercises[0].sets[0].rpe).toBe(8.5);
});
test('historical preview is non-mutating and explicit corrections replace owned sets',async({page})=>{
 await seed(page);await openTab(page,'Settings & backup');const panel=card(page,'Import Apple Notes workout history');
 const data={format:'powerbuild-historical-import-v1',metadata:{importId:'ui-batch'},sessions:[{id:'history',date:'2026-01-01',finished:true,exercises:[{id:'bench',name:'Bench',sets:[{weight:100,reps:5.9,done:true}]}]}],weights:[]};
 const upload=()=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await upload();expect((await readDb(page)).sessions.length).toBe(0);await expect(panel).toContainText('Add workout');
 page.once('dialog',dialog=>dialog.accept());await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions[0].exercises[0].sets[0].reps).toBe(5);
 data.sessions[0].exercises[0].sets[0].reps=8;await upload();await panel.getByLabel('Import mode',{exact:true}).selectOption('correct');await expect(panel).toContainText('Correct exercise');
 page.once('dialog',dialog=>dialog.accept());await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions[0].exercises[0].sets[0].reps).toBe(8);
 const recoveries=await page.evaluate(()=>JSON.parse(localStorage.getItem('powerbuild-recovery-v1:profile:test')));expect(recoveries[0].data.sessions[0].exercises[0].sets[0].reps).toBe(5);
});

test('duplicate and conflicting historical workout IDs show errors without changing data, and a valid retry works',async({page})=>{
 await seed(page);await openTab(page,'Settings & backup');const panel=card(page,'Import Apple Notes workout history');
 const original=await readDb(page);
 const data={format:'powerbuild-historical-import-v1',metadata:{importId:'identity-batch'},sessions:['2026-01-01','2026-01-02'].map(date=>({id:'shared-import-id',date,exercises:[{name:'Synthetic bench',sets:[{weight:100,reps:5,done:true}]}]})),weights:[]};
 const upload=()=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({name:'synthetic-identities.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await upload();await expect(panel).toContainText('Imported workout identifiers must be unique');
 await expect(panel.getByRole('button',{name:'Apply previewed import',exact:true})).toHaveCount(0);expect(await readDb(page)).toEqual(original);
 data.sessions.pop();await upload();page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions.length).toBe(1);const saved=await readDb(page);
 data.sessions[0].date='2026-01-02';await upload();await expect(panel.getByRole('alert')).toContainText('conflict with existing workouts');
 await expect(panel.getByRole('button',{name:'Apply previewed import',exact:true})).toHaveCount(0);expect(await readDb(page)).toEqual(saved);
 data.sessions[0].id='unique-import-id';await upload();await expect(panel).toContainText('Add workout');page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions.length).toBe(2);expect(new Set((await readDb(page)).sessions.map(s=>s.id)).size).toBe(2);
});

test('invalid hold data cannot be applied and a corrected historical upload survives reload',async({page})=>{
 await seed(page);
 await openTab(page,'Settings & backup');
 const panel=card(page,'Import Apple Notes workout history');
 const original=await readDb(page);
 const hold={weight:0,reps:0,setType:'isometric',durationSeconds:-25,rpe:8.5};
 const data={format:'powerbuild-historical-import-v1',metadata:{importId:'synthetic-hold'},sessions:[
  {date:'2026-01-01',exercises:[{name:'Synthetic plank',sets:[hold]}]},
 ],weights:[]};
 const upload=()=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({
  name:'synthetic-hold.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
 });
 const apply=panel.getByRole('button',{name:'Apply previewed import',exact:true});
 await upload();
 await expect(panel).toContainText('Set duration in seconds must be a nonnegative number');
 await expect(apply).toHaveCount(0);
 expect(await readDb(page)).toEqual(original);

 hold.durationSeconds=25.5;
 await upload();
 await expect(panel).toContainText('Add workout');
 page.once('dialog',dialog=>dialog.accept());
 await apply.click();
 await expect.poll(async()=> (await readDb(page)).sessions.length).toBe(1);
 await page.reload();
 expect((await readDb(page)).sessions[0].exercises[0].sets[0]).toMatchObject(hold);
});

test('a newer historical file preview wins over an earlier delayed file read',async({page})=>{
 await seed(page);
 await openTab(page,'Settings & backup');
 const panel=card(page,'Import Apple Notes workout history');
 const original=await readDb(page);
 await page.evaluate(()=>{
  const read=File.prototype.text;
  File.prototype.text=function(){
   if(this.name==='earlier.json')return new Promise(resolve=>{
    window.finishEarlierHistoryRead=async()=>resolve(await read.call(this));
   });
   return read.call(this);
  };
 });
 const file=importId=>({
  format:'powerbuild-historical-import-v1',metadata:{importId},
  sessions:[{date:'2026-01-01',exercises:[{name:importId,sets:[{weight:100,reps:5,rpe:8}]}]}],weights:[],
 });
 const upload=(name,data)=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({
  name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
 });
 await upload('earlier.json',file('Earlier synthetic batch'));
 await expect.poll(()=>page.evaluate(()=>typeof window.finishEarlierHistoryRead)).toBe('function');
 await upload('newer.json',file('Newer synthetic batch'));
 await expect(panel).toContainText('Newer synthetic batch');
 await page.evaluate(()=>window.finishEarlierHistoryRead());
 await expect(panel).toContainText('Newer synthetic batch');
 await expect(panel).not.toContainText('Earlier synthetic batch');
 expect(await readDb(page)).toEqual(original);
 page.once('dialog',dialog=>dialog.accept());
 await panel.getByRole('button',{name:'Apply previewed import',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions[0]?.exercises[0]?.name).toBe('Newer synthetic batch');
});

test('cancelling a historical preview prevents an older pending read from restoring it',async({page})=>{
 await seed(page);
 await openTab(page,'Settings & backup');
 const panel=card(page,'Import Apple Notes workout history');
 const original=await readDb(page);
 await page.evaluate(()=>{
  const read=File.prototype.text;
  File.prototype.text=function(){
   if(this.name==='pending.json')return new Promise(resolve=>{
    window.finishPendingHistoryRead=async()=>resolve(await read.call(this));
   });
   return read.call(this);
  };
 });
 const data={format:'powerbuild-historical-import-v1',metadata:{importId:'Synthetic cancelled batch'},sessions:[],weights:[{date:'2026-01-01',weight:180}]};
 const upload=name=>panel.getByLabel('Historical JSON file',{exact:true}).setInputFiles({
  name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
 });
 await upload('pending.json');
 await expect.poll(()=>page.evaluate(()=>typeof window.finishPendingHistoryRead)).toBe('function');
 await upload('current.json');
 await panel.getByRole('button',{name:'Cancel import',exact:true}).click();
 await page.evaluate(()=>window.finishPendingHistoryRead());
 await expect(panel.getByRole('button',{name:'Apply previewed import',exact:true})).toHaveCount(0);
 expect(await readDb(page)).toEqual(original);
 await upload('current.json');
 await expect(panel.getByRole('button',{name:'Apply previewed import',exact:true})).toBeVisible();
});
