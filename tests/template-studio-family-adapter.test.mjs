import { test } from "node:test";
import assert from "node:assert/strict";
import { applyStudioFamilyLayout } from "../src/features/document-generation/template-studio-family-adapter.ts";
const id="studio-draft-sha256-"+"c".repeat(64);
const resume=(outputKind)=>({
  schemaVersion:1,outputKind,title:"Safe regional layout",pageSize:"LETTER",
  accentColor:"#0f2042",blocks:[{kind:"field",field:"identity.fullName"},
    {kind:"section",title:"Professional Background",fields:["profile.experience"]}],
});
const model=()=>({sourceProfileId:"11111111-1111-4111-8111-111111111111",
  sections:["identity","regional-rights","summary","experience","education","skills","projects"]
    .map(x=>({id:x,title:x,blocks:[{kind:"paragraph",text:"Verified: "+x}]}))});
for(const kind of ["domestic-resume-1","domestic-resume-2","domestic-resume-3","domestic-resume-4",
  "domestic-resume-5","gcc-resume","europass-eu-resume","germany-lebenslauf"]){
  test(kind+" safely reorders but never drops verified sections",()=>{
    const source=model();
    const layout=applyStudioFamilyLayout(source,{textColor:"#111111"},resume(kind),id,kind);
    assert.equal(layout.model.sections[0].id,"identity");
    assert.equal(layout.model.sections[1].id,"experience");
    assert.equal(layout.model.sections[1].title,"Professional Background");
    assert.equal(layout.model.sections.length,source.sections.length);
    assert.equal(layout.theme.accentColor,"#0F2042");
    assert.equal(layout.theme.textColor,"#111111");
    assert.equal(layout.model.templateVersion,"studio-v1:"+id);
    for(const section of source.sections){
      const result=layout.model.sections.find(x=>x.id===section.id);
      assert.equal(result.blocks[0],section.blocks[0]);
    }
  });
}
for(const kind of ["general-corporate-cover-letter","international-relocation-cover-letter",
  "technology-startup-cover-letter","germany-anschreiben"]){
  test(kind+" preserves the complete ordered letter",()=>{
    const draft={...resume(kind),blocks:[{kind:"field",field:"letter.body"}]};
    const source={sourceProfileId:"11111111-1111-4111-8111-111111111111",
      sections:[{id:"letter",blocks:[{kind:"paragraph",text:"Dear Hiring Manager"},
        {kind:"paragraph",text:"Verified sentence and signoff"}]}]};
    const output=applyStudioFamilyLayout(source,{},draft,id,kind);
    assert.equal(output.model.sections[0].blocks[1],source.sections[0].blocks[1]);
    assert.equal(output.model.templateVersion,"studio-v1:"+id);
  });
}
test("Mismatched document family and malformed versions fail closed",()=>{
  assert.throws(()=>applyStudioFamilyLayout(model(),{},resume("gcc-resume"),id,"domestic-resume-1"),/incompatible/);
  assert.throws(()=>applyStudioFamilyLayout(model(),{},resume("gcc-resume"),"wrong","gcc-resume"),/incompatible/);
});
