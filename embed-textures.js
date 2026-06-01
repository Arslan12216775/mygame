const fs = require('fs');
const path = require('path');

const KITS = [
  { name: 'kenney_car-kit', dir: 'D:\\asset\\kenney_car-kit\\Models\\GLB format' },
  { name: 'kenney_city-kit-suburban_20', dir: 'D:\\asset\\kenney_city-kit-suburban_20\\Models\\GLB format' },
  { name: 'kenney_fantasy-town-kit_2.0', dir: 'D:\\asset\\kenney_fantasy-town-kit_2.0\\Models\\GLB format' },
  { name: 'kenney_minigolf-kit', dir: 'D:\\asset\\kenney_minigolf-kit\\Models\\GLB format' },
];

const MAGIC = 0x46546C67;
const JSON_TYPE = 0x4E4F534A;
const BIN_TYPE = 0x004E4942;

function align4(n) {
  return (n + 3) & ~3;
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

function processGLB(filePath) {
  const data = fs.readFileSync(filePath);
  if (data.length < 12) throw new Error('File too small for GLB header');

  // --- Header ---
  const magic = data.readUInt32LE(0);
  if (magic !== MAGIC) throw new Error(`Invalid GLB magic: 0x${magic.toString(16)}`);
  const version = data.readUInt32LE(4);

  // --- JSON chunk ---
  let pos = 12;
  const jsonLen = data.readUInt32LE(pos);
  const jsonType = data.readUInt32LE(pos + 4);
  if (jsonType !== JSON_TYPE) throw new Error('Missing JSON chunk');
  const jsonStr = data.toString('utf8', pos + 8, pos + 8 + jsonLen);
  pos += 8 + align4(jsonLen);

  // --- BIN chunk ---
  const binLen = data.readUInt32LE(pos);
  const binType = data.readUInt32LE(pos + 4);
  if (binType !== BIN_TYPE) throw new Error('Missing BIN chunk');
  const binData = data.slice(pos + 8, pos + 8 + binLen);

  // --- Parse JSON ---
  const root = JSON.parse(jsonStr);
  if (!root.images) {
    console.log('  No images array');
    return;
  }

  const targets = root.images
    .map((img, i) => ({ img, idx: i }))
    .filter(e => e.img.uri && /\.png$/i.test(e.img.uri));

  if (targets.length === 0) {
    console.log('  No external PNG images');
    return;
  }

  // --- Read PNG files ---
  const baseDir = path.dirname(filePath);
  const textures = [];
  let totalPadded = 0;

  for (const { img, idx } of targets) {
    const pngPath = path.resolve(baseDir, img.uri);
    if (!fs.existsSync(pngPath)) {
      console.error(`  SKIP img[${idx}] — file not found: ${img.uri}`);
      continue;
    }
    const raw = fs.readFileSync(pngPath);
    const padded = Buffer.alloc(align4(raw.length), 0);
    raw.copy(padded);
    textures.push({ idx, rawLen: raw.length, padded, oldUri: img.uri });
    totalPadded += padded.length;
  }

  if (textures.length === 0) {
    console.log('  No textures could be embedded');
    return;
  }

  // --- Embed textures by extending the existing buffer ---
  const oldBufSize = root.buffers[0].byteLength;
  const newBufSize = oldBufSize + totalPadded;

  root.buffers[0].byteLength = newBufSize;

  if (!root.bufferViews) root.bufferViews = [];
  let texOff = oldBufSize;
  for (const tex of textures) {
    root.bufferViews.push({
      buffer: 0,
      byteOffset: texOff,
      byteLength: tex.rawLen,
    });
    tex.bvIdx = root.bufferViews.length - 1;
    texOff += tex.padded.length;
  }

  // Update images: replace external URI with embedded bufferView
  for (const tex of textures) {
    const img = root.images[tex.idx];
    delete img.uri;
    img.mimeType = 'image/png';
    img.bufferView = tex.bvIdx;
  }

  // --- Re-serialize JSON (padded to 4 bytes) ---
  const newJsonRaw = Buffer.from(JSON.stringify(root), 'utf8');
  const newJsonPaddedLen = align4(newJsonRaw.length);
  const newJsonFull = Buffer.alloc(newJsonPaddedLen, 0x20); // pad with SPACES (valid JSON whitespace)
  newJsonRaw.copy(newJsonFull);

  // --- Build new BIN chunk data ---
  const newBinRawLen = newBufSize;
  const newBinPaddedLen = align4(newBufSize);
  const newBinData = Buffer.alloc(newBinPaddedLen, 0);
  binData.copy(newBinData);
  texOff = oldBufSize;
  for (const tex of textures) {
    tex.padded.copy(newBinData, texOff);
    texOff += tex.padded.length;
  }

  // --- Assemble final GLB ---
  const headerSize = 12;
  const jsonChunkFull = 8 + newJsonPaddedLen;
  const binChunkFull = 8 + newBinPaddedLen;
  const newTotalLen = headerSize + jsonChunkFull + binChunkFull;

  const glb = Buffer.alloc(newTotalLen);

  glb.writeUInt32LE(MAGIC, 0);
  glb.writeUInt32LE(version, 4);
  glb.writeUInt32LE(newTotalLen, 8);

  pos = 12;
  glb.writeUInt32LE(newJsonPaddedLen, pos); // NB: padded length — three.js GLTFLoader doesn't skip chunk padding
  glb.writeUInt32LE(JSON_TYPE, pos + 4);
  newJsonFull.copy(glb, pos + 8);
  pos += 8 + newJsonPaddedLen;

  glb.writeUInt32LE(newBinPaddedLen, pos);
  glb.writeUInt32LE(BIN_TYPE, pos + 4);
  newBinData.copy(glb, pos + 8);

  // --- Write back ---
  const oldSize = fs.statSync(filePath).size;
  fs.writeFileSync(filePath, glb);
  console.log(`  Embedded ${textures.length} texture(s): ${formatBytes(oldBufSize)} → ${formatBytes(newBufSize)} (file ${formatBytes(oldSize)} → ${formatBytes(newTotalLen)})`);
  for (const tex of textures) {
    console.log(`    [${tex.idx}] ${tex.oldUri} → bufferView ${tex.bvIdx} (${formatBytes(tex.rawLen)})`);
  }
}

// --- Main ---
for (const kit of KITS) {
  console.log(`\n=== ${kit.name} ===`);
  if (!fs.existsSync(kit.dir)) {
    console.log(`  Directory not found: ${kit.dir}`);
    continue;
  }
  const files = fs.readdirSync(kit.dir).filter(f => /\.glb$/i.test(f));
  if (files.length === 0) {
    console.log(`  No .glb files`);
    continue;
  }
  for (const f of files) {
    const fp = path.join(kit.dir, f);
    console.log(`\n${f}`);
    try {
      processGLB(fp);
    } catch (err) {
      console.error(`  ERROR: ${err.message}`);
    }
  }
}
