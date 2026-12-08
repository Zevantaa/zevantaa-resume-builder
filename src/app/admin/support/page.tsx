import { PageHeader } from "@/components/ui";
import { updateHelpRequestAction } from "@/features/help-desk/help-actions";
import { getAdminHelpRequests } from "@/features/help-desk/help-service";
export const dynamic="force-dynamic";
export default async function AdminSupportPage({searchParams}:{
  searchParams:Promise<{result?:string}>
}){
  const [requests,params]=await Promise.all([getAdminHelpRequests(),searchParams]);
  const open=requests.filter(item=>item.status!=="resolved").length;
  return <div className="dashboard-page layout-stack">
    <PageHeader eyebrow="Help Desk administration" title="Support requests"
      description="Review unresolved client questions, respond directly and identify subjects for new Knowledge Desk articles."/>
    {params.result==="saved"&&<p role="status">Support request updated.</p>}
    {params.result==="invalid"&&<p role="alert">The update was invalid or could not be saved.</p>}
    <section className="dashboard-workspace-panel layout-stack">
      <h2 className="type-heading-3">Support queue · {open} unresolved</h2>
      {!requests.length&&<p>No support requests yet.</p>}
      {requests.map(item=><article key={item.id} className="regional-subcard layout-stack">
        <h3 className="type-heading-3">{item.subject}</h3>
        <small>{item.category} · {item.status} · {new Date(item.created_at).toLocaleDateString("en-IN")}</small>
        <p>{item.description}</p>
        <p className="type-supporting">Linked client profile: <code>{item.candidate_profile_id}</code></p>
        <form action={updateHelpRequestAction} className="layout-stack">
          <input type="hidden" name="id" value={item.id}/>
          <label className="regional-field">Response to client
            <textarea name="reply" defaultValue={item.admin_reply??""} rows={3} maxLength={3000}/>
          </label>
          <label className="regional-field">Case status
            <select name="status" defaultValue={item.status}>
              <option value="open">Open</option>
              <option value="in-progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
          <button type="submit" className="type-button dashboard-primary-link">Save response and status</button>
        </form>
      </article>)}
    </section>
  </div>;
}
