function normalizedTitle(title = "") {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizedUrl(value = "") {
  if (!value) return "";
  try {
    const url = new URL(value);
    url.hostname = url.hostname.toLowerCase();
    url.pathname = url.pathname.replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

function matchesLegacy(legacy, managed) {
  const sameTitle =
    normalizedTitle(legacy.title) &&
    normalizedTitle(legacy.title) === normalizedTitle(managed.title);
  const oldUrl = normalizedUrl(legacy.live_url || legacy.url);
  const newUrl = normalizedUrl(managed.live_url || managed.url);
  return (
    legacy.slug === managed.slug ||
    sameTitle ||
    Boolean(oldUrl && newUrl && oldUrl === newUrl)
  );
}

export function mergeProjects(legacyProjects, managedProjects) {
  const unusedManaged = [...managedProjects];
  const mergedLegacy = legacyProjects.map((legacy) => {
    const matchIndex = unusedManaged.findIndex((managed) =>
      matchesLegacy(legacy, managed),
    );
    if (matchIndex === -1) return legacy;

    const [managed] = unusedManaged.splice(matchIndex, 1);
    return {
      ...legacy,
      ...managed,
      desc: managed.short_description || legacy.desc || legacy.description || "",
      description:
        managed.full_description || legacy.full_description || "",
      tags: managed.technologies || legacy.tags || [],
      media:
        managed.cover_image_url ||
        legacy.media ||
        legacy.image ||
        "",
      image:
        managed.cover_image_url ||
        legacy.image ||
        legacy.media ||
        "",
      url: managed.live_url || legacy.url || "",
      Icon: legacy.Icon,
    };
  });

  const appended = unusedManaged.map((project) => ({
    ...project,
    desc: project.short_description || "",
    tags: project.technologies || [],
    media: project.cover_image_url || "",
    image: project.cover_image_url || "",
    url: project.live_url || "",
  }));
  return [...mergedLegacy, ...appended];
}
