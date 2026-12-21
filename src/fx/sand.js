import * as THREE from 'three';

// A shared turbulent density map. Mipmaps keep the fine dust stable at a distance.
let density;
function dustMap() {
  if (density) return density;
  const size=128, pixels=new Uint8Array(size*size), noise=new Float32Array(size*size);
  let seed=19;
  for(let step=32;step>=1;step/=2){
    const grid=size/step;
    const samples=Float32Array.from({length:grid*grid},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    });
    const value=(x,y)=>samples[(y%grid)*grid+x%grid];
    const smooth=x=>x*x*(3-2*x);
    const mix=(a,b,f)=>a+(b-a)*f;
    for(let i=0;i<pixels.length;i++){
      const x=i%size/step,y=Math.floor(i/size)/step,u=Math.floor(x),v=Math.floor(y);
      const a=mix(value(u,v),value(u+1,v),smooth(x-u));
      const b=mix(value(u,v+1),value(u+1,v+1),smooth(x-u));
      noise[i]+=mix(a,b,smooth(y-v))*Math.pow(step/32,.56);
    }
  }
  for(let i=0;i<pixels.length;i++) pixels[i]=Math.min(255,Math.max(0,(noise[i]-.57)*190));
  density=new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
  density.wrapS=density.wrapT=THREE.RepeatWrapping;
  density.generateMipmaps=true;
  density.minFilter=THREE.LinearMipmapLinearFilter;
  density.magFilter=THREE.LinearFilter;
  density.needsUpdate=true;
  return density;
}

// One draw per effect. Centres live in the scene, the density discs face each eye.
export function dustBank(parent,name,count,order,parallelToGlass=false){
  const geo=new THREE.InstancedBufferGeometry();
  geo.copy(new THREE.PlaneGeometry(1,1));
  geo.instanceCount=count;
  const centres=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
  const sizes=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('centre',centres);
  geo.setAttribute('extent',sizes);
  const mat=new THREE.ShaderMaterial({
    depthWrite:false, transparent:true,defines:parallelToGlass?{WINDOW_PLANE:1}:{},
    uniforms:{noiseMap:{value:dustMap()},clock:{value:0}},
    vertexShader:`attribute vec4 centre; attribute vec3 extent;
      varying vec2 sampleAt, disc; varying float opacity,light;
      void main(){
        vec4 view=modelViewMatrix*vec4(centre.xyz,1.);
        #ifdef WINDOW_PLANE
          view+=modelViewMatrix*vec4(position.xy*extent.xy,0.,0.);
        #else
          view.xy+=position.xy*extent.xy;
        #endif
        gl_Position=projectionMatrix*view;
        opacity=centre.w*smoothstep(.16,.68,-view.z);
        light=extent.z;
        disc=position.xy*2.;
        float a=float(gl_InstanceID)*2.4;
        sampleAt=mat2(cos(a),sin(a),-sin(a),cos(a))*disc*.52+a;
      }`,
    fragmentShader:`uniform sampler2D noiseMap;uniform float clock;
      varying vec2 sampleAt,disc; varying float opacity,light;
      void main(){
        float f=texture2D(noiseMap,sampleAt+vec2(-.08,-.14)*clock).r;
        float a=1.-smoothstep(.02,1.,dot(disc,disc)+.49*(.5-f));
        vec3 tint=mix(vec3(.32,.153,.084),vec3(1.,.712,.45),clamp(light+.55*(f-.5),0.,1.));
        gl_FragColor=vec4(tint,opacity*a*(.23+f));
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false;
  parent.add(mesh);
  return {
    update(t,active,place) {
      mesh.visible=active;
      if(!active)return;
      mat.uniforms.clock.value=t;
      for(let i=0;i<count;i++)place(i,centres,sizes);
      centres.needsUpdate=sizes.needsUpdate=true;
    }
  };
}

export function exteriorSand(world,weather){
  const vortex=dustBank(world,'DustDevil',48,-5);
  const squall=dustBank(world,'SandFront',36,-4,true);
  const spray=dustBank(world,'WindowSand',180,-1);
  let start=12, cycle=0;
  return (t,reduced)=>{
    // A short, local dust devil on the far side of the rover track.
    if(t>start+12){start+=37+13*Math.sin(++cycle*1.72);}
    const k=THREE.MathUtils.clamp((t-start)/12,0,1);
    const force=weather.storm;
    const swirl=weather.swirl=reduced?0:Math.sin(Math.PI*k)**.65*(1-force);
    vortex.update(t,swirl>.01,(i,c,s)=>{
      const h=(i%24)/24, a=i*2.4+t*(3.4-h*1.6)-h*6;
      const w=.24+.91*h+.77*Math.exp(-h*17);
      const x=-13+k*24+1.65*h*h+.43*Math.sin(t*1.3+h*5);
      c.setXYZW(i,x+Math.cos(a)*w*.67,.15+h*5.7,-15+Math.sin(a)*w,swirl*(.62-.46*h));
      s.setXYZ(i,w*3.2,1.1+w,.48+.17*Math.cos(a)+.17*h);
    });
    // The story front rolls over the domes, then reaches the observation glass.
    squall.update(t,force>.001,(i,c,s)=>{
      const layer=Math.floor(i/12),phase=i*7.63+t*.86;
      const z=-4.05-30*(1-force)**2-3.6*layer;
      const x=((i%12)-5.5)*4.8+2.1*Math.sin(phase);
      c.setXYZW(i,x,1+layer*2.65+Math.cos(phase)*.83,z,force*.84);
      s.setXYZ(i,13+Math.sin(phase)*3,9+layer*2,.34+.19*layer+.09*Math.cos(phase));
    });
    spray.update(t,force>.015&&!reduced,(i,c,s)=>{
      const x=((i*1.487+t*(5+i%4))%14)-7;
      c.setXYZW(i,x,1.36+(i*1.537)%3.3+.16*Math.sin(i+4*t),-3.2-i%12*.27,.76*force);
      s.setXYZ(i,.069+i%7*.017,.009+i%4*.003,(i%5)/5);
    });
  };
}

// Airborne grit from the window vents drifts through the robot station.
// Keep the camera, measurement apparatus and controls stationary.
export function cabinSand(root,weather,leaves) {
  const clouds=dustBank(root,'VentDust',30,2);
  const grains=dustBank(root,'CabinGrit',380,3);
  const sway={value:0},clock={value:0};
  for(const material of leaves){
    material.onBeforeCompile=sh=>{
      sh.uniforms.gust=sway;
      sh.uniforms.windTime=clock;
      sh.vertexShader='uniform float gust,windTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        float bend=pow(clamp((p.y-1.04)*3.1,0.,1.),1.5)*gust;
        vec3 d=vec3(.037,-.024,.063)*bend*(1.+.34*sin(windTime*10.+p.x*18.));
        transformed+=transpose(mat3(modelMatrix))*d/dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
      `);
    };
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time=0;
  return dt=>{
    const force=weather.cabin;
    if(force<=0 && !sway.value)return;
    time+=dt;
    const t=clock.value=time*(reduced ? .23 : 1);
    const gust=sway.value=force*(.79+.15*Math.sin(4.6*t)+.06*Math.cos(t*8));
    clouds.update(t,force>.001,(i,c,s)=>{
      const u=(t*.43+i*.618)%1, high=i%3===1;
      const y=high?1.06+.22*Math.sin(i+t*3):.13+.07*Math.sin(i+t*3);
      const x=(i%2?1.65:-1.64)+.91*u+.36*Math.cos(t*2+i);
      c.setXYZW(i,x,y,-2.84+u*5.56,gust*Math.sin(Math.PI*u)*(high ? .14 : .23));
      s.setXYZ(i,1.03+.67*u,high ? .61 : .37,.63);
    });
    grains.update(t,force>.001&&!reduced,(i,c,s)=>{
      const u=(t*(.49+i%7*.04)+i*.618)%1;
      const x=(i%4===0?-1.78:1.27)+(i*1.34)%1.03+u*.82+.13*Math.sin(8*t+i);
      const y=.055+(i*1.16)%1.9*(1-.47*u)+.1*Math.sin(i+u*9);
      c.setXYZW(i,x,y,-2.88+u*5.63,gust*Math.sin(u*Math.PI)*.87);
      s.setXYZ(i,.012+.014*(i%4),.006+i%3*.002,(i%4)*.27+.09);
    });
  };
}
