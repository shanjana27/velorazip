import { useCallback, useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { ConfirmationDialog } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/contexts/ToastContext";
import {
  autoArrange,
  designerStateStorageKey,
  fromCatalogueProduct,
  type DesignerProduct,
} from "@/hooks/useDesignerState";
import { catalogueApi, hamperApi } from "@/services/api";
import { getProductImageUrl } from "@/services/catalogueImages";
import {
  createRecommendationFlow,
  writeRecommendationFlow,
} from "@/services/creationSession";
import {
  currentHamperIdKey,
  currentHamperNameKey,
  defaultPersonalisation,
  personalisationStorageKey,
} from "@/services/personalisation";
import type { Product, SavedHamper } from "@/types";

type LoadState = "loading" | "ready" | "error";

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

export function SavedHampersPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [hampers, setHampers] = useState<SavedHamper[]>([]);
  const [catalogue, setCatalogue] = useState<Product[]>([]);
  const [status, setStatus] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SavedHamper | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reload = useCallback(async () => {
    setStatus("loading");
    setLoadError("");
    try {
      const [saved, products] = await Promise.all([hamperApi.list(), catalogueApi.getAll()]);
      setHampers(saved);
      setCatalogue(products);
      setStatus("ready");
    } catch (error) {
      setLoadError(messageFrom(error));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const restore = async (
    hamper: SavedHamper,
    asNew = false,
    goToStudio = false,
    goToPreview = false
  ) => {
    const fullHamper = await hamperApi.getById(hamper.id);
    const productsById = new Map(catalogue.map((product) => [product.product_id, product]));
    const quantities = new Map(
      (fullHamper.product_quantities ?? []).map((item) => [item.product_id, item.quantity_per_hamper])
    );
    const positions = new Map(
      (fullHamper.product_positions ?? []).map((item) => [item.product_id, item])
    );
    const restored: DesignerProduct[] = (fullHamper.selected_products ?? []).map((id, index) => {
      const catalogueProduct = productsById.get(id);
      if (!catalogueProduct) throw new Error(`Product ${id} is no longer available in the catalogue.`);
      const product = fromCatalogueProduct(catalogueProduct, index);
      const position = positions.get(id);
      return {
        ...product,
        quantity_per_hamper: quantities.get(id) ?? 1,
        ...(position ? {
          pos_x: position.pos_x,
          pos_y: position.pos_y,
          layer: position.layer,
          manual_position: position.manual_position ?? true,
        } : {}),
      };
    });
    const arranged = autoArrange(restored);
    const state = {
      products: arranged.map((product) => {
        const position = positions.get(product.product_id);
        return position ? {
          ...product,
          pos_x: position.pos_x,
          pos_y: position.pos_y,
          layer: position.layer,
          manual_position: true,
        } : product;
      }),
      recipientCount: fullHamper.recipient_count ?? 1,
      budgetPerPerson: fullHamper.budget_per_person_inr ?? 0,
    };
    const request = {
      occasion: fullHamper.occasion ?? "Corporate gifting",
      recipient_type: fullHamper.recipient_type ?? "Recipients",
      recipient_count: state.recipientCount,
      budget_per_person_inr: Math.max(1, state.budgetPerPerson),
      sustainability_priority: fullHamper.sustainability_priority ?? 3,
      preferred_categories: fullHamper.preferred_categories ?? [],
      preferred_materials: fullHamper.preferred_materials ?? [],
    };
    window.sessionStorage.setItem(designerStateStorageKey, JSON.stringify(state));
    window.sessionStorage.setItem(
      personalisationStorageKey,
      JSON.stringify(fullHamper.personalisation ?? defaultPersonalisation)
    );
    window.sessionStorage.setItem(currentHamperIdKey, asNew ? "" : hamper.id);
    window.sessionStorage.setItem(
      currentHamperNameKey,
      asNew ? `${fullHamper.name ?? "Hamper"} — Copy` : fullHamper.name ?? "Untitled hamper"
    );
    if (asNew) window.sessionStorage.removeItem(currentHamperIdKey);
    writeRecommendationFlow(createRecommendationFlow(request));
    navigate(goToPreview ? "/create/preview" : goToStudio ? "/create/personalisation" : "/create/designer");
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hamperApi.delete(deleteTarget.id);
      setHampers((current) => current.filter((item) => item.id !== deleteTarget.id));
      notify("Hamper deleted.", "success");
      setDeleteTarget(null);
    } catch {
      notify("The hamper could not be deleted. Please try again.", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="saved-hampers-page">
      <PageHeader
        eyebrow="Your workspace"
        title="Saved Hampers"
        description="Your saved designs, ready to revisit and refine."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Saved Hampers" }]}
        action={<Button variant="primary" onClick={() => navigate("/create/requirements")}>Create a hamper</Button>}
      />
      {status === "loading" && <p className="saved-hampers-state" role="status">Loading your saved hampers…</p>}
      {status === "error" && (
        <div className="saved-hampers-state" role="alert">
          <p>{loadError || "We could not load your saved hampers from your account."}</p>
          <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {status === "ready" && hampers.length === 0 && (
        <div className="saved-hampers-empty">
          <p className="eyebrow">A thoughtful gift, made personal</p>
          <h2>No saved hampers yet</h2>
          <p>Your saved hamper designs will appear here when you save one in the Personalisation Studio.</p>
          <Button variant="primary" onClick={() => navigate("/create/requirements")}>Start a hamper</Button>
        </div>
      )}
      {status === "ready" && hampers.length > 0 && (
        <div className="saved-hampers-grid">
          {hampers.map((hamper) => {
            const firstProduct = catalogue.find(
              (product) => product.product_id === hamper.selected_products?.[0]
            );
            const imageUrl = firstProduct ? getProductImageUrl(firstProduct) : null;
            const personalised = Boolean(
              hamper.personalisation?.company_name ||
              hamper.personalisation?.company_logo_uploaded ||
              hamper.personalisation?.ribbon_enabled ||
              hamper.personalisation?.gift_card_message
            );
            const quantities = new Map(
              (hamper.product_quantities ?? []).map((item) => [item.product_id, item.quantity_per_hamper])
            );
            return (
              <article className="saved-hamper-card" key={hamper.id}>
                <div className="saved-hamper-card__preview">
                  {imageUrl ? <img src={imageUrl} alt="" /> : <span aria-hidden="true">V</span>}
                  {hamper.personalisation?.ribbon_enabled && (
                    <i className={`saved-hamper-card__ribbon saved-hamper-card__ribbon--${hamper.personalisation.ribbon_colour}`} />
                  )}
                </div>
                <div className="saved-hamper-card__body">
                  <p className="eyebrow">{personalised ? "Personalised" : "Classic design"}</p>
                  <h2>{hamper.name || "Untitled hamper"}</h2>
                  <dl>
                    <div><dt>Products</dt><dd>{hamper.selected_products?.length ?? 0}</dd></div>
                    <div><dt>Recipients</dt><dd>{hamper.recipient_count ?? "—"}</dd></div>
                    <div>
                      <dt>Saved price estimate per hamper</dt>
                      <dd>{typeof hamper.total_price_per_hamper_inr === "number"
                        ? `INR ${hamper.total_price_per_hamper_inr.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : "Pending calculation"}</dd>
                    </div>
                    <div><dt>Last updated</dt><dd>{new Date(hamper.updated_at).toLocaleDateString()}</dd></div>
                  </dl>
                  {Boolean(hamper.selected_products?.length) && (
                    <ul className="saved-hamper-card__product-quantities">
                      {hamper.selected_products?.map((productId) => {
                        const product = catalogue.find((item) => item.product_id === productId);
                        return (
                          <li key={productId}>
                            <span>{product?.product_name ?? productId}</span>
                            <span>Qty {quantities.get(productId) ?? 1} per hamper</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="saved-hamper-card__actions">
                    <Button variant="primary" onClick={() => {
                      void restore(hamper).catch((error: unknown) => {
                        notify(error instanceof Error ? error.message : "Could not reopen this hamper.", "error");
                      });
                    }}>Open &amp; edit</Button>
                    <Button variant="secondary" onClick={() => {
                      void restore(hamper, false, true).catch((error: unknown) => {
                        notify(error instanceof Error ? error.message : "Could not update this hamper.", "error");
                      });
                    }}>Update design</Button>
                    <Button variant="text" onClick={() => {
                      void restore(hamper, true, true).catch((error: unknown) => {
                        notify(error instanceof Error ? error.message : "Could not copy this hamper.", "error");
                      });
                    }}>Save as new</Button>
                    <Button variant="secondary" onClick={() => {
                      void restore(hamper, false, false, true).catch((error: unknown) => {
                        notify(error instanceof Error ? error.message : "Could not open this hamper preview.", "error");
                      });
                    }}>Final preview &amp; quotation</Button>
                    <Button variant="danger" onClick={() => setDeleteTarget(hamper)}>Delete</Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete saved hamper?"
        message={`“${deleteTarget?.name ?? "Untitled hamper"}” will be permanently removed from your saved designs.`}
        confirmLabel={deleting ? "Deleting…" : "Delete hamper"}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
