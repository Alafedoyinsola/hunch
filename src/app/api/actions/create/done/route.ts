import { actionJson, actionOptions, type CompletedAction } from "@/lib/actions";
import { siteUrl } from "@/lib/config";
import { touchRegistry } from "@/lib/server/chain";

export const OPTIONS = actionOptions;

export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  touchRegistry();
  const link = `${siteUrl()}/m/${id}`;
  const body: CompletedAction = {
    type: "completed",
    icon: `${siteUrl()}/api/img/create`,
    title: "Your market is live.",
    description: `Share it anywhere, it unfurls as a Blink: ${link}`,
    label: "Created",
  };
  return actionJson(body);
}
