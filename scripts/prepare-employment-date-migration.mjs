// Verifies the version-controlled migration; does not connect to a database.
import {readFileSync,readdirSync} from "node:fs";
const expected="20261209064654_resume_employment_date_precision.sql";
const matches=readdirSync("supabase/migrations").filter(p=>p.endsWith("_resume_employment_date_precision.sql"));
if(matches.length!==1||matches[0]!==expected)throw Error("Expected exactly the registered employment date migration.");
const actual=readFileSync("supabase/migrations/"+expected,"utf8");
if(actual!==readFileSync(new URL("./sql/resume-employment-date-precision.sql",import.meta.url),"utf8"))throw Error("Registered migration differs from reviewed SQL.");
console.log("Verified registered migration "+expected+". No database was changed.");
