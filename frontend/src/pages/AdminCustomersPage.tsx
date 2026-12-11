import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminCustomer, AdminPagination } from "@/types/admin";

type CustomerDetails = {
  customer: AdminCustomer;
  hampers: Array<{ _id: string; name: string; occasion: string; recipient_count: number; selected_products: string[]; updated_at: string }>;
  quotations: Array<{ _id: string; quotation_reference: string; status: string; hamper_name: string; recipient_count: number; generated_at: string }>;
  enquiries: Array<{ _id: string; enquiry_reference: string; quotation_reference: string; status: string; submitted_at: string }>;
  orders: Array<{ _id: string; order_reference: string; status: string; recipient_count: number; total_price_inr: number; created_at: string }>;
  feedback: Array<{ _id: string; category?: string; rating?: number; review_status?: string; submitted_at: string }>;
  notes: Array<{ _id: string; note: string; created_at: string; author_id?: { name?: string; email?: string } }>;
};

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The customer records could not be loaded.";
}

export function AdminCustomersPage() {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [details, setDetails] = useState<CustomerDetails | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.customers({ page, limit: 25, ...(search ? { search } : {}) });
      setCustomers(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { void load(); }, [load]);

  const openCustomer = async (customer: AdminCustomer) => {
    setError("");
    setNotice("");
    try {
      setDetails(await adminApi.customer(customer.id ?? customer._id) as CustomerDetails);
      setNote("");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const addNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!details) return;
    setError("");
    setNotice("");
    try {
      await adminApi.addCustomerNote(details.customer.id ?? details.customer._id, note.trim());
      setNote("");
      setNotice("Internal customer note added.");
      const updated = await adminApi.customer(details.customer.id ?? details.customer._id) as CustomerDetails;
      setDetails(updated);
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Customer management"
        title="Customers"
        description="Review real customer profiles and owner-associated business records. Passwords and credentials are never displayed."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Customers" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Registered accounts</p><h2>Customer list</h2></div></header>
        <label className="admin-search">Search by name, email or company
          <input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} />
        </label>
        {loading ? <p className="admin-state" role="status">Loading customers…</p> : customers.length === 0 ? (
          <p className="admin-empty">No registered customers match this search.</p>
        ) : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Customer</th><th>Company</th><th>Phone</th><th>Joined</th><th>Record</th></tr></thead>
            <tbody>{customers.map((customer) => (
              <tr key={customer.id ?? customer._id}>
                <td><strong>{customer.name}</strong><span>{customer.email}</span></td>
                <td>{customer.company_name || "Not provided"}</td><td>{customer.phone || "Not provided"}</td>
                <td>{customer.created_at ? new Date(customer.created_at).toLocaleDateString() : "Unavailable"}</td>
                <td><Button variant="text" onClick={() => void openCustomer(customer)}>View details</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>

      {details && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">Customer account</p><h2>{details.customer.name}</h2></div><Button variant="text" onClick={() => setDetails(null)}>Close</Button></header>
          <dl className="admin-detail-grid">
            <div><dt>Email</dt><dd>{details.customer.email}</dd></div>
            <div><dt>Company</dt><dd>{details.customer.company_name || "Not provided"}</dd></div>
            <div><dt>Phone</dt><dd>{details.customer.phone || "Not provided"}</dd></div>
            <div><dt>Account created</dt><dd>{new Date(details.customer.created_at).toLocaleDateString()}</dd></div>
            <div><dt>Company address</dt><dd>{details.customer.company_address || "Not provided"}</dd></div>
            <div><dt>Delivery address</dt><dd>{details.customer.delivery_address || "Not provided"}</dd></div>
          </dl>
          <div className="admin-related-grid">
            <section><h3>Saved hampers ({details.hampers.length})</h3>{details.hampers.length ? details.hampers.map((item) => <p key={item._id}><strong>{item.name}</strong> · {item.selected_products.length} products · {item.recipient_count} recipients</p>) : <p className="admin-muted">No saved hampers.</p>}</section>
            <section><h3>Quotations ({details.quotations.length})</h3>{details.quotations.length ? details.quotations.map((item) => <p key={item._id}><strong>{item.quotation_reference}</strong> · {item.status} · {item.recipient_count} recipients</p>) : <p className="admin-muted">No quotations.</p>}</section>
            <section><h3>Enquiries ({details.enquiries.length})</h3>{details.enquiries.length ? details.enquiries.map((item) => <p key={item._id}><strong>{item.enquiry_reference}</strong> · {item.status}</p>) : <p className="admin-muted">No enquiries.</p>}</section>
            <section><h3>Orders ({details.orders.length})</h3>{details.orders.length ? details.orders.map((item) => <p key={item._id}><strong>{item.order_reference}</strong> · {item.status} · INR {item.total_price_inr.toFixed(2)}</p>) : <p className="admin-muted">No confirmed orders.</p>}</section>
            <section><h3>Feedback ({details.feedback.length})</h3>{details.feedback.length ? details.feedback.map((item) => <p key={item._id}>{item.category ?? "Legacy feedback"} · {item.rating ?? "—"}/5 · {item.review_status ?? "received"}</p>) : <p className="admin-muted">No feedback.</p>}</section>
          </div>
          <form className="admin-note-form" onSubmit={(event) => void addNote(event)}>
            <label>Internal note<textarea required minLength={1} maxLength={3000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></label>
            <Button type="submit">Add internal note</Button>
          </form>
          {details.notes.length > 0 && <div className="admin-note-list"><h3>Internal notes</h3>{details.notes.map((item) => <article key={item._id}><p>{item.note}</p><small>{item.author_id?.name ?? "Administrator"} · {new Date(item.created_at).toLocaleString()}</small></article>)}</div>}
        </section>
      )}
    </div>
  );
}
