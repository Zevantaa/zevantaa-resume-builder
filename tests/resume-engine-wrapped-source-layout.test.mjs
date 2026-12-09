import assert from "node:assert/strict";
import test from "node:test";
import {reconstructPdfPage} from "../src/features/document-generation/resume-layout.ts";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
const glyph=(str,x,y,width=70)=>({str,transform:[10,0,0,10,x,y],width,height:10});
const skills=d=>d.proposals.filter(p=>p.section==="skills").map(p=>p.fields.name);

test("hanging-indented PDF bullet continuations form complete skills, including uppercase fragments",()=>{
 const text=reconstructPdfPage([
  glyph("CORE",10,180,27),glyph("COMPETENCIES",10,166,80),
  glyph("• Document",12,147,65),glyph("Application Processing",19,135,100),
  glyph("• Client Consultation &",12,117,115),glyph("Relationship",19,105,65),glyph("Management",19,93,70),
  glyph("• Application Form",12,75,100),glyph("Preparation",19,63,55),
  glyph("• Regulatory Guidelines",12,45,115),glyph("Interpretation",19,33,70)
 ]);
 assert.deepEqual(skills(parseResumeReview(text)),["Document Application Processing","Client Consultation & Relationship Management","Application Form Preparation","Regulatory Guidelines Interpretation"]);
});
test("plain unbulleted rows and distinct bullets are not over-merged",()=>{
 const text=reconstructPdfPage([glyph("Skills",10,120),glyph("Reporting",10,106),glyph("SQL",10,94),glyph("• Marketing",10,80),glyph("• Operations",10,68)]);
 assert.deepEqual(skills(parseResumeReview(text)),["Reporting","SQL","Marketing","Operations"]);
});
test("a two-column list reconstructs each skill and keeps experience separate",()=>{
 const left=[glyph("CORE",10,180,28),glyph("COMPETENCIES",10,166,85),glyph("• Digital",12,147,55),glyph("Campaign Strategy",19,135,100),glyph("• Application Form",12,117,99),glyph("Preparation",19,105,60),glyph("• Regulatory Guidelines",12,87,118),glyph("Interpretation",19,75,72)];
 const right=[glyph("PROFESSIONAL EXPERIENCE",210,181,180),glyph("Analyst",210,163,50),glyph("Example Company | 2020 – 2024",210,149,180),glyph("• Prepared reports for",212,131,125),glyph("Regional teams.",219,119,90),glyph("• Reviewed records.",212,102,130),glyph("• Verified statements.",212,83,130)];
 const d=parseResumeReview(reconstructPdfPage([...left,...right]));
 assert.deepEqual(skills(d),["Digital Campaign Strategy","Application Form Preparation","Regulatory Guidelines Interpretation"]);
 assert.equal(d.proposals.find(p=>p.section==="employment").fields.highlights,"Prepared reports for Regional teams.\nReviewed records.\nVerified statements.");
});
test("split heading, multiline education and role descriptor recover source fields",()=>{
 const d=parseResumeReview("Education\nMaster of Business\nAdministration (MBA)\nExample Professional\nUniversity, 2022\nBachelor of Commerce\n(B.Com)\nExample State\nUniversity, 2020\nCORE\nCOMPETENCIES\nReporting\nProfessional Experience\nOperations Officer | Client Handling | Sales Support |\nCompliance Support\nExample Company, Dubai, UAE | March 2024 – Present\n• Managed verified records.\nRelationship Officer\nExample Bank, India | 2022 – 2023\n• Assisted customers.\nACHIEVEMENTS\nEmployee of the Year\nLanguages\nKnown\nEnglish\nHindi");
 assert.deepEqual(d.proposals.filter(p=>p.section==="education").map(p=>[p.fields.qualification,p.fields.institutionName,p.fields.completionYear]),[["Master of Business Administration (MBA)","Example Professional University","2022"],["Bachelor of Commerce (B.Com)","Example State University","2020"]]);
 assert.equal(d.proposals.filter(p=>p.section==="employment").length,2);
 assert.equal(d.proposals.find(p=>p.section==="employment").fields.jobTitle,"Operations Officer");
 assert.equal(d.proposals.find(p=>p.section==="employment").fields.description,"Client Handling | Sales Support | Compliance Support");
 assert.deepEqual(d.proposals.filter(p=>p.section==="languages").map(p=>p.fields.name),["English","Hindi"]);
});

test("inset right heading on a short continuation page cannot interleave languages with declaration",()=>{
 const rows=[glyph("LANGUAGES",27,747,76),glyph("KNOWN",27,733,47),glyph("English",27,713,36),glyph("Hindi",27,698,29),glyph("Punjabi",27,682,36),glyph("Urdu",27,667,26),glyph("DECLARATION",169,748,86),glyph("Fictional declaration text first line",162,721,422),glyph("Fictional continuation",162,706,343)];
 const d=parseResumeReview(reconstructPdfPage(rows));
 assert.deepEqual(d.proposals.filter(p=>p.section==="languages").map(p=>p.fields.name),["English","Hindi","Punjabi","Urdu"]);
 assert.equal(d.proposals.find(p=>p.section==="additional").fields.description,"Fictional declaration text first line\nFictional continuation");
});

test("heading-like wrapped words retain complete responsibilities while real headings remain separate",()=>{
 const text=reconstructPdfPage([
  glyph("Professional Experience",10,180,170),glyph("Operations Officer",10,162,130),
  glyph("Example Company | 2020 – 2024",10,148,200),
  glyph("• Improved the quality of the customer",12,130,190),glyph("experience",20,117,55),
  glyph("• Supported daily operations",12,99,160),glyph("• Maintained accurate records",12,81,160),
  glyph("• Ensured reliable service",12,63,150),glyph("Education",10,43,60),
  glyph("BSc | Example University | 2019",10,26,180)
 ]);
 const draft=parseResumeReview(text);
 assert.equal(draft.proposals.filter(p=>p.section==="employment").length,1);
 assert.equal(draft.proposals.find(p=>p.section==="employment").fields.highlights,"Improved the quality of the customer experience\nSupported daily operations\nMaintained accurate records\nEnsured reliable service");
 assert.equal(draft.proposals.filter(p=>p.section==="education").length,1);
});
