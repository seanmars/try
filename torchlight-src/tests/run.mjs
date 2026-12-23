import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url';
export const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export async function open(file, { w = 1920, h = 1080, query = '', dsf = 1 } = {}) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--autoplay-policy=user-gesture-required', `--window-size=${w},${h}`], defaultViewport: { width: w, height: h, deviceScaleFactor: dsf } });
  const p = await b.newPage(), errs = []; p.on('console', m => { if (['error', 'warn', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text().slice(0, 1500)); }); p.on('pageerror', e => errs.push('PAGEERROR ' + (e.stack || e))); p.on('requestfailed', r => errs.push('REQ ' + r.url()));
  await p.goto(pathToFileURL(file).href + query); await p.waitForFunction(() => window.__game); return { b, p, errs };
}
