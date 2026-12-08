import { requireAdmin } from "@/lib/auth";
import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import { validateOrder } from "@/lib/projects/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: true }))) return;

  try {
    const orderedProjectIds = validateOrder(req.body);
    const data = await callAppsScript(
      { action: "updateProjectOrder", ordered_project_ids: orderedProjectIds },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
