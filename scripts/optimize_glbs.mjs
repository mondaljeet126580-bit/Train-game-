/**
 * Safe pivot-preserving glTF optimizer wrapper around @gltf-transform/cli.
 * Explicitly sets --flatten false --join false so animated mechanical pivots
 * (Wheel_*, Panto_*, Lever_*, Door_*, Blade_*, Fan_*) remain intact.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArg(name, fallback) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const inDir = path.resolve(parseArg('--in', 'build/raw_glb'));
const outDir = path.resolve(parseArg('--out', 'public/assets/models'));
const source = parseArg('--source', 'blender-4.2');

if (!fs.existsSync(inDir)) {
  console.error(`Input directory does not exist: ${inDir}`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(inDir).filter((f) => f.endsWith('.glb')).sort();
const cliBin = path.resolve('node_modules/.bin/gltf-transform');
const assets = [];

for (const file of files) {
  const src = path.join(inDir, file);
  const dst = path.join(outDir, file);
  const texSize = file.includes('lod1') || file.includes('lod2') ? '512' : '1024';

  const args = [
    'optimize',
    src,
    dst,
    '--flatten', 'false',
    '--join', 'false',
    '--palette', 'false',
    '--simplify', 'false',
    '--texture-size', texSize,
    '--texture-compress', 'webp',
    '--compress', 'meshopt',
  ];

  execFileSync(cliBin, args, { stdio: 'inherit' });
  assets.push({ file, bytes: fs.statSync(dst).size });
}

fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify({ source, generatedAt: new Date().toISOString(), assets }, null, 2),
);
console.log(`[optimize_glbs] Optimized ${files.length} GLBs safely with Meshopt -> ${outDir}`);
