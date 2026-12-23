import {test,expect} from '@playwright/test';
import {seed,makeDb,makeSession,readDb,card,DAY} from '../fixtures.js';

test('switch an existing row to Drop and add another reduction with independent RPE',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const session=makeSession();
 session.exercises[0].sets=[{setType:'reps',weight:100,reps:8,rpe:8}];
 await seed(page,makeDb({sessions:[session,makeSession('Push A','2026-10-31')]}));
 await page.getByLabel('Workout date').fill(DAY);
 const exercise=card(page,session.exercises[0].name);
 await exercise.getByLabel('Set type for set 1',{exact:true}).selectOption('drop');
 await expect(exercise.getByLabel('RPE set 1',{exact:true})).toHaveValue('8');
 await exercise.getByTitle('Add drop set',{exact:true}).click();
 await expect(exercise.getByLabel('Set type for set 2',{exact:true})).toHaveValue('drop');
 await exercise.getByLabel('Weight set 2 (lb)',{exact:true}).fill('75');
 await exercise.getByLabel('Reps set 2',{exact:true}).fill('10');
 await exercise.getByLabel('RPE set 2',{exact:true}).fill('9');
 await page.reload();
 await page.getByLabel('Workout date').fill(DAY);
 const sets=(await readDb(page)).sessions.find(value=>value.date===DAY).exercises[0].sets;
 expect(sets[0]).toMatchObject({setType:'drop',weight:100,reps:8,rpe:8});
 expect(sets[1]).toMatchObject({setType:'drop',weight:75,reps:'10',rpe:'9'});
 await expect(card(page,'Session overview')).toContainText('1,550');
 await page.getByLabel('Workout date').fill('2026-10-31');
 await expect(exercise.locator('.previous-performance summary')).toContainText('Drop');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
