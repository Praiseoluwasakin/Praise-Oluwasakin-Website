import Head from "next/head";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { getServerSession } from "next-auth/next";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authOptions, normalizeEmail } from "@/lib/auth";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const EMPTY_FORM = {
  title: "",
  slug: "",
  short_description: "",
  full_description: "",
  category: "",
  technologies: [],
  live_url: "",
  github_url: "",
  featured: false,
  display_order: 0,
  status: "draft",
};

const slugify = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const payload = await response.json();
  if (!response.ok || payload?.ok !== true) {
    const error = new Error(
      payload?.error?.message || "The request could not be completed.",
    );
    error.code = payload?.error?.code;
    throw error;
  }
  return payload.data;
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    createImageBitmap(file)
      .then((bitmap) => {
        const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          bitmap.close();
          reject(new Error("Your browser could not prepare this image."));
          return;
        }
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Your browser could not compress this image."));
              return;
            }
            if (blob.size > MAX_UPLOAD_BYTES) {
              canvas.toBlob(
                (smallerBlob) => {
                  if (!smallerBlob || smallerBlob.size > MAX_UPLOAD_BYTES) {
                    reject(new Error("Image must be 4 MiB or smaller after compression."));
                    return;
                  }
                  resolve(smallerBlob);
                },
                "image/webp",
                0.68,
              );
              return;
            }
            resolve(blob);
          },
          "image/webp",
          0.84,
        );
      })
      .catch(() => reject(new Error("Choose a valid JPEG, PNG, or WebP image.")));
  });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const separator = result.indexOf(",");
      if (separator < 0) {
        reject(new Error("Image encoding failed."));
        return;
      }
      resolve(result.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error("Image encoding failed."));
    reader.readAsDataURL(blob);
  });
}

function uploadJson(body, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/projects/images");
    request.setRequestHeader("Content-Type", "application/json");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    request.onerror = () => reject(new Error("Image upload network error."));
    request.onload = () => {
      let payload;
      try {
        payload = JSON.parse(request.responseText);
      } catch {
        reject(new Error("The image service returned an invalid response."));
        return;
      }
      if (request.status < 200 || request.status >= 300 || payload?.ok !== true) {
        const error = new Error(
          payload?.error?.message || "The image could not be uploaded.",
        );
        error.code = payload?.error?.code;
        reject(error);
        return;
      }
      resolve(payload.data);
    };
    request.send(JSON.stringify(body));
  });
}

function ProjectForm({
  initialProject,
  onClose,
  onSave,
  saving,
  setSaving,
  uploadStatus,
  setUploadStatus,
  reportError,
}) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(initialProject || {}),
    technologies: initialProject?.technologies || [],
    live_url: initialProject?.live_url || "",
    github_url: initialProject?.github_url || "",
    display_order: Number(initialProject?.display_order || 0),
  }));
  const [slugTouched, setSlugTouched] = useState(Boolean(initialProject));
  const [coverFile, setCoverFile] = useState(null);
  const [galleryFiles, setGalleryFiles] = useState([]);
  const [createdProject, setCreatedProject] = useState(initialProject);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [galleryText, setGalleryText] = useState(
    (initialProject?.technologies || []).join(", "),
  );
  const [galleryMessage, setGalleryMessage] = useState("");

  const setField = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const onTitleChange = (event) => {
    const title = event.target.value;
    setForm((current) => ({
      ...current,
      title,
      ...(!slugTouched ? { slug: slugify(title) } : {}),
    }));
  };

  const prepareFiles = (files, role) => {
    const entries = Array.from(files || []);
    const savedGalleryCount =
      initialProject?.images?.filter(
        (image) => image.image_id !== initialProject.cover_image_id,
      ).length || 0;
    if (
      role === "gallery" &&
      entries.length + galleryFiles.length + savedGalleryCount > 12
    ) {
      reportError("You can add up to 12 gallery images.");
      return;
    }
    if (entries.some((file) => !ACCEPTED_TYPES.has(file.type))) {
      reportError("Use JPEG, PNG, or WebP images.");
      return;
    }
    if (entries.some((file) => file.size > MAX_FILE_BYTES)) {
      reportError("Each selected image must be 20 MiB or smaller before compression.");
      return;
    }
    const prepared = entries.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      uploadId: crypto.randomUUID(),
    }));
    reportError("");
    if (role === "cover") {
      setCoverFile((current) => {
        if (current?.preview) URL.revokeObjectURL(current.preview);
        return prepared[0] || null;
      });
    } else {
      setGalleryFiles((current) => [...current, ...prepared]);
    }
  };

  const uploadOne = async (entry, projectId, imageRole, displayOrder, altText, index, total) => {
    setUploadStatus({ label: `${imageRole === "cover" ? "Cover" : "Gallery"} image ${index} of ${total}`, progress: 0 });
    const blob = await resizeImage(entry.file);
    const contentBase64 = await blobToBase64(blob);
    const mimeType = blob.type || "image/webp";
    const extension = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    }[mimeType] || "webp";
    const data = await uploadJson(
      {
        upload_id: entry.uploadId,
        project_id: projectId,
        filename: entry.file.name.replace(/\.[^.]+$/, "") + `.${extension}`,
        mime_type: mimeType,
        content_base64: contentBase64,
        image_role: imageRole,
        display_order: displayOrder,
        alt_text: altText || form.title,
      },
      (progress) => setUploadStatus({
        label: `${imageRole === "cover" ? "Cover" : "Gallery"} image ${index} of ${total}`,
        progress,
      }),
    );
    return data.image;
  };

  const save = async (event) => {
    event.preventDefault();
    setGalleryMessage("");
    reportError("");
    setSaving(true);
    const payload = {
      ...form,
      technologies: galleryText
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      display_order: Number(form.display_order),
      featured: Boolean(form.featured),
    };
    const currentProject = createdProject || initialProject;
    if (
      payload.status === "published" &&
      !coverFile &&
      !currentProject?.cover_image_id
    ) {
      reportError("Upload a cover image before publishing this project.");
      return;
    }
    setSaving(true);

    try {
      let project;
      if (currentProject) {
        const data = await requestJson(`/api/admin/projects/${currentProject.project_id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        project = data.project;
      } else {
        const data = await requestJson("/api/admin/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        project = data.project;
        setCreatedProject(project);
      }

      const uploadTotal = Number(Boolean(coverFile)) + galleryFiles.length;
      let nextCoverId = coverFile ? "" : project.cover_image_id || "";
      let uploadedCount = 0;
      if (coverFile) {
        const image = await uploadOne(
          coverFile,
          project.project_id,
          "cover",
          0,
          form.title,
          ++uploadedCount,
          uploadTotal,
        );
        nextCoverId = image.image_id;
        await requestJson(`/api/admin/projects/${project.project_id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...payload, cover_image_id: nextCoverId }),
        });
      }

      for (let index = 0; index < galleryFiles.length; index += 1) {
        await uploadOne(
          galleryFiles[index],
          project.project_id,
          "gallery",
          (initialProject?.images?.filter(
            (image) => image.image_id !== initialProject.cover_image_id,
          ).length || 0) + index + 1,
          form.title,
          ++uploadedCount,
          uploadTotal,
        );
      }

      if (coverFile && initialProject?.cover_image_id) {
        const previousCover = initialProject.images?.find(
          (image) => image.image_id === initialProject.cover_image_id,
        );
        if (previousCover) {
          try {
            await requestJson("/api/admin/projects/images", {
              method: "DELETE",
              body: JSON.stringify({
                image_id: previousCover.image_id,
                project_id: project.project_id,
              }),
            });
          } catch (deleteError) {
            setGalleryMessage(
              `New cover saved, but the previous cover could not be removed: ${deleteError.message}`,
            );
          }
        }
      }

      if (payload.status === "published" && project.status !== "published") {
        await requestJson(`/api/admin/projects/${project.project_id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "published" }),
        });
      } else if (payload.status === "draft" && project.status === "published") {
        await requestJson(`/api/admin/projects/${project.project_id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "draft" }),
        });
      }

      onSave(project.project_id);
    } catch (saveError) {
      reportError(
        saveError.message +
          (initialProject || createdProject
            ? ""
            : " If the save response was interrupted, refresh the list before retrying."),
      );
    } finally {
      setUploadStatus(null);
      setSaving(false);
    }
  };

  const removeExistingImage = async (image) => {
    if (image.image_id === initialProject?.cover_image_id) {
      reportError(
        coverFile
          ? "The replacement cover will be saved with the project."
          : "Choose and save a replacement cover before removing the current cover.",
      );
      return;
    }
    try {
      await requestJson("/api/admin/projects/images", {
        method: "DELETE",
        body: JSON.stringify({
          image_id: image.image_id,
          project_id: initialProject.project_id,
        }),
      });
      setRemovedImageIds((current) => [...current, image.image_id]);
      setGalleryMessage("Image removed.");
    } catch (removeError) {
      reportError(removeError.message);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-brand-bg/95 p-3 md:p-8">
      <div className="mx-auto max-w-4xl border border-architectural bg-brand-bg p-5 md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-body text-xs font-bold uppercase tracking-wider text-accent">
              Project workspace
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold">
              {initialProject ? "Edit project" : "Create project"}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="border border-architectural px-3 py-2 font-body text-sm">
            Close
          </button>
        </div>

        <form onSubmit={save} className="mt-6 grid gap-4 md:grid-cols-2">
          <Field label="Project title" required>
            <input value={form.title} onChange={onTitleChange} maxLength={160} required className="cms-input" />
          </Field>
          <Field label="Project slug" required>
            <input
              value={form.slug}
              onChange={(event) => {
                setSlugTouched(true);
                setField("slug", slugify(event.target.value));
              }}
              maxLength={100}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
              className="cms-input"
            />
          </Field>
          <Field label="Short description" required className="md:col-span-2">
            <textarea value={form.short_description} onChange={(event) => setField("short_description", event.target.value)} maxLength={300} rows={2} required className="cms-input" />
          </Field>
          <Field label="Full project description (optional)" className="md:col-span-2">
            <textarea value={form.full_description} onChange={(event) => setField("full_description", event.target.value)} maxLength={10000} rows={5} className="cms-input" />
          </Field>
          <Field label="Category" required>
            <input value={form.category} onChange={(event) => setField("category", event.target.value)} maxLength={80} required placeholder="Frontend Development, Shopify Development…" className="cms-input" />
          </Field>
          <Field label="Technologies (comma separated)">
            <input value={galleryText} onChange={(event) => setGalleryText(event.target.value)} placeholder="Next.js, Tailwind CSS, Shopify" className="cms-input" />
          </Field>
          <Field label="Live project URL">
            <input type="url" value={form.live_url} onChange={(event) => setField("live_url", event.target.value)} placeholder="https://…" className="cms-input" />
          </Field>
          <Field label="GitHub repository URL">
            <input type="url" value={form.github_url} onChange={(event) => setField("github_url", event.target.value)} placeholder="https://github.com/…" className="cms-input" />
          </Field>
          <Field label="Display order">
            <input type="number" min="0" max="100000" value={form.display_order} onChange={(event) => setField("display_order", event.target.value)} className="cms-input" />
          </Field>
          <Field label="Publication status">
            <select value={form.status} onChange={(event) => setField("status", event.target.value)} className="cms-input">
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </Field>

          <label className="flex items-center gap-3 font-body text-sm md:col-span-2">
            <input type="checkbox" checked={form.featured} onChange={(event) => setField("featured", event.target.checked)} />
            Feature this project
          </label>

          <div className="md:col-span-2">
            <label htmlFor="cover-image" className="mb-2 block font-body text-sm font-semibold">
              Cover / thumbnail image {form.status === "published" && "(required to publish)"}
            </label>
            <input
              id="cover-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => prepareFiles(event.target.files, "cover")}
              className="block w-full font-body text-sm"
            />
            {coverFile ? (
              <div className="mt-3 flex items-center gap-3">
                <img src={coverFile.preview} alt="Selected cover preview" className="h-24 w-36 border border-architectural object-cover" />
                <button type="button" onClick={() => { URL.revokeObjectURL(coverFile.preview); setCoverFile(null); }} className="font-body text-xs underline">
                  Remove selected cover
                </button>
              </div>
            ) : initialProject?.cover_image_url ? (
              <div className="mt-3 flex items-center gap-3">
                <img src={initialProject.cover_image_url} alt={`${form.title} current cover`} className="h-24 w-36 border border-architectural object-cover" />
                <span className="font-body text-xs text-accent">Current Drive cover</span>
              </div>
            ) : (
              <p className="mt-2 font-body text-xs text-accent">No cover image uploaded.</p>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="gallery-images" className="mb-2 block font-body text-sm font-semibold">
              Additional gallery images (up to 12)
            </label>
            <input
              id="gallery-images"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => {
                prepareFiles(event.target.files, "gallery");
                event.target.value = "";
              }}
              className="block w-full font-body text-sm"
            />
            {initialProject?.images?.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {initialProject.images.filter((image) => !removedImageIds.includes(image.image_id)).map((image) => (
                  <div key={image.image_id} className="border border-architectural p-2">
                    <img src={image.image_url} alt={image.alt_text || form.title} className="h-24 w-full object-cover" />
                    <p className="mt-1 truncate font-body text-xs">
                      {image.image_id === initialProject.cover_image_id ? "Cover" : `Gallery ${image.display_order}`}
                    </p>
                    <button type="button" onClick={() => removeExistingImage(image)} className="mt-1 font-body text-xs text-red-800 underline">
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
            {galleryFiles.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {galleryFiles.map((entry, index) => (
                  <div key={`${entry.file.name}-${index}`} className="border border-architectural p-2">
                    <img src={entry.preview} alt={`Selected gallery image ${index + 1}`} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(entry.preview);
                        setGalleryFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
                      }}
                      className="mt-1 font-body text-xs underline"
                    >
                      Remove selected
                    </button>
                  </div>
                ))}
              </div>
            )}
            {galleryMessage && <p className="mt-2 font-body text-xs text-accent" role="status">{galleryMessage}</p>}
          </div>

          {uploadStatus && (
            <div className="md:col-span-2" role="status">
              <p className="font-body text-sm">{uploadStatus.label}: {uploadStatus.progress}%</p>
              <progress className="mt-1 w-full" max="100" value={uploadStatus.progress} />
            </div>
          )}

          <div className="flex flex-wrap gap-3 border-t border-architectural pt-4 md:col-span-2">
            <button type="submit" disabled={saving} className="bg-brand-navy px-5 py-3 font-body text-sm font-bold text-brand-bg disabled:opacity-50">
              {saving ? "Saving project…" : "Save project"}
            </button>
            <button type="button" onClick={onClose} className="border border-architectural px-5 py-3 font-body text-sm">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ label, required, className = "", children }) {
  return (
    <label className={`block font-body text-sm font-semibold ${className}`}>
      {label}{required && <span aria-hidden="true"> *</span>}
      <div className="mt-1">{children}</div>
    </label>
  );
}

function ProjectPreview({ project, onClose }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Project preview">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto border border-architectural bg-brand-bg p-5 md:p-8">
        <div className="mb-5 flex items-center justify-between">
          <p className="font-body text-xs font-bold uppercase tracking-wider text-accent">Preview · not public</p>
          <button type="button" onClick={onClose} className="border border-architectural px-3 py-2 font-body text-sm">Close</button>
        </div>
        {project.cover_image_url ? (
          <img src={project.cover_image_url} alt={project.title} className="max-h-80 w-full border border-architectural object-cover" />
        ) : (
          <div className="flex h-48 items-center justify-center border border-architectural bg-brand-navy/10 font-body text-sm text-accent">Cover image preview</div>
        )}
        <h2 className="mt-5 font-display text-3xl font-bold">{project.title}</h2>
        <p className="mt-2 font-body text-sm leading-relaxed">{project.short_description}</p>
        {project.full_description && <p className="mt-4 whitespace-pre-line font-body text-sm leading-relaxed">{project.full_description}</p>}
        <p className="mt-4 font-body text-xs font-bold uppercase tracking-wider text-accent">{project.category}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(project.technologies || []).map((tag) => (
            <span key={tag} className="border border-architectural px-2 py-1 font-body text-xs">{tag}</span>
          ))}
        </div>
        {project.live_url && <a className="mt-5 inline-block font-body text-sm underline" href={project.live_url} target="_blank" rel="noopener noreferrer">Visit live project</a>}
      </div>
    </div>
  );
}

export default function AdminProjectsPage({ adminEmail }) {
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [editorProject, setEditorProject] = useState(null);
  const [creating, setCreating] = useState(false);
  const [previewProject, setPreviewProject] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "100", offset: "0" });
      if (status) params.set("status", status);
      if (category) params.set("category", category);
      if (search.trim()) params.set("search", search.trim());
      const data = await requestJson(`/api/admin/projects?${params}`);
      setProjects(data.projects || []);
      setTotal(Number(data.total || 0));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [category, search, status]);

  const loadMore = async () => {
    setLoadingMore(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: "100",
        offset: String(projects.length),
      });
      if (status) params.set("status", status);
      if (category) params.set("category", category);
      if (search.trim()) params.set("search", search.trim());
      const data = await requestJson(`/api/admin/projects?${params}`);
      setProjects((current) => [...current, ...(data.projects || [])]);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(loadProjects, 250);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const categories = useMemo(
    () => [...new Set(projects.map((project) => project.category).filter(Boolean))].sort(),
    [projects],
  );

  const openCreate = () => {
    setError("");
    setNotice("");
    setCreating(true);
    setEditorProject(null);
  };

  const saveComplete = async () => {
    setCreating(false);
    setEditorProject(null);
    setSaving(false);
    setNotice("Project saved.");
    await loadProjects();
  };

  const updateStatus = async (project, nextStatus) => {
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/admin/projects/${project.project_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Project ${nextStatus}.`);
      await loadProjects();
    } catch (statusError) {
      setError(statusError.message);
    }
  };

  const deleteProject = async (project) => {
    if (!window.confirm(`Delete “${project.title}” and move its Drive images to trash?`)) return;
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/admin/projects/${project.project_id}`, { method: "DELETE" });
      setNotice("Project deleted.");
      await loadProjects();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const moveProject = async (index, direction) => {
    if (status || category || search.trim() || total > projects.length) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= projects.length) return;
    if (projects[index].featured !== projects[nextIndex].featured) return;
    const reordered = [...projects];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    const orderedIds = reordered.map((project) => project.project_id);
    setProjects(reordered);
    try {
      await requestJson("/api/admin/projects/order", {
        method: "POST",
        body: JSON.stringify({ ordered_project_ids: orderedIds }),
      });
      setNotice("Project order saved.");
    } catch (orderError) {
      setError(orderError.message);
      await loadProjects();
    }
  };

  const previewDraft = (project) =>
    setPreviewProject({
      ...project,
      cover_image_url: project.cover_image_url || "",
      technologies: project.technologies || [],
    });

  return (
    <>
      <Head>
        <title>Project management | Praise Oluwasakin</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <main className="min-h-screen bg-brand-bg px-4 py-10 text-brand-navy md:px-8 md:py-16">
        <div className="mx-auto max-w-6xl">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-architectural pb-5">
            <div>
              <Link href="/admin/reviews" className="font-body text-xs underline underline-offset-4">Review management</Link>
              <h1 className="mt-3 font-display text-3xl font-bold">Project management</h1>
              <p className="mt-1 font-body text-sm text-accent">{adminEmail}</p>
            </div>
            <div className="flex gap-2">
              <Link href="/" className="border border-architectural px-4 py-2 font-body text-sm">View portfolio</Link>
              <button type="button" onClick={openCreate} className="bg-brand-navy px-4 py-2 font-body text-sm font-bold text-brand-bg">New project</button>
              <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="border border-architectural px-4 py-2 font-body text-sm">Sign out</button>
            </div>
          </header>

          {error && <p className="mt-5 border border-red-800/40 bg-red-50/50 p-3 font-body text-sm text-red-900" role="alert">{error}</p>}
          {notice && <p className="mt-5 border border-architectural p-3 font-body text-sm" role="status">{notice}</p>}

          <section className="mt-7 grid gap-3 border border-architectural p-4 md:grid-cols-[1fr_220px_180px]">
            <label className="font-body text-xs font-bold uppercase tracking-wider">
              Search
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title, description, technology…" className="cms-input mt-1 normal-case tracking-normal" />
            </label>
            <label className="font-body text-xs font-bold uppercase tracking-wider">
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="cms-input mt-1 normal-case tracking-normal">
                <option value="">All categories</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="font-body text-xs font-bold uppercase tracking-wider">
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="cms-input mt-1 normal-case tracking-normal">
                <option value="">All statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </label>
          </section>

          <div className="mb-3 mt-6 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-bold">Projects ({total})</h2>
            <button type="button" onClick={loadProjects} className="font-body text-xs underline underline-offset-4">Refresh</button>
          </div>

          {loading ? (
            <p className="border border-architectural p-6 text-center font-body text-sm" role="status">Loading projects…</p>
          ) : projects.length === 0 ? (
            <p className="border border-architectural p-6 font-body text-sm">No projects match these filters.</p>
          ) : (
            <div className="space-y-3">
              {projects.map((project, index) => (
                <article key={project.project_id} className="grid gap-4 border border-architectural p-4 sm:grid-cols-[140px_1fr]">
                  <div className="h-28 overflow-hidden border border-architectural bg-brand-navy/10">
                    {project.cover_image_url ? (
                      <img src={project.cover_image_url} alt={project.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center font-body text-xs text-accent">No cover</div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold">{project.title}</h3>
                        <p className="mt-1 font-body text-sm text-accent">{project.category} · /{project.slug}</p>
                      </div>
                      <span className="border border-architectural px-2 py-1 font-body text-xs uppercase tracking-wide">{project.status}</span>
                    </div>
                    <p className="mt-2 line-clamp-2 font-body text-sm">{project.short_description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-body text-xs">
                      {project.featured && <span className="font-bold uppercase tracking-wider text-accent">Featured</span>}
                      <span>Order {project.display_order}</span>
                      <div className="ml-auto flex flex-wrap gap-3">
                        <button type="button" onClick={() => previewDraft(project)} className="underline underline-offset-4">Preview</button>
                        <button type="button" onClick={() => { setError(""); setEditorProject(project); }} className="underline underline-offset-4">Edit</button>
                        <button type="button" onClick={() => updateStatus(project, project.status === "published" ? "draft" : "published")} className="underline underline-offset-4">
                          {project.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                        <button type="button" onClick={() => moveProject(index, -1)} disabled={index === 0 || Boolean(status || category || search.trim()) || total > projects.length || projects[index].featured !== projects[index - 1]?.featured} aria-label={`Move ${project.title} up`} className="underline underline-offset-4 disabled:opacity-40">↑</button>
                        <button type="button" onClick={() => moveProject(index, 1)} disabled={index === projects.length - 1 || Boolean(status || category || search.trim()) || total > projects.length || projects[index].featured !== projects[index + 1]?.featured} aria-label={`Move ${project.title} down`} className="underline underline-offset-4 disabled:opacity-40">↓</button>
                        <button type="button" onClick={() => deleteProject(project)} className="text-red-800 underline underline-offset-4">Delete</button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          {projects.length < total && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-4 border border-architectural px-4 py-2 font-body text-sm disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : `Load more projects (${projects.length} of ${total})`}
            </button>
          )}
          {(search || category || status) && <p className="mt-3 font-body text-xs text-accent">Clear filters to reorder the complete project list.</p>}
        </div>
      </main>

      {(creating || editorProject) && (
        <ProjectForm
          initialProject={editorProject}
          onClose={() => { setCreating(false); setEditorProject(null); setUploadStatus(null); }}
          onSave={saveComplete}
          saving={saving}
          setSaving={setSaving}
          uploadStatus={uploadStatus}
          setUploadStatus={setUploadStatus}
          reportError={setError}
        />
      )}
      {previewProject && <ProjectPreview project={previewProject} onClose={() => setPreviewProject(null)} />}

      <style jsx global>{`
        .cms-input {
          display: block;
          width: 100%;
          border: 1px solid var(--brand-border);
          background: transparent;
          padding: 0.65rem 0.75rem;
          color: var(--brand-navy);
          font: inherit;
        }
        .cms-input:focus {
          outline: 2px solid var(--brand-navy);
          outline-offset: 1px;
        }
      `}</style>
    </>
  );
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions);
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail || normalizeEmail(session?.user?.email) !== normalizeEmail(adminEmail)) {
    return {
      redirect: {
        destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/admin/projects")}`,
        permanent: false,
      },
    };
  }
  return { props: { adminEmail } };
}
