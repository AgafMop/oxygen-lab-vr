import * as THREE from 'three';
import { dustBank } from '../fx/sand.js';

const radius=.48, speed=1.47, track=.856;
export function surveyVehicle(world, model) {
  const vehicle=new THREE.Group();
  vehicle.name='TamarRover';
  world.add(vehicle);
  const axle=model.getObjectByName('Axle');
  axle.updateMatrix();
  axle.removeFromParent();
  const tyres=new THREE.InstancedMesh(axle.geometry,axle.material,6);
  tyres.name='RollingWheels';
  tyres.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const cradle=new THREE.Group();
  cradle.add(model);
  const decal=document.createElement('canvas');
  decal.width=512;decal.height=112;
  const ctx=decal.getContext('2d');
  ctx.fillStyle='#282829';ctx.font='900 89px Arial';ctx.fillText('TAMAR',4,89);
  ctx.fillStyle='#b24518';ctx.fillRect(363,9,143,94);
  ctx.fillStyle='#fff1d3';ctx.fillText('06',384,88);
  const marking=new THREE.CanvasTexture(decal);
  marking.colorSpace=THREE.SRGBColorSpace;
  const badge=new THREE.Mesh(new THREE.PlaneGeometry(.79,.173),new THREE.MeshBasicMaterial({
    map:marking,transparent:true,depthWrite:false
  }));
  badge.position.set(1.024,1.365,.848);
  badge.renderOrder=-8;
  cradle.add(badge);
  vehicle.add(cradle,tyres);
  const metal=axle.material;
  metal.envMapIntensity=.32;
  const body=model.getObjectByName('Surveyor');
  body.updateMatrix();
  let beacon;
  model.traverse(o=>{
    if(!o.isMesh||o.material===metal)return;
    const m=o.material;
    m.vertexColors=false;
    if(m.name==='Position')beacon=m;
    if(m.name==='Polarized'){
      m.envMapIntensity=.38;
      m.onBeforeCompile=sh=>{
        sh.vertexShader='varying vec3 pane;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          pane=(modelMatrix*vec4(position,1.)).xyz;
        `);
        sh.fragmentShader='varying vec3 pane;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 r=reflect(normalize(pane-cameraPosition),inverseTransformDirection(normal,viewMatrix));
          float edge=smoothstep(-.12,.06,r.y+.086+.015*sin(r.x*38.));
          float glint=pow(max(0.,dot(r,normalize(vec3(.48,.02,1.)))),72.);
          outgoingLight=outgoingLight*.37+mix(vec3(.027,.016,.012),vec3(.023,.074,.103),edge)
            +vec3(.175,.085,.041)*glint;
          #include <opaque_fragment>
        `);
      };
    }
  });
  // Dust patina increases near the bottom of the chassis. Work in metres
  // after glTF position dequantization, including all six wheel instances.
  metal.onBeforeCompile=sh=>{
    sh.uniforms.bodyMatrix={value:body.matrix};
    sh.vertexShader='uniform mat4 bodyMatrix; varying vec3 surfaceP;\n'+sh.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      #ifdef USE_INSTANCING
        surfaceP=(instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        surfaceP=(bodyMatrix*vec4(transformed,1.)).xyz;
      #endif
    `);
    sh.fragmentShader='varying vec3 surfaceP;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      float low=1.-smoothstep(.26,1.9,surfaceP.y);
      float dirt=fract(sin(dot(floor(surfaceP*74.),vec3(19.1,43.1,7.2)))*4563.);
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      float bevel=max(0.,dot(n,normalize(vec3(.43,.74,.47))));
      outgoingLight*=vec3(.81,.69,.58)*(.84-.34*low+.06*dirt);
      outgoingLight+=vec3(.49,.29,.09)*pow(bevel,4.)*diffuseColor.rgb;
      outgoingLight+=vec3(.049,.019,.008)*low*(.6+.4*dirt);
      #include <opaque_fragment>
    `);
  };
  // A contact patch under each tyre plus a broad, displaced shadow under the body.
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(6.6,4.1),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;void main(){
      float tyre=length(vec2(min(abs(p.x),abs(abs(p.x)-1.49))*.84,abs(p.y)-.856));
      float base=1.-smoothstep(.16,.45,tyre);
      vec2 hull=abs(vec2(p.x+.39-.48*p.y,p.y+.45));
      float shade=1.-smoothstep(.0,.57,max(hull.x-1.9,hull.y-.88));
      gl_FragColor=vec4(.095,.042,.033,max(base*.89,shade*.72));
    }`
  }));
  shade.rotation.x=-Math.PI/2;shade.position.y=.012;
  shade.renderOrder=-9;vehicle.add(shade);
  const plume=dustBank(vehicle,'WheelWake',54,-6);
  const pose=new THREE.Object3D();
  let distance=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (dt,t,storm)=>{
    const velocity=reduced?0:speed*(1-storm*.66);
    distance+=dt*velocity;
    const x=reduced?-1.85:(distance+28)%68-34;
    vehicle.position.set(x,0,-10);
    vehicle.visible=Math.abs(x)<33.8;
    if(!vehicle.visible)return;
    const vibration=Math.sin(distance*8)*.005+Math.sin(distance*3.3)*.011;
    cradle.position.y=vibration;
    cradle.rotation.z=.009*Math.cos(distance*3.3);
    beacon.emissiveIntensity=reduced?1.7:1.7+1.55*Math.sin(t*4.4);
    metal.color.setScalar(1-.47*storm);
    const angle=-distance/radius;
    for(let i=0;i<6;i++){
      const side=i<3?1:-1;
      pose.position.set((i%3-1)*1.49,radius,side*track);
      pose.rotation.set(0,side===1?0:Math.PI,angle+i*1.67,'ZYX');
      pose.updateMatrix();
      tyres.setMatrixAt(i,pose.matrix.multiply(axle.matrix));
    }
    tyres.instanceMatrix.needsUpdate=true;
    // Independent parcels leave each contact patch and decelerate relative
    // to the ground. The rear pair produces the longer, lofted wake.
    plume.update(t,!reduced,(i,c,s)=>{
      const j=i%3, rear=j===0;
      const age=(t/(rear?3.3:1.26)+i*.618)%1;
      const size=(rear?1.95:.63)*age;
      const dx=velocity*(rear?2.95:1.11)*age;
      const y=.08+size*(.42+.21*Math.sin(i*7))+age*(1-age)*.35;
      const z=(i%2?track:-track)+size*Math.cos(3*i)*.41;
      const opacity=(rear ? .73 : .45)*Math.min(1,age*9)*(1-age)**1.32;
      c.setXYZW(i,(j-1)*1.49-.18-dx,y,z,opacity);
      s.setXYZ(i,.52+size*2,.22+size*1.25,.54+.29*age+.1*Math.sin(i));
    });
  };
}
