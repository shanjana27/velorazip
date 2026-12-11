import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { enquiryApi, hamperApi, ordersApi, quotationApi } from "@/services/api";
import type { EnquiryRecord, OrderRecord, QuotationRecord, SavedHamper } from "@/types";

interface DashboardData {
  hampers: SavedHamper[];
  quotations: QuotationRecord[];
  enquiries: EnquiryRecord[];
  orders: OrderRecord[];
}

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function dateLabel(value?: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}

function orderHamperName(order: OrderRecord): string {
  return typeof order.hamper_id === "object" && order.hamper_id ? order.hamper_id.name ?? "Saved hamper" : "Hamper details unavailable";
}

function quotationAmount(quotation: QuotationRecord): string {
  const amount = quotation.pricing?.estimated_total_inr ?? quotation.total_order_price_inr;
  return `INR ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [hampers, quotations, enquiries, orders] = await Promise.all([
        hamperApi.list(),
        quotationApi.list(),
        enquiryApi.list(),
        ordersApi.list(),
      ]);
      setData({ hampers, quotations, enquiries, orders });
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const pendingEnquiries = data?.enquiries.filter((enquiry) =>
    ["pending_review", "in_review"].includes(enquiry.status)
  ).length ?? 0;
  const activeOrders = data?.orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length ?? 0;

  return (
    <div className="customer-dashboard-page">
      <PageHeader
        eyebrow="Your Velora workspace"
        title={`Welcome, ${user?.name ?? "back"}`}
        description="A clear view of your saved designs, quotations, enquiries, and orders."
        breadcrumbs={[{ label: "Dashboard" }]}
        action={<Link className="button button--primary" to="/create/requirements">Create a hamper</Link>}
      />

      {loading && <p className="dashboard-state" role="status">Loading your account overview…</p>}
      {!loading && error && (
        <div className="dashboard-state dashboard-state--error" role="alert">
          <p>{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {!loading && !error && data && (
        <>
          <section className="dashboard-stat-grid" aria-label="Account summary">
            <Link className="dashboard-stat-card" to="/dashboard/saved-hampers">
              <span>Saved hampers</span><strong>{data.hampers.length}</strong><small>Designs in your account</small>
            </Link>
            <Link className="dashboard-stat-card" to="/dashboard/quotations">
              <span>Quotations</span><strong>{data.quotations.length}</strong><small>Saved price snapshots</small>
            </Link>
            <Link className="dashboard-stat-card" to="/dashboard/enquiries">
              <span>Pending enquiries</span><strong>{pendingEnquiries}</strong><small>Awaiting review</small>
            </Link>
            <Link className="dashboard-stat-card" to="/dashboard/orders">
              <span>Active orders</span><strong>{activeOrders}</strong><small>Confirmed customer orders</small>
            </Link>
          </section>

          <section className="dashboard-overview-grid">
            <div className="dashboard-panel">
              <div className="dashboard-panel__heading">
                <div><p className="eyebrow">Your designs</p><h2>Recently updated hampers</h2></div>
                <Link to="/dashboard/saved-hampers">View all</Link>
              </div>
              {data.hampers.length === 0 ? (
                <p className="dashboard-empty-inline">Your saved designs will appear here when you save a hamper.</p>
              ) : (
                <ul className="dashboard-record-list">
                  {data.hampers.slice(0, 3).map((hamper) => (
                    <li key={hamper.id}>
                      <Link to="/dashboard/saved-hampers">{hamper.name || "Untitled hamper"}</Link>
                      <span>{dateLabel(hamper.updated_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="dashboard-panel">
              <div className="dashboard-panel__heading">
                <div><p className="eyebrow">Your estimates</p><h2>Recent quotations</h2></div>
                <Link to="/dashboard/quotations">View all</Link>
              </div>
              {data.quotations.length === 0 ? (
                <p className="dashboard-empty-inline">Your quotations will be listed here after you request an estimate.</p>
              ) : (
                <ul className="dashboard-record-list">
                  {data.quotations.slice(0, 3).map((quotation) => (
                    <li key={quotation._id}>
                      <span><strong>{quotation.quotation_reference ?? "Historical quotation"}</strong><small>{quotation.company_details?.legal_name ?? quotation.hamper_name ?? "Company unavailable"}</small></span>
                      <span>{quotationAmount(quotation)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="dashboard-panel dashboard-panel--wide">
              <div className="dashboard-panel__heading">
                <div><p className="eyebrow">Confirmed orders</p><h2>Recent orders</h2></div>
                <Link to="/dashboard/orders">View all</Link>
              </div>
              {data.orders.length === 0 ? (
                <p className="dashboard-empty-inline">Orders appear after an authorized confirmation. Enquiries and quotations are not orders.</p>
              ) : (
                <ul className="dashboard-record-list">
                  {data.orders.slice(0, 3).map((order) => (
                    <li key={order._id}>
                      <span><strong>{order.order_reference ?? order._id}</strong><small>{orderHamperName(order)}</small></span>
                      <span className="dashboard-record-list__status">{order.status.replace(/_/g, " ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <div className="dashboard-quick-links">
            <Link to="/dashboard/profile">Update your profile</Link>
            <Link to="/dashboard/feedback">Share feedback</Link>
            <Link to="/create/requirements">Start a new hamper</Link>
          </div>
        </>
      )}
    </div>
  );
}
