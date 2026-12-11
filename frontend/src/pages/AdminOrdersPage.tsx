import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminOrder, AdminPagination, AdminQuotation } from "@/types/admin";

type Note = { _id: string; note: string; created_at: string; author_id?: { name?: string } };
type Status = "placed" | "processing" | "preparing" | "shipped" | "out_for_delivery" | "delivered" | "cancelled";
const statusTransitions: Record<string, Status[]> = {
  placed: ["processing", "cancelled"],
  processing: ["preparing", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};
function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The order operation failed.";
}
function customerName(order: AdminOrder): string {
  return typeof order.user_id === "string" ? order.user_id : `${order.user_id.name} · ${order.user_id.email}`;
}

export function AdminOrdersPage() {
  const location = useLocation();
  const trackingOnly = location.pathname.endsWith("/tracking");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [acceptedQuotes, setAcceptedQuotes] = useState<AdminQuotation[]>([]);
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [quotationId, setQuotationId] = useState("");
  const [nextStatus, setNextStatus] = useState<Status>("processing");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [courier, setCourier] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [orderResult, quoteResult] = await Promise.all([
        adminApi.orders({ page, limit: 25 }),
        adminApi.quotations({ limit: 100 }),
      ]);
      setOrders(orderResult.items);
      setPagination(orderResult.pagination);
      setAcceptedQuotes(quoteResult.items.filter((quote) => quote.status === "accepted" && quote.final_terms));
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const open = async (order: AdminOrder) => {
    setError("");
    try {
      const result = await adminApi.order(order._id);
      setSelected(result.order);
      setNotes(result.notes as Note[]);
      setNextStatus(result.order.status as Status);
      setTrackingNumber(result.order.tracking_number ?? "");
      setCourier(result.order.courier_name ?? "");
      setDeliveryDate(result.order.estimated_delivery_date?.slice(0, 10) ?? "");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const createOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quotationId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const order = await adminApi.createOrder(quotationId);
      setNotice(`Order ${order.order_reference ?? ""} was created from the customer-accepted quotation.`);
      setQuotationId("");
      await load();
      await open(order);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const updateOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await adminApi.updateOrder(selected._id, {
        status: nextStatus,
        tracking_number: trackingNumber || undefined,
        courier_name: courier || undefined,
        estimated_delivery_date: deliveryDate ? new Date(`${deliveryDate}T00:00:00.000Z`).toISOString() : null,
        customer_note: customerNote.trim() || undefined,
      });
      setSelected(updated);
      setNotice("Order status and available tracking information saved.");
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
      await adminApi.addNote("order", selected._id, internalNote);
      const result = await adminApi.order(selected._id);
      setNotes(result.notes as Note[]);
      setInternalNote("");
      setNotice("Internal order note added.");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow={trackingOnly ? "Fulfilment updates" : "Authorised order management"}
        title={trackingOnly ? "Order tracking" : "Orders"}
        description="Orders are created only after the customer accepts confirmed quotation terms. Enquiries and estimates do not create orders."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: trackingOnly ? "Order tracking" : "Orders" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {!trackingOnly && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">Create confirmed order</p><h2>Customer-accepted quotations</h2></div></header>
          <form className="admin-form-grid admin-form-grid--compact" onSubmit={(event) => void createOrder(event)}>
            <label className="admin-form-wide">Accepted quotation
              <select required value={quotationId} onChange={(event) => setQuotationId(event.target.value)}>
                <option value="">Select a customer-accepted quote</option>
                {acceptedQuotes.map((quote) => <option value={quote._id} key={quote._id}>
                  {quote.quotation_reference} · {quote.company_details?.legal_name ?? quote.hamper_name} · INR {quote.final_terms?.final_total_inr.toFixed(2)}
                </option>)}
              </select>
            </label>
            <p className="admin-muted admin-form-wide">Backend verifies customer acceptance and confirmed terms, then snapshots the accepted product, quantity, pricing, company and personalisation data.</p>
            <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving || !acceptedQuotes.length}>{saving ? "Creating…" : "Create authorised order"}</Button></div>
          </form>
          {acceptedQuotes.length === 0 && <p className="admin-empty">No customer-accepted quotations are ready for order creation.</p>}
        </section>
      )}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Persisted records</p><h2>{trackingOnly ? "Orders with current tracking data" : "Order register"}</h2></div></header>
        {loading ? <p className="admin-state" role="status">Loading orders…</p> : orders.length === 0 ? (
          <p className="admin-empty">No authorised orders exist. Orders are not generated from enquiries or quotations alone.</p>
        ) : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Order</th><th>Customer / company</th><th>Hamper</th><th>Recipients</th><th>Confirmed total</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{orders.map((order) => {
              const companyDetails = typeof order.order_snapshot?.company_details?.legal_name === "string"
                ? order.order_snapshot.company_details.legal_name
                : "";
              return <tr key={order._id}>
                <td><strong>{order.order_reference ?? order._id}</strong><span>{new Date(order.created_at).toLocaleDateString()}</span></td>
                <td>{customerName(order)}{companyDetails && <span>{companyDetails}</span>}</td>
                <td>{order.order_snapshot?.hamper_name ?? "Snapshot unavailable"}</td>
                <td>{order.recipient_count}</td><td>INR {order.total_price_inr.toFixed(2)}</td>
                <td><span className={`admin-status admin-status--${order.status}`}>{order.status.replace(/_/g, " ")}</span></td>
                <td><Button variant="text" onClick={() => void open(order)}>Manage</Button></td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>
      {selected && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">{selected.order_reference}</p><h2>{selected.order_snapshot?.hamper_name ?? "Order details"}</h2></div><Button variant="text" onClick={() => setSelected(null)}>Close</Button></header>
          <p className="admin-muted">{customerName(selected)} · {selected.recipient_count} recipients · Confirmed INR {selected.total_price_inr.toFixed(2)}</p>
          <h3>Order product snapshot</h3>
          {selected.order_snapshot?.products?.length ? <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Product</th><th>Unit price</th><th>Qty / hamper</th><th>Total qty</th><th>Subtotal</th></tr></thead>
            <tbody>{selected.order_snapshot.products.map((item) => <tr key={item.product_id}><td>{item.product_id} · {item.product_name}</td><td>INR {item.unit_price_inr.toFixed(2)}</td><td>{item.quantity_per_hamper}</td><td>{item.total_quantity}</td><td>INR {item.subtotal_inr.toFixed(2)}</td></tr>)}</tbody>
          </table></div> : <p className="admin-empty">Product snapshot unavailable.</p>}
          <form className="admin-form-grid" onSubmit={(event) => void updateOrder(event)}>
            <label>Order status<select value={nextStatus} onChange={(event) => setNextStatus(event.target.value as Status)}>
              <option value={selected.status}>Keep {selected.status.replace(/_/g, " ")}</option>
              {(statusTransitions[selected.status] ?? []).map((status) => <option value={status} key={status}>{status.replace(/_/g, " ")}</option>)}
            </select></label>
            <label>Tracking number<input maxLength={120} value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} placeholder="Only enter a verified number" /></label>
            <label>Courier<input maxLength={120} value={courier} onChange={(event) => setCourier(event.target.value)} placeholder="Only enter a confirmed courier" /></label>
            <label>Estimated delivery date<input type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label>
            <label className="admin-form-wide">Customer-visible update<input maxLength={500} value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} placeholder="Optional accurate status note" /></label>
            <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save tracking update"}</Button></div>
          </form>
          <ol className="admin-order-history">{(selected.status_history ?? []).map((item, index) => <li key={`${item.changed_at}-${index}`}><strong>{item.status.replace(/_/g, " ")}</strong><time>{new Date(item.changed_at).toLocaleString()}</time>{item.customer_note && <p>{item.customer_note}</p>}</li>)}</ol>
          <form className="admin-note-form" onSubmit={(event) => void addNote(event)}><label>Internal note<textarea maxLength={3000} rows={2} required value={internalNote} onChange={(event) => setInternalNote(event.target.value)} /></label><Button type="submit">Add internal note</Button></form>
          {notes.map((item) => <p className="admin-note-inline" key={item._id}>{item.note} · {item.author_id?.name ?? "Administrator"}</p>)}
        </section>
      )}
    </div>
  );
}
