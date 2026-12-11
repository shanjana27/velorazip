import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminEnquiry, AdminPagination } from "@/types/admin";

type Note = { _id: string; note: string; created_at: string; author_id?: { name?: string } };
type Status = AdminEnquiry["status"];
const statuses: Status[] = ["pending_review", "in_review", "awaiting_customer_info", "responded", "accepted", "declined", "closed"];
function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The enquiry could not be updated.";
}
function customer(enquiry: AdminEnquiry): string {
  return typeof enquiry.user_id === "string" ? enquiry.user_id : enquiry.user_id ? `${enquiry.user_id.name} · ${enquiry.user_id.email}` : "Customer unavailable";
}

export function AdminEnquiriesPage() {
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminEnquiry | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [status, setStatus] = useState<Status>("pending_review");
  const [publicResponse, setPublicResponse] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.enquiries({ page, limit: 25 });
      setEnquiries(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const open = async (item: AdminEnquiry) => {
    setError("");
    setNotice("");
    try {
      const result = await adminApi.enquiry(item._id);
      setSelected(result.enquiry);
      setNotes(result.notes as Note[]);
      setStatus(result.enquiry.status);
      setPublicResponse(result.enquiry.public_response ?? "");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const update = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminApi.updateEnquiry(selected._id, { status, public_response: publicResponse });
      setSelected(updated);
      setNotice("Enquiry status and customer-visible response saved.");
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const addNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    try {
      await adminApi.addNote("enquiry", selected._id, internalNote);
      const result = await adminApi.enquiry(selected._id);
      setNotes(result.notes as Note[]);
      setInternalNote("");
      setNotice("Internal note added. The customer will not see it.");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Customer conversations"
        title="Enquiries"
        description="Review submitted enquiries separately from quotations and confirmed orders."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Enquiries" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Real submissions</p><h2>Enquiry queue</h2></div></header>
        {loading ? <p className="admin-state" role="status">Loading enquiries…</p> : enquiries.length === 0 ? (
          <p className="admin-empty">No enquiries have been submitted.</p>
        ) : <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Enquiry</th><th>Customer</th><th>Quotation</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{enquiries.map((item) => <tr key={item._id}>
            <td><strong>{item.enquiry_reference}</strong></td><td>{customer(item)}</td><td>{item.quotation_reference}</td>
            <td>{new Date(item.submitted_at).toLocaleDateString()}</td>
            <td><span className={`admin-status admin-status--${item.status}`}>{item.status.replace(/_/g, " ")}</span></td>
            <td><Button variant="text" onClick={() => void open(item)}>Review</Button></td>
          </tr>)}</tbody>
        </table></div>}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>
      {selected && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">{selected.enquiry_reference}</p><h2>Quotation {selected.quotation_reference}</h2></div><Button variant="text" onClick={() => setSelected(null)}>Close</Button></header>
          <p className="admin-muted">{customer(selected)} · Submitted {new Date(selected.submitted_at).toLocaleString()}</p>
          <form className="admin-form-grid" onSubmit={(event) => void update(event)}>
            <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as Status)}>
              {statuses.map((item) => <option value={item} key={item}>{item.replace(/_/g, " ")}</option>)}
            </select></label>
            <label className="admin-form-wide">Customer-visible response<textarea rows={4} maxLength={2000} value={publicResponse} onChange={(event) => setPublicResponse(event.target.value)} placeholder="Only enter an accurate response intended for the customer" /></label>
            <p className="admin-muted admin-form-wide">Marking accepted requires the customer to have accepted a quotation with confirmed final terms. It does not create an order.</p>
            <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save enquiry update"}</Button></div>
          </form>
          <form className="admin-note-form" onSubmit={(event) => void addNote(event)}><label>Internal note<textarea rows={2} maxLength={3000} required value={internalNote} onChange={(event) => setInternalNote(event.target.value)} /></label><Button type="submit">Add internal note</Button></form>
          {notes.map((item) => <p className="admin-note-inline" key={item._id}>{item.note} · {item.author_id?.name ?? "Administrator"}</p>)}
        </section>
      )}
    </div>
  );
}
