import { z } from "zod";
import { intake, listing } from "@/lib/rules";
const get: Record<string, string> = {
  personal:
    "Download your profile, preferences, chat history and enquiry stages",
  properties:
    "Public inventory, 12 per page. Query by q, page, type, city, beds, baths, min, max, purpose, status and sort.",
  suggest: "Address autocomplete using q",
  preferences: "Session status and current shortlist",
  brochure: "Text brochure by listing id",
  download: "Private document link by id",
  export: "Manager lead CSV or Excel with format=xlsx",
};
const post: Record<string, string> = {
  clear: "Clear personal history with confirm=true",
  brand: "Admin update office name",
  webhook: "Signed lead intake. See README for HMAC headers.",
  leads: "Submit a consented enquiry",
  import: "Manager batch of up to 150 leads in rows",
  subscribe: "Email, optional channel and phone, consent set to on",
  unsubscribe: "Disable a subscription by token",
  chat: "Query q and UUID thread",
  preferences: "Toggle kind Saved, Compare or Search by key, optional data",
  profile: "Update name and bio",
  mfa: "Begin setup or verify secret and code",
  document: "Upload private PDF with name and base64 bytes",
  users: "Administrator account management",
  properties: "Publish or edit by id. Archive with id and remove=true",
  move: "Update lead id and stage",
  note: "Add activity action and text by lead id",
  assign: "Assign lead id to agentId",
  complete: "Complete lead id activity item",
  withdraw: "Withdraw contact consent by lead id",
  content: "Upsert CMS entry by kind and slug",
  campaign: "Schedule opted-in campaign",
  pause: "Stop campaign by id",
  sync: "Run approved feed import",
};
export function GET() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [method, entries] of Object.entries({ get, post })) {
    for (const [k, summary] of Object.entries(entries)) {
      const schema =
        k === "leads"
          ? z.toJSONSchema(intake, { io: "input", unrepresentable: "any" })
          : k === "properties"
            ? {
                oneOf: [
                  z.toJSONSchema(listing, {
                    io: "input",
                    unrepresentable: "any",
                  }),
                  { type: "object", required: ["id", "remove"] },
                ],
              }
            : { type: "object" };
      const path = "/" + k;
      paths[path] ??= {};
      paths[path][method] = {
        summary,
        operationId: method + "_" + k,
        ...(method === "post"
          ? {
              requestBody: {
                required: true,
                content: { "application/json": { schema } },
              },
            }
          : {}),
        responses: {
          "200": { description: "Success" },
          "400": { description: "Check input and request origin" },
          "401": { description: "Sign in" },
          "403": { description: "Insufficient permissions" },
          "422": { description: "Invalid fields" },
          "429": { description: "Rate limited" },
        },
      };
    }
  }
  return Response.json({
    openapi: "3.1.0",
    info: {
      title: "Harbour",
      version: "1.0.0",
      description:
        "Use browser sessions via Auth.js. POST requires a matching Origin and JSON.",
    },
    servers: [{ url: "/api/v1" }],
    paths,
  });
}
