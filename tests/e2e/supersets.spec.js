import {test,expect} from '@playwright/test';
import {seed,makeDb,makeSession,readDb,card,DAY} from '../fixtures.js';

test('existing exercises pair and unpair on a phone without losing logs',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const session=makeSession();
 session.exercises[2].sets[0]={weight:100,reps:8,rpe:8,done:true};
 await seed(page,makeDb({sessions:[session]}));
 await page.getByLabel('Workout date').fill(DAY);
 const controls=page.locator('details.superset-controls');
 await controls.locator('summary').click();
 await controls.getByLabel('First superset exercise',{exact:true}).selectOption(session.exercises[0].id);
 await controls.getByLabel('Second superset exercise',{exact:true}).selectOption(session.exercises[2].id);
 await controls.getByRole('button',{name:'Pair exercises',exact:true}).click();
 await expect(card(page,session.exercises[0].name)).toContainText('Superset A1');
 await expect(card(page,session.exercises[2].name)).toContainText('Superset A2');
 await page.reload();
 await page.getByLabel('Workout date').fill(DAY);
 expect((await readDb(page)).sessions[0].exercises[1].sets[0]).toEqual(session.exercises[2].sets[0]);
 await controls.locator('summary').click();
 await controls.getByRole('button',{name:'Unpair superset A',exact:true}).click();
 expect((await readDb(page)).sessions[0].supersets).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('add two exercises as a new superset',async({page})=>{
 await seed(page,makeDb({sessions:[makeSession()]}));
 await page.getByLabel('Workout date').fill(DAY);
 const controls=page.locator('details.superset-controls');
 await controls.locator('summary').click();
 await controls.getByLabel('Superset action',{exact:true}).selectOption('new');
 await controls.getByLabel('First new superset exercise',{exact:true}).fill('Synthetic curl');
 await controls.getByLabel('Second new superset exercise',{exact:true}).fill('Synthetic extension');
 await controls.getByRole('button',{name:'Add superset',exact:true}).click();
 await expect(card(page,'Synthetic curl')).toContainText('Superset A1');
 await expect(card(page,'Synthetic extension')).toContainText('Superset A2');
});
