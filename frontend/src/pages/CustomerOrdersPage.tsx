import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { ordersApi } from "@/services/api";
import type { OrderRecord } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    placed: "Order confirmed",
    processing: "Processing",
    preparing: "Preparing hampers",
    shipped: "Dispatched",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return labels[status] ?? status.replace(/_/g, " ");
}

function dateLabel(value?: string): string {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not provided" : date.toLocaleDateString();
}

function asHamper(order: OrderRecord) {
  if (order.order_snapshot) {
    return {
      _id: order._id,
      name: order.order_snapshot.hamper_name,
      occasion: order.order_snapshot.occasion,
      recipient_count: order.order_snapshot.recipient_count,
      selected_products: order.order_snapshot.products.map((product) => product.product_id),
      product_quantities: order.order_snapshot.products.map((product) => ({
        product_id: product.product_id,
        quantity_per_hamper: product.quantity_per_hamper,
      })),
      personalisation: order.order_snapshot.personalisation,
    };
  }
  return typeof order.hamper_id === "object" && order.hamper_id ? order.hamper_id : null;
}

function companyName(order: OrderRecord): string {
  const quote = typeof order.quotation_id === "object" && order.quotation_id ? order.quotation_id : null;
  return quote?.company_details?.legal_name ?? asHamper(order)?.personalisation?.company_name ?? "Company details unavailable";
}

function orderReference(order: OrderRecord): string {
  return order.order_reference || order._id;
}

export function CustomerOrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setState("loading");
    setError("");
    try {
      setOrders(await ordersApi.list());
      setState("ready");
    } catch (reason) {
      setError(messageFrom(reason));
      setState("error");
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  return (
    <div className="customer-orders-page">
      <PageHeader
        eyebrow="Confirmed orders"
        title="My Orders"
        description="A history of orders confirmed through the authorized order-management process."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "My Orders" }]}
        action={<Link className="button button--secondary" to="/dashboard/track-orders">Track orders</Link>}
      />
      {state === "loading" && <p className="dashboard-state" role="status">Loading your orders…</p>}
      {state === "error" && (
        <div className="dashboard-state dashboard-state--error" role="alert">
          <p>{error}</p><Button variant="secondary" onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {state === "ready" && orders.length === 0 && (
        <section className="saved-hampers-empty">
          <p className="eyebrow">Order history</p>
          <h2>No confirmed orders yet</h2>
          <p>An enquiry or quotation is not an order. Orders will appear here only after authorized confirmation.</p>
          <Link className="button button--primary" to="/dashboard/enquiries">Review enquiries</Link>
        </section>
      )}
      {state === "ready" && orders.length > 0 && (
        <div className="customer-orders-list">
          {orders.map((order) => {
            const hamper = asHamper(order);
            return (
              <article className="customer-order-card" key={order._id}>
                <div className="customer-order-card__heading">
                  <div>
                    <p className="eyebrow">{orderReference(order)}</p>
                    <h2>{hamper?.name ?? "Confirmed hamper order"}</h2>
                    <p>{companyName(order)}</p>
                  </div>
                  <span className={`quote-status quote-status--${order.status}`}>{statusLabel(order.status)}</span>
                </div>
                <dl>
                  <div><dt>Order date</dt><dd>{dateLabel(order.created_at)}</dd></div>
                  <div><dt>Recipients</dt><dd>{order.recipient_count}</dd></div>
                  <div><dt>Confirmed amount</dt><dd>INR {order.total_price_inr.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div>
                  <div><dt>Hamper products</dt><dd>{hamper?.selected_products?.length ?? "Details unavailable"}</dd></div>
                </dl>
                <Link className="button button--secondary" to={`/dashboard/track-orders/${order._id}`}>View order tracking</Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CustomerOrderTrackingPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setState("loading");
    ordersApi.getById(id).then((result) => {
      if (!active) return;
      setOrder(result);
      setState("ready");
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(messageFrom(reason));
      setState("error");
    });
    return () => { active = false; };
  }, [id]);

  const events = order
    ? order.status_history?.length
      ? order.status_history
      : [{ status: order.status, changed_at: order.updated_at || order.created_at }]
    : [];
  const latestEvent = events[events.length - 1];

  return (
    <div className="customer-order-tracking-page">
      <PageHeader
        eyebrow="Order tracking"
        title={order ? orderReference(order) : "Track Orders"}
        description="Only order and delivery details recorded for your account are shown."
        breadcrumbs={[
          { label: "Dashboard", to: "/dashboard" },
          { label: "My Orders", to: "/dashboard/orders" },
          { label: "Tracking" },
        ]}
      />
      {state === "loading" && <p className="dashboard-state" role="status">Loading order tracking…</p>}
      {state === "error" && <div className="dashboard-state dashboard-state--error" role="alert"><p>{error}</p></div>}
      {state === "ready" && order && (
        <section className="customer-detail-panel">
          <div className="customer-order-tracking__summary">
            <div>
              <p className="eyebrow">{companyName(order)}</p>
              <h2>{asHamper(order)?.name ?? "Confirmed hamper order"}</h2>
            </div>
            <span className={`quote-status quote-status--${order.status}`}>{statusLabel(order.status)}</span>
          </div>
          <dl>
            <div><dt>Order reference</dt><dd>{orderReference(order)}</dd></div>
            <div><dt>Order date</dt><dd>{dateLabel(order.created_at)}</dd></div>
            <div><dt>Recipients</dt><dd>{order.recipient_count}</dd></div>
            <div><dt>Last status update</dt><dd>{dateLabel(latestEvent?.changed_at ?? order.updated_at)}</dd></div>
            {order.tracking_number && <div><dt>Tracking number</dt><dd>{order.tracking_number}</dd></div>}
            {order.courier_name && <div><dt>Courier</dt><dd>{order.courier_name}</dd></div>}
            {order.estimated_delivery_date && <div><dt>Estimated delivery</dt><dd>{dateLabel(order.estimated_delivery_date)}</dd></div>}
          </dl>
          <h3 className="customer-order-tracking__title">Available status history</h3>
          {events.length === 0 ? (
            <p className="dashboard-empty-inline">No status updates have been provided for this order.</p>
          ) : (
            <ol className="order-status-timeline">
              {events.map((event, index) => (
                <li key={`${event.status}-${event.changed_at}-${index}`}>
                  <span className="order-status-timeline__marker" aria-hidden="true" />
                  <div>
                    <strong>{statusLabel(event.status)}</strong>
                    <time dateTime={event.changed_at}>{dateLabel(event.changed_at)}</time>
                    {event.customer_note && <p>{event.customer_note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <div className="customer-detail-panel__actions">
            <Button variant="secondary" onClick={() => navigate("/dashboard/orders")}>Back to orders</Button>
          </div>
        </section>
      )}
    </div>
  );
}

export function CustomerOrderTrackingListPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  useEffect(() => {
    ordersApi.list().then((items) => {
      setOrders(items);
      setState("ready");
    }).catch((reason: unknown) => {
      setError(messageFrom(reason));
      setState("error");
    });
  }, []);

  return (
    <div className="customer-order-tracking-list-page">
      <PageHeader
        eyebrow="Delivery updates"
        title="Track Orders"
        description="Check the latest status and any tracking details recorded for your confirmed orders."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Track Orders" }]}
      />
      {state === "loading" && <p className="dashboard-state" role="status">Loading tracking records…</p>}
      {state === "error" && <div className="dashboard-state dashboard-state--error" role="alert"><p>{error}</p></div>}
      {state === "ready" && orders.length === 0 && (
        <section className="saved-hampers-empty">
          <p className="eyebrow">Delivery tracking</p>
          <h2>No orders to track</h2>
          <p>Tracking becomes available after an authorized process confirms an order. No courier or delivery information is assumed.</p>
          <Link className="button button--secondary" to="/dashboard/orders">View my orders</Link>
        </section>
      )}
      {state === "ready" && orders.length > 0 && (
        <div className="customer-orders-list">
          {orders.map((order) => (
            <article className="customer-order-card customer-order-card--compact" key={order._id}>
              <div>
                <p className="eyebrow">{orderReference(order)}</p>
                <h2>{asHamper(order)?.name ?? "Confirmed hamper order"}</h2>
                <p>{statusLabel(order.status)} · Updated {dateLabel(order.updated_at)}</p>
              </div>
              <Link className="button button--secondary" to={`/dashboard/track-orders/${order._id}`}>Open tracking</Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
