import { sendApiError } from "@/lib/reviews/api-errors";
import { getPublishedProjects } from "@/lib/projects/server";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      ok: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." },
    });
  }

  try {
    const projects = await getPublishedProjects();
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ ok: true, data: { projects } });
  } catch (error) {
    return sendApiError(res, error);
  }
}
