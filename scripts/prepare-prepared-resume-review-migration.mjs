// Run only against a disposable checkout; no hosted project connection.
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const template=readFileSync("scripts/sql/prepared-resume-review.sql","utf8");
let matches=readdirSync("supabase/migrations").filter(p=>p.endsWith("_prepared_resume_review.sql"));
if(matches.length===0){
 execFileSync("./node_modules/.bin/supabase",["migration","new","prepared_resume_review"],{stdio:"inherit"});
 matches=readdirSync("supabase/migrations").filter(p=>p.endsWith("_prepared_resume_review.sql"));
 if(matches.length!==1)throw Error("Expected one generated migration");
 writeFileSync("supabase/migrations/"+matches[0],template);
}
if(matches.length!==1||readFileSync("supabase/migrations/"+matches[0],"utf8")!==template)throw Error("Migration differs from reviewed template");
console.log("Registered prepared-review migration: "+matches[0]);
