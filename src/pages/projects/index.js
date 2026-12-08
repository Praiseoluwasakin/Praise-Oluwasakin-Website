// pages/projects/index.js
import Link from "next/link";
import { NextSeo } from "next-seo";
import fs from "fs";
import path from "path";
import { getPublishedProjects, PROJECT_CMS_ENABLED } from "@/lib/projects/server";
import { mergeProjects } from "@/lib/projects/merge";

export default function Projects({ projects }) {
  return (
    <>
      <NextSeo
        title="Projects — Praise Oluwasakin"
        description="Selected projects and case studies by Praise Oluwasakin. Custom Shopify themes, Next.js sites, and e-commerce builds."
        canonical="https://praise-oluwasakin-website.vercel.app/projects"
        additionalMetaTags={[
          {
            name: "keywords",
            content: "Praise Oluwasakin, Praise Ibukunoluwa Oluwasakin, Praise Ibukunoluwa, Ibukunoluwa, Ibukunoluwa Oluwasakin, Frontend Developer, Shopify Developer, Shopify Expert, Portfolio",
          },
          {
            name: "author",
            content: "Praise Ibukunoluwa Oluwasakin",
          },
        ]}
      />

      <main className="min-h-screen py-12 px-6">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-bold mb-4">Projects</h1>
          <p className="text-gray-600 mb-8">
            A selection of work — click any project to view details.
          </p>

          {projects.loadError && (
            <p className="mb-6 border border-architectural p-3 font-body text-sm text-accent" role="status">
              The project catalogue is temporarily unavailable. Showing the existing project data.
            </p>
          )}

          <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {projects.items.map((p) => (
              <article
                key={p.slug}
                className="bg-white rounded-2xl shadow p-4 hover:shadow-lg transition"
              >
                <div className="h-40 w-full relative rounded-md overflow-hidden bg-slate-100">
                  {p.image ? (
                    <img
                      src={p.image}
                      alt={p.title}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      {p.title}
                    </div>
                  )}
                </div>

                <h2 className="mt-4 text-lg font-semibold">{p.title}</h2>
                <p className="text-sm text-gray-600 mt-2 line-clamp-3">
                  {p.desc}
                </p>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <Link href={`/projects/${p.slug}`}>
                    <a className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 text-white text-sm">
                      View project
                    </a>
                  </Link>

                  {p.url && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-slate-600 hover:underline"
                    >
                      Visit site →
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
          {projects.items.length === 0 && !projects.loadError && (
            <p className="border border-architectural p-6 font-body text-sm">
              There are no published projects to display yet.
            </p>
          )}
        </div>
      </main>
    </>
  );
}

function readLegacyProjects() {
  const file = path.join(process.cwd(), "src", "data", "projects.json");
  const raw = fs.readFileSync(file, "utf8");
  return JSON.parse(raw).map((project) => ({
    ...project,
    url: typeof project.url === "string"
      ? project.url.replace(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/, "$2")
      : project.url,
  }));
}

export async function getServerSideProps() {
  if (!PROJECT_CMS_ENABLED) {
    return { props: { projects: { items: readLegacyProjects(), loadError: false } } };
  }
  try {
    const cmsProjects = await getPublishedProjects();
    const mergedProjects = mergeProjects(readLegacyProjects(), cmsProjects);
    return {
      props: {
        projects: {
          items: mergedProjects.map((project) => ({
            ...project,
            desc: project.short_description || project.desc || "",
            url: project.live_url || project.url || "",
            image: project.cover_image_url || project.image || "",
          })),
          loadError: false,
        },
      },
    };
  } catch (error) {
    console.error("Could not load published projects page:", error);
    return { props: { projects: { items: readLegacyProjects(), loadError: true } } };
  }
}
