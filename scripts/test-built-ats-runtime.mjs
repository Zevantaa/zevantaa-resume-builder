// Local-only production-build integration harness. All identities and PDFs are fictional.
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:43119',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'fictional-public-key', SUPABASE_SECRET_KEY: 'fictional-service-key',
  SUPABASE_SERVICE_ROLE_KEY: 'fictional-service-key', AUTOMATION_WORKER_SECRET: 'fictional-local-worker-token-32-characters' };
async function run(args) {
  const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
  const code = await new Promise(resolve => child.on('exit', resolve));
  assert.equal(code, 0);
}
if (!process.argv.includes('--existing-test-build')) {
  await run(['--experimental-strip-types', 'scripts/render-premium-document-examples.mjs']);
  await run(['node_modules/next/dist/bin/next', 'build']);
}
const trace = JSON.parse(await readFile('.next/server/app/api/internal/automation/route.js.nft.json', 'utf8'));
assert.ok(trace.files.some(name => name.endsWith('/pdfjs-dist/legacy/build/pdf.worker.mjs')), 'PDF worker must be traced');
assert.ok(trace.files.some(name => name.endsWith('/pdfjs-dist/legacy/build/pdf.mjs')), 'external PDF runtime must be traced');
let job, pdf, completion, failure, eligible = true;
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const chunk of req) body += chunk;
  const input = body ? JSON.parse(body) : {};
  const path = new URL(req.url, 'http://localhost').pathname;
  let value = null;
  if (path.endsWith('/claim_document_ats_assessment')) { value = job ? [job] : []; job = null; }
  else if (path.includes('/claim_')) value = [];
  else if (path.endsWith('/complete_document_ats_assessment')) { completion = input; value = true; }
  else if (path.endsWith('/fail_document_ats_assessment')) { failure = input; value = true; }
  else if (path.endsWith('/document_records')) value = eligible ? { id: 'document' } : null;
  else if (path.endsWith('/file_records')) value = { id: 'file', candidate_profile_id: 'candidate',
    purpose: 'generated-document', status: 'available', access_level: 'private', archived_at: null, mime_type: 'application/pdf',
    file_extension: 'pdf', storage_bucket_name: 'candidate-documents-private', storage_object_key: 'candidate/document/file.pdf' };
  else if (path.startsWith('/storage/v1/object/')) { res.setHeader('Content-Type', 'application/pdf'); res.end(pdf); return; }
  else { res.statusCode = 500; value = { error: 'unexpected-local-request' }; }
  res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value));
});
await new Promise(resolve => server.listen(43119, '127.0.0.1', resolve));
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '43120', '-H', '127.0.0.1'], { env, stdio: 'inherit' });
const invoke = () => fetch('http://127.0.0.1:43120/api/internal/automation', { method: 'POST', headers: { authorization: `Bearer ${env.AUTOMATION_WORKER_SECRET}` } });
try {
  for (let i = 0; i < 100; i++) {
    try { await invoke(); break; } catch { await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  const directory = 'output/pdf/milestone-3.1-after/normal';
  const names = (await readdir(directory)).filter(name => /^0[1-8]-.*\.pdf$/.test(name));
  assert.equal(names.length, 8);
  const queue = () => { completion = failure = null; job = { assessment_id: 'assessment', candidate_profile_id: 'candidate',
    source_kind: 'generated', source_file_id: 'file', document_record_id: 'document', lease_token: 'fictional-lease' }; };
  for (const name of names) {
    pdf = await readFile(`${directory}/${name}`); queue();
    assert.equal((await invoke()).status, 200);
    assert.equal(failure, null); assert.equal(completion?.p_status, 'ready');
    assert.equal(completion.p_lease_token, 'fictional-lease');
    console.log(JSON.stringify({ template: name, status: completion.p_status, score: completion.p_score, findings: completion.p_findings }));
  }
  eligible = false; queue(); await invoke();
  assert.equal(completion, null); assert.equal(failure?.p_error_code, 'source-unavailable');
  failure = null; await invoke(); assert.equal(failure, null);
  console.log('PASS: eight built-runtime PDF assessments, eligibility rejection, empty queue/idempotency, lease propagation');
} finally { app.kill(); await new Promise(resolve => server.close(resolve)); }
