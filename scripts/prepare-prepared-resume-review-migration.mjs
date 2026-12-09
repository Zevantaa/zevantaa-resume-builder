// Verify the reviewed version-controlled migration. No database connection.
import {readFileSync,readdirSync} from "node:fs";
const name="20261209121546_prepared_resume_review.sql";
const matches=readdirSync("supabase/migrations").filter(p=>p.endsWith("_prepared_resume_review.sql"));
if(matches.length!==1||matches[0]!==name||readFileSync("supabase/migrations/"+name,"utf8")!==readFileSync("scripts/sql/prepared-resume-review.sql","utf8"))throw Error("Prepared review migration missing, duplicated or changed.");
console.log("Registered prepared-review migration: "+name);
