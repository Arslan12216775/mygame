const fs = require('fs');
const path = require('path');

const ASSET_DIR = 'D:\\asset';
const KITS = [
  { key: 'car', folder: 'kenney_car-kit', title: 'Car Kit' },
  { key: 'city', folder: 'kenney_city-kit-suburban_20', title: 'City Kit - Suburban' },
  { key: 'fantasy', folder: 'kenney_fantasy-town-kit_2.0', title: 'Fantasy Town Kit' },
  { key: 'minigolf', folder: 'kenney_minigolf-kit', title: 'Mini Golf Kit' },
];

function lookup(packKey, modelNum) {
  const kit = KITS.find(k => packKey.startsWith(k.key));
  if (!kit) return { error: `Unknown pack "${packKey}". Available: car, city, fantasy, minigolf` };

  const glbDir = path.join(ASSET_DIR, kit.folder, 'Models', 'GLB format');
  if (!fs.existsSync(glbDir)) return { error: `Directory not found: ${glbDir}` };

  const files = fs.readdirSync(glbDir).filter(f => f.endsWith('.glb')).sort();
  const idx = modelNum - 1;
  if (idx < 0 || idx >= files.length) return { error: `Model #${modelNum} out of range. ${kit.title} has ${files.length} models (1-${files.length})` };

  const fileName = files[idx];
  const name = path.basename(fileName, '.glb');
  const relPath = `/${kit.folder}/Models/GLB format/${fileName}`;

  return {
    pack: kit.title,
    number: modelNum,
    name,
    file: fileName,
    path: relPath,
    fullPath: path.join(glbDir, fileName),
    total: files.length,
    url: `http://localhost:3000${relPath}`,
  };
}

// CLI usage: node lookup.js <pack> <number>
const args = process.argv.slice(2);
if (args.length >= 2) {
  const result = lookup(args[0], parseInt(args[1]));
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log('Usage: node lookup.js <pack> <number>');
  console.log('  pack: car, city, fantasy, minigolf');
  console.log('  number: model number (1-based)');
}
