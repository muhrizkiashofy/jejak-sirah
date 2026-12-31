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
      // Helper noise prosedural deterministik untuk kontur & gunung Hijaz
      function _h2(ix, iz, seed) {
        const s = Math.sin(ix * 127.1 + iz * 311.7 + (seed || 0) * 74.7) * 43758.5453123;
        return s - Math.floor(s);
      }
      function _n2(x, z, seed) {
        const ix = Math.floor(x), iz = Math.floor(z);
        const fx = x - ix, fz = z - iz;
        const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
        const a = _h2(ix, iz, seed), b = _h2(ix + 1, iz, seed);
        const c = _h2(ix, iz + 1, seed), d = _h2(ix + 1, iz + 1, seed);
        return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
      }
      function _fbm(x, z, seed, oct) {
        let v = 0, a = 0.5, f = 1;
        for (let i = 0; i < (oct || 4); i++) {
          v += a * _n2(x * f, z * f, seed + i * 13.3);
          f *= 2.04; a *= 0.5;
        }
        return v;
      }
      function _ridged(x, z, seed, oct) {
        let v = 0, a = 0.55, f = 1, w = 1;
        for (let i = 0; i < (oct || 4); i++) {
          let n = 1.0 - Math.abs(_n2(x * f, z * f, seed + i * 19.7) * 2.0 - 1.0);
          n = n * n * w;
          w = Math.max(0.25, Math.min(1.0, n * 1.4));
          v += n * a;
          f *= 2.08; a *= 0.48;
        }
        return v;
      }

      function getGroundY(x, z) {
        x += SHX; z += SHZ;
        const sd = seaDist(x, z);
        if (sd < -2) return -1.25;
        let h =
          Math.sin(x * 0.040 + z * 0.020) * 1.05 +
          Math.cos(z * 0.038 - x * 0.016) * 0.95 +
          (_fbm(x * 0.045, z * 0.045, 7, 3) - 0.5) * 1.35 + 0.35;
        h = lerp(-1.25, Math.max(h, 0.15), smoothstep(-2, 14, sd));

        const bs = byId("bani_saad"), hi = byId("gua_hira"), ts = byId("gua_tsur");
        const dPool = Math.hypot(x - bs.x - 3, z - bs.z);
        if (dPool < 9.5) h = lerp(-0.55, h, smoothstep(4.0, 9.5, dPool));
        const dHira = Math.hypot(x - hi.x, z - hi.z);
        if (dHira < 24) {
          const t = Math.max(0, 1 - dHira / 24);
          const ridge = _ridged(x * 0.11, z * 0.11, 11, 3);
          h += Math.pow(t, 2.0) * (5.8 + ridge * 5.2);
        }
        const dTsur = Math.hypot(x - ts.x, z - ts.z);
        if (dTsur < 20) {
          const t = Math.max(0, 1 - dTsur / 20);
          const ridge = _ridged(x * 0.12, z * 0.12, 23, 3);
          h += Math.pow(t, 2.0) * (4.2 + ridge * 3.8);
        }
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

      const terrainNodes = new Map();
      function nodeY(x, z) {
        const k = (x + 2048) * 8192 + (z + 2048);
        let y = terrainNodes.get(k);
        if (y === undefined) { y = getGroundY(x, z); terrainNodes.set(k, y); }
        return y;
      }

      function getTerrainMeshY(x, z) {
  const step = 8;
  const x0 = Math.floor(x / step) * step;
  const z0 = Math.floor(z / step) * step;
  const fx = (x - x0) / step;
  const fz = (z - z0) / step;

  const h00 = nodeY(x0, z0);
  const h10 = nodeY(x0 + step, z0);
  const h01 = nodeY(x0, z0 + step);
  const h11 = nodeY(x0 + step, z0 + step);

  // Mengikuti split diagonal buildTerrain():
  // tri 1: (0,0)-(1,0)-(1,1)  |  tri 2: (0,0)-(1,1)-(0,1)
  if (fx >= fz) {
    return h00 + fx * (h10 - h00) + fz * (h11 - h10);
  }
  return h00 + fz * (h01 - h00) + fx * (h11 - h01);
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
        { type: "cyl", x: -10, z: 32, r: 4.2, minY: 0, maxY: 6 },               // Ka'bah masa Quraisy (diputar 45°)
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
          // seragamkan arah muka agar garis tepi tidak menutupi warna (cyl & box terbalik)
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          if ((uy * vz - uz * vy) * (na[0] + nb[0] + nc[0]) + (uz * vx - ux * vz) * (na[1] + nb[1] + nc[1]) + (ux * vy - uy * vx) * (na[2] + nb[2] + nc[2]) < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; }
          this.v(a[0], a[1], a[2], na[0], na[1], na[2], col, mat);
          this.v(b[0], b[1], b[2], nb[0], nb[1], nb[2], col, mat);
          this.v(c[0], c[1], c[2], nc[0], nc[1], nc[2], col, mat);
        }
        quad(a, b, c, d, n, col, mat) { this.tri(a, b, c, n, n, n, col, mat); this.tri(a, c, d, n, n, n, col, mat); }
        rquad(a, b, c, d, n, col, mat) { this.quad(d, c, b, a, n, col, mat); }
        box(cx, cy, cz, sx, sy, sz, col, mat) {
          const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5, y0 = cy - sy * 0.5, y1 = cy + sy * 0.5, z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
          this.rquad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0],col,mat);
          this.rquad([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],[0,-1,0],col,mat);
          this.rquad([x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[x1,y0,z1],[0,0,1],col,mat);
          this.rquad([x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],[0,0,-1],col,mat);
          this.rquad([x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[x1,y0,z0],[1,0,0],col,mat);
          this.rquad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[-1,0,0],col,mat);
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
            this.tri([cx + rBot * c0, y0, cz + rBot * s0], [cx + rTop * c1, y0 + h, cz + rTop * s1], [cx + rBot * c1, y0, cz + rBot * s1], [c0, 0.2, s0], [c1, 0.2, s1], [c1, 0.2, s1], col, mat);
            this.tri([cx + rBot * c0, y0, cz + rBot * s0], [cx + rTop * c0, y0 + h, cz + rTop * s0], [cx + rTop * c1, y0 + h, cz + rTop * s1], [c0, 0.2, s0], [c0, 0.2, s0], [c1, 0.2, s1], col, mat);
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
        mb.ellipsoid(-10, gy + 0.04, 32, 13.5, 0.09, 13.5, 24, 3, qSand, 0);
        for (let i = 0; i < 14; i++) {
          const ang = i * 2.399 + 0.3, rad = 5.4 + (i % 4) * 1.9;
          const px = -10 + Math.cos(ang) * rad, pz = 32 + Math.sin(ang) * rad;
          mb.ellipsoid(px, Math.max(getGroundY(px, pz), gy) + 0.11, pz, 0.22 + (i % 3) * 0.07, 0.07, 0.18 + (i % 2) * 0.08, 6, 3, qGravel, 0);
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
        rotBox(-5.1, gyMaq, 28.9, 0.96, 0.24, 0.84, Math.PI * 0.25, qStoneDark, 6.0);
        mb.ellipsoid(-5.1, gyMaq + 0.52, 28.9, 0.34, 0.32, 0.30, 8, 5, [0.76, 0.67, 0.54], 6.0);

        // Sumur Zamzam di (-3.5, 37): bibir batu, air, tiang kayu, tali, timba kulit
        const zx = -3.5, zz = 37.0, gyZ = getGroundY(zx, zz);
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
          rotBox(hx, hy, hz, sx, sy, sz, yaw, col, 8.0);                                    // dinding plester tanah liat
          rotBox(hx, hy, hz, sx + 0.08, 0.62, sz + 0.08, yaw, [0.62, 0.50, 0.38], 6.0);     // pondasi batu
          rotBox(hx, hy + sy, hz, sx + 0.34, 0.24, sz + 0.34, yaw, adobeDark, 8.0);
          // Pintu kayu menghadap ke arah Ka'bah
          const toX = -10 - hx, toZ = 32 - hz, tl = Math.hypot(toX, toZ) || 1;
          const dx = hx + (toX / tl) * (sz * 0.50 + 0.04);
          const dz = hz + (toZ / tl) * (sz * 0.50 + 0.04);
          rotBox(dx, hy, dz, idx === 0 ? 1.55 : 0.96, idx === 0 ? 2.15 : 1.72, 0.14, yaw, wood, 0);

          // Atap pelepah / kanopi kayu sederhana di beberapa rumah
          if (idx === 1 || idx === 3 || idx === 4 || idx === 6 || idx === 8) {
            const nx = toX / tl, nz = toZ / tl;
            const px = -nz, pz = nx;
            const dOut = sz * 0.50 + 1.55;
            const cx = hx + nx * dOut, cz = hz + nz * dOut;
            const cy = getGroundY(cx, cz);
            const palmRoof = [0.58, 0.45, 0.27];
            mb.cyl(cx - px * 1.15, cy, cz - pz * 1.15, 0.055, 0.05, 1.95, 5, wood, 0);
            mb.cyl(cx + px * 1.15, cy, cz + pz * 1.15, 0.055, 0.05, 1.95, 5, wood, 0);
            rotBox(hx + nx * (sz * 0.50 + 0.85), hy + 1.92, hz + nz * (sz * 0.50 + 0.85), 2.55, 0.10, 1.65, yaw, palmRoof, 0);
          }
        });

        // Detail desa sekitar Ka'bah (gentong, peti, semak, batu, tenda kain)
        const clayA = [0.68, 0.39, 0.23], clayB = [0.58, 0.34, 0.20];
        const crateCol = [0.52, 0.35, 0.20], crateDark = [0.36, 0.23, 0.13];
        const bushA = [0.36, 0.41, 0.23], bushB = [0.43, 0.46, 0.25];
        const addJar = (x, z, s, c) => {
          const jY = getGroundY(x, z);
          mb.ellipsoid(x, jY + 0.38 * s, z, 0.26 * s, 0.38 * s, 0.26 * s, 7, 5, c, 0);
          mb.cyl(x, jY + 0.66 * s, z, 0.12 * s, 0.15 * s, 0.18 * s, 7, c, 0);
        };
        const addCrate = (x, z, yaw, s) => {
          const cY = getGroundY(x, z);
          rotBox(x, cY, z, 0.72 * s, 0.60 * s, 0.56 * s, yaw, crateCol, 0);
          rotBox(x, cY + 0.60 * s, z, 0.76 * s, 0.07 * s, 0.60 * s, yaw, crateDark, 0);
        };
        const addBush = (x, z, s) => {
          const bY = getGroundY(x, z);
          mb.ellipsoid(x, bY + 0.24 * s, z, 0.42 * s, 0.28 * s, 0.38 * s, 6, 4, bushA, 0);
          mb.ellipsoid(x + 0.22 * s, bY + 0.18 * s, z - 0.16 * s, 0.30 * s, 0.22 * s, 0.28 * s, 6, 4, bushB, 0);
        };
        const addRock = (x, z, rx, ry, rz) => {
          const rY = getGroundY(x, z);
          mb.ellipsoid(x, rY + ry * 0.35, z, rx, ry, rz, 6, 4, qGravel, 6.0);
        };

        // Kelompok gentong & peti dekat dinding rumah
        [[-20.2, 20.6, 1.05], [-19.4, 21.1, 0.80], [-14.2, 16.0, 0.95], [0.2, 15.8, 1.10],
         [5.2, 25.2, 0.95], [6.4, 32.8, 1.00], [5.8, 33.4, 0.76], [0.8, 44.2, 1.05],
         [-13.8, 48.2, 0.95], [-23.4, 42.4, 1.05], [-26.2, 33.2, 1.00], [-25.8, 26.8, 0.85]]
          .forEach(([x, z, s], i) => addJar(x, z, s, i % 2 === 0 ? clayA : clayB));

        [[-21.2, 21.8, 0.4, 1.0], [-14.8, 16.8, 1.1, 0.85], [4.6, 23.8, -0.6, 0.9],
         [6.6, 36.2, 0.3, 1.0], [-18.2, 48.6, 0.8, 0.95], [-26.4, 29.6, 1.4, 0.9]]
          .forEach(([x, z, yaw, s]) => addCrate(x, z, yaw, s));

        // Tenda kain kecil di pinggir kampung
        addTent(mb, -11.6, 15.2, 0.25);
        addTent(mb, -23.0, 38.6, 1.15);

        // Semak & batu gurun tipis di sekitar rumah
        [[-18.8, 15.4, 1.0], [-6.8, 14.4, 0.9], [4.6, 19.6, 1.1], [8.8, 29.2, 0.95],
         [6.6, 41.2, 1.05], [-6.4, 49.4, 0.9], [-21.4, 47.6, 1.1], [-28.8, 37.8, 0.95],
         [-26.0, 21.2, 1.0]]
          .forEach(([x, z, s]) => addBush(x, z, s));

        [[-12.6, 19.2, 0.52, 0.28, 0.42], [2.4, 20.8, 0.46, 0.25, 0.38], [5.8, 29.4, 0.56, 0.30, 0.44],
         [-2.8, 46.2, 0.50, 0.26, 0.40], [-20.4, 37.4, 0.44, 0.22, 0.36], [-24.6, 23.0, 0.58, 0.32, 0.46]]
          .forEach(([x, z, rx, ry, rz]) => addRock(x, z, rx, ry, rz));

        // Properti tambahan di sisi timur & selatan halaman
        addProps(mb, -1.6, 39.2);
        addProps(mb, -16.8, 24.4);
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

        // Helper geometri prosedural gunung & batu Jazirah Arab (ridged noise + strata + flat normals)
        const _facet = (a, b, c, col, mat) => {
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const l = Math.hypot(nx, ny, nz) || 1;
          nx /= l; ny /= l; nz /= l;
          if (ny < -0.15) { nx = -nx; ny = -ny; nz = -nz; }
          const n = [nx, ny, nz];
          mb.tri(a, b, c, n, n, n, col, mat);
        };
        const addProcMountain = (cx, cz, rx, rz, height, seg, seed, pal, caveZ) => {
          const base = getGroundY(cx, cz);
          const pts = [];
          for (let iz = 0; iz <= seg; iz++) {
            const row = [];
            for (let ix = 0; ix <= seg; ix++) {
              const u = (ix / seg) * 2 - 1, v = (iz / seg) * 2 - 1;
              const wx = u * rx, wz = v * rz;
              const px = cx + wx, pz = cz + wz;
              const g = getGroundY(px, pz);
              const d = Math.hypot(u, v);
              const edge = Math.max(0, 1 - d);
              // Domain warping agar punggung gunung bercabang alami
              const qx = _fbm(px * 0.08 + seed, pz * 0.08, seed + 1.7, 3) - 0.5;
              const qz = _fbm(px * 0.08, pz * 0.08 + seed, seed + 5.3, 3) - 0.5;
              const r1 = _ridged((px + qx * 5.2) * 0.11, (pz + qz * 5.2) * 0.11, seed + 9.1, 4);
              const r2 = _fbm(px * 0.24, pz * 0.24, seed + 17.5, 3);
              // Profil kaki gunung landai + punggung bercabang + puncak tajam granit Hijaz
              const peak = Math.pow(edge, 2.6) * (0.28 + r1 * 0.62);
              const spine = Math.pow(edge, 1.35) * (0.36 + r1 * 0.72 + (r2 - 0.5) * 0.20);
              let h = height * (spine * 0.72 + peak * 0.58);
              const strata = Math.sin(h * 1.35 + r2 * 2.4) * 0.24 * edge * (1.0 - edge * 0.65);
              h = Math.max(0, h + strata);
              // Lekukan celah mulut gua di satu sisi jika ditentukan
              if (caveZ) {
                const cd = Math.hypot(wx, wz - caveZ * rz * 0.42);
                if (cd < 3.0) h *= smoothstep(1.2, 3.0, cd) * 0.85 + 0.15;
              }
              const y = edge <= 0.02 ? g - 0.15 : lerp(g - 0.10, base + h, smoothstep(0.02, 0.22, edge));
              row.push([px, y, pz, h / Math.max(1, height)]);
            }
            pts.push(row);
          }
          for (let iz = 0; iz < seg; iz++) for (let ix = 0; ix < seg; ix++) {
            const p00 = pts[iz][ix], p10 = pts[iz][ix + 1], p01 = pts[iz + 1][ix], p11 = pts[iz + 1][ix + 1];
            const paint = (a, b, c) => {
              const th = (a[3] + b[3] + c[3]) / 3;
              const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
              const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
              const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
              const slope = 1 - Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
              let col = th < 0.26 ? pal[0] : (slope > 0.56 || th > 0.72 ? pal[2] : pal[1]);
              const j = 0.91 + _h2(a[0] * 0.7, a[2] * 0.7, seed) * 0.18;
              col = [Math.min(1, col[0] * j), Math.min(1, col[1] * j), Math.min(1, col[2] * j)];
              _facet(a, b, c, col, 0);
            };
            paint(p00, p01, p11);
            paint(p00, p11, p10);
          }
        };
        const addProcRock = (cx, cz, rx, ry, rz, seed, baseCol) => {
          const gyR = getGroundY(cx, cz), ring = 5, seg = 7;
          const pt = (i, j) => {
            const t = (i / ring) * Math.PI, p = (j / seg) * Math.PI * 2;
            const st = Math.sin(t), ct = Math.cos(t), cp = Math.cos(p), sp = Math.sin(p);
            const n = _ridged(st * cp * 1.4 + seed, st * sp * 1.4 + ct * 1.1, seed, 3);
            const s = 0.68 + n * 0.52;
            const y = Math.max(-0.22, ct * ry * s + ry * 0.26);
            return [cx + st * cp * rx * s, gyR + y, cz + st * sp * rz * s];
          };
          for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) {
            const a = pt(i, j), b = pt(i, j + 1), c = pt(i + 1, j + 1), d = pt(i + 1, j);
            const jv = 0.86 + _h2(i * 3.1 + j, seed, 2.3) * 0.28;
            const col = [Math.min(1, baseCol[0] * jv), Math.min(1, baseCol[1] * jv), Math.min(1, baseCol[2] * jv)];
            if (i > 0) _facet(a, b, c, col, 0);
            if (i < ring - 1) _facet(a, c, d, col, 0);
          }
        };

        // 6. Gua Hira (Jabal Nur: 56, -18) — granit tonalit bergerigi berstrata
        gy = getGroundY(56, -18);
        addProcMountain(56, -18, 13.5, 11.8, 12.6, 16, 11.3, [[0.56, 0.45, 0.34], rockMid, [0.31, 0.25, 0.21]], 1);
        addProcRock(52.2, -13.4, 2.4, 2.2, 2.1, 41.2, rockDark);
        addProcRock(59.8, -13.8, 2.6, 2.5, 2.2, 47.9, rockMid);
        mb.box(56, gy + 1.45, -13.4, 2.2, 2.4, 1.5, [0.05, 0.04, 0.04], 0);
        mb.ellipsoid(56, gy + 1.05, -12.1, 0.26, 0.32, 0.26, 6, 4, flame, 2.0);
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

        // 8. Gua Tsur (-16, 82) — tebing granit kemerahan bercelah tajam
        gy = getGroundY(-16, 82);
        addProcMountain(-16, 82, 11.4, 10.2, 10.4, 15, 29.7, [[0.58, 0.42, 0.31], rockRed, [0.33, 0.23, 0.19]], -1);
        addProcRock(-18.6, 80.2, 2.2, 2.1, 1.9, 53.1, rockRed);
        addProcRock(-13.4, 80.0, 2.1, 2.4, 2.0, 61.4, rockDark);
        mb.box(-16.0, gy + 1.25, 79.4, 1.8, 2.0, 1.3, [0.05, 0.04, 0.04], 0);
        mb.ellipsoid(-16.0, gy + 0.85, 78.4, 0.24, 0.28, 0.24, 6, 4, flame, 2.0);

        SHX = SHZ = 0;
        // Helper sebaran klaster gurun tidak teratur (batu besar, kerikil, & semak kering)
        const addScrub = (x, z, s, seed) => {
          const gyS = getGroundY(x, z);
          const dryA = [0.43, 0.40, 0.24], dryB = [0.52, 0.45, 0.27];
          const k = 3 + Math.floor(_h2(x, z, seed) * 3);
          for (let i = 0; i < k; i++) {
            const a = _h2(i * 3.1, seed, x) * Math.PI * 2;
            const r = _h2(seed, i * 2.7, z) * 0.34 * s;
            const rx = (0.18 + _h2(x + i, z, seed) * 0.20) * s;
            const ry = (0.14 + _h2(z, x + i, seed + 4) * 0.18) * s;
            mb.ellipsoid(x + Math.cos(a) * r, gyS + ry * 0.52, z + Math.sin(a) * r, rx, ry, rx * 0.85, 5, 4, i % 2 === 0 ? dryA : dryB, 0);
          }
        };
        const isClearOfMonuments = (x, z, pad) => {
          const mons = MATERI.monuments;
          for (let i = 0; i < mons.length; i++) {
            const m = mons[i];
            if (Math.hypot(x - m.x, z - m.z) < (m.r || 10) + pad) return false;
          }
          return true;
        };
        const scatter = (c, n, spread, rx, ry, col, seedBase) => {
          const sb = seedBase || (rx * 13.7 + n);
          for (let i = 0; i < n; i++) {
            const ang = _h2(i * 5.3, sb, 1.1) * Math.PI * 2;
            const dist = 14 + spread * Math.pow(_h2(sb, i * 7.1, 2.3), 0.72);
            const cx = c.x + Math.cos(ang) * dist, cz = c.z + Math.sin(ang) * dist;
            if (seaDist(cx, cz) <= 10 || !isClearOfMonuments(cx, cz, 5)) continue;
            // Batu utama dalam klaster
            const sc = 0.65 + _h2(i, sb, 3.7) * 0.85;
            addProcRock(cx, cz, rx * sc, ry * sc, rx * sc * (0.62 + _h2(sb, i, 4.9) * 0.42), sb + i * 7.3, col);
            // 2-3 batu pendamping kecil & lempeng agar berkelompok alami
            const sub = 2 + Math.floor(_h2(cx, cz, sb) * 2);
            for (let j = 0; j < sub; j++) {
              const sa = _h2(i + j * 4.1, sb, 6.2) * Math.PI * 2;
              const sd = (1.1 + _h2(sb, j * 3.3, i) * 2.8) * Math.max(0.8, rx * 0.55);
              const px = cx + Math.cos(sa) * sd, pz = cz + Math.sin(sa) * sd;
              const ps = 0.24 + _h2(px, pz, sb + j) * 0.36;
              if (seaDist(px, pz) > 8) addProcRock(px, pz, rx * ps, ry * ps * 0.72, rx * ps * 0.85, sb + i * 11 + j * 3.9, col);
            }
            // Semak gurun kering di dekat bayangan batu
            if (_h2(cz, cx, sb + 9.1) > 0.28) {
              const ba = _h2(sb, cx, 8.4) * Math.PI * 2;
              const bd = 1.0 + _h2(cx, sb, 2.9) * 2.2;
              addScrub(cx + Math.cos(ba) * bd, cz + Math.sin(ba) * bd, 0.75 + _h2(i, cz, sb) * 0.75, sb + i * 2.1);
            }
          }
        };
        const scatterScrub = (c, n, minR, maxR, seedBase) => {
          for (let i = 0; i < n; i++) {
            const ang = _h2(i * 3.7, seedBase, 5.1) * Math.PI * 2;
            const dist = minR + (maxR - minR) * Math.sqrt(_h2(seedBase, i * 6.3, 9.2));
            const x = c.x + Math.cos(ang) * dist, z = c.z + Math.sin(ang) * dist;
            if (seaDist(x, z) > 8 && isClearOfMonuments(x, z, 2)) {
              addScrub(x, z, 0.7 + _h2(x, z, seedBase) * 0.85, seedBase + i * 1.9);
            }
          }
        };
        scatter(byId("uhud"), 14, 24, 2.8, 2.1, [0.46, 0.35, 0.27], 11);
        scatter(byId("kabah"), 28, 72, 2.2, 1.5, [0.58, 0.46, 0.34], 27);
        scatterScrub(byId("kabah"), 46, 16, 68, 43);
        scatter(byId("gua_hira"), 16, 36, 2.4, 1.7, [0.54, 0.42, 0.31], 61);
        scatterScrub(byId("gua_hira"), 24, 12, 42, 77);
        scatter(byId("gua_tsur"), 14, 34, 2.1, 1.4, [0.56, 0.39, 0.29], 93);
        scatterScrub(byId("gua_tsur"), 22, 10, 40, 109);
        scatter(byId("darul_arqam"), 16, 38, 1.9, 1.3, [0.56, 0.44, 0.33], 117);
        scatterScrub(byId("darul_arqam"), 28, 11, 42, 127);
        scatter(at(24.6, 45), 22, 75, 1.9, 1.2, [0.58, 0.47, 0.35], 131);
        scatter(at(19.5, 50), 22, 90, 8.5, 2.3, [0.76, 0.46, 0.29], 157);
        MATERI.roads.forEach(([ax, az, bx, bz]) => {
          const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4), px = -(bz - az) / len, pz = (bx - ax) / len;
          const at = (t, o) => { const x = ax + (bx - ax) * t + px * o, z = az + (bz - az) * t + pz * o; return [x, Math.max(getTerrainMeshY(x, z), -0.25) + 0.04, z]; };
          for (let i = 0; i < n; i++) mb.quad(at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1), [0, 1, 0], [0.62, 0.47, 0.32], 0);
        });
        MATERI.monuments.filter(m => m.shape).forEach(m => {
          const y = getGroundY(m.x, m.z), x = m.x, z = m.z;
          if (m.shape === "h") addProcMountain(x + 1, z - 5, 11.5, 8.8, 8.2, 13, x * 0.37 + z * 0.19, [[0.56, 0.45, 0.34], rockMid, rockDark], 0);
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
        let o = MATERI.outfits.find(x => x.id === id) || MATERI.outfits[0];
        // Busana musafir: jubah krem, luaran zaitun gelap, sorban krem hangat, selempang & tongkat
        const rihlah = o.id === "salaf";
        const cream = [0.85, 0.78, 0.66], teal = [0.16, 0.27, 0.22], trim = [0.58, 0.46, 0.29];
        const orange = [0.82, 0.74, 0.60], orangeD = [0.62, 0.52, 0.38], red = [0.48, 0.22, 0.16], leather = [0.33, 0.20, 0.12];
        if (rihlah) o = Object.assign({}, o, { top: cream, bot: cream, sash: red, prop: "staff", hat: "surban", hatCol: orange });
        const skin = [0.80, 0.62, 0.47];
        const skinDark = [0.68, 0.50, 0.37];
        const hairCol = [0.14, 0.11, 0.09];
        const eyeCol = [0.09, 0.07, 0.06];
        const shoe = [0.22, 0.14, 0.10];
        const sole = [0.13, 0.09, 0.07];
        const beltLeather = [0.30, 0.19, 0.11];
        const robeBot = rihlah || o.id === "ustadz" || o.id === "musafir" || o.id === "malam";
        const hasBeard = o.id === "ustadz" || o.id === "musafir" || o.id === "salaf" || o.id === "malam";

        // 1. BADAN STYLIZED BERLEKUK (bukan tabung lurus; origin y=0 di pinggul; dunia y=0.78)
        const bodyMb = new MB();
        const accentCol = o.sash || [0.84, 0.62, 0.26];
        const cuffCol = o.sash || [0.76, 0.56, 0.28];
        if (false) {
        // Pinggul ramping & berisi
        bodyMb.ellipsoid(0, 0.01, 0, 0.185, 0.105, 0.13, 12, 6, o.bot, 0);
        // Pinggang sedikit mengecil lalu melebar ke dada (V-shape natural)
        bodyMb.cyl(0, 0.04, 0, 0.16, 0.225, 0.22, 14, o.top, 0);
        bodyMb.ellipsoid(0, 0.30, 0.01, 0.235, 0.145, 0.145, 14, 7, o.top, 0);
        // Bahu melengkung turun (bukan kotak rata)
        bodyMb.ellipsoid(0, 0.41, 0, 0.245, 0.095, 0.125, 14, 6, o.top, 0);
        // Kerah berlapis rapi
        bodyMb.ellipsoid(0, 0.475, 0.005, 0.125, 0.042, 0.115, 12, 5, accentCol, 0);
        bodyMb.box(0, 0.38, 0.145, 0.068, 0.14, 0.03, accentCol, 0);
        // Bagian bawah tunik / jubah (meruncing lembut ke luar, bukan tabung kaku)
        if (robeBot) {
          bodyMb.cyl(0, -0.44, 0, 0.275, 0.175, 0.48, 14, o.top, 0);
          bodyMb.ellipsoid(0, -0.44, 0, 0.275, 0.035, 0.225, 14, 4, accentCol, 0);
        } else {
          bodyMb.cyl(0, -0.22, 0, 0.225, 0.17, 0.28, 14, o.top, 0);
          bodyMb.ellipsoid(0, -0.22, 0, 0.225, 0.032, 0.175, 14, 4, o.top, 0);
        }
        // Sabuk kulit & gesper depan
        bodyMb.ellipsoid(0, 0.04, 0, 0.188, 0.038, 0.138, 12, 5, beltLeather, 0);
        bodyMb.box(0, 0.04, 0.138, 0.072, 0.062, 0.032, [0.88, 0.70, 0.30], 1.0);
        if (o.sash) {
          bodyMb.box(-0.12, 0.25, 0.125, 0.072, 0.38, 0.042, o.sash, 0);
          bodyMb.box(0.12, 0.25, 0.125, 0.072, 0.38, 0.042, o.sash, 0);
          bodyMb.box(0, 0.43, -0.115, 0.31, 0.072, 0.052, o.sash, 0);
        }
        }
        const longRobe = !!robeBot, yEnd = longRobe ? -0.62 : -0.24;
        if (!rihlah) {
          bodyMb.cyl(0, 0.00, 0, 0.182, 0.182, 0.07, 18, beltLeather, 0);
          bodyMb.box(0, 0.035, 0.142, 0.07, 0.06, 0.03, [0.88, 0.70, 0.30], 1.0);
          bodyMb.ellipsoid(0, 0.47, 0.005, 0.11, 0.035, 0.10, 12, 5, accentCol, 0);
          if (o.sash) [-0.09, 0.09].forEach(x => bodyMb.tube([x, 0.42, 0.11], [x, 0.07, 0.15], 0.028, 0.028, o.sash, 0));
          else bodyMb.box(0, 0.36, 0.14, 0.05, 0.13, 0.02, accentCol, 0);
        }
        // Tas ransel / selempang kulit
        if (o.prop === "bag") {
          bodyMb.box(0.0, 0.24, -0.175, 0.25, 0.31, 0.135, [0.54, 0.31, 0.17], 0);
          bodyMb.box(0.0, 0.36, -0.175, 0.265, 0.075, 0.15, [0.74, 0.44, 0.22], 0);
          bodyMb.tube([-0.14, 0.44, 0.04], [-0.14, 0.08, -0.11], 0.024, 0.024, beltLeather, 0);
          bodyMb.tube([0.14, 0.44, 0.04], [0.14, 0.08, -0.11], 0.024, 0.024, beltLeather, 0);
        }
        if (rihlah) {
          // Jubah panjang, sabuk kain, selempang bahu-punggung, tas kulit & gulungan
          bodyMb.cyl(0, 0.00, 0, 0.185, 0.185, 0.085, 18, red, 0);
          bodyMb.box(0.20, -0.12, 0.10, 0.12, 0.16, 0.10, leather, 0);
          bodyMb.box(0.20, -0.06, 0.155, 0.125, 0.05, 0.02, [0.46, 0.28, 0.14], 0);
          // Selempang diagonal (tampak depan & belakang)
          bodyMb.tube([-0.18, 0.44, 0.09], [0.17, -0.02, 0.16], 0.036, 0.032, red, 0);
          bodyMb.tube([-0.18, 0.44, -0.07], [0.17, -0.02, -0.16], 0.036, 0.032, red, 0);
          bodyMb.tube([-0.14, 0.02, 0.19], [-0.05, 0.13, 0.20], 0.028, 0.028, [0.92, 0.86, 0.72], 0);
          // Kerah bahu & lipatan luaran belakang agar siluet proporsional
          bodyMb.ellipsoid(0, 0.42, -0.02, 0.275, 0.09, 0.18, 16, 8, teal, 0);
          bodyMb.ellipsoid(0, 0.37, -0.175, 0.16, 0.13, 0.075, 12, 6, teal, 0);
          bodyMb.tube([-0.16, 0.45, 0.10], [0, 0.31, 0.18], 0.024, 0.024, trim, 0);
          bodyMb.tube([0.16, 0.45, 0.10], [0, 0.31, 0.18], 0.024, 0.024, trim, 0);
        }
        // Leher ramping proporsional
        bodyMb.cyl(0, 0.47, 0, 0.068, 0.064, 0.11, 10, skin, 0);

        // 2. KEPALA STYLIZED + RAMBUT (tidak botak seperti telur pakai kaleng)
        const headMb = new MB();
        const sclera = [0.97, 0.96, 0.94];
        const shine = [1.0, 1.0, 1.0];
        headMb.ellipsoid(0, 0.225, 0, 0.195, 0.210, 0.192, 16, 10, skin, 0);
        headMb.ellipsoid(0, 0.145, 0.020, 0.158, 0.125, 0.156, 14, 7, skin, 0);
        // Rambut sisi & belakang di bawah penutup kepala
        headMb.ellipsoid(0, 0.275, -0.055, 0.222, 0.155, 0.19, 14, 7, hairCol, 0);
        headMb.ellipsoid(-0.205, 0.26, -0.02, 0.048, 0.085, 0.095, 8, 5, hairCol, 0);
        headMb.ellipsoid(0.205, 0.26, -0.02, 0.048, 0.085, 0.095, 8, 5, hairCol, 0);
        // Telinga
        headMb.ellipsoid(-0.215, 0.215, -0.01, 0.036, 0.055, 0.035, 8, 5, skinDark, 0);
        headMb.ellipsoid(0.215, 0.215, -0.01, 0.036, 0.055, 0.035, 8, 5, skinDark, 0);
        // Hidung mungil rapi
        headMb.ellipsoid(0, 0.19, 0.208, 0.024, 0.028, 0.026, 8, 5, skinDark, 0);
        // Mata ekspresif tidak menonjol keluar
        [-1, 1].forEach(k => {
          headMb.ellipsoid(k * 0.078, 0.238, 0.184, 0.042, 0.048, 0.022, 10, 6, sclera, 0);
          headMb.ellipsoid(k * 0.076, 0.236, 0.199, 0.028, 0.036, 0.015, 9, 5, eyeCol, 1.0);
          headMb.ellipsoid(k * 0.062, 0.250, 0.214, 0.013, 0.015, 0.008, 6, 4, shine, 2.0);
          headMb.box(k * 0.078, 0.308, 0.192, 0.068, 0.016, 0.018, hairCol, 0);
        });
        // Rona pipi
        [-1, 1].forEach(k => headMb.ellipsoid(k * 0.128, 0.160, 0.164, 0.033, 0.019, 0.012, 8, 4, [0.90, 0.48, 0.40], 0));
        // Senyum hangat
        headMb.tube([-0.038, 0.128, 0.192], [0.0, 0.115, 0.202], 0.009, 0.009, [0.46, 0.22, 0.17], 0);
        headMb.tube([0.0, 0.115, 0.202], [0.038, 0.128, 0.192], 0.009, 0.009, [0.46, 0.22, 0.17], 0);
        if (rihlah) {
          headMb.ellipsoid(0, 0.085, 0.085, 0.155, 0.075, 0.120, 14, 7, hairCol, 0);
          [-1, 1].forEach(k => {
            headMb.tube([k * 0.195, 0.22, 0.05], [k * 0.11, 0.09, 0.15], 0.028, 0.045, hairCol, 0);
            headMb.tube([0, 0.156, 0.212], [k * 0.07, 0.140, 0.198], 0.016, 0.010, hairCol, 0);
          });
          headMb.ellipsoid(0, 0.118, 0.202, 0.048, 0.017, 0.012, 10, 5, [1, 0.97, 0.92], 0);
        }
        if (o.id === "ustadz" || o.id === "musafir") {
          headMb.ellipsoid(0, 0.095, 0.128, 0.132, 0.060, 0.088, 12, 6, hairCol, 0);
        }
        // Penutup kepala membulat proporsional + ekor sorban di belakang
        if (o.hat === "surban") {
          headMb.ellipsoid(0, 0.375, -0.015, 0.238, 0.138, 0.232, 20, 10, orange, 0);
          [[0.315, -0.035, 0.04], [0.36, 0.045, -0.045], [0.415, -0.035, 0.02]].forEach(([y, a, b], i) => {
            const r = [0.232, 0.234, 0.192][i];
            for (let j = 0; j < 12; j++) {
              const P = t => { const u = t / 12 * Math.PI * 2; return [Math.sin(u) * r, y + Math.sin(u) * a + Math.cos(u) * b, Math.cos(u) * r - 0.015]; };
              headMb.tube(P(j), P(j + 1), 0.024, 0.024, i === 1 ? orangeD : orange, 0);
            }
          });
          // Ekor sorban menjuntai rapi di belakang agar tampak bagus dari kamera 3rd-person
          headMb.tube([0.08, 0.33, -0.22], [0.11, 0.14, -0.245], 0.042, 0.036, orange, 0);
          headMb.tube([0.11, 0.14, -0.245], [0.12, -0.04, -0.24], 0.036, 0.028, orangeD, 0);
        } else if (o.hat === "imamah") {
          headMb.ellipsoid(0, 0.38, -0.01, 0.252, 0.125, 0.246, 16, 8, o.hatCol, 0);
          headMb.cyl(0, 0.315, -0.008, 0.242, 0.250, 0.075, 16, o.hatCol, 0);
          headMb.box(0.135, 0.21, -0.21, 0.095, 0.23, 0.04, o.hatCol, 0);
        } else if (o.hat === "kufiyah") {
          headMb.ellipsoid(0, 0.37, -0.02, 0.245, 0.135, 0.242, 14, 7, o.hatCol, 0);
          headMb.box(0, 0.15, -0.19, 0.39, 0.36, 0.06, o.hatCol, 0);
          headMb.box(-0.205, 0.17, -0.02, 0.045, 0.27, 0.22, o.hatCol, 0);
          headMb.box(0.205, 0.17, -0.02, 0.045, 0.27, 0.22, o.hatCol, 0);
          headMb.cyl(0, 0.405, -0.012, 0.224, 0.224, 0.044, 14, [0.10, 0.09, 0.09], 0);
        } else {
          headMb.ellipsoid(0, 0.385, -0.008, 0.226, 0.105, 0.222, 14, 7, o.hatCol, 0);
          headMb.cyl(0, 0.325, -0.008, 0.222, 0.215, 0.075, 14, o.hatCol, 0);
        }

        // 3. LENGAN ATAS (origin di bahu, panjang 0.25 ke -y)
        const uArmMb = new MB();
        uArmMb.ellipsoid(0, -0.01, 0, 0.076, 0.078, 0.076, 10, 6, o.top, 0);
        uArmMb.tube([0, -0.01, 0], [0, -0.25, 0], 0.082, 0.070, o.top, 0);

        // 4. LENGAN BAWAH + MANSET + TANGAN BERJEMPOL (origin di siku, panjang 0.24 ke -y)
        const buildLowerArm = (side) => {
          const mb = new MB();
          const tDir = side === "L" ? 1 : -1;
          mb.tube([0, 0, 0], [0, -0.195, 0], 0.070, 0.064, o.top, 0);
          mb.cyl(0, -0.22, 0, 0.054, 0.058, 0.038, 10, cuffCol, 0);
          mb.ellipsoid(0, -0.262, 0.008, 0.062, 0.068, 0.052, 9, 6, skin, 0);
          mb.ellipsoid(tDir * 0.036, -0.248, 0.022, 0.018, 0.028, 0.018, 6, 4, skin, 0);
          if (side === "R" && o.prop === "staff") {
            mb.cyl(0.042, -0.82, 0.038, 0.020, 0.026, 1.66, 7, [0.40, 0.25, 0.14], 0);
          }
          if (side === "L" && o.prop === "book") {
            mb.box(0, -0.25, 0.10, 0.18, 0.23, 0.06, [0.82, 0.64, 0.26], 1.0);
          }
          if (side === "R" && o.prop === "lantern") {
            mb.cyl(0, -0.34, 0.045, 0.016, 0.016, 0.11, 6, [0.28, 0.20, 0.12], 0);
            mb.ellipsoid(0, -0.44, 0.045, 0.082, 0.105, 0.082, 8, 5, [1.0, 0.80, 0.36], 2.0);
          }
          return mb.build();
        };

        // 5. PAHA MERUNCING (origin di pinggul, panjang 0.36 ke -y)
        const thighMb = new MB();
        thighMb.tube([0, 0, 0], [0, -0.36, 0], 0.102, 0.088, o.bot, 0);

        // 6. BETIS MERUNCING + SEPATU/SANDAL KOKOH (origin di lutut, panjang 0.36 ke -y; sol bawah di -0.42)
        const shinMb = new MB();
        shinMb.ellipsoid(0, -0.06, -0.012, 0.074, 0.09, 0.074, 10, 5, o.bot, 0);
        shinMb.tube([0, 0, 0], [0, -0.33, 0], 0.088, 0.072, o.bot, 0);
        shinMb.ellipsoid(0, -0.365, 0.055, 0.096, 0.066, 0.150, 10, 6, shoe, 0);
        shinMb.box(0, -0.402, 0.058, 0.180, 0.036, 0.285, sole, 0);

        // Kain lentur: jubah, jubah luar, dan lengan dibentuk ulang tiap frame
        const frames = new Map();
        const cloth = (p) => {
          const mb = new MB();
          const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
          // permukaan halus: f(u, v) -> titik; normal dihitung dari turunannya
          const surf = (nu, nv, f, col, flip) => {
            const G = [];
            for (let i = 0; i <= nu; i++) { G.push([]); for (let j = 0; j <= nv; j++) G[i].push(f(i / nu, j / nv)); }
            const closed = Math.hypot(G[0][1][0] - G[nu][1][0], G[0][1][1] - G[nu][1][1], G[0][1][2] - G[nu][1][2]) < 0.001;
            const N = G.map((row, i) => row.map((_, j) => {
              const a = G[i < nu ? i + 1 : closed ? 1 : nu][j], b = G[i > 0 ? i - 1 : closed ? nu - 1 : 0][j];
              const c = row[Math.min(nv, j + 1)], d = row[Math.max(0, j - 1)];
              const x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
              const n = norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]);
              return flip ? [-n[0], -n[1], -n[2]] : n;
            }));
            for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
              mb.tri(G[i][j], G[i + 1][j], G[i + 1][j + 1], N[i][j], N[i + 1][j], N[i + 1][j + 1], col, 0);
              mb.tri(G[i][j], G[i + 1][j + 1], G[i][j + 1], N[i][j], N[i + 1][j + 1], N[i][j + 1], col, 0);
            }
          };
          const curve = (t, pts) => { // Catmull-Rom
            t = Math.max(0, Math.min(1, t));
            const n = pts.length - 1, i = Math.min(n - 1, Math.floor(t * n)), x = t * n - i;
            const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
            return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * x + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * x * x + (3 * v - a[k] - 3 * c[k] + d[k]) * x * x * x));
          };
          // profil badan: [y, lebar, tebal] dari bahu ke ujung jubah
          const prof = [[0.48, 0.07, 0.065], [0.40, 0.21, 0.12], [0.22, 0.19, 0.14], [0.02, 0.165, 0.12], ...(longRobe ? [[-0.25, 0.215, 0.165], [-0.62, 0.27, 0.21]] : [[-0.12, 0.19, 0.145], [-0.24, 0.21, 0.16]])];
          const robe = (u, v) => {
            const th = u * Math.PI * 2, [y, rx, rz] = curve(v, prof);
            const h = clamp01(y / yEnd), fold = 1 + h * 0.09 * Math.sin(th * 9);
            const w = 0.5 + 0.5 * Math.sin(th), leg = p.legL + (p.legR - p.legL) * w;
            const front = Math.cos(th), push = front > 0 ? Math.max(0, leg) : Math.min(0, leg);
            return [Math.sin(th) * rx * fold, y, front * rz * fold + push * h * h * Math.abs(front) * (longRobe ? 1 : 0.6)];
          };
          surf(18, 10, robe, o.top, true);
          if (rihlah) for (const [inset, col, v0, flip] of [[0, teal, 0, true], [0.012, teal, 0, false], [-0.004, trim, 0.92, true]]) {
            surf(14, 8, (u, v) => {
              const t = v0 + (1 - v0) * v, th = Math.PI * (0.45 + 1.1 * u);
              const [y, rx, rz] = curve(t, [[0.47, 0.11, 0.09], [0.40, 0.29, 0.17], [0.12, 0.28, 0.20], [-0.22, 0.33, 0.25], [-0.52, 0.39, 0.30]]);
              const fold = 1 + t * 0.10 * Math.sin(u * 28), fly = t * t * (0.05 * p.k + 0.24 * p.run + Math.sin(p.time * 7 - t * 4 + u * 5) * 0.045 * p.k);
              return [Math.sin(th) * (rx * fold - inset), y + fly * 0.35, Math.cos(th) * (rz * fold - inset) - fly];
            }, col, flip);
          }
          [-1, 1].forEach(side => {
            const a = side < 0 ? p.armL : p.armR, bend = p.bend;
            const S = [side * 0.17, 0.39, 0], E = [side * 0.29, 0.39 - 0.23 * Math.cos(a), -0.23 * Math.sin(a)];
            const H = [side * 0.31, E[1] - 0.22 * Math.cos(a + bend), E[2] - 0.22 * Math.sin(a + bend)];
            const sleeve = (u, v) => {
              const c = curve(v, [S, E, H]), c2 = curve(Math.min(1, v + 0.02), [S, E, H]), c1 = curve(Math.max(0, v - 0.02), [S, E, H]);
              const d = norm([c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]]);
              const e = norm([-d[1], d[0], 0]), g = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
              const th = u * Math.PI * 2, r = 0.068 + 0.012 * v + Math.sin(th * 5 + v * 9) * 0.004;
              return c.map((x, i) => x + (e[i] * Math.cos(th) + g[i] * Math.sin(th)) * r);
            };
            surf(8, 8, sleeve, o.top, false);
            const d = norm([H[0] - E[0], H[1] - E[1], H[2] - E[2]]);
            mb.ellipsoid(S[0], S[1] - 0.01, 0, 0.075, 0.06, 0.07, 12, 6, o.top, 0);
            mb.ellipsoid(H[0], H[1], H[2], 0.074, 0.028, 0.074, 10, 4, cuffCol, 0);
            if (side > 0 && o.prop === "staff") {
              mb.cyl(H[0] + 0.04, -0.78, H[2] + 0.04, 0.018, 0.024, 1.68, 8, [0.36, 0.22, 0.13], 0);
              mb.ellipsoid(H[0] + 0.04, 0.90, H[2] + 0.04, 0.030, 0.034, 0.030, 8, 5, [0.48, 0.30, 0.17], 0);
            }
            if (side < 0 && o.prop === "book") mb.box(H[0], H[1], H[2] + 0.10, 0.18, 0.23, 0.06, [0.82, 0.64, 0.26], 1.0);
            if (side > 0 && o.prop === "lantern") {
              mb.cyl(H[0], H[1] - 0.14, H[2] + 0.04, 0.016, 0.016, 0.11, 6, [0.28, 0.20, 0.12], 0);
              mb.ellipsoid(H[0], H[1] - 0.22, H[2] + 0.04, 0.082, 0.105, 0.082, 8, 5, [1.0, 0.80, 0.36], 2.0);
            }
            mb.ellipsoid(H[0] + d[0] * 0.035, H[1] + d[1] * 0.035, H[2] + d[2] * 0.035, 0.045, 0.06, 0.04, 10, 6, skin, 0);
          });
          const mesh = { buf: gl.createBuffer(), count: mb.d.length / 10, cast: false };
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb.d), gl.STATIC_DRAW);
          return mesh;
        };
        const pose = q => {
          const k = q.sit ? 0 : Math.round(q.k * 2) / 2, run = k < 1 ? 0 : Math.round(q.run * 2) / 2;
          const step = k ? ((Math.round(q.phase / (Math.PI * 2) * 24) % 24) + 24) % 24 : 0;
          const key = q.sit ? "sit" : k + "/" + run + "/" + step;
          let mesh = frames.get(key);
          if (!mesh) {
            const ph = step / 24 * Math.PI * 2, st = Math.sin(ph);
            const arm = d => q.sit ? -0.48 : -0.06 * (1 - k) + st * (0.55 + 0.35 * run) * d * k;
            const leg = d => q.sit ? 0.3 : Math.sin(ph + (d > 0 ? 0 : Math.PI)) * (0.55 + 0.25 * run) * 0.45 * k;
            mesh = cloth({ k, run, time: ph / 7, armL: arm(1), armR: arm(-1), bend: q.sit ? -0.6 : -0.22 - 0.8 * run - 0.25 * k, legL: leg(1), legR: leg(-1) });
            frames.set(key, mesh);
          }
          return mesh;
        };
        const clamp01 = v => Math.max(0, Math.min(1, v));

        actorParts[id] = {
          cloth: pose, longRobe,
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