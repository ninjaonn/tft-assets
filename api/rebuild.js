// Daily Vercel Cron target (see vercel.json). Vercel sends CRON_SECRET as a Bearer token,
// so a visitor who finds this URL cannot trigger deploys.
import { checkAndRebuild } from '../lib/rebuild.js';

export async function GET(request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const deployHookUrl = process.env.DEPLOY_HOOK_URL;
  if (!deployHookUrl) return Response.json({ error: 'DEPLOY_HOOK_URL is not set' }, { status: 500 });

  try {
    const result = await checkAndRebuild({ fetch, siteOrigin: new URL(request.url).origin, deployHookUrl });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 502 });
  }
}
