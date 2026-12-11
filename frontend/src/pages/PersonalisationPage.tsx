import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { HamperCanvas } from "@/components/designer/HamperCanvas";
import { useDesignerState } from "@/hooks/useDesignerState";
import { useToast } from "@/contexts/ToastContext";
import { hamperApi } from "@/services/api";
import { createHamperPayload } from "@/services/hamperPayload";
import {
  currentHamperIdKey,
  currentHamperNameKey,
  defaultPersonalisation,
  personalisationStorageKey,
  readPersonalisation,
  writePersonalisation,
} from "@/services/personalisation";
import type { PersonalisationConfig } from "@/types";
import { isAxiosError } from "axios";

function responseMessage(error: unknown) {
  if (isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? error.message;
  }
  return error instanceof Error ? error.message : "Unexpected error";
}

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

export function PersonalisationPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const designer = useDesignerState();
  const [settings, setSettings] = useState<PersonalisationConfig>(readPersonalisation);
  const [hamperName, setHamperName] = useState(
    () => window.sessionStorage.getItem(currentHamperNameKey) ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [pendingLogo, setPendingLogo] = useState<string | null>(null);
  const hamperId = window.sessionStorage.getItem(currentHamperIdKey);

  const updateSettings = (updates: Partial<PersonalisationConfig>) => {
    setSettings((previous) => {
      const next = { ...previous, ...updates };
      writePersonalisation(next);
      return next;
    });
  };

  const chooseLogo = (file?: File) => {
    setLogoError("");
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Choose a PNG, JPG, or JPEG image.");
      return;
    }
    if (file.size > 512 * 1024) {
      setLogoError("Logo files must be 512 KB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setLogoError("The selected logo could not be read.");
        return;
      }
      setPendingLogo(reader.result);
    };
    reader.onerror = () => setLogoError("The selected logo could not be read.");
    reader.readAsDataURL(file);
  };

  const save = async (asNew = false): Promise<boolean> => {
    if (!hamperName.trim()) {
      notify("Enter a name for your hamper before saving.", "error");
      return false;
    }
    if (designer.state.products.length === 0) {
      notify("Add at least one product before saving this hamper.", "error");
      return false;
    }
    setSaving(true);
    try {
      const payload = createHamperPayload(hamperName, designer.state, settings);
      const result = !asNew && hamperId
        ? await hamperApi.update(hamperId, payload)
        : await hamperApi.save(payload);
      const id = result.id ?? result._id;
      if (!id) throw new Error("The server saved the hamper but did not return its identifier.");
      window.sessionStorage.setItem(currentHamperIdKey, id);
      window.sessionStorage.setItem(currentHamperNameKey, payload.name ?? "Untitled hamper");
      setHamperName(payload.name ?? "Untitled hamper");
      notify(asNew ? "A new hamper copy was saved." : "Hamper saved successfully.", "success");
      return true;
    } catch (error) {
      notify(`Could not save hamper: ${responseMessage(error)}`, "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveAndPreview = async () => {
    if (await save()) navigate("/create/preview");
  };

  return (
    <main className="personalisation-page">
      <header className="personalisation-header">
        <div>
          <p className="eyebrow">Gifting journey · Step 4 of 7</p>
          <h1>Personalisation Studio</h1>
          <p>Make every detail feel considered. Your product selection and arrangement stay unchanged.</p>
        </div>
        <div className="personalisation-header__actions">
          <Button variant="secondary" onClick={() => navigate("/create/designer")}>← Back to designer</Button>
          <Button variant="secondary" onClick={() => navigate("/dashboard/saved-hampers")}>My saved hampers</Button>
        </div>
      </header>

      <div className="personalisation-layout">
        <div className="personalisation-options">
          <section className="personalisation-section">
            <p className="eyebrow">01 · Company branding</p>
            <h2>A signature touch</h2>
            <label className="personalisation-field">
              <span>Company name</span>
              <input
                className="form-control"
                maxLength={120}
                value={settings.company_name}
                onChange={(event) => updateSettings({ company_name: event.target.value })}
                placeholder="Your company"
              />
            </label>
            <label className="personalisation-field">
              <span>Company logo <small>PNG, JPG, or JPEG · up to 512 KB</small></span>
              <input
                className="form-control"
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                onChange={(event) => chooseLogo(event.target.files?.[0])}
                aria-label="Upload company logo"
              />
            </label>
            {logoError && <p className="personalisation-error" role="alert">{logoError}</p>}
            {pendingLogo && (
              <div className="personalisation-logo-preview">
                <img src={pendingLogo} alt="Company logo preview" />
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    updateSettings({ company_logo_data_url: pendingLogo });
                    setPendingLogo(null);
                  }}
                >
                  Apply logo
                </Button>
                <Button type="button" variant="text" onClick={() => setPendingLogo(null)}>
                  Cancel
                </Button>
              </div>
            )}
            {settings.company_logo_data_url && (
              <div className="personalisation-logo-preview">
                <img src={settings.company_logo_data_url} alt="Applied company logo" />
                <Button
                  type="button"
                  variant="text"
                  onClick={() => {
                    updateSettings({ company_logo_data_url: null });
                    setLogoError("");
                  }}
                >
                  Remove logo
                </Button>
              </div>
            )}
          </section>

          <section className="personalisation-section">
            <p className="eyebrow">02 · Ribbon</p>
            <h2>A finishing flourish</h2>
            <label className="personalisation-toggle">
              <input
                type="checkbox"
                checked={settings.ribbon_enabled}
                onChange={(event) => updateSettings({ ribbon_enabled: event.target.checked })}
              />
              <span>Add a decorative ribbon</span>
            </label>
            {settings.ribbon_enabled && (
              <div className="personalisation-fields-row">
                <label className="personalisation-field">
                  <span>Ribbon colour</span>
                  <select
                    className="form-control"
                    value={settings.ribbon_colour}
                    onChange={(event) => updateSettings({
                      ribbon_colour: event.target.value as PersonalisationConfig["ribbon_colour"],
                    })}
                  >
                    <option value="champagne">Champagne</option>
                    <option value="burgundy">Burgundy</option>
                    <option value="blush">Blush pink</option>
                    <option value="ivory">Ivory</option>
                  </select>
                </label>
                <label className="personalisation-field">
                  <span>Ribbon style</span>
                  <select
                    className="form-control"
                    value={settings.ribbon_style}
                    onChange={(event) => updateSettings({
                      ribbon_style: event.target.value as PersonalisationConfig["ribbon_style"],
                    })}
                  >
                    <option value="classic">Classic bow</option>
                    <option value="double">Double loop</option>
                    <option value="minimal">Minimal band</option>
                  </select>
                </label>
              </div>
            )}
          </section>

          <section className="personalisation-section">
            <p className="eyebrow">03 · Gift card</p>
            <h2>Words that matter</h2>
            <label className="personalisation-field">
              <span>Card design</span>
              <select
                className="form-control"
                value={settings.gift_card_template}
                onChange={(event) => updateSettings({
                  gift_card_template: event.target.value as PersonalisationConfig["gift_card_template"],
                })}
              >
                <option value="ivory">Ivory keepsake</option>
                <option value="champagne">Champagne linen</option>
                <option value="burgundy">Burgundy evening</option>
              </select>
            </label>
            <label className="personalisation-field">
              <span>Personalised message</span>
              <textarea
                className="form-control"
                maxLength={500}
                rows={4}
                value={settings.gift_card_message}
                onChange={(event) => updateSettings({ gift_card_message: event.target.value })}
                placeholder="Write a thoughtful note…"
              />
            </label>
            <div className="personalisation-fields-row">
              <label className="personalisation-field">
                <span>Typography</span>
                <select
                  className="form-control"
                  value={settings.gift_card_font}
                  onChange={(event) => updateSettings({
                    gift_card_font: event.target.value as PersonalisationConfig["gift_card_font"],
                  })}
                >
                  <option value="serif">Classic serif</option>
                  <option value="sans">Modern sans</option>
                  <option value="script">Soft script</option>
                </select>
              </label>
              <label className="personalisation-field">
                <span>Text alignment</span>
                <select
                  className="form-control"
                  value={settings.gift_card_alignment}
                  onChange={(event) => updateSettings({
                    gift_card_alignment: event.target.value as PersonalisationConfig["gift_card_alignment"],
                  })}
                >
                  <option value="left">Left</option>
                  <option value="center">Centre</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
            {(settings.gift_card_message || settings.company_name) && (
              <Button variant="text" onClick={() => updateSettings({
                gift_card_message: "",
                gift_card_template: defaultPersonalisation.gift_card_template,
                gift_card_font: defaultPersonalisation.gift_card_font,
                gift_card_alignment: defaultPersonalisation.gift_card_alignment,
              })}>
                Remove message and reset card
              </Button>
            )}
          </section>

          <section className="personalisation-section personalisation-section--save">
            <p className="eyebrow">04 · Save your design</p>
            <label className="personalisation-field">
              <span>Hamper name</span>
              <input
                className="form-control"
                maxLength={80}
                value={hamperName}
                onChange={(event) => {
                  setHamperName(event.target.value);
                  window.sessionStorage.setItem(currentHamperNameKey, event.target.value);
                }}
                placeholder="e.g. Year-end appreciation"
              />
            </label>
            <Button variant="primary" fullWidth disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : hamperId ? "Update Hamper" : "Save Hamper"}
            </Button>
            {hamperId && (
              <Button variant="secondary" fullWidth disabled={saving} onClick={() => void save(true)}>
                Save as New Hamper
              </Button>
            )}
            <Button variant="primary" fullWidth disabled={saving} onClick={() => void saveAndPreview()}>
              {saving ? "Saving…" : "Save & review final preview"}
            </Button>
            <p className="personalisation-note">
              Product pricing uses listed catalogue prices only. Ribbon, packaging, card, tax, and delivery
              charges are excluded until confirmed.
            </p>
          </section>
        </div>

        <section className="personalisation-preview" aria-label="Personalised hamper preview">
          <div className="personalisation-preview__heading">
            <div>
              <p className="eyebrow">Live preview</p>
              <h2>Your hamper, with a personal touch</h2>
            </div>
            <span>{designer.state.products.length} products</span>
          </div>
          <div className="personalisation-preview__canvas">
            <HamperCanvas
              products={designer.state.products}
              onMove={designer.moveProduct}
              onRemove={designer.removeProduct}
              personalisation={settings}
            />
          </div>
          <GiftCardPreview settings={settings} />
          <p className="personalisation-note">Personalisation is previewed for placement only and does not alter product images.</p>
        </section>
      </div>
    </main>
  );
}
