import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error("Usage: node scripts/partition-resume-corpus.mjs combined-normalized.json partition.json");
const rows=JSON.parse(readFileSync(input,"utf8"));
if(!Array.isArray(rows)||rows.length!==450)throw Error("Expected 450 normalized candidate records");
const ids=rows.map(r=>r.id);
if(new Set(ids).size!==450||ids.some(id=>typeof id!=="string"||!/^ZVATS-\d{3}$/u.test(id)))throw Error("Invalid candidate inventory");
const hash=id=>createHash("sha256").update("zevantaa-v2-partition-1:"+id).digest("hex");
ids.sort((a,b)=>hash(a).localeCompare(hash(b)));
// Preserve the previously delivered 270-candidate development manifest.
 // IDs 001–100 had previously exposed ground truth, so none may be held out.
const exposed=id=>Number(id.slice(6))<=100;
const development=ids.slice(0,270),validationOriginal=ids.slice(270,360),acceptanceOriginal=ids.slice(360);
const partitions={development,developmentSupplement:[...validationOriginal,...acceptanceOriginal].filter(exposed),validation:validationOriginal.filter(id=>!exposed(id)),acceptance:acceptanceOriginal.filter(id=>!exposed(id))};
const assigned=Object.values(partitions).flat();
if(assigned.length!==450||new Set(assigned).size!==450||[...partitions.validation,...partitions.acceptance].some(exposed))throw Error("Partition leakage or missing candidate");
writeFileSync(output,JSON.stringify({version:2,partitions},null,2),{flag:"wx",mode:0o600});
console.log(JSON.stringify(Object.fromEntries(Object.entries(partitions).map(([k,v])=>[k,v.length]))));
