import { pathToFileURL } from 'node:url';
export const PRODUCTION_REF = 'fzltowzpfrnuxxxrzuih';

export function stagingConfiguration(env) {
  const ref = env.ZEVANTAA_STAGING_PROJECT_REF;
  if (!/^[a-z]{20}$/.test(ref ?? '') || ref === PRODUCTION_REF) throw new Error('A distinct staging project reference is required. Production is forbidden.');
  const app = new URL(env.ZEVANTAA_STAGING_APP_URL ?? '');
  if (app.username || app.password || app.search || app.hash || app.pathname !== '/' ||
      app.protocol !== 'https:' || !app.hostname.endsWith('-zevantaa-careers-pvt-ltd.vercel.app')) {
    throw new Error('Use a clean Zevantaa-owned Vercel preview origin. Production and arbitrary hosts are forbidden.');
  }
  if (!env.SUPABASE_ACCESS_TOKEN || !env.ZEVANTAA_STAGING_E2E_TOKEN || env.ZEVANTAA_STAGING_E2E_TOKEN.length < 32) {
    throw new Error('Management access and a dedicated staging E2E token are required. Do not reuse production secrets.');
  }
  return { ref, appOrigin: app.origin, supabaseOrigin: `https://${ref}.supabase.co` };
}

/** No mutations. Branch ancestry and deployed runtime identity must both pass. */
export async function verifyStaging(env = process.env, request = fetch) {
  const config = stagingConfiguration(env);
  const branches = await request(`https://api.supabase.com/v1/projects/${PRODUCTION_REF}/branches`, {
    headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}` }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!branches.ok) throw new Error('Cannot verify authorized Zevantaa branch ancestry. Reconnect the Zevantaa management account.');
  const rows = await branches.json();
  if (!Array.isArray(rows) || !rows.some(row => row.project_ref === config.ref && row.is_default === false && row.parent_project_ref === PRODUCTION_REF)) {
    throw new Error('The selected project is not a verified non-default Zevantaa branch.');
  }
  const identity = await request(`${config.appOrigin}/api/internal/staging-identity`, {
    headers: { Authorization: `Bearer ${env.ZEVANTAA_STAGING_E2E_TOKEN}` }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!identity.ok) throw new Error('The preview runtime identity check failed. No test writes are permitted.');
  const runtime = await identity.json();
  if (runtime.environment !== 'preview' || runtime.supabaseOrigin !== config.supabaseOrigin ||
      !env.ZEVANTAA_STAGING_COMMIT || runtime.commit !== env.ZEVANTAA_STAGING_COMMIT) {
    throw new Error('Preview runtime project or commit does not match the approved staging target.');
  }
  return { ...config, commit: runtime.commit };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify({ status: 'PASS', ...await verifyStaging() })); }
  catch { console.error('BLOCKED: staging identity, access or configuration could not be verified. No mutations performed.'); process.exitCode = 1; }
}
