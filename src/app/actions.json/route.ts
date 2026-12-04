import { ACTIONS_CORS_HEADERS } from "@/lib/actions";

/**
 * Maps website URLs to Action endpoints, so a plain hunch link to a market
 * (/m/<id>) unfurls as a Blink in wallets and on X.
 */
export function GET() {
  return Response.json(
    {
      rules: [
        { pathPattern: "/m/*", apiPath: "/api/actions/m/*" },
        { pathPattern: "/create", apiPath: "/api/actions/create" },
        { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
      ],
    },
    { headers: ACTIONS_CORS_HEADERS },
  );
}

export const OPTIONS = GET;
