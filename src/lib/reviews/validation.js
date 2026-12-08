import { ApiError } from "./api-errors";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function readText(value, field, { min = 1, max, optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === "")) {
    return "";
  }

  if (typeof value !== "string") {
    throw new ApiError("VALIDATION_ERROR", `${field} must be text.`, 400);
  }

  const normalized = value.trim();
  if (
    normalized.length < min ||
    normalized.length > max ||
    CONTROL_CHARACTERS.test(normalized)
  ) {
    throw new ApiError(
      "VALIDATION_ERROR",
      `${field} must be between ${min} and ${max} characters.`,
      400,
    );
  }

  return normalized;
}

export function validateToken(token) {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
    throw new ApiError("NOT_FOUND", "This invitation is not available.", 404);
  }
  return token;
}

export function validateInvitationInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
  }

  return {
    brand: readText(body.brand, "Brand", { max: 120 }),
    role: readText(body.role, "Role", { max: 120 }),
    project_description: readText(body.project_description, "Project description", {
      min: 0,
      max: 1000,
      optional: true,
    }),
  };
}

export function validateReviewInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
  }
  if ("brand" in body || "role" in body || "project_description" in body) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Invitation details cannot be submitted with a review.",
      400,
    );
  }

  const clientName = readText(body.client_name, "Full name", { max: 120 });
  const clientPosition = readText(body.client_position, "Position", { max: 120 });
  const review = readText(body.review, "Review", { min: 20, max: 3000 });
  const rating = body.rating;

  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError("VALIDATION_ERROR", "Rating must be a whole number from 1 to 5.", 400);
  }
  if (body.website !== undefined && body.website !== "") {
    throw new ApiError("VALIDATION_ERROR", "The form could not be submitted.", 400);
  }

  return {
    client_name: clientName,
    client_position: clientPosition,
    review,
    rating,
    website: "",
  };
}

export function readPagination(query) {
  const limitValue = Number(query.limit || 50);
  const offsetValue = Number(query.offset || 0);

  if (
    !Number.isInteger(limitValue) ||
    limitValue < 1 ||
    limitValue > 100 ||
    !Number.isInteger(offsetValue) ||
    offsetValue < 0 ||
    offsetValue > 100000
  ) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Pagination limit must be 1–100 and offset must be non-negative.",
      400,
    );
  }

  return { limit: limitValue, offset: offsetValue };
}
