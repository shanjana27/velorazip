import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isAxiosError } from "axios";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { adminApi } from "@/services/adminApi";
import type { AdminOverview } from "@/types/admin";

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The admin overview could not be loaded.";
}

const cards: Array<{ key: keyof AdminOverview["metrics"]; label: string; to: string }> = [
  { key: "customers", label: "Customers", to: "/admin/customers" },
  { key: "products", label: "Products", to: "/admin/products" },
  { key: "saved_hampers", label: "Saved hampers", to: "/admin/customers" },
  { key: "quotations_pending_review", label: "Quotes to review", to: "/admin/quotations" },
  { key: "enquiries_pending_review", label: "Enquiries to review", to: "/admin/enquiries" },
  { key: "active_orders", label: "Active orders", to: "/admin/orders" },
  { key: "low_stock_products", label: "Low stock", to: "/admin/inventory" },
  { key: "feedback", label: "Feedback received", to: "/admin/feedback" },
];

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError("");
    void adminApi.overview().then(setData).catch((reason: unknown) => setError(errorText(reason)))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Administration"
        title="Business overview"
        description="Live operational counts from Velora's authenticated business records."
        breadcrumbs={[{ label: "Admin" }]}
        action={<Link className="button button--primary" to="/admin/products">Manage catalogue</Link>}
      />
      {loading && <p role="status" className="admin-state">Loading business overview…</p>}
      {error && <div className="admin-alert" role="alert"><p>{error}</p><Button variant="secondary" onClick={load}>Try again</Button></div>}
      {data && (
        <>
          <section className="admin-metric-grid" aria-label="Business metrics">
            {cards.map((card) => (
              <Link className="admin-metric-card" to={card.to} key={card.key}>
                <span>{card.label}</span>
                <strong>{data.metrics[card.key].toLocaleString()}</strong>
              </Link>
            ))}
          </section>
          <div className="admin-overview-grid">
            <section className="admin-panel">
              <header><div><p className="eyebrow">Recent activity</p><h2>Quotations</h2></div><Link to="/admin/quotations">View all</Link></header>
              {data.recent.quotations.length === 0 ? <p className="admin-empty">No quotations have been generated.</p> : (
                <ul className="admin-record-list">
                  {data.recent.quotations.map((quote) => (
                    <li key={quote._id}>
                      <div><strong>{quote.quotation_reference ?? "Historical quotation"}</strong><span>{quote.company_details?.legal_name ?? quote.hamper_name}</span></div>
                      <span className={`admin-status admin-status--${quote.status ?? "draft"}`}>{quote.status ?? "draft"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="admin-panel">
              <header><div><p className="eyebrow">Review queue</p><h2>Enquiries</h2></div><Link to="/admin/enquiries">Review all</Link></header>
              {data.recent.enquiries.length === 0 ? <p className="admin-empty">No customer enquiries have been submitted.</p> : (
                <ul className="admin-record-list">
                  {data.recent.enquiries.map((enquiry) => (
                    <li key={enquiry._id}>
                      <div><strong>{enquiry.enquiry_reference}</strong><span>{enquiry.quotation_reference}</span></div>
                      <span className={`admin-status admin-status--${enquiry.status}`}>{enquiry.status.replace(/_/g, " ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="admin-panel">
              <header><div><p className="eyebrow">Fulfilment</p><h2>Orders</h2></div><Link to="/admin/orders">Manage orders</Link></header>
              {data.recent.orders.length === 0 ? <p className="admin-empty">No authorised orders exist yet. Enquiries and quotations are not orders.</p> : (
                <ul className="admin-record-list">
                  {data.recent.orders.map((order) => (
                    <li key={order._id}>
                      <div><strong>{order.order_reference ?? "Order"}</strong><span>{order.recipient_count} recipients · INR {order.total_price_inr.toFixed(2)}</span></div>
                      <span className={`admin-status admin-status--${order.status}`}>{order.status.replace(/_/g, " ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="admin-panel admin-stock-panel">
              <header><div><p className="eyebrow">Inventory confidence</p><h2>Stock counts</h2></div><Link to="/admin/inventory">Update inventory</Link></header>
              <p><strong>{data.metrics.stock_counts_known}</strong> of {data.metrics.products} catalogue products have verified stock counts.</p>
              <p className="admin-muted">Unknown stock remains unknown until an administrator records a verified count.</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
