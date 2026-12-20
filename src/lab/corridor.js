import * as THREE from 'three';
import { paint } from './habitat.js';

// Recessed hatch frames and running lights, in the same finishes as the lab.
export function finishCorridor(root) {
  root.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(paint[m.name])m.color.set(paint[m.name]);
    if(m.name==='M_white')m.color.set(0xafbfc5);
    if(m.name==='M_floor')m.roughness=.68;
  });
  const panel=[],light=[];
  const graphite=0x182934, steel=0x536978, trim=0xef6426, ice=0xbefaff;
  function box(x,y,z,w,h,d,color=graphite,lit=false){
    (lit?light:panel).push([x,y,z,w,h,d,color]);
  }
  for(const s of [-1,1]){
    box(20+s*.79,.004,5.5,.04,.006,10.9,trim);
    box(20+s*.85,2.64,5.5,.18,.08,11);
    for(let j=0;j<10;j++){
      box(20+s*.85,2.59,.55+j*1.1,.065,.024,.93,ice,true);
      for(let k=0;k<4;k++)box(20+s*.68,.005,.418+k*.082+j*1.1,.095,.008,.024,steel);
    }
    box(20+s*.385,1.09,10.9,.752,2.17,.085,steel);
    box(20+s*.38,1.45,10.837,.44,.4,.045);
    box(20+s*.38,1.45,10.81,.36,.32,.016,0x103e50);
    box(20+s*.817,1.12,10.84,.1,2.24,.2);
    box(20+s*.817,1.37,10.725,.046,.71,.04,ice,true);
  }
  box(20,2.22,10.84,1.76,.17,.2);
  box(20,2.22,10.72,1.13,.046,.05,trim,true);
  for(const [i,label] of ['מרפאה','מטבח','עזרה ראשונה','מכבסה'].entries()){
    const z=2.5+i*2.3,s=i%2?1:-1,x=20+s*1.2;
    for(const k of [-1,1]){
      const edge=z+k*.98;
      box(x,1.31,edge,.22,2.62,.13);
      box(x-s*.119,1.28,edge,.026,2.46,.086,steel);
      box(x-s*.138,1.46,edge,.024,.83,.036,ice,true);
      for(const y of [.16,.83,2.09,2.46]){
        box(x,y,edge,.3,.13,.16);
        box(x-s*.16,y,edge,.018,.05,.12,trim);
      }
      for(const y of [.15,2.13]){
        box(x+s*.826,y,z+k*.873,1.44,.145,.066);
        box(x+s*.82,y,z+k*.835,1.3,.022,.017,y<1?trim:ice,true);
      }
      for(let j=0;j<7;j++)box(x-s*.062,.33+j*.054,z+k*1.32,.05,.021,.39,graphite);
    }
    box(x,2.38,z,.22,.48,1.93);
    box(x,2.111,z,.16,.044,1.62,ice,true);
    box(x+s*1.53,.14,z,.08,.22,1.76);
    box(x+s*1.52,2.13,z,.13,.13,1.78);
    for(const k of [-1,1])box(x+s*1.53,1.1,z+k*.74,.07,2.14,.033,steel);
    const c=document.createElement('canvas'); c.width=768; c.height=196;
    const g=c.getContext('2d');
    g.fillStyle='#0b2032';g.fillRect(0,0,768,196);
    g.fillStyle='#ff7539';g.fillRect(10,16,155,164);
    g.fillStyle='#091b2b';g.textAlign='center';g.font='bold 98px monospace';g.fillText('0'+(i+1),86,134);
    g.fillStyle='#deffff';g.font='bold 94px Heebo,Arial';g.fillText(label,468,130);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.47,.375),new THREE.MeshBasicMaterial({map,toneMapped:false}));
    sign.rotation.y=-s*Math.PI/2;sign.position.set(x-s*.12,2.38,z);root.add(sign);
  }
  for(const list of [light,panel]){
    const m=list===light?new THREE.MeshBasicMaterial({toneMapped:false}):new THREE.MeshStandardMaterial({roughness:.46,metalness:.45});
    const instances=new THREE.InstancedMesh(new THREE.BoxGeometry(),m,list.length);
    list.forEach(([x,y,z,w,h,d,color],j)=>{
      instances.setMatrixAt(j,new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
      instances.setColorAt(j,new THREE.Color(color));
    });
    root.add(instances);
  }
}
