import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { ConfirmationDialog, Modal } from "@/components/ui/Modal";
import { HamperCanvas } from "@/components/designer/HamperCanvas";
import { getProductImageUrl } from "@/services/catalogueImages";
import { useCatalogue } from "@/hooks/useCatalogue";
import {
  useDesignerState,
  fromCatalogueProduct,
  type DesignerProduct,
} from "@/hooks/useDesignerState";
import { readRecommendationFlow } from "@/services/creationSession";
import { hamperApi } from "@/services/api";
import { useToast } from "@/contexts/ToastContext";
import type { Product } from "@/types";
import { isAxiosError } from "axios";
import { createHamperPayload } from "@/services/hamperPayload";
import {
  currentHamperIdKey,
  currentHamperNameKey,
  readPersonalisation,
} from "@/services/personalisation";

function formatInr(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

// ── Product Library Panel ─────────────────────────────────────────────────────
function ProductLibrary({
  inHamper,
  onAdd,
}: {
  inHamper: Set<string>;
  onAdd: (product: Product) => void;
}) {
  const { products, status, retry } = useCatalogue();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [materialFilter, setMaterialFilter] = useState("");
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  const categories = [...new Set(products.map((p) => p.category))].sort();
  const materials = [
    ...new Set(
      products
        .map((p) => p.material_as_listed)
        .filter((m) => m && m !== "Needs verification")
    ),
  ].sort();

  const filtered = products.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.product_name.toLowerCase().includes(q) ||
      p.product_id.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchCat = !categoryFilter || p.category === categoryFilter;
    const matchMat = !materialFilter || p.material_as_listed === materialFilter;
    return matchSearch && matchCat && matchMat;
  });

  const handleDragStart = (e: React.DragEvent, product: Product) => {
    e.dataTransfer.setData("text/plain", product.product_id);
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <aside className="designer-library" aria-label="Product library">
      <div className="designer-library__header">
        <p className="eyebrow">Product library</p>
        <h2>Add products</h2>
      </div>

      <div className="designer-library__filters">
        <input
          className="form-control"
          type="search"
          placeholder="Search products…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search products"
        />
        <select
          className="form-control"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          className="form-control"
          value={materialFilter}
          onChange={(e) => setMaterialFilter(e.target.value)}
          aria-label="Filter by material"
        >
          <option value="">All materials</option>
          {materials.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>

      {status === "loading" && (
        <p className="designer-library__status" role="status">Loading catalogue…</p>
      )}
      {status === "error" && (
        <div className="designer-library__status">
          <p>Could not load catalogue.</p>
          <Button variant="secondary" onClick={retry}>Retry</Button>
        </div>
      )}
      {status === "empty" && (
        <p className="designer-library__status">No products in catalogue.</p>
      )}

      {status === "ready" && (
        <ul className="designer-library__list" role="list">
          {filtered.map((product) => {
            const imageUrl = getProductImageUrl(product);
            const hasError = imageErrors.has(product.product_id);
            const added = inHamper.has(product.product_id);
            return (
              <li
                key={product.product_id}
                className={`designer-library__item${added ? " designer-library__item--added" : ""}`}
                draggable
                onDragStart={(e) => handleDragStart(e, product)}
                aria-label={`${product.product_name}${added ? " — already in hamper" : ""}`}
              >
                <div className="designer-library__item-image">
                  {imageUrl && !hasError ? (
                    <img
                      src={imageUrl}
                      alt=""
                      loading="lazy"
                      onError={() =>
                        setImageErrors((prev) => new Set(prev).add(product.product_id))
                      }
                    />
                  ) : (
                    <span className="designer-library__item-initials">
                      {product.product_name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="designer-library__item-info">
                  <p className="designer-library__item-name">{product.product_name}</p>
                  <p className="designer-library__item-meta">
                    {product.category} · {formatInr(product.listed_sale_price_inr)}
                  </p>
                </div>
                <button
                  type="button"
                  className={`designer-library__add-btn${added ? " designer-library__add-btn--added" : ""}`}
                  onClick={() => onAdd(product)}
                  aria-label={added ? `Add another ${product.product_name}` : `Add ${product.product_name} to hamper`}
                >
                  {added ? "＋" : "＋"}
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="designer-library__status">No products match your filters.</li>
          )}
        </ul>
      )}
    </aside>
  );
}

// ── Controls Panel ────────────────────────────────────────────────────────────
function ControlsPanel({
  products,
  recipientCount,
  budgetPerPerson,
  productSubtotal,
  totalOrderCost,
  budgetRemaining,
  isOverBudget,
  catalogueProducts,
  onSetQty,
  onRemove,
  onReplace,
  onSave,
  saving,
}: {
  products: DesignerProduct[];
  recipientCount: number;
  budgetPerPerson: number;
  productSubtotal: number;
  totalOrderCost: number;
  budgetRemaining: number;
  isOverBudget: boolean;
  catalogueProducts: Product[];
  onSetQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onReplace: (old_id: string, product: Product) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const [replaceSearch, setReplaceSearch] = useState("");

  const replaceCandidates = catalogueProducts
    .filter((p) => {
      if (p.product_id === replaceTarget) return false;
      if (!replaceSearch) return true;
      return (
        p.product_name.toLowerCase().includes(replaceSearch.toLowerCase()) ||
        p.category.toLowerCase().includes(replaceSearch.toLowerCase())
      );
    })
    .slice(0, 20);

  return (
    <aside className="designer-controls" aria-label="Hamper controls">
      <div className="designer-controls__section">
        <p className="eyebrow">Selected products</p>
        {products.length === 0 ? (
          <p className="designer-controls__empty">No products added yet.</p>
        ) : (
          <ul className="designer-controls__product-list" role="list">
            {products.map((p) => (
              <li key={p.product_id} className="designer-controls__product-item">
                <div className="designer-controls__product-info">
                  <span className="designer-controls__product-name">{p.product_name}</span>
                  <span className="designer-controls__product-price">
                    {formatInr(p.listed_sale_price_inr)} × {p.quantity_per_hamper}
                    {" = "}
                    {formatInr(p.listed_sale_price_inr * p.quantity_per_hamper)}
                  </span>
                </div>
                <div className="designer-controls__product-actions">
                  <div className="designer-controls__qty">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${p.product_name}`}
                      onClick={() => onSetQty(p.product_id, p.quantity_per_hamper - 1)}
                      disabled={p.quantity_per_hamper <= 1}
                    >
                      −
                    </button>
                    <span aria-label={`Quantity: ${p.quantity_per_hamper}`}>
                      {p.quantity_per_hamper}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${p.product_name}`}
                      onClick={() => onSetQty(p.product_id, p.quantity_per_hamper + 1)}
                    >
                      ＋
                    </button>
                  </div>
                  <button
                    type="button"
                    className="designer-controls__replace-btn"
                    aria-label={`Replace ${p.product_name}`}
                    onClick={() => {
                      setReplaceTarget(p.product_id);
                      setReplaceSearch("");
                    }}
                  >
                    ↔
                  </button>
                  <button
                    type="button"
                    className="designer-controls__remove-btn"
                    aria-label={`Remove ${p.product_name}`}
                    onClick={() => onRemove(p.product_id)}
                  >
                    ×
                  </button>
                </div>

                {/* Inline replace panel */}
                {replaceTarget === p.product_id && (
                  <div className="designer-controls__replace-panel">
                    <input
                      className="form-control"
                      type="search"
                      placeholder="Search replacement…"
                      value={replaceSearch}
                      onChange={(e) => setReplaceSearch(e.target.value)}
                      autoFocus
                    />
                    <ul className="designer-controls__replace-list" role="list">
                      {replaceCandidates.map((candidate) => (
                        <li key={candidate.product_id}>
                          <button
                            type="button"
                            onClick={() => {
                              onReplace(p.product_id, candidate);
                              setReplaceTarget(null);
                            }}
                          >
                            <span>{candidate.product_name}</span>
                            <span>{formatInr(candidate.listed_sale_price_inr)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <Button
                      variant="text"
                      onClick={() => setReplaceTarget(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="designer-controls__section designer-controls__budget">
        <p className="eyebrow">Budget summary</p>
        <dl className="designer-controls__budget-dl">
          <div>
            <dt>Product subtotal per hamper</dt>
            <dd>{formatInr(productSubtotal)}</dd>
          </div>
          <div>
            <dt>Budget per person</dt>
            <dd>{budgetPerPerson > 0 ? formatInr(budgetPerPerson) : "—"}</dd>
          </div>
          {budgetPerPerson > 0 && (
            <div className={isOverBudget ? "designer-controls__budget-over" : "designer-controls__budget-ok"}>
              <dt>{isOverBudget ? "Over budget by" : "Remaining budget"}</dt>
              <dd>{formatInr(Math.abs(budgetRemaining))}</dd>
            </div>
          )}
          <div>
            <dt>Total for {recipientCount} recipient{recipientCount !== 1 ? "s" : ""}</dt>
            <dd>{formatInr(totalOrderCost)}</dd>
          </div>
        </dl>

        {isOverBudget && (
          <div className="designer-controls__over-budget-warning" role="alert">
            <strong>Over budget.</strong> Consider removing or replacing a product with a
            lower-priced alternative. No products have been removed automatically.
          </div>
        )}

        <p className="designer-controls__price-note" role="note">
          Totals use listed catalogue prices only. Packaging, customisation, GST and
          delivery are not included and have not been verified.
        </p>
      </div>

      <div className="designer-controls__section">
        <Button variant="primary" fullWidth onClick={onSave} disabled={saving || products.length === 0}>
          {saving ? "Saving…" : "Save hamper"}
        </Button>
      </div>
    </aside>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export function DesignerPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const flow = readRecommendationFlow();

  const {
    state,
    productSubtotal,
    totalOrderCost,
    budgetRemaining,
    isOverBudget,
    canUndo,
    canRedo,
    addProduct,
    removeProduct,
    setQuantity,
    moveProduct,
    replaceProduct,
    resetArrangement,
    undo,
    redo,
  } = useDesignerState();

  const { products: catalogueProducts } = useCatalogue();
  const [saving, setSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [hamperName, setHamperName] = useState(
    () => window.sessionStorage.getItem(currentHamperNameKey) ?? ""
  );
  const [personalisation] = useState(readPersonalisation);

  // If no session data, redirect back
  useEffect(() => {
    if (!flow?.selectedHamper && state.products.length === 0) {
      // Allow a moment for session restore before redirecting
      const t = setTimeout(() => {
        if (!readRecommendationFlow()?.selectedHamper) {
          navigate("/create/recommendations");
        }
      }, 300);
      return () => clearTimeout(t);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const inHamperSet = new Set(state.products.map((p) => p.product_id));

  const handleAddFromLibrary = useCallback(
    (product: Product) => {
      const dp = fromCatalogueProduct(product, state.products.length);
      addProduct(dp);
    },
    [addProduct, state.products.length]
  );

  const handleDropOnCanvas = useCallback(
    (product_id: string) => {
      const product = catalogueProducts.find((p) => p.product_id === product_id);
      if (!product) return;
      const dp = fromCatalogueProduct(product, state.products.length);
      addProduct(dp);
    },
    [addProduct, catalogueProducts, state.products.length]
  );

  const handleReplace = useCallback(
    (old_id: string, product: Product) => {
      const dp = fromCatalogueProduct(product, 0);
      replaceProduct(old_id, dp);
    },
    [replaceProduct]
  );

  const handleSave = useCallback(async (asNew = false) => {
    if (!hamperName.trim()) {
      notify("Enter a name for your hamper before saving.", "error");
      return;
    }
    if (state.products.length === 0) {
      notify("Add at least one product before saving this hamper.", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = createHamperPayload(hamperName, state, personalisation);
      const existingId = window.sessionStorage.getItem(currentHamperIdKey);
      const result = existingId && !asNew
        ? await hamperApi.update(existingId, payload)
        : await hamperApi.save(payload);
      const id = result.id ?? result._id;
      if (!id) throw new Error("The server saved the hamper but did not return its identifier.");
      window.sessionStorage.setItem(currentHamperIdKey, id);
      window.sessionStorage.setItem(currentHamperNameKey, payload.name ?? "Untitled hamper");
      setHamperName(payload.name ?? "Untitled hamper");
      setShowSaveDialog(false);
      notify(asNew ? "A new hamper copy was saved." : "Hamper saved successfully.", "success");
    } catch (error) {
      const message = isAxiosError<{ error?: string }>(error)
        ? error.response?.data?.error ?? error.message
        : error instanceof Error ? error.message : "Unexpected error";
      notify(`Could not save hamper: ${message}`, "error");
    } finally {
      setSaving(false);
    }
  }, [state, personalisation, hamperName, notify]);

  return (
    <div className="designer-page">
      {/* Toolbar */}
      <div className="designer-toolbar">
        <div className="designer-toolbar__left">
          <p className="eyebrow">Gifting journey · Step 3 of 7</p>
          <h1 className="designer-toolbar__title">Hamper Designer</h1>
        </div>
        <div className="designer-toolbar__actions">
          <Button variant="secondary" onClick={undo} disabled={!canUndo} aria-label="Undo">
            ↩ Undo
          </Button>
          <Button variant="secondary" onClick={redo} disabled={!canRedo} aria-label="Redo">
            ↪ Redo
          </Button>
          <Button
            variant="secondary"
            onClick={() => setShowResetConfirm(true)}
            disabled={state.products.length === 0}
          >
            Reset arrangement
          </Button>
          <Button
            variant="primary"
            onClick={() => navigate("/create/personalisation")}
            disabled={state.products.length === 0}
          >
            Continue →
          </Button>
        </div>
      </div>

      {/* Three-column layout */}
      <div className="designer-columns">
        <ProductLibrary inHamper={inHamperSet} onAdd={handleAddFromLibrary} />

        {/* Centre: canvas */}
        <section className="designer-centre" aria-label="Hamper preview">
          <div className="designer-centre__label">
            <p className="eyebrow">Hamper preview</p>
            <p className="designer-centre__hint">Drag products to rearrange · Click × to remove</p>
          </div>
          <HamperCanvas
            products={state.products}
            onMove={moveProduct}
            onRemove={removeProduct}
            onDrop={handleDropOnCanvas}
            personalisation={personalisation}
          />
          <p className="designer-centre__count">
            {state.products.length} product{state.products.length !== 1 ? "s" : ""} in hamper
          </p>
        </section>

        <ControlsPanel
          products={state.products}
          recipientCount={state.recipientCount}
          budgetPerPerson={state.budgetPerPerson}
          productSubtotal={productSubtotal}
          totalOrderCost={totalOrderCost}
          budgetRemaining={budgetRemaining}
          isOverBudget={isOverBudget}
          catalogueProducts={catalogueProducts}
          onSetQty={setQuantity}
          onRemove={removeProduct}
          onReplace={handleReplace}
          onSave={() => setShowSaveDialog(true)}
          saving={saving}
        />
      </div>

      <ConfirmationDialog
        open={showResetConfirm}
        title="Reset arrangement"
        message="This will reset all product positions to the automatic layout. Your products and quantities will not change."
        confirmLabel="Reset positions"
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={() => {
          resetArrangement();
          setShowResetConfirm(false);
        }}
      />
      <Modal
        open={showSaveDialog}
        title="Save your hamper"
        onClose={() => !saving && setShowSaveDialog(false)}
        actions={
          <>
            {window.sessionStorage.getItem(currentHamperIdKey) && (
              <>
                <Button variant="secondary" disabled={saving} onClick={() => void handleSave(true)}>
                  Save as new
                </Button>
                <Button variant="primary" disabled={saving} onClick={() => void handleSave(false)}>
                  Update hamper
                </Button>
              </>
            )}
            {!window.sessionStorage.getItem(currentHamperIdKey) && (
              <Button variant="primary" disabled={saving} onClick={() => void handleSave(false)}>
                {saving ? "Saving…" : "Save Hamper"}
              </Button>
            )}
          </>
        }
      >
        <label className="personalisation-field">
          <span>Hamper name</span>
          <input
            className="form-control"
            maxLength={80}
            value={hamperName}
            onChange={(event) => setHamperName(event.target.value)}
            placeholder="e.g. Year-end appreciation"
          />
        </label>
      </Modal>
    </div>
  );
}
