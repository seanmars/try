import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { CHROME } from '../tests/run.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const bundle = await build({
  stdin: { contents: `export * from 'three'; export { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';`, resolveDir: dir },
  bundle: true, format: 'iife', globalName: 'THREE', write: false,
});
const model = ['src/01-core.js', 'models/textured-builder.js', 'models/hero.js'].map(read).join('\n');

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const base64 = await page.evaluate(`(async () => {
    ${model}
    const glb = await new T.GLTFExporter().parseAsync(buildHero(), { binary: true, trs: true });
    return new Uint8Array(glb).toBase64();
  })()`);
  const glb = Buffer.from(base64, 'base64'), out = path.join(dir, 'assets', 'hero.glb');
  fs.writeFileSync(out, glb);
  console.log('exported', out, `${(glb.length / 1024).toFixed(1)} KB`);
} finally {
  await browser.close();
}
