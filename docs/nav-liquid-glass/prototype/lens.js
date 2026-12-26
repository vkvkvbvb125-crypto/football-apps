// B안: 앱의 진짜 탭바(#stage [role=tablist]) 위에 '볼록 유리 렌즈'만 얹는다. 앱 번들에는 들어가지 않는 시안 코드.
// lens.mode('A') 지금 그대로 | 'B' 굴절까지(웹 WebGL) | 'android' 굴절 없이 expo-blur + react-native-svg 로 낼 수 있는 것만
// 뒤 화면은 shoot.mjs 가 탭바를 숨기고 찍어 lens.backdrop(url) 로 넘긴다. 이 그림을 렌즈가 휘게 비춘다.
(() => {
  const L = { w: 96, wPerTab: 1.4, h: 82, zoom: 0.26, x: { k: 200, c: 24.3 }, jelly: { k: 420, c: 13 }, stretch: 0.13, kick: 1.5, pad: 24 };
  const bar = document.querySelector('#stage [role=tablist]');
  const tabs = [...bar.querySelectorAll('[role=tab]')];
  const [glass, bubble] = bar.children;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = 'A', bg = null, x = 0, v = 0, s = 0, sv = 0, to = 0, landed = true, last = 0, drawn = '';
  const W = bar.offsetWidth, H = bar.offsetHeight, itemW = (W - 12) / tabs.length;
  const lw = Math.min(L.w, itemW * L.wPerTab), lh = L.h;
  const centerOf = (i) => 6 + itemW * (i + 0.5);
  const selected = () => tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');

  const css = document.createElement('style');
  css.textContent = `:where(svg){position:relative}
  #stage.lens [role=tab] svg, #stage.lens [role=tab] svg *{stroke:color-mix(in srgb,#45F5A5 calc(var(--p)*100%),#AEB9B5)}
  #stage.lens [role=tab]>:last-child{color:color-mix(in srgb,#45F5A5 calc(var(--p)*100%),#AEB9B5)!important}
  #lens{position:absolute;left:0;top:0;border-radius:${lh / 2}px;overflow:hidden;box-shadow:0 6px 14px rgba(0,0,0,.42)}
  #lens>*{position:absolute;left:0;top:0}`;
  document.head.append(css);

  // ── 굴절 렌즈 (WebGL)
  const cv = document.createElement('canvas');
  const dpr = devicePixelRatio;
  cv.width = (W + 2 * L.pad) * dpr; cv.height = (H + 2 * L.pad) * dpr;
  cv.style.cssText = `position:absolute;left:${-L.pad}px;top:${-L.pad}px;width:${W + 2 * L.pad}px;height:${H + 2 * L.pad}px;pointer-events:none`;
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  const VS = `#version 300 es
  in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
  const FS = `#version 300 es
  precision highp float; out vec4 o;
  uniform sampler2D page; uniform vec2 view, org, size, c, half_; uniform float dpr;
  float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  float lens(vec2 p){ return box(p, half_, min(half_.x,half_.y)); }
  // 화면 + 그 위의 어두운 바를 함께 비춘다 — 렌즈를 지나며 바의 테두리도 같이 휜다
  vec3 scene(vec2 q, float blur){
    vec3 s=vec3(0.); float n=0.;
    for(int i=0;i<32;i++){ float r=sqrt((float(i)+.5)/32.), a=float(i)*2.39996; float w=exp(-1.6*r*r);
      s+=w*textureLod(page,(q+org+blur*r*vec2(cos(a),sin(a)))/view, max(0.,log2(blur*dpr*.42))).rgb; n+=w; }
    s/=n;
    float b=box(q-size*.5, size*.5, 35.);
    s=mix(s, vec3(.075,.09,.098), .56*smoothstep(.6,-.6,b));
    return s+vec3(.20)*smoothstep(1.1,0.,abs(b+.5));
  }
  void main(){
    vec2 f=vec2(gl_FragCoord.x, ${cv.height}.-gl_FragCoord.y)/dpr-${L.pad}.;
    vec2 p=f-c; float d=lens(p);
    vec2 e=vec2(.35,0.); vec2 n=normalize(vec2(lens(p+e.xy)-lens(p-e.xy), lens(p+e.yx)-lens(p-e.yx))+1e-5);
    float in_=smoothstep(.5,-.5,d*dpr*.6);
    // 바깥 그림자
    float sh=.5*exp(-pow(max(lens(p-vec2(0.,5.)),0.)/9.,2.))*(1.-in_);
    if(d>1.){ o=vec4(0.,0.,0.,sh); return; }
    float t=clamp(-d/24.,0.,1.);              // 0 가장자리 → 1 평평한 가운데
    float bend=1.-sqrt(1.-(1.-t)*(1.-t));     // 볼록한 면의 기울기
    vec2 mid=p/1.22;                          // 가운데는 1.22배 확대
    float blur=mix(.5,5.5,smoothstep(.15,.9,t));
    vec3 col; float A=34.;
    col.r=scene(c+mid-n*bend*A*.96,blur).r;   // 색마다 조금씩 다르게 꺾인다
    col.g=scene(c+mid-n*bend*A,blur).g;
    col.b=scene(c+mid-n*bend*A*1.04,blur).b;
    vec2 u=p/half_;
    vec3 mint=vec3(.271,.961,.647);
    col*=mix(1.35,.50,smoothstep(.0,.75,t));   // 글자 뒤는 눌러 읽히게
    // 민트 번짐: 아래에서 고여 옆면으로 번진다
    col+=mint*(.44*exp(-2.1*dot(u-vec2(.12,1.02),u-vec2(.12,1.02)))+.10*exp(-3.*dot(u-vec2(-.55,-.7),u-vec2(-.55,-.7))));
    // 위쪽 볼록면에 비친 넓은 빛
    float gloss=smoothstep(.0,-1.,u.y)*smoothstep(.0,.30,t)*smoothstep(1.,.35,t);
    col+=vec3(.26)*gloss;
    vec2 hs=(u-vec2(-.42,-.66))*mat2(.90,.44,-.44,.90); // 왼쪽 위에 맺힌 작은 빛
    col+=vec3(.55)*exp(-dot(hs*vec2(4.2,13.),hs*vec2(4.2,13.)));
    // 굴절 테두리: 밝은 선, 바로 안쪽 어두운 고리, 다시 얇은 빛
    float key=pow(max(dot(n,normalize(vec2(-.55,-.85))),0.),1.6), back=pow(max(dot(n,normalize(vec2(.55,.85))),0.),2.2);
    float rim=smoothstep(1.5,.2,-d);
    col=mix(col, col*.55, .75*smoothstep(1.4,2.4,-d)*smoothstep(6.5,2.6,-d));
    col+=vec3(1.)*rim*(.16+.95*key)+mix(vec3(1.),mint,.55)*rim*.85*back;
    col+=(vec3(1.)*.34*key+mint*.42*back)*smoothstep(2.6,4.4,-d)*smoothstep(9.,4.6,-d);
    o=vec4(clamp(col,0.,1.)*in_, max(in_,sh));
  }`;
  const pr = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);

  // ── 굴절 없는 렌즈 (흐림 + SVG 그라데이션만)
  const flat = document.createElement('div'); flat.id = 'lens'; flat.style.width = lw + 'px'; flat.style.height = lh + 'px';
  flat.innerHTML = `<div class="b"></div><svg width="${lw}" height="${lh}" viewBox="0 0 ${lw} ${lh}"><defs>
    <linearGradient id="lt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".42" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="lm" cx=".56" cy="1.02" r=".78"><stop offset="0" stop-color="#45F5A5" stop-opacity=".36"/><stop offset="1" stop-color="#45F5A5" stop-opacity="0"/></radialGradient>
    <linearGradient id="lr" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="#fff" stop-opacity=".18"/><stop offset=".7" stop-color="#8CFFC8" stop-opacity=".2"/><stop offset="1" stop-color="#8CFFC8" stop-opacity=".85"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="#131719" fill-opacity=".56"/><rect width="100%" height="100%" fill="url(#lm)"/><rect width="100%" height="100%" fill="url(#lt)"/>
    <rect x="3.6" y="3.6" width="${lw - 7.2}" height="${lh - 7.2}" rx="${lh / 2 - 3.6}" fill="none" stroke="url(#lr)" stroke-opacity=".16" stroke-width="3"/>
    <rect x=".7" y=".7" width="${lw - 1.4}" height="${lh - 1.4}" rx="${lh / 2 - .7}" fill="none" stroke="url(#lr)" stroke-width="1.4"/></svg>`;

  const grow = tabs.map((t) => [...t.children].map((el) => { el.style.transformOrigin = `${t.offsetWidth / 2 - el.offsetLeft}px ${t.offsetHeight / 2 - el.offsetTop}px`; return el; }));
  function draw() {
    if (mode === 'A') return;
    const hw = (lw / 2) * (1 + s), hh = (lh / 2) * (1 - 0.55 * s);
    tabs.forEach((t, i) => {
      const q = Math.max(0, 1 - Math.abs(x - centerOf(i)) / (itemW * 0.95)), p = q * q * (3 - 2 * q);
      t.style.setProperty('--p', p.toFixed(3));
      grow[i].forEach((el) => { el.style.scale = 1 + L.zoom * p; });
    });
    const r = bar.getBoundingClientRect();
    if (mode === 'android') {
      flat.style.transform = `translate(${x - lw / 2}px,${(H - lh) / 2}px) scale(${1 + s},${1 - 0.55 * s})`;
      const b = flat.firstChild; // BlurView 대신: 같은 자리의 뒤 화면을 휘지 않고 흐리기만 한다
      b.style.cssText = `width:${innerWidth}px;height:${innerHeight}px;background:url(${bg.src}) 0 0/100% 100%;filter:blur(5px);transform:translate(${-(r.left + x - lw / 2)}px,${-(r.top + (H - lh) / 2)}px)`;
      return;
    }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U('view'), innerWidth, innerHeight); gl.uniform2f(U('org'), r.left, r.top); gl.uniform2f(U('size'), W, H);
    gl.uniform2f(U('c'), x, H / 2); gl.uniform2f(U('half_'), hw, hh); gl.uniform1f(U('dpr'), dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function step(dt) {
    v += (-L.x.k * (x - to) - L.x.c * v) * dt; x += v * dt;
    const want = L.stretch * Math.min(1, Math.abs(v) / 700);
    sv += (L.jelly.k * (want - s) - L.jelly.c * sv) * dt; s += sv * dt;
    if (!landed && Math.abs(x - to) < 3) { landed = true; sv -= L.kick; } // 도착하면 한 번 작게 출렁
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const i = selected();
    if (centerOf(i) !== to) { to = centerOf(i); landed = false; }
    if (still.matches) { x = to; v = s = sv = 0; landed = true; }
    else for (let k = 0, n = Math.max(1, Math.round(dt * 480)); k < n; k++) step(dt / n);
    const key = [x.toFixed(2), s.toFixed(4)].join(); // 멈춰 있으면 다시 그리지 않는다
    if (key !== drawn) { drawn = key; draw(); }
    requestAnimationFrame(frame);
  }
  window.lens = {
    L, size: { lw, lh, itemW },
    state: () => ({ x, v, s, to, left: bar.getBoundingClientRect().left + x - (lw / 2) * (1 + s), right: bar.getBoundingClientRect().left + x + (lw / 2) * (1 + s) }),
    async backdrop(url) {
      bg = new Image(); bg.src = url; await bg.decode();
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bg); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    mode(m) {
      mode = m; cv.remove(); flat.remove();
      document.getElementById('stage').classList.toggle('lens', m !== 'A');
      bubble.style.visibility = m === 'A' ? '' : 'hidden';
      if (m === 'A') { grow.flat().forEach((el) => { el.style.scale = ''; }); return; }
      bubble.after(m === 'B' ? cv : flat);
      x = to = centerOf(selected()); v = s = sv = 0; landed = true; draw();
    },
  };
  requestAnimationFrame((n) => { last = n; requestAnimationFrame(frame); });
})();
