import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { enquiryApi, quotationApi } from "@/services/api";
import { currentQuotationIdKey } from "@/services/quotation";
import type { EnquiryRecord, QuotationRecord } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function money(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

export function EnquiryPage() {
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();
  const quotationId = window.sessionStorage.getItem(currentQuotationIdKey);
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [enquiry, setEnquiry] = useState<EnquiryRecord | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let active = true;
    if (authStatus === "loading") return () => { active = false; };
    if (!quotationId) {
      setLoadState("error");
      setError("Create a quotation before submitting a gifting enquiry.");
      return () => { active = false; };
    }

    Promise.all([quotationApi.getById(quotationId), enquiryApi.list()])
      .then(([record, enquiries]) => {
        if (!active) return;
        setQuotation(record);
        setEnquiry(enquiries.find((item) => item.quotation_id === record._id) ?? null);
        setLoadState("ready");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(messageFrom(reason));
        setLoadState("error");
      });
    return () => { active = false; };
  }, [authStatus, quotationId]);

  const submit = async () => {
    if (!quotation?.pricing) return;
    setSubmitting(true);
    setError("");
    setSuccessMessage("");
    try {
      const result = await enquiryApi.submit(quotation._id);
      setEnquiry(result.enquiry);
      setSuccessMessage(
        result.duplicate
          ? "An enquiry for this quotation was already submitted. Its current status is shown below."
          : "Your enquiry was submitted successfully and is pending review."
      );
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="enquiry-page">
      <header className="personalisation-header">
        <div>
          <p className="eyebrow">Gifting journey · Step 7 of 7</p>
          <h1>Submit your gifting enquiry</h1>
          <p>Send your saved quotation snapshot to Velora for review. This does not confirm an order.</p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/create/quotation")}>Back to quotation</Button>
      </header>

      {loadState === "loading" && <p role="status">Loading your quotation and enquiry status…</p>}
      {loadState === "error" && (
        <section className="final-preview-state" role="alert">
          <p>{error}</p>
          <Button variant="primary" onClick={() => navigate("/create/preview")}>Return to final preview</Button>
        </section>
      )}
      {loadState === "ready" && quotation && (
        quotation.pricing && quotation.company_details ? (
        <section className="enquiry-panel">
          <div className="enquiry-panel__details">
            <p className="eyebrow">Quotation snapshot</p>
            <h2>{quotation.quotation_reference}</h2>
            <p>{quotation.company_details.legal_name} · {quotation.hamper_name}</p>
            <dl className="quote-pricing">
              <div><dt>Recipients</dt><dd>{quotation.recipient_count}</dd></div>
              <div><dt>Known product estimate</dt><dd>{money(quotation.pricing.estimated_total_inr)}</dd></div>
              <div><dt>Packaging, customisation, delivery and tax</dt><dd>Pending confirmation</dd></div>
            </dl>
            <p className="personalisation-note">
              Your submitted enquiry will reference this immutable quotation snapshot. Catalogue updates will not change its figures.
            </p>
          </div>

          <div className="enquiry-panel__action">
            {enquiry ? (
              <>
                <p className="eyebrow">Enquiry received</p>
                <h2>{enquiry.enquiry_reference}</h2>
                <p>Quotation {enquiry.quotation_reference}</p>
                <span className={`quote-status quote-status--${enquiry.status}`}>
                  {enquiry.status.replace("_", " ")}
                </span>
                <p className="personalisation-note">
                  Your enquiry is not marked accepted, confirmed, or paid.
                </p>
                <Button variant="secondary" disabled>Enquiry already submitted</Button>
              </>
            ) : (
              <>
                <p className="eyebrow">Ready when you are</p>
                <h2>Request a review</h2>
                <p>We will review your requirements and follow up using the company contact details saved with the quotation.</p>
                <Button variant="primary" disabled={submitting} onClick={() => void submit()}>
                  {submitting ? "Submitting…" : "Submit Enquiry"}
                </Button>
              </>
            )}
            {successMessage && <p className="enquiry-success" role="status">{successMessage}</p>}
            {error && <p className="personalisation-error" role="alert">{error}</p>}
            <Button variant="text" onClick={() => navigate("/dashboard/quotations")}>
              View quotations &amp; enquiries
            </Button>
          </div>
        </section>
        ) : (
          <section className="final-preview-state" role="alert">
            <p>This historical quotation does not contain the snapshot required for a new enquiry. Generate a current estimate from a saved hamper first.</p>
            <Button variant="primary" onClick={() => navigate("/create/preview")}>Create a current estimate</Button>
          </section>
        )
      )}
    </main>
  );
}
