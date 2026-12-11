import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminPagination, AdminQuotation } from "@/types/admin";
import type { QuotationProduct } from "@/types";

type Note = { _id: string; note: string; created_at: string; author_id?: { name?: string } };
type ChargeDraft = { status: "pending_confirmation" | "confirmed" | "not_applicable"; amount: string };
const chargeKeys = ["packaging", "customisation", "ribbon", "gift_card", "delivery"] as const;
type ChargeKey = typeof chargeKeys[number];
const chargeLabels: Record<ChargeKey, string> = {
  packaging: "Packaging",
  customisation: "Customisation",
  ribbon: "Ribbon",
  gift_card: "Gift card",
  delivery: "Delivery",
};

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The quotation could not be updated.";
}
function userLabel(quotation: AdminQuotation): string {
  return typeof quotation.user_id === "string" ? quotation.user_id : `${quotation.user_id.name} · ${quotation.user_id.email}`;
}

export function AdminQuotationsPage() {
  const [quotations, setQuotations] = useState<AdminQuotation[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminQuotation | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [charges, setCharges] = useState<Record<ChargeKey, ChargeDraft>>({
    packaging: { status: "pending_confirmation", amount: "" },
    customisation: { status: "pending_confirmation", amount: "" },
    ribbon: { status: "pending_confirmation", amount: "" },
    gift_card: { status: "pending_confirmation", amount: "" },
    delivery: { status: "pending_confirmation", amount: "" },
  });
  const [productPrices, setProductPrices] = useState<Record<string, string>>({});
  const [discount, setDiscount] = useState("");
  const [discountConfirmed, setDiscountConfirmed] = useState(false);
  const [pricesConfirmed, setPricesConfirmed] = useState(false);
  const [gstTreatment, setGstTreatment] = useState<"pending" | "exclusive" | "inclusive" | "not_applicable">("pending");
  const [gstRate, setGstRate] = useState("");
  const [termsNote, setTermsNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.quotations({ page, limit: 25 });
      setQuotations(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const open = async (quote: AdminQuotation) => {
    setError("");
    setNotice("");
    try {
      const result = await adminApi.quotation(quote._id);
      setSelected(result.quotation);
      setNotes(result.notes as Note[]);
      setProductPrices(Object.fromEntries((result.quotation.products ?? []).map((product) => [product.product_id, String(product.unit_price_inr)])));
      setCharges({
        packaging: { status: "pending_confirmation", amount: "" },
        customisation: { status: "pending_confirmation", amount: "" },
        ribbon: { status: "pending_confirmation", amount: "" },
        gift_card: { status: "pending_confirmation", amount: "" },
        delivery: { status: "pending_confirmation", amount: "" },
      });
      setGstTreatment("pending");
      setGstRate("");
      setDiscount("");
      setDiscountConfirmed(false);
      setPricesConfirmed(false);
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const submitFinalTerms = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setError("");
    setNotice("");
    if (!pricesConfirmed || !discountConfirmed) {
      setError("Confirm the product prices and bulk discount explicitly before issuing terms.");
      return;
    }
    if (gstTreatment === "pending") {
      setError("Confirm the GST treatment or explicitly mark GST not applicable.");
      return;
    }
    if (chargeKeys.some((key) => charges[key].status === "pending_confirmation")) {
      setError("Confirm each charge amount or explicitly mark it not applicable.");
      return;
    }
    setSaving(true);
    try {
      const products = (selected.products ?? []).map((product) => ({
        product_id: product.product_id,
        unit_price_inr: Number(productPrices[product.product_id]),
      }));
      const chargePayload = Object.fromEntries(chargeKeys.map((key) => [
        key,
        charges[key].status === "not_applicable"
          ? { status: "not_applicable", amount_inr: null }
          : { status: "confirmed", amount_inr: Number(charges[key].amount) },
      ]));
      const quotation = await adminApi.finalizeQuotation(selected._id, {
        products,
        charges: chargePayload,
        bulk_discount_inr: Number(discount),
        gst: gstTreatment === "not_applicable"
          ? { treatment: "not_applicable", rate_percent: null }
          : { treatment: gstTreatment, rate_percent: Number(gstRate) },
        terms_note: termsNote,
      });
      setSelected(quotation);
      setNotice("Confirmed quotation terms and PDF have been saved. The customer may now review and accept them.");
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (status: "under_review" | "declined" | "expired") => {
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const quotation = await adminApi.updateQuotationStatus(selected._id, status);
      setSelected(quotation);
      setNotice(`Quotation marked ${status.replace(/_/g, " ")}.`);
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
      await adminApi.addNote("quotation", selected._id, internalNote);
      const result = await adminApi.quotation(selected._id);
      setNotes(result.notes as Note[]);
      setInternalNote("");
      setNotice("Internal note added. It is not shown to the customer.");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Commercial review"
        title="Quotations"
        description="Review immutable estimate snapshots. Final terms are appended only after each price, charge, discount and tax treatment is explicitly confirmed."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Quotations" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Customer estimates</p><h2>Quotation queue</h2></div></header>
        {loading ? <p className="admin-state" role="status">Loading quotations…</p> : quotations.length === 0 ? (
          <p className="admin-empty">No customer quotations have been generated.</p>
        ) : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Reference</th><th>Company</th><th>Hamper</th><th>Recipients</th><th>Known estimate</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{quotations.map((quote) => (
              <tr key={quote._id}>
                <td><strong>{quote.quotation_reference ?? "Historical"}</strong><span>{new Date(quote.generated_at).toLocaleDateString()}</span></td>
                <td>{quote.company_details?.legal_name ?? "Unavailable"}</td><td>{quote.hamper_name ?? "Historical hamper"}</td>
                <td>{quote.recipient_count ?? "—"}</td><td>INR {(quote.pricing?.estimated_total_inr ?? quote.total_order_price_inr).toFixed(2)}</td>
                <td><span className={`admin-status admin-status--${quote.status ?? "draft"}`}>{quote.status ?? "draft"}</span></td>
                <td><Button variant="text" onClick={() => void open(quote)}>Review</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>

      {selected && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">{selected.quotation_reference}</p><h2>{selected.hamper_name}</h2></div><Button variant="text" onClick={() => setSelected(null)}>Close</Button></header>
          <p className="admin-muted">Customer: {userLabel(selected)} · {selected.company_details?.legal_name ?? "Company unavailable"} · {selected.recipient_count} recipients · {selected.occasion}</p>
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Product / ID</th><th>Qty per hamper</th><th>Total quantity</th><th>Estimate unit price</th></tr></thead>
            <tbody>{(selected.products ?? []).map((product: QuotationProduct) => (
              <tr key={product.product_id}><td><strong>{product.product_name}</strong><span>{product.product_id}</span></td>
                <td>{product.quantity_per_hamper}</td><td>{product.total_quantity}</td><td>INR {product.unit_price_inr.toFixed(2)}</td></tr>
            ))}</tbody>
          </table></div>
          <p className="admin-muted">The original estimate remains unchanged. Product prices below are new customer-facing confirmed terms.</p>

          <div className="admin-action-row">
            <Button variant="secondary" disabled={saving} onClick={() => void setStatus("under_review")}>Mark under review</Button>
            <Button variant="text" disabled={saving} onClick={() => void setStatus("declined")}>Decline</Button>
            <Button variant="text" disabled={saving} onClick={() => void setStatus("expired")}>Expire</Button>
          </div>
          {selected.final_terms && <div className="admin-confirmed-quote">
            <h3>Confirmed terms currently issued</h3>
            <p>Total INR {selected.final_terms.final_total_inr.toFixed(2)} · INR {selected.final_terms.per_recipient_inr.toFixed(2)} per recipient</p>
            <p>Status: {selected.status}. {selected.final_pdf_path ? "The customer PDF is available." : "No final PDF recorded."}</p>
          </div>}

          <form className="admin-form-grid" onSubmit={(event) => void submitFinalTerms(event)}>
            <div className="admin-form-wide"><h3>Confirm product prices</h3><p className="admin-muted">Snapshot quantities are fixed. Enter the agreed unit price for each listed product.</p></div>
            {(selected.products ?? []).map((product) => (
              <label key={product.product_id}>{product.product_id} · {product.product_name} — unit price (INR)
                <input type="number" min="0" step="0.01" required value={productPrices[product.product_id] ?? ""} onChange={(event) => setProductPrices({ ...productPrices, [product.product_id]: event.target.value })} />
              </label>
            ))}
            <label className="admin-checkbox admin-form-wide"><input type="checkbox" checked={pricesConfirmed} onChange={(event) => setPricesConfirmed(event.target.checked)} /> I confirm these product prices for this quotation.</label>

            <div className="admin-form-wide"><h3>Confirm charges</h3><p className="admin-muted">Enter the total charge for this order, or explicitly mark a charge not applicable.</p></div>
            {chargeKeys.map((key) => (
              <div className="admin-charge-field" key={key}>
                <label>{chargeLabels[key]} status<select value={charges[key].status} onChange={(event) => setCharges({
                  ...charges,
                  [key]: { ...charges[key], status: event.target.value as ChargeDraft["status"] },
                })}>
                  <option value="pending_confirmation">Pending confirmation</option><option value="confirmed">Confirmed amount</option><option value="not_applicable">Not applicable</option>
                </select></label>
                {charges[key].status === "confirmed" && <label>{chargeLabels[key]} total (INR)<input type="number" min="0" step="0.01" required value={charges[key].amount} onChange={(event) => setCharges({ ...charges, [key]: { ...charges[key], amount: event.target.value } })} /></label>}
              </div>
            ))}
            <label>Confirmed bulk discount (INR)<input type="number" min="0" step="0.01" required value={discount} onChange={(event) => setDiscount(event.target.value)} placeholder="Enter 0 only if confirmed none" /></label>
            <label className="admin-checkbox"><input type="checkbox" checked={discountConfirmed} onChange={(event) => setDiscountConfirmed(event.target.checked)} /> Discount is verified</label>

            <label>GST treatment<select value={gstTreatment} onChange={(event) => setGstTreatment(event.target.value as typeof gstTreatment)}>
              <option value="pending">Pending verification</option><option value="exclusive">Tax added (exclusive)</option><option value="inclusive">Tax included in total</option><option value="not_applicable">Not applicable</option>
            </select></label>
            {(gstTreatment === "exclusive" || gstTreatment === "inclusive") && <label>Confirmed GST rate (%)<input type="number" min="0" max="100" step="0.01" required value={gstRate} onChange={(event) => setGstRate(event.target.value)} /></label>}
            <label className="admin-form-wide">Terms and conditions<textarea rows={3} maxLength={2000} value={termsNote} onChange={(event) => setTermsNote(event.target.value)} /></label>
            <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>{saving ? "Issuing terms…" : "Calculate and issue confirmed quotation"}</Button></div>
          </form>

          <form className="admin-note-form" onSubmit={(event) => void addNote(event)}>
            <label>Internal note<textarea rows={2} maxLength={3000} value={internalNote} onChange={(event) => setInternalNote(event.target.value)} required /></label><Button type="submit">Add internal note</Button>
          </form>
          {notes.length > 0 && <div className="admin-note-list"><h3>Internal notes</h3>{notes.map((item) => <article key={item._id}><p>{item.note}</p><small>{item.author_id?.name ?? "Administrator"} · {new Date(item.created_at).toLocaleString()}</small></article>)}</div>}
        </section>
      )}
    </div>
  );
}
