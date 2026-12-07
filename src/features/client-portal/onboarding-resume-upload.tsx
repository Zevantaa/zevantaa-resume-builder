"use client";

import { useActionState, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { saveClientIntakeAction } from "./save-client-intake-action";
import { initialIntakeActionState } from "./client-intake-types";
import { IntakeFileValidationError, validateIntakeFileMetadata } from "./intake-file-validation";

/** Upload-first entry point. Server owns profile identity, package and storage keys. */
export function OnboardingResumeUpload({ hasResume, fileName, showPhoto }: {
  hasResume: boolean;
  fileName?: string | null;
  showPhoto: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveClientIntakeAction, initialIntakeActionState);
  const [resumeName, setResumeName] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [validation, setValidation] = useState("");
  useEffect(() => {
    if (state.status === "success" || state.status === "warning") router.refresh();
  }, [state.status, state.savedAt, router]);

  function validate(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const resume = data.get("resume");
    const photo = data.get("photo");
    const selectedResume = resume instanceof File && Boolean(resume.name);
    const selectedPhoto = photo instanceof File && Boolean(photo.name);
    try {
      if (!hasResume && !selectedResume) throw new IntakeFileValidationError("Choose your resume to continue.");
      if (!selectedResume && !selectedPhoto) throw new IntakeFileValidationError("Choose a file to upload.");
      if (selectedResume) validateIntakeFileMetadata(resume as File, "source-resume");
      if (selectedPhoto) validateIntakeFileMetadata(photo as File, "gcc-profile-photo");
      setValidation("");
    } catch (error) {
      event.preventDefault();
      setValidation(error instanceof Error ? error.message : "Check your selected file.");
    }
  }

  return <form action={action} onSubmit={validate} className="smart-onboarding-upload" aria-busy={pending}>
    {hasResume && <div className="smart-onboarding-file-present">
      <span aria-hidden="true">✓</span>
      <div><strong>Resume already uploaded</strong><p>{fileName ?? "Your private source resume is saved."}</p></div>
    </div>}
    <label className="smart-onboarding-dropzone" htmlFor="onboarding-resume">
      <span className="smart-onboarding-upload-icon" aria-hidden="true">↑</span>
      <strong>{resumeName || (hasResume ? "Replace your resume" : "Choose your existing resume")}</strong>
      <span>PDF, DOC or DOCX · Up to 10 MB</span>
      <input id="onboarding-resume" type="file" name="resume"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={event => setResumeName(event.currentTarget.files?.[0]?.name ?? "")} disabled={pending}/>
    </label>
    {showPhoto && <details className="smart-onboarding-optional">
      <summary>Have a photograph for your regional resume? <span>Optional</span></summary>
      <label htmlFor="onboarding-photo" className="smart-onboarding-photo-label">
        <span>{photoName || "Select photograph (JPEG, PNG or WebP, max 2 MB)"}</span>
        <input id="onboarding-photo" type="file" name="photo" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={event => setPhotoName(event.currentTarget.files?.[0]?.name ?? "")} disabled={pending}/>
      </label>
      <p className="type-supporting">Uploading a photograph does not grant permission to use it in a document. You can confirm photo consent in the final step.</p>
    </details>}
    {(validation || state.message) && <p role={validation || state.status === "error" ? "alert" : "status"}
      className="smart-onboarding-feedback">{validation || state.message}</p>}
    <button className="auth-submit type-button smart-onboarding-primary" type="submit" disabled={pending || (!resumeName && !photoName)}>
      {pending ? "Uploading securely…" : hasResume ? "Save selected file" : "Upload & continue"}
    </button>
    <p className="smart-onboarding-assurance">Your file stays private. We’ll prepare the details we can extract and ask you to check anything uncertain.</p>
  </form>;
}
