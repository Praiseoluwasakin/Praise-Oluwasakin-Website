const STATUS_BY_CODE = {
  INVALID_REQUEST: 400,
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 502,
  NOT_FOUND: 404,
  DUPLICATE_TOKEN: 409,
  ALREADY_SUBMITTED: 409,
  INVALID_TRANSITION: 409,
  INVITATION_EXPIRED: 410,
  INVITATION_REVOKED: 410,
  RATE_LIMITED: 429,
  DUPLICATE_SLUG: 409,
  PROJECT_NOT_PUBLISHABLE: 422,
  COVER_IMAGE_REQUIRED: 422,
  IMAGE_TOO_LARGE: 413,
  UNSUPPORTED_IMAGE_TYPE: 415,
  INVALID_IMAGE_DATA: 400,
  IMAGE_NOT_FOUND: 404,
  DRIVE_SHARING_DISABLED: 502,
  DRIVE_UPLOAD_FAILED: 502,
};

const SAFE_MESSAGES = {
  INVALID_REQUEST: "The request is invalid.",
  VALIDATION_ERROR: "Check the submitted fields and try again.",
  UNAUTHORIZED: "The review service is not configured correctly.",
  NOT_FOUND: "The requested record was not found.",
  DUPLICATE_TOKEN: "A duplicate invitation token was generated. Please retry.",
  ALREADY_SUBMITTED: "This invitation has already received a review.",
  INVALID_TRANSITION: "This record can no longer be changed in that way.",
  INVITATION_EXPIRED: "This invitation has expired.",
  INVITATION_REVOKED: "This invitation is no longer available.",
  RATE_LIMITED: "Too many submissions. Please try again later.",
  DUPLICATE_SLUG: "That project slug is already in use.",
  PROJECT_NOT_PUBLISHABLE: "Complete the required project fields before publishing.",
  COVER_IMAGE_REQUIRED: "Add a cover image before publishing this project.",
  IMAGE_TOO_LARGE: "The image is larger than the allowed upload size.",
  UNSUPPORTED_IMAGE_TYPE: "Use a JPEG, PNG, or WebP image.",
  INVALID_IMAGE_DATA: "The image could not be processed.",
  IMAGE_NOT_FOUND: "The project image was not found.",
  DRIVE_SHARING_DISABLED: "Google Drive cannot make this image publicly viewable.",
  DRIVE_UPLOAD_FAILED: "The image could not be saved to Google Drive.",
};

export class ApiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export class AppsScriptError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AppsScriptError";
    this.code = code;
  }
}

export function sendApiError(res, error) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      ok: false,
      error: { code: error.code, message: error.message },
    });
  }

  if (error instanceof AppsScriptError) {
    const status = STATUS_BY_CODE[error.code] || 502;
    return res.status(status).json({
      ok: false,
      error: {
        code: STATUS_BY_CODE[error.code] ? error.code : "UPSTREAM_ERROR",
        message:
          SAFE_MESSAGES[error.code] || "The review service is temporarily unavailable.",
      },
    });
  }

  console.error("Review API failure:", error);
  return res.status(502).json({
    ok: false,
    error: {
      code: "UPSTREAM_ERROR",
      message: "The review service is temporarily unavailable.",
    },
  });
}
