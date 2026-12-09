# Private resume release evidence

Use the application-library benchmark on a clean tracked checkout. Never commit resume files or ground-truth candidate data. Keep original manifests immutable; corrections require source-level adjudication and a distinct fingerprint.

Each manifest entry has file, id, employment, scannedPdf (boolean), expectedFields, and optionally expectedRecords. For explicit exceptions use expectedReadability: readable, scan, or unsupported. The scope is fixed by labels, not successful parsing. Reports include the actual ordered file-content SHA-256 fingerprint, manifest SHA-256 and commit; a changed source file cannot silently replace a baseline.

expectedFields values are arrays of strings. An explicit empty array means no values occur; a missing key is unlabelled. expectedRecords contains arrays for employment, education, certifications, languages, projects and additional, with exactly source-supported strings for the fields in RECORD_FIELDS. Use an empty string for a source-absent field within a record and [] only for a verified absent section. Never manufacture data to satisfy the label schema.

Full record scores check the association between role, employer, period, responsibilities, qualifications, institution, issuing organization, proficiency and other supported parser fields, rather than individual isolated values alone.

readableGate requires 99.9% precision and recall in each metric, every readable file extracted, full label coverage and positive examples of every measured capability, with no runtime failures. allAutomaticGate additionally requires the complete corpus to meet these criteria, including scans. These gates do not certify independent sampling, manual corrections, generated PDF fidelity, security or browser workflows. Missing labels and scans remain explicitly reported; neither is silently excluded from overall scores.

Existing historical reports without source file fingerprints can be compared for regression analysis, but cannot pass strict acceptance. A fresh baseline and candidate report on identical bytes, identical manifest and clean tracked code are required. Keep the development, validation and final acceptance populations separate.
