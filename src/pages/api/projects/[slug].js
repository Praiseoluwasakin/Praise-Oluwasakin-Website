import { sendApiError } from "@/lib/reviews/api-errors";
import { getPublishedProjectBySlug } from "@/lib/projects/server";
import { validateProjectSlug } from "@/lib/projects/validation";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." },
    });
  }

  try {
    const slug = validateProjectSlug(req.query.slug);
    const data = await getPublishedProjectBySlug(slug);
    if (!data) {
      return res.status(404).json({
        ok: false,
        error: { code: "NOT_FOUND", message: "Project not found." },
      });
    }
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ ok: true, data: { project: data } });
  } catch (error) {
    return sendApiError(res, error);
  }
}
