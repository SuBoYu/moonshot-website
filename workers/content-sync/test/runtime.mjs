import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
const hook = 'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/runtime-test';

// Run the real scheduled handler with the deployed compatibility configuration.
// Only the outbound service is replaced: native fetch still validates its options.
for (const status of [200, 302]) {
  test(`Workers runtime handles hook HTTP ${status} without following redirects`, async () => {
    const calls = [];
    const runtime = new Miniflare(convertV4MiniflareOptions({
      modules: true,
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags ?? [],
      bindings: { PAGES_DEPLOY_HOOK: hook },
      script: source.replace('export default {', 'const handler = {') + `
        export default { async fetch(_request, env) {
          try { await handler.scheduled({}, env); return new Response('build_requested'); }
          catch (error) { return new Response(error.message, {status: 500}); }
        }};`,
      outboundService(request) {
        calls.push({ url: request.url, method: request.method });
        return new Response('{}', { status, headers: status === 302 ? { Location: 'https://example.com/never-contact' } : {} });
      }
    }));
    try {
      const result = await runtime.dispatchFetch('http://runtime.test');
      const body = await result.text();
      assert.equal(result.status, status === 200 ? 200 : 500, body);
      assert.deepEqual(calls, [{ url: hook, method: 'POST' }]);
      if (status === 200) assert.equal(body, 'build_requested');
      else assert.ok(!body.includes('runtime-test'));
    } finally { await runtime.dispose(); }
  });
}
