// Tells the page whether to show the notice of Haq Airline Beta. It opens nothing itself.
import { FLIGHT_CANCELLATION as RULE, mayTryBeta } from "../../../lib/register/rules.ts";

export async function GET(request: Request) {
  request.headers.get("host"); // Read first, so this is never answered from a build-time copy.
  return Response.json({ airline: mayTryBeta(RULE) }, { headers: { "Cache-Control": "no-store" } });
}
