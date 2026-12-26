import test from 'node:test';
import assert from 'node:assert/strict';
import { triggerBuild } from '../src/index.mjs';
const hook = 'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/test-secret';
test('cron submits one POST to the Pages hook', async () => {
  const calls = [];
  const result = await triggerBuild({ PAGES_DEPLOY_HOOK: hook }, async (...args) => { calls.push(args); return new Response('{}', { status: 200 }); });
  assert.equal(result.status, 'build_requested'); assert.equal(calls.length, 1);
  assert.equal(calls[0][0], hook); assert.equal(calls[0][1].method, 'POST'); assert.equal(calls[0][1].redirect, 'error');
});
test('missing, foreign and credential-bearing URLs fail before any request', async () => {
  for (const value of [undefined, 'http://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/test', 'https://evil.example/hook', hook + '?secret=x', hook.replace('https://', 'https://user:pass@')]) {
    let requested = false;
    await assert.rejects(triggerBuild({ PAGES_DEPLOY_HOOK: value }, () => { requested = true; }), /PAGES_DEPLOY_HOOK/);
    assert.equal(requested, false);
  }
});
test('failed responses and transport errors do not leak hook credentials', async () => {
  for (const request of [async () => new Response('secret-body', { status: 503 }), async () => { throw Error(hook); }]) {
    await assert.rejects(triggerBuild({ PAGES_DEPLOY_HOOK: hook }, request), error => !error.message.includes('test-secret') && !error.message.includes('secret-body'));
  }
});
