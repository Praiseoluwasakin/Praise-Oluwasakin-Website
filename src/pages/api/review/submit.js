import { sendApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import { enforceSubmissionRateLimit } from "@/lib/reviews/rate-limit";
import { validateReviewInput, validateToken } from "@/lib/reviews/validation";

export const config = {
  api: { bodyParser: { sizeLimit: "32kb" } },
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." },
    });
  }

  try {
    enforceSubmissionRateLimit(req);
    const token = validateToken(req.body?.token);
    const review = validateReviewInput(req.body);
    const data = await callAppsScript({
      action: "submitReview",
      token,
      ...review,
    });
    return res.status(201).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
