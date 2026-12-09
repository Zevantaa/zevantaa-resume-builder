import {test} from "node:test";
import assert from "node:assert/strict";
import {scoreEmployment} from "../scripts/resume-record-scoring.mjs";
const expected=[{jobTitle:"Manager",employerName:"Alpha",start:"Jan 2020",end:"Present"}];
const proposal=(employer,start)=>({section:"employment",fields:{jobTitle:"Manager",employerName:employer,startDate:start,isCurrentRole:"true"}});
test("correct record matches",()=>assert.equal(scoreEmployment(expected,[proposal("Alpha","2020-01")]).tp,1));
test("incorrect employer and imprecise date do not match",()=>{for(const p of [proposal("Beta","2020-01"),proposal("Alpha","2020")])assert.deepEqual(scoreEmployment(expected,[p]),{tp:0,fp:1,fn:1,precision:0,recall:0});});
test("duplicate records count as false positives",()=>assert.equal(scoreEmployment(expected,[proposal("Alpha","2020-01"),proposal("Alpha","2020-01")]).fp,1));
