import Link from "next/link";
import { InlineAlert, PageHeader, StatusBadge } from "@/components/ui";
import { ClientCareerEditor, type EditorSection } from "@/features/client-portal/client-career-editor";
import { toCareerDraft } from "@/features/client-portal/career-profile-model";
import { getCurrentClientCareerProfile } from "@/features/client-portal/career-profile-service";
import { getCurrentClientSkillLibrary } from "@/features/client-portal/skill-library-service";
import { getClientContactProfile } from "@/features/client-portal/contact-profile-service";
import { getClientProfileDetails } from "@/features/client-portal/profile-details-service";

export const dynamic = "force-dynamic";

const sections: {id:EditorSection;title:string;subtitle:string}[]=[
  {id:"summary",title:"Professional Summary",subtitle:"Your career introduction"},
  {id:"workExperience",title:"Work Experience",subtitle:"Employers, roles and achievements"},
  {id:"education",title:"Education",subtitle:"Qualifications and institutions"},
  {id:"skills",title:"Skills",subtitle:"Professional and technical abilities"},
  {id:"languages",title:"Languages",subtitle:"Languages and confirmed proficiency"},
  {id:"certifications",title:"Certifications",subtitle:"Accreditations you have earned"},
  {id:"projects",title:"Projects",subtitle:"Relevant professional work"},
  {id:"additional",title:"Additional Details",subtitle:"Other verified information"},
];

export default async function ClientCareerProfilePage({searchParams}:{
  searchParams:Promise<{edit?:string}>;
}) {
  const requested=(await searchParams).edit;
  const editorSection=sections.find(item=>item.id===requested)?.id??null;
  const [snapshot,contact,details,skillLibrary]=await Promise.all([
    getCurrentClientCareerProfile(),
    getClientContactProfile(),
    getClientProfileDetails(),
    editorSection?getCurrentClientSkillLibrary():Promise.resolve([] as string[]),
  ]);
  const profile=snapshot?.profile;
  const counts:Record<EditorSection,number>={
    summary:profile?.professionalSummary?1:0,
    workExperience:profile?.workExperience.length??0,
    education:profile?.education.length??0,
    skills:profile?.skills.length??0,
    languages:profile?.languages.length??0,
    certifications:profile?.certifications.length??0,
    projects:profile?.projects.length??0,
    additional:profile?.additionalSections.length??0,
  };
  const previews:Record<EditorSection,string>={
    summary:profile?.professionalSummary?.slice(0,145)??"No summary added",
    workExperience:profile?.workExperience[0]?.jobTitle??"No experience added",
    education:profile?.education[0]?.qualification??"No education added",
    skills:profile?.skills.slice(0,4).map(item=>item.name).join(", ")||"No skills added",
    languages:profile?.languages.slice(0,3).map(item=>item.name).join(", ")||"No languages added",
    certifications:profile?.certifications[0]?.name??"No certifications added",
    projects:profile?.projects[0]?.name??"No projects added",
    additional:profile?.additionalSections[0]?.title??"No additional details added",
  };
  return <div className="dashboard-page client-outcome-page layout-stack">
    <PageHeader eyebrow="Your career workspace" title="My Career Profile"
      description="Review your saved information by section. Edit only what needs correcting, and confirm changes before new documents are prepared."/>
    {!snapshot||!contact||!details?<InlineAlert variant="error">Your linked profile is unavailable. Contact Zevantaa support.</InlineAlert>:<>
      <section className="client-profile-identity dashboard-workspace-panel">
        <div><span className="client-outcome-kicker">YOUR ACCOUNT DETAILS</span>
          <h2 className="type-heading-3">{contact.fullName}</h2>
          <p>{contact.primaryEmail} · {contact.mobileNumber}</p>
          <p className="type-supporting">Location: {details.currentLocation} · Assigned package: {details.packages.find(item=>item.code===details.selectedPackageCode)?.displayName??details.selectedPackageCode}</p>
          <p className="type-supporting">Login details and package assignment are managed securely by Zevantaa.</p>
        </div>
        <Link href="/client/account" className="type-button dashboard-text-link">Account & Support</Link>
      </section>

      {editorSection?<section className="dashboard-workspace-panel client-profile-editor-panel" aria-labelledby="career-edit-heading">
        <div className="client-outcome-section-title">
          <div><span className="client-outcome-kicker">EDIT CAREER DETAILS</span>
            <h2 id="career-edit-heading" className="type-heading-3">{sections.find(item=>item.id===editorSection)?.title}</h2>
            <p>Only save information you can verify. Other saved sections will be retained.</p>
          </div>
          <Link href="/client/career-profile" className="type-button dashboard-text-link">Back to profile overview</Link>
        </div>
        <ClientCareerEditor key={snapshot.revision} initial={toCareerDraft(profile!)}
          revision={snapshot.revision} skillLibrary={skillLibrary} initialSection={editorSection}/>
      </section>:<section className="dashboard-workspace-panel layout-stack" aria-labelledby="career-cards-heading">
        <div className="client-outcome-section-title">
          <div><span className="client-outcome-kicker">VERIFIED CAREER INFORMATION</span>
            <h2 className="type-heading-3" id="career-cards-heading">Your saved details</h2>
            <p>Select Edit to open just the information you want to update.</p>
          </div>
          <StatusBadge variant="success">Saved profile</StatusBadge>
        </div>
        <div className="client-profile-section-grid">
          {sections.map(section=><article key={section.id} className="client-profile-section-card">
            <div><h3 className="type-heading-3">{section.title}</h3>
              <p className="type-supporting">{section.subtitle}</p>
              <p className="client-profile-section-preview">{previews[section.id]}</p>
              <small>{counts[section.id]? `${counts[section.id]} saved ${counts[section.id]===1?"entry":"entries"}`:"Needs information"}</small>
            </div>
            <Link href={`/client/career-profile?edit=${section.id}`} className="type-button dashboard-text-link">Edit</Link>
          </article>)}
        </div>
      </section>}
      <section className="client-profile-extras dashboard-workspace-panel">
        <div><h2 className="type-heading-3">Application preferences and uploads</h2>
          <p className="type-supporting">Manage the countries you are applying to, current resume file, and regional photo consent separately from your verified career history.</p>
        </div>
        <div className="client-outcome-actions">
          <Link href="/client/regional-intake" className="type-button dashboard-text-link">Application preferences</Link>
          <Link href="/client/profile" className="type-button dashboard-text-link">Resume & photo uploads</Link>
        </div>
      </section>
    </>}
  </div>;
}
