import { requireAdmin } from "@/lib/auth";
import { sendApiError, ApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";

const REVIEW_ID_PATTERN = /^[0-9a-f-]{36}$/i;
const REVIEW_STATUSES = new Set(["approved", "rejected"]);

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
    const reviewId = req.query.reviewId;
    const approvalStatus = req.body?.approval_status;
    if (typeof reviewId !== "string" || !REVIEW_ID_PATTERN.test(reviewId)) {
      throw new ApiError("NOT_FOUND", "Review not found.", 404);
    }
    if (typeof approvalStatus !== "string" || !REVIEW_STATUSES.has(approvalStatus)) {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Review status must be approved or rejected.",
        400,
      );
    }

    const data = await callAppsScript(
      {
        action: "adminSetReviewStatus",
        review_id: reviewId,
        approval_status: approvalStatus,
      },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
