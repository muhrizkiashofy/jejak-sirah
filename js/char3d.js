import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import { GLTFLoader } from "https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";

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
scene.add(hemi, sun, root);

function resize() {
  const w = window.innerWidth, h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
resize();

let ready = false, mixer = null, g = 0, lastT = 0;
const act = {};
const bones = {};

new GLTFLoader().load("./caracter/karakter_arab.glb", (gltf) => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const scale = 1.85 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y -= box.min.y * scale;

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
  ready = true;
}, undefined, (err) => console.error("[SirahChar] Gagal memuat karakter:", err));

// Pose duduk: putar tulang pada sumbu kiri-kanan badan, dihitung dari pose dasar
const axis = new THREE.Vector3(), parentQ = new THREE.Quaternion(), delta = new THREE.Quaternion();
function bend(name, angle) {
  const b = bones[name];
  if (!b) return;
  b.bone.quaternion.copy(b.rest);
  b.bone.parent.updateWorldMatrix(true, false);
  b.bone.parent.getWorldQuaternion(parentQ);
  axis.set(-1, 0, 0).applyQuaternion(root.quaternion).applyQuaternion(parentQ.invert()).normalize();
  b.bone.quaternion.premultiply(delta.setFromAxisAngle(axis, angle));
}
const SIT = [["LeftUpLeg", 1.25], ["RightUpLeg", 1.25], ["LeftLeg", -1.3], ["RightLeg", -1.3]];

window.SirahChar = {
  isReady: () => ready,
  sync({ cam, player, mounted, walkPhase, gait, time, isNight, visible }) {
    canvas.style.opacity = visible ? "1" : "0";
    if (!visible) return;

    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    hemi.intensity = isNight ? 0.55 : 1.15;
    sun.intensity = isNight ? 0.45 : 1.35;

    const dt = Math.min(0.05, Math.max(0, time - lastT));
    lastT = time;

    if (ready) {
      const mountY = mounted ? 2.32 + Math.abs(Math.sin(walkPhase)) * 0.06 * gait : 0;
      root.position.set(player.x, player.y + mountY, player.z);
      root.rotation.y = player.facing;

      // Campuran halus: diam -> jalan -> lari
      g += ((mounted ? 0 : gait) - g) * Math.min(1, dt * 8);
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

      if (mounted) {
        const saved = SIT.map(([n]) => bones[n] && bones[n].bone.quaternion.clone());
        root.updateMatrixWorld(true);
        SIT.forEach(([n, a]) => bend(n, a));
        renderer.render(scene, camera);
        SIT.forEach(([n], i) => saved[i] && bones[n].bone.quaternion.copy(saved[i]));
        return;
      }
    }
    renderer.render(scene, camera);
  }
};
