import { callAppsScript } from "@/lib/reviews/google-apps-script";

export const PROJECT_CMS_ENABLED =
  process.env.PROJECTS_CMS_ENABLED === "true";

const PUBLIC_PROJECT_FIELDS = [
  "project_id",
  "title",
  "slug",
  "short_description",
  "full_description",
  "category",
  "technologies",
  "live_url",
  "github_url",
  "cover_image_url",
  "featured",
  "display_order",
  "images",
];

function safeDriveImageUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      url.hostname === "drive.google.com" &&
      url.pathname === "/uc" &&
      url.searchParams.get("export") === "view" &&
      url.searchParams.has("id")
    ) {
      return url.toString();
    }
  } catch {
    return "";
  }
  return "";
}

function safeHttpsUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function publicProject(project) {
  if (!project || (project.status && project.status !== "published")) return null;
  const safeProject = Object.fromEntries(
    PUBLIC_PROJECT_FIELDS
      .filter((field) => Object.hasOwn(project, field))
      .map((field) => [field, project[field]]),
  );
  safeProject.cover_image_url = safeDriveImageUrl(safeProject.cover_image_url);
  safeProject.live_url = safeHttpsUrl(safeProject.live_url);
  safeProject.github_url = safeHttpsUrl(safeProject.github_url);
  if (Array.isArray(safeProject.images)) {
    safeProject.images = safeProject.images.map((image) => ({
      image_id: image.image_id,
      image_url: safeDriveImageUrl(image.image_url),
      alt_text: image.alt_text,
      display_order: image.display_order,
    })).filter((image) => image.image_url);
  } else {
    safeProject.images = [];
  }
  return safeProject;
}

export async function getPublishedProjects() {
  const data = await callAppsScript({ action: "getProjects" });
  if (!Array.isArray(data.projects)) {
    throw new Error("The Apps Script project list response is invalid.");
  }
  return data.projects.map(publicProject).filter(Boolean);
}

export async function getPublishedProjectBySlug(slug) {
  const data = await callAppsScript({
    action: "getProjectBySlug",
    slug,
  });
  return publicProject(data.project);
}
