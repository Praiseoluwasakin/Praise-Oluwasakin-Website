import { ApiError } from "./api-errors";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attemptsByAddress = new Map();

export function enforceSubmissionRateLimit(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  const address =
    (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)
      ?.split(",")[0]
      ?.trim() || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const existing = attemptsByAddress.get(address);

  if (!existing || now - existing.startedAt >= WINDOW_MS) {
    attemptsByAddress.set(address, { startedAt: now, count: 1 });
    return;
  }

  if (existing.count >= MAX_ATTEMPTS) {
    throw new ApiError("RATE_LIMITED", "Too many submissions. Try again later.", 429);
  }

  existing.count += 1;
  if (attemptsByAddress.size > 5000) {
    for (const [key, value] of attemptsByAddress) {
      if (now - value.startedAt >= WINDOW_MS) attemptsByAddress.delete(key);
    }
  }
}
