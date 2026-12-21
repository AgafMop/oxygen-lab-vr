// Chapter 3 story events: Azoulay sets the generator to 60, a leaking stopper, and the dust storm hitting mid-trial.
import * as THREE from 'three';
import { createFigure } from '../lab/crew.js';
import { boardAtStation } from './kit.js';
import { makeTween } from '../core/tween.js';

/** Two-button decision on a board in front of the robot station. Resolves true for the first (honest) choice. */
export async function decide(ctx, scope, [yesLabel, noLabel], { station = 'robot', place = { dist: 0.72, height: 1.22, side: 0.12 } } = {}) {
  const b = boardAtStation(ctx, scope, station, place);   // robot station default: clear of Robi's face
  let onPick = () => {};
  const yes = scope.add(ctx.ui.button3d(yesLabel, () => onPick(true), { w: 0.3, h: 0.08 }));
  const no = scope.add(ctx.ui.button3d(noLabel, () => onPick(false), { style: 'ghost', w: 0.3, h: 0.08 }));
  yes.mesh.position.set(0.17, 0, 0.01); no.mesh.position.set(-0.17, 0, 0.01); b.add(yes.mesh, no.mesh);
  const v = await scope.guard(new Promise(r => { onPick = r; if (ctx.auto) setTimeout(() => ctx.input.select(yes.mesh), 60); }));
  yes.dispose(); no.dispose();
  return v;
}

/** Where Azoulay stands to work the generator console: in front of the dial (toward the room), facing it. */
export function consoleSpot(ctx) {
  const dial = ctx.lab.props.P_generatorDial.getWorldPosition(new THREE.Vector3());
  return {
    pos:new THREE.Vector3(dial.x+.17,0,dial.z+.48),
    look:new THREE.Vector3(dial.x+.27,0,dial.z),
    projection:new THREE.Vector3(-3.36,0,-1.66)
  };
}

export async function azoulayScene(ctx, scope) {
  const { loco, mood, lab, audio, engine, robi } = ctx;
  const tween = makeTween(engine, ctx.animSpeed);
  const st = loco.stations.generator.pos;
  const spot = consoleSpot(ctx);
  const az = scope.add(createFigure(ctx, { female: true }));
  const cmd = scope.add(createFigure(ctx, { hologram: true }));
  const previous = robi.root.position.clone();
  await engine.fade(1,220);
  await loco.goTo('generator',{fade:false});
  az.show(new THREE.Vector3(-3.08,0,1.47),spot.pos);
  robi.placeNear(st,new THREE.Vector3(-1.13,0,-1.34),{instant:true});
  ctx.storyPhase = 'azoulay';
  await engine.nextFrame();
  await engine.fade(0,360);
  const dial = lab.props.P_generatorDial;
  await Promise.all([scope.say('azoulay_1'),(async()=>{
    await az.walkTo(spot.pos, { lookAt: spot.look });
    await az.gesture('dial',-2.15);
  })()]);
  robi.face('oops');
  audio.sfx('alarm'); mood.set({ alarm: 1 });
  await Promise.all([scope.say('azoulay_2'),mood.to('gen',.02,1800),az.gesture('slump')]);
  cmd.root.scale.setScalar(.84);
  cmd.show(spot.projection,st);
  await Promise.all([az.gesture('unslump'),tween(550,k=>{cmd.root.scale.y=.84*k;})]);
  if (ctx.params.has('hold')) await scope.guard(new Promise(r => setTimeout(r, 4000)));
  await Promise.all([scope.say('azoulay_3'),az.turnTo(cmd.root.position),cmd.gesture('point')]);
  await az.turnTo(st);
  await Promise.all([scope.say('azoulay_4'),az.gesture('shrug')]);
  await Promise.all([scope.say('azoulay_5'),cmd.gesture('nod')]);
  ctx.game.note('ד״ר אזולאי כיוונה את המחולל ל-60° בלי לבדוק, והחמצן צנח!');
  await Promise.all([tween(700,k=>{dial.rotation.z=-2.15*(1-k);}),mood.to('gen',.15,1500),mood.to('alarm',0,1500)]);
  await engine.fade(1,240);
  az.dispose(); cmd.dispose();
  ctx.storyPhase = null;
  await loco.goTo('robot',{fade:false});
  robi.face('happy');
  robi.placeNear(previous,new THREE.Vector3(),{instant:true});
  await engine.nextFrame();
  await engine.fade(0,280);
}

/** Orange leak bubbles escaping the robot flask's stopper while `p` runs. */
export function leakFx(ctx, scope, flask, { subtle = false } = {}) {
  const { engine } = ctx;
  const N = subtle ? 14 : 60, rate = subtle ? 0.12 : 0.6, size = subtle ? 0.6 : 1;   // subtle: a few clear bubbles you only see if you look
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: subtle ? 0xdff6ff : 0xff9a4a, transparent: true, opacity: subtle ? 0.6 : 0.85 }), N);
  mesh.frustumCulled = false; engine.scene.add(mesh); scope.add(mesh);
  const P = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const mouth = flask.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.15, 0));
  const off = engine.onFrame(dt => {
    if (P.length < N && Math.random() < rate) P.push({ p: mouth.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.12), s: (0.004 + Math.random() * 0.004) * size, age: 0 });
    for (let i = P.length - 1; i >= 0; i--) { const b = P[i]; b.age += dt; b.p.addScaledVector(b.v, dt); if (b.age > 1.4) P.splice(i, 1); }
    mesh.count = P.length; mesh.visible = P.length > 0;
    P.forEach((b, i) => { M4.compose(b.p, Q, S.setScalar(b.s)); mesh.setMatrixAt(i, M4); });
    if (P.length) mesh.instanceMatrix.needsUpdate = true;
  });
  scope.add(off);
  return () => { off(); engine.scene.remove(mesh); };
}

/** One pressure front drives the view through the glass, the cabin and the sound. */
export async function stormHits(ctx, scope) {
  const { engine, mood, audio, lab:{weather} }=ctx;
  const tween=makeTween(engine,ctx.animSpeed);
  const before={...mood.state};
  const sky=engine.scene.backgroundIntensity;
  let active=true;
  function setForce(f) {
    if(!active)return;
    weather.storm=f;
    weather.cabin=THREE.MathUtils.smoothstep(f,.42,1);
    engine.scene.backgroundIntensity=sky*(1-.69*f);
    mood.set({
      light:THREE.MathUtils.lerp(before.light,.39,weather.cabin),
      flicker:.54*weather.cabin,
      alarm:THREE.MathUtils.smoothstep(f,.69,1)
    });
  }
  function reset(){
    if(!active)return;
    setForce(0);
    active=false;
    mood.set(before);
    audio.sfx('wind',0);
    ctx.storyPhase=null;
  }
  scope.add(reset);
  ctx.storyPhase='storm';
  audio.sfx('rumble');audio.sfx('wind',.42);
  await scope.guard(tween(1950,k=>setForce(.58*k)));
  audio.sfx('grit');audio.sfx('wind',.78);
  await scope.guard(tween(1580,k=>setForce(.58+.42*k)));
  audio.sfx('alarm');
  if(ctx.params.has('hold'))await scope.guard(new Promise(r=>setTimeout(r,4000)));
  await scope.say('storm_1');
  audio.sfx('wind',.46);
  return async ()=>{
    audio.sfx('wind',0);
    await scope.guard(tween(2400,k=>setForce(1-k)));
    reset();
  };
}

export async function previewStorm(ctx,scope) {
  const {engine,loco,robi,robotApp:rapp,lab}=ctx;
  await engine.fade(1,180);
  await loco.goTo('window',{fade:false});
  rapp.reset();rapp.robotPrep();
  await rapp.setBath(40,100);
  await engine.nextFrame();
  await engine.fade(0,300);
  await scope.wait(950);
  const clear=await stormHits(ctx,scope);
  await engine.fade(1,180);
  await loco.goTo('robot',{fade:false});
  robi.placeNear(lab.anchors.A_robotBench.getWorldPosition(new THREE.Vector3()),new THREE.Vector3(-.45,0,.75),{instant:true});
  await engine.nextFrame();
  await engine.fade(0,220);
  robi.face('oops');robi.gesture('point');
  await Promise.all([rapp.setBath(32,1800),rapp.runTrial(21,2.4)]);
  robi.face('think');
  await scope.say('storm_2');
  await scope.wait(1100);
  await clear();
  await rapp.setBath(40,1000);
  robi.face('happy');
  await scope.say('storm_ok');
}
