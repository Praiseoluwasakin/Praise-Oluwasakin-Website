import { requireAdmin } from "@/lib/auth";
import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import {
  readProjectQuery,
  validateProjectFields,
} from "@/lib/projects/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET or POST." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: req.method === "POST" }))) return;

  try {
    if (req.method === "GET") {
      const filters = readProjectQuery(req.query);
      const data = await callAppsScript(
        { action: "getProjects", ...filters },
        { admin: true },
      );
      return res.status(200).json({ ok: true, data });
    }

    const project = validateProjectFields(req.body);
    const data = await callAppsScript(
      { action: "createProject", ...project },
      { admin: true },
    );
    return res.status(201).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
