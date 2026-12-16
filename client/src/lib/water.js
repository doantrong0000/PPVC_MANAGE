/* the water under the boats, drawn live with WebGL instead of a photo: a slow swell, soft caustic light, and one wave that
   spreads from a boat's rectangular hull each time it rocks. Drawn at reduced resolution (it is all soft gradients), ~30 fps, paused while the tab is hidden;
   with motion off it draws one still frame. */

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;      // canvas size in CSS px
uniform float uScale;   // canvas px per CSS px
uniform float uTime;
uniform vec4 uRipA[6];  // wave from a boat: centre x, y (CSS px, y up), half width, half height
uniform vec4 uRipB[6];  // start time, strength

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* gradient noise with quintic easing: smooth, no blocky grid look (range about -0.7..0.7) */
vec2 grad(vec2 i){float a=hash(i)*6.2831853;return vec2(cos(a),sin(a));}
float gnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.);
  float a=dot(grad(i),f),b=dot(grad(i+vec2(1.,0.)),f-vec2(1.,0.));
  float c=dot(grad(i+vec2(0.,1.)),f-vec2(0.,1.)),d=dot(grad(i+vec2(1.,1.)),f-vec2(1.,1.));
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
const mat2 ROT=mat2(.80,.60,-.60,.80);
/* thin bright veins where the noise crosses zero: the network of light on a shallow sea floor; each octave turned so no direction lines up */
float veins(vec2 p){float v=0.,a=.62;for(int i=0;i<3;i++){v+=a*(1.-abs(gnoise(p)*1.45));p=ROT*p*2.03+vec2(3.1,1.7);a*=.42;}return v;}

/* long gentle swell from a few crossing directions */
float swell(vec2 p,float t){
  return sin(dot(p,vec2(.80,.60))*.011+t*.55)*.55
       + sin(dot(p,vec2(-.45,.89))*.017+t*.72)*.35
       + sin(dot(p,vec2(.95,-.31))*.029+t*1.05)*.18;
}
/* one wave pushed out by a rocking boat: it leaves the hull with the hull's shape (a rounded rectangle) and grows outward,
   a single crest with a shallow trough behind it, widening and fading as it travels */
float rings(vec2 p,float t){
  float v=0.;
  for(int i=0;i<6;i++){
    vec4 a=uRipA[i]; vec2 b=uRipB[i].xy;
    float age=t-b.x;
    if(b.y<=0.||age<0.||age>4.5)continue;
    vec2 q=abs(p-a.xy)-a.zw+14.;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-14.;   /* distance from the hull's edge, negative under it */
    float w=11.+age*7.;
    float x=d-age*70.;
    float crest=exp(-x*x/(w*w))-.45*exp(-(x+1.6*w)*(x+1.6*w)/(w*w));
    v+=b.y*crest*exp(-age*.8)*smoothstep(-4.,10.,d);
  }
  return v;
}
float height(vec2 p,float t){return swell(p,t)+rings(p,t)*2.2;}

void main(){
  vec2 p=gl_FragCoord.xy/uScale;
  float t=uTime;
  float e=2.;
  float h=height(p,t);
  vec2 g=vec2(height(p+vec2(e,0.),t)-h,height(p+vec2(0.,e),t)-h)/e;
  vec3 n=normalize(vec3(-g*6.,1.));
  /* light bends with the surface, so the caustics shift under each ring */
  vec2 q=p+n.xy*28.;
  /* bend the pattern with a slow, large warp so the veins curve like real light on water */
  vec2 s=q*.010;
  s+=vec2(gnoise(s*.45+t*.05),gnoise(s*.45-t*.04+5.2))*1.1;
  float c1=veins(s+vec2(t*.035,t*.021));
  float c2=veins(ROT*s*1.27-vec2(t*.028,-t*.032)+7.3);
  float caus=pow(min(c1,c2),6.)*1.5;
  vec2 uv=p/uRes;
  vec3 deep=vec3(.04,.42,.52), shallow=vec3(.30,.78,.80);
  vec3 col=mix(deep,shallow,clamp(.55+h*.12+uv.y*.18-length(uv-vec2(.5,.6))*.35,0.,1.));
  col+=vec3(.80,1.,.98)*caus*.26;
  /* sky glint off the slopes */
  vec3 L=normalize(vec3(-.35,.55,.75));
  float spec=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),60.);
  col+=vec3(1.)*spec*.35;
  /* the crests of each ring catch the light */
  float rg=rings(p,t);
  col+=vec3(.9,1.,1.)*max(rg,0.)*.22;
  col-=vec3(.05,.08,.08)*max(-rg,0.)*.6;
  gl_FragColor=vec4(col,1.);
}`;

const SCALE = 0.45, FPS = 30, MAX_RIPPLES = 6;

export function createWater(canvas, { still }) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  try {
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('water shader:', e.message); return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aLoc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const uRes = U('uRes'), uScale = U('uScale'), uTime = U('uTime'), uRipA = U('uRipA'), uRipB = U('uRipB');

  const ripA = new Float32Array(MAX_RIPPLES * 4), ripB = new Float32Array(MAX_RIPPLES * 4);
  let next = 0, raf = 0, last = 0, w = 0, hgt = 0;
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;

  function resize() {
    w = innerWidth; hgt = innerHeight;
    canvas.width = Math.max(1, Math.round(w * SCALE)); canvas.height = Math.max(1, Math.round(hgt * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (still()) draw(0);
  }
  function draw(t) {
    gl.uniform2f(uRes, w, hgt); gl.uniform1f(uScale, SCALE); gl.uniform1f(uTime, t); gl.uniform4fv(uRipA, ripA); gl.uniform4fv(uRipB, ripB);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    if (ms - last < 1000 / FPS - 2) return;
    last = ms; draw(now());
  }
  function start() { if (!raf && !still() && !document.hidden) raf = requestAnimationFrame(frame); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  const vis = () => { if (document.hidden) stop(); else { start(); if (still()) draw(0); } };

  resize(); draw(still() ? 0 : now()); start();
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', vis);

  return {
    /* one wave out of a boat whose hull is the viewport rectangle {left, top, right, bottom}; strength about 0.3–1 */
    ripple(rect, strength = 1) {
      if (still()) return;
      ripA.set([(rect.left + rect.right) / 2, hgt - (rect.top + rect.bottom) / 2, (rect.right - rect.left) / 2, (rect.bottom - rect.top) / 2], next * 4);
      ripB.set([now(), strength, 0, 0], next * 4);
      next = (next + 1) % MAX_RIPPLES;
    },
    /* motion switched on or off */
    refresh() { if (still()) { stop(); draw(0); } else start(); },
    destroy() { stop(); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
  };
}
