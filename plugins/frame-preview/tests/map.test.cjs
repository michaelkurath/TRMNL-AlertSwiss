const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const now = new Date('2026-12-06T12:00:00Z').valueOf();
const ctx = vm.createContext({ Date: class extends Date { static now() { return now; } } });
vm.runInContext(fs.readFileSync(path.join(root, 'src', 'transform.js'), 'utf8'), ctx);

function renderData(payload, fields = {}) {
  return JSON.parse(JSON.stringify(ctx.transform({
    merge_variables: { IDX_0: payload },
    trmnl: { plugin_settings: { custom_fields_values: { preview_mode: 'live', ...fields } } }
  }).data));
}
const fresh = { checked_at: '2026-12-06T11:30:00Z' };
const area = (region, lat, lon) => ({
  description: { description: region + ' demo area' }, regions: [{ region }],
  circles: [{ centerPosition: [lat, lon], radius: 1 }]
});
const alert = (title, severity, fields = {}) => ({ title: { title }, severity, ...fields });

test('empty, missing, malformed, stale and undated responses are distinct', () => {
  const stale = renderData({ checked_at: '2026-12-06T09:29:00Z', alerts: [alert('Old', 'severe')] });
  assert.equal(renderData({ ...fresh, alerts: [] }).feedState, 'fresh');
  assert.equal(renderData({ alerts: [] }).feedState, 'unverified');
  assert.equal(renderData({ ...fresh }).feedState, 'missing');
  assert.equal(renderData({ ...fresh, alerts: [null] }).feedState, 'missing');
  assert.equal(renderData({ ...fresh, alerts: [{}] }).feedState, 'missing');
  assert.equal(renderData({ checked_at: '2026-12-06T12:06:00Z', alerts: [] }).feedState, 'unverified');
  assert.equal(stale.feedState, 'stale');
  assert.equal(stale.available, false);
  assert.equal(stale.alerts.length, 0);
  assert.deepEqual(stale.cantonSeverity, {});
});
test('nationwide notices pass the filter; severity wins over feed order', () => {
  const zrh = area('ZH', 47.39, 8.77);
  const berne = area('BE', 46.95, 7.45);
  const payload = { ...fresh, alerts: [
    alert('Information', 'minor', { areas: [zrh] }),
    alert('Wrong canton', 'extreme', { areas: [berne] }),
    alert('Local severe', 'severe', { areas: [berne, zrh] }),
    alert('National severe', 'severe', { nationWide: true }),
    alert('Technical test', 'extreme', { technicalTestAlert: true, nationWide: true }),
    alert('Public test', 'extreme', { testAlert: true, areas: [zrh] })
  ] };
  const filtered = renderData(payload, { cantons: ' zh ', limit: 2 });
  assert.deepEqual(filtered.alerts.map(a => a.title), ['National severe', 'Local severe']);
  assert.equal(filtered.alerts[0].marker, undefined);
  assert.equal(filtered.alerts[1].shapes.length, 1);
  assert.equal(filtered.alerts[1].region, 'ZH: ZH demo area');
  assert.deepEqual(filtered.cantonSeverity, { ZH: 'alert' });
  assert.equal(filtered.nationwideCount, 1);
  assert.equal(filtered.hidden, 2);
  assert.equal(renderData(payload, { cantons: 'CH' }).alerts.at(-1).title, 'Public test');
});
test('nearby notices get separated markers with actual leader anchors', () => {
  const nearby = area('ZH', 47.39, 8.77);
  const data = renderData({ ...fresh, alerts: Array.from({ length: 5 }, (_, i) =>
    alert('Zone ' + i, 'minor', { areas: [nearby] })) });
  const markers = data.alerts.map(a => a.marker);
  assert.equal(markers.length, 5);
  for (const [i, m] of markers.entries()) {
    assert.equal(m.x, markers[0].x);
    assert.equal(m.y, markers[0].y);
    for (const old of markers.slice(0, i)) assert.ok(Math.hypot(m.mx - old.mx, m.my - old.my) >= 31);
  }
});
test('polygon exclusions remain in the path and invalid geometry has no marker', () => {
  const a = {
    ...area('VS', 46.23, 7.36),
    circles: [{ centerPosition: [90, 7.36], radius: 1 }, { centerPosition: [46.23, 7.36], radius: 0 }],
    polygons: [{ coordinates: [[46.2, 7.3], [46.3, 7.4], [46.2, 7.5]],
      excludes: [{ coordinates: [[46.22, 7.37], [46.24, 7.4], [46.22, 7.43]] }] }]
  };
  const data = renderData({ ...fresh, alerts: [
    alert('Polygon', 'minor', { areas: [a] }), alert('Regional only', 'minor', { areas: [{ ...a, polygons: [] }] })
  ] });
  assert.equal(data.alerts[0].shapes.length, 1);
  assert.equal((data.alerts[0].shapes[0].path.match(/M/g) || []).length, 2);
  assert.equal(data.alerts[1].marker, undefined);
  assert.equal(data.cantonSeverity.VS, 'information');
});
test('demo scenarios never use the live payload', () => {
  for (const [preview_mode, state, count] of [['demo','demo',5], ['empty','demo',0], ['unavailable','missing',0]]) {
    const d = renderData({ ...fresh, alerts: [alert('Live only', 'severe')] }, { preview_mode });
    assert.equal(d.demo, true);
    assert.equal(d.feedState, state);
    assert.equal(d.alerts.length, count);
    assert.ok(d.alerts.every(a => a.title !== 'Live only'));
  }
});

module.exports = { renderData, fresh, area, alert, root };
