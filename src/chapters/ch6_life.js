// Chapter 6: the life corridor — the same enzyme in the clinic, the kitchen, first aid and the laundry.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TUNE } from '../lab/labScene.js';
import { finishCorridor } from '../lab/corridor.js';
import { createFigure } from '../lab/crew.js';
import { boardAtStation } from './kit.js';

const CASES = [
  { id: 'fever', answers: [['האנזימים בגוף משנים צורה', true], ['הדם מתחיל לרתוח', false], ['הלב מתעייף מהר', false]], pose: 'lying' },
  { id: 'bread', answers: [['החום שינה את צורת האנזימים בשמרים', true], ['חסר סוכר בבצק', false], ['מים רותחים כבדים מדי', false]], pose: 'stand' },
  { id: 'wound', answers: [['קטלאז בתאי הגוף מפרק את מי החמצן', true], ['מי החמצן רותחים על העור', false], ['חיידקים מתפוצצים', false]], pose: 'stand' },
  { id: 'wash', answers: [['האנזימים באבקה יאבדו את צורתם', true], ['האבקה לא תימס במים חמים', false], ['הבגדים יתייבשו מהר מדי', false]], pose: 'stand' },
];

let corridor = null;
async function loadCorridor(ctx) {
  if (corridor) return corridor;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [g, lm] = await Promise.all([loader.loadAsync('assets/corridor.glb'), new THREE.TextureLoader().loadAsync('assets/corridor_lightmap.webp')]);
  lm.flipY = false; lm.channel = 1; lm.colorSpace = THREE.SRGBColorSpace;
  const nodes = {};
  g.scene.traverse(o => {
    if (/^(ST_|A_|TP_)/.test(o.name)) nodes[o.name] = o;
    if (!o.isMesh) return;
    let p = o; while (p && !p.name.startsWith('CORR_')) p = p.parent;
    const m = o.material;
    if (p?.name.replace(/_\d+$/, '') === 'CORR_static') { m.lightMap = lm; m.lightMapIntensity = TUNE.lightMapIntensity; m.envMapIntensity = TUNE.staticEnv; }
    else m.envMapIntensity = TUNE.detailEnv;
  });
  finishCorridor(g.scene);
  g.scene.visible = false;
  ctx.engine.scene.add(g.scene); ctx.corridorRoot = g.scene;
  corridor = { root: g.scene, nodes };
  ctx.loco.addStation('corr', nodes.ST_corr, nodes.TP_corr);
  for (let i = 1; i <= 4; i++) ctx.loco.addStation(`case${i}`, nodes[`ST_case${i}`], nodes[`TP_case${i}`]);
  return corridor;
}

export async function run(ctx, scope) {
  const { loco, robi, game, audio, ui, input, engine } = ctx;
  let cor;
  try { cor = await scope.guard(loadCorridor(ctx)); }
  catch (e) { if (scope.aborted) throw e; console.warn('corridor failed to load', e); return; }
  // The corridor is 11 m long. Cull the lab and its instruments behind the
  // west wall, including loose tools which are no longer children of lab.root.
  const far = engine.camera.far;
  function showCorridor(visible) {
    cor.root.visible = visible;
    engine.camera.far = visible ? 13 : far;
    engine.camera.updateProjectionMatrix();
  }
  scope.add(() => showCorridor(false));
  loco.setArea?.({ x0: 18.9, x1: 21.1, z0: 0.3, z1: 10.8, blocks: [] });
  scope.add(() => loco.setArea?.(null));
  // Robi crosses to the corridor while the screen is dark, together with the student
  await engine.fade(1, 250);
  showCorridor(true);
  await loco.goTo('corr', { fade: false });
  robi.placeNear(loco.stations.corr.pos, new THREE.Vector3(0.6, 0, 0.9), { instant: true });
  await engine.nextFrame();
  await engine.fade(0, 300);
  await scope.say('c6_intro');

  let firstTryCorrect = 0;
  await engine.fade(1,200);
  for (const [i, cs] of CASES.entries()) {
    const sid = `case${i + 1}`;
    const s = loco.stations[sid];
    const a = cor.nodes[`A_case${i + 1}`].getWorldPosition(new THREE.Vector3());
    const side = Math.sign(a.x-20);
    s.pos.x = 20-side*.64;
    await loco.goTo(sid,{fade:false});
    // The four doors have solid piers between them. Stage each shot in the dark
    // so the robot never takes a diagonal shortcut through the partition.
    robi.placeNear(s.pos,new THREE.Vector3(side*1.33,0,-1.08),{instant:true});
    const fig = scope.add(createFigure(ctx,{female:i===2,tint:i%2?0xe7efe9:0xefe7df}));
    let clearBed;
    if (cs.pose === 'lying') {
      fig.root.scale.setScalar(.88);
      fig.show(new THREE.Vector3(a.x,.96,a.z+.79));
      fig.root.rotation.x=-Math.PI/2;
      for (const side of ['L','R']) {
        fig.parts['C_arm'+side].rotation.z=0;
        fig.parts['C_elbow'+side].rotation.x=-.17;
      }
      const quilt = new THREE.PlaneGeometry(.79,1.08,36,44);
      quilt.rotateX(-Math.PI/2);
      const p=quilt.attributes.position;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j), z=p.getZ(j);
        p.setY(j,.17-.37*(x/.397)**8+.012*Math.sin(33*z+5*x)+.018*Math.cos(x*29));
      }
      quilt.computeVertexNormals();
      const blanket = new THREE.Mesh(quilt,new THREE.MeshStandardMaterial({color:0x729eb6,roughness:.94,side:THREE.DoubleSide}));
      blanket.position.set(a.x,.99,a.z+.285);engine.scene.add(blanket);
      const breathe=engine.onFrame(()=>{blanket.position.y=.99+.005*Math.sin(performance.now()*.0025);});
      ctx.patientVisible=true;
      clearBed=scope.add(()=>{
        if(!blanket.parent)return;
        breathe(); blanket.removeFromParent(); quilt.dispose(); blanket.material.dispose(); ctx.patientVisible=false;
      });
    } else {
      fig.show(new THREE.Vector3(20+side*1.37,0,a.z+.46),s.pos);
    }
    await engine.nextFrame();
    await engine.fade(0,270);
    await scope.say(`c6_${cs.id}_q`);
    const b = boardAtStation(ctx, scope, sid, { dist:.82, height:i===0?1.335:1.17, side:i===0?0:-side*.17 });
    const order = [0, 1, 2].sort(() => Math.random() - 0.5);
    let first = true, done;
    const answered = new Promise(r => { done = r; });
    const cards = order.map((k, j) => {
      const [label, ok] = cs.answers[k];
      const c = scope.add(ui.card({ w: 0.42, h: 0.085, label, onSelect: cc => {
        if (cc.state === 'right') return;
        if (ok) { cc.setState('right'); audio.sfx('ok'); done(); }
        else { cc.setState('wrong'); audio.sfx('no'); first = false; audio.say('c6_wrong'); }
      } }));
      c.mesh.position.set(0, 0.1 - j * 0.1, 0.01); b.add(c.mesh);
      return c;
    });
    if (ctx.auto || ctx.review) setTimeout(() => input.select(cards[order.indexOf(0)].mesh),ctx.auto?60:1800);
    await scope.guard(answered);
    if (first) firstTryCorrect++;
    if (first) game.addScore(100);   // comprehension, not a lab decision: bonus only, no star penalty
    robi.face('wow');
    await scope.wait(380);
    cards.forEach(c => c.dispose());
    await Promise.all([scope.say(`c6_${cs.id}_why`),cs.pose==='stand'?fig.gesture('nod'):robi.gesture('point')]);
    robi.face('happy');
    if(i===CASES.length-1)await scope.say('c6_done');
    await engine.fade(1,220);
    clearBed?.(); fig.dispose();
  }
  if (firstTryCorrect >= 3) game.award('lifeScience');
  loco.setArea?.(null);
  showCorridor(false);
  await loco.goTo('bench', { fade: false });
  robi.placeNear(loco.stations.bench.pos,new THREE.Vector3(1.64,0,-.99),{instant:true});
  await engine.nextFrame();
  await engine.fade(0, 220);
}
