import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStaticServer } from '../scripts/serve.mjs';

test('serves static files with exact MIME types and blocks traversal', async () => {
  const server = createStaticServer(path.resolve('tests/fixtures/server'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const jsRes = await fetch(`http://127.0.0.1:${port}/sample.mjs`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type'), /javascript/);

    const wasmRes = await fetch(`http://127.0.0.1:${port}/sample.wasm`);
    assert.equal(wasmRes.headers.get('content-type'), 'application/wasm');

    const taskRes = await fetch(`http://127.0.0.1:${port}/sample.task`);
    assert.equal(taskRes.headers.get('content-type'), 'application/octet-stream');

    const badRes = await fetch(`http://127.0.0.1:${port}/..%2F..%2Fpackage.json`);
    assert.equal(badRes.status, 403);
  } finally {
    server.close();
  }
});
