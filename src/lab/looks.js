// Runtime looks that cost no extra passes on Quest: fresnel glass, liquid meniscus, foam texture, hologram shader.
import * as THREE from 'three';
import { createFlicker } from '../fx/flicker.js';

/** Glass: brighter, more opaque rim at grazing angles (fresnel) over the existing env reflection. */
export function glassify(mat, { rim = 0.55, tint = new THREE.Color(0.9, 0.97, 1.0) } = {}) {
  if (mat.userData.glassified) return mat;
  mat.userData.glassified = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRim = { value: rim }; sh.uniforms.uTint = { value: tint };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim; uniform vec3 uTint;')
      .replace('#include <dithering_fragment>', `
        float fres = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.4);
        vec3 reflected = reflect(-normalize(vViewPosition),normal);
        float strip = 1. - smoothstep(.025,.105,abs(reflected.x+.66));
        float glint = strip * smoothstep(-.4,.35,reflected.y);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uTint, min(1.,fres*uRim + glint*.76));
        gl_FragColor.a = clamp(gl_FragColor.a + fres * uRim + glint*.31, 0.0, 1.0);
        #include <dithering_fragment>`);
  };
  mat.needsUpdate = true;
  return mat;
}

export function waterSurface(width, depth, time) {
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{ time },
    vertexShader:`varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 st;
      uniform float time;
      void main(){
        vec2 p=st-.5;
        float d=.5-max(abs(p.x),abs(p.y));
        float rim=1.-smoothstep(.0,.028,d);
        float a=sin(dot(p,vec2(17.,25.))+time*1.6);
        float b=sin(dot(p,vec2(28.,-18.))-time+a);
        float r=length(p);
        float waves=sin(r*90.-3.*time+b*.45)*exp(-r*4.);
        float glint=pow(max(0.,.50+.19*a+.22*b+.22*waves),6.);
        float light=exp(-abs(p.x+.29+.036*b+.045*a)*21.);
        vec3 water=mix(vec3(.015,.14,.20),vec3(.085,.35,.44),.45+.14*a+.08*b+.19*waves);
        vec3 col=mix(water,vec3(.87,.99,1.),min(1.,rim+.54*light+glint));
        gl_FragColor=vec4(col,.37+.39*rim+.15*light);
        #include <colorspace_fragment>
      }`
  });
  const m=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),mat);
  m.rotation.x=-Math.PI/2;
  m.renderOrder=1;
  return m;
}

export function reactor(engine, liquid) {
  const m=liquid.material;
  m.color.setHex(0x013346);
  m.emissive.setHex(0x00c5b4);
  m.transparent=true; m.opacity=.82; m.depthWrite=false;
  m.roughness=.26;
  const phase={value:0};
  engine.onFrame(dt=>{ if(liquid.visible) phase.value+=dt*m.emissiveIntensity; });
  m.onBeforeCompile = shader=>{
    shader.uniforms.phase=phase;
    shader.vertexShader='varying vec3 tank;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntank=position;');
    shader.fragmentShader='uniform float phase; varying vec3 tank;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      float band = sin(tank.y*19.-phase*2.5+sin(tank.z*21.+phase));
      float light = .14+.9*pow(abs(tank.z)*2.25,3.)+.08*band;
      float top=1.-smoothstep(.0,.07,abs(tank.y-1.625));
      totalEmissiveRadiance *= light+top*2.;
      totalEmissiveRadiance.b += .18*light;
    `);
  };
}

/** A shallow curved disc for a liquid's surface (the meniscus), radius r. */
export function meniscus(r, color, opacity = 0.75) {
  const g = new THREE.CircleGeometry(r, 32);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), d = Math.hypot(x, y) / r; pos.setZ(i, -0.004 * (1 - d * d)); }   // dips in the middle, climbs the glass
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.05, metalness: 0, envMapIntensity: 1.2, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Foam: a canvas texture of packed bubbles with highlights. */
export function foamTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#efe8d8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 3 + Math.random() * 11;
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(240,232,214,0.6)'); gr.addColorStop(1, 'rgba(170,160,140,0.55)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Hologram: blue fresnel glow, moving scanlines, a slow photosensitivity-safe shimmer. */
export function hologramMaterial(engine) {
  const flick = createFlicker();
  const m = new THREE.ShaderMaterial({
    vertexColors:true,
    uniforms: { uTime: { value: 0 }, uLevel: { value: 1 }, uColor: { value: new THREE.Color(0x7fc8ff) } },
    vertexShader: `varying float value; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; value=dot(color.rgb,vec3(.22,.71,.07)); vN = normalize(normalMatrix * normal);
        vec4 mv = viewMatrix * w; vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uLevel; uniform vec3 uColor; varying float value; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float scan = 0.75 + 0.25 * smoothstep(0.3, 0.7, fract(vY * 60.0 - uTime * 0.6));
        float shade = .17 + .8 * max(0.,dot(normalize(vN),normalize(vec3(.45,.7,1.))));
        gl_FragColor = vec4(uColor * ((.08+value)*shade*scan*uLevel + 1.4*fres), 1.);
        #include <colorspace_fragment>
      }`,
  });
  let t = 0;
  const off = engine.onFrame(dt => { t += dt; m.uniforms.uTime.value = t; m.uniforms.uLevel.value = flick(t, 0.5); });
  m.userData.dispose = off;
  return m;
}
