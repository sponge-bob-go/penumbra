/*
  Penumbra — путешествие по работам.
  Один холст WebGL2 на всю секцию. Камера летит вперёд сквозь пространство:
  — сайт собирается из летящих фрагментов (те же плитки, что в мозаике первого экрана);
  — камера облетает собранный экран, а сам сайт в это время прокручивается от первого экрана вниз;
  — фрагменты разлетаются, камера проходит сквозь них, впереди уже собирается следующий сайт.
  Сайты здесь — длинные снимки страниц (img/cases/full). Живой сайт открывается по кнопке или клику.
*/
(() => {
  'use strict';
  const root = document.documentElement;
  const RM = root.classList.contains('rm');
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const C = window.PENUMBRA || { cases: [] };
  const feats = C.cases.filter((c) => c.featured);
  const N = feats.length;
  const section = $('#cases'), stage = $('#jr-stage'), canvas = $('#jr-gl');
  if (!section || !N) return;
  section.style.setProperty('--jn', N);

  // ---------- Подписи ----------
  const back = $('#jr-back'), front = $('#jr-front'), dots = $('#jr-dots'), progEl = $('#jr-prog');
  feats.forEach((c, i) => {
    const t = document.createElement('h3');
    t.className = 'jr-title'; t.setAttribute('aria-hidden', 'true');
    t.innerHTML = [...c.title].map((ch, k) => `<span style="--k:${k}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
    back.appendChild(t);
    const a = document.createElement('article');
    a.className = 'jr-cap';
    a.innerHTML = `
      <p class="jr-meta" data-t="${c.title}"><span>${c.field}</span><span>${c.city}</span></p>
      <h3 class="jr-name">${c.title}</h3>
      <p class="jr-note">${c.note || ''}</p>
      <button class="jr-open" type="button">Открыть сайт вживую</button>`;
    a.querySelector('.jr-open').addEventListener('click', () => openCase(i));
    front.appendChild(a);
    const d = document.createElement('i'); dots.appendChild(d);
  });
  const titles = [...back.children], caps = [...front.querySelectorAll('.jr-cap')], dotEls = [...dots.children];

  function openCase(i) {
    const ui = window.PENUMBRA_UI;
    if (!ui) return;
    const cs = cases[i];
    const y = cs && cs.pageH ? Math.round(state.scrollK[i] * Math.max(0, cs.pageH - cs.winH) * (cs.realW / cs.texW)) : 0;
    ui.openLive(feats[i], y);
  }

  // запасной вариант без WebGL: обычный список карточек
  const gl = RM ? null : canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) { root.classList.add('jr-static'); return; }
  const MAXT = gl.getParameter(gl.MAX_TEXTURE_SIZE);

  // ---------- Шейдеры ----------
  const VS_TILE = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aPos;
  layout(location=1) in vec2 aCell;
  layout(location=2) in vec4 aRnd;
  uniform mat4 uVP; uniform vec2 uPlane; uniform vec2 uGrid; uniform float uZ;
  uniform float uAsm; uniform float uExp; uniform float uDepth; uniform float uVel; uniform float uTime; uniform float uSide; uniform float uMode;
  out vec2 vUv; out vec2 vLoc; out float vFly; out float vShade; out float vDist; out vec2 vPl;
  mat3 rot(vec3 a, float t){ a=normalize(a); float s=sin(t), c=cos(t), o=1.-c;
    return mat3(a.x*a.x*o+c, a.y*a.x*o+a.z*s, a.z*a.x*o-a.y*s, a.x*a.y*o-a.z*s, a.y*a.y*o+c, a.z*a.y*o+a.x*s, a.x*a.z*o+a.y*s, a.y*a.z*o-a.x*s, a.z*a.z*o+c); }
  void main(){
    vec2 ts=uPlane/uGrid;
    vec3 home=vec3(((aCell.x+.5)/uGrid.x-.5)*uPlane.x, (.5-(aCell.y+.5)/uGrid.y)*uPlane.y, 0.);
    vec2 hn=home.xy/uPlane;                 // -.5….5
    float dc=length(hn);
    float sg=aRnd.x>.5 ? 1. : -1.;
    vec3 pos=home; mat3 R=mat3(1.); float scl=1.; vec3 piv=vec3(0.);
    float ka=1., ke=0.;
    int m=int(uMode+.5);
    if(m==0){
      // Morpho — поток данных: строки сверху вниз влетают с боков; уход — в волнистую «долину сигналов»
      ka=clamp((uAsm*1.8-((.5-hn.y)*.8+aRnd.w*.2))/.8,0.,1.); ka=1.-pow(1.-ka,3.);
      ke=clamp((uExp*1.8-((hn.x+.5)*.8+aRnd.w*.2))/.8,0.,1.); ke=ke*ke;
      float val=sin(hn.x*9.+hn.y*5.)*.5+.5;
      vec3 from=home+vec3(sg*uPlane.x*(.7+aRnd.y*.7), 0., -uDepth*(.15+aRnd.z*.5));
      vec3 to=home+vec3(0., -uPlane.y*(.5+val*.9), uDepth*(.35+val*1.));
      pos=mix(mix(from,home,ka),to,ke);
      R=rot(vec3(1.,0.,0.), ke*(.8+val*1.2)) * rot(vec3(0.,1.,0.), (1.-ka)*1.3*sg);
    } else if(m==1){
      // Versana — как мебель: панели откидываются на петлях колонка за колонкой; уход — выдвигаются ящиками
      ka=clamp((uAsm*1.8-((hn.x+.5)*.75+(.5-hn.y)*.15+aRnd.w*.1))/.7,0.,1.); ka=1.-pow(1.-ka,3.);
      float col=floor((hn.x+.5)*6.);
      ke=clamp((uExp*1.8-(fract(col*.618)*.7+aRnd.w*.1))/.7,0.,1.); ke=ke*ke*(3.-2.*ke);
      pos=home+vec3(0.,0.,-uDepth*.35*(1.-ka)) + vec3(0., -uPlane.y*.25*ke*ke, uDepth*ke*(.7+fract(col*.37)*.9));
      if(ke>0.){ piv=vec3(0.,-ts.y*.5,0.); R=rot(vec3(1.,0.,0.), ke*1.45); }
      else { piv=vec3(0.,ts.y*.5,0.); R=rot(vec3(1.,0.,0.), -(1.-ka)*1.57); }
    } else if(m==2){
      // SDS — танец: плитки закручиваются в воронку и раскручиваются наружу
      ka=clamp((uAsm*1.8-(dc*.9+aRnd.w*.25))/.7,0.,1.); ka=1.-pow(1.-ka,3.);
      ke=clamp((uExp*1.8-((.75-dc)*.6+aRnd.z*.3))/.7,0.,1.); ke=ke*ke;
      float r=length(home.xy), a=atan(home.y,home.x)+(1.-ka)*3.6+ke*2.6;
      float rr=r*(1.+(1.-ka)*1.4+ke*1.8)+(1.-ka)*uPlane.x*.18+ke*uPlane.x*.1;
      pos=vec3(cos(a)*rr, sin(a)*rr, -uDepth*(1.-ka)*(.6+aRnd.z*.6)+uDepth*ke*(.5+aRnd.y*1.1));
      R=rot(vec3(0.,0.,1.), (1.-ka)*3.2+ke*3.5) * rot(aRnd.xyz-.5+vec3(0.,0.,.01), ke*2.5);
    } else if(m==3){
      // Calypso — лепестки: плавно опускаются сверху, покачиваясь; уход — переворачиваются волной и улетают вверх
      ka=clamp((uAsm*1.8-((hn.x+.5)*.3+aRnd.w*.7))/.8,0.,1.); ka=1.-pow(1.-ka,2.);
      ke=clamp((uExp*1.8-(((hn.x+.5)+(.5-hn.y))*.45+aRnd.w*.1))/.6,0.,1.);
      float sway=sin((1.-ka)*8.+aRnd.x*6.28)*ts.x*2.2*(1.-ka);
      vec3 from=home+vec3(sway+(aRnd.y-.5)*uPlane.x*.3, uPlane.y*(1.+aRnd.y*.8), -uDepth*(.1+aRnd.z*.35));
      vec3 to=home+vec3(0., uPlane.y*.8*ke*ke, uDepth*ke*(.6+aRnd.y*.8));
      pos=mix(mix(from,home,ka),to,ke*ke);
      R=rot(vec3(0.,1.,0.), ke*3.1416) * rot(vec3(aRnd.y-.5,.4,aRnd.x-.5), (1.-ka)*5.);
    } else {
      // ТандеМ — макро: экран распускается из одной точки в глубине; уход — разлетается навстречу
      ka=clamp((uAsm*1.75-(dc*.8+aRnd.w*.2))/.7,0.,1.); ka=1.-pow(1.-ka,3.);
      ke=clamp((uExp*1.75-(aRnd.z*.4+(.75-dc)*.6))/.7,0.,1.); ke=ke*ke;
      vec3 from=vec3(home.xy*.05+(aRnd.xy-.5)*ts*2., -uDepth*(.9+aRnd.z*.4));
      vec2 dir=normalize(hn + (aRnd.yx-.5)*.5 + 1e-4);
      vec3 to=vec3(home.xy + dir*uPlane.x*(.45+aRnd.x*.9), uDepth*(.5+aRnd.y*1.3));
      pos=mix(mix(from,home,ka),to,ke);
      R=rot(aRnd.xyz-.5+vec3(0.,0.,.01), (1.-ka)*(aRnd.x-.5)*6. + ke*(aRnd.y-.5)*6.);
      scl=mix(.25,1.,ka);
    }
    scl*=mix(.86,1.,ka*(1.-ke)+ke);
    vec3 lp=R*(vec3(aPos*ts*scl, 0.)-piv)+piv;
    // волна по плиткам, когда страницу листают быстро
    float settled=ka*(1.-ke);
    pos.z += sin(home.y/uPlane.y*7. - home.x/uPlane.x*2. + uTime*4.)*uVel*ts.y*.55*settled;
    vec3 wp=pos+lp+vec3(0.,0.,uZ);
    gl_Position=uVP*vec4(wp,1.);
    vPl=vec2((aCell.x+aPos.x+.5)/uGrid.x, (aCell.y-aPos.y+.5)/uGrid.y);
    vUv=vPl; vLoc=aPos; vFly=1.-settled;
    vShade=mix(.45,1.,abs((R*vec3(0.,0.,1.)).z));
    vDist=gl_Position.w;
  }`;

  const FS_TILE = `#version 300 es
  precision highp float;
  in vec2 vUv; in vec2 vLoc; in float vFly; in float vShade; in float vDist; in vec2 vPl;
  uniform sampler2D uTex; uniform float uScroll; uniform float uWin; uniform float uFogN; uniform float uFogF;
  uniform float uAlpha; uniform float uTime; uniform vec2 uPlane; uniform float uRad;
  out vec4 o;
  vec3 film(float t){ return .55+.45*cos(6.2831*(t+vec3(0.,.33,.67))); }
  void main(){
    float v=uScroll*(1.-uWin) + vUv.y*uWin;
    vec3 c=texture(uTex, vec2(vUv.x, v)).rgb;
    c*=vShade;
    // радужная кромка у летящих фрагментов
    float e=.5-max(abs(vLoc.x),abs(vLoc.y));
    c+=film(vUv.x*.8+vUv.y*.5+uTime*.05)*exp(-e*26.)*vFly*.55;
    // скругление углов у собранного экрана
    vec2 q=abs(vPl-.5)*uPlane - (uPlane*.5-uRad);
    float corner=length(max(q,0.))-uRad;
    float a=clamp(.5-corner, 0., 1.);
    a=mix(1., a, 1.-vFly);
    a*=1.-smoothstep(uFogN, uFogF, vDist);
    a*=uAlpha;
    o=vec4(c*a, a);
  }`;

  // летящие в пространстве плитки из атласа (те же фрагменты, что у лиц)
  const VS_DUST = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aPos;
  layout(location=1) in vec4 aP;     // xyz, размер
  layout(location=2) in vec2 aT;     // номер плитки, поворот
  uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uCamRight; uniform float uSpan;
  out vec2 vUv; out float vDist; out vec2 vLoc;
  void main(){
    vec3 p=aP.xyz;
    // по z плитки «оборачиваются» вокруг камеры, чтобы пространство не кончалось
    p.z = uCam.z - mod(uCam.z - p.z, uSpan) + uSpan*.08;
    float c=cos(aT.y), s=sin(aT.y);
    vec2 l=mat2(c,-s,s,c)*aPos*aP.w;
    vec3 wp=p+vec3(l,0.);
    gl_Position=uVP*vec4(wp,1.);
    float idx=aT.x;
    vec2 tile=vec2(mod(idx,16.), floor(idx/16.));
    vUv=(tile+aPos+.5)/16.; vLoc=aPos;
    vDist=gl_Position.w;
  }`;
  const FS_DUST = `#version 300 es
  precision highp float;
  in vec2 vUv; in float vDist; in vec2 vLoc;
  uniform sampler2D uAt; uniform float uFogN; uniform float uFogF; uniform float uA;
  out vec4 o;
  void main(){
    vec3 c=texture(uAt, vUv).rgb;
    float near=smoothstep(60., 420., vDist);
    float a=uA*(1.-smoothstep(uFogN,uFogF,vDist))*near;
    o=vec4(c*a,a);
  }`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); throw new Error('sh'); } return s; }
  function prog(vs, fs) {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); throw new Error('link'); }
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  let PT, PD;
  try { PT = prog(VS_TILE, FS_TILE); PD = prog(VS_DUST, FS_DUST); } catch (e) { root.classList.add('jr-static'); return; }

  // квадрат плитки
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW);

  // ---------- Сетки плиток ----------
  let grid = null, gridVao = null, gridCount = 0;
  function buildGrid(cols, rows) {
    if (grid && grid.cols === cols && grid.rows === rows) return;
    const cell = [], rnd = [];
    let s = 7;
    const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { cell.push(c, r); rnd.push(rand(), rand(), rand(), rand()); }
    if (!gridVao) gridVao = gl.createVertexArray();
    gl.bindVertexArray(gridVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cell), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    const b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rnd), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    grid = { cols, rows }; gridCount = cols * rows;
  }

  // пыль из фрагментов
  const DUSTN = 150;
  const dustVao = gl.createVertexArray();
  let dustSpan = 1;
  function buildDust() {
    const P = [], T = [];
    let s = 3;
    const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    for (let i = 0; i < DUSTN; i++) {
      const ang = rand() * 6.283, rr = 0.55 + rand() * 1.1;
      P.push(Math.cos(ang) * rr * W * 0.75, Math.sin(ang) * rr * H * 0.75, -rand() * dustSpan, 18 + rand() * rand() * 90);
      T.push(Math.floor(rand() * 256), (rand() - 0.5) * 0.5);
    }
    gl.bindVertexArray(dustVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    const b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(T), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
  }

  // ---------- Текстуры ----------
  function texFrom(src, mip) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an && mip) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  async function bitmap(url, maxH) {
    const r = await fetch(url); const blob = await r.blob();
    let bm = await createImageBitmap(blob);
    if (bm.height > maxH || bm.width > MAXT) {
      const k = Math.min(maxH / bm.height, MAXT / bm.width);
      const s = await createImageBitmap(bm, { resizeWidth: Math.round(bm.width * k), resizeHeight: Math.round(bm.height * k), resizeQuality: 'high' });
      bm.close(); bm = s;
    }
    return bm;
  }
  // заранее: превью всех работ и первый сайт, пока человек смотрит первый экран
  document.addEventListener('penumbra:ready', () => setTimeout(() => { cases.forEach((_, i) => ensurePoster(i)); ensure(0); }, 1200));
  let atlasTex = null;
  bitmap('img/atlas.webp', 4096).then((bm) => { atlasTex = texFrom(bm, true); bm.close(); wake(); }).catch(() => {});

  const cases = feats.map((c) => ({ c, tex: null, poster: null, loading: false, texW: 1, texH: 1, realW: 1440, winH: 1, pageH: 1, mob: null }));
  function ensure(i) {
    const cs = cases[i]; if (!cs) return;
    const wantMob = isMob;
    if (cs.tex && cs.mob === wantMob) return;
    ensurePoster(i);
    if (cs.loading === wantMob + 1) return;
    cs.loading = wantMob + 1;
    const url = `img/cases/full/${cs.c.slug}${wantMob ? '-m' : ''}.webp`;
    bitmap(url, Math.min(MAXT, 8192)).then((bm) => {
      if (cs.tex) gl.deleteTexture(cs.tex);
      cs.tex = texFrom(bm, true); cs.texW = bm.width; cs.texH = bm.height; cs.mob = wantMob;
      cs.realW = wantMob ? 390 : 1440;
      bm.close(); cs.loading = false; wake();
    }).catch(() => { cs.loading = false; });
  }
  function ensurePoster(i) {
    const cs = cases[i];
    if (!cs || cs.poster || cs.posterLoading) return;
    cs.posterLoading = true;
    bitmap(`img/cases/${cs.c.slug}.webp`, 2048).then((bm) => { cs.poster = texFrom(bm, true); bm.close(); wake(); }).catch(() => {});
  }
  function release(i) {
    const cs = cases[i]; if (!cs || !cs.tex) return;
    gl.deleteTexture(cs.tex); cs.tex = null; cs.mob = null;
  }

  // ---------- Раскладка ----------
  let W = 1, H = 1, DPR = 1, quality = 1, isMob = false;
  const L = { pw: 1, ph: 1, D0: 1, DZ: 1, fov: 0.6 };
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    isMob = W < 821 || W / H < 0.8;
    DPR = Math.min(devicePixelRatio || 1, isMob ? 1.5 : 1.75);
    setSize();
    L.fov = 34 * Math.PI / 180;
    L.D0 = (H / 2) / Math.tan(L.fov / 2);
    if (isMob) { L.ph = Math.min(H * 0.6, W * 0.74 * 2.164); L.pw = L.ph / 2.164; buildGrid(8, 17); }
    else { L.pw = Math.min(W * 0.64, H * 0.66 * 1.6, 1240); L.ph = L.pw / 1.6; buildGrid(20, 12); }
    L.DZ = L.D0 * 2.4;
    dustSpan = L.DZ * 2.2;
    buildDust();
    dirty = 3;
  }
  function setSize() {
    const d = DPR * quality;
    const cw = Math.round(W * d), ch = Math.round(H * d);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  }

  // ---------- Камера ----------
  // ключевые точки на один кейс: [доля t, расстояние до экрана в D0]
  const KEYS = [[0, 2.15], [0.24, 1.08], [0.74, 0.9], [1, 2.15 - 2.4]];
  function camRel(t) {
    // кубическая интерполяция Катмулла — Рома: скорость камеры без рывков на стыках
    const k = KEYS;
    let j = 0; while (j < k.length - 2 && t > k[j + 1][0]) j++;
    const p0 = j > 0 ? k[j - 1] : [k[0][0] - (k[1][0] - k[0][0]), k[0][1] - (k[1][1] - k[0][1])];
    const p1 = k[j], p2 = k[j + 1];
    const p3 = j + 2 < k.length ? k[j + 2] : [p2[0] + (p2[0] - p1[0]), p2[1] + (p2[1] - p1[1])];
    const u = clamp((t - p1[0]) / (p2[0] - p1[0]), 0, 1);
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]);
    const m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
  }
  function persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), nf = 1 / (n - f);
    return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0];
  }
  function lookAt(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) {
    const o = new Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; }
    return o;
  }

  // ---------- Цвета ----------
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const PAPER = hex('#F4F4F2');
  const bgs = feats.map((c) => hex(c.bg || '#000000'));
  const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

  // у каждого кейса своя хореография сборки и ухода
  const MODE_BY = { morpho: 0, versana: 1, sds: 2, 'calypso-studio': 3, 'tandem-site': 4 };
  const MODES = feats.map((c, i) => MODE_BY[c.slug] ?? i % 5);

  // ---------- Состояние ----------
  const state = { p: 0, pS: null, vel: 0, scrollK: feats.map(() => 0), active: -1 };
  let dirty = 3, running = false, last = 0, frame = 0;
  function wake() { dirty = Math.max(dirty, 1); }
  const perf = { acc: 0, n: 0 };
  function adapt(dt) {
    perf.acc += dt; perf.n++;
    if (perf.n < 40) return;
    const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0;
    const minQ = Math.max(0.55, 1 / DPR);
    if (avg > 1 / 48 && quality > minQ) { quality = Math.max(minQ, quality * 0.85); setSize(); }
    else if (avg < 1 / 58 && quality < 1) { quality = Math.min(1, quality * 1.08); setSize(); }
  }

  // клик по собранному экрану открывает живой сайт
  canvas.addEventListener('click', (e) => {
    const i = state.active; if (i < 0) return;
    const t = state.p - i;
    if (t < 0.24 || t > 0.76) return;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left - W / 2, y = e.clientY - r.top - H / 2;
    if (Math.abs(x) < L.pw * 0.55 && Math.abs(y) < L.ph * 0.55) openCase(i);
  });
  canvas.addEventListener('pointermove', (e) => {
    const i = state.active; const t = state.p - i;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left - W / 2, y = e.clientY - r.top - H / 2;
    const over = i >= 0 && t > 0.24 && t < 0.76 && Math.abs(x) < L.pw * 0.55 && Math.abs(y) < L.ph * 0.55;
    canvas.style.cursor = over ? 'pointer' : '';
  }, { passive: true });

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const r = section.getBoundingClientRect();
    if (r.bottom < -50 || r.top > H + 50) return;
    // прогресс: 0 — верх секции у верха окна, N — низ секции у низа окна
    const span = Math.max(1, r.height - H);
    const target = clamp(-r.top / span, 0, 1) * N;
    if (state.pS === null) state.pS = target;
    const prev = state.pS;
    state.pS = lerp(state.pS, target, 1 - Math.pow(0.0008, dt));
    if (Math.abs(state.pS - target) < 1e-4) state.pS = target;
    const p = state.pS;
    const v = Math.abs(p - prev) / Math.max(dt, 1e-3);
    state.vel = lerp(state.vel, clamp(v * 1.6, 0, 1), 1 - Math.pow(0.02, dt));
    const busy = dirty > 0 || Math.abs(p - prev) > 1e-5 || state.vel > 0.01;
    if (!busy) { perf.acc = 0; perf.n = 0; return; }
    if (dirty > 0) dirty--;
    adapt(dt); frame++;
    state.p = p;

    const i0 = clamp(Math.floor(p), 0, N - 1);
    // текстуры: текущая и соседние, остальные освобождаем
    for (let i = 0; i < N; i++) { if (Math.abs(i + 0.4 - p) < 1.7) ensure(i); else if (Math.abs(i + 0.4 - p) > 2.6) release(i); }

    // ---- камера ----
    const t0 = clamp(p - i0, 0, 1);
    const zi = -i0 * L.DZ;
    const d = camRel(t0) * L.D0;
    const side = i0 % 2 ? -1 : 1;
    const CAM = [[0.16, 0], [0.3, 0], [0.1, 0.13], [0.22, 0.04], [0.14, 0]][MODES[i0]];
    const orbit = Math.sin(Math.PI * smooth(0.16, 0.8, t0)) * CAM[0] * side;
    const roll = Math.sin(Math.PI * smooth(0.05, 0.95, t0)) * CAM[1] * side;
    const yaw = orbit * smooth(0.0, 0.5, d / L.D0);
    const cam = [Math.sin(yaw) * Math.max(d, 0) - side * W * 0.015 * Math.sin(p * 2.3), H * 0.035 * Math.sin(p * 1.7 + 0.6), zi + Math.cos(yaw) * d];
    // пока экран впереди — смотрим на него, когда пролетаем сквозь — прямо по ходу
    const kL = smooth(0.35, 0.8, d / L.D0);
    const fw = [cam[0] * 0.5, cam[1] * 0.5, cam[2] - L.D0 * 0.6];
    const tgt = [lerp(fw[0], 0, kL), lerp(fw[1], 0, kL), lerp(fw[2], zi, kL)];
    const VP = mul(persp(L.fov, W / H, 20, L.DZ * 3.2), lookAt(cam, tgt, [Math.sin(roll), Math.cos(roll), 0]));

    // ---- фон и цвет текста ----
    const tb = smooth(0.78, 1.0, t0);
    const cA = i0 === 0 ? mixc(PAPER, bgs[0], smooth(0.0, 0.2, p)) : bgs[i0];
    const cB = i0 + 1 < N ? bgs[i0 + 1] : PAPER;
    const bg = mixc(cA, cB, tb);
    const dark = lum(bg) < 0.5;
    stage.style.backgroundColor = `rgb(${bg[0] | 0},${bg[1] | 0},${bg[2] | 0})`;
    stage.classList.toggle('jr-dark', dark);

    // ---- рисуем ----
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // экраны сайтов: дальний рисуем первым
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(PT.p); const u = PT.u;
    gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniform2f(u.uPlane, L.pw, L.ph); gl.uniform2f(u.uGrid, grid.cols, grid.rows);
    gl.uniform1f(u.uDepth, L.D0); gl.uniform1f(u.uVel, state.vel); gl.uniform1f(u.uTime, now / 1000);
    gl.uniform1f(u.uFogN, L.D0 * 1.6); gl.uniform1f(u.uFogF, L.D0 * 3.0); gl.uniform1f(u.uRad, isMob ? 14 : 12);
    gl.bindVertexArray(gridVao);
    let active = -1;
    for (const i of [i0 + 1, i0, i0 - 1]) {
      if (i < 0 || i >= N) continue;
      const t = p - i;
      const asm = smooth(-0.16, 0.24, t);
      const exp = smooth(0.74, 1.0, t);
      if (t < -0.75 || t > 1.02) continue;
      const cs = cases[i];
      const useTex = cs.tex || (!isMob && cs.poster);
      if (!useTex) continue;
      const sk = smooth(0.24, 0.76, t);
      state.scrollK[i] = sk;
      let win = 1;
      if (cs.tex) {
        const winTex = cs.texW * (L.ph / L.pw);
        cs.winH = winTex; cs.pageH = cs.texH;
        win = Math.min(1, winTex / cs.texH);
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, useTex); gl.uniform1i(u.uTex, 0);
      gl.uniform1f(u.uZ, -i * L.DZ);
      gl.uniform1f(u.uAsm, asm); gl.uniform1f(u.uExp, exp);
      gl.uniform1f(u.uScroll, cs.tex ? sk : 0); gl.uniform1f(u.uWin, cs.tex ? win : 1);
      gl.uniform1f(u.uAlpha, 1); gl.uniform1f(u.uSide, i % 2 ? -1 : 1); gl.uniform1f(u.uMode, MODES[i]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, gridCount);
      if (t >= 0.2 && t <= 0.8) active = i;
    }
    gl.bindVertexArray(null);
    state.active = active;

    // пыль
    if (atlasTex) {
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
      gl.useProgram(PD.p); const u = PD.u;
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3f(u.uCam, cam[0], cam[1], cam[2]); gl.uniform1f(u.uSpan, dustSpan);
      gl.uniform1f(u.uFogN, L.D0 * 1.2); gl.uniform1f(u.uFogF, L.D0 * 3.2); gl.uniform1f(u.uA, dark ? 0.38 : 0.5);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.uAt, 0);
      gl.bindVertexArray(dustVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DUSTN);
      gl.bindVertexArray(null); gl.depthMask(true);
    }



    // ---- подписи ----
    for (let i = 0; i < N; i++) {
      const t = p - i;
      const on = t > 0.22 && t < 0.8;
      // большое имя видно, пока сайт собирается вдали; у собранного экрана — подпись внизу
      titles[i].classList.toggle('on', t > -0.2 && t < 0.3);
      caps[i].classList.toggle('on', on);
      dotEls[i].classList.toggle('on', i === i0);
    }
    const sk = active >= 0 ? state.scrollK[active] : 0;
    progEl.style.setProperty('--k', sk.toFixed(4));
    progEl.classList.toggle('on', active >= 0);
  }
  function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

  // секция: высота на кейс
  function start() {
    resize();
    if (!running) { running = true; requestAnimationFrame(loop); }
  }
  window.addEventListener('resize', () => { resize(); });
  addEventListener('scroll', wake, { passive: true });
  start();
})();
