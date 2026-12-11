import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminAuditEvent, AdminPagination } from "@/types/admin";

function errorText(error: unknown) {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "Audit history could not be loaded.";
}
function values(value?: Record<string, unknown>) {
  if (!value || Object.keys(value).length === 0) return "—";
  return Object.entries(value).map(([key, item]) => `${key}: ${String(item)}`).join(" · ");
}

export function AdminAuditPage() {
  const [events, setEvents] = useState<AdminAuditEvent[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.audit({ page, limit: 25 });
      setEvents(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Governance" title="Audit log" description="Recorded product, inventory, pricing, quotation, enquiry, order and feedback administration events." breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Audit log" }]} action={<Button variant="secondary" onClick={() => void load()}>Refresh</Button>} />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Recent changes</p><h2>Administrator audit events</h2></div></header>
        {loading ? <p className="admin-state" role="status">Loading audit events…</p> : events.length === 0 ? <p className="admin-empty">No administrator actions have been recorded.</p> : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Time</th><th>Administrator</th><th>Action</th><th>Record</th><th>Previous values</th><th>New values</th></tr></thead>
            <tbody>{events.map((event) => <tr key={event._id}>
              <td>{new Date(event.created_at).toLocaleString()}</td>
              <td>{event.admin_id?.name ?? event.admin_id?.email ?? "Administrator"}</td>
              <td>{event.action.replace(/_/g, " ")}</td><td>{event.entity_type} · {event.entity_id}</td>
              <td className="admin-audit-values">{values(event.previous_values)}</td><td className="admin-audit-values">{values(event.new_values)}</td>
            </tr>)}</tbody>
          </table></div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>
    </div>
  );
}
