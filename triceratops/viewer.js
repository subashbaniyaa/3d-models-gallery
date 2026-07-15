import * as THREE from 'three';
import { GLTFLoader }    from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader }   from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ── Renderer ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.insertBefore(renderer.domElement, document.getElementById('loader'));

// ── Scene & camera ───────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfafa6');

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 2, 16);

// ── Lighting ──────────────────────────────────────────────────────────────────
scene.add(new THREE.AmbientLight('#e8ddd8', 0.9));

const key = new THREE.DirectionalLight('#fff3e0', 2.2);
key.position.set(-9, 9, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { near: 1, far: 50, top: 20, bottom: -20, left: -20, right: 20 });
key.shadow.bias = -0.001;
scene.add(key);

const fill = new THREE.DirectionalLight('#d6cfc9', 1.6);
fill.position.set(-12, 8, 6);
scene.add(fill);

const back = new THREE.DirectionalLight('#c8bfba', 1.0);
back.position.set(0, 5, -18);
scene.add(back);

scene.add(new THREE.HemisphereLight('#e8ddd8', '#bfafa6', 0.6));

// ── Group (model + ground shadow) ─────────────────────────────────────────────
const group = new THREE.Group();
group.position.y = -2;
scene.add(group);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ transparent: true, opacity: 0.55 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -2.0;
ground.receiveShadow = true;
group.add(ground);

// ── Orbit controls ────────────────────────────────────────────────────────────
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping   = true;
controls.dampingFactor   = 0.05;
controls.minDistance     = 2;
controls.maxDistance     = 40;
controls.autoRotateSpeed = 0.8;
controls.target.set(0, 0, 0);

// ── State ─────────────────────────────────────────────────────────────────────
let mixer        = null;
let clips        = [];
let animNames    = [];
let currentIdx   = 0;
let isPlaying    = true;
let isAutoRotate = false;
let currentAction = null;

// ── Helpers ───────────────────────────────────────────────────────────────────
function playClip(index) {
  if (currentAction) currentAction.fadeOut(0.3);
  const action = mixer.clipAction(clips[index]);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.reset().fadeIn(0.3).play();
  action.paused = !isPlaying;
  currentAction = action;
}

// ── Load model ────────────────────────────────────────────────────────────────
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.185.1/examples/jsm/libs/draco/');

const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

loader.load('../assets/triceratops.glb', (gltf) => {
  const model = gltf.scene;
  model.scale.setScalar(2.6);
  model.traverse((obj) => {
    if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
  });
  group.add(model);

  model.rotation.y = Math.PI / 2;
  mixer     = new THREE.AnimationMixer(model);
  clips     = gltf.animations;
  animNames = clips.map(c => c.name);

  const sel = document.getElementById('anim-select');
  animNames.forEach((name, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = name.replace(/_/g, ' ').toUpperCase();
    sel.appendChild(opt);
  });

  mixer.addEventListener('finished', () => {
    currentIdx = (currentIdx + 1) % clips.length;
    sel.value = currentIdx;
    playClip(currentIdx);
  });

  playClip(0);

  const loaderEl = document.getElementById('loader');
  loaderEl.classList.add('hidden');
  setTimeout(() => loaderEl.remove(), 350);
  document.getElementById('controls').style.visibility = 'visible';
});

// ── UI events ─────────────────────────────────────────────────────────────────
const btnRotate = document.getElementById('btn-rotate');
btnRotate.addEventListener('click', () => {
  isAutoRotate = !isAutoRotate;
  btnRotate.classList.toggle('active', isAutoRotate);
});

document.getElementById('anim-select').addEventListener('change', (e) => {
  currentIdx = parseInt(e.target.value, 10);
  playClip(currentIdx);
});

const iconPlay  = document.getElementById('icon-play');
const iconPause = document.getElementById('icon-pause');
document.getElementById('btn-play').addEventListener('click', () => {
  isPlaying = !isPlaying;
  if (currentAction) currentAction.paused = !isPlaying;
  iconPlay.style.display  = isPlaying ? 'none' : '';
  iconPause.style.display = isPlaying ? '' : 'none';
});

document.getElementById('btn-reset').addEventListener('click', () => {
  controls.reset();
});

document.getElementById('btn-fs').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});

// ── Resize ────────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── Render loop ───────────────────────────────────────────────────────────────
const timer = new THREE.Timer();
(function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = timer.getDelta();
  if (mixer) mixer.update(dt);
  controls.autoRotate = isAutoRotate;
  controls.update();
  renderer.render(scene, camera);
})();
