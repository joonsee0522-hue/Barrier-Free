/* 모두의올레 2.0: 360° 미리 걷기, 노면·기울기, 버추얼 휴먼 도슨트, 현장 AR (앱 index.html의 #walk, #walk/동선/지점, #ar/동선/지점 화면)
 * 외부 라이브러리 없이 WebGL 하나로 360° 화면을 그린다. 키·비밀번호는 쓰지 않는다. */
(function () {
  'use strict';
  var D = window.V2, $ = function (s) { return document.querySelector(s); };
  var RAD = Math.PI / 180;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function live(t) { var l = $('#live'); l.textContent = ''; setTimeout(function () { l.textContent = t; }, 30); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function route(id) { return D.routes.filter(function (r) { return r.id === id; })[0] || D.routes[0]; }

  /* ---------- 이동 방식별 판단 (나드리와 다른 점: 같은 길도 사람마다 판단이 달라요) ---------- */
  var PROFILES = {
    manual: { label: '수동 휠체어', easy: 5.56, care: 8.33, surf: { dirt: 'bad', gravel: 'bad', mat: 'care', block: 'ok' } },
    power:  { label: '전동 휠체어', easy: 8.33, care: 12, surf: { dirt: 'care', gravel: 'bad', mat: 'ok', block: 'ok' } },
    walker: { label: '보행 보조·지팡이', easy: 8.33, care: 12, surf: { dirt: 'care', gravel: 'care', mat: 'ok', block: 'ok' } },
    stroller: { label: '유모차', easy: 8.33, care: 12, surf: { dirt: 'care', gravel: 'bad', mat: 'care', block: 'ok' } }
  };
  // 앱에서 고른 이동 방식(olle-mode)을 처음 값으로 쓴다: 보행보조면 보행 보조, 그 밖엔 수동 휠체어
  var prof = localStorage.getItem('v2-prof') || (function () { try { return (JSON.parse(localStorage.getItem('olle-mode')) || []).indexOf('보행보조') >= 0 && (JSON.parse(localStorage.getItem('olle-mode')) || []).indexOf('휠체어') < 0 ? 'walker' : 'manual'; } catch (e) { return 'manual'; } })();
  function judge(p) {
    var P = PROFILES[prof], s = P.surf[p.surface] || 'ok', v = 'good';
    if (p.slope > P.care || s === 'bad') v = 'bad';
    else if (p.slope > P.easy || s === 'care' || /턱/.test(p.stairs)) v = 'care';
    var why = [];
    if (p.slope > P.easy) why.push('기울기 ' + p.slope + '%');
    if (s !== 'ok') why.push(D.surfaces[p.surface].label);
    if (/턱/.test(p.stairs)) why.push(p.stairs.replace(/ \(예시\)/, ''));
    return { v: v, why: why,
      text: v === 'good' ? '혼자서도 편해요' : v === 'care' ? '주의: 도움이 필요할 수 있어요' : '어려워요: 동행자와 함께 또는 돌아가요',
      icon: v === 'good' ? '✓' : v === 'care' ? '!' : '✕' };
  }
  function summary(r) {
    var j = r.points.map(judge), care = j.filter(function (x) { return x.v === 'care'; }).length, bad = j.filter(function (x) { return x.v === 'bad'; }).length;
    var max = Math.max.apply(null, r.points.map(function (p) { return p.slope; }));
    return { care: care, bad: bad, max: max };
  }

  /* ---------- 360° 예시 그림 만들기 (등장방형 2:1) ---------- */
  var SURF = {
    deck: function (X, Z, h) { var k = Z / 0.14, f = k - Math.floor(k), n = hash(Math.floor(k), 3) * 26; return f < 0.09 ? [70, 48, 30] : [176 + n, 128 + n * .7, 82 + n * .4]; },
    asphalt: function (X, Z, h) { var n = h * 22; return Math.abs(X) > 0.9 * W_ && Math.abs(X) < W_ ? [222, 222, 214] : [92 + n, 96 + n, 99 + n]; },
    block: function (X, Z, h) { var r = Math.floor(Z / 0.1), off = (r % 2) * 0.1, c = (X + 5 + off) / 0.2, fc = c - Math.floor(c), fz = Z / 0.1 - r; if (fc < 0.06 || fz < 0.1) return [128, 116, 104]; var t = hash(Math.floor(c), r) > .5; return t ? [206, 186, 164] : [186, 160, 138]; },
    mat: function (X, Z, h) { var a = Math.floor(X / 0.05) + Math.floor(Z / 0.05); var s = (a & 1) ? 18 : -10; return [190 + s, 154 + s, 96 + s]; },
    dirt: function (X, Z, h) { var n = h * 34; if (h > 0.93) return [70, 58, 48]; return [150 + n, 112 + n * .8, 74 + n * .5]; },
    gravel: function (X, Z, h) { var n = h * 60; return [150 + n, 145 + n, 135 + n]; }
  };
  var W_ = 1;
  function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
  function inRange(lonDeg, r) { var a = ((lonDeg - r[0]) % 360 + 360) % 360, b = ((r[1] - r[0]) % 360 + 360) % 360; return a <= b; }

  var cache = {};
  // 360° 그림을 한 번에 그리면 화면이 0.4초(휴대폰은 1~2초) 멈춘다 → 줄 단위로 나눠, 화면이 움직이는 사이사이에 조금씩 그린다
  function panoJob(p, rt, W) {
    var H = W / 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d'), img = g.createImageData(W, H), px = img.data;
    var eye = 1.2, s = (p.dir === '오르막' ? 1 : p.dir === '내리막' ? -1 : 0) * p.slope / 100, w = p.width / 2, curve = p.curve || 0;
    var surf = SURF[p.surface] || SURF.asphalt; W_ = w;
    // 멀리 있는 바닥 무늬는 픽셀보다 잘아서 지글거리고 깨져 보인다 → 멀수록 그 노면의 평균 색으로 부드럽게
    var avg = (function () { var a = [0, 0, 0]; for (var k = 0; k < 64; k++) { var cc = surf((hash(k, 1) - .5) * w * 2, 2 + hash(k, 2) * 20, hash(k, 3)); a[0] += cc[0]; a[1] += cc[1]; a[2] += cc[2]; } return [a[0] / 64, a[1] / 64, a[2] / 64]; })();
    var sun = rt.sky.sun, sunLon = sun[0] * RAD, sunLat = sun[1] * RAD;
    var shore = 6 + hash(p.at, 7) * 5;
    var y = 0;
    function row(y) {
      W_ = w; // 노면 함수가 쓰는 길 폭 (여러 그림을 번갈아 그려도 섞이지 않게)
      var lat = (0.5 - (y + 0.5) / H) * Math.PI, cl = Math.cos(lat), dy = Math.sin(lat);
      for (var x = 0; x < W; x++) {
        var lon = ((x + 0.5) / W - 0.5) * 2 * Math.PI, dx = cl * Math.sin(lon), dz = cl * Math.cos(lon), i = (y * W + x) * 4, c;
        var den = dy - s * dz;
        if (den < -0.004) {
          var t = -eye / den, X = t * dx, Z = t * dz, Dd = t * cl, h = hash(Math.floor(X * 40), Math.floor(Z * 40));
          var cx = curve * Z * Z / 60;
          var fa = Dd > 10 ? Math.min(0.85, (Dd - 10) / 35) : 0;
          var onPath = (Z > 0 && Math.abs(X - cx) < w) || (Z <= 0 && Math.abs(X) < w);
          if (onPath) {
            c = surf(Z > 0 ? X - cx : X, Z, h);
            if (p.rail && Math.abs((Z > 0 ? X - cx : X)) > w - 0.07) c = [90, 62, 40];
            if (fa) c = [c[0] + (avg[0] - c[0]) * fa, c[1] + (avg[1] - c[1]) * fa, c[2] + (avg[2] - c[2]) * fa];
          } else if (inRange(lon / RAD, p.sea) && Dd > shore) {
            var wv = Math.sin(Dd * 1.3 + X * 0.2) * 0.5 + 0.5;
            c = [28 + wv * 26, 104 + wv * 30, 140 + wv * 30];
          } else if (inRange(lon / RAD, p.sea) && Dd > shore - 5) {
            c = h > 0.6 ? [40, 40, 44] : [70, 72, 72];
          } else {
            var gN = h * 30 * (1 - fa) + 15 * fa, edge = Math.abs((Z > 0 ? X - cx : X)) < w + 0.12;
            c = edge ? [120, 118, 108] : (p.surface === 'mat' || p.surface === 'dirt') && h > 0.8 ? [96, 76, 52] : [84 + gN, 128 + gN, 70 + gN * .5];
          }
          var fog = 1 - Math.exp(-Dd / 160);
          c = [c[0] + (214 - c[0]) * fog, c[1] + (228 - c[1]) * fog, c[2] + (230 - c[2]) * fog];
        } else {
          var k = Math.max(0, lat) / (Math.PI / 2);
          c = [214 - 110 * k, 230 - 60 * k, 232 - 20 * k];
          var sd = Math.acos(Math.min(1, Math.sin(lat) * Math.sin(sunLat) + cl * Math.cos(sunLat) * Math.cos(lon - sunLon)));
          if (sd < 0.05) c = [255, 244, 214]; else if (sd < 0.4) { var gl = (0.4 - sd) / 0.4 * 0.55; c = [c[0] + (255 - c[0]) * gl, c[1] + (236 - c[1]) * gl, c[2] + (200 - c[2]) * gl]; }
        }
        px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
      }
    }
    function finish() {
    g.putImageData(img, 0, 0);
    // 구름과 풍경 실루엣 (수평선 근처라 왜곡이 작다)
    var hy = H / 2, U = W / 360;
    function LX(l) { return (l + 180) * U; }
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (var q = 0; q < 7; q++) { var cl2 = -180 + hash(q, p.at) * 360, cy = hy - (30 + hash(p.at, q) * 110) * U / 2.4; g.beginPath(); g.ellipse(LX(cl2), cy, 40 * U, 9 * U, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(LX(cl2) + 22 * U, cy - 6 * U, 24 * U, 8 * U, 0, 0, 7); g.fill(); }
    function dup(fn) { g.save(); fn(0); g.restore(); g.save(); g.translate(W, 0); fn(0); g.restore(); g.save(); g.translate(-W, 0); fn(0); g.restore(); }
    (p.features || []).forEach(function (f) {
      dup(function () {
        var x0 = LX(f.lon);
        if (f.t === 'hill') { g.fillStyle = f.halla ? '#7D97A0' : '#8DA39A'; g.beginPath(); g.moveTo(x0 - f.w / 2 * U, hy); g.quadraticCurveTo(x0, hy - f.h * U, x0 + f.w / 2 * U, hy); g.fill(); }
        if (f.t === 'island') { g.fillStyle = '#5E7F7A'; g.beginPath(); g.moveTo(x0 - 9 * U, hy); g.quadraticCurveTo(x0 - 2 * U, hy - 5 * U, x0 + 1 * U, hy - 3.6 * U); g.quadraticCurveTo(x0 + 6 * U, hy - 3 * U, x0 + 9 * U, hy); g.fill(); }
        if (f.t === 'rock') { g.fillStyle = '#3B4446'; g.beginPath(); g.moveTo(x0 - 3 * U, hy + 1 * U); g.lineTo(x0 - 2.2 * U, hy - 9 * U); g.quadraticCurveTo(x0, hy - 13 * U, x0 + 1.6 * U, hy - 10 * U); g.lineTo(x0 + 2.8 * U, hy + 1 * U); g.fill(); g.fillStyle = '#4E7A52'; g.beginPath(); g.ellipse(x0 - .3 * U, hy - 12 * U, 2 * U, 1 * U, 0, 0, 7); g.fill(); }
        if (f.t === 'sanbang') { g.fillStyle = '#6E8A86'; g.beginPath(); g.moveTo(x0 - 26 * U, hy); g.bezierCurveTo(x0 - 18 * U, hy - 4 * U, x0 - 16 * U, hy - 30 * U, x0, hy - 30 * U); g.bezierCurveTo(x0 + 16 * U, hy - 30 * U, x0 + 18 * U, hy - 4 * U, x0 + 26 * U, hy); g.fill(); }
        if (f.t === 'songak') { var b = f.big ? 2 : 1; g.fillStyle = '#7F9A86'; g.beginPath(); g.moveTo(x0 - 30 * U * b, hy); g.quadraticCurveTo(x0 - 10 * U * b, hy - 11 * U * b, x0, hy - 10 * U * b); g.quadraticCurveTo(x0 + 12 * U * b, hy - 11 * U * b, x0 + 30 * U * b, hy); g.fill(); }
        if (f.t === 'pine') { g.fillStyle = '#3F6B4A'; for (var j = 0; j < 3; j++) { var tx = x0 + (j - 1) * 7 * U; g.beginPath(); g.moveTo(tx - 5 * U, hy - 6 * U); g.lineTo(tx, hy - 26 * U - j * 3 * U); g.lineTo(tx + 5 * U, hy - 6 * U); g.fill(); g.fillStyle = '#6B4E33'; g.fillRect(tx - .6 * U, hy - 7 * U, 1.2 * U, 9 * U); g.fillStyle = '#3F6B4A'; } }
        if (f.t === 'wall') { g.fillStyle = '#2F3436'; for (var k = -f.w / 2; k < f.w / 2; k += 2.2) { g.beginPath(); g.ellipse(x0 + k * U, hy + 2 * U + hash(k, 2) * U, 1.4 * U, 1.1 * U, 0, 0, 7); g.fill(); } }
        if (f.t === 'bench') { g.fillStyle = '#8A5B34'; g.fillRect(x0 - 5 * U, hy + 3 * U, 10 * U, 1.4 * U); g.fillRect(x0 - 4 * U, hy + 4 * U, .8 * U, 3 * U); g.fillRect(x0 + 3.2 * U, hy + 4 * U, .8 * U, 3 * U); g.fillStyle = '#E3EEEC'; g.fillRect(x0 - 6 * U, hy - 8 * U, 12 * U, 1.2 * U); g.fillRect(x0 - .5 * U, hy - 8 * U, 1 * U, 11 * U); }
        if (f.t === 'boat') { g.fillStyle = '#F7F5EE'; g.fillRect(x0 - 4 * U, hy + .5 * U, 8 * U, 1.6 * U); g.fillStyle = '#B3261E'; g.fillRect(x0 - 1 * U, hy - 2 * U, 2 * U, 2.6 * U); }
        if (f.t === 'beach') { g.fillStyle = '#E8D9B0'; g.fillRect(x0 - 40 * U, hy + 1 * U, 80 * U, 3 * U); }
        if (f.t === 'rocks') { g.fillStyle = '#2E3436'; for (var m = 0; m < 12; m++) { g.beginPath(); g.ellipse(x0 + (m - 6) * 5 * U, hy + 2 * U + hash(m, 9) * 2 * U, 2.4 * U, 1.2 * U, 0, 0, 7); g.fill(); } }
      });
    });
    }
    return { cv: cv, step: function (ms) { var t = performance.now(); while (y < H) { row(y); y++; if ((y & 7) === 0 && performance.now() - t > ms) break; } if (y < H) return false; finish(); return true; } };
  }

  // 지점마다 그림은 한 장(PW 크기)만 그리고, 썸네일·노면 견본·AR 배경은 그 그림에서 잘라 쓴다
  // 2의 거듭제곱 크기여야 휴대폰 WebGL1에서 360도 이음새(REPEAT)가 깨지지 않는다
  var PW = 2048;
  var jobs = {}, queue = [], pumping = false;
  function pkey(p, W) { return p.id + ':' + (W || PW); }
  function pano(p, rt, W) { // 바로 필요할 때 (남은 부분을 한 번에 마저 그림)
    W = W || PW; var key = pkey(p, W); if (cache[key]) return cache[key];
    var o = jobs[key], j = o ? o.job : panoJob(p, rt, W); while (!j.step(1e9)) {}
    cache[key] = j.cv; if (o) { delete jobs[key]; o.res(j.cv); } return j.cv;
  }
  function panoAsync(p, rt, first, W) { // 화면을 멈추지 않고 조금씩
    W = W || PW; var key = pkey(p, W); if (cache[key]) return Promise.resolve(cache[key]);
    var o = jobs[key];
    if (!o) { o = jobs[key] = { job: panoJob(p, rt, W) }; o.pr = new Promise(function (res) { o.res = res; }); queue.push(key); }
    if (first) { queue = queue.filter(function (k) { return k !== key; }); queue.unshift(key); }
    pump(); return o.pr;
  }
  function pump() {
    if (pumping) return; pumping = true;
    var mc = window.MessageChannel ? new MessageChannel() : null;
    function later() { if (mc) mc.port2.postMessage(0); else setTimeout(tick, 0); }
    function tick() {
      while (queue.length && !jobs[queue[0]]) queue.shift();
      if (!queue.length) { pumping = false; return; }
      var key = queue[0], o = jobs[key];
      if (o.job.step(7)) { cache[key] = o.job.cv; delete jobs[key]; queue.shift(); o.res(o.job.cv); }
      later();
    }
    if (mc) mc.port1.onmessage = tick;
    later();
  }

  /* ---------- WebGL 360° 화면 ---------- */
  var V = { yaw: 0, pitch: -0.12, fov: 75, mix: 0, gl: null, ok: false, tok: 0, anim: null };
  function initGL() {
    var cv = $('#pano'), gl = cv.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) { $('#flat').style.display = 'block'; return; }
    var vs = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
    var fs = 'precision highp float;varying vec2 v;uniform sampler2D t0,t1;uniform float mx,yaw,pitch,tf,asp;' +
      'void main(){vec3 d=normalize(vec3(v.x*tf*asp,v.y*tf,-1.));float cp=cos(pitch),sp=sin(pitch);' +
      'vec3 a=vec3(d.x,d.y*cp-d.z*sp,d.y*sp+d.z*cp);float cy=cos(yaw),sy=sin(yaw);' +
      'vec3 b=vec3(a.x*cy-a.z*sy,a.y,a.x*sy+a.z*cy);float lon=atan(b.x,-b.z);float lat=asin(clamp(b.y,-1.,1.));' +
      'vec2 uv=vec2(fract(.5+lon/6.2831853),.5-lat/3.1415927);gl_FragColor=mix(texture2D(t0,uv),texture2D(t1,uv),mx);}';
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { $('#flat').style.display = 'block'; return; }
    gl.useProgram(pr);
    var bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    V.u = {}; ['mx', 'yaw', 'pitch', 'tf', 'asp', 't0', 't1'].forEach(function (n) { V.u[n] = gl.getUniformLocation(pr, n); });
    gl.uniform1i(V.u.t0, 0); gl.uniform1i(V.u.t1, 1);
    V.tex = [gl.createTexture(), gl.createTexture()];
    V.tex.forEach(function (t) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
    V.gl = gl; V.ok = true;
  }
  function setTex(n, canvas) {
    // 그림 글자 변환(toDataURL)은 무거워서(0.05~0.1초) WebGL이 안 되는 기기에서만 한다
    if (!V.ok) { if (n === 0) $('#flat').style.backgroundImage = 'url(' + canvas.toDataURL('image/jpeg', .8) + ')'; return; }
    var gl = V.gl; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, V.tex[n]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  }
  function draw() {
    var cv = $('#pano'), r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (V.ok) {
      var gl = V.gl; gl.viewport(0, 0, w, h);
      gl.uniform1f(V.u.mx, V.mix); gl.uniform1f(V.u.yaw, V.yaw); gl.uniform1f(V.u.pitch, V.pitch);
      gl.uniform1f(V.u.tf, Math.tan(V.fov * RAD / 2)); gl.uniform1f(V.u.asp, w / h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      $('#flat').style.backgroundPosition = (-(V.yaw / (2 * Math.PI)) * r.height * 2 + r.width / 2 - r.height) + 'px 0';
    }
    placeHots(r);
    var deg = ((V.yaw / RAD) % 360 + 540) % 360 - 180;
    $('#w-dir').textContent = Math.abs(deg) < 30 ? '앞쪽' : Math.abs(deg) > 150 ? '뒤쪽' : deg > 0 ? '오른쪽 ' + Math.round(deg) + '°' : '왼쪽 ' + Math.round(-deg) + '°';
  }
  function project(yawD, pitchD, r) {
    var y = yawD * RAD, p = pitchD * RAD, x = Math.cos(p) * Math.sin(y), yy = Math.sin(p), z = -Math.cos(p) * Math.cos(y);
    var cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    var cp = Math.cos(V.pitch), sp = Math.sin(V.pitch), y2 = yy * cp + z1 * sp, z2 = -yy * sp + z1 * cp;
    if (z2 > -0.05) return null;
    var tf = Math.tan(V.fov * RAD / 2), sx = x1 / -z2 / (tf * r.width / r.height), syy = y2 / -z2 / tf;
    if (Math.abs(sx) > 1.1 || Math.abs(syy) > 1.1) return null;
    return { x: (sx + 1) / 2 * r.width, y: (1 - syy) / 2 * r.height };
  }
  var hotEls = [];
  function placeHots(r) {
    hotEls.forEach(function (h) {
      var q = project(h.yaw, h.pitch, r);
      if (!q) { h.el.style.display = 'none'; return; }
      h.el.style.display = 'flex'; h.el.style.transform = 'translate(' + Math.round(q.x) + 'px,' + Math.round(q.y) + 'px) translate(-50%,-50%)';
    });
  }
  var dirty = true, raf = 0;
  function loop() { raf = requestAnimationFrame(loop); if (dirty || gyro.on) { gyroApply(); draw(); dirty = false; } }
  function kick() { dirty = true; }

  // 끌기, 확대, 키보드
  (function () {
    var cv = $('#pano'), drag = null, pinch = null;
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, yaw: V.yaw, pitch: V.pitch }; stopPlay(); });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return; var r = cv.getBoundingClientRect(), k = (V.fov * RAD) / r.height;
      V.yaw = drag.yaw - (e.clientX - drag.x) * k; V.pitch = Math.max(-1.3, Math.min(1.3, drag.pitch + (e.clientY - drag.y) * k)); kick();
    });
    cv.addEventListener('pointerup', function () { drag = null; });
    cv.addEventListener('pointercancel', function () { drag = null; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); V.fov = Math.max(40, Math.min(100, V.fov + e.deltaY * 0.04)); kick(); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var s = 10 * RAD;
      if (e.key === 'ArrowLeft') V.yaw -= s; else if (e.key === 'ArrowRight') V.yaw += s;
      else if (e.key === 'ArrowUp') V.pitch = Math.min(1.3, V.pitch + s); else if (e.key === 'ArrowDown') V.pitch = Math.max(-1.3, V.pitch - s);
      else if (e.key === '+' || e.key === '=') V.fov = Math.max(40, V.fov - 5); else if (e.key === '-') V.fov = Math.min(100, V.fov + 5); else return;
      e.preventDefault(); kick();
    });
    window.addEventListener('resize', kick);
  })();
  $('#b-front').onclick = function () { V.yaw = 0; V.pitch = -0.12; V.fov = 75; kick(); };

  // 휴대폰 돌려 보기 (자이로)
  var gyro = { on: false, a0: null, yaw0: 0 };
  function onOri(e) { gyro.alpha = e.alpha; gyro.beta = e.beta; }
  function gyroApply() {
    if (!gyro.on || gyro.alpha == null) return;
    if (gyro.a0 == null) { gyro.a0 = gyro.alpha; gyro.yaw0 = V.yaw; }
    V.yaw = gyro.yaw0 - (gyro.alpha - gyro.a0) * RAD; V.pitch = Math.max(-1.3, Math.min(1.3, ((gyro.beta || 90) - 90) * RAD));
  }
  $('#b-gyro').onclick = function () {
    var b = this;
    if (gyro.on) { gyro.on = false; b.setAttribute('aria-pressed', 'false'); window.removeEventListener('deviceorientation', onOri); return; }
    function go() { gyro.on = true; gyro.a0 = null; b.setAttribute('aria-pressed', 'true'); window.addEventListener('deviceorientation', onOri); setTimeout(function () { if (gyro.alpha == null) { live('이 기기에서는 기울기 센서를 쓸 수 없어요. 끌어서 둘러봐 주세요.'); gyro.on = false; b.setAttribute('aria-pressed', 'false'); } }, 1500); }
    if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(function (s) { if (s === 'granted') go(); }).catch(function () {}); else go();
  };

  /* ---------- 동선·지점 ---------- */
  var R = null, idx = 0, playing = false, timer = 0;
  function setPoint(i, how) {
    i = Math.max(0, Math.min(R.points.length - 1, i));
    var prev = idx; idx = i; var p = R.points[i];
    // 그림이 준비되면 바꾼다 (준비 전엔 '불러오는 중' 표시, 그 사이에도 화면은 멈추지 않는다)
    var tok = ++V.tok, fov0 = V.anim ? V.anim.fov0 : V.fov;
    function show(cv) {
      if (tok !== V.tok) return; $('#w-load').hidden = true;
      if (how === 'move' && V.ok && !reduce) {
        setTex(1, cv); var t0 = performance.now(), dur = 1100, dirYaw = 0; V.anim = { fov0: fov0 };
        (function step(t) {
          if (tok !== V.tok) return;
          var k = Math.min(1, (t - t0) / dur), e = k * k * (3 - 2 * k); V.mix = e; V.fov = fov0 - Math.sin(e * Math.PI) * 18; if (k < 0.5) V.yaw += (dirYaw - V.yaw) * 0.12; kick();
          if (k < 1) requestAnimationFrame(step); else { setTex(0, cv); V.mix = 0; V.fov = fov0; V.anim = null; kick(); }
        })(t0);
      } else { setTex(0, cv); V.mix = 0; V.fov = fov0; V.anim = null; kick(); }
      // 다음 지점들을 미리 그려 둔다 (재생할 때 기다리지 않게)
      R.points.slice(i + 1).concat(R.points.slice(0, i)).forEach(function (q) { panoAsync(q, R); });
    }
    if (cache[pkey(p)]) show(cache[pkey(p)]); else { $('#w-load').hidden = false; panoAsync(p, R, true).then(show); }
    // 핫스팟: 바닥 노면 표시 + 지점별 표시
    var box = $('#hots'); box.innerHTML = ''; hotEls = [];
    var j = judge(p);
    var all = [{ yaw: 0, pitch: -32, icon: D.surfaces[p.surface].icon, label: D.surfaces[p.surface].label + ' · ' + p.slope + '% ' + (p.dir === '평지' ? '' : p.dir), surf: true }].concat(p.hot);
    all.forEach(function (h) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'hot' + (h.surf ? ' surf' : '');
      b.innerHTML = '<i aria-hidden="true">' + esc(h.icon) + '</i>' + esc(h.label);
      b.onclick = function () { V.yaw = h.yaw * RAD; V.pitch = Math.max(-0.6, h.pitch * RAD); kick(); if (h.surf) $('#h-info').scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); };
      box.appendChild(b); hotEls.push({ el: b, yaw: h.yaw, pitch: h.pitch });
    });
    paintInfo(p, j); paintTrack(); paintDocent(p);
    $('#w-pname').textContent = (i + 1) + '. ' + p.name;
    $('#w-pmeta').textContent = p.at + 'm · ' + D.surfaces[p.surface].label + ' · ' + j.text;
    $('#b-prev').disabled = i === 0; $('#b-next').disabled = i === R.points.length - 1;
    live((i + 1) + '번 지점 ' + p.name + '. ' + D.surfaces[p.surface].label + ', 기울기 ' + p.slope + '퍼센트. ' + j.text);
    // (미리 그리기는 위 show()에서 한다)
    if (docent.auto && how !== 'init') say(); else if (playing) schedule(6500);
  }
  function paintInfo(p, j) {
    var S = D.surfaces[p.surface];
    // 노면 견본: 이 지점 그림에서 발 앞 바닥을 잘라 쓴다 (그림이 아직이면 다 그린 뒤에)
    $('#i-swatch').style.background = 'var(--tint)';
    panoAsync(p, R).then(function (m) { if (R.points[idx] !== p) return; var k = m.width / 512, sc = document.createElement('canvas'); sc.width = 58; sc.height = 58;
      sc.getContext('2d').drawImage(m, (256 - 6) * k, (256 - 60) * k, 12 * k, 12 * k, 0, 0, 58, 58); $('#i-swatch').style.background = 'url(' + sc.toDataURL() + ') center/cover'; });
    $('#i-surf').textContent = S.label; $('#i-surfnote').textContent = S.note;
    $('#i-mark').style.left = Math.min(100, p.slope / 11.1 * 100) + '%';
    $('#i-slope').textContent = p.slope + '% ' + (p.dir === '평지' ? '평지' : p.dir) + (p.slope ? ' (1/' + Math.round(100 / p.slope) + ')' : '');
    $('#i-stairs').textContent = p.stairs; $('#i-width').textContent = p.width + 'm'; $('#i-at').textContent = p.at + 'm';
    var v = $('#i-verdict'); v.className = 'verdict v-' + j.v;
    v.innerHTML = '<i aria-hidden="true">' + j.icon + '</i><span>' + esc(PROFILES[prof].label) + ': ' + esc(j.text) + (j.why.length ? ' <span class="small">(' + esc(j.why.join(', ')) + ')</span>' : '') + '</span>';
  }
  function paintTrack() {
    var tr = $('#track'); [].slice.call(tr.querySelectorAll('button')).forEach(function (b) { b.remove(); });
    var n = R.points.length;
    R.points.forEach(function (p, i) {
      var j = judge(p), b = document.createElement('button'); b.type = 'button';
      b.style.left = (n === 1 ? 50 : i / (n - 1) * 100) + '%';
      b.setAttribute('aria-label', (i + 1) + '번 지점 ' + p.name + ', ' + j.text);
      if (i === idx) b.setAttribute('aria-current', 'step');
      var col = j.v === 'good' ? 'var(--good)' : j.v === 'care' ? 'var(--warn)' : 'var(--bad)';
      b.innerHTML = '<span class="dot" style="background:' + col + '">' + j.icon + '</span><span class="lab">' + esc(p.name.length > 7 ? p.name.slice(0, 7) + '…' : p.name) + '</span>';
      b.onclick = function () { stopPlay(); setPoint(i, 'move'); };
      tr.appendChild(b);
    });
    $('#tfill').style.width = (n === 1 ? 0 : idx / (n - 1) * 100) + '%';
  }
  function paintList() {
    $('#w-list').innerHTML = R.points.map(function (p) {
      var j = judge(p); return '<li><b>' + esc(p.name) + '</b> (' + p.at + 'm) · ' + esc(D.surfaces[p.surface].label) + ', 기울기 ' + p.slope + '% ' + esc(p.dir) + ', 턱·계단 ' + esc(p.stairs) + ', 폭 ' + p.width + 'm · <b>' + esc(j.text) + '</b><br><span class="small">' + esc(p.easy) + '</span></li>';
    }).join('');
  }
  function schedule(ms) { clearTimeout(timer); if (!playing) return; timer = setTimeout(function () { if (!playing) return; if (idx < R.points.length - 1) setPoint(idx + 1, 'move'); else stopPlay(); }, ms); }
  function stopPlay() { if (!playing) return; playing = false; clearTimeout(timer); $('#b-play').textContent = '▶ 재생'; $('#b-play').setAttribute('aria-pressed', 'false'); }
  $('#b-play').onclick = function () {
    if (playing) { stopPlay(); hush(); return; }
    playing = true; this.textContent = '❚❚ 멈춤'; this.setAttribute('aria-pressed', 'true');
    if (idx === R.points.length - 1) setPoint(0, 'move'); else if (docent.auto) say(); else schedule(2500);
  };
  $('#b-prev').onclick = function () { stopPlay(); setPoint(idx - 1, 'move'); };
  $('#b-next').onclick = function () { stopPlay(); setPoint(idx + 1, 'move'); };

  /* ---------- 버추얼 휴먼 도슨트 ---------- */
  var docent = { easy: false, rate: 1, auto: true, sign: false };
  // 음성: 브라우저 음성 합성(Web Speech). 크롬·엣지에서 소리가 안 나던 원인들을 피한다
  //  - 멈추자마자 바로 말하면 새 말이 버려짐 → 말하는 중일 때만 멈추고 잠깐 뒤에 말한다
  //  - 긴 글은 중간에 끊김 → 문장 단위로 나눠 차례로 말한다
  //  - 말하는 도중 객체가 사라져 멈춤 → 지금 말하는 것을 잡아 둔다
  //  - 일시정지에 걸려 조용함 → 말하기 전 resume(), 2.5초 안에 시작 안 하면 한 번 더 깨우고, 그래도 안 되면 자막으로
  var synth = window.speechSynthesis, voice = null, SP = { gen: 0, u: null, ok: false };
  function pickVoice() {
    if (!synth) return; var vs = synth.getVoices().filter(function (v) { return /^ko/i.test(v.lang); });
    voice = vs.filter(function (v) { return /Natural|Online|Google/i.test(v.name); })[0] || vs[0] || null;
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice); else synth.onvoiceschanged = pickVoice; }
  function script(p) { return docent.easy ? p.easy : p.docent; }
  function paintDocent(p) {
    $('#d-cap').textContent = script(p);
    $('#d-qa').innerHTML = '';
    p.qa.concat([{ q: '화장실·주차 위치', a: '현장 AR 화면에서 지금 있는 곳 기준으로 방향과 거리를 볼 수 있어요.', ar: true }]).forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = x.q;
      b.onclick = function () { if (x.ar) { location.hash = '#ar/' + R.id + '/' + idx; return; } stopPlay(); say(x.a, x.q); };
      $('#d-qa').appendChild(b);
    });
  }
  function vnote(t) { $('#d-vnote').textContent = t; }
  function hush() { SP.gen++; SP.u = null; if (synth && (synth.speaking || synth.pending)) synth.cancel(); $('#avatar').classList.remove('talk'); clearTimeout(docent.t); }
  function parts(text) { return (text.match(/[^.!?。]+[.!?。]*\s*/g) || [text]).map(function (s) { return s.trim(); }).filter(Boolean); }
  function say(text, q) {
    hush(); var p = R.points[idx]; text = text || script(p);
    var g = SP.gen, cap = $('#d-cap'), head = q ? '<b>' + esc(q) + '</b><br>' : '';
    cap.innerHTML = head + esc(text);
    var av = $('#avatar'); av.classList.add('talk');
    var done = function () { if (g !== SP.gen) return; av.classList.remove('talk'); if (/^🔊/.test($('#d-vnote').textContent)) vnote(''); if (playing && !q) schedule(1200); };
    var capOnly = function (why) { if (g !== SP.gen) return; SP.gen++; g = SP.gen; SP.u = null; if (synth) synth.cancel(); vnote(why); docent.t = setTimeout(done, text.length * 70 / docent.rate); };
    if (!synth || !window.SpeechSynthesisUtterance) return capOnly('이 브라우저는 음성 합성을 지원하지 않아 자막으로 안내해요.');
    if (!voice) pickVoice();
    var list = parts(text), off = 0;
    function mark(a) { var b = text.indexOf(' ', a + 1); if (b < 0) b = text.length; cap.innerHTML = head + esc(text.slice(0, a)) + '<mark>' + esc(text.slice(a, b)) + '</mark>' + esc(text.slice(b)); }
    function next(i) {
      if (g !== SP.gen) return; if (i >= list.length) { done(); return; }
      var part = list[i], base = text.indexOf(part, off); if (base < 0) base = off; off = base + part.length;
      var u = new SpeechSynthesisUtterance(part), started = false, fin = false; SP.u = u;
      function go() { if (fin || g !== SP.gen) return; fin = true; next(i + 1); }
      u.lang = 'ko-KR'; if (voice) u.voice = voice; u.rate = docent.rate; u.volume = 1; u.pitch = 1.05;
      u.onstart = function () { started = true; SP.ok = true; mark(base); vnote('🔊 ' + (voice ? voice.name.replace(/^Microsoft\s*/, '').replace(/\s*-.*$/, '') : '한국어 음성') + ' 목소리로 읽는 중'); };
      u.onboundary = function (e) { if (g === SP.gen && (!e.name || e.name === 'word')) mark(base + e.charIndex); };
      u.onend = function () { if (g !== SP.gen) return; if (!started && !SP.ok) return capOnly(voice ? '소리가 나지 않아 자막으로 안내해요. 기기 소리(음소거)를 확인하고 ▶ 듣기를 다시 눌러 주세요.' : '이 기기에 한국어 음성이 없어 자막으로 안내해요. Windows 설정 → 시간 및 언어 → 음성에서 한국어 음성을 추가하면 들려요.'); go(); };
      u.onerror = function (e) { if (g !== SP.gen || e.error === 'interrupted' || e.error === 'canceled') return; capOnly(e.error === 'not-allowed' ? '▶ 듣기를 한 번 눌러 주면 소리로 안내해요.' : '소리가 나지 않아 자막으로 안내해요. (' + e.error + ')'); };
      synth.resume(); synth.speak(u);
      setTimeout(function () { if (started && !fin && SP.u === u) { synth.cancel(); go(); } }, 3500 + part.length * 230 / docent.rate); // 끝 신호가 안 와 멈춘 경우 다음 문장으로
      setTimeout(function () { if (g === SP.gen && SP.u === u && !started) { synth.resume(); setTimeout(function () { if (g === SP.gen && SP.u === u && !started) capOnly('소리가 시작되지 않아 자막으로 안내해요. 기기 소리를 확인하고 ▶ 듣기를 다시 눌러 주세요.'); }, 2000); } }, 2500);
    }
    vnote('');
    // 멈추자마자 말하면 버려지는 문제: 잠깐 기다렸다가 말한다
    setTimeout(function () { next(0); }, 90);
  }
  $('#d-say').onclick = function () { say(); };
  $('#d-easy').onclick = function () { docent.easy = !docent.easy; this.setAttribute('aria-pressed', docent.easy); hush(); paintDocent(R.points[idx]); };
  $('#d-sign').onclick = function () { docent.sign = !docent.sign; this.setAttribute('aria-pressed', docent.sign); $('#d-signbox').classList.toggle('on', docent.sign); };
  $('#d-auto').onclick = function () { docent.auto = !docent.auto; this.setAttribute('aria-pressed', docent.auto); };
  $('#d-rate').onclick = function () { var r = [0.8, 1, 1.2], i = (r.indexOf(docent.rate) + 1) % 3; docent.rate = r[i]; this.textContent = '빠르기 ' + r[i].toFixed(1); this.setAttribute('aria-label', '말 빠르기 ' + ['천천히', '보통', '빠르게'][i]); };

  /* ---------- 홈 ---------- */
  function paintHome() {
    var box = $('#routes'); box.innerHTML = '';
    var pf = document.getElementById('prof-home');
    D.routes.forEach(function (r) {
      var sm = summary(r), el = document.createElement('article'); el.className = 'rcard';
      var kinds = {}; r.points.forEach(function (p) { kinds[D.surfaces[p.surface].label] = 1; });
      el.innerHTML = '<div class="thumb"><span class="tag ' + (r.status === '출처 있음' ? 'ink' : 'peach') + '">' + esc(r.status === '출처 있음' ? '휠체어 구간 출처 있음' : '확인 필요 · 후보') + '</span></div>' +
        '<div class="body"><h3>' + esc(r.name) + '</h3><p class="meta">' + esc(r.course) + ' · ' + esc(r.from) + ' → ' + esc(r.to) + ' · ' + r.km + 'km · 지점 ' + r.points.length + '곳</p>' +
        '<p class="sub" style="font-size:15px">' + esc(r.summary) + '</p>' +
        '<div class="surf">' + Object.keys(kinds).map(function (k) { return '<span class="tag">' + esc(k) + '</span>'; }).join('') + '</div>' +
        '<p class="small"><b style="color:var(--ink)">' + esc(PROFILES[prof].label) + '</b> 기준 · 가장 가파른 곳 ' + sm.max + '% · 주의 ' + sm.care + '곳 · 어려움 ' + sm.bad + '곳</p>' +
        '<div class="acts"><a class="btn fill" href="#walk/' + r.id + '">360° 미리 걷기</a><a class="btn" href="#ar/' + r.id + '/0">현장 AR</a></div></div>';
      box.appendChild(el);
      var c = document.createElement('canvas'); c.width = 512; c.height = 300; c.setAttribute('aria-hidden', 'true'); el.querySelector('.thumb').prepend(c);
      panoAsync(r.points[0], r).then(function (th) { var k = th.width / 1024; c.getContext('2d').drawImage(th, 256 * k, 106 * k, 512 * k, 300 * k, 0, 0, 512, 300); });
    });
  }
  // 이동 방식 고르기 (홈 상단)
  (function () {
    var h = document.createElement('div'); h.className = 'card'; h.style.marginBottom = '14px';
    h.innerHTML = '<h3 id="prof-h">나는 이렇게 다녀요</h3><p class="small">고르면 기울기·노면 판단이 내 이동 방식에 맞게 바뀌어요.</p><div class="chips" id="prof-home" role="group" aria-labelledby="prof-h"></div>';
    $('#routes').before(h);
    Object.keys(PROFILES).forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = PROFILES[k].label; b.setAttribute('aria-pressed', k === prof);
      b.onclick = function () { prof = k; localStorage.setItem('v2-prof', k); [].forEach.call($('#prof-home').children, function (x) { x.setAttribute('aria-pressed', x === b); }); paintHome(); };
      $('#prof-home').appendChild(b);
    });
  })();

  /* ---------- 현장 AR ---------- */
  var A = { r: null, here: null, real: false, head: 0, compass: false, cat: 'all', rad: 1000, stream: null, watch: null };
  function dist(a, b) { var R6 = 6371000, dl = (b[0] - a[0]) * RAD, dn = (b[1] - a[1]) * RAD, x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dn / 2) * Math.sin(dn / 2); return 2 * R6 * Math.asin(Math.sqrt(x)); }
  function bearing(a, b) { var f1 = a[0] * RAD, f2 = b[0] * RAD, dn = (b[1] - a[1]) * RAD; var y = Math.sin(dn) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dn); return (Math.atan2(y, x) / RAD + 360) % 360; }
  function side(rel) { var a = Math.abs(rel); return a < 20 ? '바로 앞' : a > 150 ? '뒤쪽' : (rel > 0 ? '오른쪽' : '왼쪽') + (a < 70 ? ' 앞' : a > 110 ? ' 뒤' : ''); }
  function fmt(m) { return m < 1000 ? '약 ' + Math.round(m / 10) * 10 + 'm' : '약 ' + (m / 1000).toFixed(1) + 'km'; }
  function arItems() {
    return A.r.places.map(function (pl) {
      var d = dist(A.here, pl.g), b = bearing(A.here, pl.g), rel = ((b - A.head) % 360 + 540) % 360 - 180;
      return { pl: pl, d: d, b: b, rel: rel, info: D.places[pl.cat] };
    }).filter(function (x) { return x.d <= A.rad && (A.cat === 'all' || A.cat === x.info.kind || A.cat === x.pl.cat); }).sort(function (a, b) { return a.d - b.d; });
  }
  // 카메라를 켜기 전: 이 지점의 360° 풍경을 보는 방향(나침반)에 맞춰 잘라 배경으로 그린다
  // 360° 그림의 가운데(0°)는 다음 지점 쪽(걷는 방향). 보는 방향과의 차이만큼 돌려서 자른다
  function fwdOf(r, pt) { var i = r.points.indexOf(pt), a = r.points[i], b = r.points[i + 1]; return b ? bearing(a.g, b.g) : bearing(r.points[i - 1].g, a.g); }
  function paintARbg(W, H) {
    var cv = $('#a-bg'); if (!cv || A.stream) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var src = cache[pkey(A.pt)]; if (!src) { var pt = A.pt; panoAsync(pt, A.r, true).then(function () { if (A.pt === pt && $('#walkar').classList.contains('on')) paintAR(); }); return; }
    var SW = src.width, SH = src.height, g = cv.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    var rel = ((A.head - fwdOf(A.r, A.pt)) % 360 + 540) % 360 - 180;
    var cw = SW * 60 / 360, ch = cw * H / W; // 가로 60°, 세로는 화면 비율대로 (지평선이 가운데)
    var sx = SW / 2 + rel / 360 * SW - cw / 2, sy = SH / 2 - ch / 2;
    g.clearRect(0, 0, cv.width, cv.height);
    for (var k = -1; k <= 1; k++) { var x0 = sx + k * SW; if (x0 + cw <= 0 || x0 >= SW) continue;
      var a = Math.max(0, x0), b = Math.min(SW, x0 + cw); g.drawImage(src, a, sy, b - a, ch, (a - x0) / cw * cv.width, 0, (b - a) / cw * cv.width, cv.height); }
  }
  function paintAR() {
    var items = arItems(), st = $('#arstage'), W = st.clientWidth, H = st.clientHeight, FOV = window.OLLE_AR_FOV ? OLLE_AR_FOV() : 60;
    // 화면이 아직 안 보이면 폭이 0이라 표시가 왼쪽에 몰린다 → 보인 다음에 그린다
    if (!W) { $('#a-labels').innerHTML = ''; if (/^#ar\//.test(location.hash)) requestAnimationFrame(paintAR); return; }
    var lab = $('#a-labels'); lab.innerHTML = '';
    var nm = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(A.head / 45) % 8];
    $('#a-dir').textContent = nm + ' ' + Math.round(A.head) + '°' + (A.compass ? ' · 나침반' : '');
    $('#a-where').textContent = A.real ? '내 실제 위치' : '예시 위치: ' + A.r.name + ' ' + (A.pt ? A.pt.name : '');
    // 겹치지 않게: 가까운 것부터 줄(위→아래)에 놓고, 같은 줄에 가까이 있으면 다음 줄로. 줄 높이는 실제 크기로 잰다
    var LW = Math.min(170, W * 0.46), rows = [[], [], []], placed = [];
    items.forEach(function (x) {
      if (Math.abs(x.rel) > FOV / 2 + 5) return;
      var cx = Math.max(LW / 2 + 6, Math.min(W - LW / 2 - 6, W * (0.5 + x.rel / FOV))), row = -1;
      for (var q = 0; q < rows.length; q++) { if (rows[q].every(function (o) { return Math.abs(o - cx) > LW + 6; })) { row = q; break; } }
      if (row < 0) return; rows[row].push(cx);
      var el = document.createElement('div'); el.className = 'alab' + (x.info.kind === '상권' ? ' shop' : '');
      el.style.left = cx + 'px'; el.style.width = LW + 'px'; el.style.maxWidth = 'none';
      el.innerHTML = '<b>' + esc(x.info.icon + ' ' + x.pl.name) + '</b><span class="d">' + fmt(x.d) + '</span> · ' + esc(side(x.rel));
      el.className += x.d < 200 ? ' near' : x.d > 600 ? ' far' : '';
      lab.appendChild(el); placed.push({ el: el, row: row, pin: true });
    });
    var rh = 0; placed.forEach(function (o) { rh = Math.max(rh, o.el.offsetHeight); });
    var hd = document.querySelector('.archead'), top0 = hd ? hd.offsetHeight + 22 : 56;
    if (!placed.length && items.length) {
      var n0 = items[0], el0 = document.createElement('div'); el0.className = 'alab';
      el0.style.left = '50%'; el0.style.width = LW + 'px'; el0.style.maxWidth = 'none';
      el0.innerHTML = '<b>이쪽에는 없어요</b>가장 가까운 ' + esc(n0.info.label) + ': <span class="d">' + esc(side(n0.rel)) + ' ' + fmt(n0.d) + '</span>';
      lab.appendChild(el0); placed.push({ el: el0, row: 0 });
    }
    placed.forEach(function (o) { o.el.style.transform = 'translate(-50%,0)'; o.el.style.top = (top0 + o.row * (rh + 14)) + 'px'; });
    // 라벨에서 지평선(그 장소가 있는 땅)까지 기둥을 내려 '저기'라는 느낌을 준다
    var horizon = H * 0.5;
    placed.forEach(function (o) {
      if (!o.pin) return; var bottom = o.el.offsetTop + o.el.offsetHeight + 8, len = horizon - bottom;
      if (len > 12) { var pn = document.createElement('i'); pn.className = 'pin'; pn.style.height = len + 'px'; pn.style.top = 'calc(100% + 8px)'; pn.setAttribute('aria-hidden', 'true'); o.el.appendChild(pn); }
    });
    paintARbg(W, H);
    $('#a-list').innerHTML = items.length ? items.map(function (x) {
      return '<li><span class="arrow" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" style="transform:rotate(' + Math.round(x.rel) + 'deg)"><path d="M12 3 L19 19 L12 15 L5 19 Z" fill="#0E3B43"/></svg></span>' +
        '<div><b>' + esc(x.info.icon + ' ' + x.pl.name) + '</b><span>' + esc(x.info.label) + ' · ' + esc(side(x.rel)) + (x.pl.src ? ' · ' + esc(x.pl.src) : '') + '</span></div><span class="dist">' + fmt(x.d) + '</span></li>';
    }).join('') : '<li><div></div><div><b>이 거리 안에는 없어요</b><span>찾는 거리를 넓혀 보세요.</span></div><span></span></li>';
  }
  function arCats() {
    var cats = [['all', '전체'], ['공공', '공공시설'], ['상권', '상권'], ['toilet', '🚻 화장실'], ['parking', '🅿 주차'], ['rental', '♿ 휠체어 대여']];
    $('#a-cats').innerHTML = ''; cats.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c[1]; b.setAttribute('aria-pressed', A.cat === c[0]); b.onclick = function () { A.cat = c[0]; arCats(); paintAR(); }; $('#a-cats').appendChild(b); });
    var rads = [[300, '300m 안'], [1000, '1km 안'], [5000, '5km 안']];
    $('#a-rad').innerHTML = ''; rads.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c[1]; b.setAttribute('aria-pressed', A.rad === c[0]); b.onclick = function () { A.rad = c[0]; arCats(); paintAR(); }; $('#a-rad').appendChild(b); });
  }
  function onCompass(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) h = (360 - e.alpha) % 360;
    if (h == null) return;
    A.compass = true; A.head = h; $('#a-head').value = Math.round(h); paintAR();
  }
  $('#a-head').oninput = function () { A.head = +this.value; if (RV.on && RV.ready) RV.rv.setViewpoint({ pan: A.head, tilt: 0, zoom: RV.zoom }); paintAR(); };

  /* ---------- 카카오 로드뷰: 실제 거리 사진 ----------
   * walk/config.js의 공개용 JavaScript 키가 있을 때만 버튼이 보인다.
   * 지점에서 가장 가까운 로드뷰 사진(120m 안)을 보는 방향대로 띄우고, 사진을 끌면 시설 표시도 같이 돈다.
   * 사진의 화각은 RV.fov(가로, 도)로 맞춘다. 카카오가 화각 값을 알려 주지 않아 실제로 보며 맞춘 값이다. */
  var RV = { on: false, ready: false, rv: null, cl: null, sdk: null, zoom: 0, fov: 90 };
  window.OLLE_AR_FOV = function () { return RV.on && RV.ready ? RV.fov : 60; };
  function kakaoKey() { return String(window.OLLE_KAKAO_JS_KEY || '').trim(); }
  function loadKakao() {
    if (RV.sdk) return RV.sdk;
    RV.sdk = new Promise(function (ok, no) {
      if (window.kakao && kakao.maps && kakao.maps.Roadview) return ok();
      var s = document.createElement('script');
      s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + encodeURIComponent(kakaoKey()) + '&autoload=false';
      s.onload = function () { if (window.kakao && kakao.maps) kakao.maps.load(ok); else no(); };
      s.onerror = function () { no(); };
      setTimeout(no, 9000); // 키가 틀리거나 주소가 등록 안 되면 응답 없이 멈추기도 해서 9초 뒤 포기
      document.head.appendChild(s);
    }).catch(function (e) { RV.sdk = null; throw e; });
    return RV.sdk;
  }
  function rvOff(msg) {
    RV.on = false; RV.ready = false; $('#a-rv').hidden = true; $('#arstage').classList.remove('rvon');
    var b = $('#a-rvbtn'); b.setAttribute('aria-pressed', 'false'); b.textContent = '🛣 실제 거리 사진 (로드뷰)';
    var src = $('#a-rvsrc'); if (src) src.remove();
    if (msg) $('#a-note').textContent = msg;
    if (A.r) paintAR();
  }
  function rvShow() {
    var box = $('#a-rv'), st = $('#arstage'), here = A.here, b = $('#a-rvbtn');
    b.setAttribute('aria-pressed', 'true'); b.textContent = '예시 풍경으로'; $('#a-note').textContent = '거리 사진을 불러오고 있어요…';
    loadKakao().then(function () {
      if (!RV.on) return;
      if (!RV.rv) {
        box.hidden = false;
        RV.rv = new kakao.maps.Roadview(box); RV.cl = new kakao.maps.RoadviewClient();
        kakao.maps.event.addListener(RV.rv, 'init', function () { RV.ready = true; RV.rv.setViewpoint({ pan: A.head, tilt: 0, zoom: RV.zoom }); paintAR(); });
        kakao.maps.event.addListener(RV.rv, 'viewpoint_changed', function () {
          if (!RV.on || !RV.ready) return; var v = RV.rv.getViewpoint(), h = ((v.pan % 360) + 360) % 360;
          if (Math.abs(h - A.head) < 0.5) return; A.head = h; $('#a-head').value = Math.round(h); paintAR();
        });
      }
      RV.cl.getNearestPanoId(new kakao.maps.LatLng(here[0], here[1]), 120, function (id) {
        if (!RV.on) return;
        if (!id) return rvOff('이 지점 120m 안에는 로드뷰 거리 사진이 없어요. 예시 풍경으로 보여 줄게요.');
        box.hidden = false; st.classList.add('rvon'); RV.ready = false;
        RV.rv.setPanoId(id, new kakao.maps.LatLng(here[0], here[1])); RV.rv.relayout();
        if (!$('#a-rvsrc')) { var s = document.createElement('span'); s.className = 'rvsrc'; s.id = 'a-rvsrc'; s.textContent = '사진: 카카오 로드뷰'; st.appendChild(s); }
        $('#a-note').textContent = '카카오 로드뷰의 실제 거리 사진이에요. 끌어서 둘러보면 시설 표시도 같이 돌아요. 찍은 때와 지금은 다를 수 있어요.';
      });
    }, function () { rvOff('카카오 지도를 불러오지 못했어요. 키와 등록한 사이트 주소를 확인해 주세요. 예시 풍경으로 보여 줄게요.'); });
  }
  (function () {
    var b = $('#a-rvbtn'); if (!kakaoKey()) return; b.hidden = false;
    b.onclick = function () { if (RV.on) { rvOff('예시 풍경으로 돌아왔어요.'); return; } if (A.stream) stopCam(); RV.on = true; rvShow(); };
  })();
  $('#a-cam').onclick = function () {
    var b = this;
    if (A.stream) { stopCam(); return; }
    if (RV.on) rvOff();
    var startOri = function () { window.addEventListener('deviceorientationabsolute', onCompass); window.addEventListener('deviceorientation', onCompass); };
    if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(function (s) { if (s === 'granted') startOri(); }).catch(function () {}); else startOri();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#a-note').textContent = '이 기기에서는 카메라를 쓸 수 없어요. 예시 배경 위에 방향과 거리를 보여 줘요.'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
      A.stream = s; $('#a-video').srcObject = s; $('#arstage').classList.add('cam'); b.textContent = '카메라 끄기';
      $('#a-note').textContent = '휴대폰을 들고 천천히 돌려 보세요. 들기 힘들면 아래 목록으로 봐도 같아요.';
    }).catch(function () { $('#a-note').textContent = '카메라를 켜지 못했어요 (권한 거절 또는 카메라 없음). 예시 배경과 목록으로 볼 수 있어요.'; });
  };
  function stopCam() {
    if (A.stream) { A.stream.getTracks().forEach(function (t) { t.stop(); }); A.stream = null; }
    var st = $('#arstage'); if (st && st.classList.contains('cam')) { st.classList.remove('cam'); if (A.r) setTimeout(paintAR, 0); }
    $('#a-video').srcObject = null; $('#a-cam').textContent = '📷 카메라 켜기';
    window.removeEventListener('deviceorientationabsolute', onCompass); window.removeEventListener('deviceorientation', onCompass);
  }
  $('#a-gps').onclick = function () {
    var b = this;
    if (A.real) { A.real = false; b.setAttribute('aria-pressed', 'false'); if (A.watch != null) navigator.geolocation.clearWatch(A.watch); A.here = A.pt.g; paintAR(); return; }
    if (!navigator.geolocation) { live('이 기기에서는 위치를 쓸 수 없어요.'); return; }
    A.watch = navigator.geolocation.watchPosition(function (pos) {
      var me = [pos.coords.latitude, pos.coords.longitude];
      if (dist(me, A.pt.g) > 30000) { $('#a-note').textContent = '지금 위치가 이 동선에서 30km 넘게 떨어져 있어요. 예시 위치로 보여 줄게요.'; navigator.geolocation.clearWatch(A.watch); A.watch = null; return; }
      A.real = true; A.here = me; b.setAttribute('aria-pressed', 'true'); paintAR();
    }, function () { $('#a-note').textContent = '위치 권한이 없어 예시 위치로 보여 줘요.'; }, { enableHighAccuracy: true, maximumAge: 5000 });
  };

  /* ---------- 화면 이동 ---------- */
  // 화면 켜고 끄기는 앱(index.html)의 show()가 한다
  function show() {}
  var T0 = document.title;
  function router() {
    var h = (location.hash || '#home').slice(1).split('/');
    if (h[0] !== 'walk') { stopPlay(); hush(); }
    if (h[0] !== 'ar') { stopCam(); if (RV.on) rvOff(); }
    if (h[0] === 'walk' && h[1]) {
      var r = route(h[1]); show('walk');
      if (!V.gl && !V.tried) { V.tried = true; initGL(); }
      if (!raf) loop();
      if (R !== r) { R = r; idx = 0; $('#h-walk').textContent = r.name + ' 미리 걷기'; var st = $('#w-status'); st.textContent = r.status === '출처 있음' ? '출처 있음' : '확인 필요'; st.className = 'tag ' + (r.status === '출처 있음' ? 'ink' : 'peach'); paintList(); V.yaw = 0; V.pitch = -0.12; setPoint(+(h[2] || 0), 'init'); }
      else if (h[2] != null && +h[2] !== idx) setPoint(+h[2], 'init');
      $('#w-ar').href = '#ar/' + r.id + '/' + idx;
      document.title = r.name + ' 미리 걷기 · 모두의올레';
    } else if (h[0] === 'ar') {
      var r2 = route(h[1]); show('ar'); A.r = r2; A.pt = r2.points[+(h[2] || 0)] || r2.points[0];
      if (!A.real) A.here = A.pt.g;
      $('#a-back').href = '#walk/' + r2.id + '/' + r2.points.indexOf(A.pt);
      arCats(); paintAR(); if (RV.on) rvShow(); document.title = '현장 AR · 모두의올레';
    } else if (h[0] === 'walk') { paintHome(); document.title = '360° 미리 걷기 · 모두의올레'; }
    else document.title = T0;
  }
  // 걷기 화면 안에서 동선 지점이 바뀌어도 AR 링크를 맞춘다
  setInterval(function () { if (R) $('#w-ar').href = '#ar/' + R.id + '/' + idx; }, 800);
  window.V2route = router; // 앱의 화면 이동(show)이 부른다
})();
