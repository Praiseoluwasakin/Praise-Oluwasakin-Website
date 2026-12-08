import { requireAdmin } from "@/lib/auth";
import { sendApiError, ApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import {
  readImageDelete,
  validateImageUpload,
} from "@/lib/projects/validation";

export const config = {
  api: { bodyParser: { sizeLimit: "8mb" } },
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["POST", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "POST, DELETE");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use POST or DELETE." },
    });
  }
  if (!(await requireAdmin(req, res, { mutation: true }))) return;

  try {
    if (req.method === "POST") {
      const image = validateImageUpload(req.body);
      const data = await callAppsScript(
        { action: "uploadProjectImage", ...image },
        { admin: true, timeoutMs: 45000 },
      );
      return res.status(201).json({ ok: true, data });
    }

    const image = readImageDelete(req.body);
    const data = await callAppsScript(
      { action: "deleteProjectImage", ...image },
      { admin: true, timeoutMs: 30000 },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return sendApiError(
        res,
        new ApiError("IMAGE_TOO_LARGE", "Image request exceeds the upload limit.", 413),
      );
    }
    return sendApiError(res, error);
  }
}
