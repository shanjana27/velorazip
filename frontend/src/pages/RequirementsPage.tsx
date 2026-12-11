import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";
import { useCatalogue } from "@/hooks/useCatalogue";
import {
  clearRecommendationFlow,
  createEmptyRequirementsDraft,
  readRequirementsDraft,
  writeRecommendationRequest,
  writeRequirementsDraft,
  type RequirementsDraft,
} from "@/services/creationSession";
import type { HamperRequest } from "@/types";
import type { ReactNode } from "react";

const occasionOptions = [
  "Employee appreciation",
  "Employee onboarding",
  "Corporate events",
  "Festivals",
  "Client gifting",
  "Conferences",
  "Business celebrations",
  "Other",
];

const creationSteps = [
  "Occasion",
  "Recipients",
  "Budget",
  "Product preferences",
  "Personalisation",
  "Review",
];

function isKnownCatalogueValue(value: string) {
  return value.trim() !== "" && !/^(needs verification|not specified|unknown|n\/a)$/i.test(value.trim());
}

function hasVerifiedSustainabilityEvidence(
  products: Array<{ data_status: string; sustainability_evidence_note: string }>
) {
  return products.some((product) => {
    const statusIsVerified = /\bverified\b/i.test(product.data_status);
    const noteIsVerified = /\bverified\b|\bcertified\b/i.test(product.sustainability_evidence_note);
    const noteNeedsVerification = /\bnot verified\b|\bneeds verification\b|\brequires verification\b/i.test(
      product.sustainability_evidence_note
    );
    return statusIsVerified && noteIsVerified && !noteNeedsVerification;
  });
}

function formatInr(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function ReviewSection({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: number;
  onEdit: (step: number) => void;
  children: ReactNode;
}) {
  return (
    <section className="requirements-review__section" aria-labelledby={`review-heading-${step}`}>
      <div className="requirements-review__section-header">
        <h3 id={`review-heading-${step}`}>{title}</h3>
        <Button
          variant="text"
          type="button"
          aria-label={`Edit ${title.toLowerCase()}`}
          onClick={() => onEdit(step)}
        >
          Edit
        </Button>
      </div>
      {children}
    </section>
  );
}

export function RequirementsPage() {
  const navigate = useNavigate();
  const restored = useMemo(readRequirementsDraft, []);
  const [draft, setDraft] = useState(restored.draft ?? createEmptyRequirementsDraft());
  const [storageWarning, setStorageWarning] = useState(restored.warning);
  const [validationError, setValidationError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { products, status: catalogueStatus, retry: retryCatalogue } = useCatalogue();

  useEffect(() => {
    try {
      writeRequirementsDraft(draft);
      setStorageWarning("");
    } catch {
      setStorageWarning("This browser could not save your draft. Keep this page open while you complete the requirements.");
    }
  }, [draft]);

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category).filter(isKnownCatalogueValue))].sort(),
    [products]
  );
  const materials = useMemo(
    () =>
      [...new Set(products.map((product) => product.material_as_listed).filter(isKnownCatalogueValue))]
        .sort(),
    [products]
  );
  const verifiedSustainabilityEvidence = hasVerifiedSustainabilityEvidence(products);

  const recipientCount = Number(draft.recipientCount);
  const budgetAmount = Number(draft.budgetAmount);
  const perPersonBudget =
    Number.isFinite(budgetAmount) && budgetAmount > 0 && recipientCount > 0
      ? draft.budgetMode === "per-person"
        ? budgetAmount
        : budgetAmount / recipientCount
      : null;
  const totalBudget =
    Number.isFinite(budgetAmount) && budgetAmount > 0 && recipientCount > 0
      ? draft.budgetMode === "total"
        ? budgetAmount
        : budgetAmount * recipientCount
      : null;

  const updateDraft = (updates: Partial<RequirementsDraft>) => {
    setDraft((current) => ({ ...current, ...updates }));
    setValidationError("");
    try {
      clearRecommendationFlow();
    } catch {
      setStorageWarning("This browser could not clear an older recommendation result. Your new brief will still be saved.");
    }
  };

  const togglePreference = (key: "preferredCategories" | "preferredMaterials", value: string) => {
    const selected = draft[key];
    updateDraft({
      [key]: selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value],
    });
  };

  const validateStep = () => {
    if (draft.step === 0) {
      if (!draft.occasion) {
        setValidationError("Choose an occasion to continue.");
        return false;
      }
      if (draft.occasion === "Other" && !draft.otherOccasion.trim()) {
        setValidationError("Tell us which occasion you have in mind.");
        return false;
      }
    }

    if (draft.step === 1) {
      if (!draft.recipientType.trim()) {
        setValidationError("Enter who the gifts are for.");
        return false;
      }
      if (!/^[1-9]\d*$/.test(draft.recipientCount.trim())) {
        setValidationError("Enter a positive whole number of recipients.");
        return false;
      }
    }

    if (draft.step === 2) {
      if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
        setValidationError("Enter a budget greater than zero.");
        return false;
      }
      if (!Number.isFinite(perPersonBudget) || (perPersonBudget ?? 0) < 1) {
        setValidationError("The per-person budget must be at least ₹1 to meet the recommendation service requirements.");
        return false;
      }
    }

    setValidationError("");
    return true;
  };

  const goToStep = (step: number) => {
    setDraft((current) => ({ ...current, step }));
    setValidationError("");
  };

  const continueStep = () => {
    if (validateStep()) goToStep(Math.min(draft.step + 1, creationSteps.length - 1));
  };

  const buildRecommendationRequest = (): HamperRequest => ({
    occasion: draft.occasion === "Other" ? draft.otherOccasion.trim() : draft.occasion,
    recipient_type: draft.recipientType.trim(),
    recipient_count: recipientCount,
    budget_per_person_inr: perPersonBudget ?? 0,
    sustainability_priority: verifiedSustainabilityEvidence ? draft.sustainabilityPriority : 3,
    preferred_categories: draft.preferredCategories,
    preferred_materials: draft.preferredMaterials,
  });

  const generateRecommendations = () => {
    if (isSubmitting || !validateStep()) return;
    setIsSubmitting(true);
    try {
      const request = buildRecommendationRequest();
      writeRequirementsDraft(draft);
      clearRecommendationFlow();
      writeRecommendationRequest(request);
      navigate("/create/recommendations");
    } catch {
      setStorageWarning(
        "Your requirements could not be saved for the recommendation step. Please check browser storage and try again."
      );
      setIsSubmitting(false);
    }
  };

  const selectedOccasion = draft.occasion === "Other" ? draft.otherOccasion.trim() : draft.occasion;
  const selectedCategories = draft.preferredCategories;
  const selectedMaterials = draft.preferredMaterials;

  return (
    <section className="requirements-page" aria-labelledby="requirements-title">
      <Container>
        <PageHeader
          eyebrow="Gifting journey · Step 1 of 7"
          title="Share your gifting requirements"
          description="A few thoughtful details help shape a more relevant starting point for your hamper."
        />

        <div className="requirements-wizard">
          <aside className="requirements-wizard__aside">
            <p className="eyebrow">Your brief</p>
            <h2>Start with what matters.</h2>
            <p>
              Move through six short sections. Your draft stays in this browser session
              while you complete it.
            </p>
            <ol className="requirements-step-list" aria-label="Requirements form progress">
              {creationSteps.map((label, index) => (
                <li
                  className={index === draft.step ? "requirements-step-list__active" : ""}
                  key={label}
                  aria-current={index === draft.step ? "step" : undefined}
                >
                  <span aria-hidden="true">{index < draft.step ? "✓" : `0${index + 1}`}</span>
                  {label}
                </li>
              ))}
            </ol>
            <p className="requirements-wizard__privacy">
              Please keep recipient descriptions high-level. Do not include names or sensitive personal information.
            </p>
          </aside>

          <div className="requirements-wizard__main">
            <div className="requirements-wizard__progress">
              <span>Step {draft.step + 1} of {creationSteps.length}</span>
              <span>{creationSteps[draft.step]}</span>
            </div>
            <div className="requirements-wizard__progress-track" aria-hidden="true">
              <span style={{ width: `${((draft.step + 1) / creationSteps.length) * 100}%` }} />
            </div>

            {storageWarning && (
              <p className="requirements-message requirements-message--warning" role="status">
                {storageWarning}
              </p>
            )}

            <div className="requirements-step" key={draft.step}>
              {draft.step === 0 && (
                <div>
                  <p className="eyebrow">01 · Occasion</p>
                  <h2 id="requirements-title">What are you celebrating?</h2>
                  <p className="requirements-step__intro">Choose the moment this gifting is for.</p>
                  <fieldset className="requirements-choice-grid">
                    <legend className="sr-only">Choose an occasion</legend>
                    {occasionOptions.map((occasion) => (
                      <label className="requirements-choice" key={occasion}>
                        <input
                          type="radio"
                          name="occasion"
                          value={occasion}
                          checked={draft.occasion === occasion}
                          onChange={() => updateDraft({ occasion })}
                        />
                        <span>{occasion}</span>
                      </label>
                    ))}
                  </fieldset>
                  {draft.occasion === "Other" && (
                    <div className="form-field requirements-other-occasion">
                      <label className="form-label" htmlFor="other-occasion">Your occasion</label>
                      <input
                        className="form-control"
                        id="other-occasion"
                        maxLength={120}
                        value={draft.otherOccasion}
                        onChange={(event) => updateDraft({ otherOccasion: event.target.value })}
                        autoFocus
                      />
                    </div>
                  )}
                </div>
              )}

              {draft.step === 1 && (
                <div>
                  <p className="eyebrow">02 · Recipients</p>
                  <h2 id="requirements-title">Who will receive these gifts?</h2>
                  <p className="requirements-step__intro">A little context helps us understand the group.</p>
                  <div className="requirements-fields">
                    <div className="form-field">
                      <label className="form-label" htmlFor="recipient-type">Recipient type</label>
                      <input
                        className="form-control"
                        id="recipient-type"
                        placeholder="For example, employees or clients"
                        maxLength={120}
                        value={draft.recipientType}
                        onChange={(event) => updateDraft({ recipientType: event.target.value })}
                        autoComplete="off"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="recipient-count">Number of recipients</label>
                      <input
                        className="form-control"
                        id="recipient-count"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        value={draft.recipientCount}
                        onChange={(event) => updateDraft({ recipientCount: event.target.value })}
                      />
                    </div>
                    <div className="form-field requirements-fields__full">
                      <label className="form-label" htmlFor="recipient-description">Recipient description <span>(optional)</span></label>
                      <textarea
                        className="form-control requirements-textarea"
                        id="recipient-description"
                        rows={3}
                        maxLength={500}
                        placeholder="Share general preferences or context for the group."
                        value={draft.recipientDescription}
                        onChange={(event) => updateDraft({ recipientDescription: event.target.value })}
                      />
                      <span className="form-hint">This note stays in your draft and is not sent to the recommendation service.</span>
                    </div>
                  </div>
                </div>
              )}

              {draft.step === 2 && (
                <div>
                  <p className="eyebrow">03 · Budget</p>
                  <h2 id="requirements-title">Set a comfortable budget.</h2>
                  <p className="requirements-step__intro">Choose the figure you have to hand; we’ll calculate the equivalent.</p>
                  <fieldset className="requirements-budget-mode">
                    <legend className="form-label">Enter your budget as</legend>
                    <label className="requirements-choice">
                      <input
                        type="radio"
                        name="budget-mode"
                        value="per-person"
                        checked={draft.budgetMode === "per-person"}
                        onChange={() => updateDraft({ budgetMode: "per-person" })}
                      />
                      <span>Per person</span>
                    </label>
                    <label className="requirements-choice">
                      <input
                        type="radio"
                        name="budget-mode"
                        value="total"
                        checked={draft.budgetMode === "total"}
                        onChange={() => updateDraft({ budgetMode: "total" })}
                      />
                      <span>Total for the order</span>
                    </label>
                  </fieldset>
                  <div className="requirements-budget-input">
                    <label className="form-label" htmlFor="budget-amount">
                      {draft.budgetMode === "per-person" ? "Budget per person (INR)" : "Total order budget (INR)"}
                    </label>
                    <div className="requirements-budget-input__control">
                      <span aria-hidden="true">₹</span>
                      <input
                        className="form-control"
                        id="budget-amount"
                        type="number"
                        min="1"
                        step="0.01"
                        inputMode="decimal"
                        value={draft.budgetAmount}
                        onChange={(event) => updateDraft({ budgetAmount: event.target.value })}
                      />
                    </div>
                  </div>
                  <div className="requirements-budget-summary" aria-live="polite">
                    <div>
                      <span>Per person</span>
                      <strong>{perPersonBudget === null ? "—" : formatInr(perPersonBudget)}</strong>
                    </div>
                    <div>
                      <span>Total order budget</span>
                      <strong>{totalBudget === null ? "—" : formatInr(totalBudget)}</strong>
                    </div>
                    <p>Calculated from {recipientCount > 0 ? recipientCount : "your"} recipient{recipientCount === 1 ? "" : "s"}. Catalogue-listed prices are not confirmed corporate or bulk quotes.</p>
                  </div>
                </div>
              )}

              {draft.step === 3 && (
                <div>
                  <p className="eyebrow">04 · Product preferences</p>
                  <h2 id="requirements-title">What kinds of products feel right?</h2>
                  <p className="requirements-step__intro">Preferences are optional. Choices come from the live catalogue.</p>

                  {catalogueStatus === "loading" && (
                    <p className="requirements-message" role="status">Loading catalogue preferences…</p>
                  )}
                  {catalogueStatus === "error" && (
                    <div className="requirements-message requirements-message--warning" role="alert">
                      <span>Catalogue options could not be loaded. You can continue without product preferences.</span>
                      <Button type="button" variant="secondary" onClick={retryCatalogue}>Try loading again</Button>
                    </div>
                  )}
                  {catalogueStatus === "empty" && (
                    <p className="requirements-message" role="status">The catalogue returned no products. You can continue without product preferences.</p>
                  )}

                  {categories.length > 0 && (
                    <fieldset className="requirements-preferences">
                      <legend>Categories</legend>
                      <div className="requirements-preferences__options">
                        {categories.map((category) => (
                          <label className="requirements-check" key={category}>
                            <input
                              type="checkbox"
                              checked={draft.preferredCategories.includes(category)}
                              onChange={() => togglePreference("preferredCategories", category)}
                            />
                            <span>{category}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  {materials.length > 0 && (
                    <fieldset className="requirements-preferences">
                      <legend>Materials as listed</legend>
                      <div className="requirements-preferences__options">
                        {materials.map((material) => (
                          <label className="requirements-check" key={material}>
                            <input
                              type="checkbox"
                              checked={draft.preferredMaterials.includes(material)}
                              onChange={() => togglePreference("preferredMaterials", material)}
                            />
                            <span>{material}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <div className="requirements-note" role="note">
                    The recommendation API accepts category and material preferences, but not specific or excluded product IDs or excluded categories. Material listings are not sustainability certifications.
                  </div>
                </div>
              )}

              {draft.step === 4 && (
                <div>
                  <p className="eyebrow">05 · Sustainability & personalisation</p>
                  <h2 id="requirements-title">Add any preferences to keep in mind.</h2>
                  <p className="requirements-step__intro">These are requests for later review, not confirmed product or supplier services.</p>

                  {verifiedSustainabilityEvidence ? (
                    <div className="form-field requirements-sustainability">
                      <label className="form-label" htmlFor="sustainability-priority">Sustainability preference</label>
                      <select
                        className="form-control"
                        id="sustainability-priority"
                        value={draft.sustainabilityPriority}
                        onChange={(event) => updateDraft({ sustainabilityPriority: Number(event.target.value) })}
                      >
                        <option value={1}>Not a priority</option>
                        <option value={2}>A small consideration</option>
                        <option value={3}>A balanced consideration</option>
                        <option value={4}>An important consideration</option>
                        <option value={5}>A high priority</option>
                      </select>
                      <span className="form-hint">Only catalogue products with verified sustainability evidence will inform this preference.</span>
                    </div>
                  ) : (
                    <div className="requirements-note" role="note">
                      The current catalogue does not identify verified sustainability evidence, so we are not asking you to rank products on sustainability. A neutral value is used only because the recommendation API requires this field.
                    </div>
                  )}

                  <div className="requirements-fields requirements-customisation">
                    <div className="form-field">
                      <label className="form-label" htmlFor="packaging-preference">Packaging preference <span>(optional)</span></label>
                      <input
                        className="form-control"
                        id="packaging-preference"
                        maxLength={120}
                        value={draft.packagingPreference}
                        onChange={(event) => updateDraft({ packagingPreference: event.target.value })}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="ribbon-preference">Ribbon preference <span>(optional)</span></label>
                      <input
                        className="form-control"
                        id="ribbon-preference"
                        maxLength={80}
                        value={draft.ribbonPreference}
                        onChange={(event) => updateDraft({ ribbonPreference: event.target.value })}
                      />
                    </div>
                    <label className="requirements-check requirements-fields__full">
                      <input
                        type="checkbox"
                        checked={draft.giftCard}
                        onChange={(event) => updateDraft({ giftCard: event.target.checked })}
                      />
                      <span>I’d like to request a gift card</span>
                    </label>
                    {draft.giftCard && (
                      <div className="form-field requirements-fields__full">
                        <label className="form-label" htmlFor="gift-card-message">Gift card message <span>(optional)</span></label>
                        <textarea
                          className="form-control requirements-textarea"
                          id="gift-card-message"
                          rows={3}
                          maxLength={500}
                          value={draft.giftCardMessage}
                          onChange={(event) => updateDraft({ giftCardMessage: event.target.value })}
                        />
                      </div>
                    )}
                    <label className="requirements-check requirements-fields__full">
                      <input
                        type="checkbox"
                        checked={draft.companyLogo}
                        onChange={(event) => updateDraft({ companyLogo: event.target.checked })}
                      />
                      <span>I’d like to ask about company logo personalisation</span>
                    </label>
                  </div>
                  <div className="requirements-note" role="note">
                    Packaging, ribbon, gift-card and logo preferences are saved with your draft only. They are not sent to the recommendation API, and availability and pricing require confirmation.
                  </div>
                </div>
              )}

              {draft.step === 5 && (
                <div>
                  <p className="eyebrow">06 · Review</p>
                  <h2 id="requirements-title">Review your gifting brief.</h2>
                  <p className="requirements-step__intro">Make sure everything looks right before generating recommendations.</p>

                  <div className="requirements-review">
                    <ReviewSection title="Occasion" step={0} onEdit={goToStep}>
                      <p>{selectedOccasion || "Not selected"}</p>
                    </ReviewSection>
                    <ReviewSection title="Recipients" step={1} onEdit={goToStep}>
                      <p>{draft.recipientType || "Not selected"} · {draft.recipientCount || "—"} recipient{draft.recipientCount === "1" ? "" : "s"}</p>
                      {draft.recipientDescription && <p className="requirements-review__muted">{draft.recipientDescription}</p>}
                    </ReviewSection>
                    <ReviewSection title="Budget" step={2} onEdit={goToStep}>
                      <div className="requirements-review__budget">
                        <p>Per person <strong>{perPersonBudget === null ? "—" : formatInr(perPersonBudget)}</strong></p>
                        <p>Total order budget <strong>{totalBudget === null ? "—" : formatInr(totalBudget)}</strong></p>
                      </div>
                    </ReviewSection>
                    <ReviewSection title="Product preferences" step={3} onEdit={goToStep}>
                      <p><strong>Categories:</strong> {selectedCategories.length > 0 ? selectedCategories.join(", ") : "No preference"}</p>
                      <p><strong>Materials:</strong> {selectedMaterials.length > 0 ? selectedMaterials.join(", ") : "No preference"}</p>
                    </ReviewSection>
                    <ReviewSection title="Sustainability & personalisation" step={4} onEdit={goToStep}>
                      {verifiedSustainabilityEvidence && (
                        <p><strong>Sustainability priority:</strong> {draft.sustainabilityPriority} of 5</p>
                      )}
                      <p><strong>Packaging:</strong> {draft.packagingPreference.trim() || "No preference"}</p>
                      <p><strong>Ribbon:</strong> {draft.ribbonPreference.trim() || "No preference"}</p>
                      <p><strong>Gift card:</strong> {draft.giftCard ? "Requested" : "No"}</p>
                      {draft.giftCardMessage && <p><strong>Message:</strong> {draft.giftCardMessage}</p>}
                      <p><strong>Company logo enquiry:</strong> {draft.companyLogo ? "Requested" : "No"}</p>
                    </ReviewSection>
                  </div>

                  <div className="requirements-note" role="note">
                    Only occasion, recipient type and count, per-person budget, catalogue categories/materials, and the required sustainability value are sent to the recommendation service. Other notes remain in your session draft.
                  </div>
                </div>
              )}
            </div>

            {validationError && (
              <p className="requirements-message requirements-message--error" role="alert">
                {validationError}
              </p>
            )}

            <div className="requirements-wizard__actions">
              {draft.step > 0 ? (
                <Button type="button" variant="secondary" onClick={() => goToStep(draft.step - 1)} disabled={isSubmitting}>
                  Previous
                </Button>
              ) : (
                <Link className="button button--secondary" to="/explore">Explore gifts instead</Link>
              )}
              {draft.step < creationSteps.length - 1 ? (
                <Button type="button" onClick={continueStep}>Continue</Button>
              ) : (
                <Button type="button" onClick={generateRecommendations} disabled={isSubmitting}>
                  {isSubmitting ? "Preparing your brief…" : "Generate AI Recommendations"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
