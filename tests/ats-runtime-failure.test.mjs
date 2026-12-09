import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
const moduleUrl = source => `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'server-only') return { url: moduleUrl('export {}'), shortCircuit: true };
  if (specifier === '@/lib/supabase/admin') return { url: moduleUrl('export function createSupabaseAdminClient(){return globalThis.atsDb}'), shortCircuit: true };
  if (specifier === 'pdfjs-dist/legacy/build/pdf.mjs') return { url: moduleUrl('export function getDocument(){if(globalThis.pdfFixture)return globalThis.pdfFixture();throw globalThis.pdfFailure}'), shortCircuit: true };
  if (specifier.startsWith('@/')) return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if (specifier.startsWith('./') && context.parentURL?.endsWith('.ts') && !/\.[cm]?[jt]s$/.test(specifier)) return next(`${specifier}.ts`, context);
  return next(specifier, context);
} });
const { extractResumeTextFromBytes, ExtractionInfrastructureError } = await import('../src/features/document-generation/extract-resume-text.ts');
const { processDocumentAtsAssessmentJobs } = await import('../src/features/document-generation/document-ats-assessment-service.ts');
const source = () => ({ sourceFileId: 'file', sourceMimeType: 'application/pdf', sourceExtension: 'pdf', bytes: new TextEncoder().encode('%PDF-1.7\nfictional\nstartxref\n9\n%%EOF') });
test('PDF runtime errors are retryable; named PDF content failures remain unavailable', async () => {
  for (const error of [new Error('worker setup failed'), new TypeError('missing dependency'), new RangeError('runtime allocation')]) {
    globalThis.pdfFailure = error;
    await assert.rejects(extractResumeTextFromBytes(source()), ExtractionInfrastructureError);
  }
  for (const [name, reason] of [['InvalidPDFException','corrupt-file'],['PasswordException','encrypted-file']]) {
    globalThis.pdfFailure = Object.assign(new Error('private details'), { name });
    assert.equal((await extractResumeTextFromBytes(source())).failureReason, reason);
  }
});
test('service sends sanitized runtime failure and lease to retry RPC, never completion', async () => {
  let claimed = false; const calls = [];
  globalThis.pdfFailure = new Error('private path and candidate details');
  globalThis.atsDb = {
    rpc: async (name, args) => {
      calls.push([name,args]);
      if (name === 'claim_document_ats_assessment') {
        if (claimed) return { data: [] }; claimed = true;
        return { data: [{ assessment_id:'a', source_kind:'generated', source_file_id:'file', candidate_profile_id:'candidate', document_record_id:'document', lease_token:'lease' }] };
      }
      return { data: true };
    },
    from(table) {
      const query = { select(){return this},eq(){return this},is(){return this}, async maybeSingle(){return {data: table === 'document_records' ? {id:'document'} : {
        id:'file',status:'available',access_level:'private',purpose:'generated-document',storage_bucket_name:'candidate-documents-private',storage_object_key:'candidate/document/file.pdf',mime_type:'application/pdf',file_extension:'pdf',
      }}} }; return query;
    },
    storage: {from(){return {download:async()=>({data:new Blob([source().bytes])})}}},
  };
  assert.deepEqual(await processDocumentAtsAssessmentJobs(2), {completed:0,unavailable:0,failed:1});
  assert.equal(calls.some(([name])=>name==='complete_document_ats_assessment'),false);
  assert.deepEqual(calls.find(([name])=>name==='fail_document_ats_assessment')[1], {
    p_assessment_id:'a',p_lease_token:'lease',p_error_code:'extraction-runtime-failed',
  });
});

test('German leased assessments use the versioned scorer and preserve the actual measured score', async () => {
  const { assessGermanResumeDocument } = await import('../src/features/document-generation/document-ats-score-de.ts');
  const text='Mara Beispiel\nEmail: fictional@example.invalid\nPhone: +49 000 000000\nKurzprofil\nAnalyst mit Erfahrung.\nBerufserfahrung\n01/2020 – 12/2025\nLeitete Projekte.\nAusbildung\nInformatik Hochschule\nKenntnisse\nExcel Python Analyse\nSprachkenntnisse\nDeutsch C1';
  globalThis.pdfFixture=()=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items:text.split('\n').map((str,i)=>({str,transform:[1,0,0,1,40,800-i*12],width:str.length*5,height:10,hasEOL:true}))})})}),destroy:async()=>{}});
  let claimed=false;const calls=[];
  globalThis.atsDb={rpc:async(name,args)=>{
    calls.push([name,args]);
    if(name==='claim_document_ats_assessment'){if(claimed)return {data:[]};claimed=true;return {data:[{assessment_id:'a',source_kind:'generated',source_file_id:'f',document_record_id:'d',candidate_profile_id:'p',lease_token:'lease',algorithm_version:'zevantaa-document-ats-de-v1'}]};}
    return {data:true};
  },from(table){return {select(){return this},eq(){return this},is(){return this},maybeSingle:async()=>({data:table==='document_records'?{id:'d'}:{id:'f',status:'available',access_level:'private',purpose:'generated-document',storage_bucket_name:'candidate-documents-private',storage_object_key:'p/d/f.pdf',mime_type:'application/pdf',file_extension:'pdf'}})}},
  storage:{from(){return {download:async()=>({data:new Blob([source().bytes])})}}}};
  try {
    assert.deepEqual(await processDocumentAtsAssessmentJobs(1),{completed:1,unavailable:0,failed:0});
    const measured=assessGermanResumeDocument({text,pageCount:1,warnings:[]});
    const completion=calls.find(([name])=>name==='complete_document_ats_assessment')[1];
    assert.equal(completion.p_score,measured.score);
    assert.ok(completion.p_score<93);
    assert.equal(completion.p_lease_token,'lease');
  } finally { delete globalThis.pdfFixture; }
});
