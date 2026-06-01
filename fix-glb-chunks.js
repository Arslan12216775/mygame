const fs = require('fs');
const path = require('path');

const MAGIC = 0x46546C67;
const JSON_TYPE = 0x4E4F534A;
const BIN_TYPE = 0x004E4942;

function align4(n) { return (n + 3) & ~3; }

const KITS = [
  { name: 'kenney_car-kit', dir: 'D:\\asset\\kenney_car-kit\\Models\\GLB format' },
  { name: 'kenney_city-kit-suburban_20', dir: 'D:\\asset\\kenney_city-kit-suburban_20\\Models\\GLB format' },
  { name: 'kenney_fantasy-town-kit_2.0', dir: 'D:\\asset\\kenney_fantasy-town-kit_2.0\\Models\\GLB format' },
  { name: 'kenney_minigolf-kit', dir: 'D:\\asset\\kenney_minigolf-kit\\Models\\GLB format' },
];

function needsFix(data) {
  // Check three.js simulation AND JSON validity
  const headerTotal = data.readUInt32LE(8);
  const ccl = headerTotal - 12;
  let ci = 0;
  let jsonFound = false, binFound = false;
  while (ci < ccl) {
    if (ci + 8 > ccl) break;
    const cl = data.readUInt32LE(12 + ci);
    ci += 4;
    const ct = data.readUInt32LE(12 + ci);
    ci += 4;
    if (ct === JSON_TYPE) {
      jsonFound = true;
    } else if (ct === BIN_TYPE) {
      binFound = true;
    } else {
      break;
    }
    if (ci + cl > ccl) break;
    ci += cl;
  }
  if (!jsonFound || !binFound) return true;

  // Verify JSON is parseable (check RAW data, NOT cleaned)
  let pos = 12;
  const jsonChunkLen = data.readUInt32LE(pos);
  const rawJsonStr = data.toString('utf8', pos + 8, pos + 8 + jsonChunkLen);
  try {
    JSON.parse(rawJsonStr);
    return false; // file is OK
  } catch (e) {
    return true; // needs re-padding with spaces
  }
}

function fixFile(filePath) {
  const data = fs.readFileSync(filePath);
  const version = data.readUInt32LE(4);

  // Read chunks using spec-compliant structure
  let pos = 12;

  // JSON chunk
  const jsonFieldLen = data.readUInt32LE(pos); // might be padded or unpadded
  const jsonType = data.readUInt32LE(pos + 4);
  if (jsonType !== JSON_TYPE) return;

  // Extract clean JSON (strip trailing nulls from previous bad fix)
  const jsonRaw = data.slice(pos + 8, pos + 8 + jsonFieldLen);
  let jsonStr = jsonRaw.toString('utf8').replace(/\x00+$/, '');
  // If JSON ends with valid content, parse and re-stringify to get clean version
  let jsonClean;
  try {
    jsonClean = JSON.stringify(JSON.parse(jsonStr));
  } catch (e) {
    console.error(`  SKIP ${path.basename(filePath)}: invalid JSON: ${e.message}`);
    return;
  }

  // JSON needs trailing spaces to align to 4 bytes
  const jsonRawLen = jsonClean.length;
  const jsonPad  = align4(jsonRawLen);
  const newJsonFull = Buffer.alloc(jsonPad, 0x20); // spaces
  Buffer.from(jsonClean, 'utf8').copy(newJsonFull);

  // BIN chunk
  pos += 8 + align4(jsonFieldLen); // skip using aligned offset
  if (pos + 8 > data.length) return;
  const binFieldLen = data.readUInt32LE(pos);
  const binType = data.readUInt32LE(pos + 4);
  if (binType !== BIN_TYPE) return;

  const binUnpaddedLen = binFieldLen;
  const binPad  = align4(binUnpaddedLen);
  const binData = data.slice(pos + 8, pos + 8 + binUnpaddedLen);
  const newBinData = Buffer.alloc(binPad, 0);
  binData.copy(newBinData);

  // Assemble
  const totalLen = 12 + 8 + jsonPad + 8 + binPad;
  const glb = Buffer.alloc(totalLen);

  glb.writeUInt32LE(MAGIC, 0);
  glb.writeUInt32LE(version, 4);
  glb.writeUInt32LE(totalLen, 8);

  let p = 12;
  glb.writeUInt32LE(jsonPad, p);
  glb.writeUInt32LE(JSON_TYPE, p + 4);
  newJsonFull.copy(glb, p + 8);
  p += 8 + jsonPad;

  glb.writeUInt32LE(binPad, p);
  glb.writeUInt32LE(BIN_TYPE, p + 4);
  newBinData.copy(glb, p + 8);

  fs.writeFileSync(filePath, glb);
  console.log(`  Fixed: ${path.basename(filePath)}`);
}

let totalFixed = 0;
for (const kit of KITS) {
  console.log(`\n=== ${kit.name} ===`);
  if (!fs.existsSync(kit.dir)) { console.log('  Directory not found'); continue; }
  const files = fs.readdirSync(kit.dir).filter(f => /\.glb$/i.test(f));
  let fixed = 0;
  for (const f of files) {
    const fp = path.join(kit.dir, f);
    const data = fs.readFileSync(fp);
    if (needsFix(data)) {
      fixFile(fp);
      fixed++;
      totalFixed++;
    }
  }
  console.log(`  Fixed ${fixed}/${files.length} files`);
}
console.log(`\nTotal fixed: ${totalFixed}/383`);
