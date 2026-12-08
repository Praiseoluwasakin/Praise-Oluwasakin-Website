import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";

const errorMessage = (code) => {
  const messages = {
    NOT_FOUND: "This review invitation is not available. Please contact the person who sent it.",
    INVITATION_EXPIRED: "This review invitation has expired.",
    INVITATION_REVOKED: "This review invitation has been revoked.",
    ALREADY_SUBMITTED: "A review has already been submitted for this invitation. Thank you.",
  };
  return messages[code] || "We could not load this invitation. Please try again later.";
};

async function readJsonResponse(response) {
  const payload = await response.json();
  if (!response.ok || payload?.ok !== true) {
    const error = new Error(payload?.error?.message || "The request could not be completed.");
    error.code = payload?.error?.code;
    throw error;
  }
  return payload.data;
}

export default function ReviewInvitationPage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [invitation, setInvitation] = useState(null);
  const [loadingInvitation, setLoadingInvitation] = useState(true);
  const [invitationError, setInvitationError] = useState("");
  const [form, setForm] = useState({
    client_name: "",
    client_position: "",
    review: "",
    rating: 5,
    website: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!router.isReady || !token) return;

    const controller = new AbortController();
    setLoadingInvitation(true);
    setInvitationError("");
    fetch(`/api/review/${encodeURIComponent(token)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(readJsonResponse)
      .then((data) => setInvitation(data.invitation))
      .catch((error) => {
        if (error.name !== "AbortError") {
          setInvitationError(errorMessage(error.code));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingInvitation(false);
      });

    return () => controller.abort();
  }, [router.isReady, token]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: name === "rating" ? Number(value) : value,
    }));
    setSubmitError("");
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError("");

    try {
      const response = await fetch("/api/review/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...form }),
      });
      await readJsonResponse(response);
      setSubmitted(true);
    } catch (error) {
      setSubmitError(
        error.code === "ALREADY_SUBMITTED"
          ? "A review has already been submitted for this invitation."
          : error.code === "INVITATION_EXPIRED" || error.code === "INVITATION_REVOKED"
            ? errorMessage(error.code)
            : error.message || "Your review could not be submitted. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Head>
        <title>Client review | Praise Oluwasakin</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div className="min-h-screen bg-brand-bg px-4 py-12 text-brand-navy md:py-20">
        <main className="mx-auto w-full max-w-2xl">
          <Link
            href="/"
            className="font-body text-sm text-brand-navy underline underline-offset-4"
          >
            Praise Oluwasakin
          </Link>

          <section className="mt-8 border border-architectural bg-brand-bg p-6 md:p-10">
            <p className="font-body text-xs font-bold uppercase tracking-[0.18em] text-accent">
              Client endorsement
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold md:text-4xl">
              Share your experience
            </h1>
            <p className="mt-3 font-body text-sm leading-relaxed text-brand-navy/80">
              Your feedback helps others understand what it is like to work
              together.
            </p>

            {loadingInvitation && (
              <p className="mt-8 font-body text-sm" role="status">
                Checking your invitation…
              </p>
            )}

            {!loadingInvitation && invitationError && (
              <div
                className="mt-8 border border-red-800/40 bg-red-50/50 p-4 font-body text-sm text-red-900"
                role="alert"
              >
                {invitationError}
              </div>
            )}

            {!loadingInvitation && invitation && submitted && (
              <div
                className="mt-8 border border-architectural p-5 font-body"
                role="status"
              >
                <h2 className="font-display text-xl font-bold">Thank you!</h2>
                <p className="mt-2 text-sm leading-relaxed">
                  Your review has been received and is awaiting approval before
                  it appears on the portfolio.
                </p>
              </div>
            )}

            {!loadingInvitation && invitation && !submitted && (
              <>
                <dl className="mt-8 grid gap-4 border-y border-architectural py-5 font-body text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wider text-accent">
                      Company
                    </dt>
                    <dd className="mt-1 font-semibold">{invitation.brand}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wider text-accent">
                      Project role
                    </dt>
                    <dd className="mt-1 font-semibold">{invitation.role}</dd>
                  </div>
                  {invitation.project_description && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-bold uppercase tracking-wider text-accent">
                        Project
                      </dt>
                      <dd className="mt-1 leading-relaxed">
                        {invitation.project_description}
                      </dd>
                    </div>
                  )}
                </dl>

                <form onSubmit={submitReview} className="mt-7 space-y-5">
                  <div>
                    <label
                      htmlFor="client_name"
                      className="mb-2 block font-body text-sm font-semibold"
                    >
                      Your full name
                    </label>
                    <input
                      id="client_name"
                      name="client_name"
                      value={form.client_name}
                      onChange={updateField}
                      autoComplete="name"
                      required
                      minLength={1}
                      maxLength={120}
                      className="w-full border border-architectural bg-transparent px-3 py-3 font-body text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="client_position"
                      className="mb-2 block font-body text-sm font-semibold"
                    >
                      Your position or job title
                    </label>
                    <input
                      id="client_position"
                      name="client_position"
                      value={form.client_position}
                      onChange={updateField}
                      autoComplete="organization-title"
                      placeholder="e.g. Founder, CEO, Marketing Manager"
                      required
                      minLength={1}
                      maxLength={120}
                      className="w-full border border-architectural bg-transparent px-3 py-3 font-body text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="review"
                      className="mb-2 block font-body text-sm font-semibold"
                    >
                      Your review
                    </label>
                    <textarea
                      id="review"
                      name="review"
                      value={form.review}
                      onChange={updateField}
                      required
                      minLength={20}
                      maxLength={3000}
                      rows={6}
                      className="w-full resize-y border border-architectural bg-transparent px-3 py-3 font-body text-sm leading-relaxed"
                      aria-describedby="review-length"
                    />
                    <p id="review-length" className="mt-1 text-right font-body text-xs text-accent">
                      {form.review.length}/3000
                    </p>
                  </div>

                  <fieldset>
                    <legend className="mb-2 font-body text-sm font-semibold">
                      Star rating
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <label
                          key={rating}
                          className={`cursor-pointer border px-3 py-2 font-body text-sm transition-colors ${
                            form.rating === rating
                              ? "border-brand-navy bg-brand-navy text-brand-bg"
                              : "border-architectural"
                          }`}
                        >
                          <input
                            type="radio"
                            name="rating"
                            value={rating}
                            checked={form.rating === rating}
                            onChange={updateField}
                            className="sr-only"
                          />
                          <span aria-hidden="true">
                            {"★".repeat(rating)}
                          </span>
                          <span className="sr-only">{rating} stars</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
                    <label htmlFor="website">Leave this field empty</label>
                    <input
                      id="website"
                      name="website"
                      value={form.website}
                      onChange={updateField}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>

                  {submitError && (
                    <p className="font-body text-sm text-red-800" role="alert">
                      {submitError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-brand-navy px-5 py-3 font-body text-sm font-bold text-brand-bg transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
                  >
                    {submitting ? "Sending your review…" : "Submit review"}
                  </button>
                </form>
              </>
            )}
          </section>
          <p className="mt-5 text-center font-body text-xs text-accent">
            Reviews are published only after approval.
          </p>
        </main>
      </div>
    </>
  );
}
