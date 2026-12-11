import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { feedbackApi } from "@/services/api";
import type { CustomerFeedback, FeedbackCategory } from "@/types";

type LoadState = "loading" | "ready" | "error";

const categories: Array<{ value: FeedbackCategory; label: string }> = [
  { value: "product_quality", label: "Product quality" },
  { value: "hamper_design", label: "Hamper design" },
  { value: "delivery", label: "Delivery" },
  { value: "overall_experience", label: "Overall experience" },
];

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}

function categoryLabel(feedback: CustomerFeedback): string {
  return categories.find((category) => category.value === feedback.category)?.label ?? "Earlier feedback";
}

function feedbackRating(feedback: CustomerFeedback): number | undefined {
  return feedback.rating ?? feedback.overall_rating;
}

function feedbackComments(feedback: CustomerFeedback): string {
  return feedback.comments ?? feedback.feedback_comments ?? "";
}

export function CustomerFeedbackPage() {
  const [feedback, setFeedback] = useState<CustomerFeedback[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState("");
  const [category, setCategory] = useState<FeedbackCategory>("overall_experience");
  const [rating, setRating] = useState("5");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reload = useCallback(async () => {
    setState("loading");
    setLoadError("");
    try {
      setFeedback(await feedbackApi.list());
      setState("ready");
    } catch (reason) {
      setLoadError(messageFrom(reason));
      setState("error");
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError("");
    setSuccess("");
    try {
      await feedbackApi.submit({
        category,
        rating: Number(rating),
        ...(comments.trim() ? { comments: comments.trim() } : {}),
      });
      setComments("");
      setSuccess("Thank you. Your feedback has been received.");
      await reload();
    } catch (reason) {
      setSubmitError(messageFrom(reason));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="customer-feedback-page">
      <PageHeader
        eyebrow="Your experience"
        title="My Feedback"
        description="Share feedback about your Velora experience and review your previous submissions."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "My Feedback" }]}
      />
      <form className="customer-feedback-form" onSubmit={(event) => void submit(event)}>
        <div className="customer-feedback-form__intro">
          <p className="eyebrow">Help us improve</p>
          <h2>Share your feedback</h2>
        </div>
        <label>
          Feedback category
          <select value={category} onChange={(event) => setCategory(event.target.value as FeedbackCategory)}>
            {categories.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>
          Rating
          <select value={rating} onChange={(event) => setRating(event.target.value)}>
            {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
          </select>
        </label>
        <label className="customer-feedback-form__wide">
          Comments <span className="customer-form-optional">(optional)</span>
          <textarea
            maxLength={2000}
            rows={4}
            value={comments}
            onChange={(event) => setComments(event.target.value)}
          />
        </label>
        {submitError && <p className="customer-form-message customer-form-message--error" role="alert">{submitError}</p>}
        {success && <p className="customer-form-message customer-form-message--success" role="status">{success}</p>}
        <div className="customer-feedback-form__actions">
          <Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit feedback"}</Button>
        </div>
      </form>

      <section className="customer-feedback-history">
        <div className="dashboard-panel__heading">
          <div><p className="eyebrow">Your submissions</p><h2>Feedback history</h2></div>
        </div>
        {state === "loading" && <p className="dashboard-state" role="status">Loading your feedback…</p>}
        {state === "error" && (
          <div className="dashboard-state dashboard-state--error" role="alert">
            <p>{loadError}</p><Button variant="secondary" onClick={() => void reload()}>Try again</Button>
          </div>
        )}
        {state === "ready" && feedback.length === 0 && (
          <p className="dashboard-empty-inline">Your submitted feedback will appear here. No reviews or responses are assumed.</p>
        )}
        {state === "ready" && feedback.length > 0 && (
          <div className="customer-feedback-list">
            {feedback.map((item) => (
              <article className="customer-feedback-card" key={item._id}>
                <div className="customer-feedback-card__heading">
                  <div><p className="eyebrow">{categoryLabel(item)}</p><h3>{feedbackRating(item) ? `${feedbackRating(item)} / 5 rating` : "Rating unavailable"}</h3></div>
                  <span className="quote-status quote-status--received">Received · {dateLabel(item.submitted_at)}</span>
                </div>
                {feedbackComments(item) ? <p>{feedbackComments(item)}</p> : <p className="customer-feedback-card__muted">No written comments.</p>}
                {item.admin_response && <p className="customer-feedback-card__response"><strong>Velora response</strong>{item.admin_response}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
