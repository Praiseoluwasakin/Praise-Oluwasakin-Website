import { requireAdmin } from "@/lib/auth";
import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import {
  validateProjectFields,
  validateProjectId,
} from "@/lib/projects/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "PATCH, DELETE");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use PATCH or DELETE." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: true }))) return;

  try {
    const projectId = validateProjectId(req.query.projectId);
    if (req.method === "DELETE") {
      const data = await callAppsScript(
        { action: "deleteProject", project_id: projectId },
        { admin: true },
      );
      return res.status(200).json({ ok: true, data });
    }

    const project = validateProjectFields(
      { ...req.body, project_id: projectId },
      { updating: true },
    );
    const data = await callAppsScript(
      { action: "updateProject", ...project },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
