import { requireAdmin } from "@/lib/auth";
import { sendApiError, ApiError } from "@/lib/reviews/api-errors";
import { callAppsScript } from "@/lib/reviews/google-apps-script";
import { readPagination } from "@/lib/reviews/validation";

const REVIEW_STATUSES = new Set(["pending", "approved", "rejected"]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." },
    });
  }
  if (!(await requireAdmin(req, res))) return;

  try {
    const { limit, offset } = readPagination(req.query);
    const approvalStatus = req.query.approval_status;
    if (
      approvalStatus &&
      (typeof approvalStatus !== "string" || !REVIEW_STATUSES.has(approvalStatus))
    ) {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Review status must be pending, approved, or rejected.",
        400,
      );
    }

    const data = await callAppsScript(
      {
        action: "adminListReviews",
        ...(approvalStatus ? { approval_status: approvalStatus } : {}),
        limit,
        offset,
      },
      { admin: true },
    );
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    return sendApiError(res, error);
  }
}
