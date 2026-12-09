export interface EmploymentEvidence {
  fields: Record<string,string>;
  sourceLines: number[];
  reviewReasons: ("year-precision" | "chronology-conflict" | "ambiguous-date")[];
}
export function employmentPeriod(value:string): {startDate:string;endDate:string;isCurrentRole:string}|null;
export function assembleEmployment(lines: {value:string;line:number}[]): {records: EmploymentEvidence[];unresolved:number[]};
