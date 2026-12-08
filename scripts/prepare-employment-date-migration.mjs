// Generates a new migration in the checkout; does not connect to any database.
import {execFileSync} from "node:child_process";
import {readdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
const name="resume_employment_date_precision";
const folder=resolve("supabase/migrations");
const matches=()=>readdirSync(folder).filter(p=>p.endsWith("_"+name+".sql"));
if(matches().length)throw Error("Migration already exists; inspect it rather than overwriting.");
const cli=process.env.SUPABASE_CLI||"supabase";
execFileSync(cli,["migration","new",name],{stdio:"inherit"});
const generated=matches();
if(generated.length!==1)throw Error("Expected one generated migration.");
const path=resolve(folder,generated[0]);
if(readFileSync(path,"utf8").trim())throw Error("Generated migration is not empty.");
writeFileSync(path,readFileSync(new URL("./sql/resume-employment-date-precision.sql",import.meta.url)));
console.log("Prepared "+path+". No database was changed. Apply only to an isolated local test database.");
