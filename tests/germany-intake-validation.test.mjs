import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateGermanyIntake } from '../src/features/client-portal/germany-intake-validation.ts';
const good=()=>({language:'de',targetJobTitle:'Analyst',workAuthorization:'Unknown; review required',gapReviews:[],letter:{recipientLines:['Fictional employer'],city:'Berlin',date:'2026-12-07',subject:'Application',salutation:'Dear hiring team,',paragraphs:['Candidate supplied facts.']}});
test('Germany parser requires explicit locale and preserves authored facts without defaults',()=>{
 assert.deepEqual(validateGermanyIntake(good()),good());
 for(const language of [undefined,'','fr','toString']) assert.throws(()=>validateGermanyIntake({...good(),language}));
 for(const input of [{...good(),nationality:'x\u0000'}, {...good(),inventedVisa:true},{...good(),germanCefr:'native'}, {...good(),targetJobTitle:'x'.repeat(201)}]) assert.throws(()=>validateGermanyIntake(input));
});
test('Germany parser refuses impossible dates, oversized narratives and duplicate gap keys',()=>{
 const v=good();v.letter.date='2026-02-30';assert.throws(()=>validateGermanyIntake(v));
 v.letter.date='2026-12-07';v.letter.paragraphs=['x'.repeat(2501)];assert.throws(()=>validateGermanyIntake(v));
 v.letter.paragraphs=['Fact'];v.gapReviews=[{key:'2020-01/2020-04',reviewed:true},{key:'2020-01/2020-04',reviewed:false}];assert.throws(()=>validateGermanyIntake(v));
});
test('Germany portrait consent is bound to the exact UUID and cannot accept a storage URL',()=>{
 const v=good();v.photograph={fileId:'11111111-1111-4111-8111-111111111111',consentedFileId:'22222222-2222-4222-8222-222222222222',consentAt:'2026-12-07T00:00:00Z'};
 assert.throws(()=>validateGermanyIntake(v));v.photograph.consentedFileId=v.photograph.fileId;assert.equal(validateGermanyIntake(v).photograph.fileId,v.photograph.fileId);
 v.photograph.url='https://example.invalid/photo.png';assert.throws(()=>validateGermanyIntake(v));
});
