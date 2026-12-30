import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import { GLTFLoader } from "https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "https://unpkg.com/three@0.160.0/examples/jsm/utils/SkeletonUtils.js";

const canvas = document.getElementById("charCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;

const scene = new THREE.Scene();
// FOV sama dengan M4.perspective di main.js
const camera = new THREE.PerspectiveCamera(52.71, 1, 0.6, 340);
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x70583c, 0.75);
const sun = new THREE.DirectionalLight(0xfff0d4, 0.95);
sun.position.set(12, 22, 10);
const root = new THREE.Group();
const npcGroup = new THREE.Group();
scene.add(hemi, sun, root, npcGroup);

function resize() {
  const w = window.innerWidth, h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
resize();

let ready = false, mixer = null, g = 0, lastT = 0, hipH = 1;
let m = null, seatX = 0, seatZ = 0; // m: 0 = di tanah, 1 = di pelana
const SEAT_Y = 2.60;                // dudukan pelana (2.48) + tebal paha
const MOUNT_TIME = 3.2;             // lama naik/turun dalam detik
// Posisi genggaman tali kendali, relatif terhadap unta: [samping, di atas pelana, ke depan]
const REIN = [0.13, 0.22, 0.42];
const act = {};
const bones = {};
let baseModel = null, baseScale = 1, baseOffsetY = 0, baseIdleClip = null;
const npcPool = [];
const NPC_TINTS = [0xffffff, 0xf2e4cc, 0xdce4d8, 0xe8d6c8, 0xd4dbe4, 0xf0dfb8];

function getNpcEntry(i) {
  let entry = npcPool[i];
  if (!entry) {
    const clone = SkeletonUtils.clone(baseModel);
    clone.scale.setScalar(baseScale);
    clone.position.y = baseOffsetY;
    const holder = new THREE.Group();
    holder.add(clone);
    const tint = new THREE.Color(NPC_TINTS[i % NPC_TINTS.length]);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        if (o.material) {
          o.material = Array.isArray(o.material)
            ? o.material.map((m) => { const c = m.clone(); if (c.color) c.color.multiply(tint); return c; })
            : (() => { const c = o.material.clone(); if (c.color) c.color.multiply(tint); return c; })();
        }
      }
    });
    const npcMixer = baseIdleClip ? new THREE.AnimationMixer(clone) : null;
    if (npcMixer && baseIdleClip) {
      const action = npcMixer.clipAction(baseIdleClip);
      action.time = (i * 0.73) % Math.max(0.1, baseIdleClip.duration);
      action.play();
    }
    npcGroup.add(holder);
    entry = npcPool[i] = { holder, mixer: npcMixer };
  }
  return entry;
}

function syncNpcs(list, dt) {
  if (!ready || !baseModel) return;
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    const entry = getNpcEntry(i);
    entry.holder.visible = true;
    entry.holder.position.set(n.x, n.y, n.z);
    entry.holder.rotation.y = n.yaw;
    if (entry.mixer) entry.mixer.update(dt);
  }
  for (let i = list.length; i < npcPool.length; i++) npcPool[i].holder.visible = false;
}

new GLTFLoader().load("./caracter/karakter_arab.glb", (gltf) => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const scale = 1.85 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y = -box.min.y * scale + 0.06;

  baseModel = SkeletonUtils.clone(model);
  baseModel.scale.set(1, 1, 1);
  baseModel.position.set(0, 0, 0);
  baseScale = scale;
  baseOffsetY = -box.min.y * scale + 0.06;
  baseIdleClip = gltf.animations.find((c) => /idle/i.test(c.name)) || gltf.animations[0] || null;

  model.traverse((o) => {
    if (o.isMesh) o.frustumCulled = false;
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/, "")] = { bone: o, rest: o.quaternion.clone() };
  });

  mixer = new THREE.AnimationMixer(model);
  for (const clip of gltf.animations) {
    act[clip.name] = mixer.clipAction(clip);
    act[clip.name].play();
  }
  root.add(model);
  root.updateMatrixWorld(true);
  hipH = bones.Hips.bone.getWorldPosition(new THREE.Vector3()).y;
  ready = true;
}, undefined, (err) => console.error("[SirahChar] Gagal memuat karakter:", err));

// Putar tulang terhadap sumbu badan
const axis = new THREE.Vector3(), parentQ = new THREE.Quaternion(), delta = new THREE.Quaternion(), target = new THREE.Quaternion();
function turn(b, ax, ay, az, angle) {
  b.bone.parent.updateWorldMatrix(true, false);
  b.bone.parent.getWorldQuaternion(parentQ);
  axis.set(ax, ay, az).applyQuaternion(root.quaternion).applyQuaternion(parentQ.invert()).normalize();
  b.bone.quaternion.premultiply(delta.setFromAxisAngle(axis, angle));
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Ambil posisi di antara keyframe: [[waktu, [x, y, z]], ...]
function kf(t, keys) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, p] = keys[i], [t1, q] = keys[i + 1];
  const u = smooth(t0, t1, t);
  return p.map((v, n) => v + (q[n] - v) * u);
}

const saved = new Map();
function remember(bone) { if (!saved.has(bone)) saved.set(bone, bone.quaternion.clone()); }

// Putar satu tulang (di ruang dunia) agar arah "from" menjadi arah "to"
const qWorld = new THREE.Quaternion(), qSwing = new THREE.Quaternion();
function aim(bone, from, to, weight) {
  remember(bone);
  bone.parent.getWorldQuaternion(parentQ);
  bone.getWorldQuaternion(qWorld);
  qSwing.setFromUnitVectors(from.clone().normalize(), to.clone().normalize()).multiply(qWorld);
  target.copy(parentQ.invert()).multiply(qSwing);
  bone.quaternion.slerp(target, weight);
  bone.updateWorldMatrix(false, true);
}

// IK dua tulang: tangan/kaki menuju titik target, siku/lutut mengarah ke "pole"
const pos = (o) => o.getWorldPosition(new THREE.Vector3());
function reach(names, goal, pole, weight) {
  const [u, l, e] = names.map((n) => bones[n]?.bone);
  if (!u || !l || !e || weight <= 0) return;
  const A = pos(u), B = pos(l), C = pos(e);
  const ab = A.distanceTo(B), bc = B.distanceTo(C);
  const dir = goal.clone().sub(A);
  const d = Math.min(Math.max(dir.length(), Math.abs(ab - bc) + 0.01), ab + bc - 0.01);
  dir.normalize();
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const cos = Math.min(1, Math.max(-1, (ab * ab + d * d - bc * bc) / (2 * ab * d)));
  const mid = A.clone().addScaledVector(dir, cos * ab).addScaledVector(side, Math.sqrt(1 - cos * cos) * ab);
  aim(u, B.sub(A), mid.clone().sub(A), weight);
  const B2 = pos(l);
  aim(l, pos(e).sub(B2), A.clone().addScaledVector(dir, d).sub(B2), weight);
}

// Seberapa jauh unta berlutut: turun dulu, ditunggangi, lalu berdiri
const kneelAt = (t) => smooth(0, 0.18, t) * (1 - smooth(0.72, 1, t));
let wantM = 0;

// Pose naik/duduk. toWorld mengubah koordinat unta ke dunia, m = 0..1
function ridePose(m, toWorld, yawSeat) {
  root.updateMatrixWorld(true);
  const y = SEAT_Y - 0.85 * kneelAt(m); // tinggi pelana saat ini
  const dirW = (x, yy, z) => new THREE.Vector3(x, yy, z).applyQuaternion(root.quaternion);

  // Badan condong ke depan saat memanjat
  const spine = bones.Spine;
  if (spine) {
    remember(spine.bone);
    turn(spine, 1, 0, 0, 0.08 + 0.45 * Math.sin(Math.PI * smooth(0.15, 0.9, m)));
    spine.bone.updateWorldMatrix(false, true);
  }

  // Tangan: pegang pelana dulu, baru pindah ke tali kendali
  const wHand = smooth(0.03, 0.22, m);
  const [rx, ry, rz] = REIN;
  const lh = kf(m, [[0.2, [0.52, y + 0.05, 0.25]], [0.4, [0.4, y, 0.35]], [0.72, [0.2, y + 0.15, 0.4]], [0.95, [rx, y + ry, rz]]]);
  const rh = kf(m, [[0.2, [0.52, y + 0.05, -0.2]], [0.4, [0.4, y, -0.3]], [0.62, [0.25, y + 0.1, -0.2]], [0.95, [-rx, y + ry, rz]]]);
  reach(["LeftArm", "LeftForeArm", "LeftHand"], toWorld(lh), dirW(0.7, -0.6, -0.4), wHand);
  reach(["RightArm", "RightForeArm", "RightHand"], toWorld(rh), dirW(-0.7, -0.6, -0.4), wHand);

  // Kaki: kiri menapak pijakan, kanan diayun melewati punggung unta
  const wLeg = smooth(0.18, 0.3, m);
  const lf = kf(m, [[0.22, [0.95, 0.1, 0.15]], [0.4, [0.68, y - 0.85, 0.15]], [0.72, [0.66, y - 0.75, 0.2]], [1, [0.64, y - 0.68, 0.35]]]);
  const rf = kf(m, [[0.25, [0.95, 0.1, -0.15]], [0.52, [0.95, y - 0.8, -0.4]], [0.68, [0.1, y + 0.6, -0.95]], [0.82, [-0.75, y - 0.1, -0.3]], [1, [-0.64, y - 0.68, 0.35]]]);
  reach(["LeftUpLeg", "LeftLeg", "LeftFoot"], toWorld(lf), dirW(1, 0.4, 0.6), wLeg);
  reach(["RightUpLeg", "RightLeg", "RightFoot"], toWorld(rf), dirW(-1, 0.4, 0.6), wLeg);
}

let seatYaw = 0, lastGroundX = 0, lastGroundZ = 0;

// Salinan tak terlihat dari dunia: hanya mengisi depth, agar karakter bisa tertutup benda
const occMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
const occGeo = new WeakMap(), occPool = [];
function syncOccluders(list) {
  list.forEach(([mesh, matrix], i) => {
    let geo = occGeo.get(mesh);
    if (!geo) {
      geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(mesh.data, 10), 3, 0));
      occGeo.set(mesh, geo);
    }
    let o = occPool[i];
    if (!o) {
      o = occPool[i] = new THREE.Mesh(geo, occMat);
      o.matrixAutoUpdate = false;
      o.frustumCulled = false;
      o.renderOrder = -1; // digambar sebelum karakter
      scene.add(o);
    }
    o.geometry = geo;
    o.matrix.fromArray(matrix);
    o.matrixWorldNeedsUpdate = true;
    o.visible = true;
  });
  for (let i = list.length; i < occPool.length; i++) occPool[i].visible = false;
}

const SOLE_OFFSET = 0.08;
let smoothPelvisOff = 0;
function applyFootIK(getGroundY, playerY, dt, weight) {
  if (!bones.LeftFoot || !bones.RightFoot || weight <= 0.01) return;
  root.updateMatrixWorld(true);
  const lf = pos(bones.LeftFoot.bone);
  const rf = pos(bones.RightFoot.bone);
  const gyL = getGroundY(lf.x, lf.z) + SOLE_OFFSET;
  const gyR = getGroundY(rf.x, rf.z) + SOLE_OFFSET;

  // Turunkan pinggul sedikit saat berdiri di lereng agar kaki bawah tetap menapak penuh
  const minG = Math.min(gyL, gyR);
  const maxG = Math.max(gyL, gyR);
  const wantDrop = Math.min(0.06, Math.max(-0.26, minG - (playerY + SOLE_OFFSET) * 1.0));
  const targetDrop = (maxG - minG > 0.01) ? wantDrop : 0;
  smoothPelvisOff += (targetDrop - smoothPelvisOff) * Math.min(1, dt * 12);
  root.position.y += smoothPelvisOff;
  root.updateMatrixWorld(true);

  const kneePole = new THREE.Vector3(0, 0.2, 1).applyQuaternion(root.quaternion);
  const lf2 = pos(bones.LeftFoot.bone);
  const rf2 = pos(bones.RightFoot.bone);
  const targetL = lf2.clone();
  const targetR = rf2.clone();
  const diffL = gyL - lf2.y;
  const diffR = gyR - rf2.y;

  // Dorong kaki naik saat tenggelam, atau turunkan saat melayang di lereng miring
  if (diffL > 0.005 || diffL < -0.015) {
    targetL.y = gyL;
    reach(["LeftUpLeg", "LeftLeg", "LeftFoot"], targetL, kneePole, weight);
  }
  if (diffR > 0.005 || diffR < -0.015) {
    targetR.y = gyR;
    reach(["RightUpLeg", "RightLeg", "RightFoot"], targetR, kneePole, weight);
  }
}

window.SirahChar = {
  isReady: () => ready,
  kneel: () => kneelAt(m || 0),
  busy: () => ready && m !== null && m !== wantM,
  sync({ cam, occluders = [], npcs = [], player, mounted, walkPhase, gait, time, isNight, visible, getGroundY }) {
    canvas.style.opacity = visible ? "1" : "0";
    if (!visible) return;
    syncOccluders(occluders);

    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    hemi.intensity = isNight ? 0.55 : 1.15;
    sun.intensity = isNight ? 0.45 : 1.35;

    const dt = Math.min(0.05, Math.max(0, time - lastT));
    lastT = time;
    syncNpcs(npcs, dt);

    if (ready) {
      wantM = mounted ? 1 : 0;
      if (m === null) m = wantM;
      m = Math.min(1, Math.max(0, m + (mounted ? dt : -dt) / MOUNT_TIME));
      if (mounted) { seatX = player.x; seatZ = player.z; seatYaw = player.facing; }
      if (m === 0) { lastGroundX = player.x; lastGroundZ = player.z; }

      const camelBob = Math.abs(Math.sin(walkPhase)) * 0.07 * (mounted ? gait : 0);
      const c = Math.cos(seatYaw), sn = Math.sin(seatYaw);
      // [samping, tinggi, depan] relatif unta -> koordinat dunia
      const toWorld = ([x, yy, z]) => new THREE.Vector3(
        seatX + x * c + z * sn, player.y + yy + camelBob, seatZ - x * sn + z * c);

      if (m === 0) {
        root.position.set(player.x, player.y, player.z);
        root.rotation.y = player.facing;
      } else {
        // Jalur pinggul: berdiri di samping -> menarik badan -> melangkahi -> duduk
        const y = SEAT_Y - 0.85 * kneelAt(m);
        const hip = toWorld(kf(m, [[0, [0.95, hipH, 0]], [0.22, [0.95, hipH - 0.1, 0]],
          [0.52, [0.82, y - 0.05, 0]], [0.72, [0.4, y + 0.45, 0]], [1, [0, y, 0]]]));
        // Sambungkan mulus dari/ke posisi pemain di tanah
        const off = 1 - smooth(0, 0.18, m);
        const gx = mounted ? lastGroundX : player.x, gz = mounted ? lastGroundZ : player.z;
        const stand = toWorld([0.95, 0, 0]);
        root.position.set(hip.x + (gx - stand.x) * off, hip.y - hipH, hip.z + (gz - stand.z) * off);
        // Menghadap unta saat memanjat, lalu berputar menghadap depan
        root.rotation.y = seatYaw - (Math.PI / 2) * smooth(0, 0.15, m) * (1 - smooth(0.55, 0.88, m));
      }

      // Campuran halus: diam -> jalan -> lari
      g += ((m > 0 ? 0 : gait) - g) * Math.min(1, dt * 8);
      const w = Math.min(1, g / 0.85);
      const r = Math.min(1, Math.max(0, (g - 0.85) / 0.4));
      act.idle.setEffectiveWeight(1 - w);
      act.walk.setEffectiveWeight(w * (1 - r));
      act.run.setEffectiveWeight(w * r);

      // Langkah mengikuti jarak tempuh: satu siklus animasi = 2 PI
      const cycle = (walkPhase / (Math.PI * 2)) % 1;
      for (const name of ["walk", "run"]) {
        act[name].timeScale = 0;
        act[name].time = cycle * act[name].getClip().duration;
      }
      mixer.update(dt);

      if (m > 0) {
        saved.clear();
        ridePose(m, toWorld, seatYaw);
        renderer.render(scene, camera);
        for (const [bone, q] of saved) bone.quaternion.copy(q);
        return;
      }

      if (typeof getGroundY === "function") {
        const ikWeight = 1 - Math.min(0.65, g * 0.55);
        saved.clear();
        applyFootIK(getGroundY, player.y, dt, ikWeight);
        renderer.render(scene, camera);
        for (const [bone, q] of saved) bone.quaternion.copy(q);
        return;
      }
    }
    renderer.render(scene, camera);
  }
};
