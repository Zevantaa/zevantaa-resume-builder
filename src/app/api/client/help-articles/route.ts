import { getPublishedHelpArticles } from "@/features/help-desk/help-service";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const articles = await getPublishedHelpArticles("client");
    return Response.json({articles},{headers:{"Cache-Control":"private, no-store"}});
  } catch {
    return Response.json({error:"Help unavailable"},{status:403,headers:{"Cache-Control":"private, no-store"}});
  }
}
