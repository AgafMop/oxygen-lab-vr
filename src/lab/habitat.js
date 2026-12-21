import * as THREE from 'three';

import { cabinSand } from '../fx/sand.js';
import { createOutpost } from './outpost.js';

export const paint = {
  M_panel: 0xa3b6bf, M_panelWarm: 0xb5c2c4, M_panelLow: 0x344964, M_rib: 0x445668,
  M_cabinet: 0x33485a, M_ceil: 0x405469, M_benchTop: 0x849ba9, M_orange: 0xff6728,
  M_crateA: 0xe46032, M_crateB: 0x536b77, M_alcove: 0x152c42, M_floor: 0x475a6c,
  M_leaf: 0x33802c, M_leaf2: 0x70ae48, M_reagentA: 0x155a72, M_reagentB: 0xa64a18,
};

function surface(w,h,draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'),w,h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function servicePanel() {
  const map = surface(1200,430,(g,w,h) => {
    const grad = g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#526877'); grad.addColorStop(.32,'#293d4d'); grad.addColorStop(1,'#11212d');
    g.fillStyle = grad; g.fillRect(0,0,w,h);
    g.fillStyle = '#0d202c'; g.beginPath(); g.roundRect(48,64,1104,302,32); g.fill();
    g.lineWidth = 6; g.strokeStyle = '#4b626f'; g.stroke();
    g.fillStyle = '#e3faff'; g.font = 'bold 92px "Segoe UI",sans-serif'; g.fillText('TAMAR',425,210);
    g.fillStyle = '#75dccc'; g.font = 'bold 46px monospace'; g.fillText('BIO LAB   /   02',430,290);
    g.save(); g.translate(270,215);
    g.fillStyle = '#fc7545'; g.beginPath(); g.arc(0,0,76,0,Math.PI*2); g.fill();
    g.strokeStyle = '#e3faff'; g.lineWidth = 9; g.beginPath(); g.ellipse(0,0,116,32,-.43,0,Math.PI*2); g.stroke();
    g.restore();
    for (const x of [26,1174]) for (const y of [26,404]) {
      g.fillStyle = '#152332'; g.beginPath(); g.arc(x,y,12,0,Math.PI*2); g.fill();
    }
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.576,.206,.026),
    new THREE.MeshBasicMaterial({map,toneMapped:false}));
  mesh.position.set(0,.865,-1.697);
  return mesh;
}

function worktop(env) {
  const map = surface(2048,640,(g,w,h) => {
    const grad = g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#1b2d3b'); grad.addColorStop(.21,'#577582'); grad.addColorStop(1,'#324956');
    g.fillStyle = grad; g.fillRect(0,0,w,h);
    for (let i=0;i<w;i+=40) {
      g.fillStyle = i%200 ? '#c4edf41a' : '#c4edf434';
      g.fillRect(i,0,2,h); g.fillRect(0,i,w,2);
    }
    g.lineWidth=3; g.strokeStyle='#98c4c9';
    g.beginPath(); g.roundRect(18,16,w-36,h-32,18); g.stroke();
    for (let x=40;x<w-40;x+=10) g.fillRect(x,h-42,2,x%50 ? 7 : 16);
    // Pools of task lighting under the shelf
    for (const x of [440,1024,1608]) {
      const l = g.createRadialGradient(x,44,2,x,44,342);
      l.addColorStop(0,'#a5eaff5c'); l.addColorStop(1,'#a5eaff00');
      g.fillStyle=l; g.fillRect(0,0,w,h);
    }
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.26,.684),
    new THREE.MeshStandardMaterial({map,roughness:.57,envMap:env,envMapIntensity:.53}));
  pad.rotation.x=-Math.PI/2;
  pad.position.set(0,.7206,-1.383);
  return pad;
}

// One instanced quad per tool. Contact fades as a tool is lifted.
function contacts(engine,root,P) {
  const items = [
    [P.P_bath,.184,.152], [P.P_trough,.155,.117], [P.P_stand,.083,.055],
    [P.P_timer,.052,.028], [P.P_yeastJar,.048,.048], [P.P_bottle3,.037,.037],
    [P.P_bottle30,.037,.037], [P.P_stopperTube,.019,.019], [P.P_stopperSealed,.019,.019],
    [P.P_spoon,.008,.079], [P.P_rod,.103,.006]
  ];
  const material = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 coord; varying vec3 center;
      void main(){
        coord = position.xy*2.;
        vec4 pos = instanceMatrix * vec4(position,1.);
        center = pos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * pos;
      }`,
    fragmentShader:`varying vec2 coord; varying vec3 center;
      void main(){
        float d = mix(length(coord),max(abs(coord.x),abs(coord.y)),.38);
        if(abs(center.x)>1.123 || abs(center.z+1.383)>.34) discard;
        gl_FragColor = vec4(.008,.022,.031,.62*(1.-smoothstep(.32,1.,d)));
      }`
  });
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,items.length);
  shadows.frustumCulled=false;
  shadows.renderOrder=-3;
  root.add(shadows);
  const p=new THREE.Vector3(), pScale=new THREE.Vector3(), m=new THREE.Matrix4();
  engine.onFrame(()=>{
    let n=0;
    for (const [o,x,z] of items) {
      o.getWorldPosition(p);
      if (!o.visible || p.y>.78) continue;
      const f = Math.max(0,1-(p.y-.72)/.06);
      m.makeRotationX(-Math.PI/2).scale(pScale.set((x*2.65+Math.min(x,.042))*f,(z*2.65+Math.min(z,.04))*f,1));
      m.setPosition(p.x+.003,.7213,p.z+.006);
      shadows.setMatrixAt(n++,m);
    }
    shadows.count=n;
    shadows.instanceMatrix.needsUpdate=true;
  });
}

function instrumentDetails(P) {
  const metal = new THREE.MeshStandardMaterial({color:0xc2d6e0, metalness:.82, roughness:.26});
  const edge = new THREE.MeshStandardMaterial({color:0xbfe9f2,roughness:.14,transparent:true,opacity:.7,depthWrite:false});
  function ring(parent,radius,tube,y,material) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(radius,tube,6,48),material);
    torus.rotation.x=Math.PI/2;
    torus.position.y=y;
    torus.renderOrder=3;
    parent.add(torus);
  }
  ring(P.P_flask,.0185,.00155,.145,edge);
  ring(P.P_flask,.044,.001,.006,edge);
  ring(P.P_yeastJar,.049,.0016,.082,metal);
  const ticks = surface(512,512,(g,w,h)=>{
    const fill=g.createRadialGradient(200,140,30,256,256,260);
    fill.addColorStop(0,'#587183'); fill.addColorStop(.84,'#20374b'); fill.addColorStop(1,'#091724');
    g.fillStyle=fill; g.fillRect(0,0,w,h);
    g.translate(256,256);
    for(let i=-12;i<=12;i++) {
      g.save(); g.rotate(i*.2); g.fillStyle=i>6?'#ff946b':'#c4e7ef';
      g.fillRect(-6,-229,12,i%3 ? 21 : 42);
      g.restore();
    }
    g.fillStyle='#80ffed'; g.fillRect(-12,-165,24,94);
  });
  for (const [parent,r,z] of [[P.P_bathDial,.021,.0104],[P.P_generatorDial,.086,.0256]]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r,48),new THREE.MeshBasicMaterial({map:ticks,toneMapped:false}));
    cap.position.z=z;
    parent.add(cap);
  }
  const label = surface(512,180,(g,w,h)=>{
    g.fillStyle='#293d49'; g.fillRect(0,0,w,h);
    g.fillStyle='#ffc465'; g.fillRect(0,0,w,12); g.fillRect(0,h-12,w,12);
    g.font='bold 104px Heebo, sans-serif'; g.fillStyle='#fff6e6'; g.textAlign='center';
    g.fillText('שמרים',w/2,120);
  });
  const strip = new THREE.Mesh(new THREE.CylinderGeometry(.0475,.0475,.037,32,1,true,-1.12,2.24),
    new THREE.MeshBasicMaterial({map:label,toneMapped:false}));
  strip.position.y=.044;
  P.P_yeastJar.add(strip);
}

// Analytic light falloff from recessed fixtures on the flat wall panels.
function panelLighting(shader) {
  shader.vertexShader = 'varying vec3 room;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    room = (modelMatrix * vec4(position,1.)).xyz;
  `);
  shader.fragmentShader = 'varying vec3 room;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 walls = vec2(3.89,2.89)-abs(room.xz);
    float corner = smoothstep(.0,.55,max(walls.x,walls.y));
    float floorDist = min(walls.x,walls.y);
    float edge = mix(smoothstep(.0,.4,floorDist),corner,smoothstep(.01,.13,room.y));
    float ceiling = smoothstep(0.,.48,3.-room.y);
    outgoingLight *= (.42+.58*edge) * (.52+.48*ceiling);
    float baseLight = max(0.,1.-length(vec2(room.y-.15,max(floorDist,0.)))*3.6);
    outgoingLight += vec3(.3,.105,.03)*baseLight*baseLight;
    if (room.y>1.) {
      float x = walls.x < walls.y ? room.z : room.x;
      float strip = abs(fract(x)-.5);
      float falloff = max(0.,1.-length(vec2(strip*1.65,(room.y-2.72)*.75)));
      outgoingLight *= .64 + .24*falloff;
      outgoingLight += vec3(.14,.22,.33)*falloff*falloff;
    }
    #include <opaque_fragment>
  `);
}

export function finishHabitat(engine,root,fittings,vista,props,rocks,rover,weather) {
  const env = engine.scene.environment;
  root.traverse(o=>{
    const m = o.material;
    if (!m?.lightMap) return;
    m.envMap=env;
    m.envMapIntensity=m.metalness>.5 ? .54 : .24;
    if(paint[m.name]) m.color.setHex(paint[m.name]);
    if(['M_floor','M_panel','M_panelWarm','M_panelLow'].includes(m.name)) m.onBeforeCompile=panelLighting;
    if(m.name==='M_floor') m.roughness=.64;
  });
  const leaves=new Set();
  fittings.traverse(o=>{
    if (!o.isMesh) return;
    o.material.envMap=env;
    o.material.envMapIntensity=.44;
    if (['Basil','Seedling'].includes(o.material.name)) {
      o.material.side=THREE.DoubleSide;
      leaves.add(o.material);
    }
  });
  engine.onFrame(cabinSand(root,weather,leaves));
  root.add(fittings,createOutpost(engine,vista,rocks,rover,weather),servicePanel(),worktop(env));
  instrumentDetails(props);
  contacts(engine,root,props);
  const sun = new THREE.DirectionalLight(0xffb073,1.32);
  sun.position.set(.7,1.1,-2.8);
  const soft = new THREE.DirectionalLight(0xc2ebff,.61);
  soft.position.set(-1.4,2,.4);
  root.add(sun,soft);
  return {sun,soft};
}
