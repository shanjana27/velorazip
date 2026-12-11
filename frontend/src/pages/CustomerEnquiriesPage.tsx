import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { enquiryApi, quotationApi } from "@/services/api";
import { downloadQuotationPdf } from "@/services/quotation";
import type { EnquiryRecord, QuotationRecord } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function statusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

function dateLabel(value?: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}

export function CustomerEnquiriesPage() {
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setState("loading");
    setError("");
    try {
      setEnquiries(await enquiryApi.list());
      setState("ready");
    } catch (reason) {
      setError(messageFrom(reason));
      setState("error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="customer-enquiries-page">
      <PageHeader
        eyebrow="Your workspace"
        title="My Enquiries"
        description="Follow the review status of your submitted gifting enquiries."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "My Enquiries" }]}
        action={<Link className="button button--secondary" to="/dashboard/quotations">View quotations</Link>}
      />
      {state === "loading" && <p className="dashboard-state" role="status">Loading your enquiries…</p>}
      {state === "error" && (
        <div className="dashboard-state dashboard-state--error" role="alert">
          <p>{error}</p><Button variant="secondary" onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {state === "ready" && enquiries.length === 0 && (
        <section className="saved-hampers-empty">
          <p className="eyebrow">Your gifting conversations</p>
          <h2>No submitted enquiries yet</h2>
          <p>When you submit an enquiry from a quotation, its reference and review status will appear here.</p>
          <Link className="button button--primary" to="/dashboard/quotations">Review quotations</Link>
        </section>
      )}
      {state === "ready" && enquiries.length > 0 && (
        <div className="customer-enquiry-list">
          {enquiries.map((enquiry) => (
            <article className="customer-enquiry-card" key={enquiry._id}>
              <div>
                <p className="eyebrow">{enquiry.enquiry_reference}</p>
                <h2>Quotation {enquiry.quotation_reference}</h2>
                <p>Submitted {dateLabel(enquiry.submitted_at)}</p>
              </div>
              <div className="customer-enquiry-card__actions">
                <span className={`quote-status quote-status--${enquiry.status}`}>{statusLabel(enquiry.status)}</span>
                <Link className="button button--secondary" to={`/dashboard/enquiries/${enquiry._id}`}>View details</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerEnquiryDetailsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [enquiry, setEnquiry] = useState<EnquiryRecord | null>(null);
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    setState("loading");
    void (async () => {
      try {
        const savedEnquiry = await enquiryApi.getById(id);
        if (!active) return;
        setEnquiry(savedEnquiry);
        const savedQuotation = await quotationApi.getById(savedEnquiry.quotation_id);
        if (!active) return;
        setQuotation(savedQuotation);
        setState("ready");
      } catch (reason) {
        if (!active) return;
        setError(messageFrom(reason));
        setState("error");
      }
    })();
    return () => { active = false; };
  }, [id]);

  const download = async () => {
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
    <div className="customer-enquiry-details-page">
      <PageHeader
        eyebrow="Submitted enquiry"
        title={enquiry?.enquiry_reference ?? "Enquiry details"}
        description="This enquiry is separate from an order. An order appears only after authorized confirmation."
        breadcrumbs={[
          { label: "Dashboard", to: "/dashboard" },
          { label: "My Enquiries", to: "/dashboard/enquiries" },
          { label: "Details" },
        ]}
      />
      {state === "loading" && <p className="dashboard-state" role="status">Loading enquiry details…</p>}
      {state === "error" && <div className="dashboard-state dashboard-state--error" role="alert"><p>{error}</p></div>}
      {state === "ready" && enquiry && (
        <section className="customer-detail-panel">
          <dl>
            <div><dt>Enquiry reference</dt><dd>{enquiry.enquiry_reference}</dd></div>
            <div><dt>Submitted</dt><dd>{dateLabel(enquiry.submitted_at)}</dd></div>
            <div><dt>Status</dt><dd><span className={`quote-status quote-status--${enquiry.status}`}>{statusLabel(enquiry.status)}</span></dd></div>
            <div><dt>Quotation</dt><dd>{enquiry.quotation_reference}</dd></div>
            {quotation?.company_details?.legal_name && <div><dt>Company</dt><dd>{quotation.company_details.legal_name}</dd></div>}
            {quotation?.recipient_count && <div><dt>Recipients</dt><dd>{quotation.recipient_count}</dd></div>}
            {quotation?.pricing && <div><dt>Known product estimate</dt><dd>INR {quotation.pricing.estimated_total_inr.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd></div>}
          </dl>
          {enquiry.public_response && <div className="customer-enquiry-response"><strong>Response from Velora</strong><p>{enquiry.public_response}</p></div>}
          <p className="personalisation-note">Any packaging, customisation, delivery, discount, or tax treatment not present in the saved estimate remains pending confirmation.</p>
          {enquiry.public_response && <div className="customer-enquiry-response"><strong>Response from Velora</strong><p>{enquiry.public_response}</p></div>}
          <div className="customer-detail-panel__actions">
            <Button variant="secondary" onClick={() => navigate("/dashboard/enquiries")}>Back to enquiries</Button>
            {quotation && <Button variant="primary" onClick={() => void download()} disabled={downloading}>{downloading ? "Preparing PDF…" : "Download quotation PDF"}</Button>}
          </div>
          {error && <p className="customer-form-message customer-form-message--error" role="alert">{error}</p>}
        </section>
      )}
    </div>
  );
}
