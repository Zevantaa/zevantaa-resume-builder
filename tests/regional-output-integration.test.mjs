import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
registerHooks({resolve(s,c,n){
  if(s==='server-only') return {url:'data:text/javascript,export {}',shortCircuit:true};
  if(s.startsWith('@/features/')) return n(new URL(`../src/features/${s.slice(11)}.ts`,import.meta.url).href,c);
  if(s.startsWith('@/types/')) return n(new URL(`../src/types/${s.slice(8)}.ts`,import.meta.url).href,c);
  if(s.startsWith('.') && c.parentURL?.endsWith('.ts') && !/\.[cm]?[jt]s$/.test(s))return n(`${s}.ts`,c);
  return n(s,c);
}});
const {validateRegionalIntake}=await import('../src/features/client-portal/regional-intake-validation.ts');
const {createGccQaProfile,createGccQaPhotoDataUri}=await import('../src/features/document-generation/gcc-qa-fixture.ts');
const {createEuropeanQaProfile}=await import('../src/features/document-generation/european-qa-fixture.ts');
const {mapCandidateProfileToDocumentData:map}=await import('../src/features/document-generation/profile-mapper.ts');
const {buildGccResumeModel:gcc}=await import('../src/features/document-generation/gcc-resume.ts');
const {buildEuropeanResumeModel:eu}=await import('../src/features/document-generation/european-resume.ts');
const {buildCoverLetterModel:letter,buildCoverLetterContent}=await import('../src/features/document-generation/cover-letters.ts');
const {renderPdfDocument}=await import('../src/features/document-generation/pdf/render-pdf.ts');
const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
const photoId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
async function inspect(output,name){
  const bytes=await renderPdfDocument(output.model,output.theme);
  const task=getDocument({data:new Uint8Array(bytes),disableFontFace:true,isEvalSupported:false});
  const pdf=await task.promise; const lines=[];
  try{for(let n=1;n<=pdf.numPages;n++){
    const p=await pdf.getPage(n);assert.ok(Math.abs(p.view[2]-595.28)<1);
    const items=(await p.getTextContent()).items.filter(i=>'str'in i&&i.str.trim());
    assert.ok(items.length>2);
    for(const i of items){assert.ok(i.transform[4]>=20&&i.transform[4]+i.width<=580,`horizontal: ${i.str}`);assert.ok(i.transform[5]>=15&&i.transform[5]<=825,`vertical: ${i.str}`);}
    lines.push(items.map(i=>i.str).join(' '));
  }
  if(process.env.REGIONAL_QA_ARTIFACTS==='1'){await mkdir('output/regional-qa/pdf',{recursive:true});await writeFile(`output/regional-qa/pdf/${name}.pdf`,bytes);}
  return {text:lines.join(' '),bytes,pages:pdf.numPages};
  }finally{await task.destroy();}
}
for(const long of [false,true])test(`GCC source-to-PDF confirmed mobility, ${long?'long':'short'}`,async()=>{
  const profile=createGccQaProfile(long);
  profile.selectedPackage='executive-transition-agency-distribution';
  profile.regionalIntake=validateRegionalIntake({version:1,gcc:{currentResidenceCountry:'India',targetGccCountry:'uae',relocationAvailability:'After 45 days of notice'}});
  const mapping=map(profile,'resume');
  for(const [name,out] of [['gcc',gcc(mapping)],['relocation',letter(map(profile,'cover-letter'),'international-relocation')]]){
    const result=await inspect(out,`${name}-${long?'long':'short'}`);
    if(name==='gcc'){
      assert.match(result.text,/Current country of residence: India/);assert.match(result.text,/Target GCC country: United Arab Emirates/);assert.match(result.text,/After 45 days of notice/);
    }else{
      assert.match(result.text,/I currently reside in India/);assert.match(result.text,/I am targeting opportunities in United Arab Emirates/);assert.match(result.text,/I can relocate after 45 days of notice/);
      assert.doesNotMatch(result.text,/Current country of residence:|Target GCC country:/);
    }
    assert.doesNotMatch(result.text,/visa sponsorship|Visa \/ work status:|authorized to work/i);
  }
  const content=buildCoverLetterContent(map(profile,'cover-letter'),'international-relocation');
  assert.ok(content.paragraphs.some(p=>p.sourcePaths.includes('regionalIntake.gcc.targetGccCountry')));
});
test('GCC unknown facts omitted; historical GCC fields cannot leak to unrelated letters',()=>{
  const profile=createGccQaProfile();profile.regionalIntake={version:1};
  assert.doesNotMatch(JSON.stringify(gcc(map(profile,'resume'))),/Current country of residence|Target GCC country|Relocation availability|Visa \/ work status/);
  profile.regionalIntake={version:1,gcc:{currentResidenceCountry:'SECRET-RESIDENCE'}};
  profile.selectedPackage='executive-transition-agency-distribution';
  assert.doesNotMatch(JSON.stringify(letter(map(profile,'cover-letter'),'general-corporate')),/SECRET-RESIDENCE/);
  profile.selectedPackage='europass-european-union';
  assert.throws(()=>letter(map(profile,'cover-letter'),'international-relocation'));
});
for(const long of [false,true])test(`EU explicit current photo source-to-PDF, ${long?'long':'short'}`,async()=>{
  const profile=createEuropeanQaProfile(long);const dataUri=await createGccQaPhotoDataUri();
  profile.regionalIntake=validateRegionalIntake({version:1,eu:{photoConsent:true,photoFileId:photoId}});
  const yes=await inspect(eu(map(profile,'resume'),{fileId:photoId,dataUri}),`eu-${long?'long':'short'}-photo`);
  assert.match(yes.bytes.toString('latin1'),/\/Subtype\s*\/Image/);
  const no=await inspect(eu(map(profile,'resume'),{fileId:'other',dataUri}),`eu-${long?'long':'short'}-no-photo`);
  const imageCount = bytes => [...bytes.toString('latin1').matchAll(/\/Subtype\s*\/Image/g)].length;
  assert.ok(imageCount(no.bytes) >= 1, 'Client-supplied logo is retained without a portrait.');
  assert.ok(imageCount(yes.bytes) > imageCount(no.bytes), 'Candidate portrait is present only with explicitly matched consent.');
  assert.doesNotMatch(JSON.stringify(eu(map(profile,'resume'),{fileId:'other',dataUri})),/photoDataUri/);
  for(const uri of ['https://private.invalid/photo','file:///secret.png']) assert.doesNotMatch(JSON.stringify(eu(map(profile,'resume'),{fileId:photoId,dataUri:uri})),/photoDataUri/);
  profile.regionalIntake={version:1,gcc:{photoConsent:true}};
  assert.doesNotMatch(JSON.stringify(eu(map(profile,'resume'),{fileId:photoId,dataUri})),/photoDataUri/);
});
test('EU photo consent parser rejects implicit or unbound assertions',()=>{
  for(const eu of [{photoConsent:'true',photoFileId:photoId},{photoConsent:true},{photoConsent:true,photoFileId:'https://invalid'}])assert.throws(()=>validateRegionalIntake({version:1,eu}));
  assert.deepEqual(validateRegionalIntake({version:1,eu:{photoConsent:false,photoFileId:photoId}}).eu,{});
});

