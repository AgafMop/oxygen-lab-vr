import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The station, terrain, traffic and dust all live in lab space. Only the remote
// escarpment is on the horizon, beyond the last row of solar collectors.
export function createOutpost(engine, horizon, rocks) {
  const world = new THREE.Group();
  world.name = 'TamarExterior';
  world.position.y = -1.18;
  horizon.colorSpace = THREE.SRGBColorSpace;
  const light = { value: 1 };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220,48,24),new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false, uniforms:{horizon:{value:horizon}, light},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform sampler2D horizon;uniform float light;
      void main(){
        vec3 d=normalize(ray);
        float u=.5+asin(clamp(d.x/length(d.xz),-1.,1.))*.306;
        float v=.411+asin(d.y)*.91;
        vec3 color=texture2D(horizon,vec2(u,min(v,.994))).rgb;
        color=mix(color,vec3(.14,.097,.105),smoothstep(.77,1.24,v));
        gl_FragColor=vec4(color*light,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-5;
  world.add(sky);
  let seed=360;
  function rand(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; }
  const hull=0xe2ded5, dark=0x28303b, iron=0x6b7381, trim=0xea5721, glass=0x174764;
  const metal = new THREE.MeshStandardMaterial({vertexColors:true,metalness:.47,roughness:.36,side:THREE.FrontSide});
  // Sunset glints on the curved hulls, with rust-coloured bounce from the plain.
  metal.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 localP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localP=position;');
    sh.fragmentShader='varying vec3 localP;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      vec3 toEye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      float glint=max(0.,dot(n,normalize(toEye+normalize(vec3(.14,.36,.73)))));
      float rim=pow(1.-clamp(dot(n,toEye),0.,1.),3.);
      float dust=exp(-max(0.,localP.y)*1.45);
      outgoingLight*=vec3(.90,.68,.58)*(.68+.3*n.y);
      outgoingLight+=diffuseColor.rgb*(vec3(.61,.32,.17)*pow(glint,15.)+vec3(3.,2.5,1.9)*pow(glint,150.)+vec3(.69,.4,.24)*rim);
      outgoingLight=mix(outgoingLight,vec3(.125,.047,.029),dust*.6);
      #include <opaque_fragment>
    `);
  };
  const lamps = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const regolith = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  // Static geometry shares one draw per finish. Normals retain the bevels.
  function batch(parent) {
    const sets=new Map();
    function add(g,c,x,y,z,rx=0,ry=0,rz=0,material=metal) {
      if(g.index) g=g.toNonIndexed();
      g.deleteAttribute('uv');
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      const color = new THREE.Color(c);
      const a=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<a.length;i+=3) color.toArray(a,i);
      g.setAttribute('color',new THREE.BufferAttribute(a,3));
      if(!sets.has(material)) sets.set(material,[]);
      sets.get(material).push(g);
    }
    function box(c,x,y,z,w,h,d,...rot) {add(new THREE.BoxGeometry(w,h,d),c,x,y,z,...rot);}
    function pole(c,x,y,z,r,h,...rot) {add(new THREE.CylinderGeometry(r,r,h,12),c,x,y,z,...rot);}
    function finish(){
      for(const [material,geos] of sets) {
        parent.add(new THREE.Mesh(mergeGeometries(geos),material));
        for(const g of geos) g.dispose();
      }
    }
    return {add,box,pole,finish};
  }
  const {add,box,pole,finish}=batch(world);
  // An overhead albedo / shadow atlas sampled on the actual ground.
  const c=document.createElement('canvas'); c.width=2048; c.height=1024;
  const g=c.getContext('2d');
  g.fillStyle='#bd6441';g.fillRect(0,0,c.width,c.height);
  g.setTransform(16,0,0,16,1024,1024);
  for(let i=0;i<40000;i++){
    g.fillStyle=rand()<.5?'#ffbd7233':'#37191133';
    g.fillRect(rand()*128-64,-rand()*64,.04+rand()*.35,.03+rand()*.09);
  }
  function shadow(x,z,w,h,alpha=.86) {
    g.save();g.translate(x,z);g.scale(w,h);
    const fade=g.createRadialGradient(0,0,.33,0,0,1);
    fade.addColorStop(0,'rgba(36,13,16,'+alpha+')');fade.addColorStop(1,'rgba(54,20,15,0)');
    g.fillStyle=fade;g.fillRect(-1,-1,2,2);g.restore();
  }
  function cast(x,z,w,len,alpha) {
    g.save();g.translate(x,z);g.transform(1,0,-.48,1,0,0);
    const mask=g.createLinearGradient(0,0,0,len);
    mask.addColorStop(0,'rgba(43,17,16,'+alpha+')');mask.addColorStop(1,'rgba(47,20,17,.04)');
    g.fillStyle=mask;g.beginPath();g.roundRect(-w*.5,-.05,w,len,w*.38);g.fill();g.restore();
  }
  for (let j=0;j<2;j++){
    g.fillStyle='#592c2245';g.fillRect(-64,-10.55+j*1.12,128,.27);
    for(let i=-63;i<63;i+=.24)g.fillRect(i,-10.55+j*1.12,.055,.27);
  }
  const domes=[[-11.6,-26,4.25],[1.4,-32,6.25],[12,-26,3.45],[24,-38,4.7],[-25,-39,4.5]];
  for(const [x,z,r] of domes){
    cast(x,z,2*r,r*3.35,.87);
    shadow(x-r*.5,z+r*.52,r*1.95,r*1.36);
    shadow(x,z,r*1.36,r*1.31);
    add(new THREE.SphereGeometry(r,52,24,0,Math.PI*2,0,Math.PI/2),hull,x,.13,z);
    for(const [height,col,h] of [[.055,dark,.16],[.26,trim,.32],[.49,iron,.09]]){
      add(new THREE.CylinderGeometry(r*1.009,r*1.009,h,48),col,x,height,z);
    }
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10;
      add(new THREE.TorusGeometry(r+.007,.015,4,20,Math.PI/2),iron,x,.13,z,0,a);
      const R=r*.963, px=x+R*Math.sin(a), pz=z+R*Math.cos(a);
      if(i%5===0 || i%5===1)continue;
      box(dark,px,r*.27+.14,pz,r*.16,r*.082,.18,-.27,a);
      box(i%4===1?0x89e7fa:0xffcd82,px+.1*Math.sin(a),r*.27+.14,pz+.1*Math.cos(a),r*.132,r*.047,.03,-.27,a,0,lamps);
    }
    add(new THREE.CylinderGeometry(r*.21,r*.24,.23,24),iron,x,r+.14,z);
    box(iron,x,1.01,z+r,.38*r,2.02,1.5);
    box(dark,x,.94,z+r+.77,.31*r,1.88,.05);
    box(0x96feff,x,1.85,z+r+.81,.31*r,.084,.1,0,0,0,lamps);
    for(const s of [-1,1]){
      box(trim,x+s*r*.18,.95,z+r+.78,.1,1.9,.13);
      box(iron,x+s*.071*r,.88,z+r+.81,.135*r,1.68,.08);
      box(glass,x+s*.071*r,1.33,z+r+.86,.096*r,.28,.05);
      for(let j=0;j<4;j++)box(dark,x+s*r*.071,.34+j*.085,z+r+.86,.08*r,.036,.04);
    }
    for(let j=0;j<3;j++)box(iron,x,.195-j*.069,z+r+.99+j*.34,.39*r,.09,.36);
  }
  for(const [i,j] of [[0,1],[1,2],[2,3],[0,4]]){
    const [x,z]=domes[i],[X,Z]=domes[j],len=Math.hypot(X-x,Z-z),a=Math.atan2(X-x,Z-z);
    pole(hull,(x+X)/2,.85,(z+Z)/2,1.26,len,Math.PI/2,a);
    for(let d=0;d<len;d+=1.38){
      const px=x+(X-x)*d/len,pz=z+(Z-z)*d/len;
      pole(iron,px,.85,pz,1.29,.083,Math.PI/2,a);
      shadow(px-.4,pz+.36,2.7,2.12,.57);
    }
  }
  for(const s of [-1,1])for(let j=0;j<2;j++)for(let i=0;i<6;i++){
    const x=s*(13+4.3*i),z=-14-j*4.4;
    cast(x,z,4,3.96,.75);
    shadow(x-.34,z+.24,3,.9,.36);
    pole(iron,x,.72,z,.094,1.42);
    box(iron,x,1.48,z,4,.12,1.95,.39);
    for(let k=-3;k<=3;k++)box(glass,x+k*.556,1.56,z+.03,.523,.05,1.85,.39);
    for(let k=-2;k<=2;k++)box(iron,x,1.592-.124*k,z+.043+.303*k,3.87,.018,.012,.39);
  }
  const mx=-4.8,mz=-27;
  for(const s of [-1,1])pole(iron,mx+s*.22,5.8,mz,.063,11.6);
  for(let i=0;i<17;i++)box(iron,mx,.33+i*.65,mz,.068,.802,.075,0,0,i%2?.59:-.59);
  for(const h of [8,10.5]){box(hull,mx,h,mz,1.5,.09,.2);pole(hull,mx+.65,h+.45,mz,.056,.9);}
  add(new THREE.SphereGeometry(.96,24,10,0,Math.PI*2,0,.95),hull,mx-.25,9,mz,.84,0,.55);
  const beacon=new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),new THREE.MeshBasicMaterial({color:0xff5921,toneMapped:false}));
  beacon.position.set(mx,11.72,mz);world.add(beacon);
  // Tapered fabric sleeve. Each cross-section responds to the same gust
  // a little later, so the motion travels downwind from the attachment.
  const sleeve=new THREE.CylinderGeometry(.14,.41,3.25,12,30,true);
  sleeve.rotateZ(-Math.PI/2); sleeve.translate(1.625,0,0);
  const fabric=sleeve.attributes.position, rest=fabric.array.slice();
  const bands=[];
  for(let j=0;j<fabric.count;j++){
    const stripe=Math.floor(rest[j*3]/.65)%2;
    bands.push(...(stripe?[.88,.82,.72]:[.94,.105,.014]));
  }
  sleeve.setAttribute('color',new THREE.Float32BufferAttribute(bands,3));
  const sock=new THREE.Mesh(sleeve,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}));
  sock.position.set(mx+.28,7.26,mz);world.add(sock);
  // Blender supplies the exposed rock surfaces, baked lighting and projected
  // outlines. Paint the latter into the same atlas as the habitat shadows.
  const field=rocks.getObjectByName('TamarRockField');
  const outlines=field.userData.groundShadows;
  for(let i=0;i<outlines.length;){
    const x=outlines[i++], z=outlines[i++], r=outlines[i++], count=outlines[i++];
    const falloff=g.createLinearGradient(x,z,x-r*1.35,z+r*2.6);
    falloff.addColorStop(0,'rgba(36,14,17,.72)');
    falloff.addColorStop(1,'rgba(48,23,19,.26)');
    g.fillStyle=falloff;
    g.beginPath();
    for(let j=0;j<count;j++)g.lineTo(outlines[i++],outlines[i++]);
    g.fill();
    shadow(x,z,r*1.26,r*1.04,.85);
  }
  field.material=regolith;
  world.add(rocks);
  finish();
  const groundMap=new THREE.CanvasTexture(c);groundMap.colorSpace=THREE.SRGBColorSpace;groundMap.anisotropy=8;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(128,64),new THREE.MeshBasicMaterial({map:groundMap,toneMapped:false}));
  ground.rotation.x=-Math.PI/2;ground.position.z=-32;
  const noiseGLSL=`
      float granule(vec2 uv){
        vec3 p=fract(vec3(uv.xyx)*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float sand(vec2 uv){
        vec2 i=floor(uv),f=fract(uv);
        f=f*f*(3.-2.*f);
        return mix(mix(granule(i),granule(i+vec2(1,0)),f.x),mix(granule(i+vec2(0,1)),granule(i+1.),f.x),f.y);
      }
  `;
  // Continuous stone grain across the cuts, with finer bands fading at distance.
  regolith.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 rockPos;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rockPos=(modelMatrix*vec4(position,1.)).xyz;
    `);
    sh.fragmentShader='varying vec3 rockPos;\n'+noiseGLSL+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=rockPos;
      vec2 uv=p.xz+vec2(.43,1.36)*p.y;
      vec2 crosscut=p.xy-vec2(.53,.7)*p.z;
      float patchiness=sand(uv*5.8);
      float grain=.5*(sand(uv*43.)+sand(crosscut*57.));
      float height=p.y+.17*p.x+.081*p.z+.085*patchiness;
      float vein=sand(vec2(uv.x*2.9,height*55.));
      float detail=1.-smoothstep(.008,.052,length(fwidth(p)));
      float pits=smoothstep(.63,.95,sand(crosscut*89.));
      diffuseColor.rgb*=.81+.38*patchiness+detail*(1.13*(grain-.5)+.52*(vein-.5)-.46*pits);
    `);
  };
  ground.material.onBeforeCompile=sh=>{
    sh.fragmentShader=noiseGLSL+sh.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=(vMapUv-vec2(.5,0.))*vec2(128.,64.);
      float f=sand(p*.49);
      float ridges=sand(p*vec2(1.1,14.)+f*3.);
      float gravel=sand(p*18.);
      float dust=sand(p*55.);
      diffuseColor.rgb*=vec3(.93,.995,1.07)*(.26+.29*f+.24*ridges+.19*gravel+.39*dust);
      diffuseColor.rgb+=vec3(.076,.047,.032)*smoothstep(13.,41.,length(p));
      float fade=smoothstep(37.,64.,length((vMapUv-vec2(.5,0.))*vec2(128.,64.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.14,.064),fade);
    `);
  };
  world.add(ground);

  const rover=new THREE.Group(); world.add(rover);
  const car=batch(rover);
  car.box(iron,0,.64,0,3.3,.38,1.26);
  car.box(hull,.03,1,0,2.86,.58,1.41);
  car.box(trim,.04,.89,0,2.88,.12,1.44);
  car.box(dark,.46,1.48,0,1.62,.52,1.29);
  car.box(hull,.46,1.79,0,1.76,.13,1.39);
  car.box(hull,.41,1.45,0,.075,.57,1.35);
  car.pole(iron,-.98,1.87,0,.036,1.43);
  car.box(0xff8331,-.98,2.57,0,.115,.116,.11,0,0,0,lamps);
  for(const s of [-1,1]){
    for(const x of [-1.24,0,1.24]){
      car.pole(0x201a1c,x,.398,.825*s,.404,.29,Math.PI/2);
      car.pole(iron,x,.398,.984*s,.214,.05,Math.PI/2);
      car.pole(trim,x,.398,1.02*s,.106,.035,Math.PI/2);
    }
    car.box(0xffffde,1.48,1.073,s*.5,.08,.17,.23,0,0,0,lamps);
  }
  car.box(iron,-.84,1.42,0,.91,.34,1.26);
  for(let i=0;i<7;i++)car.box(dark,-1.21+i*.118,1.42,0,.051,.225,1.28);
  for(const s of [-1,1]){
    car.box(iron,.73,1.30,s*.687,1.42,.065,.062);
    car.box(iron,.71,1.81,s*.687,1.62,.065,.062);
    car.box(dark,1.45,.71,s*.48,.18,.14,.53);
    for(let j=0;j<3;j++)car.box(iron,.74,1.88+j*.04,s*.48,1.3,.026,.065);
  }
  car.finish();
  const penumbra=new THREE.Mesh(new THREE.CircleGeometry(1,32),new THREE.MeshBasicMaterial({color:0x2a1817,transparent:true,opacity:.64,depthWrite:false}));
  penumbra.rotation.x=-Math.PI/2;penumbra.scale.set(2.53,1.14,1);penumbra.position.set(-.44,.013,.14);rover.add(penumbra);

  const tread=new THREE.InstancedMesh(new THREE.BoxGeometry(.088,.034,.303),new THREE.MeshStandardMaterial({color:0x302323}),96);
  const spin=new THREE.Matrix4();
  rover.add(tread);
  const haze=new THREE.Mesh(new THREE.PlaneGeometry(68,7),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0},wind:{value:0}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; uniform float time,wind;
      float hash(vec2 p){return fract(sin(dot(p,vec2(39.13,91.41)))*43758.31);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=v*vec2(10.,4.)-vec2(time*.53,time*.097);
        float f=n(p)*.58+n(p*2.51)*.28+n(p*5.37)*.14;
        float a=smoothstep(.32,.81,f)*exp(-v.y*(8.-4.*wind))*wind;
        gl_FragColor=vec4(.96,.65,.41,a*.93*smoothstep(.0,.06,v.y));
      }`
  }));
  haze.position.set(0,3.5,-7);haze.renderOrder=-2;world.add(haze);
  const drift=haze.clone();
  drift.scale.set(1.4,.53,1);
  drift.position.set(0,1.82,-16.5);
  drift.renderOrder=-3;
  world.add(drift);

  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t=0;
  engine.onFrame(dt=>{
    t+=dt;
    world.visible=engine.rig.position.x<10 && engine.rig.position.y>-10;
    if(!world.visible)return;
    const k=light.value=engine.scene.backgroundIntensity;
    ground.material.color.setScalar(k);
    metal.color.setScalar(.5*k); regolith.color.setScalar(k);
    const u=haze.material.uniforms;
    u.time.value=t;
    u.wind.value=Math.max((1-k)*1.38,reduced?0:.07+.86*Math.pow(.5+.5*Math.sin(t*.47-.8),5));
    const wind=u.wind.value;
    for(let j=0;j<fabric.count;j++){
      const x=rest[j*3],w=x/3.25;
      const phase=reduced?0:t*6-x*2.9;
      fabric.setXYZ(j,x*(.74+.25*wind),rest[j*3+1]-w*w*(1.66-1.51*wind)+.16*w*Math.sin(phase),rest[j*3+2]+w*.28*Math.cos(phase*.8));
    }
    fabric.needsUpdate=true;
    drift.position.x=reduced?0:Math.sin(t*.39)*4;
    beacon.scale.setScalar(.86+.4*Math.sin(t*2.2));
    rover.position.set(reduced?-5:((t*1.12+28)%72)-36,0,-10);
    if(Math.abs(rover.position.x)<28){
      let j=0;
      for(const s of [-1,1])for(const x of [-1.24,0,1.24])for(let i=0;i<16;i++){
        const a=i*Math.PI/8+rover.position.x/.4;
        tread.setMatrixAt(j++,spin.makeRotationZ(-a).setPosition(x+.392*Math.sin(a),.4+.392*Math.cos(a),s*.825));
      }
      tread.instanceMatrix.needsUpdate=true;
    }
  });
  return world;
}
