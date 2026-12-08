import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";

const HOLD_MS = 9000;

const initialsFor = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();

const TestimonialCard = ({ item }) => (
  <div className="w-full flex-shrink-0 px-1">
    <article className="flex min-h-[300px] flex-col justify-between border border-architectural bg-brand-bg p-5 md:min-h-[340px] md:p-8">
      <div>
        <div
          className="mb-5 flex items-center gap-1 text-brand-navy"
          role="img"
          aria-label={`${item.rating} out of 5 stars`}
        >
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={`h-4 w-4 ${
                star <= Number(item.rating) ? "fill-current" : "opacity-30"
              }`}
              aria-hidden="true"
            />
          ))}
        </div>
        <p className="mb-6 font-body text-sm italic leading-relaxed text-brand-navy md:text-base">
          &ldquo;{item.review}&rdquo;
        </p>
      </div>
      <div className="flex items-center gap-4 border-t border-architectural pt-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-navy font-display text-xs font-semibold text-brand-bg md:h-12 md:w-12 md:text-sm">
          {initialsFor(item.client_name)}
        </div>
        <div className="min-w-0">
          <p className="font-body text-sm font-semibold text-brand-navy">
            {item.client_name}
          </p>
          <p className="font-body text-xs text-accent">
            {item.client_position} · {item.brand}
          </p>
          <p className="font-body text-[10px] font-bold uppercase tracking-wider text-accent">
            {item.role}
          </p>
        </div>
      </div>
    </article>
  </div>
);

export default function Testimonials() {
  const [testimonials, setTestimonials] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTestimonials = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/reviews", { signal });
      const payload = await response.json();
      if (!response.ok || payload?.ok !== true) {
        throw new Error(
          payload?.error?.message || "Approved reviews could not be loaded.",
        );
      }
      if (!Array.isArray(payload.data?.reviews)) {
        throw new Error("The review service returned an invalid response.");
      }
      setTestimonials(payload.data.reviews);
      setActiveIndex(0);
    } catch (loadError) {
      if (loadError.name !== "AbortError") {
        setError(loadError.message || "Approved reviews could not be loaded.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadTestimonials(controller.signal);
    return () => controller.abort();
  }, [loadTestimonials]);

  const total = testimonials.length;
  const goTo = useCallback(
    (index) => {
      if (!total) return;
      setActiveIndex(((index % total) + total) % total);
    },
    [total],
  );
  const next = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);
  const prev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);

  useEffect(() => {
    if (isPaused || total < 2) return undefined;
    const id = setInterval(next, HOLD_MS);
    return () => clearInterval(id);
  }, [isPaused, next, total]);

  return (
    <section
      id="testimonials"
      className="mb-20 border-y border-architectural py-8 md:mb-32 md:py-12"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      <h2 className="mb-8 px-4 text-center font-display text-xl font-bold text-brand-navy md:mb-12 md:text-[32px]">
        Client Endorsements
      </h2>

      {loading && (
        <p className="py-8 text-center font-body text-sm text-accent" role="status">
          Loading approved reviews…
        </p>
      )}

      {!loading && error && (
        <div className="mx-auto max-w-3xl px-4 text-center" role="alert">
          <p className="font-body text-sm text-brand-navy">
            Approved reviews are temporarily unavailable.
          </p>
          <button
            type="button"
            onClick={() => loadTestimonials()}
            className="mt-3 font-body text-xs font-bold underline underline-offset-4"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && total === 0 && (
        <p className="py-8 text-center font-body text-sm text-accent">
          No approved reviews to display yet.
        </p>
      )}

      {!loading && !error && total > 0 && (
        <div className="relative mx-auto max-w-3xl px-4 md:px-8">
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${activeIndex * 100}%)` }}
            >
              {testimonials.map((item) => (
                <TestimonialCard key={item.review_id} item={item} />
              ))}
            </div>
          </div>

          {total > 1 && (
            <div className="mt-6 flex items-center justify-center gap-4 md:mt-8 md:gap-6">
              <button
                type="button"
                onClick={prev}
                aria-label="Previous testimonial"
                className="flex h-10 w-10 items-center justify-center border border-architectural text-brand-navy transition-all duration-300 hover:bg-brand-navy hover:text-brand-bg active:scale-95 md:h-11 md:w-11"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2">
                {testimonials.map((item, index) => (
                  <button
                    key={item.review_id}
                    type="button"
                    onClick={() => goTo(index)}
                    aria-label={`Go to testimonial ${index + 1}`}
                    aria-current={index === activeIndex ? "true" : undefined}
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      index === activeIndex
                        ? "w-7 bg-brand-navy"
                        : "w-2 bg-brand-accent/50 hover:bg-brand-accent"
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={next}
                aria-label="Next testimonial"
                className="flex h-10 w-10 items-center justify-center border border-architectural text-brand-navy transition-all duration-300 hover:bg-brand-navy hover:text-brand-bg active:scale-95 md:h-11 md:w-11"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          )}

          {total > 1 && (
            <p className="mt-4 text-center font-body text-[10px] tracking-wider text-accent md:text-xs">
              {activeIndex + 1} of {total}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
