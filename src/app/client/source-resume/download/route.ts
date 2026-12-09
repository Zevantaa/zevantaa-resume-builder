import { downloadCurrentClientSourceResume } from "@/features/document-generation/current-client-resume-service";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request):Promise<Response>{
  const sourceId=new URL(request.url).searchParams.get("source")??"";
  const source=await downloadCurrentClientSourceResume(sourceId);
  const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff"};
  if(!source)return new Response("Original resume unavailable. Reload your review.",{status:404,headers});
  // User uploads are untrusted; never render them inline under the application origin.
  return new Response(new Uint8Array(source.bytes),{headers:{...headers,
    "Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="original-resume.${source.sourceExtension}"`,
    "Content-Length":String(source.bytes.byteLength),"Cross-Origin-Resource-Policy":"same-origin"}});
}
