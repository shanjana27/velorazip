import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminFeedback, AdminPagination } from "@/types/admin";

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "Feedback could not be updated.";
}
function customerName(item: AdminFeedback) {
  return typeof item.user_id === "string" ? item.user_id : `${item.user_id.name} · ${item.user_id.email}`;
}

export function AdminFeedbackPage() {
  const [feedback, setFeedback] = useState<AdminFeedback[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminFeedback | null>(null);
  const [reviewStatus, setReviewStatus] = useState<"received" | "reviewed">("received");
  const [response, setResponse] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.feedback({ page, limit: 25 });
      setFeedback(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const open = (item: AdminFeedback) => {
    setSelected(item);
    setReviewStatus(item.review_status);
    setResponse(item.admin_response ?? "");
    setNotice("");
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminApi.reviewFeedback(selected._id, {
        review_status: reviewStatus,
        admin_response: response,
      });
      setSelected(updated);
      setNotice("Feedback review state and customer-visible response saved.");
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Customer experience"
        title="Feedback"
        description="Review actual customer submissions. Any response entered here is customer-visible; internal notes are managed separately."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Feedback" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Customer submissions</p><h2>Feedback inbox</h2></div></header>
        {loading ? <p className="admin-state" role="status">Loading feedback…</p> : feedback.length === 0 ? (
          <p className="admin-empty">No feedback submissions have been received.</p>
        ) : <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Customer</th><th>Category</th><th>Rating</th><th>Submitted</th><th>Review state</th><th>Action</th></tr></thead>
          <tbody>{feedback.map((item) => <tr key={item._id}>
            <td>{customerName(item)}</td><td>{item.category?.replace(/_/g, " ") ?? "Legacy feedback"}</td>
            <td>{item.rating ?? item.overall_rating ?? "—"} / 5</td><td>{new Date(item.submitted_at).toLocaleDateString()}</td>
            <td><span className={`admin-status admin-status--${item.review_status}`}>{item.review_status}</span></td>
            <td><Button variant="text" onClick={() => open(item)}>Review</Button></td>
          </tr>)}</tbody>
        </table></div>}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>
      {selected && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">Customer feedback</p><h2>{customerName(selected)}</h2></div><Button variant="text" onClick={() => setSelected(null)}>Close</Button></header>
          <dl className="admin-detail-grid">
            <div><dt>Category</dt><dd>{selected.category?.replace(/_/g, " ") ?? "Legacy feedback"}</dd></div>
            <div><dt>Rating</dt><dd>{selected.rating ?? selected.overall_rating ?? "Unavailable"} / 5</dd></div>
            <div><dt>Submitted</dt><dd>{new Date(selected.submitted_at).toLocaleString()}</dd></div>
            <div><dt>Comments</dt><dd>{selected.comments ?? selected.feedback_comments ?? "No comment provided."}</dd></div>
          </dl>
          <form className="admin-form-grid" onSubmit={(event) => void save(event)}>
            <label>Review state<select value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as typeof reviewStatus)}><option value="received">Received</option><option value="reviewed">Reviewed</option></select></label>
            <label className="admin-form-wide">Customer-visible response<textarea rows={4} maxLength={2000} value={response} onChange={(event) => setResponse(event.target.value)} placeholder="Leave blank if no response is appropriate" /></label>
            <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save review"}</Button></div>
          </form>
        </section>
      )}
    </div>
  );
}
