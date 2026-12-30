"use strict";
window.Sirah = window.Sirah || {};
      /* Daratan (lat,lon), dirapatkan sebelum diproyeksikan */
      const GN=221,G0=-880,GS=8,SD=new Float32Array(GN*GN);
      for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){
        const x=G0+i*GS,z=G0+j*GS;let inside=false,d=1e9;
        for(const L of LANDS){let inL=false;
          for(let n=0,p=L.length-1;n<L.length;p=n++){
            const [ax,az]=L[p],[bx,bz]=L[n],vx=bx-ax,vz=bz-az;
            if((az>z)!==(bz>z)&&x<ax+vx*(z-az)/vz)inL=!inL;
            const t=Math.max(0,Math.min(1,((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz||1)));
            d=Math.min(d,(x-ax-vx*t)**2+(z-az-vz*t)**2);
          }
          inside=inside||inL;
        }
        SD[j*GN+i]=(inside?1:-1)*Math.sqrt(d);
      }
      function seaDist(x,z){
        const fx=Math.max(0,Math.min(GN-1.001,(x-G0)/GS)),fz=Math.max(0,Math.min(GN-1.001,(z-G0)/GS)),i=fx|0,j=fz|0,u=fx-i,v=fz-j,k=j*GN+i;
        return (SD[k]*(1-u)+SD[k+1]*u)*(1-v)+(SD[k+GN]*(1-u)+SD[k+GN+1]*u)*v;
      }
      /* jarak aman dari pantai memakai signed distance seaDist() */
      MATERI.monuments.forEach(m=>{
        for(let k=0;k<30&&seaDist(m.x,m.z)<55;k++){
          const gx=seaDist(m.x+4,m.z)-seaDist(m.x-4,m.z),gz=seaDist(m.x,m.z+4)-seaDist(m.x,m.z-4),l=Math.hypot(gx,gz)||1;
          m.x+=gx/l*4;m.z+=gz/l*4;
        }
      });
      /* Bioma: [lat,lon,jari-jari,warna] dicampur halus */
      /* [lokasi, jari-jari, warna] */
      const ZONES=[["kabah",48,[.60,.45,.31]],["uhud",26,[.38,.30,.25]],["badar",30,[.56,.42,.28]],["madinah",30,[.45,.46,.26]],["quba",26,[.40,.50,.26]],["khaibar",26,[.42,.46,.25]],["hajar",40,[.45,.50,.28]],["thaif",30,[.48,.58,.32]],["sanaa",55,[.46,.56,.31]],["24.6:44.5",85,[.66,.55,.41]],["yamamah",55,[.62,.53,.38]],["19.5:50",105,[.82,.43,.25]],["bushra",65,[.83,.77,.60]]]
        .map(([id,r,c])=>{const n=node(id);return {p:[n.x,n.z],r:r*2.25,c};});
      function biome(x,z){
        let w=.25,c=[.84*w,.70*w,.49*w];
        for(const q of ZONES){const k=Math.exp(-((x-q.p[0])**2+(z-q.p[1])**2)/(q.r*q.r));w+=k;for(let i=0;i<3;i++)c[i]+=q.c[i]*k;}
        c=c.map(v=>v/w);
        const coast=1-smoothstep(8,36,seaDist(x,z)); /* Tihamah & pantai */
        return c.map((v,i)=>lerp(v,[.95,.87,.66][i],coast));
      }
      let SHX=0,SHZ=0;
      /* =====================================================================
         1. TERRAIN & COLLIDER HELPERS
         ===================================================================== */
      function getGroundY(x, z) {
        x += SHX; z += SHZ;
        const sd = seaDist(x, z);
        if (sd < -2) return -1.25;
        let h =
          Math.sin(x * 0.040 + z * 0.020) * 1.05 +
          Math.cos(z * 0.038 - x * 0.016) * 0.95 +
          Math.sin((x + z) * 0.085) * 0.22 + 0.35;
        h = lerp(-1.25, Math.max(h, 0.15), smoothstep(-2, 14, sd));

        const bs = byId("bani_saad"), hi = byId("gua_hira"), ts = byId("gua_tsur");
        const dPool = Math.hypot(x - bs.x - 3, z - bs.z);
        if (dPool < 9.5) h = lerp(-0.55, h, smoothstep(4.0, 9.5, dPool));
        const dHira = Math.hypot(x - hi.x, z - hi.z);
        if (dHira < 22) { const t = 1 - dHira / 22; h += t * t * (1.2 - 0.2 * t) * 10.6; }
        const dTsur = Math.hypot(x - ts.x, z - ts.z);
        if (dTsur < 18) { const t = 1 - dTsur / 18; h += t * t * 6.8; }
        // Smooth flatten around monuments
        const mons = MATERI.monuments;
        for (let i = 0; i < mons.length; i++) {
          const m = mons[i];
          if (m.id === "gua_hira" || m.id === "gua_tsur" || m.id === "bani_saad") continue;
          const dm = Math.hypot(x - m.x, z - m.z);
          if (dm < m.r + 6) {
            h = lerp(m.id === "abwa" ? 1.35 : 0.45, h, smoothstep(m.r * 0.65, m.r + 6, dm));
          }
        }
        return h;
      }

      /* Tinggi tepat pada bidang segitiga mesh pasir (step = 8) agar kaki tidak tembus */
      function getRenderGroundY(x, z) {
        const step = 8, gx = x - WORLD_MIN, gz = z - WORLD_MIN;
        const ix = Math.floor(gx / step), iz = Math.floor(gz / step);
        const x0 = WORLD_MIN + ix * step, z0 = WORLD_MIN + iz * step;
        const u = (x - x0) / step, v = (z - z0) / step;
        const h00 = getGroundY(x0, z0), h10 = getGroundY(x0 + step, z0);
        const h01 = getGroundY(x0, z0 + step), h11 = getGroundY(x0 + step, z0 + step);
        // Cocok dengan pola diagonal buildTerrain: (x0,z0)-(x1,z0)-(x1,z1) & (x0,z0)-(x1,z1)-(x0,z1)
        if (u >= v) return h00 + (h10 - h00) * u + (h11 - h10) * v;
        return h00 + (h11 - h01) * u + (h01 - h00) * v;
      }

      const getTerrainHeight = (x, z) => getRenderGroundY(x, z);

      function getGroundNormal(x, z) {
        const e = 0.7;
        const hL = getGroundY(x - e, z), hR = getGroundY(x + e, z);
        const hD = getGroundY(x, z - e), hU = getGroundY(x, z + e);
        const nx = hL - hR, ny = 2 * e, nz = hD - hU;
        const l = Math.hypot(nx, ny, nz) || 1;
        return [nx / l, ny / l, nz / l];
      }

      /* Solid cylinder/box colliders for strict camera ray-march collision */
      const camColliders = [
        { type: "cyl", x: -10, z: 32, r: 4.2, minY: 0, maxY: 6 },               // Ka'bah masa Quraisy (diputar 45°)
        { type: "box", x: 12, z: 42, hx: 3.8, hz: 3.2, minY: 0, maxY: 4.5 },     // Maulid house
        { type: "box", x: -36, z: 46, hx: 3.9, hz: 3.2, minY: 0, maxY: 4.6 },    // Darul Arqam
        { type: "box", x: -4, z: -72, hx: 6.2, hz: 3.2, minY: 0, maxY: 6.6 },    // Kota Bushra gate
        { type: "cyl", x: 56, z: -18, r: 5.2, minY: 0, maxY: 19.0 },             // Gua Hira rock core
        { type: "cyl", x: -16, z: 82, r: 4.6, minY: 0, maxY: 14.5 },             // Gua Tsur rock core
        // Rumah-rumah sekitar Ka'bah (±605 M) termasuk Darun Nadwah
        { type: "cyl", x: -23.8, z: 18.2, r: 4.1, minY: 0, maxY: 4.0 },          // Darun Nadwah
        { type: "cyl", x: -16.2, z: 13.8, r: 2.6, minY: 0, maxY: 3.1 },          // Utara-Barat
        { type: "cyl", x: -2.2, z: 13.6, r: 2.8, minY: 0, maxY: 3.2 },           // Utara-Timur
        { type: "cyl", x: 6.8, z: 22.4, r: 2.6, minY: 0, maxY: 3.0 },            // Timur-Utara
        { type: "cyl", x: 9.2, z: 34.8, r: 2.8, minY: 0, maxY: 3.3 },            // Timur
        { type: "cyl", x: 2.8, z: 46.8, r: 2.6, minY: 0, maxY: 3.0 },            // Tenggara
        { type: "cyl", x: -16.4, z: 51.2, r: 2.8, minY: 0, maxY: 3.3 },          // Selatan-Barat
        { type: "cyl", x: -26.2, z: 45.2, r: 2.7, minY: 0, maxY: 3.1 },          // Barat-Selatan
        { type: "cyl", x: -29.2, z: 31.4, r: 2.8, minY: 0, maxY: 3.2 },          // Barat
        { type: "cyl", x: -28.0, z: 24.4, r: 2.5, minY: 0, maxY: 2.9 }           // Barat-Utara
      ];

      camColliders.forEach(move);

      const solidColliders = camColliders.map(c => ({ ...c }));
      function addSolidCyl(x, z, r) {
        solidColliders.push({ type: "cyl", x: x + SHX, z: z + SHZ, r });
      }
      function addSolidBox(x, z, hx, hz) {
        solidColliders.push({ type: "box", x: x + SHX, z: z + SHZ, hx, hz });
      }
      function resolvePlayerCollision(x, z, r) {
        let px = x, pz = z;
        for (let iter = 0; iter < 3; iter++) {
          for (let i = 0; i < solidColliders.length; i++) {
            const c = solidColliders[i];
            if (c.type === "box") {
              const cx = clamp(px, c.x - c.hx, c.x + c.hx);
              const cz = clamp(pz, c.z - c.hz, c.z + c.hz);
              const dx = px - cx, dz = pz - cz;
              const d2 = dx * dx + dz * dz;
              if (d2 < r * r) {
                if (d2 > 1e-6) {
                  const d = Math.sqrt(d2);
                  px = cx + (dx / d) * r;
                  pz = cz + (dz / d) * r;
                } else {
                  const penX = c.hx - Math.abs(px - c.x) + r;
                  const penZ = c.hz - Math.abs(pz - c.z) + r;
                  if (penX < penZ) px += (px >= c.x ? penX : -penX);
                  else pz += (pz >= c.z ? penZ : -penZ);
                }
              }
            } else {
              const dx = px - c.x, dz = pz - c.z;
              const minD = c.r + r;
              const d2 = dx * dx + dz * dz;
              if (d2 < minD * minD) {
                const d = Math.sqrt(d2) || 0.001;
                px = c.x + (dx / d) * minD;
                pz = c.z + (dz / d) * minD;
              }
            }
          }
        }
        return [px, pz];
      }

      function pointHitsCollider(px, py, pz, pad) {
        for (let i = 0; i < camColliders.length; i++) {
          const c = camColliders[i];
          if (py < c.minY - pad || py > c.maxY + pad) continue;
          if (c.type === "box") {
            if (Math.abs(px - c.x) < c.hx + pad && Math.abs(pz - c.z) < c.hz + pad) return true;
          } else {
            if (Math.hypot(px - c.x, pz - c.z) < c.r + pad) return true;
          }
        }
        return false;
      }

      /* =====================================================================
         5. MESH BUILDER (CACHED VBOs, ORGANIC PALMS, 8 MONUMENTS, CAMELS)
         ===================================================================== */
      class MB {
        constructor() { this.d = []; }
        v(px, py, pz, nx, ny, nz, c, mat) { this.d.push(px + SHX, py, pz + SHZ, nx, ny, nz, c[0], c[1], c[2], mat || 0); }
        tri(a, b, c, na, nb, nc, col, mat) {
          this.v(a[0], a[1], a[2], na[0], na[1], na[2], col, mat);
          this.v(b[0], b[1], b[2], nb[0], nb[1], nb[2], col, mat);
          this.v(c[0], c[1], c[2], nc[0], nc[1], nc[2], col, mat);
        }
        quad(a, b, c, d, n, col, mat) { this.tri(a, b, c, n, n, n, col, mat); this.tri(a, c, d, n, n, n, col, mat); }
        box(cx, cy, cz, sx, sy, sz, col, mat) {
          const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5, y0 = cy - sy * 0.5, y1 = cy + sy * 0.5, z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
          this.quad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0],col,mat);
          this.quad([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],[0,-1,0],col,mat);
          this.quad([x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[x1,y0,z1],[0,0,1],col,mat);
          this.quad([x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],[0,0,-1],col,mat);
          this.quad([x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[x1,y0,z0],[1,0,0],col,mat);
          this.quad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[-1,0,0],col,mat);
        }
        ellipsoid(cx, cy, cz, rx, ry, rz, seg, ring, col, mat) {
          const nrm = n => { const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0]/l, n[1]/l, n[2]/l]; };
          for (let i = 0; i < ring; i++) {
            const t0 = (i / ring) * Math.PI, t1 = ((i + 1) / ring) * Math.PI;
            for (let j = 0; j < seg; j++) {
              const p0 = (j / seg) * Math.PI * 2, p1 = ((j + 1) / seg) * Math.PI * 2;
              const pt = (t, p) => {
                const st = Math.sin(t), ct = Math.cos(t), cp = Math.cos(p), sp = Math.sin(p);
                return [[cx + rx * st * cp, cy + ry * ct, cz + rz * st * sp], nrm([st * cp / rx, ct / ry, st * sp / rz])];
              };
              const a = pt(t0, p0), b = pt(t0, p1), c = pt(t1, p1), d = pt(t1, p0);
              this.tri(a[0], b[0], c[0], a[1], b[1], c[1], col, mat);
              this.tri(a[0], c[0], d[0], a[1], c[1], d[1], col, mat);
            }
          }
        }
        cyl(cx, y0, cz, rBot, rTop, h, seg, col, mat) {
          for (let j = 0; j < seg; j++) {
            const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
            const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
            this.tri([cx + rBot * c0, y0, cz + rBot * s0], [cx + rBot * c1, y0, cz + rBot * s1], [cx + rTop * c1, y0 + h, cz + rTop * s1], [c0, 0.2, s0], [c1, 0.2, s1], [c1, 0.2, s1], col, mat);
            this.tri([cx + rBot * c0, y0, cz + rBot * s0], [cx + rTop * c1, y0 + h, cz + rTop * s1], [cx + rTop * c0, y0 + h, cz + rTop * s0], [c0, 0.2, s0], [c1, 0.2, s1], [c0, 0.2, s0], col, mat);
          }
        }
        tube(a, b, r0, r1, col, mat) {
          const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, n = d.map(v => v / L);
          const h = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
          const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
          const u0 = cross(n, h), ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = cross(n, u);
          for (let j = 0; j < 9; j++) {
            const [p, q] = [j, j + 1].map(k => u.map((v, i) => v * Math.cos(k * Math.PI * 2 / 9) + w[i] * Math.sin(k * Math.PI * 2 / 9)));
            const A = a.map((v, i) => v + p[i] * r0), B = a.map((v, i) => v + q[i] * r0), C = b.map((v, i) => v + q[i] * r1), D = b.map((v, i) => v + p[i] * r1);
            this.tri(A, B, C, p, q, q, col, mat); this.tri(A, C, D, p, q, p, col, mat);
          }
          this.ellipsoid(a[0], a[1], a[2], r0, r0, r0, 8, 5, col, mat);
          this.ellipsoid(b[0], b[1], b[2], r1, r1, r1, 8, 5, col, mat);
        }
        build() {
          const buf = gl.createBuffer();
          const arr = new Float32Array(this.d);
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
          return { buf, count: arr.length / 10, data: arr }; // data dipakai char3d.js
        }
      }

      function buildSky() {
        const d = [], seg = 18, ring = 12;
        for (let i = 0; i < ring; i++) {
          const t0 = (i / ring) * Math.PI, t1 = ((i + 1) / ring) * Math.PI;
          for (let j = 0; j < seg; j++) {
            const p0 = (j / seg) * Math.PI * 2, p1 = ((j + 1) / seg) * Math.PI * 2;
            const pt = (t, p) => [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)];
            const a = pt(t0, p0), b = pt(t0, p1), c = pt(t1, p1), e = pt(t1, p0);
            d.push(...a, ...b, ...c, ...a, ...c, ...e);
          }
        }
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
        return { buf, count: d.length / 3 };
      }

      function buildTerrain() {
        const chunks = [], C = 96, step = 8, n = 12;
        for (let cz = WORLD_MIN; cz < WORLD_MAX; cz += C) for (let cx = WORLD_MIN; cx < WORLD_MAX; cx += C) {
          const mb = new MB();
          for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
            const x0 = cx + ix * step, z0 = cz + iz * step, x1 = x0 + step, z1 = z0 + step, c = biome(x0 + 4, z0 + 4);
            const v = (x, z) => [x, getGroundY(x, z), z];
            mb.tri(v(x0, z0), v(x1, z0), v(x1, z1), getGroundNormal(x0, z0), getGroundNormal(x1, z0), getGroundNormal(x1, z1), c, 3.0);
            mb.tri(v(x0, z0), v(x1, z1), v(x0, z1), getGroundNormal(x0, z0), getGroundNormal(x1, z1), getGroundNormal(x0, z1), c, 3.0);
          }
          chunks.push({ x: cx + C / 2, z: cz + C / 2, mesh: mb.build() });
        }
        return chunks;
      }

      function buildWater() {
        const mb = new MB(), wc = [0.16, 0.44, 0.54];
        mb.quad([-1000, -0.32, -1000], [1000, -0.32, -1000], [1000, -0.32, 1000], [-1000, -0.32, 1000], [0, 1, 0], wc, 4.0);
        mb.ellipsoid(byId("bani_saad").x + 3, -0.16, byId("bani_saad").z, 6.0, 0.12, 5.0, 14, 4, wc, 4.0);
        return mb.build();
      }

      function buildPalm() {
        const mb = new MB();
        const tA = [0.46, 0.32, 0.21], tB = [0.36, 0.24, 0.15];
        const leafA = [0.22, 0.48, 0.24], leafB = [0.30, 0.55, 0.28];
        let py = 0, h = 5.2, segs = 7;
        for (let i = 0; i < segs; i++) {
          const t = i / segs;
          mb.cyl(0, py, 0, lerp(0.30, 0.17, t), lerp(0.27, 0.15, (i + 1) / segs), h / segs + 0.05, 7, i % 2 === 0 ? tA : tB, 0);
          py += h / segs;
        }
        // Crownshaft + date clusters
        mb.ellipsoid(0, py + 0.08, 0, 0.24, 0.32, 0.24, 7, 4, [0.24, 0.38, 0.18], 0);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          mb.ellipsoid(Math.cos(a) * 0.24, py - 0.16, Math.sin(a) * 0.24, 0.13, 0.24, 0.13, 6, 3, [0.68, 0.42, 0.16], 0);
        }
        // 8 Organic arching fronds tightly anchored at the crownshaft
        for (let f = 0; f < 8; f++) {
          const ang = (f / 8) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
          const droop = f % 2 === 0 ? 1.0 : 0.72;
          let prev = [0, py + 0.20, 0];
          for (let s = 1; s <= 5; s++) {
            const u = s / 5, dist = u * 2.65;
            const archY = Math.sin(u * Math.PI * 0.78) * 1.08 * droop - u * u * 1.25;
            const cur = [ca * dist, py + 0.20 + archY, sa * dist];
            const w = (1 - u * 0.76) * 0.42, px = -sa * w, pz = ca * w;
            mb.tri(prev, [cur[0] + px, cur[1] - 0.09, cur[2] + pz], cur, [0, 0.92, 0], [0, 0.92, 0], [0, 0.92, 0], s % 2 === 0 ? leafA : leafB, 5.0);
            mb.tri(prev, cur, [cur[0] - px, cur[1] - 0.09, cur[2] - pz], [0, 0.92, 0], [0, 0.92, 0], [0, 0.92, 0], s % 2 === 0 ? leafA : leafB, 5.0);
            prev = cur;
          }
        }
        return mb.build();
      }

      const palmList = [
        [37, 17, 1.05, 0.3], [48, 15, 0.96, 1.5], [50, 26, 1.04, 2.5],
        [-27, -11, 0.95, 1.1], [-16, -12, 0.88, 2.1],
        [-19, 36, 0.90, 0.5], [2, 36, 0.92, 1.8],
        [18, 44, 0.88, 2.7], [-31, 49, 0.92, 0.9], []].slice(0, -1).map(([x, z, s, rot]) => [...shift(x, z), s, rot]);
      MATERI.monuments.filter(m => m.shape === "o" || m.shape === "t" || m.id === "madinah").forEach(m => [[-7, -5], [8, -3], [6, 7], [-8, 6]].forEach(([a, b], i) => palmList.push([m.x + a, m.z + b, 0.95, i])));
      palmList.forEach((p, i) => {
        palmList[i] = { x: p[0], z: p[1], y: getGroundY(p[0], p[1]), s: p[2], rot: p[3] };
        solidColliders.push({ type: "cyl", x: p[0], z: p[1], r: 0.36 * p[2] });
      });

      function addTent(mb, x, z, rot) {
        const gy = getGroundY(x, z), c = Math.cos(rot || 0), s = Math.sin(rot || 0);
        const pt = (lx, ly, lz) => [x + lx * c - lz * s, gy + ly, z + lx * s + lz * c];
        addSolidCyl(x, z, 1.55);
        mb.cyl(...pt(-1.5, 0, 0), 0.05, 0.05, 2.1, 5, [0.38, 0.25, 0.14], 0);
        mb.cyl(...pt(1.5, 0, 0), 0.05, 0.05, 2.1, 5, [0.38, 0.25, 0.14], 0);
        mb.quad(pt(-1.7, 2.0, 0), pt(0, 2.0, 0), pt(0, 0.35, 1.9), pt(-1.8, 0.35, 1.9), [0, 0.8, 0.6], [0.76, 0.35, 0.22], 0);
        mb.quad(pt(0, 2.0, 0), pt(1.7, 2.0, 0), pt(1.8, 0.35, 1.9), pt(0, 0.35, 1.9), [0, 0.8, 0.6], [0.92, 0.86, 0.75], 0);
        mb.quad(pt(-1.7, 2.0, 0), pt(-1.8, 0.35, -1.9), pt(0, 0.35, -1.9), pt(0, 2.0, 0), [0, 0.8, -0.6], [0.92, 0.86, 0.75], 0);
        mb.quad(pt(0, 2.0, 0), pt(0, 0.35, -1.9), pt(1.8, 0.35, -1.9), pt(1.7, 2.0, 0), [0, 0.8, -0.6], [0.76, 0.35, 0.22], 0);
      }

      function addWell(mb, x, z) {
        const gy = getGroundY(x, z);
        addSolidCyl(x, z, 1.0);
        mb.cyl(x, gy, z, 0.9, 0.88, 0.82, 10, [0.78, 0.65, 0.49], 6.0);
        mb.ellipsoid(x, gy + 0.75, z, 0.72, 0.08, 0.72, 8, 3, [0.15, 0.38, 0.48], 4.0);
      }

      function addProps(mb, x, z) {
        const gy = getGroundY(x, z);
        addSolidCyl(x + 0.25, z, 0.72);
        mb.box(x, gy + 0.34, z, 0.66, 0.68, 0.66, [0.56, 0.38, 0.22], 0);
        mb.ellipsoid(x + 0.68, gy + 0.38, z + 0.14, 0.24, 0.38, 0.24, 8, 5, [0.72, 0.40, 0.24], 0);
      }

      function buildStaticWorld() {
        const mb = new MB();
        const adobe = [0.82, 0.70, 0.54], adobeDark = [0.68, 0.55, 0.40], ochre = [0.78, 0.60, 0.38];
        const black = [0.10, 0.09, 0.09], gold = [0.86, 0.67, 0.28], white = [0.95, 0.93, 0.89];
        const rockDark = [0.46, 0.33, 0.24], rockMid = [0.60, 0.44, 0.31], rockRed = [0.62, 0.34, 0.24];
        const wood = [0.38, 0.24, 0.14], flame = [1.0, 0.78, 0.32];
        SHX = byId("kabah").x - OLD.kabah[0]; SHZ = byId("kabah").z - OLD.kabah[1];

        // 1. Ka'bah & Sekitarnya — Masa Quraisy (±605 M) sebelum Masjidil Haram
        let gy = getGroundY(-10, 32);
        const qStone = [0.54, 0.48, 0.42];
        const qStoneDark = [0.45, 0.39, 0.34];
        const qBeam = [0.31, 0.20, 0.12];
        const qRed = [0.50, 0.14, 0.13];
        const qCream = [0.92, 0.86, 0.74];
        const qSilver = [0.78, 0.80, 0.82];
        const qSand = [0.74, 0.60, 0.43];
        const qGravel = [0.58, 0.49, 0.39];

        // Helper bidang dinding putar & kotak putar (quad/tri saja, ringan WebGL1)
        const wallBand = (p0, p1, y0, y1, n, off, col, mat) => {
          const ax = p0[0] + n[0] * off, az = p0[1] + n[2] * off;
          const bx = p1[0] + n[0] * off, bz = p1[1] + n[2] * off;
          mb.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, col, mat);
        };
        const rotBox = (cx, y0, cz, sx, sy, sz, yaw, col, mat) => {
          const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx * 0.5, hz = sz * 0.5, y1 = y0 + sy;
          const pt = (lx, lz, y) => [cx + lx * c - lz * s, y, cz + lx * s + lz * c];
          const nrm = (nx, nz) => [nx * c - nz * s, 0, nx * s + nz * c];
          const b0 = pt(-hx, -hz, y0), b1 = pt(hx, -hz, y0), b2 = pt(hx, hz, y0), b3 = pt(-hx, hz, y0);
          const t0 = pt(-hx, -hz, y1), t1 = pt(hx, -hz, y1), t2 = pt(hx, hz, y1), t3 = pt(-hx, hz, y1);
          mb.quad(t0, t1, t2, t3, [0, 1, 0], col, mat);
          mb.quad(b0, b1, t1, t0, nrm(0, -1), col, mat);
          mb.quad(b1, b2, t2, t1, nrm(1, 0), col, mat);
          mb.quad(b2, b3, t3, t2, nrm(0, 1), col, mat);
          mb.quad(b3, b0, t0, t3, nrm(-1, 0), col, mat);
        };

        // Halaman pasir & kerikil (tanpa lantai marmer putih & tanpa tiang obor)
        mb.ellipsoid(-10, gy + 0.03, 32, 13.5, 0.05, 13.5, 16, 3, qSand, 0);
        for (let i = 0; i < 14; i++) {
          const ang = i * 2.399 + 0.3, rad = 5.4 + (i % 4) * 1.9;
          const px = -10 + Math.cos(ang) * rad, pz = 32 + Math.sin(ang) * rad;
          mb.ellipsoid(px, getGroundY(px, pz) + 0.05, pz, 0.22 + (i % 3) * 0.07, 0.07, 0.18 + (i % 2) * 0.08, 6, 3, qGravel, 0);
        }

        // Sudut Ka'bah diputar 45° menghadap mata angin (tinggi total 5.2)
        const kE = [-5.8, 32.4], kN = [-10.4, 27.8], kW = [-14.2, 31.6], kS = [-9.6, 36.2];
        const kWalls = [
          [kE, kN, [0.7071, 0, -0.7071]],   // Timur Laut (dinding pintu)
          [kN, kW, [-0.7071, 0, -0.7071]],  // Barat Laut (sisi Hijr & Mizab)
          [kW, kS, [-0.7071, 0, 0.7071]],   // Barat Daya
          [kS, kE, [0.7071, 0, 0.7071]]     // Tenggara
        ];

        // 16 lapis batu berselang 15 lapis kayu tipis (16 * 0.25 + 15 * 0.08 = 5.20)
        let wy = gy;
        for (let i = 0; i < 16; i++) {
          const hStone = 0.25;
          const cStone = i % 2 === 0 ? qStone : qStoneDark;
          kWalls.forEach(([a, b, n]) => wallBand(a, b, wy, wy + hStone, n, 0, cStone, 6.0));
          wy += hStone;
          if (i < 15) {
            const hBeam = 0.08;
            kWalls.forEach(([a, b, n]) => wallBand(a, b, wy, wy + hBeam, n, 0.03, qBeam, 0));
            wy += hBeam;
          }
        }

        // Atap datar & bibir atap sedikit menonjol
        const kTop = gy + 5.2;
        mb.quad([kE[0], kTop, kE[1]], [kN[0], kTop, kN[1]], [kW[0], kTop, kW[1]], [kS[0], kTop, kS[1]], [0, 1, 0], qStoneDark, 6.0);
        const kLip = (p, d) => [p[0] + (p[0] + 10) * d, p[1] + (p[1] - 32) * d];
        const lE = kLip(kE, 0.05), lN = kLip(kN, 0.05), lW = kLip(kW, 0.05), lS = kLip(kS, 0.05);
        [
          [lE, lN, [0.7071, 0, -0.7071]],
          [lN, lW, [-0.7071, 0, -0.7071]],
          [lW, lS, [-0.7071, 0, 0.7071]],
          [lS, lE, [0.7071, 0, 0.7071]]
        ].forEach(([a, b, n]) => wallBand(a, b, kTop - 0.04, kTop + 0.18, n, 0, qStoneDark, 6.0));
        mb.quad([lE[0], kTop + 0.18, lE[1]], [lN[0], kTop + 0.18, lN[1]], [lW[0], kTop + 0.18, lW[1]], [lS[0], kTop + 0.18, lS[1]], [0, 1, 0], qStone, 6.0);

        // Kain penutup bagian atas dinding (bergaris merah tua & krem)
        const clothStripes = [
          [4.02, 4.30, qRed],
          [4.30, 4.48, qCream],
          [4.48, 4.78, qRed],
          [4.78, 4.94, qCream],
          [4.94, 5.14, qRed]
        ];
        kWalls.forEach(([a, b, n]) => {
          clothStripes.forEach(([y0, y1, col]) => wallBand(a, b, gy + y0, gy + y1, n, 0.08, col, 0));
        });

        // Hajar Aswad di sudut Timur (-5.8, 32.4), tinggi ±0.9, hitam berbingkai perak
        mb.ellipsoid(-5.70, gy + 0.92, 32.4, 0.24, 0.34, 0.24, 9, 6, qSilver, 1.0);
        mb.ellipsoid(-5.58, gy + 0.92, 32.4, 0.15, 0.24, 0.15, 9, 6, black, 0);

        // Pintu kayu di dinding timur laut dekat sudut Timur (-7.2, 31.0), ambang bawah ±1.2
        const dA = [-6.65, 31.55], dB = [-7.75, 30.45], dN = [0.7071, 0, -0.7071];
        wallBand([-6.54, 31.66], [-7.86, 30.34], gy + 1.12, gy + 3.06, dN, 0.055, qBeam, 0); // kusen kayu
        wallBand(dA, dB, gy + 1.20, gy + 2.96, dN, 0.085, wood, 0);                           // daun pintu
        mb.ellipsoid(-7.05 + dN[0] * 0.12, gy + 1.95, 31.15 + dN[2] * 0.12, 0.07, 0.07, 0.07, 6, 4, gold, 1.0); // pegangan

        // Hijr Ismail: tembok batu rendah setengah lingkaran di luar dinding barat laut (pusat -12.3, 29.7, r ±3.5)
        const hCx = -12.3, hCz = 29.7, hR = 3.5, hSeg = 14, hStart = -Math.PI * 0.75 - 1.24, hEnd = -Math.PI * 0.75 + 1.24;
        for (let i = 0; i < hSeg; i++) {
          const a0 = hStart + (hEnd - hStart) * (i / hSeg);
          const a1 = hStart + (hEnd - hStart) * ((i + 1) / hSeg);
          const am = (a0 + a1) * 0.5;
          const x0 = hCx + Math.cos(a0) * hR, z0 = hCz + Math.sin(a0) * hR;
          const x1 = hCx + Math.cos(a1) * hR, z1 = hCz + Math.sin(a1) * hR;
          const hY = getGroundY((x0 + x1) * 0.5, (z0 + z1) * 0.5);
          const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
          const sLen = Math.hypot(x1 - x0, z1 - z0) + 0.06;
          rotBox(mx, hY, mz, sLen, 1.10, 0.44, -am + Math.PI * 0.5, qStone, 6.0);
          rotBox(mx, hY + 1.10, mz, sLen + 0.03, 0.12, 0.50, -am + Math.PI * 0.5, qStoneDark, 6.0);
        }

        // Mizab: talang emas kecil dari atap barat laut mengarah ke Hijr Ismail
        mb.tube([-12.15, kTop - 0.02, 29.85], [-13.10, kTop - 0.16, 28.90], 0.11, 0.09, gold, 1.0);

        // Maqam Ibrahim: batu kecil di (-5.1, 28.9)
        const gyMaq = getGroundY(-5.1, 28.9);
        addSolidCyl(-5.1, 28.9, 0.6);
        rotBox(-5.1, gyMaq, 28.9, 0.96, 0.24, 0.84, Math.PI * 0.25, qStoneDark, 6.0);
        mb.ellipsoid(-5.1, gyMaq + 0.52, 28.9, 0.34, 0.32, 0.30, 8, 5, [0.76, 0.67, 0.54], 6.0);

        // Sumur Zamzam di (-3.5, 37): bibir batu, air, tiang kayu, tali, timba kulit
        const zx = -3.5, zz = 37.0, gyZ = getGroundY(zx, zz);
        addSolidCyl(zx, zz, 1.15);
        mb.cyl(zx, gyZ, zz, 1.05, 0.98, 0.86, 12, qStone, 6.0);
        mb.cyl(zx, gyZ + 0.86, zz, 1.06, 1.04, 0.12, 12, qStoneDark, 6.0);
        mb.ellipsoid(zx, gyZ + 0.72, zz, 0.82, 0.08, 0.82, 10, 3, [0.15, 0.39, 0.49], 4.0);
        mb.cyl(zx - 0.92, gyZ + 0.82, zz, 0.06, 0.055, 1.75, 6, wood, 0);
        mb.cyl(zx + 0.92, gyZ + 0.82, zz, 0.06, 0.055, 1.75, 6, wood, 0);
        mb.tube([zx - 1.00, gyZ + 2.52, zz], [zx + 1.00, gyZ + 2.52, zz], 0.055, 0.055, wood, 0);
        mb.cyl(zx, gyZ + 1.24, zz, 0.018, 0.018, 1.28, 5, [0.68, 0.56, 0.38], 0); // tali
        mb.cyl(zx, gyZ + 0.96, zz, 0.18, 0.22, 0.30, 8, [0.34, 0.21, 0.12], 0);    // timba kulit

        // Rumah batu & tanah liat beratap datar melingkar (radius 17–22, >= 4 lorong lebar)
        const houses = [
          [-23.8, 18.2, 7.6, 3.6, 4.6,  Math.PI * 0.25, adobeDark], // Darun Nadwah (barat laut, balai lebih besar)
          [-16.2, 13.8, 4.4, 2.7, 3.4,  0.32, adobe],               // Utara-Barat
          [ -2.2, 13.6, 4.8, 2.8, 3.6, -0.30, ochre],               // Utara-Timur (lorong utara terbuka)
          [  6.8, 22.4, 4.2, 2.6, 3.5, -1.05, adobe],               // Timur-Utara (lorong ke Hira terbuka)
          [  9.2, 34.8, 4.6, 2.9, 3.6, -1.62, adobeDark],           // Timur (lorong ke Maulid terbuka)
          [  2.8, 46.8, 4.2, 2.6, 3.4, -2.18, adobe],               // Tenggara
          [-16.4, 51.2, 4.8, 2.9, 3.6,  2.82, ochre],               // Selatan-Barat (lorong ke Tsur terbuka)
          [-26.2, 45.2, 4.4, 2.7, 3.5,  2.35, adobe],               // Barat-Selatan (lorong ke Darul Arqam terbuka)
          [-29.2, 31.4, 4.8, 2.8, 3.6,  1.58, adobeDark],           // Barat
          [-28.0, 24.4, 4.0, 2.5, 3.2,  1.20, adobe]                // Barat-Utara
        ];
        houses.forEach(([hx, hz, sx, sy, sz, yaw, col], idx) => {
          const hy = getGroundY(hx, hz);
          addSolidCyl(hx, hz, Math.max(sx, sz) * 0.44);
          rotBox(hx, hy, hz, sx, sy, sz, yaw, col, 6.0);
          rotBox(hx, hy + sy, hz, sx + 0.34, 0.24, sz + 0.34, yaw, adobeDark, 6.0);
          // Pintu kayu menghadap ke arah Ka'bah
          const toX = -10 - hx, toZ = 32 - hz, tl = Math.hypot(toX, toZ) || 1;
          const dx = hx + (toX / tl) * (sz * 0.50 + 0.04);
          const dz = hz + (toZ / tl) * (sz * 0.50 + 0.04);
          rotBox(dx, hy, dz, idx === 0 ? 1.55 : 0.96, idx === 0 ? 2.15 : 1.72, 0.14, yaw, wood, 0);
        });
        SHX = byId("maulid").x - OLD.maulid[0]; SHZ = byId("maulid").z - OLD.maulid[1];

        // 2. Maulid Nabi (Rumah Bani Hasyim: 12, 42)
        gy = getGroundY(12, 42);
        mb.box(12, gy + 0.18, 42, 9.4, 0.36, 8.2, adobeDark, 6.0);
        mb.box(12, gy + 1.85, 42, 6.4, 3.0, 5.4, adobe, 6.0);
        mb.box(12, gy + 3.45, 42, 6.8, 0.34, 5.8, adobeDark, 6.0);
        mb.box(12, gy + 1.25, 44.74, 1.3, 2.0, 0.16, wood, 0);
        mb.ellipsoid(10.0, gy + 2.4, 45.0, 0.22, 0.28, 0.22, 6, 4, flame, 2.0);
        addTent(mb, 18.2, 39.2, 0.45);
        addProps(mb, 9.0, 45.4);
        SHX = byId("bani_saad").x - OLD.bani_saad[0]; SHZ = byId("bani_saad").z - OLD.bani_saad[1];

        // 3. Kampung Bani Sa'ad (42, 22)
        gy = getGroundY(42, 22);
        addTent(mb, 38.5, 25.0, 0.4);
        addTent(mb, 44.5, 16.5, -0.5);
        addWell(mb, 40.5, 20.5);
        addProps(mb, 36.2, 21.8);
        mb.ellipsoid(39.8, gy + 0.3, 22.8, 0.34, 0.32, 0.34, 7, 4, flame, 2.0);
        SHX = byId("abwa").x - OLD.abwa[0]; SHZ = byId("abwa").z - OLD.abwa[1];

        // 4. Al-Abwa' (-22, -8) — Warm sandstone walls, plinths, corner pillars, marker & rug
        gy = getGroundY(-22, -8);
        mb.box(-22, gy + 0.50, -11.6, 8.0, 0.96, 0.58, adobe, 6.0);
        mb.box(-22, gy + 1.04, -11.6, 8.2, 0.16, 0.68, adobeDark, 6.0);
        mb.box(-22, gy + 0.50, -4.4, 8.0, 0.96, 0.58, adobe, 6.0);
        mb.box(-22, gy + 1.04, -4.4, 8.2, 0.16, 0.68, adobeDark, 6.0);
        [[-26,-11.6],[-18,-11.6],[-26,-4.4],[-18,-4.4]].forEach(([px, pz]) => mb.box(px, gy + 0.68, pz, 0.80, 1.36, 0.80, adobeDark, 6.0));
        mb.box(-22, gy + 0.40, -8, 2.4, 0.46, 1.2, white, 1.0);
        mb.box(-22, gy + 0.06, -6.3, 2.1, 0.05, 1.0, [0.64, 0.28, 0.22], 0);
        addWell(mb, -17.2, -3.5);
        addProps(mb, -24.5, -5.2);
        mb.ellipsoid(-18.6, gy + 1.48, -4.4, 0.22, 0.26, 0.22, 6, 4, flame, 2.0);
        SHX = byId("bushra").x - OLD.bushra[0]; SHZ = byId("bushra").z - OLD.bushra[1];

        // 5. Kota Bushra (-4, -72)
        gy = getGroundY(-4, -72);
        mb.box(-4, gy + 2.5, -73.0, 12.2, 4.8, 5.8, ochre, 6.0);
        mb.ellipsoid(-4, gy + 5.1, -73.0, 3.0, 2.1, 2.8, 12, 7, [0.76, 0.44, 0.28], 0);
        mb.box(-9.0, gy + 3.0, -69.8, 2.5, 5.8, 2.5, adobeDark, 6.0);
        mb.box(1.0, gy + 3.0, -69.8, 2.5, 5.8, 2.5, adobeDark, 6.0);
        mb.box(-4, gy + 1.5, -70.0, 2.8, 3.0, 0.4, [0.16, 0.12, 0.09], 0);
        addProps(mb, -7.8, -66.5);
        mb.ellipsoid(-4, gy + 3.5, -69.4, 0.26, 0.32, 0.26, 6, 4, flame, 2.0);
        SHX = byId("gua_hira").x - OLD.gua_hira[0]; SHZ = byId("gua_hira").z - OLD.gua_hira[1];

        // 6. Gua Hira (Jabal Nur: 56, -18)
        gy = getGroundY(56, -18);
        [[0,-1.4,0,7.0,3.2,6.2,rockDark],[-3.8,0.2,1.8,4.0,2.8,3.6,rockMid],[3.8,0.4,1.6,4.2,2.9,3.8,rockDark],[0,3.2,-1.6,4.8,2.6,3.8,rockMid],[0,4.8,-0.6,3.4,1.8,2.8,rockDark]].forEach(([ox,oy,oz,rx,ry,rz,c]) => {
          mb.ellipsoid(56 + ox, gy + oy, -18 + oz, rx, ry, rz, 9, 5, c, 0);
        });
        mb.ellipsoid(56, gy + 1.5, -13.2, 1.35, 1.6, 1.2, 8, 5, [0.06, 0.04, 0.04], 0);
        mb.ellipsoid(56, gy + 1.15, -11.9, 0.30, 0.36, 0.30, 7, 4, flame, 2.0);
        SHX = byId("darul_arqam").x - OLD.darul_arqam[0]; SHZ = byId("darul_arqam").z - OLD.darul_arqam[1];

        // 7. Darul Arqam (-36, 46)
        gy = getGroundY(-36, 46);
        mb.box(-36, gy + 0.18, 46, 9.8, 0.36, 8.2, adobeDark, 6.0);
        mb.box(-36, gy + 1.9, 46, 6.8, 3.1, 5.4, adobe, 6.0);
        mb.box(-36, gy + 3.55, 46, 7.2, 0.34, 5.8, adobeDark, 6.0);
        mb.box(-36, gy + 1.25, 48.74, 1.35, 2.0, 0.16, wood, 0);
        mb.ellipsoid(-33.5, gy + 2.4, 49.0, 0.22, 0.28, 0.22, 6, 4, flame, 2.0);
        addProps(mb, -39.5, 49.2);
        SHX = byId("gua_tsur").x - OLD.gua_tsur[0]; SHZ = byId("gua_tsur").z - OLD.gua_tsur[1];

        // 8. Gua Tsur (-16, 82)
        gy = getGroundY(-16, 82);
        mb.ellipsoid(-18.2, gy + 0.9, 82, 3.9, 4.0, 3.5, 9, 5, rockRed, 0);
        mb.ellipsoid(-13.8, gy + 1.1, 81.6, 3.7, 4.4, 3.4, 9, 5, rockDark, 0);
        mb.ellipsoid(-16.0, gy + 3.1, 81.8, 3.0, 1.7, 3.0, 8, 5, rockRed, 0);
        mb.ellipsoid(-16.0, gy + 0.85, 80.2, 0.26, 0.30, 0.26, 6, 4, flame, 2.0);

        SHX = SHZ = 0;
        const scatter = (c, n, spread, rx, ry, col) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = 16 + spread * Math.sqrt((i + 1) / n), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (seaDist(x, z) > 8) { addSolidCyl(x, z, rx * 0.82); mb.ellipsoid(x, getGroundY(x, z), z, rx, ry, rx * 0.7, 7, 4, col, 0); } } };
        scatter(byId("uhud"), 9, 14, 2.4, 1.8, [0.27, 0.22, 0.20]);
        scatter(byId("kabah"), 14, 60, 2.6, 2.0, [0.33, 0.26, 0.22]);
        scatter(at(24.6, 45), 18, 70, 1.6, 1.0, [0.50, 0.40, 0.31]);
        scatter(at(19.5, 50), 22, 90, 9.0, 2.2, [0.80, 0.43, 0.26]);
        MATERI.roads.forEach(([ax, az, bx, bz]) => {
          const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4), px = -(bz - az) / len, pz = (bx - ax) / len;
          const at = (t, o) => { const x = ax + (bx - ax) * t + px * o, z = az + (bz - az) * t + pz * o; return [x, Math.max(getGroundY(x, z), -0.25) + 0.04, z]; };
          for (let i = 0; i < n; i++) mb.quad(at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1), [0, 1, 0], [0.62, 0.47, 0.32], 0);
        });
        MATERI.monuments.filter(m => m.shape).forEach(m => {
          const y = getGroundY(m.x, m.z), x = m.x, z = m.z;
          if (m.shape === "h") [[-4, 4.5, rockDark], [3, 6, rockMid], [7, 3, rockDark]].forEach(([o, h, c]) => { addSolidCyl(x + o, z - 5, 3.3); mb.ellipsoid(x + o, y, z - 5, 4, h, 3.5, 8, 5, c, 0); });
          else if (m.shape === "s") [-6, 0, 6].forEach((o, i) => { addSolidBox(x + o, z - 4, 2.35, 1.75); mb.box(x + o, y + 3 + i % 2, z - 4, 4.6, 6 + 2 * (i % 2), 3.4, rockRed, 6.0); mb.box(x + o, y + 1.4, z - 2.25, 1.3, 2.6, 0.2, black, 0); });
          else if (m.shape === "t") { addSolidBox(x, z - 6, 5.8, 3.2); [0, 1, 2].forEach(i => mb.box(x, y + 0.5 + i, z - 4 - i * 2, 12 - i * 2, 1, 3, ochre, 6.0)); }
          else { addSolidBox(x, z - 4, 3.05, 2.35); mb.box(x, y + 1.6, z - 4, 6, 3.2, 4.6, adobe, 6.0); mb.box(x, y + 3.35, z - 4, 6.4, 0.3, 5, adobeDark, 6.0); }
          if (m.id === "madinah") { mb.ellipsoid(x, y + 3.6, z - 4, 1.8, 1.7, 1.8, 10, 6, [0.18, 0.48, 0.32], 0); mb.cyl(x + 4.5, y, z - 4, 0.4, 0.3, 8, 7, white, 6.0); }
          if (m.shape === "o") addWell(mb, x + 4, z + 3);
          mb.ellipsoid(x + 2, y + 0.6, z + 1, 0.3, 0.35, 0.3, 6, 4, flame, 2.0);
        });
        return mb.build();
      }

      function buildCamel() {
        const mb = new MB();
        const fur = [0.71, 0.54, 0.36], furSoft = [0.79, 0.63, 0.44], dark = [0.44, 0.31, 0.19];
        const leather = [0.30, 0.19, 0.11], rug = [0.56, 0.17, 0.15], rugTrim = [0.16, 0.34, 0.27], gold = [0.82, 0.64, 0.28];

        // Tubuh dromedary lebih proporsional (dada bidang, pinggang agak ramping)
        mb.ellipsoid(0, 1.60, 0.02, 0.48, 0.48, 0.94, 12, 8, fur, 0);
        mb.ellipsoid(0, 1.56, 0.66, 0.43, 0.49, 0.46, 10, 7, fur, 0);
        mb.ellipsoid(0, 1.52, -0.56, 0.41, 0.43, 0.42, 10, 7, fur, 0);
        mb.ellipsoid(0, 1.26, 0.54, 0.24, 0.14, 0.26, 8, 5, dark, 0);       // bantalan dada
        mb.ellipsoid(0, 2.02, -0.06, 0.37, 0.46, 0.56, 12, 8, furSoft, 0);  // punuk halus

        // Leher melengkung elegan + bulu tipis pangkal leher
        mb.tube([0, 1.62, 0.80], [0, 1.44, 1.38], 0.33, 0.19, fur, 0);
        mb.tube([0, 1.44, 1.38], [0, 1.88, 1.76], 0.19, 0.14, fur, 0);
        mb.ellipsoid(0, 1.44, 1.38, 0.19, 0.19, 0.19, 9, 6, fur, 0);        // sambungan leher bawah
        mb.ellipsoid(0, 1.88, 1.76, 0.14, 0.14, 0.14, 8, 5, fur, 0);        // sambungan leher atas
        // Surai tipis di bawah leher
        [[1.30, 1.22], [1.34, 1.40], [1.48, 1.55], [1.66, 1.67]].forEach(([y, z]) => mb.ellipsoid(0, y, z, 0.07, 0.15, 0.09, 7, 5, dark, 0));
        mb.tube([0, 1.88, 1.76], [0, 2.52, 1.92], 0.135, 0.115, fur, 0);
        mb.tube([0, 1.68, 1.46], [0, 2.18, 1.76], 0.06, 0.045, dark, 0);

        // Kepala, rahang, moncong & mata yang lebih halus
        mb.ellipsoid(0, 2.62, 2.06, 0.155, 0.15, 0.28, 10, 7, fur, 0);
        mb.ellipsoid(0, 2.55, 2.02, 0.135, 0.10, 0.20, 8, 5, furSoft, 0);
        mb.tube([0, 2.60, 2.22], [0, 2.53, 2.48], 0.11, 0.088, furSoft, 0);
        mb.ellipsoid(0, 2.49, 2.47, 0.082, 0.055, 0.07, 8, 5, dark, 0);     // bibir bawah
        [-1, 1].forEach(k => {
          mb.tube([k * 0.105, 2.73, 1.96], [k * 0.17, 2.88, 1.90], 0.042, 0.02, dark, 0); // telinga
          mb.ellipsoid(k * 0.145, 2.67, 2.15, 0.024, 0.028, 0.028, 6, 4, [0.06, 0.05, 0.04], 1.0);
          mb.ellipsoid(k * 0.135, 2.70, 2.15, 0.04, 0.018, 0.04, 6, 4, dark, 0);        // kelopak mata
          mb.ellipsoid(k * 0.055, 2.56, 2.49, 0.018, 0.014, 0.016, 5, 3, [0.08, 0.06, 0.05], 0); // hidung
        });

        // Tali kekang (bridle) kulit dari moncong ke pelana
        mb.cyl(0, 2.52, 2.34, 0.105, 0.105, 0.045, 9, leather, 0);
        [-1, 1].forEach(k => {
          mb.tube([k * 0.10, 2.54, 2.32], [k * 0.24, 2.02, 1.62], 0.018, 0.016, leather, 0);
        });

        // Otot bahu & paha belakang
        [-1, 1].forEach(k => {
          mb.ellipsoid(k * 0.29, 1.45, 0.64, 0.21, 0.38, 0.29, 9, 7, fur, 0);
          mb.ellipsoid(k * 0.28, 1.45, -0.64, 0.22, 0.36, 0.33, 9, 7, fur, 0);
        });
        mb.ellipsoid(0, 2.10, -0.50, 0.20, 0.16, 0.30, 8, 6, fur, 0);       // pinggul atas

        // Ekor dengan rumbai rambut gelap
        mb.tube([0, 1.68, -0.96], [0, 1.12, -1.14], 0.048, 0.028, fur, 0);
        mb.ellipsoid(0, 1.02, -1.16, 0.055, 0.14, 0.055, 7, 5, dark, 0);

        // Pelana kayu berlapis kain tenun & sabuk perut
        mb.ellipsoid(0, 2.18, -0.06, 0.50, 0.22, 0.64, 12, 7, rug, 0);
        mb.box(0, 2.06, -0.06, 1.02, 0.08, 1.10, rugTrim, 0);               // lipatan pinggir kain
        mb.box(0, 2.06, -0.06, 1.04, 0.035, 1.12, gold, 1.0);               // list emas tipis
        mb.cyl(0, 1.56, 0.22, 0.49, 0.49, 0.07, 12, leather, 0);            // sabuk perut
        mb.box(0, 2.42, -0.06, 0.50, 0.11, 0.56, leather, 0);               // dudukan kulit
        mb.tube([0, 2.44, 0.22], [0, 2.74, 0.26], 0.042, 0.034, gold, 1.0); // pegangan depan
        mb.box(0, 2.52, -0.38, 0.42, 0.20, 0.07, leather, 0);               // sandaran belakang
        mb.box(0, 2.61, -0.38, 0.44, 0.045, 0.08, gold, 1.0);
        return mb.build();
      }

      function buildUnits() {
        // Kaki dua ruas supaya lutut bisa ditekuk (unta berlutut)
        const legUpMb = new MB();
        legUpMb.ellipsoid(0, -0.06, 0, 0.15, 0.27, 0.19, 9, 6, [0.71, 0.54, 0.36], 0);   // paha
        legUpMb.tube([0, -0.10, 0], [0, -0.58, 0.055], 0.13, 0.075, [0.70, 0.53, 0.35], 0);
        legUpMb.ellipsoid(0, -0.58, 0.065, 0.098, 0.09, 0.10, 8, 5, [0.46, 0.33, 0.21], 0); // sendi lutut
        const legLowMb = new MB(); // titik nol = lutut
        legLowMb.tube([0, -0.02, 0], [0, -0.58, -0.055], 0.068, 0.052, [0.64, 0.47, 0.30], 0);
        legLowMb.ellipsoid(0, -0.61, -0.045, 0.08, 0.05, 0.09, 7, 4, [0.50, 0.36, 0.23], 0);  // pergelangan
        legLowMb.ellipsoid(0, -0.66, -0.01, 0.145, 0.062, 0.175, 9, 5, [0.34, 0.24, 0.16], 0); // bantalan telapak

        // Tali kendali: digenggam penunggang, atau tersampir di pelana
        const reins = (end) => {
          const mb = new MB();
          [-1, 1].forEach(k => mb.tube([k * 0.24, 2.02, 1.62], [k * end[0], end[1], end[2]], 0.018, 0.016, [0.30, 0.19, 0.11], 0));
          return mb.build();
        };

        const scrollMb = new MB();
        scrollMb.box(0, 0, 0, 0.80, 0.14, 0.46, [0.96, 0.91, 0.80], 2.0);
        scrollMb.cyl(-0.40, -0.1, 0, 0.11, 0.11, 0.2, 7, [0.86, 0.67, 0.28], 1.0);
        scrollMb.cyl(0.40, -0.1, 0, 0.11, 0.11, 0.2, 7, [0.86, 0.67, 0.28], 1.0);

        const beaconMb = new MB();
        beaconMb.cyl(0, 0, 0, 0.24, 0.08, 16, 8, [0.96, 0.80, 0.40], 2.0);

        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]), gl.STATIC_DRAW);

        return { legUp: legUpMb.build(), legLow: legLowMb.build(), reinsRide: reins([0.13, 2.80, 0.48]), reinsIdle: reins([0.28, 2.42, 0.34]), scroll: scrollMb.build(), beacon: beaconMb.build(), quadBuf };
      }

      const actorParts = {};
      function getOutfitParts(id) {
        if (actorParts[id]) return actorParts[id];
        const o = MATERI.outfits.find(x => x.id === id) || MATERI.outfits[0];
        const skin = [0.88, 0.71, 0.56];
        const blush = [0.91, 0.58, 0.54];
        const eyeCol = [0.09, 0.07, 0.07];
        const shine = [0.98, 0.97, 0.95];
        const shoe = [0.24, 0.16, 0.12];
        const robeBot = o.id === "ustadz" || o.id === "musafir" || o.id === "malam";

        // 1. BADAN (origin y=0 di pinggul; dunia y=0.74 -> bahu 1.22 [+0.48], leher 1.32 [+0.58])
        const bodyMb = new MB();
        bodyMb.ellipsoid(0, 0.03, 0, 0.24, 0.14, 0.19, 10, 6, o.bot, 0);
        bodyMb.ellipsoid(0, 0.30, 0, 0.25, 0.27, 0.20, 10, 7, o.top, 0);
        if (robeBot) {
          bodyMb.cyl(0, -0.30, 0, 0.31, 0.23, 0.44, 12, o.top, 0);
          bodyMb.ellipsoid(0, -0.30, 0, 0.31, 0.04, 0.29, 12, 4, o.top, 0);
        } else {
          bodyMb.cyl(0, -0.22, 0, 0.27, 0.22, 0.36, 12, o.top, 0);
          bodyMb.ellipsoid(0, -0.22, 0, 0.27, 0.04, 0.25, 12, 4, o.top, 0);
        }
        if (o.sash) {
          bodyMb.box(-0.11, 0.22, 0.17, 0.085, 0.50, 0.06, o.sash, 0);
          bodyMb.box(0.11, 0.22, 0.17, 0.085, 0.50, 0.06, o.sash, 0);
          bodyMb.cyl(0, 0.05, 0, 0.255, 0.255, 0.07, 10, o.sash, 0);
        }
        if (o.prop === "bag") {
          bodyMb.box(0.24, -0.02, -0.06, 0.14, 0.18, 0.20, [0.42, 0.27, 0.16], 0);
          bodyMb.box(0.24, 0.05, -0.06, 0.15, 0.05, 0.21, [0.62, 0.42, 0.24], 0);
          bodyMb.tube([-0.14, 0.50, 0.02], [0.22, 0.06, 0.02], 0.028, 0.028, [0.36, 0.22, 0.13], 0);
        }
        bodyMb.cyl(0, 0.51, 0, 0.09, 0.085, 0.10, 8, skin, 0);

        // 2. KEPALA (origin y=0 di sendi leher; diameter ~0.74)
        const headMb = new MB();
        headMb.ellipsoid(0, 0.34, 0, 0.37, 0.35, 0.34, 14, 9, skin, 0);
        headMb.ellipsoid(-0.36, 0.33, -0.02, 0.05, 0.07, 0.045, 7, 4, skin, 0);
        headMb.ellipsoid(0.36, 0.33, -0.02, 0.05, 0.07, 0.045, 7, 4, skin, 0);
        [-1, 1].forEach(k => {
          headMb.ellipsoid(k * 0.13, 0.35, 0.305, 0.062, 0.076, 0.032, 8, 5, eyeCol, 1.0);
          headMb.ellipsoid(k * 0.112, 0.378, 0.332, 0.022, 0.024, 0.015, 6, 4, shine, 2.0);
          headMb.ellipsoid(k * 0.20, 0.26, 0.29, 0.058, 0.034, 0.020, 7, 4, blush, 0);
        });
        headMb.tube([-0.065, 0.235, 0.325], [0, 0.21, 0.335], 0.014, 0.014, [0.46, 0.22, 0.18], 0);
        headMb.tube([0, 0.21, 0.335], [0.065, 0.235, 0.325], 0.014, 0.014, [0.46, 0.22, 0.18], 0);
        if (o.hat === "imamah") {
          headMb.ellipsoid(0, 0.56, -0.01, 0.40, 0.19, 0.37, 14, 7, o.hatCol, 0);
          headMb.cyl(0, 0.46, 0, 0.385, 0.395, 0.11, 14, o.hatCol, 0);
        } else if (o.hat === "kufiyah") {
          headMb.ellipsoid(0, 0.52, -0.04, 0.39, 0.24, 0.36, 12, 7, o.hatCol, 0);
          headMb.cyl(0, 0.58, 0, 0.34, 0.34, 0.075, 12, [0.10, 0.09, 0.09], 0);
        } else {
          headMb.cyl(0, 0.50, 0, 0.345, 0.325, 0.17, 14, o.hatCol, 0);
          headMb.ellipsoid(0, 0.67, 0, 0.325, 0.055, 0.30, 14, 5, o.hatCol, 0);
        }

        // 3. LENGAN ATAS (origin di bahu, panjang 0.28 ke -y)
        const uArmMb = new MB();
        uArmMb.tube([0, 0, 0], [0, -0.28, 0], 0.088, 0.078, o.top, 0);

        // 4. LENGAN BAWAH + TANGAN (origin di siku, panjang 0.24 ke -y)
        const buildLowerArm = (side) => {
          const mb = new MB();
          mb.tube([0, 0, 0], [0, -0.20, 0], 0.076, 0.066, o.top, 0);
          mb.ellipsoid(0, -0.24, 0, 0.078, 0.078, 0.078, 8, 5, skin, 0);
          if (side === "R" && o.prop === "staff") {
            mb.cyl(0.05, -0.96, 0.04, 0.028, 0.032, 1.56, 6, [0.42, 0.26, 0.14], 0);
          }
          if (side === "L" && o.prop === "book") {
            mb.box(0, -0.25, 0.10, 0.18, 0.23, 0.06, [0.85, 0.68, 0.28], 1.0);
          }
          if (side === "R" && o.prop === "lantern") {
            mb.cyl(0, -0.34, 0.05, 0.02, 0.02, 0.12, 6, [0.30, 0.22, 0.14], 0);
            mb.ellipsoid(0, -0.44, 0.05, 0.085, 0.115, 0.085, 7, 5, [1.0, 0.80, 0.36], 2.0);
          }
          return mb.build();
        };

        // 5. PAHA (origin di pinggul, panjang 0.34 ke -y)
        const thighMb = new MB();
        thighMb.tube([0, 0, 0], [0, -0.34, 0], 0.095, 0.082, o.bot, 0);

        // 6. BETIS + SEPATU (origin di lutut, panjang 0.32 ke -y; bawah sepatu tepat di -0.40)
        const shinMb = new MB();
        shinMb.tube([0, 0, 0], [0, -0.32, 0], 0.082, 0.072, o.bot, 0);
        shinMb.ellipsoid(0, -0.32, 0.06, 0.095, 0.08, 0.145, 9, 6, shoe, 0);

        actorParts[id] = {
          body: bodyMb.build(),
          head: headMb.build(),
          uArm: uArmMb.build(),
          lArmL: buildLowerArm("L"),
          lArmR: buildLowerArm("R"),
          thigh: thighMb.build(),
          shin: shinMb.build()
        };
        return actorParts[id];
      }