import { test, expect } from '@playwright/test';

const SHOTS = 'test-results/shots';

async function boot(page, query = '') {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?test' + query);
  await expect(page.locator('#enter')).toBeEnabled({ timeout: 120_000 });
  await page.click('#enter');
  await page.waitForFunction(() => window.__ctx?.ready === true);
  return errors;
}

// every string drawn on a 3D panel stayed inside its box at a readable size (ui.textAudit, ?test only)
const expectTextFits = async page => expect(await page.evaluate(() => window.__ctx.ui.textAudit.map(v => `${v.name}: «${v.text}» ${v.overflow ? 'overflow' : ''}${v.small ? `small ${v.px}px<${v.need}` : ''}`))).toEqual([]);

const budget = page => page.evaluate(() => {
  const { renderer, scene, camera } = window.__ctx.engine;
  renderer.info.autoReset = false; renderer.info.reset();
  renderer.render(scene, camera);
  const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  renderer.info.autoReset = true;
  return r;
});

test('ui: card, subtitle and O2 meter render in Hebrew', async ({ page }) => {
  const errors = await boot(page, '&uidemo');
  await page.waitForTimeout(700);
  await expect(page.locator('#sub')).toContainText('רובי');
  await expect(page.locator('#o2 b')).toHaveText('05:15');
  await page.screenshot({ path: `${SHOTS}/ui.png` });
  expect(errors).toEqual([]);
});

test('review #3: text that does not fit its box is reported even inside the canvas', async ({ page }) => {
  const errors = await boot(page, '&uidemo');
  const audit = await page.evaluate(() => {
    const ui = window.__ctx.ui;
    ui.panel({ w: 0.4, h: 0.2, name: 'fitProbe', draw(g, W, H) { ui.fitText(g, 'מילה '.repeat(8), { x: 20, y: 10, w: W * 0.3, h: H * 0.1, maxPx: 40, minPx: ui.minPx(900), valign: 'top', font: ui.FONT }); } });
    return ui.textAudit.filter(v => v.name === 'fitProbe').map(v => v.overflow);
  });
  expect(audit.length).toBeGreaterThan(0);
  expect(audit[0]).toBe(true);
  expect(errors).toEqual([]);
});

test('notebook: hypothesis, protocol, results with a struck reading, log and conclusion; flips and closes', async ({ page }) => {
  const errors = await boot(page, '&nogame');
  const titles = await page.evaluate(() => {
    const { game, notebook } = window.__ctx;
    game.s.chapter = 'graph'; game.s.flags.notebook = true; game.s.hypothesis = 'peak';
    game.s.hypSentence = { text: 'כאשר הטמפרטורה תעלה, כמות החמצן תעלה.' };
    [[20, 11], [20, 5.5, 'leak'], [20, 11.5], [40, 40.5], [40, 41.5], [40, 39.5]].forEach(([T, v, r]) => game.addTrial(T, { volume: v, by: 'student', valid: !r, reason: r }, { free: true }));
    game.note('ד״ר אזולאי כיוונה את המחולל ל-60° בלי לבדוק, והחמצן צנח!');
    game.s.peakPick = 40;
    notebook.sync(); notebook.open(0);
    return notebook.pages().map(p => p.title);
  });
  expect(titles).toEqual(['השערת המחקר', 'מהלך הניסוי', 'תוצאות: נפח החמצן (מ״ל) בכל מדידה', 'יומן המעבדה', 'מסקנה']);
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__ctx.notebook.flip(1));
  expect(await page.evaluate(() => window.__ctx.notebook.page)).toBe(4);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/notebook.png` });
  await expectTextFits(page);
  await page.keyboard.press('KeyB');                      // desktop: the B key toggles it
  expect(await page.locator('#notebookBtn').count()).toBe(0);   // no HUD button: the book on the desk is enough
  expect(await page.evaluate(() => window.__ctx.notebook.isOpen)).toBe(false);
  // the closed book has a fixed home at every station: nothing pokes into it, and turning doesn't move it
  const homes = await page.evaluate(async () => {
    const THREE = await import('three');
    const { loco, lab, engine } = window.__ctx;
    const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const book = engine.scene.getObjectByName('notebook'), rc = new THREE.Raycaster(), out = {};
    const solids = [lab.root, ...Object.values(lab.props).filter(o => !o.parent?.name?.startsWith('P_'))];
    for (const id of ['bench', 'robot', 'generator', 'entry']) {
      await loco.goTo(id, { fade: false }); await frame();
      const at = book.position.clone(), q = book.quaternion.clone();
      let worst = -1;
      for (let i = 0; i <= 6; i++) for (let k = 0; k <= 6; k++) {
        const p = new THREE.Vector3(-0.09 + 0.18 * i / 6, 0, -0.12 + 0.24 * k / 6).applyQuaternion(q).add(at); p.y = 2.5;
        rc.set(p, new THREE.Vector3(0, -1, 0));
        const hit = rc.intersectObjects(solids, true)[0];
        if (hit) worst = Math.max(worst, hit.point.y);
      }
      engine.rig.rotation.y += 1.2; await frame();
      const moved = book.position.distanceTo(at) + book.quaternion.angleTo(q);
      engine.rig.rotation.y -= 1.2; await frame();
      out[id] = { poke: +(worst - (at.y - 0.011)).toFixed(3), moved: +moved.toFixed(4) };
    }
    return out;
  });
  for (const [id, h] of Object.entries(homes)) {
    expect(h.poke, `something pokes into the notebook at ${id}`).toBeLessThan(0.005);
    expect(h.moved, `the notebook moved when turning at ${id}`).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('preview: stations can be visited without starting a chapter', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?test&preview');
  await expect(page.locator('#tour')).toBeVisible();
  for (const id of ['entry', 'robot', 'generator', 'bench']) {
    const button = page.locator(`#tour [data-place="${id}"]`);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await page.waitForFunction(() => window.__ctx.engine.fadeLevel() === 0);
  }
  expect(await page.evaluate(() => window.__runs || 0)).toBe(0);
  await expect(page.locator('#o2')).toBeHidden();
  await page.locator('#tour > a').click();
  await expect(page.locator('#enter')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('review: working window, dial contact and isolated results', async ({ page }) => {
  test.setTimeout(180_000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('/?test&review=window');
  await expect(page.locator('#clips a')).toHaveCount(7);
  await page.evaluate(()=>localStorage.setItem('oxylab.v1','"original"'));
  const outside=()=>page.evaluate(()=>{
    const c=window.__ctx, world=c.lab.root.getObjectByName('TamarExterior');
    return {station:c.loco.current, visible:world?.visible, z:c.engine.rig.position.z};
  });
  const near=await outside();
  expect(near).toMatchObject({station:'window',visible:true});
  await page.click('#windowControls [data-place=bench]');
  await page.waitForFunction(()=>window.__ctx.loco.current==='bench');
  expect((await outside()).z).toBeGreaterThan(near.z+1);
  await page.goto('/?test&auto&review=azoulay&animspeed=1');
  await page.click('#playClip');
  await page.waitForFunction(()=>window.__ctx.lab.props.P_generatorDial.rotation.z<-.25);
  expect(await page.evaluate(()=>{
    const c=window.__ctx, v=c.robi.root.position.clone();
    const hand=c.engine.scene.getObjectByName('C_handR').localToWorld(v.clone().set(0,-.066,0));
    return hand.distanceTo(c.lab.props.P_generatorDial.localToWorld(v.set(0,0,.05)));
  })).toBeLessThan(.012);
  await page.waitForFunction(()=>window.__gameDone===true);
  expect(await page.evaluate(()=>[...window.__ctx.collisionAudit,...window.__ctx.motionAudit])).toEqual([]);
  await page.goto('/?test&auto&review=end');
  await page.click('#playClip');
  await page.waitForFunction(()=>window.__gameDone===true);
  expect(await page.evaluate(()=>localStorage.getItem('oxylab.v1'))).toBe('"original"');
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('weather: tyre travel, dust wake, outside front and indoor recovery', async ({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/?test&review=window');
  await page.waitForFunction(()=>window.__ctx?.loco?.current==='window');
  const travel=await page.evaluate(async()=>{
    const {lab,engine}=window.__ctx;
    const rover=lab.root.getObjectByName('TamarRover');
    const wheels=rover.getObjectByName('RollingWheels');
    const angles=()=>Array.from({length:wheels.count},(_,i)=>{
      const m=wheels.instanceMatrix.array;
      return Math.atan2(m[16*i+1],m[16*i]);
    });
    const before=angles(), start=rover.position.x;
    while(rover.position.x-start<.22)await engine.nextFrame();
    const delta=(rover.position.x-start)/.48;
    return {errors:angles().map((a,i)=>Math.abs(Math.sin((a-before[i]+delta)/2))),
      wake:rover.getObjectByName('WheelWake').visible};
  });
  expect(travel.wake).toBe(true);
  expect(travel.errors).toHaveLength(6);
  expect(Math.max(...travel.errors)).toBeLessThan(.001);
  await page.waitForFunction(()=>window.__ctx.lab.weather.swirl>.65);
  expect(await page.evaluate(()=>window.__ctx.lab.weather.cabin)).toBe(0);
  await page.goto('/?test&review=storm&auto&animspeed=2');
  await page.click('#playClip');
  await page.waitForFunction(()=>window.__ctx.lab.weather.storm>.11 && window.__ctx.lab.weather.storm<.4);
  expect(await page.evaluate(()=>window.__ctx.lab.weather.cabin)).toBe(0);
  await page.waitForFunction(()=>window.__ctx.loco.current==='robot'&&window.__ctx.lab.weather.cabin>.9);
  const active=()=>page.evaluate(()=>['SandFront','WindowSand','CabinGrit','VentDust'].map(n=>window.__ctx.lab.root.getObjectByName(n).visible));
  expect(await active()).toEqual([true,true,true,true]);
  await page.waitForFunction(()=>window.__gameDone);
  expect(await active()).toEqual([false,false,false,false]);
  expect(await page.evaluate(()=>window.__ctx.engine.scene.backgroundIntensity)).toBe(1);
  expect(errors).toEqual([]);
});

test('boots and teleports', async ({ page }) => {
  const errors = await boot(page, '&nogame');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/bench.png` });
  const b1 = await budget(page);

  await page.evaluate(() => window.__ctx.loco.goTo('robot'));
  const d = await page.evaluate(() => {
    const { engine, loco } = window.__ctx;
    const head = engine.headPosition();
    const s = loco.stations.robot.pos;
    return Math.hypot(head.x - s.x, head.z - s.z);
  });
  expect(d).toBeLessThan(0.3);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/robot.png` });
  const b2 = await budget(page);

  for (const id of ['entry', 'generator']) {
    await page.evaluate(i => window.__ctx.loco.goTo(i), id);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${id}.png` });
  }
  console.log('budget bench', b1, 'robot', b2);
  for (const b of [b1, b2]) { expect(b.calls).toBeLessThanOrEqual(150); expect(b.tris).toBeLessThanOrEqual(300_000); }
  expect(errors).toEqual([]);
});

for (const id of ['splash', 'sealedBlast', 'elephantToothpaste', 'acidMelt', 'boil', 'cylinderNotFilled']) {
  test(`fx: ${id}`, async ({ page }) => {
    const errors = await boot(page, `&auto&fx=${id}`);
    await page.waitForFunction(() => window.__fxMid === true);
    await page.waitForTimeout(id === 'splash' ? 150 : 900);
    await page.screenshot({ path: `${SHOTS}/fx-${id}.png` });
    await page.waitForFunction(() => window.__fxDone === true, null, { timeout: 120_000 });
    expect(errors).toEqual([]);
  });
}

test('trial demo: bubbles fill the cylinder', async ({ page }) => {
  const errors = await boot(page, '&auto&trialdemo');
  await page.waitForFunction(() => window.__running === true && window.__ctx.app.gasMl() > 8, null, { timeout: 120_000 });
  await page.screenshot({ path: `${SHOTS}/trial-running.png` });
  await page.waitForFunction(() => window.__fxDone === true, null, { timeout: 120_000 });
  const gas = await page.evaluate(() => window.__ctx.app.gasMl());
  expect(gas).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('chapter 1 auto', async ({ page }) => {
  const errors = await boot(page, '&auto&only=hypothesis');
  await page.waitForFunction(() => window.__ctx.loco.current === 'bench' && document.querySelectorAll('canvas').length, null, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/ch1.png` });
  await page.waitForFunction(() => window.__chapterDone === 'hypothesis', null, { timeout: 150_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(s.hypothesis).toBe('peak');
  expect(s.hypSentence.text).toBe('כאשר הטמפרטורה תעלה, כמות החמצן תעלה ואז תרד.');   // the research hypothesis, written before the graph
  expect(s.flags.varsFirstTry).toBe(true);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

const handOf = s => Object.entries(s.trials).filter(([, l]) => l.some(t => t.by === 'student' && t.valid)).map(([T]) => Number(T));

const own = (s, T) => (s.trials[T] || []).filter(t => t.by === 'student');

test('chapter 2 auto: two chosen temperatures × three repeats, a built-in leak caught by the why-three card', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&hand=20,40&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 300_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(handOf(s)).toEqual([20, 40]);
  for (const T of [20, 40]) expect(own(s, T).filter(t => t.valid).length).toBe(3);
  const leak = own(s, 20).filter(t => t.meta === 'leak');
  expect(leak.length).toBe(1);
  expect(leak[0].valid).toBe(false);                      // the auto driver disqualifies it on the why-three card
  expect(own(s, 20).length).toBe(4);
  expect(s.o2).toBe(360 - 15 * 7);
  expect(await page.evaluate(() => window.__ctx.why3Shown)).toBe(3);   // 20° twice (before and after the redo) + 40°
  expect(s.flags.notebook).toBe(true);                     // Robi introduced the notebook after the first good reading
  expect(await page.evaluate(() => window.__ctx.notebook.isOpen)).toBe(false);
  await page.screenshot({ path: `${SHOTS}/ch2-done.png` });
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('review #1: when the first temperature is 70° the built-in leak moves to the second one', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&hand=70,20&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 400_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(own(s, 70).some(t => t.meta === 'leak')).toBe(false);
  expect(own(s, 20).filter(t => t.meta === 'leak').length).toBe(1);
  expect(own(s, 20).find(t => t.meta === 'leak').valid).toBe(false);   // caught on the why-three card
  expect(errors).toEqual([]);
});

test('chapter 2 autofail sealedBlast costs 15 more minutes', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&autofail=sealedBlast&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 300_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(handOf(s)).toEqual([20, 40]);
  expect(s.o2).toBe(360 - 15 * 7 - 15);
  expect(errors).toEqual([]);
});

test('chapter 2: a failed trial is redone at the same temperature', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&autofail=cylinderNotFilled&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 300_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(own(s, 20)[0].valid).toBe(false);
  expect(own(s, 20)[0].reason).toBe('cylinder');
  expect(own(s, 20).filter(t => t.valid).length).toBe(3);
  expect(handOf(s)).toEqual([20, 40]);
  expect(errors).toEqual([]);
});

test('chapter 2: 90° is a boil trap — no trial there, chosen again', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&autofail=boil&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 300_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(s.trials[90]).toBeUndefined();
  expect(s.mistakes).toContain('boiling');
  expect(s.o2).toBe(360 - 15 - 15 * 7);
  expect(handOf(s)).toEqual([20, 40]);
  expect(errors).toEqual([]);
});

test('chapter 2 autofail acidMelt: game over, restore, finish', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&autofail=acidMelt&seed=7');
  await page.waitForFunction(() => window.__gameOver === 1, null, { timeout: 170_000 });
  await page.screenshot({ path: `${SHOTS}/gameover.png` });
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 400_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(s.o2).toBe(360 - 15 * 7);
  expect(s.flags.hadGameOver).toBe(true);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('chapter 3 auto: plan, 15 robot trials, one unmixed outlier', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=robot');
  await page.waitForFunction(() => Object.values(window.__ctx.game.s.trials).flat().length >= 9, null, { timeout: 170_000 });
  await page.screenshot({ path: `${SHOTS}/ch3-running.png` });
  await page.waitForFunction(() => window.__chapterDone === 'robot', null, { timeout: 170_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  const all = Object.values(s.trials).flat();
  expect(all.length).toBe(17);                                   // 6 hand + 9 robot + leak + storm (both redone)
  expect(all.filter(t => t.meta === 'unmixed').length).toBe(1);
  expect(all.filter(t => t.reason === 'leak').length).toBe(1);
  expect(all.filter(t => t.reason === 'storm').length).toBe(1);
  expect(s.badges).toContain('stormCalm');
  expect(s.plan).toEqual([10, 20, 30, 40, 50]);
  for (const T of s.plan) expect(s.trials[T].filter(t => t.valid).length).toBe(3);
  expect(all.filter(t => t.fill).length).toBe(0);                // the student's temperatures already have three repeats
  expect(s.o2).toBe(270 - 15 * all.filter(t => t.by === 'robot').length);
  await page.evaluate(() => window.__ctx.loco.goTo('robot', { fade: false }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/graph-wall.png` });
  expect(errors).toEqual([]);
});

test('chapter 3: a student\'s kept deviating reading is the outlier, the robot plants none', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=robot&handLeak=20');
  await page.waitForFunction(() => window.__chapterDone === 'robot', null, { timeout: 300_000 });
  const r = await page.evaluate(async () => {
    const { findOutliers } = await import('./src/game/model.js');
    const s = window.__ctx.game.s;
    const byT = Object.fromEntries(Object.entries(s.trials).map(([T, l]) => [T, l.filter(t => t.valid).map(t => t.volume)]));
    return { out: findOutliers(byT), robotUnmixed: Object.values(s.trials).flat().filter(t => t.by === 'robot' && t.meta === 'unmixed').length };
  });
  expect(r.out).toEqual([{ temp: 20, index: 1 }]);
  expect(r.robotUnmixed).toBe(0);
  expect(errors).toEqual([]);
});

test('chapter 3 low oxygen: game over mid-run, then restore and finish', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=robot&o2run=40');
  await page.waitForFunction(() => window.__gameOver === 1, null, { timeout: 170_000 });
  await page.waitForFunction(() => window.__chapterDone === 'robot', null, { timeout: 170_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  const all = Object.values(s.trials).flat();
  expect(all.length).toBe(17);
  expect(s.o2).toBe(270 - 15 * all.filter(t => t.by === 'robot').length);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('chapter 4 auto: outlier disqualified, peak found, enzyme zoom', async ({ page }) => {
  const errors = await boot(page, '&auto&only=graph&zoomhold');
  for (const phase of ['cold', 'warm', 'hot']) {
    await page.waitForFunction(p => window.__ctx.zoomPhase === p, phase, { timeout: 170_000 });
    await page.waitForTimeout(phase === 'hot' ? 2500 : 1500);
    await page.screenshot({ path: `${SHOTS}/zoom-${phase}.png` });
  }
  await page.waitForFunction(() => window.__chapterDone === 'graph', null, { timeout: 170_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(s.trials[30][2].valid).toBe(false);
  expect(s.badges).toContain('detective');
  expect(s.badges).toContain('scienceSense');
  expect(s.flags.decisionWrong).toBeFalsy();
  expect(Math.abs(s.peakPick - 45)).toBeLessThanOrEqual(5);
  const calls = await page.evaluate(() => window.__ctx.engine.renderer.info.render.calls);
  expect(calls).toBeLessThanOrEqual(150);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('chapter 4: a kept student leak is walked with the leak cause', async ({ page }) => {
  const errors = await boot(page, '&auto&only=graph&handLeak=20');
  await page.waitForFunction(() => window.__chapterDone === 'graph', null, { timeout: 300_000 });
  const s = await page.evaluate(() => window.__ctx.game.s);
  expect(s.trials[20][1].valid).toBe(false);
  expect(s.trials[20][1].reason).toBe('leak');
  expect(s.trials[30][2].valid).toBe(false);
  expect(s.flags.decisionWrong).toBeFalsy();
  expect(errors).toEqual([]);
});

for (const ch of ['intro', 'robot', 'rescue', 'life']) {   // (bench: Robi stays put; covered by the hands test)
  test(`motion: nothing visibly jumps in ${ch}`, async ({ page }) => {
    test.setTimeout(900_000);
    const errors = await boot(page, `&auto&animspeed=2&only=${ch}&hand=20,40&seed=7`);
    await page.waitForFunction(c => window.__chapterDone === c, ch, { timeout: 880_000 });
    expect(await page.evaluate(() => window.__ctx.motionAudit)).toEqual([]);
    expect(await page.evaluate(() => window.__ctx.collisionAudit)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('chapter 6: the fever case shows a patient in the bed', async ({ page }) => {
  const errors = await boot(page, '&auto&only=life');
  await page.waitForFunction(() => window.__ctx.loco.current === 'case1' && window.__ctx.patientVisible === true, null, { timeout: 170_000 });
  await page.waitForFunction(() => window.__ctx.patientVisible && window.__ctx.engine.fadeLevel()===0);
  await page.screenshot({ path: `${SHOTS}/ch6-patient.png` });
  expect(errors).toEqual([]);
});

const screenOf = (page, expr) => page.evaluate(e => {
  const { engine } = window.__ctx; const o = eval(e);
  const v = (o.isVector3 ? o.clone() : o.getWorldPosition(new o.position.constructor())).project(engine.camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
}, expr);

test('desktop drag: dragging the 3% bottle over the flask pours', async ({ page }) => {
  const errors = await boot(page, '&handdemo');
  await page.waitForFunction(() => window.__handReady);
  await page.waitForTimeout(800);
  const b = await screenOf(page, 'window.__ctx.lab.props.P_bottle3.getWorldPosition(new window.__ctx.engine.camera.position.constructor()).add(new window.__ctx.engine.camera.position.constructor(0, 0.07, 0))');
  const m = await screenOf(page, 'window.__ctx.app.flaskMouth()');
  await page.mouse.move(b.x, b.y); await page.waitForTimeout(300);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(b.x + (m.x - b.x) * i / 10, b.y + (m.y - b.y) * i / 10); await page.waitForTimeout(60); }
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${SHOTS}/drag-pour.png` });
  const st = await page.evaluate(() => ({ lvl: window.__ctx.app.flaskLevel(), log: window.__ctx.handLog }));
  await page.mouse.up();
  expect(st.log).toContain('pour');
  expect(st.lvl).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

test('desktop drag on empty space still turns the view', async ({ page }) => {
  const errors = await boot(page, '&handdemo');
  await page.waitForFunction(() => window.__handReady);
  const yaw0 = await page.evaluate(() => window.__ctx.engine.camera.getWorldDirection(new window.__ctx.engine.camera.position.constructor()).x);
  await page.mouse.move(640, 120); await page.mouse.down(); await page.mouse.move(400, 120, { steps: 8 }); await page.mouse.up();
  const yaw1 = await page.evaluate(() => window.__ctx.engine.camera.getWorldDirection(new window.__ctx.engine.camera.position.constructor()).x);
  expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
});

test('chapter 2 hands: the virtual hand pours, spoons, stirs and plugs', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&auto&only=bench&hand=20,40&seed=7');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 470_000 });
  const log = await page.evaluate(() => window.__ctx.handLog);
  expect(log.slice(0, 5)).toEqual(['fillCylinder', 'pour', 'yeast', 'stir', 'stopper']);
  const s = await page.evaluate(() => window.__ctx.game.s);
  for (const T of [20, 40]) expect(s.trials[T].filter(t => t.by === 'student' && t.valid).length).toBe(3);
  expect(errors).toEqual([]);
});

test('full auto run: boot to the end screen', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = await boot(page, '&auto');
  const seen = new Set();
  for (const id of ['hypothesis', 'bench', 'robot', 'graph', 'end']) {
    await page.waitForFunction(i => window.__ctx.game.s.chapter === i, id, { timeout: 400_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/full-${id}.png` });
    seen.add(id);
  }
  await page.waitForFunction(() => window.__gameDone === true, null, { timeout: 300_000 });
  const final = await page.evaluate(() => window.__final);
  console.log('final', final, await page.evaluate(() => window.__budget));
  expect(final.stars).toBeGreaterThanOrEqual(2);
  const budget = await page.evaluate(() => window.__budget);
  for (const b of Object.values(budget)) { expect(b.calls).toBeLessThanOrEqual(150); expect(b.tris).toBeLessThanOrEqual(300_000); }
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

const ROBOT_SAVE = { seed: 3, chapter: 'robot', o2: 315, score: 0, hypothesis: 'peak', plan: [], trials: { 20: [11, 11.5, 10.5].map(volume => ({ volume, by: 'student', valid: true })), 40: [40, 41, 39.5].map(volume => ({ volume, by: 'student', valid: true })) }, badges: [], mistakes: [], flags: { goggles: true }, over: false };

test('resume: a saved checkpoint is only offered — the plain entry starts from the opening', async ({ page }) => {
  await page.goto('/?test');
  await page.evaluate(s => localStorage.setItem('oxylab.v1', JSON.stringify(s)), ROBOT_SAVE);
  const errors = await boot(page, '&auto');
  await page.waitForFunction(() => window.__ctx.game.s.chapter === 'intro', null, { timeout: 30_000 });
  await expect(page.locator('#resume')).toBeHidden();
  expect(errors).toEqual([]);
});

test('resume: the resume button continues from the saved chapter', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?test');
  await page.evaluate(s => localStorage.setItem('oxylab.v1', JSON.stringify(s)), ROBOT_SAVE);
  await page.goto('/?test&auto');
  await expect(page.locator('#resumeBtn')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('#resumeBtn')).toContainText('רובי מריץ ניסויים');
  await page.click('#resumeBtn');
  await page.waitForFunction(() => window.__ctx?.ready === true);
  await expect(page.locator('#resume')).toBeHidden();
  await page.waitForFunction(() => window.__ctx.game.s.chapter === 'robot', null, { timeout: 60_000 });
  await page.waitForFunction(() => window.__ctx.lockedTemps, null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__ctx.lockedTemps)).toEqual([20, 40]);
  expect(errors).toEqual([]);
});

test('intro video: plays on a screen with subtitles, then hands over to the lab state', async ({ page }) => {
  const errors = await boot(page, '&only=intro&video');
  await page.waitForFunction(() => window.__ctx.introPhase === 'video', null, { timeout: 60_000 });
  await page.waitForFunction(() => window.__ctx.introVideo?.currentTime > 2.5, null, { timeout: 30_000 });
  await page.screenshot({ path: `${SHOTS}/intro-video.png` });
  const mid = await page.evaluate(() => ({ lab: window.__ctx.lab.root.visible, sub: document.getElementById('sub').textContent }));
  expect(mid.lab).toBe(false);                 // the lab is hidden while the film plays
  expect(mid.sub).toContain('בסיס תמר');        // intro_1 is subtitled
  await page.evaluate(() => { window.__ctx.introVideo.currentTime = 46.5; });
  await page.waitForFunction(() => window.__chapterDone === 'intro', null, { timeout: 30_000 });
  const s = await page.evaluate(() => ({ done: window.__ctx.game.s.flags.introDone, lab: window.__ctx.lab.root.visible, gen: window.__ctx.mood.state.gen }));
  expect(s).toEqual({ done: true, lab: true, gen: 0.15 });
  expect(errors).toEqual([]);
});

test('intro video: a returning student can skip the film', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('oxylab.introSeen', 'true'); } catch {} });
  const errors = await boot(page, '&only=intro&video');
  await page.waitForFunction(() => window.__ctx.introVideo?.currentTime > 1, null, { timeout: 60_000 });
  await page.click('#skip');
  await page.waitForFunction(() => window.__chapterDone === 'intro', null, { timeout: 20_000 });
  const s = await page.evaluate(() => ({ paused: window.__ctx.introVideo.paused, lab: window.__ctx.lab.root.visible, done: window.__ctx.game.s.flags.introDone }));
  expect(s).toEqual({ paused: true, lab: true, done: true });
  expect(errors).toEqual([]);
});

test('intro: outside, storm hits, inside with alarms; then chapter 1 starts', async ({ page }) => {
  const errors = await boot(page, '&auto&only=intro&hold');
  for (const ph of ['outside', 'storm', 'hit', 'inside']) {
    await page.waitForFunction(p => window.__ctx.introPhase === p, ph, { timeout: 170_000 });
    await page.waitForTimeout(ph === 'storm' ? 2500 : 1200);
    await page.screenshot({ path: `${SHOTS}/intro-${ph}.png` });
  }
  await page.waitForFunction(() => window.__chapterDone === 'intro', null, { timeout: 170_000 });
  const s = await page.evaluate(() => ({ done: window.__ctx.game.s.flags.introDone, y: window.__ctx.engine.rig.position.y }));
  expect(s.done).toBe(true);
  expect(Math.abs(s.y)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('review F1: entering again (e.g. after the headset slept) never starts a second game', async ({ page }) => {
  const errors = await boot(page, '&auto&only=hypothesis');
  await page.evaluate(() => { document.getElementById('boot').hidden = false; });
  await page.click('#enter');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__runs)).toBe(1);
  expect(errors).toEqual([]);
});

test('review F6: a look-drag that ends on a card does not select it', async ({ page }) => {
  const errors = await boot(page, '&uidemo');
  await page.waitForTimeout(800);
  const card = await page.evaluate(() => { let m; window.__ctx.engine.scene.traverse(o => { if (o.isMesh && o.geometry?.parameters?.width === 0.32) m = o; }); return !!m; });
  expect(card).toBe(true);
  const sel = () => page.evaluate(() => { let st; window.__ctx.engine.scene.traverse(o => { if (o.isMesh && o.geometry?.parameters?.width === 0.32) st = o; }); return window.__ctx.input.hovered() === st; });
  // find the card on screen by sweeping the mouse
  const find = async () => { for (let x = 120; x < 1180; x += 40) for (let y = 100; y < 640; y += 40) { await page.mouse.move(x, y); if (await sel()) return { x, y }; } return null; };
  let at = await find();
  expect(at).not.toBeNull();
  await page.mouse.move(at.x - 120, at.y); await page.mouse.down(); await page.mouse.move(at.x, at.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__uiCardState)).not.toBe('sel');
  at = await find();                       // the drag turned the view: find the card again
  expect(at).not.toBeNull();
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__uiCardState)).toBe('sel');
  expect(errors).toEqual([]);
});

test('review F5: blocked localStorage still boots', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); });
  const errors = await boot(page, '&auto&only=hypothesis');
  await page.waitForFunction(() => window.__chapterDone === 'hypothesis', null, { timeout: 150_000 });
  expect(errors).toEqual([]);
});

test('review F7: recenter / teleport during the enzyme zoom cannot strand the player', async ({ page }) => {
  const errors = await boot(page, '&auto&only=graph&zoomhold');
  await page.waitForFunction(() => window.__ctx.zoomPhase === 'warm', null, { timeout: 170_000 });
  await page.evaluate(() => { window.__ctx.loco.recenter(); window.__ctx.loco.goTo('bench'); });
  await page.waitForFunction(() => window.__chapterDone === 'graph', null, { timeout: 170_000 });
  const y = await page.evaluate(() => window.__ctx.engine.rig.position.y);
  expect(Math.abs(y)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('chapter 5 auto: the generator is set to the student peak and the base is saved', async ({ page }) => {
  const errors = await boot(page, '&auto&only=rescue');
  await page.waitForFunction(() => window.__chapterDone === 'rescue', null, { timeout: 170_000 });
  const s = await page.evaluate(() => ({ rescued: window.__ctx.game.s.flags.rescued, gen: window.__ctx.mood.state.gen, alarm: window.__ctx.mood.state.alarm }));
  expect(s.rescued).toBe(true);
  expect(s.gen).toBeGreaterThan(0.9);
  expect(s.alarm).toBe(0);
  await page.screenshot({ path: `${SHOTS}/ch5.png` });
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('chapter 6 auto: four life cases in the corridor, then back to the lab', async ({ page }) => {
  const errors = await boot(page, '&auto&only=life');
  await page.waitForFunction(() => window.__ctx.loco.current === 'case1', null, { timeout: 170_000 });
  expect(await page.evaluate(() => window.__ctx.engine.camera.far)).toBeLessThan(18);
  await page.waitForFunction(() => window.__ctx.patientVisible && window.__ctx.engine.fadeLevel()===0);
  await page.screenshot({ path: `${SHOTS}/ch6-case1.png` });
  await page.waitForFunction(() => window.__ctx.loco.current === 'case2' && window.__ctx.engine.fadeLevel()===0, null, { timeout: 170_000 });
  await page.screenshot({ path: `${SHOTS}/ch6-case2.png` });
  await page.waitForFunction(() => window.__chapterDone === 'life', null, { timeout: 170_000 });
  const s = await page.evaluate(() => ({ badges: window.__ctx.game.s.badges, at: window.__ctx.loco.current }));
  expect(s.badges).toContain('lifeScience');
  expect(s.at).toBe('bench');
  expect(await page.evaluate(() => window.__ctx.engine.camera.far)).toBe(400);
  const calls = await page.evaluate(() => window.__budget.life.calls);
  expect(calls).toBeLessThanOrEqual(150);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('demo: Robi demonstrates a measurement; "next stage" skips the bench with the readings recorded', async ({ page }) => {
  test.setTimeout(480_000);
  const errors = await boot(page, '&demo&only=bench&seed=7&animspeed=8');
  await page.waitForFunction(() => !!window.__ctx.demoPlay, null, { timeout: 120_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/demo-bench.png` });
  // pick 30°, then let Robi run one measurement up to the reading board (selection blocked so the board stays open)
  await page.evaluate(() => { let chip; window.__ctx.engine.scene.traverse(o => { if (o.userData.temp === 30) chip = o; }); window.__ctx.input.select(chip); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__sel = window.__ctx.input.select; window.__ctx.input.select = () => {}; window.__ctx.demoPlay(); });
  await page.waitForFunction(() => !!document.querySelector('#sub') && /בחרו את הנפח/.test(document.querySelector('#sub').textContent), null, { timeout: 400_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/demo-reading.png` });
  await page.evaluate(() => { window.__ctx.input.select = window.__sel; });
  await page.click('#demoSkip');
  await page.waitForFunction(() => window.__chapterDone === 'bench', null, { timeout: 30_000 });
  const own = await page.evaluate(() => Object.values(window.__ctx.game.s.trials).map(l => l.filter(t => t.by === 'student' && t.valid).length).filter(n => n > 0));
  expect(own).toEqual([3, 3]);
  await expectTextFits(page);
  expect(errors).toEqual([]);
});

test('desktop click: a plain click on the cylinder fills it (no drag needed)', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await boot(page, '&only=bench&seed=7&animspeed=8');
  await page.waitForFunction(() => { let c; window.__ctx.engine.scene.traverse(o => { if (o.userData.temp === 30) c = o; }); return !!c; }, null, { timeout: 150_000 });
  await page.evaluate(() => { let c; window.__ctx.engine.scene.traverse(o => { if (o.userData.temp === 30) c = o; }); window.__ctx.input.select(c); });
  await page.waitForFunction(() => /ממלאים את המשורה/.test(document.querySelector('#sub')?.textContent || ''), null, { timeout: 90_000 });
  const c = await screenOf(page, 'new window.__ctx.engine.THREE.Box3().setFromObject(window.__ctx.lab.props.P_cylinder).getCenter(new window.__ctx.engine.camera.position.constructor())');
  await page.mouse.move(c.x, c.y); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__ctx.input.hovered() === window.__ctx.lab.props.P_cylinder)).toBe(true);
  await page.mouse.click(c.x, c.y);
  await page.waitForFunction(() => window.__ctx.handLog.includes('click:fillCylinder'), null, { timeout: 20_000 });
  expect(errors).toEqual([]);
});
