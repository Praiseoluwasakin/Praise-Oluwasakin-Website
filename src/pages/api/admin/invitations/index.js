import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { sendApiError, ApiError, AppsScriptError } from "@/lib/reviews/api-errors";
import {
  callAppsScript,
  publicSiteUrl,
} from "@/lib/reviews/google-apps-script";
import {
  readPagination,
  validateInvitationInput,
} from "@/lib/reviews/validation";

export const config = {
  api: { bodyParser: { sizeLimit: "8kb" } },
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const isMutation = req.method === "POST";
  if (!(await requireAdmin(req, res, { mutation: isMutation }))) return;

  try {
    if (req.method === "GET") {
      const { limit, offset } = readPagination(req.query);
      const data = await callAppsScript(
        { action: "adminListInvitations", limit, offset },
        { admin: true },
      );
      return res.status(200).json({
        ok: true,
        data: {
          ...data,
          invitations: data.invitations.map((invitation) => ({
            ...invitation,
            review_url: publicSiteUrl(
              `/review/${encodeURIComponent(invitation.token)}`,
            ),
          })),
        },
      });
    }

    if (req.method === "POST") {
      const fields = validateInvitationInput(req.body);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const token = randomBytes(32).toString("base64url");
        try {
          const data = await callAppsScript(
            { action: "createInvitation", token, ...fields },
            { admin: true },
          );
          return res.status(201).json({
            ok: true,
            data: {
              ...data,
              invitation: {
                ...data.invitation,
                review_url: publicSiteUrl(
                  `/review/${encodeURIComponent(token)}`,
                ),
              },
            },
          });
        } catch (error) {
          if (!(error instanceof AppsScriptError) || error.code !== "DUPLICATE_TOKEN") {
            throw error;
          }
        }
      }

      throw new ApiError(
        "DUPLICATE_TOKEN",
        "Could not create a unique invitation. Please retry.",
        503,
      );
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET or POST." },
    });
  } catch (error) {
    return sendApiError(res, error);
  }
}
