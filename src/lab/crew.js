import * as THREE from 'three';
import { makeTween, ease } from '../core/tween.js';
import { hologramMaterial } from './looks.js';
import { clearSpot, route } from './clearance.js';

const radius = .33, heights = [.28, .82, 1.25, 1.62];
const down = new THREE.Vector3(0,-1,0);
const angle = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

export function createFigure(ctx, { hologram = false, tint = null, female = false } = {}) {
  const { engine, lab } = ctx;
  const tween = makeTween(engine, ctx.animSpeed);
  const root = (female ? lab.crewFScene : lab.crewScene).clone(true);
  const N = {};
  const suit = hologram ? hologramMaterial(engine) : null;
  const materials = new Set();
  root.traverse(o => {
    if (o.name.startsWith('C_')) N[o.name] = o;
    if (!o.isMesh) return;
    const visor = o.material.name === 'M_visor';
    o.material = hologram && !visor ? suit : o.material.clone();
    materials.add(o.material);
    o.material.side = THREE.FrontSide;
    if (o.material !== suit) {
      o.material.envMapIntensity = visor ? 1.65 : .82;
      if (hologram) o.material.emissive.set(0x063569);
      else if (tint && !visor) o.material.color.set(tint);
    }
  });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.12,.87),new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: hologram
      ? 'varying vec2 p; void main(){float r=length(p*vec2(1.28,1.));gl_FragColor=vec4(.22,.74,1.,(1.-smoothstep(.32,.5,r))*(.3+.56*smoothstep(.96,1.,cos(r*54.))));}'
      : 'varying vec2 p; void main(){gl_FragColor=vec4(.025,.035,.065,.76*(1.-smoothstep(.06,.5,length(p))));}'
  }));
  contact.rotation.x=-Math.PI/2; contact.position.y=.008; root.add(contact);
  const {C_torso:T, C_head:H, C_armR:A, C_elbowR:E, C_handR:W, C_root:hips}=N;
  const sides=[-1,1].map(sign=>{
    const s=sign===1?'R':'L';
    return {sign,arm:N['C_arm'+s],elbow:N['C_elbow'+s],leg:N['C_leg'+s],knee:N['C_knee'+s],boot:N['C_boot'+s]};
  });
  for (const {arm,elbow,sign} of sides) {
    arm.rotation.set(.085,0,sign*.127); elbow.rotation.x=-.32;
  }
  root.visible=false;
  engine.scene.add(root);
  let t=female?0:3, disposed=false;
  const off=engine.onFrame(dt=>{
    if(!root.visible)return;
    t+=dt;
    T.position.y=.95+.004*Math.sin(t*2.2);
    T.rotation.z=.014*Math.sin(t*1.43);
    H.rotation.y=.095*Math.sin(t*1.35);
  });
  function turnTo(p,ms=520) {
    const y=root.rotation.y, d=wrap(angle(root.position,p)-y);
    if(Math.abs(d)<.02)return Promise.resolve();
    return tween(ms,k=>{
      root.rotation.y=y+d*k;
      T.rotation.y=.17*Math.sin(k*Math.PI)*Math.sign(d);
    });
  }
  // Solve the two links in shoulder space, keeping the elbow outside the backpack.
  async function operate(target) {
    const dial=lab.props.P_generatorDial;
    const goal=dial.localToWorld(new THREE.Vector3(0,0,.05));
    const a=-E.position.y,b=-W.position.y+.066;
    const arm=A.quaternion.clone(), elbow=E.quaternion.clone();
    function pose(k,roll){
      const bend=.35*k;
      hips.position.y=-.798*(1-Math.cos(bend));
      for(const {leg,knee,boot} of sides){
        leg.rotation.x=boot.rotation.x=-bend; knee.rotation.x=bend*2;
      }
      T.rotation.x=.37*k; H.rotation.x=.41*k;
      const end=T.worldToLocal(goal.clone()).sub(A.position);
      const d=Math.min(a+b-.0001,Math.max(.01,end.length()));
      const dir=end.normalize();
      const along=(a*a+d*d-b*b)/(2*d);
      const pole=new THREE.Vector3(1,-.4,-.15).projectOnPlane(dir).normalize();
      const joint=dir.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
      A.quaternion.setFromUnitVectors(down,joint.clone().normalize());
      const fore=dir.multiplyScalar(d).sub(joint).normalize().applyQuaternion(A.quaternion.clone().invert());
      E.quaternion.setFromUnitVectors(down,fore);
      A.quaternion.slerp(arm,1-k); E.quaternion.slerp(elbow,1-k);
      W.rotation.y=k*roll;
    }
    const start=dial.rotation.z;
    await tween(720,k=>pose(k,-.62));
    await tween(970,k=>{
      pose(1,-.62+k*1.24);
      dial.rotation.z=start+(target-start)*k;
    });
    ctx.audio.sfx('click');
    await tween(650,k=>pose(1-k,.62));
  }
  ctx.track?.(root,hologram?'commander':female?'azoulay':'crew');
  if(!hologram)ctx.body?.(root,female?'azoulay':'crew',.29,heights);
  function faceTo(p){root.rotation.set(0,angle(root.position,p),0);}
  return {
    root,parts:N,faceTo,turnTo,
    show(pos,lookAt) {
      contact.visible=pos.y<.3;
      root.position.copy(contact.visible ? clearSpot(ctx,pos,radius,heights) : pos);
      if(lookAt)faceTo(lookAt);
      root.visible=true;
    },
    hide(){root.visible=false;},
    async walkTo(to,{speed=.86,lookAt}={}) {
      const target=clearSpot(ctx,to,radius,heights);
      const legs=route(ctx,root.position,target,radius,heights);
      if(!legs)return;
      for(const dest of legs){
        const from=root.position.clone(),d=from.distanceTo(dest);
        if(d<.01)continue;
        await turnTo(dest);
        await tween(1000*d/speed,(k,raw)=>{
          const weight=Math.min(1,Math.sin(raw*Math.PI)*2.4), phase=k*d*6.6;
          root.position.lerpVectors(from,dest,k);
          T.rotation.y=weight*.11*Math.cos(phase);
          hips.position.y=-weight*.033*Math.cos(phase)**2;
          for(const {sign,leg,knee,boot,arm,elbow} of sides){
            const stride=sign*weight*Math.cos(phase);
            const lift=Math.max(0,sign*Math.sin(phase))*weight;
            leg.rotation.x=.3*stride-.36*lift;
            knee.rotation.x=.71*lift;
            boot.rotation.x=-.26*stride-.18*lift;
            arm.rotation.x=.085-.32*stride; elbow.rotation.x=-.32-.23*lift;
          }
        },k=>k*k*(3-2*k));
      }
      if(lookAt)await turnTo(lookAt);
    },
    async gesture(kind,target) {
      if(kind==='dial')return operate(target);
      if(kind==='slump'||kind==='unslump')return tween(650,k=>{
        const s=kind==='slump'?k:1-k;
        H.rotation.x=.39*s; T.rotation.x=.15*s;
      });
      await tween(kind==='nod'?920:1990,k=>{
        const s=ease.inOut(Math.min(1,k*3,(1-k)*3));
        if(kind==='nod')H.rotation.x=.24*Math.sin(k*Math.PI*2)*s;
        if(kind==='point'){
          A.rotation.x=.085-1.04*s; E.rotation.x=-.32-.36*s; H.rotation.z=-.14*s;
        }
        if(kind==='shrug'){
          H.rotation.z=.24*s; H.rotation.x=.22*s;
          for(const {arm,elbow,sign} of sides){
            arm.rotation.z=sign*(.127+s*.44); elbow.rotation.x=-.32-1.05*s;
            arm.rotation.y=sign*.35*s;
          }
        }
      },ease.linear);
    },
    dispose(){
      if(disposed)return;
      disposed=true;off();suit?.userData.dispose();root.removeFromParent();
      contact.geometry.dispose();contact.material.dispose();
      materials.forEach(m=>m.dispose());
    }
  };
}
