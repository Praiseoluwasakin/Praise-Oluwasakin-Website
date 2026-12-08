import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import { validateToken } from "@/lib/reviews/validation";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." },
    });
  }

  try {
    const token = validateToken(req.query.token);
    const data = await callAppsScript({ action: "validateInvitation", token });
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
