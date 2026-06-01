const fs = require('fs');
const path = require('path');

// Usage: node gen-model-code.js <pack> <number>
// Generates a complete self-contained HTML page for the specific model

const ASSET_DIR = 'D:\\asset';
const KITS = [
  { key: 'car', folder: 'kenney_car-kit', title: 'Car Kit' },
  { key: 'city', folder: 'kenney_city-kit-suburban_20', title: 'City Kit - Suburban' },
  { key: 'fantasy', folder: 'kenney_fantasy-town-kit_2.0', title: 'Fantasy Town Kit' },
  { key: 'minigolf', folder: 'kenney_minigolf-kit', title: 'Mini Golf Kit' },
];

function lookup(packKey, modelNum) {
  const kit = KITS.find(k => packKey.startsWith(k.key));
  if (!kit) return { error: `Unknown pack "${packKey}"` };
  const glbDir = path.join(ASSET_DIR, kit.folder, 'Models', 'GLB format');
  if (!fs.existsSync(glbDir)) return { error: `Directory not found` };
  const files = fs.readdirSync(glbDir).filter(f => f.endsWith('.glb')).sort();
  const idx = modelNum - 1;
  if (idx < 0 || idx >= files.length) return { error: `Model #${modelNum} out of range` };
  const fileName = files[idx];
  return {
    pack: kit.title, number: modelNum,
    name: path.basename(fileName, '.glb'),
    file: fileName,
    total: files.length,
    glbPath: `/${kit.folder}/Models/GLB format/${fileName}`,
    serverUrl: `http://localhost:3000/${kit.folder}/Models/GLB format/${fileName}`,
  };
}

const args = process.argv.slice(2);
if (args.length < 2) {
  console.log('Usage: node gen-model-code.js <pack> <number>');
  console.log('  pack: car, city, fantasy, minigolf');
  console.log('  number: model number (1-based)');
  process.exit(1);
}

const info = lookup(args[0], parseInt(args[1]));
if (info.error) {
  console.error('ERROR:', info.error);
  process.exit(1);
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${info.pack} — ${info.name}</title>
<style>
* { margin:0; padding:0 }
body { background:#1a1a2e; overflow:hidden; }
canvas { display:block }
#info { position:absolute; bottom:20px; left:50%; transform:translateX(-50%);
  background:rgba(0,0,0,.7); color:#ccc; padding:8px 20px; border-radius:8px;
  font:14px sans-serif; pointer-events:none; backdrop-filter:blur(8px); }
</style>
</head>
<body>
<div id="info">${info.pack} — ${info.name} (#${info.number}/${info.total})</div>

<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const w = window.innerWidth;
const h = window.innerHeight;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);

const camera = new THREE.PerspectiveCamera(40, w/h, 0.1, 100);
camera.position.set(0, 2, 5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(w, h);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 3;
controls.minDistance = 1;
controls.maxDistance = 20;
controls.target.set(0, 0, 0);

const loader = new GLTFLoader();

// Lights
scene.add(new THREE.AmbientLight(0x404060, 0.6));
scene.add(new THREE.HemisphereLight(0x8888ff, 0x444422, 0.8));
const key = new THREE.DirectionalLight(0xffffff, 1.5);
key.position.set(5, 8, 6);
scene.add(key);
const fill = new THREE.DirectionalLight(0xffaa88, 0.6);
fill.position.set(-4, 2, -3);
scene.add(fill);
const rim = new THREE.DirectionalLight(0x88aaff, 0.4);
rim.position.set(-2, 1, -5);
scene.add(rim);

// Ground grid
const grid = new THREE.GridHelper(10, 20, 0x4444aa, 0x3333aa);
grid.position.y = -1;
scene.add(grid);

// Load model
loader.load(
  '${info.glbPath}',
  (gltf) => {
    const group = gltf.scene;
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    group.position.sub(center);
    if (maxDim > 0.01) group.scale.setScalar(2.5 / maxDim);
    group.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    scene.add(group);
    controls.target.set(0, 0, 0);
    camera.position.set(0, 1.5, 4);
  },
  undefined,
  (err) => console.error('Load error:', err)
);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w/h; camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});
</script>
</body>
</html>`;

// Also save to file
const outFile = path.join(__dirname, `${info.name}.html`);
fs.writeFileSync(outFile, html, 'utf-8');

console.log('=== MODEL INFO ===');
console.log(`Pack:     ${info.pack}`);
console.log(`Model:    #${info.number} — ${info.name}`);
console.log(`File:     ${info.file}`);
console.log(`Total:    ${info.total} models in pack`);
console.log(`URL:      ${info.serverUrl}`);
console.log('');
console.log('=== GENERATED HTML ===');
console.log(`Saved to: ${outFile}`);
console.log('');
console.log(html);
