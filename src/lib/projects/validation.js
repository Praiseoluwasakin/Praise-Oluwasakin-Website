import { ApiError } from "@/lib/reviews/api-errors";
import { randomUUID } from "node:crypto";

const PROJECT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_BASE64_LENGTH = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
const MAX_GALLERY_IMAGES = 12;

function text(value, field, { min = 0, max, optional = false } = {}) {
  if (optional && (value === undefined || value === null)) return "";
  if (typeof value !== "string") {
    throw new ApiError("VALIDATION_ERROR", `${field} must be text.`, 400);
  }
  const clean = value.trim();
  if (clean.length < min || clean.length > max || /[\u0000-\u001f\u007f]/.test(clean)) {
    throw new ApiError(
      "VALIDATION_ERROR",
      `${field} must be between ${min} and ${max} characters.`,
      400,
    );
  }
  return clean;
}

function safeUrl(value, field, { optional = true, github = false } = {}) {
  const clean = text(value, field, { max: 2048, optional });
  if (!clean && optional) return "";
  let url;
  try {
    url = new URL(clean);
  } catch {
    throw new ApiError("VALIDATION_ERROR", `${field} must be a valid HTTPS URL.`, 400);
  }
  if (
    url.protocol !== "https:" ||
    (github && !["github.com", "www.github.com"].includes(url.hostname.toLowerCase()))
  ) {
    throw new ApiError("VALIDATION_ERROR", `${field} must be a valid HTTPS URL.`, 400);
  }
  return url.toString();
}

function validateImageBytes(base64, mimeType) {
  const bytes = Buffer.from(base64, "base64");
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).equals(bytes.subarray(0, 8));
  const isWebp =
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";

  if (
    (mimeType === "image/jpeg" && !isJpeg) ||
    (mimeType === "image/png" && !isPng) ||
    (mimeType === "image/webp" && !isWebp)
  ) {
    throw new ApiError("INVALID_IMAGE_DATA", "Image content does not match its file type.", 400);
  }
  return bytes.length;
}

export function validateProjectId(id) {
  if (typeof id !== "string" || !PROJECT_ID_PATTERN.test(id)) {
    throw new ApiError("NOT_FOUND", "Project not found.", 404);
  }
  return id;
}

export function validateImageId(id) {
  if (typeof id !== "string" || !IMAGE_ID_PATTERN.test(id)) {
    throw new ApiError("IMAGE_NOT_FOUND", "Project image not found.", 404);
  }
  return id;
}

export function validateProjectSlug(slug) {
  if (
    typeof slug !== "string" ||
    slug.length > 100 ||
    !SLUG_PATTERN.test(slug)
  ) {
    throw new ApiError("NOT_FOUND", "Project not found.", 404);
  }
  return slug;
}

export function validateProjectFields(body, { updating = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
  }

  const title = text(body.title, "Title", { min: 1, max: 160 });
  const slug = text(body.slug, "Slug", { min: 1, max: 100 }).toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Slug must contain lowercase letters, numbers, and single hyphens.",
      400,
    );
  }

  if (!Array.isArray(body.technologies) || body.technologies.length > 30) {
    throw new ApiError("VALIDATION_ERROR", "Add up to 30 technology tags.", 400);
  }
  const technologies = [
    ...new Set(
      body.technologies.map((item) => text(item, "Technology", { min: 1, max: 50 })),
    ),
  ];

  const displayOrder =
    body.display_order === undefined && updating
      ? undefined
      : Number(body.display_order);
  if (
    displayOrder !== undefined &&
    (!Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 100000)
  ) {
    throw new ApiError("VALIDATION_ERROR", "Display order must be a non-negative integer.", 400);
  }

  const featured = body.featured;
  if (featured !== undefined && typeof featured !== "boolean") {
    throw new ApiError("VALIDATION_ERROR", "Featured must be true or false.", 400);
  }

  const result = {
    title,
    slug,
    short_description: text(body.short_description, "Short description", {
      min: 1,
      max: 300,
    }),
    full_description: text(body.full_description, "Full description", {
      max: 10000,
      optional: true,
    }),
    category: text(body.category, "Category", { min: 1, max: 80 }),
    technologies,
    live_url: safeUrl(body.live_url, "Live URL"),
    github_url: safeUrl(body.github_url, "GitHub URL", { github: true }),
    featured: featured ?? false,
    ...(displayOrder !== undefined ? { display_order: displayOrder } : {}),
  };

  if (updating) {
    result.project_id = validateProjectId(body.project_id);
    if (body.cover_image_id !== undefined) {
      result.cover_image_id = validateImageId(body.cover_image_id);
    }
  }
  return result;
}

export function readProjectQuery(query = {}) {
  const limit = Number(query.limit || 100);
  const offset = Number(query.offset || 0);
  const status = query.status || "";

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 100000
  ) {
    throw new ApiError("VALIDATION_ERROR", "Pagination values are invalid.", 400);
  }
  if (status && !["draft", "published"].includes(status)) {
    throw new ApiError("VALIDATION_ERROR", "Status must be draft or published.", 400);
  }

  return {
    limit,
    offset,
    ...(status ? { status } : {}),
    ...(query.category ? { category: text(query.category, "Category", { max: 80 }) } : {}),
    ...(query.search ? { search: text(query.search, "Search", { max: 120 }) } : {}),
  };
}

export function validateProjectStatus(status) {
  if (!["draft", "published"].includes(status)) {
    throw new ApiError("VALIDATION_ERROR", "Status must be draft or published.", 400);
  }
  return status;
}

export function validateOrder(body) {
  if (
    !body ||
    !Array.isArray(body.ordered_project_ids) ||
    body.ordered_project_ids.length > 1000
  ) {
    throw new ApiError("VALIDATION_ERROR", "A valid project order is required.", 400);
  }
  const ids = body.ordered_project_ids.map(validateProjectId);
  if (new Set(ids).size !== ids.length) {
    throw new ApiError("VALIDATION_ERROR", "Project IDs must not be duplicated.", 400);
  }
  return ids;
}

export function validateImageUpload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
  }
  const projectId = validateProjectId(body.project_id);
  const filename = text(body.filename, "Filename", { min: 1, max: 180 });
  const mimeType = body.mime_type;
  if (typeof mimeType !== "string" || !IMAGE_TYPES.has(mimeType)) {
    throw new ApiError("UNSUPPORTED_IMAGE_TYPE", "Use a JPEG, PNG, or WebP image.", 415);
  }
  if (
    typeof body.content_base64 !== "string" ||
    body.content_base64.length === 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(body.content_base64) ||
    body.content_base64.length % 4 !== 0
  ) {
    throw new ApiError("INVALID_IMAGE_DATA", "Image data is invalid.", 400);
  }
  if (body.content_base64.length > MAX_BASE64_LENGTH) {
    throw new ApiError("IMAGE_TOO_LARGE", "Image size must not exceed 4 MiB.", 413);
  }
  const encoded = body.content_base64;
  if (Buffer.from(encoded, "base64").toString("base64") !== encoded) {
    throw new ApiError("INVALID_IMAGE_DATA", "Image data is invalid.", 400);
  }
  const decodedSize = validateImageBytes(encoded, mimeType);
  if (decodedSize === 0 || decodedSize > MAX_IMAGE_BYTES) {
    throw new ApiError("IMAGE_TOO_LARGE", "Image size must not exceed 4 MiB.", 413);
  }
  if (!["cover", "gallery"].includes(body.image_role)) {
    throw new ApiError("VALIDATION_ERROR", "Image role must be cover or gallery.", 400);
  }
  const displayOrder = Number(body.display_order);
  if (
    !Number.isInteger(displayOrder) ||
    displayOrder < (body.image_role === "cover" ? 0 : 1) ||
    displayOrder > MAX_GALLERY_IMAGES
  ) {
    throw new ApiError("VALIDATION_ERROR", "Image order is invalid.", 400);
  }

  const uploadId = body.upload_id || randomUUID();
  if (
    typeof uploadId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uploadId)
  ) {
    throw new ApiError("VALIDATION_ERROR", "Upload ID must be a UUID.", 400);
  }

  return {
    upload_id: uploadId,
    project_id: projectId,
    filename,
    mime_type: mimeType,
    content_base64: body.content_base64,
    image_role: body.image_role,
    display_order: displayOrder,
    alt_text: text(body.alt_text, "Alt text", { max: 250, optional: true }),
  };
}

export function readImageDelete(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "A JSON object is required.", 400);
  }
  return {
    image_id: validateImageId(body.image_id),
    ...(body.project_id ? { project_id: validateProjectId(body.project_id) } : {}),
  };
}
