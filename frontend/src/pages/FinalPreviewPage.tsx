import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Link, useNavigate } from "react-router-dom";
import { HamperCanvas } from "@/components/designer/HamperCanvas";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { catalogueApi, hamperApi, quotationApi } from "@/services/api";
import { autoArrange, fromCatalogueProduct, type DesignerProduct } from "@/hooks/useDesignerState";
import {
  currentHamperIdKey,
  defaultPersonalisation,
} from "@/services/personalisation";
import {
  currentQuotationIdKey,
  readQuotationDetails,
  writeQuotationDetails,
} from "@/services/quotation";
import type { CompanyQuotationDetails, PersonalisationConfig, SavedHamper } from "@/types";

type LoadState = "loading" | "ready" | "error";

const emptyDetails: CompanyQuotationDetails = {
  legal_name: "",
  contact_person: "",
  email: "",
  phone: "",
  billing_address: "",
  delivery_address: "",
  gstin: "",
  occasion: "",
  required_delivery_date: "",
  recipient_count: 1,
};

const ignoreCanvasChange = () => undefined;

function GiftCardPreview({ settings }: { settings: PersonalisationConfig }) {
  return (
    <article
      className={`personalisation-card personalisation-card--${settings.gift_card_template} personalisation-card--font-${settings.gift_card_font}`}
      aria-label="Gift card preview"
    >
      <p className="personalisation-card__eyebrow">
        {settings.gift_card_template === "burgundy" ? "WITH WARMTH" : "A NOTE FOR YOU"}
      </p>
      <p className={`personalisation-card__message personalisation-card__message--${settings.gift_card_alignment}`}>
        {settings.gift_card_message || "Your thoughtful message will appear here."}
      </p>
      {settings.company_name && <p className="personalisation-card__signature">{settings.company_name}</p>}
    </article>
  );
}

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ error?: string; details?: Array<{ message: string }> }>(error)) {
    const message = error.response?.data?.error ?? error.message;
    const details = error.response?.data?.details?.map((item) => item.message).filter(Boolean);
    return details?.length ? `${message}: ${details.join(", ")}` : message;
  }
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

export function FinalPreviewPage() {
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();
  const hamperId = window.sessionStorage.getItem(currentHamperIdKey);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [hamper, setHamper] = useState<SavedHamper | null>(null);
  const [products, setProducts] = useState<DesignerProduct[]>([]);
  const [settings, setSettings] = useState<PersonalisationConfig>(defaultPersonalisation);
  const [details, setDetails] = useState<CompanyQuotationDetails>(() => ({
    ...emptyDetails,
    ...readQuotationDetails(),
  }));
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;
    if (authStatus === "loading") return () => { active = false; };
    if (authStatus !== "authenticated" || !user) {
      setLoadState("error");
      setLoadError("Sign in to review a saved hamper and request a quotation.");
      return () => { active = false; };
    }
    if (!hamperId) {
      setLoadState("error");
      setLoadError("Save your hamper in the Personalisation Studio before opening the final preview.");
      return () => { active = false; };
    }

    setLoadState("loading");
    Promise.all([hamperApi.getById(hamperId), catalogueApi.getAll()])
      .then(([savedHamper, catalogue]) => {
        if (!active) return;
        const productsById = new Map(catalogue.map((product) => [product.product_id, product]));
        const quantities = new Map(
          (savedHamper.product_quantities ?? []).map((item) => [item.product_id, item.quantity_per_hamper])
        );
        const positions = new Map(
          (savedHamper.product_positions ?? []).map((position) => [position.product_id, position])
        );
        const restored = (savedHamper.selected_products ?? []).map((id, index) => {
          const catalogueProduct = productsById.get(id);
          if (!catalogueProduct) throw new Error(`Product ${id} is no longer available in the catalogue.`);
          const position = positions.get(id);
          return {
            ...fromCatalogueProduct(catalogueProduct, index),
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
        const restoredProducts = arranged.map((product) => {
          const position = positions.get(product.product_id);
          return position ? {
            ...product,
            pos_x: position.pos_x,
            pos_y: position.pos_y,
            layer: position.layer,
            manual_position: position.manual_position ?? true,
          } : product;
        });
        setHamper(savedHamper);
        setProducts(restoredProducts);
        setSettings({
          ...defaultPersonalisation,
          ...(savedHamper.personalisation ?? {}),
        });
        const savedDetails = readQuotationDetails();
        setDetails({
          ...emptyDetails,
          ...savedDetails,
          legal_name: savedDetails.legal_name ?? savedHamper.personalisation?.company_name ?? "",
          contact_person: savedDetails.contact_person ?? user.name,
          email: savedDetails.email ?? user.email,
          occasion: savedHamper.occasion ?? "",
          recipient_count: savedHamper.recipient_count ?? 1,
        });
        setLoadState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(getErrorMessage(error));
        setLoadState("error");
      });

    return () => { active = false; };
  }, [authStatus, user, hamperId]);

  const updateDetails = (updates: Partial<CompanyQuotationDetails>) => {
    setDetails((current) => {
      const next = { ...current, ...updates };
      writeQuotationDetails(next);
      return next;
    });
  };

  const createQuotation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hamperId) {
      setFormError("Save the hamper before requesting a quotation.");
      return;
    }
    setCreating(true);
    setFormError("");
    try {
      const { quotation } = await quotationApi.generate(hamperId, details);
      window.sessionStorage.setItem(currentQuotationIdKey, quotation._id);
      navigate("/create/quotation");
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="final-preview-page">
      <header className="personalisation-header">
        <div>
          <p className="eyebrow">Gifting journey · Step 5 of 7</p>
          <h1>Final Preview</h1>
          <p>Review the saved hamper and share the details needed for a transparent bulk estimate.</p>
        </div>
        <div className="personalisation-header__actions">
          <Button variant="secondary" onClick={() => navigate("/create/designer")}>Back to designer</Button>
          <Button variant="secondary" onClick={() => navigate("/create/personalisation")}>Edit personalisation</Button>
        </div>
      </header>

      {loadState === "loading" && <p role="status">Loading your saved hamper preview…</p>}
      {loadState === "error" && (
        <section className="final-preview-state" role="alert">
          <p>{loadError}</p>
          {authStatus !== "authenticated" ? (
            <Button variant="primary" onClick={() => navigate("/login")}>Sign in</Button>
          ) : !hamperId ? (
            <Button variant="primary" onClick={() => navigate("/create/personalisation")}>Save your hamper</Button>
          ) : (
            <Button variant="secondary" onClick={() => navigate("/dashboard/saved-hampers")}>My saved hampers</Button>
          )}
        </section>
      )}

      {loadState === "ready" && hamper && (
        <>
          <div className="final-preview-layout">
            <section className="personalisation-preview final-preview-visual" aria-label="Saved hamper preview">
              <div className="personalisation-preview__heading">
                <div>
                  <p className="eyebrow">Saved design</p>
                  <h2>{hamper.name}</h2>
                </div>
                <span>{products.length} products · {hamper.recipient_count} recipients</span>
              </div>
              <div className="personalisation-preview__canvas">
                <HamperCanvas
                  products={products}
                  onMove={ignoreCanvasChange}
                  onRemove={ignoreCanvasChange}
                  personalisation={settings}
                  readOnly
                />
              </div>
              <GiftCardPreview settings={settings} />
              <dl className="final-preview-facts">
                <div><dt>Occasion</dt><dd>{hamper.occasion}</dd></div>
                <div><dt>Recipient type</dt><dd>{hamper.recipient_type}</dd></div>
                <div><dt>Recipients</dt><dd>{hamper.recipient_count}</dd></div>
                <div><dt>Budget per person</dt><dd>INR {(hamper.budget_per_person_inr ?? 0).toFixed(2)}</dd></div>
              </dl>
              <div className="final-preview-products">
                <h3>In each hamper</h3>
                <ul>
                  {products.map((product) => (
                    <li key={product.product_id}>
                      <span>{product.product_name}</span>
                      <span>{product.quantity_per_hamper} ×</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <form className="final-preview-form" onSubmit={(event) => void createQuotation(event)}>
              <p className="eyebrow">Quotation requirements</p>
              <h2>Company and delivery details</h2>
              <p className="final-preview-form__intro">
                These details are saved with the quotation snapshot. They are used only for your authenticated request.
              </p>
              <label className="personalisation-field">
                <span>Company / legal name</span>
                <input className="form-control" required minLength={2} maxLength={160} value={details.legal_name}
                  onChange={(event) => updateDetails({ legal_name: event.target.value })} />
              </label>
              <div className="personalisation-fields-row">
                <label className="personalisation-field">
                  <span>Contact person</span>
                  <input className="form-control" required minLength={2} maxLength={120} value={details.contact_person}
                    onChange={(event) => updateDetails({ contact_person: event.target.value })} />
                </label>
                <label className="personalisation-field">
                  <span>Phone</span>
                  <input className="form-control" type="tel" required minLength={7} maxLength={30}
                    pattern="[+]?[0-9 ()-]{7,30}" value={details.phone}
                    onChange={(event) => updateDetails({ phone: event.target.value })} />
                </label>
              </div>
              <label className="personalisation-field">
                <span>Email address</span>
                <input className="form-control" type="email" required maxLength={254} value={details.email}
                  onChange={(event) => updateDetails({ email: event.target.value })} />
              </label>
              <div className="personalisation-fields-row">
                <label className="personalisation-field">
                  <span>Billing address</span>
                  <textarea className="form-control" required minLength={5} maxLength={500} rows={3}
                    value={details.billing_address}
                    onChange={(event) => updateDetails({ billing_address: event.target.value })} />
                </label>
                <label className="personalisation-field">
                  <span>Delivery address</span>
                  <textarea className="form-control" required minLength={5} maxLength={500} rows={3}
                    value={details.delivery_address}
                    onChange={(event) => updateDetails({ delivery_address: event.target.value })} />
                </label>
              </div>
              <div className="personalisation-fields-row">
                <label className="personalisation-field">
                  <span>GSTIN <small>Optional</small></span>
                  <input className="form-control" maxLength={15} value={details.gstin ?? ""}
                    onChange={(event) => updateDetails({ gstin: event.target.value.toUpperCase() })} />
                </label>
                <label className="personalisation-field">
                  <span>Required delivery date</span>
                  <input className="form-control" type="date" required min={new Date().toISOString().slice(0, 10)}
                    value={details.required_delivery_date}
                    onChange={(event) => updateDetails({ required_delivery_date: event.target.value })} />
                </label>
              </div>
              <div className="personalisation-fields-row">
                <label className="personalisation-field">
                  <span>Occasion</span>
                  <input className="form-control" readOnly value={hamper.occasion} />
                </label>
                <label className="personalisation-field">
                  <span>Number of recipients</span>
                  <input className="form-control" type="number" readOnly value={hamper.recipient_count} />
                </label>
              </div>
              <p className="personalisation-note">
                Product prices use the current backend catalogue snapshot. Packaging, customisation, bulk discounts,
                delivery, and GST are pending confirmation and will not be treated as zero or included as confirmed charges.
              </p>
              {formError && <p className="personalisation-error" role="alert">{formError}</p>}
              <Button variant="primary" fullWidth disabled={creating || products.length === 0}>
                {creating ? "Calculating estimate…" : "Create quotation estimate"}
              </Button>
              <p className="personalisation-note">
                Need to adjust the design? <Link to="/create/personalisation">Return to Personalisation Studio</Link>;
                your saved product arrangement and settings remain available.
              </p>
            </form>
          </div>
        </>
      )}
    </main>
  );
}
