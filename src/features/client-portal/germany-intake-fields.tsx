"use client";
import type { GermanyIntake } from "@/types/germany-intake";
import type { WorkExperienceEntry } from "@/types/client-profile";
import { reviewGermanyCareerTimeline } from "@/features/document-generation/germany-career-review";

export function GermanyIntakeFields({ value, onChange, employment, photoId, asOfMonth }: {
  value?: GermanyIntake; onChange: (value: GermanyIntake) => void; employment: WorkExperienceEntry[];
  photoId: string | null; asOfMonth: string;
}) {
  const draft = value ?? { language: "" as GermanyIntake["language"], targetJobTitle: "", gapReviews: [] };
  const set = (change: Partial<GermanyIntake>) => onChange({ ...draft, ...change });
  const timeline = reviewGermanyCareerTimeline(employment, asOfMonth);
  const letter = draft.letter ?? { recipientLines: [], city: "", date: "", subject: "", salutation: "", paragraphs: [] };
  const setLetter = (change: Partial<NonNullable<GermanyIntake["letter"]>>) => set({ letter: { ...letter, ...change } });
  return <section className="regional-intake-card" aria-labelledby="germany-heading">
    <h2 id="germany-heading">Germany — Lebenslauf and Anschreiben</h2>
    <p>Confirm your own facts. Unknown work authorization may be stated explicitly. Optional personal details and a photograph are your choice. Candidate prose is not automatically translated.</p>
    <label className="regional-field">Document language<select value={draft.language} onChange={e => set({ language: e.target.value as GermanyIntake["language"] })} required>
      <option value="">Choose English or Deutsch</option><option value="en">English</option><option value="de">Deutsch</option>
    </select></label>
    <div className="regional-field-grid">{([
      ["targetJobTitle", "Target job title", true], ["workAuthorization", "Verified Germany work authorization", true],
      ["nationality", "Nationality (optional)", false], ["birthPlace", "Place of birth (optional)", false],
      ["noticePeriod", "Notice period (optional)", false],
    ] as const).map(([key, label, required]) => <label className="regional-field" key={key}>{label}
      <input value={draft[key] ?? ""} maxLength={200} required={required} onChange={e => set({ [key]: e.target.value })} /></label>)}
      <label className="regional-field">Date of birth (optional)<input type="date" value={draft.birthDate ?? ""} onChange={e => set({ birthDate: e.target.value || undefined })} /></label>
      {(["germanCefr", "englishCefr"] as const).map(key => <label className="regional-field" key={key}>{key === "germanCefr" ? "German" : "English"} — self-assessed CEFR (optional)
        <select value={draft[key] ?? ""} onChange={e => set({ [key]: e.target.value || undefined })}>
          <option value="">Not assessed</option>{["A1", "A2", "B1", "B2", "C1", "C2"].map(l => <option key={l}>{l}</option>)}
        </select></label>)}
    </div>
    {photoId ? <label><input type="checkbox" checked={draft.photograph?.consentedFileId === photoId}
      onChange={e => set({ photograph: e.target.checked ? { fileId: photoId, consentedFileId: photoId, consentAt: new Date().toISOString() } : undefined })} />
      I consent to using my currently uploaded photograph in my Germany resume.</label>
      : <p>No photograph selected. Upload an optional portrait on the profile page, then return here to consent.</p>}
    <h3>Career timeline review</h3>
    {timeline.uncertainEntryIds.length > 0 && <p role="alert">Correct missing or contradictory employment dates in your career profile before confirming Germany generation.</p>}
    {timeline.gaps.map(gap => {
      const review = draft.gapReviews.find(r => r.key === gap.key);
      const update = (change: Partial<NonNullable<typeof review>>) => set({ gapReviews: [
        ...draft.gapReviews.filter(r => r.key !== gap.key), { key: gap.key, reviewed: review?.reviewed ?? false, explanation: review?.explanation, ...change },
      ] });
      return <fieldset key={gap.key}><legend>{gap.start} to {gap.end} ({gap.months} complete months)</legend>
        <label><input type="checkbox" checked={review?.reviewed ?? false} onChange={e => update({ reviewed: e.target.checked })} />I have reviewed this interval.</label>
        <label className="regional-field">Explanation to include (optional)<input maxLength={500} value={review?.explanation ?? ""} onChange={e => update({ explanation: e.target.value || undefined })} /></label>
      </fieldset>;
    })}
    <h3>One-page application letter</h3><p>Enter verified, application-specific wording in your chosen document language. An overlong letter requires editing; it will not be truncated.</p>
    <label className="regional-field">Recipient address (one line per field)<textarea value={letter.recipientLines.join("\n")} maxLength={960}
      onChange={e => setLetter({ recipientLines: e.target.value.split("\n") })} /></label>
    {(["city", "subject", "salutation"] as const).map(key => <label className="regional-field" key={key}>{key}
      <input value={letter[key]} maxLength={key === "city" ? 100 : 200} onChange={e => setLetter({ [key]: e.target.value })} required /></label>)}
    <label className="regional-field">Letter date<input type="date" value={letter.date} onChange={e => setLetter({ date: e.target.value })} required /></label>
    <label className="regional-field">Letter paragraphs (separate with a blank line)<textarea rows={10} maxLength={15000}
      value={letter.paragraphs.join("\n\n")} onChange={e => setLetter({ paragraphs: e.target.value.split(/\n\n/u) })} /></label>
  </section>;
}
