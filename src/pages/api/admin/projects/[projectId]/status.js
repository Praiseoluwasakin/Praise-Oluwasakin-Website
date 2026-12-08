import { requireAdmin } from "@/lib/auth";
import { sendApiError, ApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import {
  validateProjectId,
  validateProjectStatus,
} from "@/lib/projects/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use PATCH." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: true }))) return;

  try {
    const projectId = validateProjectId(req.query.projectId);
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
    }
    const status = validateProjectStatus(req.body.status);
    const data = await callAppsScript(
      { action: "updateProjectStatus", project_id: projectId, status },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
