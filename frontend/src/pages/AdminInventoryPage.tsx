import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminPagination, AdminProduct } from "@/types/admin";

type Adjustment = {
  _id: string;
  product_id: string;
  mode: "set" | "adjust";
  quantity_change: number;
  previous_quantity: number | null;
  new_quantity: number;
  reason: string;
  created_at: string;
};

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The inventory operation failed.";
}

export function AdminInventoryPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [page, setPage] = useState(1);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [mode, setMode] = useState<"set" | "adjust">("set");
  const [quantity, setQuantity] = useState("");
  const [threshold, setThreshold] = useState("");
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [inventory, history] = await Promise.all([
        adminApi.inventory({ page, limit: 25, ...(search ? { search } : {}) }),
        adminApi.inventoryAdjustments({ limit: 30 }),
      ]);
      setProducts(inventory.items);
      setPagination(inventory.pagination);
      setAdjustments(history.adjustments);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { void load(); }, [load]);

  const selectedProduct = products.find((product) => product.product_id === selectedId);
  useEffect(() => {
    if (selectedProduct) {
      setThreshold(selectedProduct.inventory?.low_stock_threshold?.toString() ?? "");
      if (selectedProduct.inventory?.available_quantity === null && mode === "adjust") setMode("set");
    }
  }, [selectedId, products, mode, selectedProduct]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminApi.updateInventory(selectedId, {
        mode,
        quantity: Number(quantity),
        reason: reason.trim(),
        ...(threshold === "" ? { low_stock_threshold: null } : { low_stock_threshold: Number(threshold) }),
      });
      setQuantity("");
      setReason("");
      setNotice(`Verified inventory was saved for ${selectedId}.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Stock management"
        title="Inventory"
        description="Record verified on-hand counts and adjustments. Unknown inventory is never presented as zero."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Inventory" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Stock ledger</p><h2>Catalogue inventory</h2></div></header>
        <label className="admin-search">Find a product<input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Product name or ID" /></label>
        {loading ? <p className="admin-state" role="status">Loading inventory…</p> : products.length === 0 ? (
          <p className="admin-empty">No catalogue products are available. Import the source catalogue in Products first.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Availability source</th><th>Verified count</th><th>Low-stock threshold</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>{products.map((product) => {
                const count = product.inventory?.available_quantity;
                const low = count !== null && product.inventory?.low_stock_threshold !== null &&
                  product.inventory?.low_stock_threshold !== undefined && count <= product.inventory.low_stock_threshold;
                return (
                  <tr key={product._id} className={selectedId === product.product_id ? "admin-table-row--selected" : ""}>
                    <td><strong>{product.product_id}</strong><span>{product.product_name}</span></td>
                    <td>{product.stock_status}</td>
                    <td>{count === null || count === undefined ? "Not recorded" : count}</td>
                    <td>{product.inventory?.low_stock_threshold ?? "Not set"}</td>
                    <td><span className={`admin-status admin-status--${low ? "low" : count === null || count === undefined ? "unknown" : "active"}`}>{low ? "Low stock" : count === null || count === undefined ? "Unknown" : "Recorded"}</span></td>
                    <td><Button variant="text" onClick={() => setSelectedId(product.product_id)}>Manage</Button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>

      {selectedProduct && (
        <section className="admin-panel">
          <header><div><p className="eyebrow">Inventory adjustment</p><h2>{selectedProduct.product_id} · {selectedProduct.product_name}</h2></div></header>
          <p className="admin-muted">Current verified quantity: {selectedProduct.inventory?.available_quantity ?? "Unknown"}</p>
          <form className="admin-form-grid" onSubmit={(event) => void submit(event)}>
            <label>Operation
              <select value={mode} onChange={(event) => setMode(event.target.value as "set" | "adjust")}>
                <option value="set">Set verified stock count</option>
                <option value="adjust" disabled={selectedProduct.inventory?.available_quantity === null}>Adjust existing count</option>
              </select>
            </label>
            <label>{mode === "set" ? "Verified count" : "Change (+/-)"}
              <input type="number" step="1" min={mode === "set" ? "0" : undefined} required value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </label>
            <label>Low-stock threshold
              <input type="number" min="0" step="1" value={threshold} onChange={(event) => setThreshold(event.target.value)} placeholder="Leave blank if unknown" />
            </label>
            <label className="admin-form-wide">Reason for change
              <input required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. counted stock received on site" />
            </label>
            <div className="admin-form-actions admin-form-wide">
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save inventory record"}</Button>
              <Button type="button" variant="text" onClick={() => setSelectedId("")}>Close</Button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-panel">
        <header><div><p className="eyebrow">Immutable history</p><h2>Recent inventory changes</h2></div></header>
        {adjustments.length === 0 ? <p className="admin-empty">No stock changes have been recorded.</p> : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Product</th><th>Action</th><th>Previous</th><th>New</th><th>Reason</th><th>Recorded</th></tr></thead>
            <tbody>{adjustments.map((entry) => (
              <tr key={entry._id}>
                <td>{entry.product_id}</td><td>{entry.mode}</td>
                <td>{entry.previous_quantity ?? "Unknown"}</td><td>{entry.new_quantity}</td>
                <td>{entry.reason}</td><td>{new Date(entry.created_at).toLocaleString()}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
