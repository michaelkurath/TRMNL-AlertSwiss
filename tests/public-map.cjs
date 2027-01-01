const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const now = new Date('2026-12-06T12:00:00Z').valueOf();
const ctx = vm.createContext({ Date: class extends Date { static now() { return now; } } });
vm.runInContext(read('src/transform.js'), ctx);
const checked_at = '2026-12-06T11:30:00Z';
const zone = (region, lat, lon) => ({
  regions: [{ region }], circles: [{ centerPosition: [lat, lon], radius: 2 }]
});
const zh = zone('ZH', 47.39, 8.77), be = zone('BE', 46.95, 7.45);
const notice = (title, severity, fields = {}) => ({ title: { title }, severity, ...fields });
const live = { checked_at, alerts: [
  ...Array.from({ length: 6 }, (_, i) => notice('Notice ' + (i + 1), 'minor', { areas: [zh] })),
  notice('Regional priority', 'severe', { areas: [be, zh] }),
  notice('Nationwide priority', 'severe', { nationWide: true }),
  notice('Ignore this technical test', 'extreme', { technicalTestAlert: true }),
  notice('Label this public test', 'extreme', { testAlert: true, areas: [zh] })
] };
const compact = { checked_at, alerts: [notice('Label this public test', 'minor', { testAlert: true, areas: [zh] })] };
const state = (payload, fields = {}) => JSON.parse(JSON.stringify(ctx.transform({
  merge_variables: { IDX_0: payload },
  trmnl: { plugin_settings: { custom_fields_values: fields } }
}).data));

function logic() {
  const result = state(live, { cantons: 'ZH', limit: 10, preview_mode: 'demo' });
  assert.equal(result.classicAlerts.length, 9);
  assert.equal(result.alerts.length, 5);
  assert.equal(result.hidden, 4);
  assert.deepEqual(result.alerts.slice(0, 2).map(a => a.title), ['Nationwide priority', 'Regional priority']);
  assert.deepEqual(result.cantonSeverity, { ZH: 'alert' });
  assert.equal(result.alerts[0].marker, undefined);
  assert.equal(result.alerts[1].shapes.length, 1);
  assert.equal(result.classicAlerts.at(-1).isTest, true);
  assert.deepEqual(state(compact).cantonSeverity, {});
  assert.equal(state(compact).alerts[0].marker, undefined);
  assert.equal(state({ alerts: [] }).feedState, 'unverified');
  assert.equal(state({ checked_at, alerts: [] }).feedState, 'fresh');
  assert.equal(state({ checked_at, alerts: [] }).snapshotCheckedAt, '2026-12-06 11:30 UTC');
  for (const checked_at of ['bad', '2026', '2026-11-31T12:00:00Z', '2026-12-06T11:30:00', '2026-12-06T12:06:00Z', 1796556600000, null]) {
    const result = state({ checked_at, alerts: [] });
    assert.equal(result.feedState, 'unverified');
    assert.equal(result.snapshotCheckedAt, '');
  }
  assert.equal(state({ checked_at: '2026-12-06T09:30:00Z', alerts: [] }).feedState, 'fresh');
  const stale = state({ checked_at: '2026-12-06T09:29:59Z', alerts: [] });
  assert.equal(stale.feedState, 'stale');
  assert.equal(stale.available, false);
  assert.equal(stale.snapshotCheckedAt, '2026-12-06 09:29 UTC');
  assert.deepEqual(stale.alerts, []);
  assert.deepEqual(stale.cantonSeverity, {});
  assert.equal(state({ checked_at: '2026-12-06T11:30:00.000Z', alerts: [] }).feedState, 'fresh');
  assert.equal(state({ alerts: [null] }).feedState, 'missing');
  assert.equal(state({}).feedState, 'missing');
  assert.equal(state({ ...live, checked_at: '2026-12-05T11:30:00Z' }).classicAlerts.length, 0);
  assert.ok(!read('src/settings.yml').includes('preview_mode'));
  assert.equal(state(JSON.parse(read('data/alerts.json'))).available, true);
  console.log('Public transform regressions passed');
}

async function render() {
  const { Liquid } = require('liquidjs');
  const { chromium } = require('playwright-core');
  const engine = new Liquid();
  const css = process.env.TRMNL_CSS ? fs.readFileSync(process.env.TRMNL_CSS, 'utf8') : '';
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BINARY || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><meta charset="utf-8"><style>' + css +
    '\nbody{margin:0}.screen{width:100vw;height:100vh}.view{position:relative;width:100%;height:100%}</style><main></main>');
  const layouts = ['full', 'half_horizontal', 'half_vertical', 'quadrant'];
  const devices = [['frame', 2560, 1440], ['frame', 1440, 2560], ['v2', 1872, 1404], ['og', 800, 480]];
  const scenarios = [
    [live, 'MIRRORED DATA', 4],
    [compact, 'Test message', 0],
    [{ checked_at, alerts: [] }, 'No matching notices', 0],
    [{ alerts: [] }, 'Current status unknown', 0],
    [{ checked_at: 'not a timestamp', alerts: [] }, 'Current status unknown', 0],
    [{ checked_at: '2026-12-06T09:29:59Z', alerts: [] }, 'Snapshot too old', 0],
    [{}, 'Data unavailable', 0],
    [{ ...live, checked_at: '2026-12-05T11:30:00Z' }, 'Snapshot too old', 0],
    [{ alerts: [{ title: 'Previously cached notice', region: 'VS', description: '', instructions: [] }], limit: 5, showAll: true, cantons: ['CH'] }, 'Previously cached notice', 0, true],
    [{ alerts: [], limit: 5, showAll: true, cantons: ['CH'] }, 'Current status unknown', 0, true]
  ];
  let checks = 0;
  try {
    for (const [profile, w, h] of devices) for (const layout of layouts) {
      const width = ['half_vertical', 'quadrant'].includes(layout) ? w / 2 : w;
      const height = ['half_horizontal', 'quadrant'].includes(layout) ? h / 2 : h;
      await page.setViewportSize({ width, height });
      const tpl = read('src/shared.liquid') + read('src/' + layout + '.liquid');
      for (const display of profile !== 'og' ? ['auto', 'classic'] : ['auto']) for (const [payload, status, markers, legacy] of scenarios) {
        const fields = display === 'auto' ? { limit: 10 } : { limit: 10, display_style: display };
        const data = legacy ? payload : state(payload, fields);
        const rendered = await engine.parseAndRender(tpl, { data, trmnl: { plugin_settings: {
          instance_name: 'Alert.Swiss', custom_fields_values: fields
        } } });
        await page.locator('main').evaluate((main, { profile, layout, rendered }) => {
          main.className = 'screen screen--' + profile;
          main.innerHTML = '<div class="view view--' + layout + '">' + rendered + '</div>';
        }, { profile, layout, rendered });
        const map = profile !== 'og' && display === 'auto' && !legacy;
        const label = [profile, w, layout, display, status].join(' / ');
        assert.equal(await page.locator('.as-frame:visible').count(), Number(map), label);
        assert.equal(await page.locator('.as-classic .layout:visible').count(), Number(!map), label);
        if (map) {
          const clipped = await page.locator('.as-list').evaluate(el => el.scrollHeight - el.clientHeight);
          assert.ok(clipped <= 2, label + ' list clips ' + clipped + 'px');
          assert.equal(await page.locator('.as-marker-dot').count(), markers, label);
          if (payload === live) {
            const canton = page.locator('.as-canton.as-severity--alert').first();
            const fill = await canton.evaluate(el => getComputedStyle(el).fill);
            assert.ok(profile === 'v2' ? fill.includes('#as-x-alert') : fill === 'rgb(244, 112, 112)', label + ': ' + fill);
            if (profile === 'v2' && layout === 'full' && process.env.X_PREVIEW)
              await page.screenshot({path:process.env.X_PREVIEW});
          }
        }
        const visible = map ? page.locator('.as-frame') : page.locator('.as-classic .layout');
        const message = payload === live && !map ? 'Nationwide priority' : status;
        assert.ok((await visible.innerText()).includes(message), label);
        if (data.feedState === 'stale') {
          assert.ok(!(await visible.innerText()).includes('No matching notices'), label);
          assert.ok(!(await visible.innerText()).includes('Current status unknown'), label);
          assert.ok((await (map ? page.locator('.as-foot') : page.locator('.as-classic .title_bar')).innerText()).includes(data.snapshotCheckedAt), label);
        }
        if (data.feedState === 'fresh') {
          assert.ok((await (map ? page.locator('.as-foot') : page.locator('.as-classic .title_bar')).innerText()).includes(data.snapshotCheckedAt), label);
        }
        if (legacy) {
          assert.ok((await page.locator('.as-classic .title_bar').innerText()).includes('Freshness unverified'), label);
          assert.ok(!(await visible.innerText()).includes('Data unavailable'), label);
        }
        checks++;
      }
    }
  } finally { await browser.close(); }
  console.log(checks + ' public recipe browser renders passed');
}
logic();
if (process.argv.includes('--render')) render().catch(error => { console.error(error); process.exitCode = 1; });
