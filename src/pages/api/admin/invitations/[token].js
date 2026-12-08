import { requireAdmin } from "@/lib/auth";
import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import { validateToken } from "@/lib/reviews/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "DELETE") {
    res.setHeader("Allow", "DELETE");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use DELETE." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: true }))) return;

  try {
    const token = validateToken(req.query.token);
    const data = await callAppsScript(
      { action: "adminRevokeInvitation", token },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
