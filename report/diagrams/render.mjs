import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = dirname(fileURLToPath(import.meta.url)) + '/';
const browser = await chromium.launch({ headless: false, args: ['--headless=new'] });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1400, height: 900 } });
for (const name of ['architecture', 'er', 'j2-sequence']) {
  const src = readFileSync(dir + name + '.mmd', 'utf8');
  await page.setContent(`<html><body style="margin:0;background:#fff"><pre class="mermaid">${src.replace(/</g,'&lt;')}</pre>
  <script type="module">import m from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  m.initialize({startOnLoad:false,theme:'neutral',fontFamily:'Georgia'});await m.run();document.body.dataset.done=1;</script></body></html>`);
  await page.waitForSelector('body[data-done]', { timeout: 30000 });
  await page.locator('svg').first().screenshot({ path: dir + name + '.png' });
  console.log('rendered', name);
}
await browser.close();
