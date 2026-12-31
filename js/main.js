window.Sirah = window.Sirah || {};
(function () {
  "use strict";
      /* Pre-allocated reusable 4x4 matrix helpers (Zero GC stutter in loop!) */
      const M4 = {
        create() { return new Float32Array(16); },
        perspective(o, fovy, aspect, near, far) {
          const f = 1 / Math.tan(fovy * 0.5), nf = 1 / (near - far);
          o.fill(0);
          o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
          return o;
        },
        lookAt(o, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
          let fx = ex - cx, fy = ey - cy, fz = ez - cz;
          let fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
          let rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
          let rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
          const nux = fy * rz - fz * ry, nuy = fz * rx - fx * rz, nuz = fx * ry - fy * rx;
          o[0] = rx; o[1] = nux; o[2] = fx; o[3] = 0;
          o[4] = ry; o[5] = nuy; o[6] = fy; o[7] = 0;
          o[8] = rz; o[9] = nuz; o[10] = fz; o[11] = 0;
          o[12] = -(rx * ex + ry * ey + rz * ez);
          o[13] = -(nux * ex + nuy * ey + nuz * ez);
          o[14] = -(fx * ex + fy * ey + fz * ez);
          o[15] = 1;
          return o;
        },
        multiply(o, a, b) {
          for (let c = 0; c < 4; c++) {
            const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
            o[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
            o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
            o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
            o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
          }
          return o;
        },
        trs(o, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
          const cx = Math.cos(rx), sxr = Math.sin(rx);
          const cy = Math.cos(ry), syr = Math.sin(ry);
          const cz = Math.cos(rz), szr = Math.sin(rz);
          const m00 = cy * cz + syr * sxr * szr, m01 = cz * syr * sxr - cy * szr, m02 = syr * cx;
          const m10 = cx * szr,                  m11 = cx * cz,                   m12 = -sxr;
          const m20 = cy * sxr * szr - syr * cz, m21 = syr * szr + cy * sxr * cz, m22 = cy * cx;
          o[0] = m00 * sx; o[1] = m10 * sx; o[2] = m20 * sx; o[3] = 0;
          o[4] = m01 * sy; o[5] = m11 * sy; o[6] = m21 * sy; o[7] = 0;
          o[8] = m02 * sz; o[9] = m12 * sz; o[10] = m22 * sz; o[11] = 0;
          o[12] = tx; o[13] = ty; o[14] = tz; o[15] = 1;
          return o;
        },
        normalFromMat4(o3, m) {
          const a00 = m[0], a01 = m[1], a02 = m[2];
          const a10 = m[4], a11 = m[5], a12 = m[6];
          const a20 = m[8], a21 = m[9], a22 = m[10];
          const b01 = a22 * a11 - a12 * a21;
          const b11 = -a22 * a10 + a12 * a20;
          const b21 = a21 * a10 - a11 * a20;
          let det = a00 * b01 + a01 * b11 + a02 * b21;
          if (!det) return o3;
          det = 1 / det;
          o3[0] = b01 * det; o3[1] = b11 * det; o3[2] = b21 * det;
          o3[3] = (-a22 * a01 + a02 * a21) * det; o3[4] = (a22 * a00 - a02 * a20) * det; o3[5] = (-a21 * a00 + a01 * a20) * det;
          o3[6] = (a12 * a01 - a02 * a11) * det;  o3[7] = (-a12 * a00 + a02 * a10) * det; o3[8] = (a11 * a00 - a01 * a10) * det;
          return o3;
        }
      };


      /* =====================================================================
         2. STATE, QUALITY AUTO-DETECT & PERSISTENCE
         ===================================================================== */
      function loadSave() {
        try { const r = localStorage.getItem(STORAGE_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; }
      }
      function persistSave() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            outfit: state.outfit,
            quality: state.quality,
            stamped: state.stamped,
            talked: state.talked,
            scrollsGot: state.scrolls.map(s => s.got),
            distance: Math.round(state.distance)
          }));
        } catch (e) {}
      }

      const saved = loadSave();
      function detectDefaultQuality() {
        if (saved && (saved.quality === "ringan" || saved.quality === "normal")) return saved.quality;
        const highDpr = (window.devicePixelRatio || 1) > 2.2;
        const lowCores = (navigator.hardwareConcurrency || 4) <= 4;
        const narrow = window.innerWidth < 520;
        return (highDpr || lowCores || narrow) ? "ringan" : "normal";
      }

      const TIME_THEMES = [
        { name: "Pagi",  lightUI: true,  skyTop: [0.60, 0.71, 0.83], skyBot: [0.95, 0.90, 0.81], fog: [0.91, 0.84, 0.72], sunDir: [0.68, 0.30, -0.58], sunCol: [1.0, 0.89, 0.70], hemiSky: [0.84, 0.87, 0.96], hemiGnd: [0.74, 0.58, 0.41], amb: 0.73, diff: 0.95, isNight: 0, lanternPow: 0.10, fogS: 85, fogE: 215 },
        { name: "Siang", lightUI: true,  skyTop: [0.28, 0.58, 0.88], skyBot: [0.89, 0.92, 0.94], fog: [0.88, 0.86, 0.80], sunDir: [0.36, 0.88, 0.32], sunCol: [1.0, 0.98, 0.91], hemiSky: [0.95, 0.97, 1.00], hemiGnd: [0.80, 0.66, 0.48], amb: 0.78, diff: 0.74, isNight: 0, lanternPow: 0.05, fogS: 92, fogE: 220 },
        { name: "Senja", lightUI: false, skyTop: [0.19, 0.23, 0.40], skyBot: [0.92, 0.58, 0.38], fog: [0.84, 0.56, 0.39], sunDir: [-0.70, 0.38, -0.60], sunCol: [1.0, 0.80, 0.54], hemiSky: [0.78, 0.65, 0.68], hemiGnd: [0.68, 0.48, 0.32], amb: 0.64, diff: 0.84, isNight: 0, lanternPow: 0.85, fogS: 74, fogE: 190 },
        { name: "Malam", lightUI: false, skyTop: [0.06, 0.10, 0.22], skyBot: [0.16, 0.24, 0.38], fog: [0.13, 0.19, 0.30], sunDir: [-0.45, 0.68, -0.58], sunCol: [0.78, 0.88, 1.00], hemiSky: [0.38, 0.48, 0.66], hemiGnd: [0.26, 0.22, 0.18], amb: 0.48, diff: 0.48, isNight: 1, lanternPow: 1.15, fogS: 68, fogE: 175 }
      ];

      const state = {
        mode: "start", // start | play | modal | outfit
        quality: detectDefaultQuality(),
        outfit: (saved && saved.outfit) ? saved.outfit : "salaf",
        timeIdx: 0,
        musicOn: true,
        sfxOn: true,
        showFps: false,
        running: false,
        mounted: false,
        time: 0,
        distance: (saved && saved.distance) ? saved.distance : 0,
        stamped: MATERI.monuments.map((_, i) => !!(saved && saved.stamped && saved.stamped[i])),
        talked: MATERI.npcs.map((_, i) => !!(saved && saved.talked && saved.talked[i])),
        scrolls: MATERI.scrolls.map((s, i) => ({ ...s, got: (saved && Array.isArray(saved.scrollsGot) && saved.scrollsGot[i]) ? true : false })),
        pin: null,
        autoWalk: null,
        near: null,
        activeMonument: -1,
        activeNpc: -1,
        journalTab: "stamps",
        speaking: false,
        confirmReset: false,
        atlasDirty: true,
        staticModalDrawn: false
      };
      window.state = state; /* jembatan: dipakai AudioEngine di js/audio.js */

      const player = {
        x: 0, y: getTerrainMeshY(0, 12), z: 12,
        vx: 0, vz: 0, facing: Math.PI,
        walk: 0, moving: false, stepT: 0, footSide: 1
      };

      const mountCamel = {
        x: 5.2, y: getTerrainMeshY(5.2, 10), z: 10,
        yaw: 0.85
      };

      const cam = {
        yaw: 0, pitch: 0.28, dist: 9.8,
        tx: 0, ty: 2.2, tz: 12,
        x: 0, y: 6, z: 22
      };

      const route = ids => ids.split(" ").map(i => [node(i).x + 1, node(i).z + 1]);
      const CARAVAN_1 = route("kabah qudaid abwa quba madinah khaibar hijr tabuk bushra tabuk hijr khaibar madinah quba abwa qudaid");
      const CARAVAN_2 = route("kabah yamamah hajar yamamah kabah thaif 19.2:42.3 17.5:43.6 sanaa 17.5:43.6 19.2:42.3 thaif");

      /* =====================================================================
         4. WEBGL1 ENGINE (preserveDrawingBuffer: false, NO uAlpha, STRICT DEPTH)
         ===================================================================== */
      const canvas = document.getElementById("worldCanvas");
      let gl = null;
      try {
        gl = canvas.getContext("webgl", { antialias: state.quality === "normal", alpha: false, preserveDrawingBuffer: false, depth: true }) ||
             canvas.getContext("experimental-webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false, depth: true });
      } catch (e) {}
      if (!gl) { document.getElementById("webglFallback").classList.remove("hidden"); return; }
      window.gl = gl; /* jembatan: dipakai builder mesh di js/world.js */

      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); showToast("Grafis 3D terjeda sementara..."); }, false);
      canvas.addEventListener("webglcontextrestored", () => { showToast("Grafis 3D dipulihkan."); }, false);

      const PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";

      const SKY_VS = `
        attribute vec3 aPos;
        uniform mat4 uProj, uViewRot;
        varying vec3 vDir;
        void main() { vDir = aPos; vec4 p = uProj * uViewRot * vec4(aPos, 1.0); gl_Position = p.xyww; }
      `;
      const SKY_FS = PREC + `
        varying vec3 vDir;
        uniform vec3 uSkyTop, uSkyBot, uSunDir, uSunCol;
        uniform float uIsNight, uTime;
        float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 0.92 + 0.08, 0.0, 1.0);
          vec3 col = mix(uSkyBot, uSkyTop, pow(h, 0.72));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunCol * (pow(sd, 9.0) * 0.25 + smoothstep(0.9965, 0.9992, sd) * 1.05);
          if (uIsNight > 0.5 && d.y > 0.06) {
            float st = hash31(floor(d * 130.0));
            if (st > 0.994) col += vec3(0.95, 0.92, 0.84) * (0.55 + 0.45 * sin(uTime * 2.2 + st * 80.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      // Solid opaque world shader (NO uAlpha! Guaranteed zero transparency sorting glitches!)
      const WORLD_VS = `
        attribute vec3 aPos, aNorm, aColor;
        attribute float aMat;
        uniform mat4 uVP, uModel;
        uniform mat3 uNormalMat;
        uniform float uTime, uSway, uOutline;
        varying vec3 vWorldPos, vNormal, vColor;
        varying float vMat;
        void main() {
          vec3 p = aPos;
          if (uOutline > 0.5) {
            p += normalize(aNorm) * 0.0045;
          } else if (uSway > 0.5 && aMat > 4.5 && aMat < 5.5) {
            float h = max(0.0, p.y - 3.6);
            p.x += sin(uTime * 1.4 + p.z * 0.55) * 0.12 * h;
            p.z += cos(uTime * 1.2 + p.x * 0.55) * 0.09 * h;
          }
          vec4 wp = uModel * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vNormal = uNormalMat * aNorm;
          vColor = aColor;
          vMat = aMat;
          gl_Position = uVP * wp;
        }
      `;
      const WORLD_FS = PREC + `
        varying vec3 vWorldPos, vNormal, vColor;
        varying float vMat;
        uniform vec3 uCamPos, uSunDir, uSunCol, uHemiSky, uHemiGnd, uFogCol;
        uniform float uAmb, uDiff, uTime, uLanternPow, uFogStart, uFogEnd, uRich, uToon, uOutline;
        uniform float uShadowPass, uShadowOn;
        uniform mat4 uLightVP;
        uniform sampler2D uShadowTex;

        vec4 packDepth(float d) {
          vec4 e = fract(d * vec4(1.0, 255.0, 65025.0, 16581375.0));
          e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
          return e;
        }
        float shadowTap(vec2 uv, float d) {
          float z = dot(texture2D(uShadowTex, uv), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
          return step(d, z);
        }
        float sunShadow(vec3 wp, vec3 n, vec3 l) {
          if (uShadowOn < 0.5) return 1.0;
          vec4 lp = uLightVP * vec4(wp + n * 0.12, 1.0);
          vec3 s = lp.xyz / lp.w * 0.5 + 0.5;
          float edge = max(abs(s.x - 0.5), abs(s.y - 0.5));
          if (edge > 0.499 || s.z > 1.0) return 1.0;
          float ndl = max(dot(n, l), 0.0);
          float d = s.z - (0.0018 + 0.0032 * (1.0 - ndl));
          float texel = 1.25 / 1024.0;
          float r = 0.0;
          for (int x = -1; x <= 1; x++) {
            for (int y = -1; y <= 1; y++) {
              r += shadowTap(s.xy + vec2(float(x), float(y)) * texel, d);
            }
          }
          r /= 9.0;
          return mix(r, 1.0, smoothstep(0.40, 0.499, edge));
        }
        uniform vec4 uRoads[10];
        uniform vec4 uLights[4];

        float roadDist(vec2 p, vec4 seg) {
          vec2 a = seg.xy, b = seg.zw, ba = b - a;
          float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
          return length(p - a - ba * h);
        }
        float sandHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float sandNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = sandHash(i);
          float b = sandHash(i + vec2(1.0, 0.0));
          float c = sandHash(i + vec2(0.0, 1.0));
          float d = sandHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          if (uShadowPass > 0.5) {
            gl_FragColor = packDepth(gl_FragCoord.z);
            return;
          }
          vec3 N = normalize(vNormal);
          vec3 V = normalize(uCamPos - vWorldPos);
          vec3 L = normalize(uSunDir);
          float dist = length(uCamPos - vWorldPos);
          if (uOutline > 0.5) {
            float fogO = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 0.72);
            vec3 inkCol = vColor * 0.38;
            gl_FragColor = vec4(mix(inkCol, uFogCol, fogO), 1.0);
            return;
          }
          vec3 base = vColor;
          float specPow = 20.0, specStr = 0.05;

          if (vMat > 1.5 && vMat < 2.5) {
            float f = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 0.45);
            gl_FragColor = vec4(mix(base * 1.18, uFogCol, f), 1.0);
            return;
          } else if (vMat > 0.5 && vMat < 1.5) {
            specPow = 52.0; specStr = 0.36;
          } else if (vMat > 2.5 && vMat < 3.5) {
            vec2 p = vWorldPos.xz;
            // Fade detail lebih halus di kejauhan supaya bebas garis belang (moire)
            float nearFade = 1.0 - smoothstep(14.0, 56.0, dist);
            float midFade = 1.0 - smoothstep(32.0, 125.0, dist);

            // Variasi makro bukit pasir: shadow hangat, midtone oker, highlight pasir keemasan
            float nMacro = sandNoise(p * 0.055);
            float nMed = sandNoise(p * 0.22 + vec2(nMacro * 1.4, -nMacro * 1.1));
            vec3 sandShadow = vec3(0.68, 0.50, 0.33);
            vec3 sandMid = vec3(0.84, 0.67, 0.46);
            vec3 sandHigh = vec3(0.95, 0.82, 0.61);

            float duneTone = clamp(nMacro * 0.62 + nMed * 0.38, 0.0, 1.0);
            vec3 desertCol = mix(sandShadow, sandMid, smoothstep(0.18, 0.56, duneTone));
            desertCol = mix(desertCol, sandHigh, smoothstep(0.58, 0.92, duneTone));
            base = mix(vColor, desertCol, 0.72);

            // Riak angin diagonal yang organik (tidak lurus seperti garis kisi)
            float warp = (nMed - 0.5) * 3.8 + sin(p.y * 0.17 - p.x * 0.11) * 1.4;
            float ph = (p.x * 0.62 + p.y * 0.44) + warp;
            float rWave = sin(ph) * 0.5 + 0.5;
            float rCrest = pow(rWave, 1.7);
            float rCos = cos(ph);

            float o1 = 0.0, rockMask = 0.0;
            float grain = 0.0;
            float sparkle = 0.0;
            if (uRich > 0.5) {
              grain = (sandNoise(p * 4.2) - 0.5) * 2.0;
              float fineGrain = (sandHash(floor(p * 18.0)) - 0.5);
              base += (grain * 0.032 + fineGrain * 0.018) * nearFade;
              // riak kecil di atas riak besar, lalu kerikil
              base *= 1.0 + sin(ph * 3.3 + nMed * 5.0) * 0.045 * nearFade;
              vec2 cell = floor(p * 2.6);
              float pick = sandHash(cell + 19.7);
              vec2 off = vec2(sandHash(cell + 3.1), sandHash(cell + 8.9)) * 0.5 + 0.25;
              float peb = (1.0 - smoothstep(0.10, 0.17, length(fract(p * 2.6) - off))) * step(0.90, pick) * nearFade;
              base = mix(base, vec3(0.50, 0.38, 0.27) * (0.8 + 0.5 * sandHash(cell)), peb * 0.75);

              // Kontras shadow & highlight pada riak pasir
              base = mix(base * 0.90, base * 1.07, rCrest * 0.55 * midFade);

              // Kilau tipis butiran kuarsa saat terkena matahari
              sparkle = smoothstep(0.975, 1.0, sandHash(floor(p * 14.0))) * nearFade;

              // Transisi tebing/batu pasir berlapis di lereng curam & perbukitan
              float slope = 1.0 - clamp(N.y, 0.0, 1.0);
              float rock = smoothstep(0.16, 0.42, slope) + smoothstep(2.8, 5.8, vWorldPos.y) * 0.72;
              rockMask = clamp(rock, 0.0, 1.0);
              float strataNoise = sandNoise(vec2(p.x * 0.18 + p.y * 0.12, vWorldPos.y * 0.9));
              float strata = sin(vWorldPos.y * 2.8 + strataNoise * 3.6) * 0.5 + 0.5;
              vec3 rockDark = vec3(0.41, 0.29, 0.21);
              vec3 rockMid = vec3(0.58, 0.42, 0.30);
              vec3 rockLight = vec3(0.73, 0.56, 0.41);
              vec3 rockCol = mix(rockDark, rockMid, smoothstep(0.2, 0.6, strata));
              rockCol = mix(rockCol, rockLight, smoothstep(0.68, 0.98, strata));
              rockCol *= (0.90 + 0.20 * strataNoise);
              base = mix(base, rockCol, rockMask);
            } else {
              // Mode Ringan tetap punya gradasi shadow-highlight tanpa noise berat
              base = mix(base * 0.93, base * 1.05, rCrest * 0.45 * midFade);
            }

            float m1 = 0.0;
            float minR = 999.0;
            float roadMask = 1.0 - smoothstep(1.3, 2.7, minR);
            base = mix(base, vec3(0.72, 0.56, 0.40), roadMask * 0.65 * (1.0 - m1));

            // Perturbasi normal untuk bayangan & highlight mikro pada riak pasir dan tebing
            float rippleMask = (1.0 - m1) * (1.0 - roadMask * 0.70) * (1.0 - o1 * 0.65) * (1.0 - rockMask * 0.85) * nearFade;
            float bX = rCos * 0.28 * rippleMask;
            float bZ = rCos * 0.21 * rippleMask;
            if (uRich > 0.5) {
              float strataC = cos(vWorldPos.y * 2.8 + nMacro * 3.2);
              bX += strataC * 0.22 * rockMask * midFade + grain * 0.08 * rippleMask + cos(ph * 3.3 + nMed * 5.0) * 0.09 * rippleMask;
              bZ += strataC * 0.14 * rockMask * midFade - grain * 0.07 * rippleMask;
            }
            N = normalize(N + vec3(-bX, 0.0, -bZ));
            specPow = 24.0 + sparkle * 40.0;
            specStr = (0.03 + 0.08 * rCrest) * rippleMask + sparkle * 0.28;
          } else if (vMat > 3.5 && vMat < 4.5) {
            vec2 p = vWorldPos.xz;
            float w1 = sin(p.x * 0.85 + uTime * 1.5 + sin(p.y * 0.38) * 1.2);
            float w2 = cos(p.y * 1.05 - uTime * 1.15 + sin(p.x * 0.34));
            N = normalize(vec3(w1 * 0.065, 1.0, w2 * 0.055));
            base = mix(vec3(0.15, 0.41, 0.52), vec3(0.27, 0.61, 0.69), (w1 + w2) * 0.25 + 0.5);
            specPow = 58.0; specStr = 0.56;
          } else if (vMat > 7.5) {
            // plester tanah liat: belang lembut, butiran jerami, retak halus
            vec2 q = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
            float blot = sandNoise(q * 1.3);
            float rough = sandNoise(q * 6.0);
            float speck = sandHash(floor(q * 22.0));
            float fade = 1.0 - smoothstep(16.0, 48.0, dist);
            float crack = 1.0 - smoothstep(0.0, 0.035, abs(sandNoise(q * 2.1 + 7.3) - 0.5));
            crack *= smoothstep(0.55, 0.75, sandNoise(q * 0.8 + 3.1));
            base *= 0.86 + 0.24 * blot;
            base *= 1.0 + ((rough - 0.5) * 0.16 + (speck - 0.5) * 0.10) * fade;
            base *= 1.0 - crack * 0.28 * fade;
            float bump = (sandNoise(q * 6.0 + 0.35) - rough) * fade;
            N = normalize(N + vec3(bump * 0.35, bump * 0.45, bump * 0.35));
            specPow = 10.0; specStr = 0.015;
          } else if (vMat > 5.5) {
            float row = floor(vWorldPos.y * 2.5);
            float colCoord = (vWorldPos.x + vWorldPos.z) * 0.82 + row * 0.5;
            float bx = fract(colCoord);
            float by = fract(vWorldPos.y * 2.5);
            float mortar = smoothstep(0.0, 0.09, bx) * smoothstep(1.0, 0.91, bx) * smoothstep(0.0, 0.13, by) * smoothstep(1.0, 0.87, by);
            float bSeed = fract(sin(floor(colCoord) * 12.9898 + row * 78.233) * 43758.5453);
            base *= mix(0.94, 1.05, bSeed) * mix(0.84, 1.05, mortar);

            // Analytic bevel pseudo-bump along brick mortar edges
            float wallMask = (1.0 - smoothstep(0.60, 0.90, abs(N.y))) * (1.0 - smoothstep(18.0, 62.0, dist));
            float dxB = (1.0 - smoothstep(0.0, 0.11, bx)) - smoothstep(0.89, 1.0, bx);
            float dyB = (1.0 - smoothstep(0.0, 0.14, by)) - smoothstep(0.86, 1.0, by);
            vec3 tangent = normalize(vec3(abs(N.z), 0.0, abs(N.x)) + vec3(0.0001, 0.0, 0.0));
            N = normalize(N + (-tangent * dxB * 0.24 - vec3(0.0, dyB * 0.26, 0.0)) * wallMask);
            specPow = 14.0; specStr = mix(0.015, 0.06, mortar);
          }

          vec3 hemi = mix(uHemiGnd, uHemiSky, N.y * 0.5 + 0.5) * uAmb;
          float ndl = max(dot(N, L), 0.0);
          if (uToon > 0.5) {
            float band = 0.26 + 0.44 * smoothstep(0.02, 0.42, ndl) + 0.30 * smoothstep(0.45, 0.85, ndl);
            ndl = mix(ndl, band, 0.35);
          }
          float sunWarmth = clamp((uSunCol.r - uSunCol.b) * 2.5, 0.0, 1.0);
          vec3 warmSun = mix(uSunCol, vec3(1.0, 0.85, 0.56), sunWarmth * 0.28);
          float sh = sunShadow(vWorldPos, normalize(vNormal), L);
          vec3 lit = base * (hemi * mix(1.0, 1.0 + 0.15 * uShadowOn, sh) + warmSun * ndl * uDiff * sh);
          vec3 H = normalize(L + V + vec3(0.0, 0.0001, 0.0));
          float specVal = pow(max(dot(N, H), 0.0), specPow);
          if (uToon > 0.5) specVal = specVal * 0.35;
          lit += warmSun * specVal * specStr * sh;

          // Subtle Fresnel rim light (keeps terrain & water calm, lifts actors/buildings/palms)
          float isGroundOrWater = (vMat > 2.5 && vMat < 4.5) ? 1.0 : 0.0;
          float fres = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0001, 1.0), 3.0);
          float rimStr = (1.0 - isGroundOrWater) * (uToon > 0.5 ? 0.24 : (vMat > 5.5 ? 0.22 : (vMat > 4.5 ? 0.34 : 0.28)));
          float rimDir = 0.45 + 0.55 * clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
          vec3 rimTint = mix(uHemiSky, mix(uSunCol, vec3(1.0, 0.84, 0.54), sunWarmth * 0.45), 0.65);
          lit += rimTint * fres * rimDir * rimStr * (0.45 + uDiff * 0.70);

          for (int i = 0; i < 4; i++) {
            vec3 lv = uLights[i].xyz - vWorldPos;
            float ld = length(lv);
            float att = uLights[i].w / (1.0 + ld * ld * 0.06);
            lit += base * vec3(1.0, 0.72, 0.34) * att * max(dot(N, lv / max(ld, 0.001)), 0.2) * uLanternPow;
          }

          float fogT = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 0.72);
          gl_FragColor = vec4(mix(lit, uFogCol, fogT), 1.0);
        }
      `;

      // Contact shadow, footprint & particle pass (strictly drawn last with depthMask(false))
      const PART_VS = `
        attribute vec2 aCorner;
        uniform mat4 uVP;
        uniform vec3 uPos;
        uniform float uSize, uStretch, uYaw, uFlat;
        uniform vec2 uSlope;
        varying vec2 vUV;
        void main() {
          vUV = aCorner * 0.5 + 0.5;
          vec3 wp;
          if (uFlat > 0.5) {
            float c = cos(uYaw), s = sin(uYaw);
            float lx = aCorner.x * uSize;
            float lz = aCorner.y * uSize * uStretch;
            float dx = lx * c + lz * s, dz = -lx * s + lz * c;
            wp = uPos + vec3(dx, 0.04 + uSlope.x * dx + uSlope.y * dz, dz);
          } else {
            wp = uPos + vec3(aCorner.x * uSize, aCorner.y * uSize, 0.0);
          }
          gl_Position = uVP * vec4(wp, 1.0);
        }
      `;
      const PART_FS = PREC + `
        varying vec2 vUV;
        uniform vec4 uColor;
        uniform float uShape;
        void main() {
          vec2 p = vUV * 2.0 - 1.0;
          float a;
          if (uShape > 1.5) {
            // jejak: telapak sandal (2) atau tapak unta berbelah (3); tengah gelap, tepi terang
            float d = uShape > 2.5
              ? min(length((p - vec2(-0.36, 0.0)) / vec2(0.55, 0.92)), length((p - vec2(0.36, 0.0)) / vec2(0.55, 0.92)))
              : min(length((p - vec2(0.0, 0.26)) / vec2(0.80, 0.70)), length((p - vec2(0.0, -0.56)) / vec2(0.62, 0.42)));
            float hole = 1.0 - smoothstep(0.72, 1.0, d);
            float rim = smoothstep(0.82, 1.0, d) * (1.0 - smoothstep(1.0, 1.22, d));
            a = max(hole, rim * 0.8) * uColor.a;
            if (a < 0.01) discard;
            gl_FragColor = vec4(mix(uColor.rgb, vec3(0.98, 0.84, 0.60), rim * (1.0 - hole)), a);
            return;
          }
          if (uShape > 0.5) {
            vec2 q = abs(p) - vec2(0.70);
            float rd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
            a = (1.0 - smoothstep(-0.06, 0.30, rd)) * uColor.a;
          } else {
            float d = length(p);
            a = smoothstep(1.0, 0.1, d) * uColor.a;
          }
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor.rgb, a);
        }
      `;

      function compile(type, src) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
        return s;
      }
      function makeProg(vs, fs) {
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
        return p;
      }

      const skyProg = makeProg(SKY_VS, SKY_FS);
      const worldProg = makeProg(WORLD_VS, WORLD_FS);
      const partProg = makeProg(PART_VS, PART_FS);

      const uSky = {
        aPos: gl.getAttribLocation(skyProg, "aPos"), uProj: gl.getUniformLocation(skyProg, "uProj"), uViewRot: gl.getUniformLocation(skyProg, "uViewRot"),
        uSkyTop: gl.getUniformLocation(skyProg, "uSkyTop"), uSkyBot: gl.getUniformLocation(skyProg, "uSkyBot"), uSunDir: gl.getUniformLocation(skyProg, "uSunDir"),
        uSunCol: gl.getUniformLocation(skyProg, "uSunCol"), uIsNight: gl.getUniformLocation(skyProg, "uIsNight"), uTime: gl.getUniformLocation(skyProg, "uTime")
      };
      const uWorld = {
        aPos: gl.getAttribLocation(worldProg, "aPos"), aNorm: gl.getAttribLocation(worldProg, "aNorm"), aColor: gl.getAttribLocation(worldProg, "aColor"), aMat: gl.getAttribLocation(worldProg, "aMat"),
        uVP: gl.getUniformLocation(worldProg, "uVP"), uModel: gl.getUniformLocation(worldProg, "uModel"), uNormalMat: gl.getUniformLocation(worldProg, "uNormalMat"),
        uCamPos: gl.getUniformLocation(worldProg, "uCamPos"), uSunDir: gl.getUniformLocation(worldProg, "uSunDir"), uSunCol: gl.getUniformLocation(worldProg, "uSunCol"),
        uHemiSky: gl.getUniformLocation(worldProg, "uHemiSky"), uHemiGnd: gl.getUniformLocation(worldProg, "uHemiGnd"), uFogCol: gl.getUniformLocation(worldProg, "uFogCol"),
        uAmb: gl.getUniformLocation(worldProg, "uAmb"), uDiff: gl.getUniformLocation(worldProg, "uDiff"), uTime: gl.getUniformLocation(worldProg, "uTime"),
        uSway: gl.getUniformLocation(worldProg, "uSway"), uRich: gl.getUniformLocation(worldProg, "uRich"),
        uToon: gl.getUniformLocation(worldProg, "uToon"), uOutline: gl.getUniformLocation(worldProg, "uOutline"),
        uFogStart: gl.getUniformLocation(worldProg, "uFogStart"), uFogEnd: gl.getUniformLocation(worldProg, "uFogEnd"),
        uLanternPow: gl.getUniformLocation(worldProg, "uLanternPow"), uLights: gl.getUniformLocation(worldProg, "uLights"), uRoads: gl.getUniformLocation(worldProg, "uRoads"),
        uShadowPass: gl.getUniformLocation(worldProg, "uShadowPass"), uShadowOn: gl.getUniformLocation(worldProg, "uShadowOn"),
        uLightVP: gl.getUniformLocation(worldProg, "uLightVP"), uShadowTex: gl.getUniformLocation(worldProg, "uShadowTex")
      };
      const uPart = {
        aCorner: gl.getAttribLocation(partProg, "aCorner"), uVP: gl.getUniformLocation(partProg, "uVP"),
        uPos: gl.getUniformLocation(partProg, "uPos"), uSize: gl.getUniformLocation(partProg, "uSize"),
        uStretch: gl.getUniformLocation(partProg, "uStretch"), uYaw: gl.getUniformLocation(partProg, "uYaw"),
        uFlat: gl.getUniformLocation(partProg, "uFlat"), uSlope: gl.getUniformLocation(partProg, "uSlope"), uShape: gl.getUniformLocation(partProg, "uShape"),
        uColor: gl.getUniformLocation(partProg, "uColor")
      };

      const skyMesh = buildSky();
      const terrainMesh = buildTerrain();
      const waterMesh = buildWater();
      const staticWorld = buildStaticWorld();
      const palmMesh = buildPalm();
      const camelMesh = buildCamel();
      const units = buildUnits();

      /* Pre-allocated render arrays */
      const mProj = M4.create(), mView = M4.create(), mViewRot = M4.create(), mVP = M4.create();
      const mModel = M4.create(), mNorm = new Float32Array(9);
      const mRoot = M4.create(), mHead = M4.create(), mLimb = M4.create(), mSub = M4.create(), mLocal = M4.create();
      const flatRoads = new Float32Array(40);
      const lightArr = new Float32Array(16);
      const footprints = [];
      const dust = [];

      const STATIC_SHADOWS = (() => {
        const gyK = getTerrainMeshY(-10, 32), gyM = getTerrainMeshY(12, 42), gyA = getTerrainMeshY(-22, -8);
        const gyB = getTerrainMeshY(-4, -72), gyD = getTerrainMeshY(-36, 46);
        return [
          [-10, gyK + 0.05, 32, 3.65, 0.86, Math.PI * 0.25, 0.34, 1.0],
          [-14.6, getTerrainMeshY(-14.6, 27.4) + 0.04, 27.4, 2.20, 0.55, Math.PI * 0.25, 0.20, 0.0],
          [-5.1, getTerrainMeshY(-5.1, 28.9) + 0.04, 28.9, 0.72, 0.90, Math.PI * 0.25, 0.26, 1.0],
          [-3.5, getTerrainMeshY(-3.5, 37.0) + 0.04, 37.0, 1.35, 1.0, 0, 0.28, 0.0],
          [-23.8, getTerrainMeshY(-23.8, 18.2) + 0.04, 18.2, 4.30, 0.65, Math.PI * 0.25, 0.28, 1.0],
          [9.2, getTerrainMeshY(9.2, 34.8) + 0.04, 34.8, 2.70, 0.80, -1.62, 0.24, 1.0],
          [-29.2, getTerrainMeshY(-29.2, 31.4) + 0.04, 31.4, 2.80, 0.78, 1.58, 0.24, 1.0],
          [12, gyM + 0.02, 42, 5.65, 0.88, 0, 0.24, 1.0],
          [12, gyM + 0.35, 42, 4.0, 0.86, 0, 0.34, 1.0],
          [18.2, getTerrainMeshY(18.2, 39.2) + 0.02, 39.2, 2.35, 1.06, 0.45, 0.28, 1.0],
          [38.5, getTerrainMeshY(38.5, 25.0) + 0.02, 25.0, 2.35, 1.06, 0.4, 0.28, 1.0],
          [44.5, getTerrainMeshY(44.5, 16.5) + 0.02, 16.5, 2.35, 1.06, -0.5, 0.28, 1.0],
          [40.5, getTerrainMeshY(40.5, 20.5) + 0.02, 20.5, 1.45, 1.0, 0, 0.26, 0.0],
          [-22, gyA + 0.02, -11.6, 4.5, 0.22, 0, 0.26, 1.0],
          [-22, gyA + 0.02, -4.4, 4.5, 0.22, 0, 0.26, 1.0],
          [-22, gyA + 0.02, -8, 1.65, 0.62, 0, 0.28, 1.0],
          [-17.2, getTerrainMeshY(-17.2, -3.5) + 0.02, -3.5, 1.45, 1.0, 0, 0.26, 0.0],
          [-4, gyB + 0.02, -73.0, 7.0, 0.52, 0, 0.34, 1.0],
          [-9.0, gyB + 0.02, -69.8, 1.85, 1.0, 0, 0.34, 1.0],
          [1.0, gyB + 0.02, -69.8, 1.85, 1.0, 0, 0.34, 1.0],
          [-36, gyD + 0.02, 46, 5.85, 0.85, 0, 0.24, 1.0],
          [-36, gyD + 0.35, 46, 4.2, 0.82, 0, 0.34, 1.0]
        ];
      })();
      STATIC_SHADOWS.forEach(v => { [v[0], v[2]] = shift(v[0], v[2]); v[1] = getTerrainMeshY(v[0], v[2]) + (v[6] >= 0.34 ? 0.2 : 0.05); });

      function setSlope(x, z) {
        const e = 0.3;
        gl.uniform2f(uPart.uSlope,
          (getTerrainMeshY(x + e, z) - getTerrainMeshY(x - e, z)) / (2 * e),
          (getTerrainMeshY(x, z + e) - getTerrainMeshY(x, z - e)) / (2 * e));
      }

      function drawShadow(x, y, z, size, stretch, yaw, alpha, shape, sr, sg, sb) {
        setSlope(x, z);
        gl.uniform3f(uPart.uPos, x, y, z);
        gl.uniform1f(uPart.uSize, size);
        gl.uniform1f(uPart.uStretch, stretch);
        gl.uniform1f(uPart.uYaw, yaw);
        gl.uniform1f(uPart.uFlat, 1.0);
        gl.uniform1f(uPart.uShape, shape);
        gl.uniform4f(uPart.uColor, sr, sg, sb, alpha);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      function drawMesh(mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, sway) {
        M4.trs(mModel, tx, ty, tz, rx, ry, rz, sx, sy, sz);
        M4.normalFromMat4(mNorm, mModel);
        gl.uniformMatrix4fv(uWorld.uModel, false, mModel);
        gl.uniformMatrix3fv(uWorld.uNormalMat, false, mNorm);
        gl.uniform1f(uWorld.uSway, sway);
        gl.uniform1f(uWorld.uToon, 0.0);
        gl.uniform1f(uWorld.uOutline, 0.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
        gl.enableVertexAttribArray(uWorld.aPos); gl.vertexAttribPointer(uWorld.aPos, 3, gl.FLOAT, false, 40, 0);
        gl.enableVertexAttribArray(uWorld.aNorm); gl.vertexAttribPointer(uWorld.aNorm, 3, gl.FLOAT, false, 40, 12);
        gl.enableVertexAttribArray(uWorld.aColor); gl.vertexAttribPointer(uWorld.aColor, 3, gl.FLOAT, false, 40, 24);
        gl.enableVertexAttribArray(uWorld.aMat); gl.vertexAttribPointer(uWorld.aMat, 1, gl.FLOAT, false, 40, 36);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }

      function drawCamelWithLegs(x, y, z, yaw, walkPhase, gait = 1, kneel = 0, ridden = false) {
        const sy = Math.sin(yaw), cy = Math.cos(yaw);
        camelMesh.cast = units.reinsRide.cast = units.reinsIdle.cast = units.legUp.cast = units.legLow.cast = true;
        const legOffsets = [[-0.34, 0.70, 0], [0.34, 0.70, Math.PI], [-0.34, -0.70, 0.5], [0.34, -0.70, Math.PI + 0.5]];
        const gYs = legOffsets.map(([lx, lz]) => {
          const gx = x + lx * cy + lz * sy, gz = z - lx * sy + lz * cy;
          return getTerrainMeshY(gx, gz);
        });
        const avgY = (gYs[0] + gYs[1] + gYs[2] + gYs[3]) * 0.25;
        const maxY = Math.max(gYs[0], gYs[1], gYs[2], gYs[3]);
        const baseY = lerp(avgY, maxY, 0.45);
        const frontY = (gYs[0] + gYs[1]) * 0.5;
        const backY = (gYs[2] + gYs[3]) * 0.5;
        const leftY = (gYs[0] + gYs[2]) * 0.5;
        const rightY = (gYs[1] + gYs[3]) * 0.5;
        const pitch = clamp(Math.atan2(backY - frontY, 1.40), -0.28, 0.28) * (1 - kneel);
        const roll = clamp(Math.atan2(rightY - leftY, 0.68), -0.22, 0.22) * (1 - kneel);

        const by = baseY + Math.abs(Math.sin(walkPhase)) * 0.07 * gait - 0.85 * kneel;
        const hipBaseY = by + 1.30;
        drawMesh(camelMesh, x, by, z, pitch, yaw, roll, 1, 1, 1, 0);
        drawMesh(ridden ? units.reinsRide : units.reinsIdle, x, by, z, pitch, yaw, roll, 1, 1, 1, 0);
        legOffsets.forEach(([lx, lz, off], idx) => {
          const px = x + lx * cy + lz * sy, pz = z - lx * sy + lz * cy;
          const hipY = hipBaseY + (lx * Math.sin(roll) - lz * Math.sin(pitch));
          const footTargetY = gYs[idx];
          const up = Math.sin(walkPhase + off) * 0.45 * gait * (1 - kneel) - 0.95 * kneel;
          const bend = Math.max(0, -Math.cos(walkPhase + off)) * 0.6 * gait * (1 - kneel);
          const low = up + bend + 2.5 * kneel;
          const ky = -0.53 * Math.cos(up) - 0.055 * Math.sin(up), kz = -0.53 * Math.sin(up) + 0.055 * Math.cos(up);
          const kneeY = hipY + ky;
          const reachScale = kneel > 0.1 ? 1.08 : clamp((kneeY - footTargetY) / 0.72, 0.82, 1.45);
          drawMesh(units.legUp, px, hipY, pz, up, yaw, 0, 1, 1, 1, 0);
          drawMesh(units.legLow, px + kz * sy, kneeY, pz + kz * cy, low, yaw, 0, 1, reachScale, 1, 0);
        });
      }

      function drawPart(mesh, mat) {
        M4.normalFromMat4(mNorm, mat);
        gl.uniformMatrix4fv(uWorld.uModel, false, mat);
        gl.uniformMatrix3fv(uWorld.uNormalMat, false, mNorm);
        gl.uniform1f(uWorld.uSway, 0);
        gl.uniform1f(uWorld.uToon, 1.0);
        gl.uniform1f(uWorld.uOutline, 0.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
        gl.enableVertexAttribArray(uWorld.aPos); gl.vertexAttribPointer(uWorld.aPos, 3, gl.FLOAT, false, 40, 0);
        gl.enableVertexAttribArray(uWorld.aNorm); gl.vertexAttribPointer(uWorld.aNorm, 3, gl.FLOAT, false, 40, 12);
        gl.enableVertexAttribArray(uWorld.aColor); gl.vertexAttribPointer(uWorld.aColor, 3, gl.FLOAT, false, 40, 24);
        gl.enableVertexAttribArray(uWorld.aMat); gl.vertexAttribPointer(uWorld.aMat, 1, gl.FLOAT, false, 40, 36);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        if (!inShadowPass) {
          gl.enable(gl.CULL_FACE);
          gl.cullFace(gl.FRONT);
          gl.uniform1f(uWorld.uOutline, 1.0);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
          gl.disable(gl.CULL_FACE);
          gl.uniform1f(uWorld.uOutline, 0.0);
        }
        gl.uniform1f(uWorld.uToon, 0.0);
      }

      function drawHuman(id, x, y, z, yaw, walkPhase, gait, sit, time) {
        const parts = getOutfitParts(id);
        for (const key in parts) if (parts[key] && key !== "cloth" && key !== "longRobe") parts[key].cast = true;
        const idleSway = Math.sin(time * 1.45);
        const breath = Math.sin(time * 2.2) * 0.014;
        const stride = Math.sin(walkPhase);
        const k = sit ? 0 : clamp(gait, 0, 1);          // 0 = diam, 1 = jalan penuh
        const run = sit ? 0 : clamp((gait - 1) * 4, 0, 1);
        const mix = (i, w) => i + (w - i) * k;
        const bob = (1 - Math.abs(stride)) * (0.06 + 0.04 * run) * k;
        const hipY = sit ? y : y + 0.78 + bob + breath * (1 - k);
        const bodyLean = sit ? 0.06 : mix(0.025 + breath * 0.8, 0.08 + 0.12 * run);
        const bodyRoll = sit ? 0 : mix(idleSway * 0.022, stride * 0.05);
        const bodyTwist = sit ? 0 : mix(idleSway * 0.035, stride * 0.11);
        const headYaw = sit ? Math.sin(time * 0.85) * 0.08 : mix(Math.sin(time * 0.72) * 0.16, -bodyTwist * 0.8);
        const headTilt = sit ? 0 : mix(-idleSway * 0.032, -bodyRoll * 0.7);

        // Badan
        M4.trs(mRoot, x, hipY, z, bodyLean, yaw + bodyTwist, bodyRoll, 1, 1, 1);
        drawPart(parts.body, mRoot);

        if (parts.cloth) {
          drawPart(parts.cloth({ sit, k, run, phase: walkPhase }), mRoot);
        }

        // Kepala
        M4.trs(mLocal, 0, 0.50, 0, breath * 1.2 - bodyLean * 0.45, headYaw, headTilt, 0.98, 0.98, 0.98);
        M4.multiply(mHead, mRoot, mLocal);
        drawPart(parts.head, mHead);

        // Lengan Kiri & Kanan (siku selalu sedikit menekuk & terbuka natural saat idle maupun jalan)
        [[-0.255, parts.lArmL, 1], [0.255, parts.lArmR, -1]].forEach(([sx, lArm, dir]) => {
          if (parts.cloth) return;
          const armSwing = sit ? -0.48 : mix(-0.08 + idleSway * 0.03 * dir, stride * (0.6 + 0.3 * run) * dir);
          const armFlare = sx < 0 ? 0.14 + Math.abs(breath) * 0.8 : -0.14 - Math.abs(breath) * 0.8;
          const elbowBend = sit ? -0.58 : mix(-0.28 + breath * 1.6, -0.35 - 0.75 * run - Math.max(0, -armSwing) * 0.5);
          M4.trs(mLocal, sx, 0.42, 0, armSwing, 0, armFlare, 1, 1, 1);
          M4.multiply(mLimb, mRoot, mLocal);
          drawPart(parts.uArm, mLimb);
          M4.trs(mLocal, 0, -0.25, 0, elbowBend, 0, 0, 1, 1, 1);
          M4.multiply(mSub, mLimb, mLocal);
          drawPart(lArm, mSub);
        });

        // Paha & Betis Kiri & Kanan (posisi kaki agak terbuka sedikit biar kokoh)
        [[-0.115, 1], [0.115, -1]].forEach(([lx, dir]) => {
          const phase = walkPhase + (dir > 0 ? 0 : Math.PI);   // kaki bergantian
          const hipAng = sit ? -1.16 : mix(dir > 0 ? -0.03 : 0.03, Math.sin(phase) * (0.55 + 0.25 * run));
          const kneeAng = sit ? 1.28 : mix(0.04, 0.08 + Math.max(0, -Math.cos(phase)) * (0.9 + 0.5 * run));
          M4.trs(mLocal, lx, 0, 0, hipAng, lx < 0 ? -0.06 : 0.06, 0, 1, 1, 1);
          M4.multiply(mLimb, mRoot, mLocal);
          if (!parts.longRobe) drawPart(parts.thigh, mLimb);
          M4.trs(mLocal, 0, -0.36, 0, kneeAng, 0, 0, 1, 1, 1);
          M4.multiply(mSub, mLimb, mLocal);
          drawPart(parts.shin, mSub);
        });
      }

      function sampleRoute(pts, t) {
        const len = pts.map((a, k) => { const b = pts[(k + 1) % pts.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
        let d = ((t % 1) + 1) % 1 * len.reduce((u, v) => u + v, 0), i = 0;
        while (d > len[i] && i < len.length - 1) d -= len[i++];
        const f = len[i] ? d / len[i] : 0, a = pts[i], b = pts[(i + 1) % pts.length];
        const x = lerp(a[0], b[0], f), z = lerp(a[1], b[1], f);
        return { x, z, y: getTerrainMeshY(x, z), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
      }

      function isVisible(wx, wz, cullDist, fdx, fdz) {
        const dx = wx - cam.x, dz = wz - cam.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > cullDist * cullDist) return false;
        if (d2 > 144 && (dx * fdx + dz * fdz) < -0.35 * Math.sqrt(d2)) return false;
        return true;
      }

      const routeLen = p => p.reduce((u, a, k) => u + Math.hypot(p[(k + 1) % p.length][0] - a[0], p[(k + 1) % p.length][1] - a[1]), 0);
      const LEN1 = routeLen(CARAVAN_1), LEN2 = routeLen(CARAVAN_2);

      /* ---------- Shadow map (hanya mode Normal) ---------- */
      const SH_SIZE = 1024, SH_HALF = 28;
      const lightView = M4.create(), lightProj = M4.create(), lightVP = M4.create();
      let shadowTex = null, shadowFbo = null, shadowOn = false, inShadowPass = false;
      (function initShadow() {
        const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
        if (!hp || hp.precision === 0) return;
        shadowTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, shadowTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SH_SIZE, SH_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SH_SIZE, SH_SIZE);
        shadowFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) shadowFbo = null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
      })();

      function shadowPass(th, isNormal) {
        shadowOn = !!shadowFbo && isNormal && !th.isNight;
        if (!shadowOn) return;

        const s = th.sunDir, l = Math.hypot(s[0], s[1], s[2]) || 1;
        const cx = player.x, cz = player.z, cy = player.y;
        M4.lookAt(lightView, cx + s[0] / l * 90, cy + s[1] / l * 90, cz + s[2] / l * 90, cx, cy, cz, 0, 1, 0);
        lightProj.fill(0);
        lightProj[0] = 1 / SH_HALF; lightProj[5] = 1 / SH_HALF;
        lightProj[10] = -2 / 150; lightProj[14] = -170 / 150; lightProj[15] = 1;
        M4.multiply(lightVP, lightProj, lightView);
        // kunci grid bayangan ke piksel peta bayangan agar tepinya tidak bergetar saat berjalan
        const half = SH_SIZE / 2;
        lightVP[12] = Math.round(lightVP[12] * half) / half;
        lightVP[13] = Math.round(lightVP[13] * half) / half;

        const clear = gl.getParameter(gl.COLOR_CLEAR_VALUE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
        gl.viewport(0, 0, SH_SIZE, SH_SIZE);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);

        inShadowPass = true;
        gl.useProgram(worldProg);
        gl.uniformMatrix4fv(uWorld.uVP, false, lightVP);
        gl.uniform1f(uWorld.uTime, state.time);
        gl.uniform1f(uWorld.uShadowPass, 1.0);

        const near = (x, z) => Math.abs(x - cx) < SH_HALF + 8 && Math.abs(z - cz) < SH_HALF + 8;
        drawMesh(staticWorld, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0);
        for (let i = 0; i < palmList.length; i++) {
          const p = palmList[i];
          if (near(p.x, p.z)) drawMesh(palmMesh, p.x, p.y, p.z, 0, p.rot, 0, p.s, p.s, p.s, 1.0);
        }
        [[CARAVAN_1, LEN1, 0], [CARAVAN_2, LEN2, 0.45]].forEach(([pts, len, off]) => {
          for (let k = 0; k < 3; k++) {
            const c = sampleRoute(pts, (state.time * 2 / len + off - k * 4.5 / LEN1 + 1) % 1);
            if (near(c.x, c.z)) drawCamelWithLegs(c.x, c.y, c.z, c.yaw, state.time * 5.1 + k * 1.4);
          }
        });
        const gait = player.gait || 0;
        if (state.mounted) {
          drawCamelWithLegs(player.x, player.y, player.z, player.facing, player.walk, gait, 0, true);
          drawHuman(state.outfit, player.x, player.y + 2.38 + Math.abs(Math.sin(player.walk)) * 0.07 * gait, player.z, player.facing, player.walk, gait, true, state.time);
        } else {
          if (near(mountCamel.x, mountCamel.z)) drawCamelWithLegs(mountCamel.x, mountCamel.y, mountCamel.z, mountCamel.yaw, 0, 0, 0);
          drawHuman(state.outfit, player.x, player.y, player.z, player.facing, player.walk, gait, false, state.time);
        }
        for (let i = 0; i < MATERI.npcs.length; i++) {
          const n = MATERI.npcs[i];
          if (near(n.x, n.z)) drawHuman(n.outfit, n.x, getTerrainMeshY(n.x, n.z), n.z, Math.atan2(player.x - n.x, player.z - n.z), 0, 0, false, state.time + i * 1.7);
        }

        inShadowPass = false;
        gl.uniform1f(uWorld.uShadowPass, 0.0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
        gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      }

      function renderFrame() {
        const th = TIME_THEMES[state.timeIdx];
        const isNormal = state.quality === "normal";
        const cullDist = isNormal ? 165 : 95;
        const fdx = cam.tx - cam.x, fdz = cam.tz - cam.z;
        const fl = Math.hypot(fdx, fdz) || 1;
        const fnx = fdx / fl, fnz = fdz / fl;
        shadowPass(th, isNormal);

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.disable(gl.CULL_FACE);

        // STRICT Anti Z-Fighting Mobile 16-bit depth precision!
        M4.perspective(mProj, 0.92, canvas.width / Math.max(1, canvas.height), 0.6, 340.0);
        M4.lookAt(mView, cam.x, cam.y, cam.z, cam.tx, cam.ty, cam.tz, 0, 1, 0);
        M4.multiply(mVP, mProj, mView);

        // 1. Sky Pass
        mViewRot.set(mView); mViewRot[12] = mViewRot[13] = mViewRot[14] = 0;
        gl.depthMask(false); gl.disable(gl.BLEND);
        gl.useProgram(skyProg);
        gl.uniformMatrix4fv(uSky.uProj, false, mProj); gl.uniformMatrix4fv(uSky.uViewRot, false, mViewRot);
        gl.uniform3fv(uSky.uSkyTop, th.skyTop); gl.uniform3fv(uSky.uSkyBot, th.skyBot);
        gl.uniform3fv(uSky.uSunDir, th.sunDir); gl.uniform3fv(uSky.uSunCol, th.sunCol);
        gl.uniform1f(uSky.uIsNight, th.isNight); gl.uniform1f(uSky.uTime, state.time);
        gl.bindBuffer(gl.ARRAY_BUFFER, skyMesh.buf);
        gl.enableVertexAttribArray(uSky.aPos); gl.vertexAttribPointer(uSky.aPos, 3, gl.FLOAT, false, 12, 0);
        gl.drawArrays(gl.TRIANGLES, 0, skyMesh.count);
        gl.depthMask(true);

        // 2. Solid Opaque World Pass (NO BLEND!)
        gl.useProgram(worldProg);
        gl.uniformMatrix4fv(uWorld.uVP, false, mVP);
        gl.uniform3f(uWorld.uCamPos, cam.x, cam.y, cam.z);
        gl.uniform3fv(uWorld.uSunDir, th.sunDir); gl.uniform3fv(uWorld.uSunCol, th.sunCol);
        gl.uniform3fv(uWorld.uHemiSky, th.hemiSky); gl.uniform3fv(uWorld.uHemiGnd, th.hemiGnd);
        gl.uniform3fv(uWorld.uFogCol, th.fog);
        gl.uniform1f(uWorld.uAmb, th.amb); gl.uniform1f(uWorld.uDiff, th.diff);
        gl.uniform1f(uWorld.uTime, state.time); gl.uniform1f(uWorld.uLanternPow, th.lanternPow);
        gl.uniform1f(uWorld.uFogStart, isNormal ? th.fogS : 55.0);
        gl.uniform1f(uWorld.uFogEnd, isNormal ? th.fogE : 148.0);
        gl.uniform1f(uWorld.uRich, isNormal ? 1.0 : 0.0);
        gl.uniform4fv(uWorld.uRoads, flatRoads);
        gl.uniform1f(uWorld.uShadowOn, shadowOn ? 1.0 : 0.0);
        gl.uniformMatrix4fv(uWorld.uLightVP, false, lightVP);
        gl.uniform1i(uWorld.uShadowTex, 0);

        const hm = byId("gua_hira"), bm = byId("bani_saad"), hiraY = getTerrainMeshY(hm.x, hm.z) + 1.4;
        lightArr[0] = hm.x; lightArr[1] = hiraY; lightArr[2] = hm.z + 6.1; lightArr[3] = 2.6 + Math.sin(state.time * 6.5) * 0.3;
        lightArr[4] = bm.x - 2; lightArr[5] = getTerrainMeshY(bm.x - 2, bm.z) + 0.8; lightArr[6] = bm.z; lightArr[7] = 2.0;
        lightArr[8] = 0; lightArr[9] = getTerrainMeshY(0, 0) + 4.4; lightArr[10] = 0; lightArr[11] = 1.8;
        lightArr[12] = player.x; lightArr[13] = player.y + 1.5; lightArr[14] = player.z; lightArr[15] = th.isNight ? 1.4 : 0.0;
        gl.uniform4fv(uWorld.uLights, lightArr);

        terrainMesh.forEach(t => { if (Math.hypot(t.x - cam.x, t.z - cam.z) < cullDist + 75) drawMesh(t.mesh, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0); });
        drawMesh(waterMesh, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0);
        drawMesh(staticWorld, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0);

        // Organic Palms with culling & Normal-mode wind sway
        const swayOn = isNormal ? 1.0 : 0.0;
        for (let i = 0; i < palmList.length; i++) {
          const p = palmList[i];
          if (isVisible(p.x, p.z, cullDist, fnx, fnz)) drawMesh(palmMesh, p.x, p.y, p.z, 0, p.rot, 0, p.s, p.s, p.s, swayOn);
        }

        // Marching caravans
        const drawCar = (pts, bt) => {
          for (let k = 0; k < 3; k++) {
            const c = sampleRoute(pts, (bt - k * 4.5 / LEN1 + 1) % 1);
            if (isVisible(c.x, c.z, cullDist, fnx, fnz)) drawCamelWithLegs(c.x, c.y, c.z, c.yaw, state.time * 5.1 + k * 1.4);
          }
        };
        drawCar(CARAVAN_1, state.time * 2 / LEN1);
        if (isNormal) drawCar(CARAVAN_2, state.time * 2 / LEN2 + 0.45);

        // Mountable Camel + Santri Player (100% WebGL1 Procedural)
        const gTarget = player.moving
          ? (state.mounted ? (Math.hypot(player.vx, player.vz) > 4 ? 1.3 : 1) : (Math.hypot(player.vx, player.vz) > 2.4 ? 1.25 : 0.85))
          : 0;
        // transisi halus diam <-> jalan <-> lari
        player.gait = (player.gait || 0) + (gTarget - (player.gait || 0)) * 0.14;
        const gPlayer = player.gait;

        if (state.mounted) {
          mountCamel.x = player.x; mountCamel.z = player.z; mountCamel.y = player.y; mountCamel.yaw = player.facing;
          drawCamelWithLegs(mountCamel.x, mountCamel.y, mountCamel.z, mountCamel.yaw, player.walk, gPlayer, 0, true);
          drawHuman(state.outfit, player.x, player.y + 2.38 + Math.abs(Math.sin(player.walk)) * 0.07 * gPlayer, player.z, player.facing, player.walk, gPlayer, true, state.time);
        } else {
          if (isVisible(mountCamel.x, mountCamel.z, cullDist, fnx, fnz)) drawCamelWithLegs(mountCamel.x, mountCamel.y, mountCamel.z, mountCamel.yaw, 0, 0, 0);
          drawHuman(state.outfit, player.x, player.y, player.z, player.facing, player.walk, gPlayer, false, state.time);
        }

        // Scrolls
        for (let i = 0; i < state.scrolls.length; i++) {
          const s = state.scrolls[i];
          if (!s.got && isVisible(s.x, s.z, cullDist, fnx, fnz)) {
            drawMesh(units.scroll, s.x, getTerrainMeshY(s.x, s.z) + 1.15 + Math.sin(state.time * 2.6 + i) * 0.2, s.z, 0.18, state.time * 1.4 + i, 0, 1, 1, 1, 0);
          }
        }

        // NPCs
        for (let i = 0; i < MATERI.npcs.length; i++) {
          const n = MATERI.npcs[i];
          if (isVisible(n.x, n.z, cullDist, fnx, fnz)) {
            drawHuman(n.outfit, n.x, getTerrainMeshY(n.x, n.z), n.z, Math.atan2(player.x - n.x, player.z - n.z), 0, 0, false, state.time + i * 1.7);
          }
        }

        // 3. Last Pass: Contact Shadows, Footprints, Dust & Pin Beacon
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);

        gl.useProgram(partProg);
        gl.uniformMatrix4fv(uPart.uVP, false, mVP);
        gl.bindBuffer(gl.ARRAY_BUFFER, units.quadBuf);
        gl.enableVertexAttribArray(uPart.aCorner); gl.vertexAttribPointer(uPart.aCorner, 2, gl.FLOAT, false, 0, 0);

        const sR = th.isNight ? 0.04 : 0.16, sG = th.isNight ? 0.06 : 0.10, sB = th.isNight ? 0.12 : 0.05;
        const shMul = (th.isNight ? 0.48 : (th.name === "Siang" ? 0.88 : 0.78)) * (shadowOn ? 0.5 : 1.0);
        const shOX = -th.sunDir[0] * 0.18, shOZ = -th.sunDir[2] * 0.18;

        // bayangan tempel lama dimatikan bila shadow map aktif
        for (let i = 0; !shadowOn && i < STATIC_SHADOWS.length; i++) {
          const sd = STATIC_SHADOWS[i];
          if (isVisible(sd[0], sd[2], cullDist, fnx, fnz)) {
            drawShadow(sd[0], sd[1], sd[2], sd[3], sd[4], sd[5], sd[6] * shMul, sd[7], sR, sG, sB);
          }
        }
        for (let i = 0; i < palmList.length; i++) {
          const p = palmList[i];
          if (isVisible(p.x, p.z, cullDist, fnx, fnz)) {
            drawShadow(p.x + shOX * 2.2, p.y + 0.02, p.z + shOZ * 2.2, 2.05 * p.s, 1.0, 0, 0.24 * shMul, 0.0, sR, sG, sB);
          }
        }
        for (let k = 0; k < 3; k++) {
          const c1 = sampleRoute(CARAVAN_1, (state.time * 2 / LEN1 - k * 4.5 / LEN1 + 1) % 1);
          if (isVisible(c1.x, c1.z, cullDist, fnx, fnz)) drawShadow(c1.x + shOX, c1.y + 0.02, c1.z + shOZ, 1.08, 1.72, c1.yaw, 0.34 * shMul, 0.0, sR, sG, sB);
          if (isNormal) {
            const c2 = sampleRoute(CARAVAN_2, (state.time * 2 / LEN2 + 0.45 - k * 4.5 / LEN2 + 1) % 1);
            if (isVisible(c2.x, c2.z, cullDist, fnx, fnz)) drawShadow(c2.x + shOX, c2.y + 0.02, c2.z + shOZ, 1.08, 1.72, c2.yaw, 0.34 * shMul, 0.0, sR, sG, sB);
          }
        }
        if (state.mounted) {
          drawShadow(player.x + shOX, player.y + 0.05, player.z + shOZ, 1.08, 1.72, player.facing, 0.36 * shMul, 0.0, sR, sG, sB);
        } else {
          if (isVisible(mountCamel.x, mountCamel.z, cullDist, fnx, fnz)) drawShadow(mountCamel.x + shOX, mountCamel.y + 0.05, mountCamel.z + shOZ, 1.08, 1.72, mountCamel.yaw, 0.34 * shMul, 0.0, sR, sG, sB);
          drawShadow(player.x + shOX * 0.8, player.y + 0.05, player.z + shOZ * 0.8, 0.68, 1.0, player.facing, 0.34 * shMul, 0.0, sR, sG, sB);
        }
        for (let i = 0; i < state.scrolls.length; i++) {
          const s = state.scrolls[i];
          if (!s.got && isVisible(s.x, s.z, cullDist, fnx, fnz)) {
            const bob = Math.sin(state.time * 2.6 + i);
            drawShadow(s.x, getTerrainMeshY(s.x, s.z) + 0.02, s.z, 0.58 - bob * 0.07, 1.0, 0, (0.22 - bob * 0.04) * shMul, 0.0, sR, sG, sB);
          }
        }
        for (let i = 0; i < MATERI.npcs.length; i++) {
          const n = MATERI.npcs[i];
          if (isVisible(n.x, n.z, cullDist, fnx, fnz)) {
            drawShadow(n.x + shOX * 0.8, getTerrainMeshY(n.x, n.z) + 0.02, n.z + shOZ * 0.8, 0.66, 1.0, 0, 0.32 * shMul, 0.0, sR, sG, sB);
          }
        }

        if (footprints.length > 0 || dust.length > 0) {
          for (let i = 0; i < footprints.length; i++) {
            const f = footprints[i];
            drawShadow(f.x, f.y, f.z, f.size, f.stretch, f.yaw, clamp(f.life / 8.0, 0, 1) * 0.55, f.shape, 0.30, 0.19, 0.09);
          }
          gl.uniform2f(uPart.uSlope, 0, 0);
          for (let i = 0; i < dust.length; i++) {
            const pt = dust[i];
            gl.uniform3f(uPart.uPos, pt.x, pt.y, pt.z);
            gl.uniform1f(uPart.uSize, pt.size);
            gl.uniform1f(uPart.uStretch, 1.0);
            gl.uniform1f(uPart.uYaw, 0);
            gl.uniform1f(uPart.uFlat, 0.0);
            gl.uniform1f(uPart.uShape, 0.0);
            gl.uniform4f(uPart.uColor, pt.r, pt.g, pt.b, (pt.life / pt.maxLife) * pt.alpha);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
          }
        }

        if (state.pin) {
          gl.useProgram(worldProg);
          drawMesh(units.beacon, state.pin.x, getTerrainMeshY(state.pin.x, state.pin.z), state.pin.z, 0, state.time, 0, 1, 1, 1, 0);
        }

        // Restore strict WebGL state
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        updateLabels();
      }

      /* =====================================================================
         6. SAFE-ZONE CLAMPED 3D LABELS (Never overlaps X, Radar, or Dock!)
         ===================================================================== */
      const labelsLayer = document.getElementById("labelsLayer");
      const labelEls = MATERI.monuments.map(m => {
        const el = document.createElement("div");
        el.className = "world-label";
        el.innerHTML = `<span class="dot"></span><span>${m.short}</span>`;
        labelsLayer.appendChild(el);
        return el;
      });

      function updateLabels() {
        const w = window.innerWidth, h = window.innerHeight;
        const placed = [];
        for (let i = 0; i < MATERI.monuments.length; i++) {
          const m = MATERI.monuments[i], el = labelEls[i];
          const wy = getTerrainMeshY(m.x, m.z) + m.labelH;
          const cx = mVP[0] * m.x + mVP[4] * wy + mVP[8] * m.z + mVP[12];
          const cy = mVP[1] * m.x + mVP[5] * wy + mVP[9] * m.z + mVP[13];
          const cw = mVP[3] * m.x + mVP[7] * wy + mVP[11] * m.z + mVP[15];
          const dist = Math.hypot(cam.x - m.x, cam.z - m.z);
          if (cw <= 0.1 || dist > 105 || state.mode !== "play") { el.style.opacity = "0"; continue; }
          const sx = (cx / cw * 0.5 + 0.5) * w, sy = (1 - (cy / cw * 0.5 + 0.5)) * h;
          // Strict safe-zone clamping!
          if (sx < 40 || sx > w - 40 || sy < 30 || sy > h - 96) { el.style.opacity = "0"; continue; }
          if (sx < 86 && sy < 86) { el.style.opacity = "0"; continue; }            // WebView X button
          if (sx > w - 125 && sy < 140) { el.style.opacity = "0"; continue; }      // Radar
          if (sx > w - 70 && sy < 380) { el.style.opacity = "0"; continue; }       // Right Dock
          let hit = false;
          for (let j = 0; j < placed.length; j++) {
            if (Math.abs(placed[j][0] - sx) < 76 && Math.abs(placed[j][1] - sy) < 24) { hit = true; break; }
          }
          if (hit) { el.style.opacity = "0"; continue; }
          placed.push([sx, sy]);
          el.classList.toggle("stamped", !!state.stamped[i]);
          el.style.opacity = String(clamp(1.2 - dist / 105, 0, 0.94));
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }

      /* =====================================================================
         7. COMPASS, RADAR & INTERACTIVE PETA ATLAS KUNO
         ===================================================================== */
      const compassCanvas = document.getElementById("compassCanvas"), cCtx = compassCanvas.getContext("2d");
      const radarCanvas = document.getElementById("radarCanvas"), rCtx = radarCanvas.getContext("2d");
      const atlasCanvas = document.getElementById("atlasCanvas"), aCtx = atlasCanvas.getContext("2d");

      function renderCompass() {
        const w = compassCanvas.width, h = compassCanvas.height;
        if (!w || !h) return;
        cCtx.clearRect(0, 0, w, h);
        const isLight = document.documentElement.getAttribute("data-theme") === "light";
        const baseInk = isLight ? "38,30,22" : "247,241,230";
        const northInk = isLight ? "148,54,32" : "242,196,118";
        const tickCol = isLight ? "rgba(38,30,22,0.28)" : "rgba(247,241,230,0.28)";
        const lw = Math.max(1, h / 24);
        const heading = -cam.yaw, pxPerRad = w / (Math.PI * 0.95);

        // Subtle degree ticks along lower rim
        cCtx.strokeStyle = tickCol;
        cCtx.lineWidth = lw;
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const diff = ((ang - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          const x = w * 0.5 + diff * pxPerRad;
          if (x > 4 && x < w - 4) {
            const major = k % 2 === 0;
            cCtx.beginPath();
            cCtx.moveTo(x, h - (major ? h * 0.24 : h * 0.14));
            cCtx.lineTo(x, h - lw * 0.5);
            cCtx.stroke();
          }
        }

        cCtx.textAlign = "center"; cCtx.textBaseline = "middle";
        cCtx.font = `700 ${Math.round(h * 0.44)}px ui-sans-serif, system-ui, sans-serif`;
        [[0, "U"], [Math.PI * 0.5, "T"], [Math.PI, "S"], [-Math.PI * 0.5, "B"]].forEach(([ang, lbl]) => {
          const diff = ((ang - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          const x = w * 0.5 + diff * pxPerRad;
          if (x > 6 && x < w - 6) {
            const edge = clamp(Math.min(x, w - x) / (w * 0.16), 0, 1);
            cCtx.fillStyle = `rgba(${lbl === "U" ? northInk : baseInk},${(edge * 0.92).toFixed(3)})`;
            cCtx.fillText(lbl, x, h * 0.48);
          }
        });

        let target = state.pin;
        if (!target) {
          let bestD = Infinity;
          MATERI.monuments.forEach((m, i) => {
            if (!state.stamped[i]) {
              const d = Math.hypot(m.x - player.x, m.z - player.z);
              if (d < bestD) { bestD = d; target = { x: m.x, z: m.z, label: m.short }; }
            }
          });
        }
        const distEl = document.getElementById("compassDist");
        if (target) {
          const dx = target.x - player.x, dz = target.z - player.z;
          const tAng = Math.atan2(dx, -dz);
          const diff = ((tAng - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          const x = clamp(w * 0.5 + diff * pxPerRad, h * 0.5, w - h * 0.5);
          cCtx.fillStyle = isLight ? "#b57b28" : "#f0c574";
          cCtx.strokeStyle = isLight ? "#fffaf0" : "#1c150c";
          cCtx.lineWidth = lw * 1.15;
          cCtx.beginPath();
          cCtx.moveTo(x, h * 0.16);
          cCtx.lineTo(x + h * 0.21, h * 0.48);
          cCtx.lineTo(x, h * 0.80);
          cCtx.lineTo(x - h * 0.21, h * 0.48);
          cCtx.closePath();
          cCtx.fill();
          cCtx.stroke();
          distEl.textContent = `${target.label} · ${jarak(player.x, player.z, player.x + dx, player.z + dz)}`;
          distEl.classList.remove("hidden");
        } else distEl.classList.add("hidden");
      }

      const atlas = { zoom: 1, panX: 0, panY: 0, dragging: false, moved: false, lastX: 0, lastY: 0, filter: "all" };

      let atlasParchmentCanvas = null;
      function getAtlasParchment() {
        if (atlasParchmentCanvas) return atlasParchmentCanvas;
        const c = document.createElement("canvas");
        c.width = 180; c.height = 180;
        const g = c.getContext("2d");
        g.fillStyle = "#e8d6b3"; g.fillRect(0, 0, 180, 180);
        let seed = 42197;
        const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        for (let i = 0; i < 14; i++) {
          const x = rnd() * 180, y = rnd() * 180, r = 18 + rnd() * 44;
          const rg = g.createRadialGradient(x, y, 2, x, y, r);
          rg.addColorStop(0, rnd() > 0.45 ? "rgba(148,108,60,0.09)" : "rgba(255,248,228,0.12)");
          rg.addColorStop(1, "rgba(148,108,60,0)");
          g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
        for (let i = 0; i < 420; i++) {
          g.fillStyle = rnd() > 0.5 ? "rgba(110,78,42,0.085)" : "rgba(255,248,232,0.12)";
          g.fillRect(rnd() * 180, rnd() * 180, 1 + rnd() * 2, 1);
        }
        g.strokeStyle = "rgba(128,94,54,0.06)"; g.lineWidth = 0.7;
        for (let i = 0; i < 44; i++) {
          const x = rnd() * 180, y = rnd() * 180, len = 8 + rnd() * 18, a = (rnd() - 0.5) * 0.8;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
        }
        atlasParchmentCanvas = c;
        return c;
      }

      const ATLAS_HILLS = [[21.8,40.6],[20,41.5],[18,43],[16,44],[24.9,39.2],[27.5,36.5],[23,57.5],[15.8,49]].map(([a,o]) => [...latLonToWorld(a, o), 1]);
      const ATLAS_DUNES = [[19,48],[20,51],[19,54],[22,46],[28,42],[29,40]].map(([a,o]) => [...latLonToWorld(a, o), 1.1]);
      const ATLAS_LABEL_DIRS = {
        kabah: ["left", "top", "bottom", "right"],
        maulid: ["right", "bottom", "top", "left"],
        bani_saad: ["right", "top", "bottom", "left"],
        abwa: ["left", "top", "bottom", "right"],
        bushra: ["top", "right", "left", "bottom"],
        gua_hira: ["top", "right", "left", "bottom"],
        darul_arqam: ["left", "bottom", "top", "right"],
        gua_tsur: ["bottom", "right", "left", "top"]
      };

      function pillPath(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function drawAtlasHill(ctx, x, y, sc) {
        const w = 13 * sc, h = 10 * sc;
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = "rgba(92,62,28,0.16)";
        ctx.beginPath(); ctx.ellipse(2 * sc, 1 * sc, w * 0.95, 2.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 0.35, -h * 0.65, 0, -h); ctx.lineTo(w * 0.14, 0); ctx.closePath();
        ctx.fillStyle = "rgba(229,204,156,0.88)"; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -h); ctx.quadraticCurveTo(w * 0.42, -h * 0.60, w, 0); ctx.lineTo(w * 0.08, 0); ctx.closePath();
        ctx.fillStyle = "rgba(156,118,72,0.68)"; ctx.fill();
        ctx.strokeStyle = "rgba(68,44,20,0.52)"; ctx.lineWidth = Math.max(0.7, 0.85 * sc);
        for (let k = 1; k <= 3; k++) {
          const t = k / 4;
          ctx.beginPath();
          ctx.moveTo(w * 0.12 * t, -h * (1 - t * 0.72));
          ctx.lineTo(w * 0.12 * t + w * 0.44 * (0.45 + t * 0.48), -h * 0.08 * (1 - t));
          ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 0.35, -h * 0.65, 0, -h); ctx.quadraticCurveTo(w * 0.42, -h * 0.60, w, 0);
        ctx.strokeStyle = "rgba(64,42,20,0.72)"; ctx.lineWidth = Math.max(0.9, 1.15 * sc); ctx.stroke();
        ctx.restore();
      }

      function drawAtlasDhow(ctx, x, y, sc) {
        ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
        ctx.strokeStyle = "rgba(244,235,212,0.34)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-11, 4.5); ctx.quadraticCurveTo(-5, 6.2, 0, 4.5); ctx.quadraticCurveTo(5, 6.2, 11, 4.5); ctx.stroke();
        ctx.fillStyle = "#5c3b20"; ctx.strokeStyle = "#2b1b0e"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(5.5, 3.8); ctx.lineTo(-5, 3.8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -13); ctx.stroke();
        ctx.fillStyle = "#f5ecd6"; ctx.strokeStyle = "rgba(74,52,28,0.58)"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-1, -12.5); ctx.quadraticCurveTo(9, -8, 6.5, -1.5); ctx.lineTo(-1, -2.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      function drawCompassRose(ctx, cx, cy, r) {
        ctx.save(); ctx.translate(cx, cy);
        ctx.fillStyle = "rgba(32,58,72,0.46)";
        ctx.beginPath(); ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(232,202,138,0.72)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.save(); ctx.rotate(Math.PI / 4 + i * Math.PI / 2);
          ctx.beginPath(); ctx.moveTo(0, -r * 0.72); ctx.lineTo(r * 0.13, 0); ctx.lineTo(0, 0); ctx.closePath();
          ctx.fillStyle = "#c99b4a"; ctx.fill();
          ctx.beginPath(); ctx.moveTo(0, -r * 0.72); ctx.lineTo(-r * 0.13, 0); ctx.lineTo(0, 0); ctx.closePath();
          ctx.fillStyle = "#4d331a"; ctx.fill();
          ctx.restore();
        }
        for (let i = 0; i < 4; i++) {
          ctx.save(); ctx.rotate(i * Math.PI / 2);
          ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.18, 0); ctx.lineTo(0, 0); ctx.closePath();
          ctx.fillStyle = i === 0 ? "#e6c47a" : "#d8b468"; ctx.fill();
          ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(-r * 0.18, 0); ctx.lineTo(0, 0); ctx.closePath();
          ctx.fillStyle = i === 0 ? "#8a2d1f" : "#3a2514"; ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "#f4e6c4"; ctx.strokeStyle = "#3a2514"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f6ebd0"; ctx.font = `700 ${Math.max(8, Math.round(r * 0.30))}px Georgia, serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("U", 0, -r * 1.28); ctx.fillText("S", 0, r * 1.28);
        ctx.fillText("T", r * 1.28, 1); ctx.fillText("B", -r * 1.28, 1);
        ctx.restore();
      }

      function drawAtlasMonumentGlyph(ctx, id, x, y, r) {
        ctx.save(); ctx.translate(x, y); ctx.fillStyle = "#fff6e0";
        if (id === "kabah") {
          const s = r * 0.62;
          ctx.fillStyle = "#1c1712"; ctx.fillRect(-s, -s, s * 2, s * 2);
          ctx.fillStyle = "#e0b65c"; ctx.fillRect(-s, -s * 0.45, s * 2, s * 0.36);
        } else if (id === "gua_hira" || id === "gua_tsur") {
          ctx.beginPath(); ctx.moveTo(-r * 0.68, r * 0.48); ctx.lineTo(0, -r * 0.62); ctx.lineTo(r * 0.68, r * 0.48); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#4d3218"; ctx.beginPath(); ctx.arc(0, r * 0.32, r * 0.22, Math.PI, 0); ctx.lineTo(r * 0.22, r * 0.48); ctx.lineTo(-r * 0.22, r * 0.48); ctx.closePath(); ctx.fill();
        } else if (id === "bani_saad") {
          ctx.strokeStyle = "#fff6e0"; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(0, r * 0.54); ctx.lineTo(0, -r * 0.14); ctx.stroke();
          ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.18, r * 0.24, Math.PI, 0.2); ctx.arc(r * 0.25, -r * 0.18, r * 0.24, Math.PI * 0.8, 0); ctx.fill();
        } else if (id === "abwa") {
          ctx.fillRect(-r * 0.54, -r * 0.12, r * 1.08, r * 0.50);
          ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.34, Math.PI, 0); ctx.fill();
        } else {
          ctx.fillRect(-r * 0.50, -r * 0.04, r * 1.00, r * 0.52);
          ctx.beginPath(); ctx.arc(0, -r * 0.04, r * 0.40, Math.PI, 0); ctx.fill();
        }
        ctx.restore();
      }

      function renderRadar() {
        const size = radarCanvas.width;
        if (!size) return;
        const s = size / 440;
        rCtx.clearRect(0, 0, size, size);
        const pg = rCtx.createRadialGradient(size * 0.65, size * 0.45, size * 0.08, size * 0.5, size * 0.5, size * 0.65);
        pg.addColorStop(0, "#ede0c4"); pg.addColorStop(1, "#cfb58a");
        rCtx.fillStyle = pg; rCtx.fillRect(0, 0, size, size);
        rCtx.fillStyle = "#3c697a"; rCtx.fillRect(0, 0, size, size);
        rCtx.save(); rCtx.translate(size * 0.5 - player.x * s, size * 0.5 - player.z * s);
        rCtx.beginPath(); LANDS.forEach(L => { L.forEach((p, i) => rCtx[i ? "lineTo" : "moveTo"](p[0] * s, p[1] * s)); rCtx.closePath(); });
        rCtx.fillStyle = pg; rCtx.fill();
        rCtx.strokeStyle = "rgba(182,212,212,0.5)"; rCtx.lineWidth = Math.max(1.5, size * 0.025); rCtx.stroke();
        rCtx.strokeStyle = "#4d351e"; rCtx.lineWidth = Math.max(1, size * 0.012); rCtx.stroke();
        rCtx.strokeStyle = "rgba(86,58,28,0.44)"; rCtx.lineWidth = Math.max(1.1, size * 0.013); rCtx.setLineDash([3, 3]);
        MATERI.roads.forEach(r => { rCtx.beginPath(); rCtx.moveTo(r[0] * s, r[1] * s); rCtx.lineTo(r[2] * s, r[3] * s); rCtx.stroke(); });
        rCtx.setLineDash([]);
        MATERI.monuments.forEach((m, i) => {
          rCtx.fillStyle = state.stamped[i] ? "#1f6b53" : "#a8691e";
          rCtx.strokeStyle = "#fff6e0"; rCtx.lineWidth = Math.max(0.8, size * 0.012);
          rCtx.beginPath(); rCtx.arc(m.x * s, m.z * s, size * 0.036, 0, Math.PI * 2); rCtx.fill(); rCtx.stroke();
        });
        if (state.pin) {
          rCtx.fillStyle = "#a82d1f"; rCtx.strokeStyle = "#fff6e0"; rCtx.lineWidth = Math.max(0.8, size * 0.012);
          rCtx.beginPath(); rCtx.arc(state.pin.x * s, state.pin.z * s, size * 0.04, 0, Math.PI * 2); rCtx.fill(); rCtx.stroke();
        }
        const px = player.x * s, py = player.z * s;
        const pAng = Math.atan2(Math.cos(player.facing), Math.sin(player.facing));
        rCtx.save(); rCtx.translate(px, py); rCtx.rotate(pAng);
        rCtx.fillStyle = "#1c1814"; rCtx.strokeStyle = "#fffaf0"; rCtx.lineWidth = Math.max(1.2, size * 0.018);
        rCtx.beginPath(); rCtx.moveTo(size * 0.062, 0); rCtx.lineTo(-size * 0.042, -size * 0.04); rCtx.lineTo(-size * 0.022, 0); rCtx.lineTo(-size * 0.042, size * 0.04); rCtx.closePath(); rCtx.fill(); rCtx.stroke();
        rCtx.restore();
        rCtx.restore();
      }

      function atlasW2S(wx, wz, cw, ch) {
        const s = (Math.min(cw, ch) / 1665) * atlas.zoom;
        return { x: cw * 0.5 + (wx - atlas.panX) * s, y: ch * 0.5 + (wz - atlas.panY) * s };
      }
      function atlasS2W(sx, sy, cw, ch) {
        const s = (Math.min(cw, ch) / 1665) * atlas.zoom;
        return { x: atlas.panX + (sx - cw * 0.5) / s, z: atlas.panY + (sy - ch * 0.5) / s };
      }
      function renderAtlas() {
        if (document.getElementById("atlasModal").classList.contains("hidden")) return;
        const r = atlasCanvas.parentElement.getBoundingClientRect();
        const cw = r.width, ch = r.height;
        if (!cw || !ch) return;
        const scalePx = (Math.min(cw, ch) / 1665) * atlas.zoom;
        aCtx.clearRect(0, 0, cw, ch);
        aCtx.fillStyle = "#4b7b89"; aCtx.fillRect(0, 0, cw, ch);
        aCtx.beginPath(); LANDS.forEach(L => { L.forEach((v, i) => { const p = atlasW2S(v[0], v[1], cw, ch); aCtx[i ? "lineTo" : "moveTo"](p.x, p.y); }); aCtx.closePath(); });
        aCtx.fillStyle = aCtx.createPattern(getAtlasParchment(), "repeat") || "#e8d6b3"; aCtx.fill();
        aCtx.save(); aCtx.clip();
        ZONES.forEach(q => { const p = atlasW2S(q.p[0], q.p[1], cw, ch), rr = q.r * scalePx * 1.4, g = aCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr), c = q.c.map(v => v * 255 | 0).join(",");
          g.addColorStop(0, `rgba(${c},.55)`); g.addColorStop(1, `rgba(${c},0)`); aCtx.fillStyle = g; aCtx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2); });
        aCtx.restore();
        aCtx.strokeStyle = "#3f2c18"; aCtx.lineWidth = 1.6; aCtx.stroke();

        // 4. Antique graticule & portolan rhumb lines
        const crR = cw >= 620 ? 34 : 25;
        const crX = crR + 24, crY = crR + 26;
        aCtx.save();
        aCtx.strokeStyle = "rgba(86,58,28,0.10)"; aCtx.lineWidth = 0.85; aCtx.setLineDash([4, 6]);
        for (let g = -90; g <= 90; g += 30) {
          const v = atlasW2S(g, 0, cw, ch).x, h = atlasW2S(0, g, cw, ch).y;
          if (v > 0 && v < cw) { aCtx.beginPath(); aCtx.moveTo(v, 0); aCtx.lineTo(v, ch); aCtx.stroke(); }
          if (h > 0 && h < ch) { aCtx.beginPath(); aCtx.moveTo(0, h); aCtx.lineTo(cw, h); aCtx.stroke(); }
        }
        aCtx.setLineDash([]);
        aCtx.strokeStyle = "rgba(72,48,24,0.09)"; aCtx.lineWidth = 0.8;
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          aCtx.beginPath(); aCtx.moveTo(crX, crY); aCtx.lineTo(crX + Math.cos(ang) * Math.max(cw, ch) * 1.4, crY + Math.sin(ang) * Math.max(cw, ch) * 1.4); aCtx.stroke();
        }
        aCtx.restore();

        // 5. Wind-blown sand dunes & hachured mountain relief
        const duneSc = clamp(Math.sqrt(atlas.zoom), 0.75, 1.35);
        aCtx.save();
        ATLAS_DUNES.forEach(([dx, dz, ds]) => {
          const p = atlasW2S(dx, dz, cw, ch);
          if (p.x < -30 || p.x > cw + 30 || p.y < -20 || p.y > ch + 20) return;
          const dw = 15 * ds * duneSc;
          aCtx.strokeStyle = "rgba(255,248,228,0.48)"; aCtx.lineWidth = 1.6;
          aCtx.beginPath(); aCtx.moveTo(p.x - dw, p.y); aCtx.quadraticCurveTo(p.x - dw * 0.2, p.y - 4.5, p.x + dw, p.y + 1); aCtx.stroke();
          aCtx.strokeStyle = "rgba(132,94,52,0.28)"; aCtx.lineWidth = 1.0;
          aCtx.beginPath(); aCtx.moveTo(p.x - dw, p.y + 1.4); aCtx.quadraticCurveTo(p.x - dw * 0.2, p.y - 3.0, p.x + dw, p.y + 2.4); aCtx.stroke();
        });
        aCtx.restore();
        ATLAS_HILLS.forEach(([hx, hz, hs]) => {
          const p = atlasW2S(hx, hz, cw, ch);
          if (p.x > -36 && p.x < cw + 36 && p.y > -30 && p.y < ch + 30) {
            drawAtlasHill(aCtx, p.x, p.y, hs * clamp(Math.sqrt(atlas.zoom), 0.75, 1.32));
          }
        });

        // 6. Regional engraved calligraphy labels
        const drawRegion = (wx, wz, lat, arb, rot, col) => {
          const p = atlasW2S(wx, wz, cw, ch);
          if (p.x < -80 || p.x > cw + 80 || p.y < -40 || p.y > ch + 40) return;
          aCtx.save(); aCtx.translate(p.x, p.y); if (rot) aCtx.rotate(rot);
          aCtx.textAlign = "center"; aCtx.textBaseline = "middle"; aCtx.fillStyle = col;
          aCtx.font = `italic 600 ${Math.round(clamp(13 * Math.sqrt(atlas.zoom), 10, 17))}px Georgia, serif`;
          aCtx.fillText(lat, 0, -7);
          aCtx.font = `${Math.round(clamp(14 * Math.sqrt(atlas.zoom), 11, 18))}px "Traditional Arabic", Georgia, serif`;
          aCtx.fillText(arb, 0, 9);
          aCtx.restore();
        };
        [[19.3,38.6,"LAUT MERAH","البحر الأحمر"],[28.8,51.2,"TELUK PERSIA","الخليج"],[11.4,48.2,"TELUK ADEN","خليج عدن"],[15,59,"LAUT ARAB","بحر العرب"],[22.8,40.2,"HIJAZ","الحجاز"],[26,43.5,"NAJD","نجد"],[20.0,50.6,"RUB' AL-KHALI","الربع الخالي"],[16.4,48.3,"HADRAMAUT & YAMAN","حضرموت واليمن"],[21.9,56.6,"OMAN","عمان"],[34,39,"SYAM","الشام"]]
          .forEach(([a, o, l, ar]) => { const p = latLonToWorld(a, o); drawRegion(p[0], p[1], l, ar, 0, "rgba(60,36,14,0.6)"); });

        // 7. Layered caravan routes
        aCtx.save(); aCtx.lineCap = "round";
        MATERI.roads.forEach(rd => {
          const a = atlasW2S(rd[0], rd[1], cw, ch), b = atlasW2S(rd[2], rd[3], cw, ch);
          aCtx.strokeStyle = "rgba(255,248,228,0.50)"; aCtx.lineWidth = 6; aCtx.beginPath(); aCtx.moveTo(a.x, a.y); aCtx.lineTo(b.x, b.y); aCtx.stroke();
          aCtx.strokeStyle = "rgba(156,112,62,0.28)"; aCtx.lineWidth = 3; aCtx.beginPath(); aCtx.moveTo(a.x, a.y); aCtx.lineTo(b.x, b.y); aCtx.stroke();
        });
        aCtx.strokeStyle = "#5c3d1e"; aCtx.lineWidth = 1.7; aCtx.setLineDash([7, 5]);
        MATERI.roads.forEach(rd => {
          const a = atlasW2S(rd[0], rd[1], cw, ch), b = atlasW2S(rd[2], rd[3], cw, ch);
          aCtx.beginPath(); aCtx.moveTo(a.x, a.y); aCtx.lineTo(b.x, b.y); aCtx.stroke();
        });
        if (state.pin) {
          const a = atlasW2S(player.x, player.z, cw, ch), b = atlasW2S(state.pin.x, state.pin.z, cw, ch);
          aCtx.strokeStyle = "rgba(168,45,31,0.74)"; aCtx.lineWidth = 2; aCtx.setLineDash([4, 5]);
          aCtx.beginPath(); aCtx.moveTo(a.x, a.y); aCtx.lineTo(b.x, b.y); aCtx.stroke();
        }
        aCtx.restore();

        // 8. Collect obstacle boxes & draw scrolls
        const obs = [{ x: crX - crR * 1.45, y: crY - crR * 1.45, w: crR * 2.9, h: crR * 2.9 }];
        if (atlas.filter === "all" || atlas.filter === "scrolls") {
          state.scrolls.forEach(s => {
            if (s.got) return;
            const p = atlasW2S(s.x, s.z, cw, ch);
            obs.push({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 });
            aCtx.save(); aCtx.translate(p.x, p.y); aCtx.rotate(Math.PI * 0.25);
            aCtx.fillStyle = "#e0b354"; aCtx.strokeStyle = "#3a2514"; aCtx.lineWidth = 1.1;
            aCtx.fillRect(-3.8, -3.8, 7.6, 7.6); aCtx.strokeRect(-3.8, -3.8, 7.6, 7.6);
            aCtx.restore();
            aCtx.fillStyle = "#fff6de"; aCtx.beginPath(); aCtx.arc(p.x, p.y, 1.3, 0, Math.PI * 2); aCtx.fill();
          });
        }

        // 9. Draw monument medallions & reserve boxes before drawing labels
        const monPts = [];
        const mr = clamp(9.5 * Math.sqrt(atlas.zoom), 8.2, 12);
        if (atlas.filter === "all" || atlas.filter === "monuments") {
          MATERI.monuments.forEach((m, i) => {
            const p = atlasW2S(m.x, m.z, cw, ch);
            monPts.push({ m, i, p });
            obs.push({ x: p.x - mr - 3, y: p.y - mr - 3, w: (mr + 3) * 2, h: (mr + 3) * 2 });
            aCtx.fillStyle = "rgba(48,30,12,0.26)";
            aCtx.beginPath(); aCtx.ellipse(p.x + 1.5, p.y + 3, mr, mr * 0.85, 0, 0, Math.PI * 2); aCtx.fill();
            aCtx.fillStyle = state.stamped[i] ? "#1b5e47" : "#a8681f";
            aCtx.strokeStyle = state.stamped[i] ? "#e8c87e" : "#fff6e2";
            aCtx.lineWidth = 2.0;
            aCtx.beginPath(); aCtx.arc(p.x, p.y, mr, 0, Math.PI * 2); aCtx.fill(); aCtx.stroke();
            if (state.stamped[i]) {
              aCtx.strokeStyle = "#f4e8c4"; aCtx.lineWidth = 1.9; aCtx.lineCap = "round"; aCtx.lineJoin = "round";
              aCtx.beginPath(); aCtx.moveTo(p.x - 3.6, p.y + 0.3); aCtx.lineTo(p.x - 1.0, p.y + 3.0); aCtx.lineTo(p.x + 4.0, p.y - 2.8); aCtx.stroke();
            } else {
              drawAtlasMonumentGlyph(aCtx, m.id, p.x, p.y, mr * 0.86);
            }
          });
        }

        // 10. Non-overlapping antique monument label pills
        const usedLabels = [];
        const overlapArea = (a, b) => {
          const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
          const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
          return ix * iy;
        };
        aCtx.font = "700 11px Georgia, serif"; aCtx.textAlign = "center"; aCtx.textBaseline = "middle";
        monPts.forEach(({ m, i, p }) => {
          const tw = aCtx.measureText(m.short).width;
          const pw = tw + 12, ph = 18;
          const dirs = ATLAS_LABEL_DIRS[m.id] || ["top", "bottom", "right", "left"];
          let best = null, bestPen = Infinity;
          dirs.forEach((dir, idx) => {
            let lx = p.x - pw * 0.5, ly = p.y - mr - 5 - ph;
            if (dir === "bottom") { ly = p.y + mr + 5; }
            else if (dir === "left") { lx = p.x - mr - 6 - pw; ly = p.y - ph * 0.5; }
            else if (dir === "right") { lx = p.x + mr + 6; ly = p.y - ph * 0.5; }
            const box = { x: lx, y: ly, w: pw, h: ph };
            let pen = idx * 12;
            if (lx < 16 || lx + pw > cw - 16 || ly < 16 || ly + ph > ch - 16) pen += 900;
            obs.forEach(o => { pen += overlapArea(box, o) * 3; });
            usedLabels.forEach(o => { pen += overlapArea(box, o) * 8; });
            if (pen < bestPen) { bestPen = pen; best = box; }
          });
          if (bestPen > 500 && atlas.zoom < 5) return;
          usedLabels.push(best);
          pillPath(aCtx, best.x, best.y, best.w, best.h, 6);
          aCtx.fillStyle = state.stamped[i] ? "rgba(232,242,232,0.92)" : "rgba(248,238,214,0.90)";
          aCtx.fill();
          aCtx.strokeStyle = state.stamped[i] ? "rgba(31,107,83,0.48)" : "rgba(116,80,38,0.42)";
          aCtx.lineWidth = 1; aCtx.stroke();
          aCtx.fillStyle = state.stamped[i] ? "#164836" : "#2b1d10";
          aCtx.fillText(m.short, best.x + best.w * 0.5, best.y + best.h * 0.52);
        });

        // 11. Pin & directional player marker
        if (state.pin) {
          const p = atlasW2S(state.pin.x, state.pin.z, cw, ch);
          aCtx.fillStyle = "rgba(168,45,31,0.22)"; aCtx.beginPath(); aCtx.arc(p.x, p.y, 12, 0, Math.PI * 2); aCtx.fill();
          aCtx.fillStyle = "#a82d1f"; aCtx.strokeStyle = "#fff6e2"; aCtx.lineWidth = 2;
          aCtx.beginPath(); aCtx.arc(p.x, p.y, 6, 0, Math.PI * 2); aCtx.fill(); aCtx.stroke();
        }
        const pp = atlasW2S(player.x, player.z, cw, ch);
        const pAng = Math.atan2(Math.cos(player.facing), Math.sin(player.facing));
        aCtx.save(); aCtx.translate(pp.x, pp.y);
        aCtx.fillStyle = "rgba(28,24,20,0.20)"; aCtx.beginPath(); aCtx.arc(0, 0, 12, 0, Math.PI * 2); aCtx.fill();
        aCtx.rotate(pAng);
        aCtx.fillStyle = "#1c1814"; aCtx.strokeStyle = "#fffaf0"; aCtx.lineWidth = 2;
        aCtx.beginPath(); aCtx.moveTo(9, 0); aCtx.lineTo(-6.5, -6); aCtx.lineTo(-3.5, 0); aCtx.lineTo(-6.5, 6); aCtx.closePath(); aCtx.fill(); aCtx.stroke();
        aCtx.restore();

        // 12. Aged vignette, compass rose, antique double border & scale bar
        const vg = aCtx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.36, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
        vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(58,36,16,0.28)");
        aCtx.fillStyle = vg; aCtx.fillRect(0, 0, cw, ch);

        drawCompassRose(aCtx, crX, crY, crR);

        // Degree-tick double frame border
        aCtx.strokeStyle = "#5a3c1d"; aCtx.lineWidth = 2; aCtx.strokeRect(5, 5, cw - 10, ch - 10);
        aCtx.strokeStyle = "#5a3c1d"; aCtx.lineWidth = 1; aCtx.strokeRect(11, 11, cw - 22, ch - 22);
        const tickLen = 28;
        for (let tx = 11; tx < cw - 11; tx += tickLen * 2) {
          const wTick = Math.min(tickLen, cw - 11 - tx);
          aCtx.fillStyle = "#4d331a";
          aCtx.fillRect(tx, 6, wTick, 4); aCtx.fillRect(tx, ch - 10, wTick, 4);
        }
        for (let ty = 11; ty < ch - 11; ty += tickLen * 2) {
          const hTick = Math.min(tickLen, ch - 11 - ty);
          aCtx.fillStyle = "#4d331a";
          aCtx.fillRect(6, ty, 4, hTick); aCtx.fillRect(cw - 10, ty, 4, hTick);
        }

        // Scale bar (desktop bottom-right, avoids atlasSheet on narrow mobile)
        if (false) { /* skala non-linear: jarak ditampilkan dalam km */
          const barW = 50 * scalePx;
          if (barW > 45 && barW < 240) {
            const bx = cw - 26 - barW, by = ch - 26;
            pillPath(aCtx, bx - 10, by - 18, barW + 20, 30, 6);
            aCtx.fillStyle = "rgba(248,238,214,0.86)"; aCtx.fill();
            aCtx.strokeStyle = "rgba(90,60,29,0.38)"; aCtx.lineWidth = 1; aCtx.stroke();
            aCtx.fillStyle = "#3f2c18"; aCtx.fillRect(bx, by, barW * 0.5, 4);
            aCtx.fillStyle = "#e8d6b3"; aCtx.fillRect(bx + barW * 0.5, by, barW * 0.5, 4);
            aCtx.strokeStyle = "#3f2c18"; aCtx.strokeRect(bx, by, barW, 4);
            aCtx.fillStyle = "#2b1d10"; aCtx.font = "600 9.5px Georgia, serif";
            aCtx.textAlign = "center"; aCtx.textBaseline = "bottom";
            aCtx.fillText("0", bx, by - 2); aCtx.fillText("25 m", bx + barW * 0.5, by - 2); aCtx.fillText("50 m", bx + barW, by - 2);
          }
        }
      }

      /* =====================================================================
         8. UI, MODALS, BRANCHING NPC, JOURNAL, POSTCARD & QUALITY
         ===================================================================== */
      let toastTimer = null;
      function showToast(msg) {
        const el = document.getElementById("toast");
        el.textContent = msg; el.classList.remove("hidden");
        clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add("hidden"), 2400);
      }

      function applyTheme() {
        document.documentElement.setAttribute("data-theme", TIME_THEMES[state.timeIdx].lightUI ? "light" : "dark");
      }

      function updateQualityUI() {
        const isN = state.quality === "normal";
        const label = isN ? "Normal" : "Ringan";
        document.getElementById("btnQuality").textContent = isN ? "N" : "R";
        document.getElementById("tipQuality").textContent = `Grafis: ${label}`;
        document.getElementById("btnPopQuality").textContent = `Grafis: ${label}`;
        document.getElementById("btnStartRingan").classList.toggle("active", !isN);
        document.getElementById("btnStartNormal").classList.toggle("active", isN);
      }

      function setQuality(q) {
        AudioEngine.unlock();
        AudioEngine.tap();
        state.quality = q;
        if (q === "ringan") { dust.length = 0; }
        persistSave(); updateQualityUI(); resize();
        showToast(`Mode Grafis: ${q === "normal" ? "Normal" : "Ringan (Hemat GPU)"}`);
      }

      function updateHUD() {
        document.getElementById("uiStamps").nextSibling.textContent = "/" + MATERI.monuments.length;
        document.getElementById("uiScrolls").nextSibling.textContent = "/" + MATERI.scrolls.length;
        const sc = state.stamped.filter(Boolean).length;
        const glCount = state.scrolls.filter(s => s.got).length;
        document.getElementById("uiStamps").textContent = sc;
        document.getElementById("uiScrolls").textContent = glCount;
        const saveInfo = document.getElementById("startSaveInfo");
        if (saveInfo) {
          saveInfo.textContent = `${sc}/${MATERI.monuments.length} Stempel • ${glCount}/${MATERI.scrolls.length} Fragmen`;
          saveInfo.classList.remove("hidden");
        }
      }

      function openModal(id) {
        for (const k in keys) keys[k] = false; endJoy();
        document.getElementById("settingsPopover").classList.add("hidden");
        document.getElementById(id).classList.remove("hidden");
        state.mode = id === "outfitModal" ? "outfit" : "modal";
        state.staticModalDrawn = false;
        if (id === "atlasModal") { resize(); renderAtlas(); }
        AudioEngine.tap();
      }
      function closeModal(id) {
        document.getElementById(id).classList.add("hidden");
        try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
        state.speaking = false;
        state.confirmReset = false;
        if (state.returnToStart) {
          state.returnToStart = false;
          state.mode = "start";
          document.getElementById("startScreen").classList.remove("hidden");
          document.getElementById("hudLayer").classList.add("hidden");
        } else {
          state.mode = "play";
        }
      }

      function openMonument(i) {
        const m = MATERI.monuments[i];
        state.activeMonument = i;
        document.getElementById("mKicker").textContent = `Museum Sirah · Pos ${i + 1}/${MATERI.monuments.length}`;
        document.getElementById("mTitle").textContent = m.nama;
        document.getElementById("mArab").textContent = m.arab;
        document.getElementById("mMeta").textContent = m.meta;
        document.getElementById("mStory").textContent = `${m.cerita}\n\nTanya: ${m.qa.q}\nJawab: ${m.qa.a}\n\nRujukan: ${m.sources.join("; ")}`;
        document.getElementById("mStory").style.whiteSpace = "pre-line";
        document.getElementById("mQuote").textContent = m.ibrah;
        const btn = document.getElementById("btnStampMonument");
        btn.textContent = state.stamped[i] ? "Stempel Tercatat" : "Simpan Stempel";
        btn.disabled = !!state.stamped[i];
        document.getElementById("btnSpeak").textContent = "Bacakan Kisah";
        openModal("monumentModal");
      }

      function renderNpcRoot(i) {
        const n = MATERI.npcs[i];
        state.activeNpc = i;
        document.getElementById("nRole").textContent = n.peran;
        document.getElementById("nName").textContent = n.nama;
        document.getElementById("nDialog").textContent = n.salam;
        document.getElementById("btnNpcBack").classList.add("hidden");
        document.getElementById("btnNpcPin").classList.add("hidden");
        const wrap = document.getElementById("nTopics"); wrap.innerHTML = "";
        [["Peristiwa di sini", "peristiwa"], ["Ibrah buat santri", "ibrah"], ["Arah berikutnya", "arah"]].forEach(([lbl, key]) => {
          const btn = document.createElement("button");
          btn.type = "button"; btn.className = "topic-btn";
          btn.innerHTML = `<span>${lbl}</span><span class="arrow">→</span>`;
          btn.addEventListener("click", () => {
            AudioEngine.tap();
            document.getElementById("nDialog").textContent = n.topik[key];
            wrap.innerHTML = "";
            document.getElementById("btnNpcBack").classList.remove("hidden");
            const nextMon = MATERI.monuments.find(m => m.id === n.nextId);
            const pinBtn = document.getElementById("btnNpcPin");
            if (key === "arah" && nextMon) {
              pinBtn.textContent = `Pin ${nextMon.short} ke Peta`;
              pinBtn.classList.remove("hidden");
              pinBtn.onclick = () => {
                state.pin = { x: nextMon.x, z: nextMon.z, label: nextMon.short };
                showToast(`${nextMon.short} dipasang di Kompas & Peta`);
                closeModal("npcModal");
              };
            } else pinBtn.classList.add("hidden");
          });
          wrap.appendChild(btn);
        });
      }
      function openNpc(i) {
        if (!state.talked[i]) { state.talked[i] = true; persistSave(); }
        renderNpcRoot(i);
        openModal("npcModal");
      }

      function renderJournal() {
        const sc = state.stamped.filter(Boolean).length, glC = state.scrolls.filter(s => s.got).length;
        document.getElementById("tabStamps").textContent = `Stempel (${sc}/${MATERI.monuments.length})`;
        document.getElementById("tabScrolls").textContent = `Fragmen (${glC}/${MATERI.scrolls.length})`;
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === state.journalTab));
        const list = document.getElementById("codexList"); list.innerHTML = "";
        const show = e => !state.flt || e.region === state.flt || e.sources.includes(state.flt);
        const info = e => `<br><br><b>Tanya:</b> ${e.qa.q}<br><b>Jawab:</b> ${e.qa.a}<br><b>Hikmah:</b> ${e.lesson}<br><small>Rujukan: ${e.sources.join("; ")}</small>`;
        if (state.journalTab !== "stats") {
          const sel = document.createElement("select");
          sel.style.cssText = "width:100%;padding:8px;border-radius:10px;margin-bottom:8px;flex:none";
          sel.innerHTML = `<option value="">Semua kawasan & kitab</option>` + [...new Set(MATERI.monuments.map(m => m.region)), ...Object.values(KITAB)].map(v => `<option${v === state.flt ? " selected" : ""}>${v}</option>`).join("");
          sel.onchange = () => { state.flt = sel.value; renderJournal(); };
          list.appendChild(sel);
        }
        if (state.journalTab === "stamps") {
          MATERI.monuments.forEach((m, i) => {
            const ok = state.stamped[i];
            if (!show(m)) return;
            list.insertAdjacentHTML("beforeend", `<div class="codex-item${ok ? "" : " locked"}"><div class="codex-head"><span>${i + 1}. ${m.nama}</span><span class="codex-badge">${ok ? "Tercatat" : "Belum"}</span></div><div class="codex-body">${ok ? m.cerita + info(m) : m.teaser + "<br><small>Rujukan: " + m.sources.join("; ") + "</small>"}</div></div>`);
          });
        } else if (state.journalTab === "scrolls") {
          state.scrolls.forEach((s, i) => {
            if (!show(s)) return;
            list.insertAdjacentHTML("beforeend", `<div class="codex-item${s.got ? "" : " locked"}"><div class="codex-head"><span>${s.got ? s.judul : "Fragmen " + (i + 1)}</span><span class="codex-badge">${s.got ? s.kat : "Terkunci"}</span></div><div class="codex-body">${s.got ? s.summary + info(s) : "Jelajahi jalur kafilah untuk mencatat wawasan ini.<br><small>Rujukan: " + s.sources.join("; ") + "</small>"}</div></div>`);
          });
        } else {
          const o = MATERI.outfits.find(x => x.id === state.outfit) || MATERI.outfits[0];
          const gelar = sc >= MATERI.monuments.length ? "Hafizh Rihlah" : sc >= 4 ? "Musafir Sirah" : "Santri Pemula";
          const kmTempuh = state.distance * 0.012;
          const distText = kmTempuh < 1 ? `${Math.round(kmTempuh * 100) * 10} m` : `${kmTempuh < 10 ? kmTempuh.toFixed(1).replace(".", ",") : Math.round(kmTempuh)} km`;
          list.innerHTML = `
            <div class="codex-item"><div class="codex-head"><span>Gelar Perjalanan</span><span class="codex-badge">${gelar}</span></div><div class="codex-body">Busana aktif: ${o.nama}<br>Jarak tempuh: ${distText}<br>Tokoh ditemui: ${state.talked.filter(Boolean).length}/${MATERI.npcs.length}</div></div>
            <div class="codex-item"><div class="codex-head"><span>Reset Progres</span></div><div class="codex-body">${state.confirmReset ? "Yakin ingin menghapus seluruh stempel & fragmen? Tekan sekali lagi untuk konfirmasi." : "Mulai ulang perjalanan dari Makkah tanpa stempel."}</div><div style="margin-top:10px;display:flex;gap:8px;"><button type="button" class="pill-btn" id="btnResetProg" style="min-height:36px;">${state.confirmReset ? "Ya, Reset Sekarang" : "Reset Progres"}</button>${state.confirmReset ? `<button type="button" class="pill-btn" id="btnCancelReset" style="min-height:36px;">Batal</button>` : ""}</div></div>
          `;
          document.getElementById("btnResetProg").addEventListener("click", () => {
            if (!state.confirmReset) { state.confirmReset = true; renderJournal(); return; }
            state.stamped.fill(false); state.talked.fill(false); state.scrolls.forEach(s => { s.got = false; }); state.distance = 0; state.confirmReset = false;
            persistSave(); updateHUD(); renderJournal(); showToast("Progres telah direset.");
          });
          const cancelBtn = document.getElementById("btnCancelReset");
          if (cancelBtn) cancelBtn.addEventListener("click", () => { state.confirmReset = false; renderJournal(); });
        }
      }

      function renderOutfitGrid() {
        const grid = document.getElementById("outfitGrid"); grid.innerHTML = "";
        MATERI.outfits.forEach(o => {
          const btn = document.createElement("button");
          btn.type = "button"; btn.className = "outfit-card" + (o.id === state.outfit ? " selected" : "");
          btn.innerHTML = `<div class="outfit-name"><span class="swatch" style="background:${o.swatch};"></span>${o.nama}</div><div class="outfit-desc">${o.desc}</div>`;
          btn.addEventListener("click", () => { state.outfit = o.id; persistSave(); renderOutfitGrid(); AudioEngine.tap(); });
          grid.appendChild(btn);
        });
      }

      function renderPostcardCanvas() {
        renderFrame(); // Synchronous WebGL frame right before capture (preserveDrawingBuffer: false!)
        const pc = document.getElementById("postcardPreview");
        const W = 900, H = 640, pad = 28;
        pc.width = W; pc.height = H;
        const ctx = pc.getContext("2d");
        ctx.fillStyle = "#f4ead6"; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "rgba(181,123,40,0.45)"; ctx.lineWidth = 3; ctx.strokeRect(12, 12, W - 24, H - 24);
        const imgW = W - pad * 2, imgH = H - pad * 2 - 96;
        const sw = canvas.width, sh = canvas.height;
        const scale = Math.max(imgW / sw, imgH / sh);
        ctx.save(); ctx.beginPath(); ctx.rect(pad, pad, imgW, imgH); ctx.clip();
        ctx.drawImage(canvas, (sw - imgW / scale) * 0.5, (sh - imgH / scale) * 0.5, imgW / scale, imgH / scale, pad, pad, imgW, imgH);
        ctx.restore();
        let best = MATERI.monuments[0], bd = Infinity;
        MATERI.monuments.forEach(m => { const d = Math.hypot(player.x - m.x, player.z - m.z); if (d < bd) { bd = d; best = m; } });
        const o = MATERI.outfits.find(x => x.id === state.outfit) || MATERI.outfits[0];
        const nm = document.getElementById("postcardName").value.trim() || o.nama;
        const tgl = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
        ctx.fillStyle = "#261e16"; ctx.textBaseline = "top";
        ctx.font = "600 28px Georgia, serif"; ctx.fillText(best.nama, pad, pad + imgH + 16);
        ctx.fillStyle = "#8a6024"; ctx.font = "500 15px ui-sans-serif, system-ui, sans-serif";
        ctx.fillText(`${nm} · ${TIME_THEMES[state.timeIdx].name} · ${tgl}`, pad, pad + imgH + 54);
        ctx.textAlign = "right"; ctx.fillStyle = "#261e16"; ctx.font = "600 28px Georgia, serif";
        ctx.fillText(best.arab, W - pad, pad + imgH + 12);
        ctx.font = "600 12.5px ui-sans-serif, system-ui, sans-serif"; ctx.fillStyle = "#1f6b53";
        ctx.fillText("JEJAK SIRAH — RIHLAH 3D", W - pad, pad + imgH + 56);
      }

      /* =====================================================================
         9. MULTI-TOUCH GTA INPUT + CAMERA COLLISION RAY-MARCH
         ===================================================================== */
      const keys = {}, joy = { active: false, id: null, dx: 0, dy: 0 }, camTouches = new Map();
      let lastPinchDist = 0, lastTapTime = 0;

      function updateJoy(cx, cy) {
        const r = document.getElementById("joystickZone").getBoundingClientRect();
        const maxR = r.width * 0.5 - 20;
        let dx = cx - (r.left + r.width * 0.5), dy = cy - (r.top + r.height * 0.5);
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
        joy.dx = dx / maxR; joy.dy = dy / maxR;
        document.getElementById("joystickKnob").style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      function endJoy() { joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0; document.getElementById("joystickKnob").style.transform = "translate3d(0,0,0)"; }

      const jz = document.getElementById("joystickZone");
      jz.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); joy.active = true; joy.id = e.pointerId; try { jz.setPointerCapture(e.pointerId); } catch (err) {} updateJoy(e.clientX, e.clientY); });
      jz.addEventListener("pointermove", e => { if (joy.active && e.pointerId === joy.id) updateJoy(e.clientX, e.clientY); });
      jz.addEventListener("pointerup", e => { if (e.pointerId === joy.id) endJoy(); });
      jz.addEventListener("lostpointercapture", e => { if (e.pointerId === joy.id) endJoy(); });
      jz.addEventListener("pointercancel", e => { if (e.pointerId === joy.id) endJoy(); });

      canvas.addEventListener("pointerdown", e => {
        if (state.mode !== "play" && state.mode !== "outfit") return;
        const now = performance.now();
        if (camTouches.size === 0 && now - lastTapTime < 280 && state.mode === "play") {
          cam.yaw = player.facing + Math.PI; cam.pitch = 0.28; cam.dist = 9.8;
          showToast("Kamera di belakang santri");
        }
        lastTapTime = now;
        camTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        if (camTouches.size === 2) {
          const pts = Array.from(camTouches.values()); lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      });
      canvas.addEventListener("pointermove", e => {
        if (!camTouches.has(e.pointerId)) return;
        const prev = camTouches.get(e.pointerId), dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        camTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (camTouches.size === 1) { cam.yaw -= dx * 0.0068; cam.pitch = clamp(cam.pitch + dy * 0.0068, -0.12, 1.28); }
        else if (camTouches.size === 2) {
          const pts = Array.from(camTouches.values()), d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinchDist > 0) cam.dist = clamp(cam.dist - (d - lastPinchDist) * 0.04, 3.8, 22.0);
          lastPinchDist = d;
        }
      });
      const endCam = e => { camTouches.delete(e.pointerId); if (camTouches.size < 2) lastPinchDist = 0; };
      canvas.addEventListener("pointerup", endCam);
      canvas.addEventListener("pointercancel", endCam);
      canvas.addEventListener("wheel", e => { if (state.mode !== "play") return; e.preventDefault(); cam.dist = clamp(cam.dist + e.deltaY * 0.012, 3.8, 22.0); }, { passive: false });

      window.addEventListener("keydown", e => {
        keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true;
        if (state.mode !== "play") return;
        if (e.key === "m" || e.key === "M") openModal("atlasModal");
        if (e.key === "j" || e.key === "J") { renderJournal(); openModal("journalModal"); }
        if (e.key === "o" || e.key === "O") { renderOutfitGrid(); openModal("outfitModal"); }
        if (e.key === "r" || e.key === "R") document.getElementById("btnMount").click();
        if ((e.key === "f" || e.key === "F" || e.key === "Enter") && state.near) {
          e.preventDefault();
          if (state.near.type === "npc") openNpc(state.near.index); else openMonument(state.near.index);
        }
      });
      window.addEventListener("keyup", e => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
      const stopInput = () => { for (const k in keys) keys[k] = false; endJoy(); player.vx = player.vz = 0; };
      window.addEventListener("blur", stopInput);
      document.addEventListener("visibilitychange", () => { if (document.hidden) { stopInput(); state.autoWalk = null; } });

      /* =====================================================================
         10. BUTTON WIRING
         ===================================================================== */
      // Auto-start backsound halus di halaman awal saat interaksi pertama
      const unlockStartBgm = () => {
        try { AudioEngine.unlock(); } catch (e) {}
      };
      document.getElementById("startScreen").addEventListener("pointerdown", unlockStartBgm, { once: true });
      window.addEventListener("keydown", unlockStartBgm, { once: true });

      function syncStartMenuUI() {
        const lbl = document.getElementById("btnStartLabel");
        const resetBtn = document.getElementById("btnStartReset");
        if (lbl) lbl.textContent = state.hasStarted ? "Lanjut Jelajah" : "Mulai Jelajah";
        if (resetBtn) resetBtn.classList.toggle("hidden", !state.hasStarted);
      }

      function enterGameFromStart() {
        state.returnToStart = false;
        state.hasStarted = true;
        AudioEngine.unlock();
        AudioEngine.tap();
        state.mode = "play";
        document.getElementById("startScreen").classList.add("hidden");
        document.getElementById("hudLayer").classList.remove("hidden");
        resize(); updateHUD(); applyTheme(); updateQualityUI();
      }

      document.getElementById("btnStartRingan").addEventListener("click", () => setQuality("ringan"));
      document.getElementById("btnStartNormal").addEventListener("click", () => setQuality("normal"));
      const btnStartAtlas = document.getElementById("btnStartAtlas");
      if (btnStartAtlas) btnStartAtlas.addEventListener("click", () => {
        AudioEngine.unlock();
        state.returnToStart = true;
        document.getElementById("startScreen").classList.add("hidden");
        openModal("atlasModal");
      });
      const btnStartGuide = document.getElementById("btnStartGuide");
      if (btnStartGuide) btnStartGuide.addEventListener("click", () => {
        AudioEngine.unlock();
        state.returnToStart = true;
        document.getElementById("startScreen").classList.add("hidden");
        openModal("guideModal");
      });
      const btnCloseGuide = document.getElementById("btnCloseGuide");
      if (btnCloseGuide) btnCloseGuide.addEventListener("click", () => closeModal("guideModal"));
      const btnDoneGuide = document.getElementById("btnDoneGuide");
      if (btnDoneGuide) btnDoneGuide.addEventListener("click", () => closeModal("guideModal"));

      const btnStartReset = document.getElementById("btnStartReset");
      if (btnStartReset) btnStartReset.addEventListener("click", () => {
        AudioEngine.unlock();
        AudioEngine.tap();
        if (!window.confirm("Reset seluruh stempel, fragmen, dan jarak tempuh?")) return;
        state.stamped.fill(false);
        state.talked.fill(false);
        state.scrolls.forEach(s => { s.got = false; });
        state.distance = 0;
        state.pin = null;
        state.autoWalk = null;
        state.mounted = false;
        player.x = 0; player.z = 12; player.y = getTerrainMeshY(0, 12); player.facing = Math.PI;
        mountCamel.x = 5.2; mountCamel.z = 10; mountCamel.y = getTerrainMeshY(5.2, 10); mountCamel.yaw = 0.85;
        state.hasStarted = false;
        persistSave();
        updateHUD();
        syncStartMenuUI();
        showToast("Progres direset. Siap memulai perjalanan baru.");
      });

      const btnBackToStart = document.getElementById("btnBackToStart");
      if (btnBackToStart) btnBackToStart.addEventListener("click", () => {
        AudioEngine.tap();
        for (const k in keys) keys[k] = false;
        endJoy();
        document.getElementById("settingsPopover").classList.add("hidden");
        document.getElementById("hudLayer").classList.add("hidden");
        document.getElementById("startScreen").classList.remove("hidden");
        state.returnToStart = false;
        state.mode = "start";
        syncStartMenuUI();
        updateHUD();
      });

      document.getElementById("btnStart").addEventListener("click", () => {
        const firstTime = !state.hasStarted;
        enterGameFromStart();
        if (firstTime) {
          showToast("Selamat datang di Makkah Al-Mukarramah");
          const dock = document.getElementById("iconDock");
          dock.classList.add("show-tips");
          setTimeout(() => dock.classList.remove("show-tips"), 4200);
        }
      });

      document.getElementById("btnJournal").addEventListener("click", () => { renderJournal(); openModal("journalModal"); });
      document.getElementById("btnCloseJournal").addEventListener("click", () => closeModal("journalModal"));
      document.querySelectorAll(".tab-btn").forEach(b => b.addEventListener("click", () => { state.journalTab = b.dataset.tab; state.confirmReset = false; renderJournal(); }));

      document.getElementById("btnOutfit").addEventListener("click", () => { renderOutfitGrid(); openModal("outfitModal"); });
      document.getElementById("btnCloseOutfit").addEventListener("click", () => closeModal("outfitModal"));
      document.getElementById("btnDoneOutfit").addEventListener("click", () => closeModal("outfitModal"));

      document.getElementById("btnTime").addEventListener("click", () => {
        state.timeIdx = (state.timeIdx + 1) % TIME_THEMES.length;
        applyTheme(); AudioEngine.tap(); showToast(`Waktu: ${TIME_THEMES[state.timeIdx].name}`);
      });
      document.getElementById("btnQuality").addEventListener("click", () => setQuality(state.quality === "normal" ? "ringan" : "normal"));
      document.getElementById("btnPopQuality").addEventListener("click", () => setQuality(state.quality === "normal" ? "ringan" : "normal"));

      // Fullscreen toggle (WebKit & Standar)
      function isFullscreen() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement);
      }
      function syncFullscreenUI() {
        const fs = isFullscreen();
        const btn = document.getElementById("btnFullscreen");
        const pop = document.getElementById("btnPopFullscreen");
        const tip = document.getElementById("tipFullscreen");
        if (btn) btn.classList.toggle("active", fs);
        if (tip) tip.textContent = fs ? "Keluar Layar Penuh" : "Layar Penuh";
        if (pop) pop.textContent = fs ? "Keluar Layar Penuh" : "Mode Layar Penuh";
      }
      function toggleFullscreen() {
        const el = document.documentElement;
        try {
          if (!isFullscreen()) {
            const req = el.requestFullscreen || el.webkitRequestFullscreen;
            if (req) Promise.resolve(req.call(el)).then(() => setTimeout(resize, 120)).catch(() => showToast("Browser menolak layar penuh"));
            else showToast("Browser belum mendukung layar penuh");
          } else {
            const ex = document.exitFullscreen || document.webkitExitFullscreen;
            if (ex) Promise.resolve(ex.call(document)).then(() => setTimeout(resize, 120)).catch(() => {});
          }
          AudioEngine.tap();
        } catch (e) {
          showToast("Layar penuh tidak tersedia");
        }
      }
      document.getElementById("btnFullscreen").addEventListener("click", toggleFullscreen);
      document.getElementById("btnPopFullscreen").addEventListener("click", toggleFullscreen);
      document.addEventListener("fullscreenchange", () => { syncFullscreenUI(); resize(); });
      document.addEventListener("webkitfullscreenchange", () => { syncFullscreenUI(); resize(); });

      document.getElementById("btnSettings").addEventListener("click", () => { document.getElementById("settingsPopover").classList.toggle("hidden"); AudioEngine.tap(); });
      document.getElementById("togMusic").addEventListener("click", function () { this.classList.toggle("on"); AudioEngine.setMusic(this.classList.contains("on")); });
      document.getElementById("togSfx").addEventListener("click", function () { this.classList.toggle("on"); AudioEngine.setSfx(this.classList.contains("on")); });
      document.getElementById("togFps").addEventListener("click", function () {
        this.classList.toggle("on"); state.showFps = this.classList.contains("on");
        document.getElementById("fpsBadge").classList.toggle("hidden", !state.showFps);
      });
      document.getElementById("btnResetCam").addEventListener("click", () => { cam.yaw = player.facing + Math.PI; cam.pitch = 0.28; cam.dist = 9.8; showToast("Kamera direset"); });

      document.getElementById("btnPhoto").addEventListener("click", () => {
        renderPostcardCanvas();
        document.getElementById("btnSharePostcard").classList.toggle("hidden", !navigator.share);
        openModal("postcardModal");
      });
      document.getElementById("postcardName").addEventListener("input", renderPostcardCanvas);
      document.getElementById("btnClosePostcard").addEventListener("click", () => closeModal("postcardModal"));
      document.getElementById("btnSavePostcard").addEventListener("click", () => {
        const a = document.createElement("a"); a.download = "kartu-pos-rihlah.png";
        a.href = document.getElementById("postcardPreview").toDataURL("image/png"); a.click(); showToast("Kartu pos disimpan!");
      });
      document.getElementById("btnSharePostcard").addEventListener("click", () => {
        try {
          document.getElementById("postcardPreview").toBlob(blob => {
            navigator.share({ title: "Kartu Pos Rihlah", files: [new File([blob], "kartu-pos-rihlah.png", { type: "image/png" })] }).catch(() => {});
          });
        } catch (e) {}
      });

      document.getElementById("btnMount").addEventListener("click", () => {
        const dC = Math.hypot(player.x - mountCamel.x, player.z - mountCamel.z);
        if (state.mounted) {
          state.mounted = false;
          player.x += Math.cos(player.facing) * 1.9; player.z -= Math.sin(player.facing) * 1.9;
          player.y = getTerrainMeshY(player.x, player.z); cam.dist = 9.8;
          AudioEngine.tap(); showToast("Turun dari unta");
        } else if (dC < 4.8) {
          player.x = mountCamel.x; player.z = mountCamel.z; player.y = mountCamel.y; player.facing = mountCamel.yaw;
          state.mounted = true; cam.dist = Math.max(cam.dist, 12.6);
          AudioEngine.tap(); showToast("Menunggang unta!");
        } else {
          mountCamel.x = clamp(player.x + Math.cos(player.facing) * 2.8, WORLD_MIN + 8, WORLD_MAX - 8);
          mountCamel.z = clamp(player.z - Math.sin(player.facing) * 2.8, WORLD_MIN + 8, WORLD_MAX - 8);
          mountCamel.y = getTerrainMeshY(mountCamel.x, mountCamel.z); mountCamel.yaw = player.facing;
          AudioEngine.tap(); showToast("Unta dipanggil ke sampingmu");
        }
      });
      document.getElementById("btnRun").addEventListener("click", function () { state.running = !state.running; this.classList.toggle("active", state.running); AudioEngine.tap(); });
      document.getElementById("btnAction").addEventListener("click", () => { if (!state.near) return; if (state.near.type === "npc") openNpc(state.near.index); else openMonument(state.near.index); });
      document.getElementById("btnCancelNav").addEventListener("click", () => { state.autoWalk = null; state.pin = null; AudioEngine.tap(); });

      document.getElementById("btnCloseMonument").addEventListener("click", () => closeModal("monumentModal"));
      document.getElementById("btnStampMonument").addEventListener("click", () => {
        const i = state.activeMonument;
        if (i >= 0 && !state.stamped[i]) { state.stamped[i] = true; persistSave(); updateHUD(); AudioEngine.stamp(); showToast(`Stempel ${MATERI.monuments[i].short} tersimpan`); }
        closeModal("monumentModal");
      });
      document.getElementById("btnSpeak").addEventListener("click", function () {
        try {
          if (!window.speechSynthesis) { showToast("Perangkat belum mendukung baca suara."); return; }
          if (state.speaking) { window.speechSynthesis.cancel(); state.speaking = false; this.textContent = "Bacakan Kisah"; }
          else {
            const m = MATERI.monuments[state.activeMonument];
            const ut = new SpeechSynthesisUtterance(`${m.nama}. ${m.cerita}`); ut.lang = "id-ID"; ut.rate = 0.95;
            ut.onend = () => { state.speaking = false; this.textContent = "Bacakan Kisah"; };
            state.speaking = true; this.textContent = "Hentikan"; window.speechSynthesis.cancel(); window.speechSynthesis.speak(ut);
          }
        } catch (e) {}
      });
      document.getElementById("btnNpcBack").addEventListener("click", () => { renderNpcRoot(state.activeNpc); AudioEngine.tap(); });
      document.getElementById("btnCloseNpc").addEventListener("click", () => closeModal("npcModal"));
      document.getElementById("btnDoneNpc").addEventListener("click", () => closeModal("npcModal"));

      /* Atlas Modal Controls */
      document.getElementById("btnOpenAtlas").addEventListener("click", () => openModal("atlasModal"));
      document.getElementById("btnCloseAtlas").addEventListener("click", () => closeModal("atlasModal"));
      document.getElementById("atlasZoomIn").addEventListener("click", () => { atlas.zoom = Math.min(14, atlas.zoom * 1.25); renderAtlas(); });
      document.getElementById("atlasZoomOut").addEventListener("click", () => { atlas.zoom = Math.max(0.9, atlas.zoom / 1.25); renderAtlas(); });
      document.getElementById("atlasReset").addEventListener("click", () => { atlas.zoom = 1; atlas.panX = 0; atlas.panY = 0; renderAtlas(); });
      document.querySelectorAll(".flt-chip").forEach(b => b.addEventListener("click", () => {
        atlas.filter = b.dataset.flt;
        document.querySelectorAll(".flt-chip").forEach(c => c.classList.toggle("on", c === b));
        renderAtlas();
      }));

      function showAtlasSheet(title, meta, desc, btns) {
        document.getElementById("asTitle").textContent = title;
        document.getElementById("asMeta").textContent = meta;
        document.getElementById("asDesc").textContent = desc;
        const wrap = document.getElementById("asBtns"); wrap.innerHTML = "";
        btns.forEach(b => {
          const el = document.createElement("button"); el.type = "button";
          el.className = "atlas-btn" + (b.primary ? " primary" : ""); el.textContent = b.label;
          el.addEventListener("click", b.onClick); wrap.appendChild(el);
        });
        document.getElementById("atlasSheet").classList.remove("hidden");
      }

      atlasCanvas.addEventListener("pointerdown", e => { atlas.dragging = true; atlas.moved = false; atlas.lastX = e.clientX; atlas.lastY = e.clientY; try { atlasCanvas.setPointerCapture(e.pointerId); } catch (err) {} });
      atlasCanvas.addEventListener("pointermove", e => {
        if (!atlas.dragging) return;
        const dx = e.clientX - atlas.lastX, dy = e.clientY - atlas.lastY;
        if (Math.hypot(dx, dy) > 4) atlas.moved = true;
        const r = atlasCanvas.parentElement.getBoundingClientRect(), s = (Math.min(r.width, r.height) / 1665) * atlas.zoom;
        atlas.panX -= dx / s; atlas.panY -= dy / s; atlas.lastX = e.clientX; atlas.lastY = e.clientY;
        renderAtlas();
      });
      atlasCanvas.addEventListener("pointerup", e => {
        if (!atlas.dragging) return; atlas.dragging = false;
        if (!atlas.moved) {
          const r = atlasCanvas.parentElement.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, wp = atlasS2W(sx, sy, r.width, r.height);
          for (let i = 0; i < MATERI.monuments.length; i++) {
            const m = MATERI.monuments[i], p = atlasW2S(m.x, m.z, r.width, r.height);
            if (Math.hypot(sx - p.x, sy - p.y) < 18) {
              const d = jarak(player.x, player.z, m.x, m.z);
              showAtlasSheet(m.nama, `Jarak ${d} · ${state.stamped[i] ? "Stempel Tercatat" : "Belum Dikunjungi"}`, m.teaser, [
                { label: "Pandu", onClick: () => { state.pin = { x: m.x, z: m.z, label: m.short }; state.returnToStart = false; enterGameFromStart(); closeModal("atlasModal"); showToast(`Kompas memandu ke ${m.short}`); } },
                { label: "Auto-Jalan", onClick: () => { state.pin = { x: m.x, z: m.z, label: m.short }; state.autoWalk = { x: m.x, z: m.z + 7, label: m.short }; state.returnToStart = false; enterGameFromStart(); closeModal("atlasModal"); showToast(`Auto-Jalan ke ${m.short}`); } },
                { label: "Pindah Cepat", primary: true, onClick: () => {
                  const f = document.getElementById("fadeOverlay"); f.classList.add("active");
                  setTimeout(() => { player.x = m.x; player.z = m.z + 8; player.y = getTerrainMeshY(player.x, player.z); state.autoWalk = null; state.returnToStart = false; enterGameFromStart(); closeModal("atlasModal"); f.classList.remove("active"); showToast(`Tiba di ${m.short}`); }, 320);
                } }
              ]); return;
            }
          }
          if (seaDist(wp.x, wp.z) > 2 && wp.x < WORLD_MAX - 6 && wp.z > WORLD_MIN + 6 && wp.z < WORLD_MAX - 6) {
            state.pin = { x: wp.x, z: wp.z, label: "Pin Tujuan" }; renderAtlas();
            showAtlasSheet("Pin Tujuan Kustom", `Jarak ${jarak(player.x, player.z, wp.x, wp.z)}`, "Penanda emas aktif di kompas & dunia 3D.", [
              { label: "Hapus Pin", onClick: () => { state.pin = null; state.autoWalk = null; document.getElementById("atlasSheet").classList.add("hidden"); renderAtlas(); } },
              { label: "Auto-Jalan", primary: true, onClick: () => { state.autoWalk = { x: wp.x, z: wp.z, label: "Pin Tujuan" }; state.returnToStart = false; enterGameFromStart(); closeModal("atlasModal"); showToast("Auto-Jalan menuju Pin"); } }
            ]);
          }
        }
      });

      /* =====================================================================
         11. RESIZE, MAIN LOOP, CAMERA COLLISION RAY-MARCH & FPS COUNTER
         ===================================================================== */
      function resize() {
        const rawDpr = window.devicePixelRatio || 1;
        const cores = navigator.hardwareConcurrency || 4;
        const isMobile = window.innerWidth <= 900;
        const capDpr = state.quality === "normal"
          ? (cores >= 6 ? 1.5 : (isMobile ? 1.25 : 1.15))
          : 1.0;
        const dpr = Math.min(rawDpr, capDpr);
        const uiDpr = Math.min(rawDpr, 2.0);
        canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
        canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
        radarCanvas.width = Math.floor(78 * uiDpr); radarCanvas.height = Math.floor(78 * uiDpr);
        const cr = compassCanvas.parentElement.getBoundingClientRect();
        if (cr.width > 0) { compassCanvas.width = Math.floor(cr.width * uiDpr); compassCanvas.height = Math.floor(cr.height * uiDpr); }
        const ar = atlasCanvas.parentElement.getBoundingClientRect();
        if (ar.width > 0) { atlasCanvas.width = Math.floor(ar.width * uiDpr); atlasCanvas.height = Math.floor(ar.height * uiDpr); aCtx.setTransform(uiDpr, 0, 0, uiDpr, 0, 0); }
      }
      window.addEventListener("resize", resize);

      function spawnDust(x, y, z, r, g, b, size, alpha) {
        if (state.quality !== "normal" || dust.length >= 40) return;
        dust.push({ x, y, z, vx: (Math.random() - 0.5) * 0.4, vy: 0.3 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.4, size, r, g, b, alpha, life: 1.3, maxLife: 1.3 });
      }

      function roadPath(x, z, tx, tz) {
        const P = [], E = [], add = (a, b) => { let i = P.findIndex(p => Math.hypot(p[0] - a, p[1] - b) < 1); if (i < 0) { i = P.push([a, b]) - 1; E[i] = []; } return i; };
        MATERI.roads.forEach(r => { const a = add(r[0], r[1]), b = add(r[2], r[3]); E[a].push(b); E[b].push(a); });
        const near = (a, b) => P.reduce((k, p, i) => Math.hypot(p[0] - a, p[1] - b) < Math.hypot(P[k][0] - a, P[k][1] - b) ? i : k, 0);
        const s = near(x, z), g = near(tx, tz), D = P.map(() => 1e9), from = [], open = new Set(P.keys()); D[s] = 0;
        while (open.size) { let u = -1; open.forEach(i => { if (u < 0 || D[i] < D[u]) u = i; }); open.delete(u);
          E[u].forEach(v => { const d = D[u] + Math.hypot(P[u][0] - P[v][0], P[u][1] - P[v][1]); if (d < D[v]) { D[v] = d; from[v] = u; } }); }
        const out = [[tx, tz]]; for (let i = g; i !== undefined; i = from[i]) out.unshift(P[i]);
        return out;
      }

      /* posisi dunia -> lat/lon (dikoreksi dekat lokasi), lalu jarak km */
      function geo(x, z) {
        const inv = (a, b) => { const rw = Math.hypot(a, b); if (!rw) return [21.42664, 39.82563]; const k = Math.pow(rw / 252, 2.5) / rw; return [21.42664 - b * k, 39.82563 + a * k / Math.cos(21.42664 * RAD)]; };
        const g = inv(x, z);
        let m = null, best = 90;
        MATERI.monuments.forEach(v => { const d = Math.hypot(v.x - x, v.z - z); if (d < best) { best = d; m = v; } });
        if (!m) return g;
        const w = Math.min(1, (90 - best) / 70), o = inv(m.x, m.z);
        return [g[0] + w * (m.lat - o[0]), g[1] + w * (m.lon - o[1])];
      }
      function jarak(ax, az, bx, bz) {
        const a = geo(ax, az), b = geo(bx, bz);
        const h = Math.sin((b[0] - a[0]) * RAD / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2;
        let km = 12742 * Math.asin(Math.sqrt(h));
        if (km > 50) km *= 1.3; /* perkiraan jalur darat */
        return km < 1 ? `${Math.round(km * 100) * 10} m` : `${km < 10 ? km.toFixed(1).replace(".", ",") : Math.round(km)} km`;
      }

      function update(dt) {
        state.time += dt;

        for (let i = footprints.length - 1; i >= 0; i--) { footprints[i].life -= dt; if (footprints[i].life <= 0) footprints.splice(i, 1); }
        for (let i = dust.length - 1; i >= 0; i--) {
          const p = dust[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.life <= 0) dust.splice(i, 1);
        }

        if (state.mode === "start") {
          cam.yaw = state.time * 0.08;
          const focusX = -10, focusZ = 32;
          cam.x = focusX + Math.sin(cam.yaw) * 28;
          cam.z = focusZ + Math.cos(cam.yaw) * 28;
          cam.y = Math.max(getTerrainMeshY(cam.x, cam.z) + 2.5, 9.2);
          const leftOffset = window.innerWidth > 768 ? 8.5 : 0;
          const rgtX = Math.cos(cam.yaw), rgtZ = -Math.sin(cam.yaw);
          cam.tx = focusX - rgtX * leftOffset;
          cam.ty = getTerrainMeshY(focusX, focusZ) + 2.8;
          cam.tz = focusZ - rgtZ * leftOffset;
          return;
        }
        if (state.mode === "outfit") {
          cam.yaw += dt * 0.52;
          cam.x = player.x + Math.sin(cam.yaw) * 4.5; cam.z = player.z + Math.cos(cam.yaw) * 4.5;
          cam.y = Math.max(getTerrainMeshY(cam.x, cam.z) + 1.2, player.y + 1.55);
          cam.tx = player.x; cam.ty = player.y + 0.9; cam.tz = player.z;
          return;
        }
        if (state.mode !== "play") return;

        if (keys.q || keys.Q || keys.ArrowLeft) cam.yaw += dt * 1.8;
        if (keys.e || keys.E || keys.ArrowRight) cam.yaw -= dt * 1.8;
        if (keys.ArrowUp) cam.pitch = clamp(cam.pitch + dt * 1.0, -0.12, 1.28);
        if (keys.ArrowDown) cam.pitch = clamp(cam.pitch - dt * 1.0, -0.12, 1.28);

        let inX = 0, inY = 0;
        if (keys.w || keys.W) inY += 1; if (keys.s || keys.S) inY -= 1;
        if (keys.a || keys.A) inX -= 1; if (keys.d || keys.D) inX += 1;
        if (joy.active && Math.hypot(joy.dx, joy.dy) > 0.18) { inX += joy.dx; inY -= joy.dy; }

        const mag = Math.hypot(inX, inY);
        if (mag > 0.08 && state.autoWalk) { state.autoWalk = null; showToast("Kendali manual aktif"); }

        const cepat = state.running || keys.shift || keys.Shift;
        const speed = state.mounted ? (cepat ? 5.5 : 2.8) : (cepat ? 3.2 : 1.6);
        let tvx = 0, tvz = 0;
        if (mag > 0.08) {
          const nx = inX / Math.max(1, mag), ny = inY / Math.max(1, mag);
          const fwdX = -Math.sin(cam.yaw), fwdZ = -Math.cos(cam.yaw);
          const rgtX = Math.cos(cam.yaw), rgtZ = -Math.sin(cam.yaw);
          tvx = (fwdX * ny + rgtX * nx) * speed; tvz = (fwdZ * ny + rgtZ * nx) * speed;
        } else if (state.autoWalk) {
          const w = state.autoWalk;
          if (!w.path) w.path = roadPath(player.x, player.z, w.x, w.z);
          while (w.path.length > 1 && Math.hypot(w.path[0][0] - player.x, w.path[0][1] - player.z) < 3) w.path.shift();
          const dx = w.path[0][0] - player.x, dz = w.path[0][1] - player.z, d = Math.hypot(dx, dz);
          if (w.path.length === 1 && d < 3.6) { showToast(`Tiba di ${state.autoWalk.label}`); state.autoWalk = null; }
          else { tvx = dx / d * speed; tvz = dz / d * speed; }
        }

        player.vx = lerp(player.vx, tvx, Math.min(1, dt * 7.5));
        player.vz = lerp(player.vz, tvz, Math.min(1, dt * 7.5));
        const sp = Math.hypot(player.vx, player.vz);
        player.moving = sp > 0.3;
        if (player.moving) {
          state.distance += sp * dt;
          const targetFace = Math.atan2(player.vx, player.vz);
          const diff = ((targetFace - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          player.facing += diff * Math.min(1, dt * 10);
          player.walk += dt * sp * (state.mounted ? (sp > 4 ? 1.55 : 1.95) : (sp > 2.4 ? 3.2 : 4.0));
          const beat = Math.floor(player.walk / Math.PI);
          if (beat !== player.beat) {
            player.beat = beat; player.footSide *= -1;
            AudioEngine.step(state.mounted);
            {
              const c = Math.cos(player.facing), s = Math.sin(player.facing);
              const stamp = (side, ahead, size, stretch, shape) => {
                const x = player.x + c * side + s * ahead, z = player.z - s * side + c * ahead;
                footprints.push({ x, z, y: getTerrainMeshY(x, z) - 0.02, yaw: player.facing, size, stretch, shape, life: 20.0 });
              };
              if (state.mounted) { // dua kaki unta secara diagonal
                stamp(player.footSide * 0.34, 0.70, 0.19, 1.15, 3.0);
                stamp(-player.footSide * 0.34, -0.70, 0.19, 1.15, 3.0);
                if (state.quality === "normal") spawnDust(player.x, player.y + 0.14, player.z, 0.88, 0.74, 0.54, 0.42, 0.28);
              } else stamp(player.footSide * 0.15, 0.18, 0.11, 2.0, 2.0);
              while (footprints.length > 80) footprints.shift();
            }
          }
        }

        const nx = clamp(player.x + player.vx * dt, WORLD_MIN + 6, WORLD_MAX - 6);
        const nz = clamp(player.z + player.vz * dt, WORLD_MIN + 6, WORLD_MAX - 6);
        if (seaDist(nx, nz) > 1.5) { player.x = nx; player.z = nz; }
        player.y = getTerrainMeshY(player.x, player.z);

        AudioEngine.updateAmbience(player.x, player.y, player.z, state.timeIdx);

        // STRICT 12-Step Camera Ray-March Collision & Ground Clearance (Replaces uAlpha!)
        const targetH = state.mounted ? 2.6 : 1.75;
        const pX = player.x, pY = player.y + targetH, pZ = player.z;
        const hDist = Math.cos(cam.pitch) * cam.dist, vOff = Math.sin(cam.pitch) * cam.dist;
        const dirX = Math.sin(cam.yaw) * hDist, dirY = vOff, dirZ = Math.cos(cam.yaw) * hDist;
        let safeScale = 1.0;
        const steps = 12;
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const sx = pX + dirX * t, sy = pY + dirY * t, sz = pZ + dirZ * t;
          if (pointHitsCollider(sx, sy, sz, 0.55)) {
            safeScale = Math.max(2.4 / Math.max(cam.dist, 0.1), (s - 1) / steps);
            break;
          }
        }
        const desiredX = pX + dirX * safeScale;
        const desiredZ = pZ + dirZ * safeScale;
        const desiredY = Math.max(getTerrainMeshY(desiredX, desiredZ) + 1.55, pY + dirY * safeScale);
        cam.x = lerp(cam.x, desiredX, Math.min(1, dt * 13));
        cam.y = lerp(cam.y, desiredY, Math.min(1, dt * 13));
        cam.z = lerp(cam.z, desiredZ, Math.min(1, dt * 13));
        cam.tx = pX; cam.ty = pY - 0.15; cam.tz = pZ;

        // Collect scrolls
        for (let i = 0; i < state.scrolls.length; i++) {
          const s = state.scrolls[i];
          if (!s.got && Math.hypot(player.x - s.x, player.z - s.z) < (state.mounted ? 3.5 : 2.6)) {
            s.got = true; persistSave(); updateHUD(); AudioEngine.scroll();
            spawnDust(s.x, getTerrainMeshY(s.x, s.z) + 1.2, s.z, 0.98, 0.84, 0.42, 0.58, 0.82);
            showToast(`Fragmen: ${s.judul} (+Jurnal)`);
          }
        }

        // Nearest mount & interactable
        const dC = Math.hypot(player.x - mountCamel.x, player.z - mountCamel.z);
        document.getElementById("btnMount").textContent = state.mounted ? "Turun" : (dC < 4.8 ? "Naik Unta" : "Panggil Unta");

        let near = null;
        for (let i = 0; i < MATERI.npcs.length; i++) {
          const n = MATERI.npcs[i];
          if (Math.hypot(player.x - n.x, player.z - n.z) < 4.5) { near = { type: "npc", index: i }; break; }
        }
        if (!near) {
          for (let i = 0; i < MATERI.monuments.length; i++) {
            const m = MATERI.monuments[i];
            if (Math.hypot(player.x - m.x, player.z - m.z) < m.r + 1.5) { near = { type: "monument", index: i }; break; }
          }
        }
        state.near = near;

        const btnAct = document.getElementById("btnAction"), banner = document.getElementById("contextBanner");
        const bText = document.getElementById("bannerText"), bCancel = document.getElementById("btnCancelNav");
        if (near && near.type === "npc") {
          btnAct.textContent = "Bicara"; btnAct.classList.remove("hidden");
          bText.textContent = MATERI.npcs[near.index].nama; bCancel.classList.add("hidden"); banner.classList.remove("hidden");
        } else if (near && near.type === "monument") {
          btnAct.textContent = "Periksa"; btnAct.classList.remove("hidden");
          bText.textContent = MATERI.monuments[near.index].nama; bCancel.classList.add("hidden"); banner.classList.remove("hidden");
        } else if (state.autoWalk) {
          btnAct.classList.add("hidden");
          bText.textContent = `Menuju ${state.autoWalk.label} · ${jarak(player.x, player.z, state.autoWalk.x, state.autoWalk.z)}`;
          bCancel.classList.remove("hidden"); banner.classList.remove("hidden");
        } else { btnAct.classList.add("hidden"); banner.classList.add("hidden"); }
      }

      /* Optional silent materi.json override ONLY on http/https (0 fetch on file://) */
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        try {
          const ctrl = new AbortController();
          const tid = setTimeout(() => ctrl.abort(), 1600);
          fetch("./materi.json", { cache: "no-store", signal: ctrl.signal })
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
              clearTimeout(tid);
              if (data && Array.isArray(data.monuments) && data.monuments.length > 0) {
                MATERI = { ...DEFAULT_MATERI, ...data };
                updateHUD();
              }
            }).catch(() => clearTimeout(tid));
        } catch (e) {}
      }

      let lastTs = 0, fpsAcc = 0, fpsCnt = 0;
      function loop(ts) {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;

        if (state.showFps) {
          fpsAcc += dt; fpsCnt++;
          if (fpsAcc >= 0.5) {
            document.getElementById("fpsBadge").textContent = `${Math.round(fpsCnt / fpsAcc)} FPS`;
            fpsAcc = 0; fpsCnt = 0;
          }
        }

        // Pause heavy 3D loop when full-screen modal (Atlas/Jurnal/etc.) is open!
        if (state.mode === "modal") {
          if (!state.staticModalDrawn) { renderFrame(); state.staticModalDrawn = true; }
        } else {
          update(dt);
          renderFrame();
          if (state.mode === "play") { renderCompass(); renderRadar(); }
        }
        requestAnimationFrame(loop);
      }

      applyTheme(); updateQualityUI(); updateHUD(); resize(); requestAnimationFrame(loop);
})();
