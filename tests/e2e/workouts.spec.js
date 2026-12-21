import {test,expect} from '@playwright/test';
import {validateProfileDb} from '../../src/backupSafety.js';
import {seed,makeDb,makeSession,readDb,card,openTab,DAY} from '../fixtures.js';
test('session-only removal preserves template and survives reload',async({page})=>{
 const s=makeSession();await seed(page,makeDb({sessions:[s]}));await page.getByLabel('Workout date').fill(DAY);
 page.once('dialog',dialog=>dialog.accept());
 await card(page,'Barbell bench press').getByTitle('Remove exercise',{exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).sessions[0].exercises.length).toBe(5);
 expect((await readDb(page)).templates['Push A'][0][0]).toBe('Barbell bench press');
 await page.reload();await page.getByLabel('Workout date').fill(DAY);await expect(page.getByRole('heading',{name:'Barbell bench press',exact:true})).toHaveCount(0);
});
test('future edit on reordered legacy workout matches the right exercise',async({page})=>{
 const s=makeSession();s.exercises.reverse();s.exercises.forEach(e=>delete e.templateId);
 await seed(page,makeDb({sessions:[s]}));await page.getByLabel('Workout date').fill(DAY);
 await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();
 const exercise=card(page,'Supported seated barbell OHP');
 await exercise.getByTitle('Edit exercise',{exact:true}).click();
 await exercise.getByLabel('Edit exercise name').fill('Updated supported press');
 await exercise.getByLabel('Edit exercise rep range').fill('6–8');
 await exercise.getByLabel('Edit exercise RPE target').fill('2 RIR');
 await exercise.getByRole('button',{name:'Save exercise',exact:true}).click();
 await expect.poll(async()=> (await readDb(page)).templates['Push A'][1][0]).toBe('Updated supported press');
 expect((await readDb(page)).templates['Push A'][0][0]).toBe('Barbell bench press');
});

test('ambiguous template edits show an error without crashing or changing data',async({page})=>{
 const s=makeSession();s.exercises.forEach(e=>delete e.templateId);const db=makeDb({sessions:[s]});db.templates['Push A'].push([...db.templates['Push A'][0]]);
 await seed(page,db);await page.getByLabel('Workout date').fill(DAY);await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();
 const exercise=card(page,'Barbell bench press');
 await exercise.getByTitle('Edit exercise',{exact:true}).click();
 await exercise.getByLabel('Edit exercise name').fill('Unsafe rename');
 await exercise.getByLabel('Edit exercise rep range').fill('5');
 await exercise.getByRole('button',{name:'Save exercise',exact:true}).click();
 await expect(exercise.getByRole('alert')).toContainText('not uniquely linked');
 expect((await readDb(page)).templates['Push A'][0][0]).toBe('Barbell bench press');
});

test('permission to edit future templates resets when switching workouts',async({page})=>{
 await seed(page,makeDb({sessions:[makeSession(),makeSession('Push B','2026-10-31')]}));await page.getByLabel('Workout date').fill(DAY);await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();await page.getByLabel('Workout date').fill('2026-10-31');await expect(page.getByLabel('Apply exercise changes to future sessions',{exact:true})).not.toBeChecked();
});

test('an unlinked active exercise can be removed explicitly when future-template removal is blocked',async({page})=>{const s=makeSession();s.exercises[0].name='Synthetic session-only lift';delete s.exercises[0].templateId;const db=makeDb({sessions:[s]});await seed(page,db);await page.getByLabel('Workout date').fill(DAY);await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();page.once('dialog',d=>d.accept());await card(page,'Synthetic session-only lift').getByTitle('Remove exercise',{exact:true}).click();await expect(page.getByRole('button',{name:'Remove from this session only',exact:true})).toBeVisible();expect((await readDb(page)).sessions[0].exercises.length).toBe(6);await page.getByRole('button',{name:'Remove from this session only',exact:true}).click();await expect(card(page,'Synthetic session-only lift')).toHaveCount(0);expect((await readDb(page)).templates['Push A'][0][0]).toBe('Barbell bench press');await page.reload();await page.getByLabel('Workout date').fill(DAY);await expect(card(page,'Synthetic session-only lift')).toHaveCount(0);});


test('negative set numbers cannot invalidate a saved profile backup',async({page})=>{
 const session=makeSession();
 session.exercises[0].sets[0]={weight:185,reps:'6',rpe:'8',done:true,tag:'Top'};
 await seed(page,makeDb({sessions:[session]}));
 await page.getByLabel('Workout date').fill(DAY);
 const bench=card(page,'Barbell bench press');
 const fields=bench.locator('.setrow').nth(1).getByRole('spinbutton');
 for(let i=0;i<3;i++)await fields.nth(i).fill('-5');
 const backup=await readDb(page);
 expect(backup.sessions[0].exercises[0].sets[0]).toEqual(session.exercises[0].sets[0]);
 expect(()=>validateProfileDb(backup)).not.toThrow();
 await fields.nth(0).fill('0');
 await fields.nth(1).fill('');
 await expect.poll(async()=> (await readDb(page)).sessions[0].exercises[0].sets[0])
  .toMatchObject({weight:0,reps:'',rpe:'8',done:true,tag:'Top'});
});

test('removing a same-name session extra cannot delete the linked template row',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const session=makeSession();
 session.exercises[0].sets[0]={weight:185,reps:5,rpe:8,done:true,tag:'Top'};
 await seed(page,makeDb({sessions:[session]}));
 await page.getByLabel('Workout date').fill(DAY);
 const add=card(page,'Add exercise');
 await add.getByLabel('New exercise name').fill('Barbell bench press');
 await add.getByRole('button',{name:'Add exercise',exact:true}).click();
 await expect(card(page,'Barbell bench press')).toHaveCount(2);
 await page.reload();
 await page.getByLabel('Workout date').fill(DAY);
 await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();
 page.once('dialog',dialog=>dialog.accept());
 await card(page,'Barbell bench press').last().getByTitle('Remove exercise',{exact:true}).click();
 await expect(page.getByRole('button',{name:'Remove from this session only',exact:true})).toBeVisible();
 await expect(card(page,'Barbell bench press')).toHaveCount(2);
 await page.getByRole('button',{name:'Remove from this session only',exact:true}).click();
 await expect(card(page,'Barbell bench press')).toHaveCount(1);
 const saved=await readDb(page);
 expect(saved.templates['Push A'][0][0]).toBe('Barbell bench press');
 expect(saved.templates['Push A']).toHaveLength(6);
 expect(saved.sessions[0].exercises[0].sets[0]).toEqual(session.exercises[0].sets[0]);
 expect(()=>validateProfileDb(saved)).not.toThrow();
});

test('legacy RIR prescriptions display as RPE in Train and both library editors',async({page})=>{
 const workout=makeSession(),target='Top RPE 8. Backoffs RIR 2–3.',converted='Top RPE 8. Backoffs RPE 7–8.';
 workout.exercises[0].target=target;
 workout.exercises[0].sets[0]={weight:185,reps:5,rpe:8,done:true,tag:'Top'};
 const db=makeDb({sessions:[workout]});
 db.templates['Push A'][0][3]=target;
 await seed(page,db);
 await page.getByLabel('Workout date').fill(workout.date);
 const exercise=card(page,'Barbell bench press');
 await expect(exercise).toContainText(converted);
 await exercise.getByTitle('Edit exercise',{exact:true}).click();
 await expect(exercise.getByLabel('Edit exercise RPE target')).toHaveValue(converted);
 await openTab(page,'Library');
 await page.getByRole('button',{name:'Edit workout Push A',exact:true}).click();
 await expect(card(page,'Workout editor').getByLabel('RPE target',{exact:true}).first()).toHaveValue(converted);
 await expect(card(page,'Exercise library').getByRole('row').filter({hasText:'Barbell bench press'})).toContainText(converted);
 await page.getByRole('button',{name:'Edit saved exercise Barbell bench press',exact:true}).click();
 await expect(card(page,'Exercise editor').getByLabel('Default RPE target')).toHaveValue(converted);
 const stored=(await readDb(page)).sessions[0].exercises[0];
 expect(stored.target).toBe(target);
 expect(stored.sets[0].rpe).toBe(8);
});

test('failed future-template additions keep the draft available for a session-only retry',async({page})=>{
 const session={...makeSession(),workoutId:'deleted-template'};
 await seed(page,makeDb({sessions:[session]}));
 await page.getByLabel('Workout date').fill(DAY);
 const applyFuture=page.getByLabel('Apply exercise changes to future sessions',{exact:true});
 const panel=card(page,'Add exercise');
 const input=panel.getByLabel('New exercise name');
 const add=panel.getByRole('button',{name:'Add exercise',exact:true});
 const name='Synthetic retry exercise';
 const before=await readDb(page);
 await applyFuture.check();
 await input.fill(name);
 await add.click();
 await expect(page.getByRole('alert')).toContainText('no longer linked to a saved template');
 await expect(input).toHaveValue(name);
 expect((await readDb(page)).sessions).toEqual(before.sessions);
 await applyFuture.uncheck();
 await add.click();
 await expect(input).toHaveValue('');
 await expect(card(page,name)).toBeVisible();
 const after=await readDb(page);
 expect(after.templates).toEqual(before.templates);
 expect(after.sessions[0].exercises.at(-1)).toMatchObject({name,templateId:null});
});

test('future prescription edits from an older session preserve unedited template fields',async({page})=>{
 const session=makeSession(),other=makeSession('Push A','2026-10-31');
 const exercise=session.exercises[0];
 exercise.notes='Synthetic setup note';
 exercise.sets[0]={weight:185,reps:'5',rpe:'8',done:true,tag:'Top'};
 const db=makeDb({sessions:[session,other]});
 const template=db.templates['Push A'][0];
 template[0]='Synthetic weighted push-up';
 template[3]='RPE 9';
 template[5]=exercise.templateId;
 template[6]={resistance:'bodyweight',defaultAddedWeight:15};
 await seed(page,db);
 await page.getByLabel('Workout date').fill(DAY);
 const before=await readDb(page);
 await page.getByLabel('Apply exercise changes to future sessions',{exact:true}).check();
 const bench=card(page,'Barbell bench press');
 const edit=bench.getByTitle('Edit exercise',{exact:true});
 const save=bench.getByRole('button',{name:'Save exercise',exact:true});

 await edit.click();
 await save.click();
 await expect(save).toHaveCount(0);
 expect(await readDb(page)).toEqual(before);

 await edit.click();
 await bench.getByLabel('Edit exercise rep range').fill('8–10');
 await save.click();
 await expect.poll(async()=> (await readDb(page)).templates['Push A'][0][2]).toBe('8–10');
 const saved=await readDb(page);
 const expected=[...before.templates['Push A'][0]];
 expected[2]='8–10';
 expect(saved.templates['Push A'][0]).toEqual(expected);
 expect(saved.workoutMeta['Push A'].revisions.at(-1).exercises).toEqual(before.templates['Push A']);
 expect(saved.sessions[0].exercises[0]).toEqual({...before.sessions[0].exercises[0],range:'8–10'});
 expect(saved.sessions[1]).toEqual(before.sessions[1]);
 expect(()=>validateProfileDb(saved)).not.toThrow();

 await page.reload();
 await page.getByLabel('Workout date').fill('2026-11-01');
 await page.getByRole('button',{name:'Start another workout',exact:true}).click();
 await page.getByLabel('Workout to start').selectOption('Push A');
 await page.getByRole('button',{name:'Start selected',exact:true}).click();
 const next=card(page,'Synthetic weighted push-up');
 await expect(next.getByLabel('Added weight set 1 (lb)',{exact:true})).toHaveValue('15');
 await expect(next).toContainText('8–10 reps · RPE 9');
});
