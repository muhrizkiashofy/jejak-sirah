import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import { GLTFLoader } from "https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "https://unpkg.com/three@0.160.0/examples/jsm/loaders/DRACOLoader.js";

const canvas = document.getElementById("charCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;

const scene = new THREE.Scene();

// FOV 0.92 rad (~52.71 deg) agar identik dengan M4.perspective di main.js
const camera = new THREE.PerspectiveCamera(52.71, window.innerWidth / Math.max(1, window.innerHeight), 0.6, 340);

// Pencahayaan seimbang agar tekstur/warna GLB tidak silau putih
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x70583c, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d4, 0.95);
sun.position.set(12, 22, 10);
scene.add(sun);

const root = new THREE.Group();
scene.add(root);

let model = null;
let ready = false;
const bones = {
  hips: null,
  spine: null,
  lThigh: null, rThigh: null,
  lKnee: null,  rKnee: null,
  lArm: null,   rArm: null,
  lFore: null,  rFore: null
};
const restQuat = {};
const _parentQ = new THREE.Quaternion();
const _deltaQ = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _sideAxis = new THREE.Vector3(1, 0, 0);
const _pL = new THREE.Vector3();
const _pR = new THREE.Vector3();

function matchBone(name, list) {
  const n = name.toLowerCase();
  return list.some(k => n.includes(k));
}

function saveRest(key, bone) {
  if (!bone || bones[key]) return;
  bones[key] = bone;
  restQuat[key] = bone.quaternion.clone();
}

function resize() {
  const w = window.innerWidth, h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
resize();

// Load GLB + DRACO
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.6/");

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

gltfLoader.load(
  "./caracter/karakter_arab.glb",
  (gltf) => {
    model = gltf.scene;

    // 1. Hitung ukuran dari geometri mesh (lebih akurat untuk SkinnedMesh)
    model.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    let matInfo = [];
    model.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          box.union(tmpBox);
        }
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (m) {
          const info = {
            name: m.name,
            type: m.type,
            hasMap: !!m.map,
            hasVertexColors: !!obj.geometry.attributes.color,
            color: m.color ? "#" + m.color.getHexString() : null,
            emissive: m.emissive ? "#" + m.emissive.getHexString() : null
          };
          matInfo.push(info);

          // Jika tidak ada tekstur & warna bawaan putih polos, beri warna dasar agar kontur terlihat jelas
          if (!m.map && !info.hasVertexColors && info.color === "#ffffff") {
            m.color.setHex(0xd4c3a3);
          }
          // Matikan emissive putih yang bikin model jadi siluet datar
          if (m.emissive && m.emissive.getHex() > 0x333333) {
            m.emissive.setHex(0x000000);
          }
          if (m.roughness !== undefined) m.roughness = 0.9;
          if (m.metalness !== undefined) m.metalness = 0.0;
          if (m.vertexColors !== undefined && info.hasVertexColors) m.vertexColors = true;
          m.needsUpdate = true;
        }
      }
    });

    const size = new THREE.Vector3();
    box.getSize(size);
    const targetH = 1.85;
    const scale = (size.y > 0.001 && Number.isFinite(size.y)) ? targetH / size.y : 1;
    // Batasi scale agar tidak meledak kalau bounding box aneh
    const safeScale = Math.min(Math.max(scale, 0.001), 5.0);
    model.scale.setScalar(safeScale);

    // 2. Tempelkan telapak kaki tepat ke Y = 0
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3();
    model.traverse((obj) => {
      if (obj.isMesh && obj.geometry && obj.geometry.boundingBox) {
        tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        scaledBox.union(tmpBox);
      }
    });
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    const animNames = (gltf.animations || []).map(a => a.name);
    console.info("[SirahChar] Material:", JSON.stringify(matInfo));
    console.info("[SirahChar] Animasi bawaan GLB:", animNames.length ? animNames : "TIDAK ADA");

    // 3. Kumpulkan referensi tulang untuk animasi prosedural
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
      if (obj.isBone) {
        const n = obj.name;
        if (matchBone(n, ["hip", "pelvis"])) saveRest("hips", obj);
        else if (matchBone(n, ["spine", "chest", "torso"])) saveRest("spine", obj);
        else if (matchBone(n, ["leftupleg", "l_thigh", "thigh_l", "left_thigh", "upleg.l"])) saveRest("lThigh", obj);
        else if (matchBone(n, ["rightupleg", "r_thigh", "thigh_r", "right_thigh", "upleg.r"])) saveRest("rThigh", obj);
        else if (matchBone(n, ["leftleg", "l_calf", "shin_l", "left_shin", "calf.l"])) saveRest("lKnee", obj);
        else if (matchBone(n, ["rightleg", "r_calf", "shin_r", "right_shin", "calf.r"])) saveRest("rKnee", obj);
        else if (matchBone(n, ["leftarm", "l_upperarm", "upperarm_l", "left_arm", "arm.l"])) saveRest("lArm", obj);
        else if (matchBone(n, ["rightarm", "r_upperarm", "upperarm_r", "right_arm", "arm.r"])) saveRest("rArm", obj);
        else if (matchBone(n, ["leftforearm", "l_forearm", "forearm_l", "left_elbow", "forearm.l"])) saveRest("lFore", obj);
        else if (matchBone(n, ["rightforearm", "r_forearm", "forearm_r", "right_elbow", "forearm.r"])) saveRest("rFore", obj);
      }
    });

    root.add(model);
    ready = true;
    console.info("[SirahChar] karakter_arab.glb siap. Tulang terdeteksi:", Object.keys(bones).filter(k => bones[k]));
  },
  undefined,
  (err) => {
    console.error("[SirahChar] Gagal memuat ./caracter/karakter_arab.glb:", err);
  }
);

function updateSideAxis() {
  // Hitung sumbu kiri->kanan langsung dari posisi paha kiri & kanan (selalu datar di XZ)
  if (bones.lThigh && bones.rThigh) {
    bones.lThigh.getWorldPosition(_pL);
    bones.rThigh.getWorldPosition(_pR);
    _sideAxis.subVectors(_pR, _pL);
    _sideAxis.y = 0;
    if (_sideAxis.lengthSq() > 1e-6) {
      _sideAxis.normalize();
      return;
    }
  }
  _sideAxis.set(1, 0, 0).applyQuaternion(root.quaternion).normalize();
}

function rotateHipAxis(key, angle) {
  const bone = bones[key];
  if (!bone) return;
  bone.quaternion.copy(restQuat[key]);
  if (Math.abs(angle) < 1e-4) return;

  _axis.copy(_sideAxis);
  if (bone.parent) {
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_parentQ);
    _axis.applyQuaternion(_parentQ.invert()).normalize();
  }
  _deltaQ.setFromAxisAngle(_axis, angle);
  bone.quaternion.premultiply(_deltaQ);
}

window.SirahChar = {
  isReady: () => ready,
  sync({ cam, player, mounted, walkPhase, gait, time, isNight, visible }) {
    if (!visible) {
      canvas.style.opacity = "0";
      return;
    }
    canvas.style.opacity = "1";

    // Sinkronisasi kamera Three.js dengan kamera WebGL1
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);

    // Sesuaikan terang/redup saat Malam
    hemi.intensity = isNight ? 0.55 : 1.15;
    sun.intensity = isNight ? 0.45 : 1.35;

    if (ready) {
      // Posisi Y: tepat di tanah saat jalan, atau di atas pelana unta saat duduk
      const mountY = mounted ? 2.32 + Math.abs(Math.sin(walkPhase)) * 0.06 * gait : 0;
      const walkBob = mounted ? 0 : Math.abs(Math.sin(walkPhase)) * 0.045 * gait;
      root.position.set(player.x, player.y + mountY + walkBob, player.z);
      root.rotation.y = player.facing;

      // Reset matrix dulu, lalu hitung sumbu pinggul kiri->kanan yang asli
      root.updateMatrixWorld(true);
      updateSideAxis();

      const breath = Math.sin(time * 2.2) * 0.015;
      if (mounted) {
        rotateHipAxis("spine", -0.06 + breath);
        rotateHipAxis("lThigh", 1.1);
        rotateHipAxis("rThigh", 1.1);
        rotateHipAxis("lKnee", -1.15);
        rotateHipAxis("rKnee", -1.15);
        rotateHipAxis("lArm", 0.4);
        rotateHipAxis("rArm", 0.4);
        rotateHipAxis("lFore", 0.35);
        rotateHipAxis("rFore", 0.35);
      } else {
        const isMoving = gait > 0.05;
        const amp = gait > 1.0 ? 0.52 : 0.36;
        const swing = isMoving ? Math.sin(walkPhase) * amp : 0;
        // Positif = ayun ke depan, Negatif = tekuk ke belakang
        rotateHipAxis("spine", (isMoving ? -0.04 * gait : 0) + breath);
        rotateHipAxis("lThigh", swing);
        rotateHipAxis("rThigh", -swing);
        rotateHipAxis("lKnee", isMoving ? -Math.max(0, -Math.sin(walkPhase)) * 0.48 : 0);
        rotateHipAxis("rKnee", isMoving ? -Math.max(0, Math.sin(walkPhase)) * 0.48 : 0);
        rotateHipAxis("lArm", -swing * 0.75);
        rotateHipAxis("rArm", swing * 0.75);
        rotateHipAxis("lFore", isMoving ? 0.12 + Math.abs(swing) * 0.3 : 0.05);
        rotateHipAxis("rFore", isMoving ? 0.12 + Math.abs(swing) * 0.3 : 0.05);
      }
    }

    renderer.render(scene, camera);
  }
};