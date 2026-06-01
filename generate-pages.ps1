$kits = @(
    @{ Folder = "kenney_car-kit"; Title = "Car Kit"; OutFile = "car-kit.html" },
    @{ Folder = "kenney_city-kit-suburban_20"; Title = "City Kit - Suburban"; OutFile = "city-kit-suburban.html" },
    @{ Folder = "kenney_fantasy-town-kit_2.0"; Title = "Fantasy Town Kit"; OutFile = "fantasy-town-kit.html" },
    @{ Folder = "kenney_minigolf-kit"; Title = "Mini Golf Kit"; OutFile = "minigolf-kit.html" }
)

$assetRoot = "D:\asset"

foreach ($kit in $kits) {
    $glbDir = Join-Path $assetRoot "$($kit.Folder)\Models\GLB format"
    $glbFiles = Get-ChildItem -LiteralPath $glbDir -Filter "*.glb" | Sort-Object Name

    Write-Host "$($kit.Title): $($glbFiles.Count) models"

    $jsModels = @()
    foreach ($f in $glbFiles) {
        $name = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
        $relPath = "/$($kit.Folder)/Models/GLB format/$($f.Name)"
        $jsModels += @{ name = $name; file = $relPath }
    }

    $modelsJson = $jsModels | ConvertTo-Json -Compress

    # Read template (single-quoted to preserve backticks and $ in JS code)
    $html = @'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>__TITLE__ - 3D Catalog</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: 'Segoe UI', Arial, sans-serif; background: #0f0f1a; color: #e0e0e0; display: flex; height: 100vh; overflow: hidden; }
#sidebar { width: 320px; min-width: 320px; background: #16162a; display: flex; flex-direction: column; border-right: 1px solid #2a2a4a; }
#sidebar-header { padding: 20px; border-bottom: 1px solid #2a2a4a; }
#sidebar-header h1 { font-size: 18px; color: #fff; margin-bottom: 4px; }
#sidebar-header span { font-size: 13px; color: #8888aa; }
#search-box { margin: 12px 16px; padding: 8px 12px; background: #1e1e3a; border: 1px solid #2a2a4a; border-radius: 6px; color: #e0e0e0; font-size: 13px; outline: none; }
#search-box:focus { border-color: #5555cc; }
#model-list { flex: 1; overflow-y: auto; padding: 8px; }
#model-list::-webkit-scrollbar { width: 6px; }
#model-list::-webkit-scrollbar-track { background: transparent; }
#model-list::-webkit-scrollbar-thumb { background: #3a3a5a; border-radius: 3px; }
.model-item { display: flex; align-items: center; padding: 8px 12px; margin: 2px 0; border-radius: 6px; cursor: pointer; transition: background 0.15s; font-size: 13px; gap: 10px; }
.model-item:hover { background: #1e1e3a; }
.model-item.active { background: #2a2a5a; color: #fff; }
.model-item .num { color: #6666aa; font-size: 11px; min-width: 28px; text-align: right; }
.model-item .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#viewport { flex: 1; position: relative; }
#viewport canvas { display: block; }
#model-label { position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.7); padding: 8px 20px; border-radius: 8px; font-size: 14px; pointer-events: none; backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,0.1); }
#model-label .num { color: #8888cc; margin-right: 8px; }
.loading { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #8888aa; font-size: 14px; }
@media (max-width: 768px) {
    #sidebar { width: 100%; min-width: unset; max-height: 40vh; border-right: none; border-bottom: 1px solid #2a2a4a; }
    body { flex-direction: column; }
}
</style>
</head>
<body>
<div id="sidebar">
    <div id="sidebar-header">
        <h1>__TITLE__</h1>
        <span id="model-count">__COUNT__ models</span>
    </div>
    <input id="search-box" type="text" placeholder="Search models...">
    <div id="model-list"></div>
</div>
<div id="viewport">
    <div class="loading">Select a model to view</div>
    <div id="model-label"></div>
</div>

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

const MODELS = __MODELS__;

let currentIndex = -1;
let scene, camera, renderer, controls, loader;
let currentModelGroup = null;
let animationId = null;

const viewport = document.getElementById('viewport');
const modelList = document.getElementById('model-list');
const searchBox = document.getElementById('search-box');
const modelLabel = document.getElementById('model-label');

function init() {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);

    camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 2, 5);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    viewport.insertBefore(renderer.domElement, viewport.firstChild);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 3;
    controls.minDistance = 1;
    controls.maxDistance = 20;
    controls.target.set(0, 0, 0);

    loader = new GLTFLoader();

    const ambient = new THREE.AmbientLight(0x404060, 0.6);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x8888ff, 0x444422, 0.8);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(5, 8, 6);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xffaa88, 0.6);
    fill.position.set(-4, 2, -3);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0x88aaff, 0.4);
    rim.position.set(-2, 1, -5);
    scene.add(rim);

    const grid = new THREE.GridHelper(10, 20, 0x4444aa, 0x3333aa);
    grid.position.y = -1;
    scene.add(grid);

    MODELS.forEach((m, i) => {
        const div = document.createElement('div');
        div.className = 'model-item';
        div.dataset.index = i;
        div.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="name">' + m.name + '</span>';
        div.addEventListener('click', () => loadModel(i));
        modelList.appendChild(div);
    });

    searchBox.addEventListener('input', () => {
        const q = searchBox.value.toLowerCase();
        document.querySelectorAll('.model-item').forEach(el => {
            const name = el.querySelector('.name').textContent.toLowerCase();
            el.style.display = name.includes(q) ? 'flex' : 'none';
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = Math.min(currentIndex + 1, MODELS.length - 1);
            if (next !== currentIndex) loadModel(next);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = Math.max(currentIndex - 1, 0);
            if (prev !== currentIndex) loadModel(prev);
        }
    });

    window.addEventListener('resize', onResize);

    animate();
}

function animate() {
    animationId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

function onResize() {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
}

function loadModel(index) {
    if (index === currentIndex && currentModelGroup) return;
    currentIndex = index;

    document.querySelectorAll('.model-item').forEach(el => el.classList.remove('active'));
    const item = document.querySelector(`.model-item[data-index="${index}"]`);
    if (item) {
        item.classList.add('active');
        item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    const model = MODELS[index];
    modelLabel.innerHTML = '<span class="num">#' + (index + 1) + '</span>' + model.name;

    if (currentModelGroup) {
        scene.remove(currentModelGroup);
        currentModelGroup = null;
    }

    controls.autoRotate = false;

    loader.load(
        model.file,
        (gltf) => {
            const group = gltf.scene;

            const box = new THREE.Box3().setFromObject(group);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);

            group.position.sub(center);

            const targetSize = 2.5;
            if (maxDim > 0.01) {
                const scale = targetSize / maxDim;
                group.scale.setScalar(scale);
            }

            group.traverse((node) => {
                if (node.isMesh) {
                    node.castShadow = true;
                    node.receiveShadow = true;
                }
            });

            currentModelGroup = group;
            scene.add(group);

            controls.target.set(0, 0, 0);
            camera.position.set(0, 1.5, 4);
            controls.update();

            setTimeout(() => { controls.autoRotate = true; }, 500);
        },
        undefined,
        (err) => {
            console.error('Failed to load:', model.file, err);
            modelLabel.textContent = 'Error loading ' + model.name;
            setTimeout(() => { controls.autoRotate = true; }, 500);
        }
    );
}

init();
if (MODELS.length > 0) {
    setTimeout(() => loadModel(0), 100);
}
</script>
</body>
</html>
'@

    $html = $html.Replace('__TITLE__', $kit.Title)
    $html = $html.Replace('__COUNT__', $glbFiles.Count.ToString())
    $html = $html.Replace('__MODELS__', $modelsJson)

    $outPath = Join-Path "D:\mygame" $kit.OutFile
    $html | Out-File -FilePath $outPath -Encoding utf8
    Write-Host "  -> $outPath"
}
