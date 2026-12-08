import Head from "next/head";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
import { getServerSession } from "next-auth/next";
import { authOptions, normalizeEmail } from "@/lib/auth";

const PAGE_SIZE = 100;

async function requestJson(url, options) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options?.headers || {}),
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const payload = await response.json();
  if (!response.ok || payload?.ok !== true) {
    throw new Error(payload?.error?.message || "The request could not be completed.");
  }
  return payload.data;
}

function InvitationRow({ invitation, onRevoke, onCopy, copiedToken }) {
  return (
    <article className="border border-architectural p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">{invitation.brand}</h3>
          <p className="mt-1 font-body text-sm">{invitation.role}</p>
          {invitation.project_description && (
            <p className="mt-2 font-body text-xs leading-relaxed text-accent">
              {invitation.project_description}
            </p>
          )}
        </div>
        <span className="border border-architectural px-2 py-1 font-body text-xs uppercase tracking-wide">
          {invitation.status}
        </span>
      </div>
      <p className="mt-3 break-all font-body text-xs text-accent">
        {invitation.review_url}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onCopy(invitation)}
          className="font-body text-xs font-bold underline underline-offset-4"
        >
          {copiedToken === invitation.token ? "Copied" : "Copy link"}
        </button>
        {invitation.status === "pending" && (
          <button
            type="button"
            onClick={() => onRevoke(invitation)}
            className="font-body text-xs font-bold text-red-800 underline underline-offset-4"
          >
            Revoke
          </button>
        )}
        <span className="font-body text-xs text-accent">
          Created {new Date(invitation.created_at).toLocaleDateString()}
        </span>
      </div>
    </article>
  );
}

function ReviewCard({ review, onSetStatus, updating }) {
  return (
    <article className="border border-architectural p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">{review.client_name}</h3>
          <p className="font-body text-sm">
            {review.client_position} · {review.brand} · {review.role}
          </p>
        </div>
        <span className="font-body text-xs uppercase tracking-wide">
          {review.approval_status}
        </span>
      </div>
      <p className="mt-3 font-body text-sm leading-relaxed">
        {review.review}
      </p>
      <p className="mt-2 font-body text-sm text-accent" aria-label={`${review.rating} out of 5 stars`}>
        {"★".repeat(Number(review.rating))}
        {"☆".repeat(5 - Number(review.rating))}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <time className="font-body text-xs text-accent" dateTime={review.submitted_at}>
          {new Date(review.submitted_at).toLocaleString()}
        </time>
        <div className="flex gap-3">
          {review.approval_status !== "approved" && (
            <button
              type="button"
              onClick={() => onSetStatus(review, "approved")}
              disabled={updating}
              className="font-body text-xs font-bold underline underline-offset-4 disabled:opacity-50"
            >
              Approve
            </button>
          )}
          {review.approval_status !== "rejected" && (
            <button
              type="button"
              onClick={() => onSetStatus(review, "rejected")}
              disabled={updating}
              className="font-body text-xs font-bold text-red-800 underline underline-offset-4 disabled:opacity-50"
            >
              Reject
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminReviewsPage({ adminEmail }) {
  const [form, setForm] = useState({
    brand: "",
    role: "",
    project_description: "",
  });
  const [invitations, setInvitations] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [invitationTotal, setInvitationTotal] = useState(0);
  const [reviewTotal, setReviewTotal] = useState(0);
  const [invitationOffset, setInvitationOffset] = useState(0);
  const [reviewOffset, setReviewOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedToken, setCopiedToken] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [invitationData, reviewData] = await Promise.all([
        requestJson(`/api/admin/invitations?limit=${PAGE_SIZE}&offset=0`),
        requestJson(`/api/admin/reviews?limit=${PAGE_SIZE}&offset=0`),
      ]);
      setInvitations(invitationData.invitations);
      setReviews(reviewData.reviews);
      setInvitationTotal(invitationData.total);
      setReviewTotal(reviewData.total);
      setInvitationOffset(invitationData.invitations.length);
      setReviewOffset(reviewData.reviews.length);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const createInvitation = async (event) => {
    event.preventDefault();
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson("/api/admin/invitations", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setInvitations((current) => [data.invitation, ...current]);
      setInvitationTotal((current) => current + 1);
      setInvitationOffset((current) => current + 1);
      setForm({ brand: "", role: "", project_description: "" });
      setNotice("Invitation created. Copy its private review link to share it.");
    } catch (createError) {
      setError(createError.message);
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async (invitation) => {
    setError("");
    try {
      await navigator.clipboard.writeText(invitation.review_url);
      setCopiedToken(invitation.token);
      window.setTimeout(() => setCopiedToken(""), 2500);
    } catch {
      setError("Could not copy the link. Copy it from the invitation card instead.");
    }
  };

  const revokeInvitation = async (invitation) => {
    if (!window.confirm(`Revoke the invitation for ${invitation.brand}?`)) return;
    setError("");
    setNotice("");
    try {
      await requestJson(
        `/api/admin/invitations/${encodeURIComponent(invitation.token)}`,
        { method: "DELETE" },
      );
      setInvitations((current) =>
        current.map((item) =>
          item.token === invitation.token ? { ...item, status: "revoked" } : item,
        ),
      );
      setNotice("Invitation revoked.");
    } catch (revokeError) {
      setError(revokeError.message);
    }
  };

  const setReviewStatus = async (review, approvalStatus) => {
    setUpdatingId(review.review_id);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(
        `/api/admin/reviews/${encodeURIComponent(review.review_id)}`,
        { method: "PATCH", body: JSON.stringify({ approval_status: approvalStatus }) },
      );
      setReviews((current) =>
        current.map((item) =>
          item.review_id === review.review_id
            ? { ...item, approval_status: data.approval_status }
            : item,
        ),
      );
      setNotice(`Review ${approvalStatus}.`);
    } catch (statusError) {
      setError(statusError.message);
    } finally {
      setUpdatingId("");
    }
  };

  const loadMore = async (kind) => {
    setLoadingMore(kind);
    setError("");
    const isInvitation = kind === "invitations";
    const offset = isInvitation ? invitationOffset : reviewOffset;
    const endpoint = isInvitation ? "invitations" : "reviews";
    try {
      const data = await requestJson(
        `/api/admin/${endpoint}?limit=${PAGE_SIZE}&offset=${offset}`,
      );
      if (isInvitation) {
        setInvitations((current) => [...current, ...data.invitations]);
        setInvitationOffset(offset + data.invitations.length);
      } else {
        setReviews((current) => [...current, ...data.reviews]);
        setReviewOffset(offset + data.reviews.length);
      }
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoadingMore("");
    }
  };

  return (
    <>
      <Head>
        <title>Review administration | Praise Oluwasakin</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <main className="min-h-screen bg-brand-bg px-4 py-10 text-brand-navy md:px-8 md:py-16">
        <div className="mx-auto max-w-5xl">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-architectural pb-5">
            <div>
              <Link href="/" className="font-body text-xs underline underline-offset-4">
                Back to portfolio
              </Link>
              <span className="mx-2 font-body text-xs text-accent">·</span>
              <Link href="/admin/projects" className="font-body text-xs underline underline-offset-4">
                Project management
              </Link>
              <h1 className="mt-3 font-display text-3xl font-bold">
                Review management
              </h1>
              <p className="mt-1 font-body text-sm text-accent">{adminEmail}</p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="border border-architectural px-4 py-2 font-body text-sm"
            >
              Sign out
            </button>
          </header>

          {error && (
            <p className="mt-5 border border-red-800/40 bg-red-50/50 p-3 font-body text-sm text-red-900" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-5 border border-architectural p-3 font-body text-sm" role="status">
              {notice}
            </p>
          )}

          <section className="mt-8 border border-architectural p-5 md:p-7">
            <h2 className="font-display text-2xl font-bold">Create invitation</h2>
            <p className="mt-2 font-body text-sm leading-relaxed text-accent">
              Company and project details are fixed to this invitation; the
              reviewer cannot edit them.
            </p>
            <form onSubmit={createInvitation} className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="brand" className="mb-1 block font-body text-sm font-semibold">
                  Brand or company
                </label>
                <input
                  id="brand"
                  value={form.brand}
                  onChange={(event) => setForm({ ...form, brand: event.target.value })}
                  required
                  maxLength={120}
                  className="w-full border border-architectural bg-transparent px-3 py-2 font-body text-sm"
                />
              </div>
              <div>
                <label htmlFor="role" className="mb-1 block font-body text-sm font-semibold">
                  Your role on the project
                </label>
                <input
                  id="role"
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value })}
                  required
                  maxLength={120}
                  className="w-full border border-architectural bg-transparent px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="project_description" className="mb-1 block font-body text-sm font-semibold">
                  Project description (optional)
                </label>
                <textarea
                  id="project_description"
                  value={form.project_description}
                  onChange={(event) => setForm({ ...form, project_description: event.target.value })}
                  maxLength={1000}
                  rows={3}
                  className="w-full border border-architectural bg-transparent px-3 py-2 font-body text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="bg-brand-navy px-5 py-3 font-body text-sm font-bold text-brand-bg disabled:opacity-60 md:col-span-2 md:w-fit"
              >
                {creating ? "Creating…" : "Create review invitation"}
              </button>
            </form>
          </section>

          {loading ? (
            <p className="py-10 text-center font-body text-sm" role="status">
              Loading invitations and reviews…
            </p>
          ) : (
            <>
              <section className="mt-10">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">Invitations ({invitationTotal})</h2>
                  <button type="button" onClick={loadInitialData} className="font-body text-xs underline underline-offset-4">
                    Refresh
                  </button>
                </div>
                {invitations.length === 0 ? (
                  <p className="border border-architectural p-5 font-body text-sm">
                    No invitations yet. Create one above to get started.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {invitations.map((invitation) => (
                      <InvitationRow
                        key={invitation.token}
                        invitation={invitation}
                        onRevoke={revokeInvitation}
                        onCopy={copyLink}
                        copiedToken={copiedToken}
                      />
                    ))}
                  </div>
                )}
                {invitationOffset < invitationTotal && (
                  <button
                    type="button"
                    onClick={() => loadMore("invitations")}
                    disabled={Boolean(loadingMore)}
                    className="mt-4 border border-architectural px-4 py-2 font-body text-sm disabled:opacity-50"
                  >
                    {loadingMore === "invitations" ? "Loading…" : "Load more invitations"}
                  </button>
                )}
              </section>

              <section className="mt-12">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">Submitted reviews ({reviewTotal})</h2>
                  {reviews.length > 0 && (
                    <span className="font-body text-xs text-accent">
                      Approve a review to publish it on the portfolio.
                    </span>
                  )}
                </div>
                {reviews.length === 0 ? (
                  <p className="border border-architectural p-5 font-body text-sm">
                    No submitted reviews yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {reviews.map((review) => (
                      <ReviewCard
                        key={review.review_id}
                        review={review}
                        onSetStatus={setReviewStatus}
                        updating={updatingId === review.review_id}
                      />
                    ))}
                  </div>
                )}
                {reviewOffset < reviewTotal && (
                  <button
                    type="button"
                    onClick={() => loadMore("reviews")}
                    disabled={Boolean(loadingMore)}
                    className="mt-4 border border-architectural px-4 py-2 font-body text-sm disabled:opacity-50"
                  >
                    {loadingMore === "reviews" ? "Loading…" : "Load more reviews"}
                  </button>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions);
  const adminEmail = process.env.ADMIN_EMAIL;
  if (
    !adminEmail ||
    normalizeEmail(session?.user?.email) !== normalizeEmail(adminEmail)
  ) {
    return {
      redirect: {
        destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/admin/reviews")}`,
        permanent: false,
      },
    };
  }

  return { props: { adminEmail } };
}
