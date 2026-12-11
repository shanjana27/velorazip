import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { quotationApi } from "@/services/api";
import { currentQuotationIdKey, downloadQuotationPdf } from "@/services/quotation";
import type { QuotationRecord } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function money(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

export function QuotationPage() {
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();
  const quotationId = window.sessionStorage.getItem(currentQuotationIdKey);
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (authStatus === "loading") return () => { active = false; };
    if (!quotationId) {
      setLoadState("error");
      setError("Create a quotation from the final preview to see its itemised estimate.");
      return () => { active = false; };
    }
    quotationApi.getById(quotationId)
      .then((record) => {
        if (!active) return;
        setQuotation(record);
        setLoadState("ready");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(messageFrom(reason));
        setLoadState("error");
      });
    return () => { active = false; };
  }, [authStatus, quotationId]);

  const downloadPdf = async () => {
    if (!quotation) return;
    setDownloading(true);
    setError("");
    try {
      await downloadQuotationPdf(quotation._id, quotation.quotation_reference ?? quotation._id);
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <main className="quotation-page">
      <header className="personalisation-header">
        <div>
          <p className="eyebrow">Gifting journey · Step 6 of 7</p>
          <h1>Your Quotation Estimate</h1>
          <p>Backend-priced from a saved catalogue snapshot, with unconfirmed charges shown separately.</p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/create/preview")}>Back to final preview</Button>
      </header>

      {loadState === "loading" && <p role="status">Loading your saved quotation…</p>}
      {loadState === "error" && (
        <section className="final-preview-state" role="alert">
          <p>{error}</p>
          <Button variant="primary" onClick={() => navigate("/create/preview")}>Return to final preview</Button>
        </section>
      )}
      {loadState === "ready" && quotation && (
        <>
          <section className="quote-summary">
            <div>
              <p className="eyebrow">Quotation reference</p>
              <h2>{quotation.quotation_reference ?? "Historical quotation"}</h2>
              <p>{quotation.hamper_name ?? "Saved hamper"}{quotation.occasion ? ` · ${quotation.occasion}` : ""}</p>
            </div>
            <div>
              <span className={`quote-status quote-status--${quotation.status ?? "draft"}`}>
                {(quotation.status ?? "historical").replace("_", " ")}
              </span>
              {quotation.company_details && (
                <p>{quotation.recipient_count} recipients · {quotation.company_details.legal_name}</p>
              )}
            </div>
          </section>

          {quotation.pricing && quotation.products ? (
            <section className="quote-panel">
            <div className="quote-panel__heading">
              <div>
                <p className="eyebrow">Price snapshot</p>
                <h2>Itemised products</h2>
              </div>
              <Button variant="secondary" disabled={downloading} onClick={() => void downloadPdf()}>
                {downloading ? "Preparing PDF…" : "Download PDF"}
              </Button>
            </div>
            <div className="quote-table-wrap">
              <table className="quote-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit price</th>
                    <th>Qty / hamper</th>
                    <th>Total qty</th>
                    <th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {quotation.products.map((product) => (
                    <tr key={product.product_id}>
                      <td><strong>{product.product_name}</strong><small>{product.product_id}</small></td>
                      <td>{money(product.unit_price_inr)}</td>
                      <td>{product.quantity_per_hamper}</td>
                      <td>{product.total_quantity}</td>
                      <td>{money(product.subtotal_inr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="quote-pricing">
              <div><dt>Product subtotal per hamper</dt><dd>{money(quotation.pricing.product_subtotal_per_hamper_inr)}</dd></div>
              <div><dt>Product subtotal for {quotation.recipient_count ?? 0} recipients</dt><dd>{money(quotation.pricing.product_subtotal_inr)}</dd></div>
              <div><dt>Packaging, customisation and delivery</dt><dd>Pending confirmation</dd></div>
              <div><dt>Bulk discount</dt><dd>Pending confirmation</dd></div>
              <div><dt>GST rate and amount</dt><dd>Pending verification · not included</dd></div>
              <div className="quote-pricing__total">
                <dt>Known product estimate</dt>
                <dd>{money(quotation.pricing.estimated_total_inr)}</dd>
              </div>
              <div><dt>Known product estimate per recipient</dt><dd>{money(quotation.pricing.estimated_per_recipient_inr)}</dd></div>
            </dl>
            <p className="personalisation-note">{quotation.price_note} This is not a tax invoice or confirmed final quotation.</p>
            </section>
          ) : (
            <section className="quote-panel">
              <p>This historical quotation predates itemised price snapshots. Download its existing PDF for the original details.</p>
              <Button variant="secondary" disabled={downloading} onClick={() => void downloadPdf()}>
                {downloading ? "Preparing PDF…" : "Download historical PDF"}
              </Button>
            </section>
          )}

          {quotation.pricing && (
            <section className="quote-next-step">
              <div>
                <p className="eyebrow">Next · Step 7</p>
                <h2>Send your gifting enquiry</h2>
                <p>Submit this saved quotation for review. Submission does not confirm an order or payment.</p>
              </div>
              <Button variant="primary" onClick={() => navigate("/create/enquiry")}>Continue to enquiry</Button>
            </section>
          )}
          {error && <p className="personalisation-error" role="alert">{error}</p>}
        </>
      )}
    </main>
  );
}
