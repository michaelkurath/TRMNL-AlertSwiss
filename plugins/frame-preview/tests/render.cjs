const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const { chromium } = require('playwright-core');
const { renderData, fresh, area, alert, root } = require('./map.test.cjs');

async function check() {
  const engine = new Liquid();
  const map = fs.readFileSync(path.join(root, 'src/shared.liquid'), 'utf8');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BINARY || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const layouts = ['full', 'half_horizontal', 'half_vertical', 'quadrant'];
  const cases = [
    ['Frame wide', 2560, 1440, true], ['Frame tall', 1440, 2560, true],
    ['X', 1872, 1404, false], ['OG', 800, 480, false]
  ];
  const zrh = area('ZH', 47.39, 8.77);
  const dense = { ...fresh, alerts: Array.from({ length: 7 }, (_, i) => alert(
    'Warning ' + (i + 1) + ': A very long title with several details across the affected region',
    i === 0 ? 'severe' : 'moderate',
    { areas: [zrh], instructions: [{ text: 'This is the fictional example instruction to display first.' }] })) };
  const scenarios = [
    ['demo', {}, { preview_mode: 'demo' }, 'DEMO'],
    ['dense', dense, {}, 'MIRRORED DATA'],
    ['valid-empty', { ...fresh, alerts: [] }, {}, 'No matching notices'],
    ['undated-empty', { alerts: [] }, {}, 'Current status unknown'],
    ['missing', {}, {}, 'Data unavailable'],
    ['stale', { ...dense, checked_at: '2026-12-05T12:00:00Z' }, {}, 'Snapshot too old']
  ];
  let count = 0;
  try {
    for (const [device, fullWidth, fullHeight, useMap] of cases) for (const layout of layouts) {
      const width = layout === 'half_vertical' || layout === 'quadrant' ? fullWidth / 2 : fullWidth;
      const height = layout === 'half_horizontal' || layout === 'quadrant' ? fullHeight / 2 : fullHeight;
      const template = map + fs.readFileSync(path.join(root, 'src', layout + '.liquid'), 'utf8');
      for (const [name, payload, fields, status] of scenarios) {
        const custom_fields_values = { display_style: 'auto', preview_mode: 'live', ...fields };
        const data = renderData(payload, custom_fields_values);
        const content = await engine.parseAndRender(template, { data, trmnl: { plugin_settings: { custom_fields_values } } });
        await page.setViewportSize({ width, height });
        await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}.screen{position:relative;width:100vw;height:100vh}</style><main class="screen' +
          (useMap ? ' screen--frame' : '') + '">' + content + '</main>');
        const label = [device, layout, name].join(' / ');
        assert.equal(await page.locator('.as-frame:visible').count(), Number(useMap), label);
        assert.equal(await page.locator('.as-classic:has(.layout:visible)').count(), Number(!useMap), label);
        if (useMap) {
          const visibleText = await page.locator('.as-frame').innerText();
          assert.ok(visibleText.includes(status), label);
          assert.equal(await page.locator('.as-marker-dot').count(), name === 'dense' ? 5 : name === 'demo' ? 4 : 0, label);
          const clipped = await page.locator('.as-list').evaluate(el => el.scrollHeight - el.clientHeight);
          assert.ok(clipped <= 2, label + ' list clips ' + clipped + 'px');
          const viewport = await page.locator('.as-map svg').boundingBox();
          assert.ok(viewport.width > 0 && viewport.height > 0, label);
          if (process.env.PREVIEW_PNG && device === 'Frame wide' && layout === 'full' && name === 'demo') {
            await page.screenshot({ path: process.env.PREVIEW_PNG, scale: 'css' });
          }
        } else if (name !== 'dense') {
          assert.ok((await page.locator('.as-classic .layout').innerText()).concat(
            await page.locator('.as-classic .title_bar').innerText()).includes(status), label);
        }
        count++;
      }
    }
    console.log(count + ' Chromium render checks passed');
  } finally { await browser.close(); }
}
check().catch(err => { console.error(err); process.exitCode = 1; });
