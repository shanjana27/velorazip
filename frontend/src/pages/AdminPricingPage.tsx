import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { adminApi } from "@/services/adminApi";
import type { AdminCommercialRule, AdminSupplier, AdminSupplierPricing } from "@/types/admin";
import type { Product } from "@/types";

const ruleLabels: Record<AdminCommercialRule["key"], string> = {
  packaging: "Packaging",
  customisation: "Customisation",
  ribbon: "Ribbon",
  gift_card: "Gift card",
  delivery: "Delivery",
  gst: "GST",
};
const ruleKeys = Object.keys(ruleLabels) as AdminCommercialRule["key"][];

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The pricing update failed.";
}

export function AdminPricingPage() {
  const [suppliers, setSuppliers] = useState<AdminSupplier[]>([]);
  const [supplierPricing, setSupplierPricing] = useState<AdminSupplierPricing[]>([]);
  const [rules, setRules] = useState<AdminCommercialRule[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [supplierForm, setSupplierForm] = useState({ name: "", email: "", phone: "", contact_person: "" });
  const [pricingForm, setPricingForm] = useState({
    supplier_id: "",
    product_id: "",
    purchase_price_inr: "",
    minimum_order_quantity: "",
    status: "pending_confirmation" as "pending_confirmation" | "confirmed",
    notes: "",
  });
  const [ruleKey, setRuleKey] = useState<AdminCommercialRule["key"]>("packaging");
  const [ruleStatus, setRuleStatus] = useState<AdminCommercialRule["status"]>("pending_confirmation");
  const [ruleAmount, setRuleAmount] = useState("");
  const [ruleRate, setRuleRate] = useState("");
  const [ruleNotes, setRuleNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [supplierRows, pricingRows, ruleResult, productResult] = await Promise.all([
        adminApi.suppliers(),
        adminApi.supplierPricing(),
        adminApi.commercialRules(),
        adminApi.products({ limit: 100 }),
      ]);
      setSuppliers(supplierRows);
      setSupplierPricing(pricingRows);
      setRules(ruleResult.rules);
      setProducts(productResult.items);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminApi.createSupplier(supplierForm);
      setSupplierForm({ name: "", email: "", phone: "", contact_person: "" });
      setNotice("Supplier contact saved.");
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const setSupplierActive = async (supplier: AdminSupplier) => {
    try {
      await adminApi.updateSupplier(supplier._id, { active: !supplier.active });
      setNotice(`${supplier.name} is now ${supplier.active ? "inactive" : "active"}.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const saveSupplierPricing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminApi.createSupplierPricing({
        supplier_id: pricingForm.supplier_id,
        product_id: pricingForm.product_id,
        purchase_price_inr: pricingForm.purchase_price_inr === "" ? null : Number(pricingForm.purchase_price_inr),
        minimum_order_quantity: pricingForm.minimum_order_quantity === "" ? null : Number(pricingForm.minimum_order_quantity),
        status: pricingForm.status,
        notes: pricingForm.notes,
        bulk_tiers: [],
      });
      setNotice("Supplier pricing record saved. Only confirmed records are marked as verified.");
      setPricingForm({ ...pricingForm, purchase_price_inr: "", minimum_order_quantity: "", notes: "" });
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const saveRule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminApi.updateCommercialRule(ruleKey, {
        status: ruleStatus,
        ...(ruleKey === "gst"
          ? { rate_percent: ruleRate === "" ? null : Number(ruleRate), amount_inr: null }
          : { amount_inr: ruleAmount === "" ? null : Number(ruleAmount), rate_percent: null }),
        notes: ruleNotes,
      });
      setNotice(`${ruleLabels[ruleKey]} pricing status saved.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const currentRule = rules.find((rule) => rule.key === ruleKey);

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Commercial setup"
        title="Suppliers & pricing"
        description="Supplier costs and internal pricing rules are restricted to administrators. Unverified charges remain pending; nothing is inferred as free."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Suppliers & pricing" }]}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {loading && <p className="admin-state" role="status">Loading supplier and pricing data…</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">Supplier directory</p><h2>Suppliers</h2></div></header>
        <form className="admin-form-grid admin-form-grid--compact" onSubmit={(event) => void createSupplier(event)}>
          <label>Supplier name<input required maxLength={160} value={supplierForm.name} onChange={(event) => setSupplierForm({ ...supplierForm, name: event.target.value })} /></label>
          <label>Contact person<input maxLength={120} value={supplierForm.contact_person} onChange={(event) => setSupplierForm({ ...supplierForm, contact_person: event.target.value })} /></label>
          <label>Email<input type="email" maxLength={254} value={supplierForm.email} onChange={(event) => setSupplierForm({ ...supplierForm, email: event.target.value })} /></label>
          <label>Phone<input maxLength={30} value={supplierForm.phone} onChange={(event) => setSupplierForm({ ...supplierForm, phone: event.target.value })} /></label>
          <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>Add supplier</Button></div>
        </form>
        {suppliers.length === 0 ? <p className="admin-empty">No supplier records have been added.</p> : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Supplier</th><th>Contact</th><th>Email</th><th>State</th><th>Action</th></tr></thead>
            <tbody>{suppliers.map((supplier) => (
              <tr key={supplier._id}><td>{supplier.name}</td><td>{supplier.contact_person || "Not provided"}</td><td>{supplier.email || "Not provided"}</td>
                <td>{supplier.active ? "Active" : "Inactive"}</td><td><Button variant="text" onClick={() => void setSupplierActive(supplier)}>{supplier.active ? "Deactivate" : "Activate"}</Button></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="admin-panel">
        <header><div><p className="eyebrow">Private supplier terms</p><h2>Supplier product pricing</h2></div></header>
        <p className="admin-muted">Supplier costs are never returned by customer-facing catalogue, quote, or order APIs.</p>
        <form className="admin-form-grid" onSubmit={(event) => void saveSupplierPricing(event)}>
          <label>Supplier<select required value={pricingForm.supplier_id} onChange={(event) => setPricingForm({ ...pricingForm, supplier_id: event.target.value })}>
            <option value="">Select a supplier</option>{suppliers.filter((supplier) => supplier.active).map((supplier) => <option value={supplier._id} key={supplier._id}>{supplier.name}</option>)}
          </select></label>
          <label>Product<select required value={pricingForm.product_id} onChange={(event) => setPricingForm({ ...pricingForm, product_id: event.target.value })}>
            <option value="">Select a product</option>{products.map((product) => <option value={product.product_id} key={product.product_id}>{product.product_id} · {product.product_name}</option>)}
          </select></label>
          <label>Supplier unit cost (INR)<input type="number" min="0" step="0.01" value={pricingForm.purchase_price_inr} onChange={(event) => setPricingForm({ ...pricingForm, purchase_price_inr: event.target.value })} placeholder="Leave blank if unknown" /></label>
          <label>Minimum order quantity<input type="number" min="1" step="1" value={pricingForm.minimum_order_quantity} onChange={(event) => setPricingForm({ ...pricingForm, minimum_order_quantity: event.target.value })} placeholder="Leave blank if unknown" /></label>
          <label>Verification state<select value={pricingForm.status} onChange={(event) => setPricingForm({ ...pricingForm, status: event.target.value as typeof pricingForm.status })}><option value="pending_confirmation">Pending confirmation</option><option value="confirmed">Confirmed</option></select></label>
          <label>Internal notes<input maxLength={1000} value={pricingForm.notes} onChange={(event) => setPricingForm({ ...pricingForm, notes: event.target.value })} /></label>
          <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>Record supplier terms</Button></div>
        </form>
        {supplierPricing.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Product</th><th>Supplier</th><th>Unit cost</th><th>MOQ</th><th>Verification</th></tr></thead>
          <tbody>{supplierPricing.map((entry) => (
            <tr key={entry._id}><td>{entry.product_id}</td><td>{typeof entry.supplier_id === "string" ? entry.supplier_id : entry.supplier_id.name}</td>
              <td>{entry.purchase_price_inr === null ? "Pending" : `INR ${entry.purchase_price_inr.toFixed(2)}`}</td>
              <td>{entry.minimum_order_quantity ?? "Unknown"}</td><td>{entry.status.replace(/_/g, " ")}</td></tr>
          ))}</tbody>
        </table></div>}
      </section>

      <section className="admin-panel">
        <header><div><p className="eyebrow">Quotation terms</p><h2>Commercial charges & tax</h2></div></header>
        <div className="admin-rule-grid">
          {ruleKeys.map((key) => {
            const rule = rules.find((item) => item.key === key);
            return <article className="admin-rule-card" key={key}><strong>{ruleLabels[key]}</strong>
              <span className={`admin-status admin-status--${rule?.status ?? "pending_confirmation"}`}>{(rule?.status ?? "pending confirmation").replace(/_/g, " ")}</span>
              <small>{key === "gst"
                ? rule?.rate_percent !== null && rule?.rate_percent !== undefined ? `${rule.rate_percent}% rate recorded` : "Rate not configured"
                : rule?.amount_inr !== null && rule?.amount_inr !== undefined ? `INR ${rule.amount_inr.toFixed(2)} recorded` : "Amount not configured"}
              </small></article>;
          })}
        </div>
        <form className="admin-form-grid admin-form-grid--compact" onSubmit={(event) => void saveRule(event)}>
          <label>Pricing item<select value={ruleKey} onChange={(event) => {
            const key = event.target.value as AdminCommercialRule["key"];
            setRuleKey(key);
            const rule = rules.find((item) => item.key === key);
            setRuleStatus(rule?.status ?? "pending_confirmation");
            setRuleAmount(rule?.amount_inr?.toString() ?? "");
            setRuleRate(rule?.rate_percent?.toString() ?? "");
            setRuleNotes(rule?.notes ?? "");
          }}>{ruleKeys.map((key) => <option value={key} key={key}>{ruleLabels[key]}</option>)}</select></label>
          <label>Status<select value={ruleStatus} onChange={(event) => setRuleStatus(event.target.value as AdminCommercialRule["status"])}>
            <option value="pending_confirmation">Pending confirmation</option><option value="confirmed">Confirmed</option><option value="not_applicable">Not applicable</option>
          </select></label>
          {ruleKey === "gst"
            ? <label>GST rate (%)<input type="number" min="0" max="100" step="0.01" value={ruleRate} onChange={(event) => setRuleRate(event.target.value)} placeholder="Verified rate only" /></label>
            : <label>Charge amount (INR)<input type="number" min="0" step="0.01" value={ruleAmount} onChange={(event) => setRuleAmount(event.target.value)} placeholder="Verified amount only" /></label>}
          <label className="admin-form-wide">Internal source / note<input maxLength={1000} value={ruleNotes} onChange={(event) => setRuleNotes(event.target.value)} /></label>
          <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>Save pricing rule</Button></div>
        </form>
        <p className="admin-muted">A rule change does not revise any existing quotation snapshot. New confirmed terms are written explicitly when an administrator finalizes a quote.</p>
      </section>
    </div>
  );
}
