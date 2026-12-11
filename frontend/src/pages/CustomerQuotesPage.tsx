import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { enquiryApi, quotationApi } from "@/services/api";
import { currentQuotationIdKey, downloadQuotationPdf } from "@/services/quotation";
import type { EnquiryRecord, QuotationRecord } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function money(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

export function CustomerQuotesPage() {
  const navigate = useNavigate();
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [acceptingId, setAcceptingId] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const reload = useCallback(async () => {
    setLoadState("loading");
    setError("");
    try {
      const [savedQuotations, savedEnquiries] = await Promise.all([
        quotationApi.list(),
        enquiryApi.list(),
      ]);
      setQuotations(savedQuotations);
      setEnquiries(savedEnquiries);
      setLoadState("ready");
    } catch (reason) {
      setError(messageFrom(reason));
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const download = async (quotation: QuotationRecord) => {
    setDownloadingId(quotation._id);
    setError("");
    try {
      await downloadQuotationPdf(quotation._id, quotation.quotation_reference ?? quotation._id);
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setDownloadingId("");
    }
  };

  const acceptQuotation = async (quotation: QuotationRecord) => {
    setAcceptingId(quotation._id);
    setError("");
    setActionMessage("");
    try {
      const result = await quotationApi.accept(quotation._id);
      setQuotations((current) => current.map((item) => item._id === quotation._id ? result.quotation : item));
      setActionMessage(result.duplicate ? "These quotation terms were already accepted." : "Confirmed quotation accepted. The team can now process the request.");
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setAcceptingId("");
    }
  };

  const openQuotation = (quotation: QuotationRecord) => {
    window.sessionStorage.setItem(currentQuotationIdKey, quotation._id);
    navigate("/create/quotation");
  };

  return (
    <div className="customer-quotes-page">
      <PageHeader
        eyebrow="Your workspace"
        title="My Quotations"
        description="Review saved price snapshots, download PDFs, and see any linked enquiry status."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "My Quotations" }]}
        action={<Button variant="primary" onClick={() => navigate("/create/requirements")}>Create a hamper</Button>}
      />

      {loadState === "loading" && <p role="status">Loading your quotations and enquiries…</p>}
      {loadState === "error" && (
        <div className="saved-hampers-state" role="alert">
          <p>{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {actionMessage && <p className="customer-form-message customer-form-message--success" role="status">{actionMessage}</p>}
      {loadState === "ready" && quotations.length === 0 && (
        <section className="saved-hampers-empty">
          <p className="eyebrow">Your quotation history</p>
          <h2>No quotations yet</h2>
          <p>Generate an estimate from a saved hamper to see it here.</p>
          <Button variant="primary" onClick={() => navigate("/create/requirements")}>Start a hamper</Button>
        </section>
      )}
      {loadState === "ready" && quotations.length > 0 && (
        <section className="customer-quotes-list" aria-label="Saved quotations">
          {quotations.map((quotation) => {
            const enquiry = enquiries.find((item) => item.quotation_id === quotation._id);
            return (
              <article className="customer-quote-card" key={quotation._id}>
                <div className="customer-quote-card__heading">
                  <div>
                    <p className="eyebrow">{quotation.quotation_reference ?? "Historical quotation"}</p>
                    <h2>{quotation.hamper_name ?? "Saved hamper"}</h2>
                    <p>
                      {quotation.company_details?.legal_name ?? "Company details unavailable"}
                      {quotation.occasion ? ` · ${quotation.occasion}` : ""}
                    </p>
                  </div>
                  <div className="customer-quote-card__statuses">
                    <span className={`quote-status quote-status--${quotation.status ?? "draft"}`}>
                      Quotation: {(quotation.status ?? "historical").replace("_", " ")}
                    </span>
                    <span className={`quote-status quote-status--${enquiry?.status ?? "none"}`}>
                      Enquiry: {enquiry?.status.replace("_", " ") ?? "not submitted"}
                    </span>
                  </div>
                </div>
                <dl>
                  <div><dt>Recipients</dt><dd>{quotation.recipient_count ?? "—"}</dd></div>
                  <div>
                    <dt>{quotation.pricing ? "Known product estimate" : "Recorded historical total"}</dt>
                    <dd>{money(quotation.pricing?.estimated_total_inr ?? quotation.total_order_price_inr)}</dd>
                  </div>
                  {quotation.final_terms && <div>
                    <dt>Confirmed quotation total</dt>
                    <dd>{money(quotation.final_terms.final_total_inr)}</dd>
                  </div>}
                  {quotation.final_terms && <div>
                    <dt>Confirmed per recipient</dt>
                    <dd>{money(quotation.final_terms.per_recipient_inr)}</dd>
                  </div>}
                  <div><dt>Generated</dt><dd>{new Date(quotation.generated_at).toLocaleDateString()}</dd></div>
                </dl>
                <p className="personalisation-note">{quotation.final_terms
                  ? `Final terms include confirmed charges and ${quotation.final_terms.gst.treatment === "not_applicable" ? "no applicable GST" : `GST ${quotation.final_terms.gst.treatment} at ${quotation.final_terms.gst.rate_percent}%`}.`
                  : "Packaging, customisation, delivery, bulk discounts, and GST are pending confirmation."}</p>
                {quotation.final_terms && <dl className="customer-final-terms">
                  <div><dt>Confirmed product subtotal</dt><dd>{money(quotation.final_terms.product_subtotal_inr)}</dd></div>
                  {Object.entries(quotation.final_terms.charges).map(([key, charge]) => (
                    <div key={key}><dt>{key.replace(/_/g, " ")}</dt><dd>{charge.status === "not_applicable" ? "Not applicable" : money(charge.amount_inr ?? 0)}</dd></div>
                  ))}
                  <div><dt>Confirmed bulk discount</dt><dd>−{money(quotation.final_terms.bulk_discount_inr)}</dd></div>
                  <div><dt>GST amount</dt><dd>{money(quotation.final_terms.gst.amount_inr)}</dd></div>
                  <div><dt>Pre-tax total</dt><dd>{money(quotation.final_terms.pre_tax_total_inr)}</dd></div>
                </dl>}
                {quotation.status === "accepted" && <p className="personalisation-note">You accepted these quotation terms. An order is created only after the authorized order-management process confirms it.</p>}
                <div className="customer-quote-card__actions">
                  <Button variant="secondary" onClick={() => void download(quotation)}
                    disabled={downloadingId === quotation._id}>
                    {downloadingId === quotation._id ? "Preparing PDF…" : "Download PDF"}
                  </Button>
                  <Button variant="primary" onClick={() => openQuotation(quotation)}>Open quotation</Button>
                  {quotation.status === "sent" && quotation.final_terms && (
                    <Button variant="primary" disabled={acceptingId === quotation._id} onClick={() => void acceptQuotation(quotation)}>
                      {acceptingId === quotation._id ? "Accepting…" : "Accept confirmed terms"}
                    </Button>
                  )}
                  {!enquiry && quotation.pricing && (
                    <Button variant="text" onClick={() => {
                      window.sessionStorage.setItem(currentQuotationIdKey, quotation._id);
                      navigate("/create/enquiry");
                    }}>Submit enquiry</Button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
      {error && loadState === "ready" && <p className="personalisation-error" role="alert">{error}</p>}
    </div>
  );
}
