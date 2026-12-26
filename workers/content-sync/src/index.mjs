/** The secret URL authorizes deployments, so it is never returned or logged. */
export async function triggerBuild(env, request = fetch) {
  let hook;
  try { hook = new URL(env.PAGES_DEPLOY_HOOK); } catch { throw new Error('PAGES_DEPLOY_HOOK is missing or invalid'); }
  if (hook.protocol !== 'https:' || hook.hostname !== 'api.cloudflare.com' || hook.port || hook.username || hook.password || hook.search || hook.hash || !/^\/client\/v4\/pages\/webhooks\/deploy_hooks\/[A-Za-z0-9_-]+$/.test(hook.pathname)) {
    throw new Error('PAGES_DEPLOY_HOOK must be a Cloudflare Pages deploy hook');
  }
  let response;
  try {
    response = await request(hook.href, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000) });
  } catch {
    // Avoid a network error leaking the secret URL through its error message.
    throw new Error('Pages deploy hook request failed; check Cloudflare connectivity');
  }
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Pages deploy hook rejected request (HTTP ${response.status})`);
  return { status: 'build_requested' };
}
export default {
  async scheduled(_controller, env) {
    const result = await triggerBuild(env);
    console.log(JSON.stringify(result)); // This confirms acceptance, not a completed Pages deployment.
  }
};
