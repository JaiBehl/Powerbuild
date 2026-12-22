import {test,expect} from '@playwright/test';
import {seed,makeDb,makeSession,openTab,card,DAY} from '../fixtures.js';

test('switching an individual set logs a timed hold with RPE and keeps its reps when switched back',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const nextDay='2026-10-31';
 await seed(page,makeDb({sessions:[makeSession(),makeSession('Push A',nextDay)]}));
 await page.getByLabel('Workout date').fill(DAY);
 const exercise=card(page,'Barbell bench press');
 const type=exercise.getByLabel('Set type for set 1',{exact:true});
 const reps=exercise.getByLabel('Reps set 1',{exact:true});
 const seconds=exercise.getByLabel('Hold time (seconds) set 1',{exact:true});
 const rpe=exercise.getByLabel('RPE set 1',{exact:true});
 const overview=card(page,'Session overview');
 const completed=overview.locator('.metric').filter({hasText:'SETS COMPLETED'}).locator('strong');
 const volume=overview.locator('.metric').filter({hasText:'EXTERNAL-LOAD VOLUME'}).locator('strong');

 await expect(exercise.getByTitle('Mark set completed')).toHaveCount(0);
 await exercise.getByLabel('Weight set 1 (lb)',{exact:true}).fill('135');
 await reps.fill('5');
 await rpe.fill('8.5');
 await expect(completed).toHaveText(/^1\s*\//);
 await expect(volume).toHaveText('675 lb');
 await type.selectOption('isometric');
 await expect(reps).toHaveCount(0);
 await expect(seconds).toHaveValue('');
 await expect(completed).toHaveText(/^0\s*\//);
 await expect(rpe).toHaveValue('8.5');
 await seconds.fill('32.5');
 await expect(completed).toHaveText(/^1\s*\//);
 await expect(volume).toHaveText('0 lb');
 await expect(exercise.getByLabel('Set type for set 2',{exact:true})).toHaveValue('reps');
 expect(await exercise.locator('.settable').evaluate(table=>table.scrollWidth<=table.clientWidth+1)).toBe(true);

 await page.reload();
 await page.getByLabel('Workout date').fill(DAY);
 await expect(type).toHaveValue('isometric');
 await expect(seconds).toHaveValue('32.5');
 await expect(rpe).toHaveValue('8.5');
 await type.selectOption('reps');
 await expect(reps).toHaveValue('5');
 await type.selectOption('isometric');
 await expect(seconds).toHaveValue('32.5');

 await page.getByLabel('Workout date').fill(nextDay);
 await expect(exercise.locator('.previous-performance summary')).toContainText('135 lb · 32.5 s hold @ 8.5 RPE');
 await openTab(page,'Settings & backup');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export sets CSV',exact:true}).click();
 const stream=await (await download).createReadStream();
 const chunks=[];
 for await(const chunk of stream)chunks.push(chunk);
 const csv=Buffer.concat(chunks).toString();
 expect(csv).toContain('"Set mode","Duration (seconds)"');
 expect(csv).toContain('"1","135","","8.5","Top","true","external","External load","Isometric hold","32.5"');
});
