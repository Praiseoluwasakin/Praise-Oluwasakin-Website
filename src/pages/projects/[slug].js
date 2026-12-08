import fs from "fs";
import path from "path";
import { NextSeo } from "next-seo";
import { AppsScriptError } from "@/lib/reviews/api-errors";
import { getPublishedProjectBySlug, PROJECT_CMS_ENABLED } from "@/lib/projects/server";

export default function ProjectPage({ project, loadError }) {
  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Project not found
      </div>
    );
  }

  const projectUrl = `https://praise-oluwasakin-website.vercel.app/projects/${project.slug}`;
  const coverImage = project.cover_image_url || project.image || "";
  const description =
    project.short_description || project.desc || project.description || "";
  const liveUrl = project.live_url || project.url || "";
  const gallery = project.images || [];
  const technologies = project.technologies || project.tags || [];

  return (
    <>
      <NextSeo
        title={`${project.title} — Praise Oluwasakin`}
        description={description}
        canonical={projectUrl}
        openGraph={{
          url: projectUrl,
          title: `${project.title} — Praise Oluwasakin`,
          description,
          images: coverImage
            ? [
                {
                  url: coverImage.startsWith("/")
                    ? `https://praise-oluwasakin-website.vercel.app${coverImage}`
                    : coverImage,
                  alt: project.title,
                },
              ]
            : undefined,
        }}
        additionalMetaTags={[
          {
            name: "keywords",
            content: `${project.title}, Praise Oluwasakin, Frontend Developer, Shopify Developer, Portfolio`,
          },
          { name: "author", content: "Praise Ibukunoluwa Oluwasakin" },
        ]}
      />

      <main className="min-h-screen py-12 px-6">
        <div className="max-w-4xl mx-auto">
          {loadError && (
            <p className="mb-5 border border-architectural p-3 font-body text-sm text-accent" role="status">
              The project catalogue is temporarily unavailable. Showing saved project details.
            </p>
          )}
          <h1 className="text-3xl md:text-4xl font-bold">{project.title}</h1>
          <p className="text-gray-600 mt-2">{description}</p>

          {coverImage && (
            <div className="mt-6 w-full h-64 relative rounded-lg overflow-hidden bg-slate-100">
              <img
                src={coverImage}
                alt={project.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
          )}

          {project.full_description && (
            <div className="mt-6 whitespace-pre-line leading-relaxed">
              {project.full_description}
            </div>
          )}

          {technologies.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {technologies.map((technology) => (
                <span key={technology} className="border border-architectural px-3 py-1 text-sm">
                  {technology}
                </span>
              ))}
            </div>
          )}

          {gallery.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
              {gallery.map((image) => (
                <img
                  key={image.image_id}
                  src={image.image_url}
                  alt={image.alt_text || project.title}
                  className="h-40 w-full rounded-lg object-cover"
                  loading="lazy"
                />
              ))}
            </div>
          )}

          {liveUrl && (
            <div className="mt-6">
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block bg-slate-900 text-white px-4 py-2 rounded-md"
              >
                Visit live site
              </a>
            </div>
          )}

          {project.github_url && (
            <div className="mt-4">
              <a
                href={project.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block border border-brand-navy px-4 py-2"
              >
                View GitHub repository
              </a>
            </div>
          )}
        </div>
      </main>
    </>
  );
}

function readLegacyProject(slug) {
  const file = path.join(process.cwd(), "src", "data", "projects.json");
  const projects = JSON.parse(fs.readFileSync(file, "utf8"));
  const project = projects.find((item) => item.slug === slug);
  if (!project) return null;
  return {
    ...project,
    url:
      typeof project.url === "string"
        ? project.url.replace(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/, "$2")
        : project.url,
    technologies: project.tags || [],
    images: [],
  };
}

export async function getServerSideProps({ params }) {
  if (!PROJECT_CMS_ENABLED) {
    const project = readLegacyProject(params.slug);
    return project ? { props: { project, loadError: false } } : { notFound: true };
  }

  try {
    const project = await getPublishedProjectBySlug(params.slug);
    if (!project) return { notFound: true };
    return {
      props: {
        project: {
          ...project,
          desc: project.short_description,
          image: project.cover_image_url || "",
          url: project.live_url || "",
          technologies: project.technologies || [],
          images: project.images || [],
        },
        loadError: false,
      },
    };
  } catch (error) {
    if (!(error instanceof AppsScriptError && error.code === "NOT_FOUND")) {
      console.error("Could not load published project details:", error);
    }
    const project = readLegacyProject(params.slug);
    if (!project) return { notFound: true };
    return {
      props: {
        project,
        loadError: !(error instanceof AppsScriptError && error.code === "NOT_FOUND"),
      },
    };
  }
}
