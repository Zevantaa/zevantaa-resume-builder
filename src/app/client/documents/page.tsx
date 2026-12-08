import { ClientDocumentWorkspace, type DocumentTab } from "@/features/client-portal/client-document-workspace";

export default async function ClientDocumentsPage({ searchParams }: {
  searchParams: Promise<{tab?:string}>;
}) {
  const requested=(await searchParams).tab;
  const selectedTab:DocumentTab=requested==="letters"||requested==="history"?requested:"resumes";
  return <ClientDocumentWorkspace selectedTab={selectedTab}/>;
}
