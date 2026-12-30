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

      const getTerrainHeight = (x, z) => getGroundY(x, z);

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
        { type: "box", x: -10, z: 32, hx: 3.1, hz: 3.1, minY: 0, maxY: 6.4 },    // Ka'bah cube
        { type: "box", x: 12, z: 42, hx: 3.8, hz: 3.2, minY: 0, maxY: 4.5 },     // Maulid house
        { type: "box", x: -36, z: 46, hx: 3.9, hz: 3.2, minY: 0, maxY: 4.6 },    // Darul Arqam
        { type: "box", x: -4, z: -72, hx: 6.2, hz: 3.2, minY: 0, maxY: 6.6 },    // Kota Bushra gate
        { type: "cyl", x: 56, z: -18, r: 5.2, minY: 0, maxY: 19.0 },             // Gua Hira rock core
        { type: "cyl", x: -16, z: 82, r: 4.6, minY: 0, maxY: 14.5 }              // Gua Tsur rock core
      ];

      camColliders.forEach(move);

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
          return { buf, count: arr.length / 10 };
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
      palmList.forEach((p, i) => { palmList[i] = { x: p[0], z: p[1], y: getGroundY(p[0], p[1]), s: p[2], rot: p[3] }; });

      function addTent(mb, x, z, rot) {
        const gy = getGroundY(x, z), c = Math.cos(rot || 0), s = Math.sin(rot || 0);
        const pt = (lx, ly, lz) => [x + lx * c - lz * s, gy + ly, z + lx * s + lz * c];
        mb.cyl(...pt(-1.5, 0, 0), 0.05, 0.05, 2.1, 5, [0.38, 0.25, 0.14], 0);
        mb.cyl(...pt(1.5, 0, 0), 0.05, 0.05, 2.1, 5, [0.38, 0.25, 0.14], 0);
        mb.quad(pt(-1.7, 2.0, 0), pt(0, 2.0, 0), pt(0, 0.35, 1.9), pt(-1.8, 0.35, 1.9), [0, 0.8, 0.6], [0.76, 0.35, 0.22], 0);
        mb.quad(pt(0, 2.0, 0), pt(1.7, 2.0, 0), pt(1.8, 0.35, 1.9), pt(0, 0.35, 1.9), [0, 0.8, 0.6], [0.92, 0.86, 0.75], 0);
        mb.quad(pt(-1.7, 2.0, 0), pt(-1.8, 0.35, -1.9), pt(0, 0.35, -1.9), pt(0, 2.0, 0), [0, 0.8, -0.6], [0.92, 0.86, 0.75], 0);
        mb.quad(pt(0, 2.0, 0), pt(0, 0.35, -1.9), pt(1.8, 0.35, -1.9), pt(1.7, 2.0, 0), [0, 0.8, -0.6], [0.76, 0.35, 0.22], 0);
      }

      function addWell(mb, x, z) {
        const gy = getGroundY(x, z);
        mb.cyl(x, gy, z, 0.9, 0.88, 0.82, 10, [0.78, 0.65, 0.49], 6.0);
        mb.ellipsoid(x, gy + 0.75, z, 0.72, 0.08, 0.72, 8, 3, [0.15, 0.38, 0.48], 4.0);
      }

      function addProps(mb, x, z) {
        const gy = getGroundY(x, z);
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

        // 1. Ka'bah & Masjidil Haram (-10, 32)
        let gy = getGroundY(-10, 32);
        mb.box(-10, gy + 0.08, 32, 18.0, 0.22, 18.0, white, 1.0);
        mb.box(-10, gy + 2.85, 32, 5.4, 5.5, 5.4, black, 0);
        mb.box(-10, gy + 4.3, 32, 5.55, 0.6, 5.55, gold, 1.0);
        mb.box(-10, gy + 1.8, 34.74, 0.9, 1.8, 0.12, gold, 1.0);
        mb.box(-5.2, gy + 0.8, 34.5, 0.8, 1.2, 0.8, gold, 1.0);
        [[-18,-8],[-2,-8],[-18,8],[-2,8]].forEach(([ox, oz]) => {
          mb.cyl(ox, gy + 0.2, 32 + oz, 0.40, 0.34, 3.8, 7, adobe, 6.0);
          mb.ellipsoid(ox, gy + 4.15, 32 + oz, 0.30, 0.34, 0.30, 7, 4, flame, 2.0);
        });
        addProps(mb, -17.2, 38.0);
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
        const scatter = (c, n, spread, rx, ry, col) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = 16 + spread * Math.sqrt((i + 1) / n), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (seaDist(x, z) > 8) mb.ellipsoid(x, getGroundY(x, z), z, rx, ry, rx * 0.7, 7, 4, col, 0); } };
        scatter(byId("uhud"), 9, 14, 2.4, 1.8, [0.27, 0.22, 0.20]);
        scatter(byId("kabah"), 14, 60, 2.6, 2.0, [0.33, 0.26, 0.22]);
        scatter(at(24.6, 45), 18, 70, 1.6, 1.0, [0.50, 0.40, 0.31]);
        scatter(at(19.5, 50), 22, 90, 9.0, 2.2, [0.80, 0.43, 0.26]);
        MATERI.roads.forEach(([ax, az, bx, bz]) => {
          const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4), px = -(bz - az) / len, pz = (bx - ax) / len;
          const at = (t, o) => { const x = ax + (bx - ax) * t + px * o, z = az + (bz - az) * t + pz * o; return [x, Math.max(getGroundY(x, z), -0.25) + 0.12, z]; };
          for (let i = 0; i < n; i++) mb.quad(at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1), [0, 1, 0], [0.62, 0.47, 0.32], 0);
        });
        MATERI.monuments.filter(m => m.shape).forEach(m => {
          const y = getGroundY(m.x, m.z), x = m.x, z = m.z;
          if (m.shape === "h") [[-4, 4.5, rockDark], [3, 6, rockMid], [7, 3, rockDark]].forEach(([o, h, c]) => mb.ellipsoid(x + o, y, z - 5, 4, h, 3.5, 8, 5, c, 0));
          else if (m.shape === "s") [-6, 0, 6].forEach((o, i) => { mb.box(x + o, y + 3 + i % 2, z - 4, 4.6, 6 + 2 * (i % 2), 3.4, rockRed, 6.0); mb.box(x + o, y + 1.4, z - 2.25, 1.3, 2.6, 0.2, black, 0); });
          else if (m.shape === "t") [0, 1, 2].forEach(i => mb.box(x, y + 0.5 + i, z - 4 - i * 2, 12 - i * 2, 1, 3, ochre, 6.0));
          else { mb.box(x, y + 1.6, z - 4, 6, 3.2, 4.6, adobe, 6.0); mb.box(x, y + 3.35, z - 4, 6.4, 0.3, 5, adobeDark, 6.0); }
          if (m.id === "madinah") { mb.ellipsoid(x, y + 3.6, z - 4, 1.8, 1.7, 1.8, 10, 6, [0.18, 0.48, 0.32], 0); mb.cyl(x + 4.5, y, z - 4, 0.4, 0.3, 8, 7, white, 6.0); }
          if (m.shape === "o") addWell(mb, x + 4, z + 3);
          mb.ellipsoid(x + 2, y + 0.6, z + 1, 0.3, 0.35, 0.3, 6, 4, flame, 2.0);
        });
        return mb.build();
      }

      function buildCamel() {
        const mb = new MB();
        const fur = [0.76, 0.58, 0.38], dark = [0.55, 0.39, 0.24], rug = [0.64, 0.22, 0.18], gold = [0.85, 0.66, 0.28];
        mb.ellipsoid(0, 1.58, -0.05, 0.50, 0.50, 0.98, 12, 8, fur, 0);      // badan
        mb.ellipsoid(0, 1.55, 0.62, 0.42, 0.50, 0.46, 10, 7, fur, 0);       // dada
        mb.ellipsoid(0, 2.00, -0.10, 0.38, 0.48, 0.60, 12, 8, fur, 0);      // punuk
        mb.tube([0, 1.55, 0.85], [0, 1.50, 1.38], 0.28, 0.19, fur, 0);      // leher melengkung
        mb.tube([0, 1.50, 1.38], [0, 1.88, 1.74], 0.19, 0.15, fur, 0);
        mb.tube([0, 1.88, 1.74], [0, 2.56, 1.90], 0.15, 0.13, fur, 0);
        mb.ellipsoid(0, 2.66, 2.06, 0.17, 0.17, 0.30, 10, 7, fur, 0);       // kepala
        mb.tube([0, 2.64, 2.20], [0, 2.55, 2.46], 0.13, 0.10, fur, 0);      // moncong
        [-1, 1].forEach(k => {
          mb.tube([k * 0.11, 2.78, 1.96], [k * 0.19, 2.94, 1.90], 0.05, 0.025, dark, 0);
          mb.ellipsoid(k * 0.155, 2.71, 2.16, 0.03, 0.035, 0.035, 6, 4, [0.08, 0.06, 0.05], 0);
        });
        mb.tube([0, 1.72, -1.00], [0, 1.05, -1.16], 0.06, 0.035, dark, 0);  // ekor
        mb.ellipsoid(0, 2.22, -0.10, 0.48, 0.24, 0.62, 12, 7, rug, 0);      // kain pelana
        mb.box(0, 2.47, -0.10, 0.50, 0.12, 0.54, dark, 0);                  // dudukan
        mb.tube([0, 2.48, 0.20], [0, 2.78, 0.24], 0.05, 0.04, gold, 1.0);   // pegangan depan
        mb.box(0, 2.56, -0.40, 0.44, 0.22, 0.08, gold, 1.0);                // sandaran
        return mb.build();
      }

      function buildUnits() {
        const legMb = new MB();
        legMb.tube([0, 0, 0], [0, -0.62, 0.05], 0.15, 0.085, [0.72, 0.54, 0.35], 0);
        legMb.tube([0, -0.62, 0.05], [0, -1.20, 0], 0.075, 0.065, [0.66, 0.48, 0.30], 0);
        legMb.ellipsoid(0, -1.23, 0.04, 0.14, 0.07, 0.17, 8, 5, [0.36, 0.25, 0.16], 0);

        const scrollMb = new MB();
        scrollMb.box(0, 0, 0, 0.80, 0.14, 0.46, [0.96, 0.91, 0.80], 2.0);
        scrollMb.cyl(-0.40, -0.1, 0, 0.11, 0.11, 0.2, 7, [0.86, 0.67, 0.28], 1.0);
        scrollMb.cyl(0.40, -0.1, 0, 0.11, 0.11, 0.2, 7, [0.86, 0.67, 0.28], 1.0);

        const beaconMb = new MB();
        beaconMb.cyl(0, 0, 0, 0.24, 0.08, 16, 8, [0.96, 0.80, 0.40], 2.0);

        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]), gl.STATIC_DRAW);

        return { leg: legMb.build(), scroll: scrollMb.build(), beacon: beaconMb.build(), quadBuf };
      }

      const actorMeshes = {};
      function getOutfitMesh(id, sit) {
        const key = sit ? id + "_duduk" : id;
        if (actorMeshes[key]) return actorMeshes[key];
        const o = MATERI.outfits.find(x => x.id === id) || MATERI.outfits[0];
        const mb = new MB(), skin = [0.86, 0.68, 0.52];
        if (!sit) {
        mb.ellipsoid(-0.15, 0.10, 0.04, 0.11, 0.09, 0.16, 7, 4, [0.22, 0.16, 0.12], 0);
        mb.ellipsoid(0.15, 0.10, 0.04, 0.11, 0.09, 0.16, 7, 4, [0.22, 0.16, 0.12], 0);
        mb.cyl(0, 0.16, 0, 0.35, 0.29, 0.78, 10, o.bot, 0);
        } else {
          mb.ellipsoid(0, 0.94, 0, 0.32, 0.17, 0.27, 10, 6, o.bot, 0);             // pinggul
          [-1, 1].forEach(k => {
            mb.tube([k * 0.18, 0.94, 0.02], [k * 0.54, 0.82, 0.38], 0.15, 0.11, o.bot, 0);   // paha
            mb.tube([k * 0.54, 0.82, 0.38], [k * 0.58, 0.30, 0.30], 0.10, 0.075, o.bot, 0);  // betis
            mb.ellipsoid(k * 0.58, 0.24, 0.37, 0.09, 0.07, 0.15, 7, 4, [0.22, 0.16, 0.12], 0);
          });
        }
        mb.ellipsoid(0, 1.24, 0, 0.33, 0.38, 0.23, 10, 7, o.top, 0);
        if (o.sash) {
          mb.box(-0.14, 1.26, 0.17, 0.10, 0.54, 0.08, o.sash, 0);
          mb.box(0.14, 1.26, 0.17, 0.10, 0.54, 0.08, o.sash, 0);
        }
        mb.ellipsoid(-0.38, 1.18, 0, 0.09, 0.27, 0.09, 7, 5, o.top, 0);
        mb.ellipsoid(0.38, 1.18, 0, 0.09, 0.27, 0.09, 7, 5, o.top, 0);
        if (o.prop === "staff") mb.cyl(0.45, sit ? 0.55 : 0.0, 0.10, 0.032, 0.034, 1.62, 6, [0.42, 0.26, 0.14], 0);
        if (o.prop === "book") mb.box(-0.34, 1.04, 0.24, 0.20, 0.26, 0.07, [0.85, 0.68, 0.28], 1.0);
        if (o.prop === "bag") mb.box(0.28, 1.0, 0.16, 0.17, 0.20, 0.11, [0.40, 0.28, 0.18], 0);
        if (o.prop === "lantern") mb.ellipsoid(0.40, 0.96, 0.16, 0.09, 0.13, 0.09, 6, 4, [1.0, 0.80, 0.36], 2.0);
        mb.ellipsoid(0, 1.76, 0, 0.23, 0.25, 0.22, 10, 7, skin, 0);
        mb.ellipsoid(-0.08, 1.78, 0.19, 0.03, 0.03, 0.025, 5, 3, [0.10, 0.09, 0.08], 1.0);
        mb.ellipsoid(0.08, 1.78, 0.19, 0.03, 0.03, 0.025, 5, 3, [0.10, 0.09, 0.08], 1.0);
        if (o.hat === "imamah") mb.ellipsoid(0, 1.98, 0, 0.28, 0.15, 0.26, 10, 6, o.hatCol, 0);
        else if (o.hat === "kufiyah") { mb.ellipsoid(0, 1.94, -0.04, 0.27, 0.19, 0.26, 10, 6, o.hatCol, 0); mb.cyl(0, 1.96, 0, 0.23, 0.23, 0.06, 10, [0.10, 0.09, 0.08], 0); }
        else mb.cyl(0, 1.90, 0, 0.22, 0.21, 0.20, 10, o.hatCol, 0);
        actorMeshes[key] = mb.build();
        return actorMeshes[key];
      }

