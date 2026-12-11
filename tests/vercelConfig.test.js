import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('vercel.json configures static hosting with camera permissions and MediaPipe MIME types', async () => {
  const cfg = JSON.parse(await fs.readFile('vercel.json', 'utf8'));
  assert.equal(cfg.framework, null);
  assert.equal(cfg.cleanUrls, false);
  assert.ok(Array.isArray(cfg.headers) && cfg.headers.length >= 4);

  const flatHeaders = cfg.headers.flatMap((rule) =>
    rule.headers.map((h) => ({ source: rule.source, key: h.key.toLowerCase(), value: h.value }))
  );

  assert.ok(
    flatHeaders.some((h) => h.key === 'permissions-policy' && /camera=\(self\)/.test(h.value)),
    'must allow webcam via Permissions-Policy: camera=(self)'
  );
  assert.ok(
    flatHeaders.some((h) => h.source.includes('.wasm') && h.key === 'content-type' && h.value === 'application/wasm'),
    'must serve .wasm as application/wasm'
  );
  assert.ok(
    flatHeaders.some((h) => h.source.includes('.task') && h.key === 'content-type' && h.value === 'application/octet-stream'),
    'must serve .task as application/octet-stream'
  );
  assert.ok(
    flatHeaders.some((h) => h.source.includes('.mjs') && h.key === 'content-type' && /javascript/.test(h.value)),
    'must serve .mjs as JavaScript'
  );
});
