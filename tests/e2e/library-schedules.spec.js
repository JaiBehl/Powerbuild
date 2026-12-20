import {test,expect} from '@playwright/test';import {seed,makeDb,makeSession,readDb,openTab,card} from '../fixtures.js';
test('edit fixed weekday schedule, save a whole program and restore it with old logs intact',async({page})=>{const old=makeSession('Push A','2026-10-29');await seed(page,makeDb({sessions:[old]}));await openTab(page,'Split');const editor=card(page,'Split editor');await editor.getByLabel('Split type').selectOption('weekdays');await editor.getByLabel('Monday workout').selectOption('Legs A');await editor.getByLabel('Wednesday workout').selectOption('Push B');await editor.getByLabel('Split name',{exact:true}).fill('Synthetic fixed program');await editor.getByRole('button',{name:'Save entire split',exact:true}).click();await editor.getByRole('button',{name:'Apply split',exact:true}).click();await expect(card(page,'Split application log')).toContainText('Synthetic fixed program');await openTab(page,'Train');await page.getByLabel('Workout date').fill('2026-11-02');await expect(page.getByRole('button',{name:'Start Legs A',exact:true})).toBeVisible();expect((await readDb(page)).sessions[0].exercises).toEqual(old.exercises);
 await openTab(page,'Library');await page.getByRole('button',{name:'Edit workout Legs A',exact:true}).click();const workout=card(page,'Workout editor');await workout.locator('.template-exercise').first().getByLabel('Sets',{exact:true}).fill('1');await workout.getByRole('button',{name:'Save workout',exact:true}).click();await openTab(page,'Split');await page.getByRole('button',{name:'Load split Synthetic fixed program',exact:true}).click();await editor.getByRole('button',{name:'Apply split',exact:true}).click();expect((await readDb(page)).templates['Legs A'][0][1]).toBe(4);await page.reload();await openTab(page,'Split');await expect(card(page,'Saved splits')).toContainText('Synthetic fixed program');await page.getByRole('button',{name:'Archive split Synthetic fixed program',exact:true}).click();await page.getByLabel('Show archived splits').check();await expect(page.getByRole('button',{name:'Restore split Synthetic fixed program',exact:true})).toBeVisible();});
test('rotation slot edits support rest, repeated workouts and phone layout',async({page})=>{await page.setViewportSize({width:390,height:844});await seed(page);await openTab(page,'Split');const editor=card(page,'Split editor');await editor.getByLabel('Rotation slot 1',{exact:true}).selectOption('Legs B');await editor.getByLabel('Rotation slot 2',{exact:true}).selectOption('');await editor.getByLabel('Rotation slot 3',{exact:true}).selectOption('Legs B');await editor.getByRole('button',{name:'Apply split',exact:true}).click();expect((await readDb(page)).settings.workoutCycle.slice(0,3)).toEqual(['Legs B',null,'Legs B']);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);});

test('saved schedule restores around differently capitalized workout names on a phone',async({page})=>{
 const {normalizeProgram,saveWorkout}=await import('../../src/programLibrary.js');
 const {saveSchedule}=await import('../../src/scheduleLibrary.js');
 const {deleteWorkoutDefinition}=await import('../../src/libraryDeletion.js');
 let db=normalizeProgram(makeDb({sessions:[makeSession()]}));
 db=saveSchedule(db,{name:'Synthetic restore plan'});
 const snapshot=structuredClone(db.savedSchedules[0].snapshot),sessions=structuredClone(db.sessions);
 db=deleteWorkoutDefinition(db,db.workoutMeta['Push A'].id);
 db=saveWorkout(db,{name:'PUSH A',rows:[['Synthetic replacement lift',2,'5','2 RIR']]});
 db=saveWorkout(db,{name:'PUSH A RESTORED',rows:[]});
 const replacement=structuredClone(db.templates['PUSH A']);
 await page.setViewportSize({width:390,height:844});await seed(page,db);await openTab(page,'Split');
 await page.getByRole('button',{name:'Load split Synthetic restore plan',exact:true}).click();
 await card(page,'Split editor').getByRole('button',{name:'Apply split',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).settings.workoutCycle[0]).toBe('Push A restored 2');
 let saved=await readDb(page);
 expect(saved.templates['PUSH A']).toEqual(replacement);
 expect(saved.templates['Push A restored 2']).toEqual(snapshot.templates['Push A']);
 expect(saved.sessions).toEqual(sessions);
 expect(saved.savedSchedules[0].snapshot).toEqual(snapshot);
 await page.reload();await openTab(page,'Split');
 await page.getByRole('button',{name:'Load split Synthetic restore plan',exact:true}).click();
 await card(page,'Split editor').getByRole('button',{name:'Apply split',exact:true}).click();
 saved=await readDb(page);expect(saved.settings.workoutCycle[0]).toBe('Push A restored 2');
 expect(Object.keys(saved.templates)).toHaveLength(Object.keys(db.templates).length+1);
});

test('removing other rotation slots preserves the starting workout',async({page})=>{
 const db=makeDb();
 Object.assign(db.settings,{
  startDate:'2026-11-02',schedule:[1,2],cycleOffset:2,
  workoutCycle:['Push A',null,'Pull A','Legs A'],
 });
 await seed(page,db);
 await openTab(page,'Split');
 const editor=card(page,'Split editor');
 const start=editor.getByLabel('Starting rotation slot');
 const remove=index=>editor.getByRole('button',{name:'Remove rotation slot '+index,exact:true}).click();
 await remove(4);
 await expect(start).toHaveValue('2');
 await remove(2);
 await expect(start).toHaveValue('1');
 await editor.getByRole('button',{name:'Apply split',exact:true}).click();
 await openTab(page,'Train');
 await page.getByLabel('Workout date').fill('2026-11-02');
 await expect(page.getByRole('button',{name:'Start Pull A',exact:true})).toBeVisible();
 await page.reload();
 await openTab(page,'Split');
 await expect(start).toHaveValue('1');
 await remove(2);
 await expect(start).toHaveValue('0');
 await remove(1);
 await expect(start).toHaveValue('0');
});

test('clearing the Settings rotation date keeps the active split and backup valid',async({page})=>{
 const {validateProfileDb}=await import('../../src/backupSafety.js');
 const startDate='2026-11-02',workoutDate='2026-11-09';
 const db=makeDb({sessions:[makeSession()]});
 Object.assign(db.settings,{
  scheduleMode:'rotation',startDate,schedule:[1],
  workoutCycle:['Push A','Pull A'],cycleOffset:0,weekdayWorkouts:{},
 });
 await seed(page,db);
 await openTab(page,'Settings & backup');
 const dateInput=page.getByLabel('Rotation start date');
 await dateInput.fill('');
 await expect(page.getByRole('alert')).toHaveText('Choose a valid rotation start date.');
 await expect(dateInput).toHaveValue(startDate);
 expect(validateProfileDb(await readDb(page)).settings.startDate).toBe(startDate);
 await openTab(page,'Train');
 await page.getByLabel('Workout date').fill(workoutDate);
 await expect(page.getByRole('button',{name:'Start Pull A',exact:true})).toBeVisible();

 await openTab(page,'Settings & backup');
 await dateInput.fill('');
 await dateInput.fill(workoutDate);
 await expect(page.getByRole('alert')).toHaveCount(0);
 await expect.poll(async()=> (await readDb(page)).settings.startDate).toBe(workoutDate);
 await page.reload();
 await openTab(page,'Settings & backup');
 await expect(dateInput).toHaveValue(workoutDate);
 const [download]=await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button',{name:'Export profile backup',exact:true}).click(),
 ]);
 const {readFile}=await import('node:fs/promises');
 const restored=validateProfileDb(JSON.parse(await readFile(await download.path(),'utf8')));
 expect(restored.settings.startDate).toBe(workoutDate);
 expect(restored.sessions[0].exercises).toEqual(db.sessions[0].exercises);

 await openTab(page,'Train');
 await page.getByLabel('Workout date').fill(workoutDate);
 await expect(page.getByRole('button',{name:'Start Push A',exact:true})).toBeVisible();
});
