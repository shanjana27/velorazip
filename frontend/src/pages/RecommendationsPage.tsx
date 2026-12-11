import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProductCard } from "@/components/ui/ProductCard";
import { getProductImageUrl } from "@/services/catalogueImages";
import {
  createRecommendationFlow,
  readRecommendationFlow,
  readRecommendationRequest,
  writeRecommendationFlow,
  type RecommendationFlow,
} from "@/services/creationSession";
import { hamperApi } from "@/services/api";
import type {
  HamperOption,
  OptimiseHamperRequest,
  OptimiseHamperResponse,
  RecommendResponse,
} from "@/types";

function formatInr(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.error ?? error.response?.data?.message;
    return typeof message === "string" ? message : fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function requestsMatch(
  left: ReturnType<typeof readRecommendationRequest>,
  right: RecommendationFlow["request"]
) {
  return Boolean(
    left &&
      left.occasion === right.occasion &&
      left.recipient_type === right.recipient_type &&
      left.recipient_count === right.recipient_count &&
      left.budget_per_person_inr === right.budget_per_person_inr &&
      left.sustainability_priority === right.sustainability_priority &&
      JSON.stringify(left.preferred_categories) === JSON.stringify(right.preferred_categories) &&
      JSON.stringify(left.preferred_materials) === JSON.stringify(right.preferred_materials)
  );
}

function getComparedOptions(options: HamperOption[], ranks: number[]) {
  return ranks
    .map((rank) => options.find((option) => option.option_rank === rank))
    .filter((option): option is HamperOption => option !== undefined);
}

function optionProductIds(option: HamperOption) {
  return option.selected_product_ids;
}

function RecommendationProduct({ product }: { product: RecommendResponse["recommendations"][number] }) {
  return (
    <article className="recommendation-product-card">
      <ProductCard product={product} />
      <div className="recommendation-product-card__facts">
        <p><strong>Product ID:</strong> <code>{product.product_id}</code></p>
        <p><strong>Material as listed:</strong> {product.material_as_listed || "Not specified in catalogue"}</p>
        <p><strong>Model relevance score:</strong> {product.relevance_score.toFixed(3)}</p>
        <p className="recommendation-product-card__matches">
          {product.category_matched ? "Matches preferred category" : "No preferred category match"}
          {" · "}
          {product.material_matched ? "Matches preferred material" : "No preferred material match"}
          {" · "}
          {product.within_budget ? "Within per-person budget" : "Above per-person budget"}
        </p>
      </div>
    </article>
  );
}

function HamperOptionCard({
  option,
  recipientCount,
  selected,
  compared,
  detailsOpen,
  onSelect,
  onCompare,
  onDetails,
  onCustomise,
}: {
  option: HamperOption;
  recipientCount: number;
  selected: boolean;
  compared: boolean;
  detailsOpen: boolean;
  onSelect: () => void;
  onCompare: (checked: boolean) => void;
  onDetails: () => void;
  onCustomise: () => void;
}) {
  return (
    <article className={`hamper-option${selected ? " hamper-option--selected" : ""}`}>
      <div className="hamper-option__header">
        <div>
          <p className="eyebrow">AI-optimised combination</p>
          <h3>Hamper option {option.option_rank}</h3>
        </div>
        <span className={option.within_budget ? "hamper-option__budget-status" : "hamper-option__budget-status hamper-option__budget-status--over"}>
          {option.within_budget ? "Within budget" : "Over budget"}
        </span>
      </div>

      <ul className="hamper-option__products">
        {option.selected_products.map((product) => {
          const imageUrl = getProductImageUrl(product);
          return (
            <li key={product.product_id}>
              <div className="hamper-option__product-image">
                {imageUrl ? (
                  <img src={imageUrl} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span aria-label={`Image unavailable for ${product.product_name}`}>No image</span>
                )}
              </div>
              <div className="hamper-option__product-copy">
                <strong>{product.product_name}</strong>
                <span>1 per hamper · {recipientCount} for this order</span>
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="hamper-option__prices">
        <div><dt>Product subtotal per hamper</dt><dd>{formatInr(option.product_cost_per_hamper_inr)}</dd></div>
        {option.packaging_cost_inr > 0 && (
          <div><dt>Packaging charge per hamper</dt><dd>{formatInr(option.packaging_cost_inr)}</dd></div>
        )}
        {option.customisation_cost_inr > 0 && (
          <div><dt>Customisation charge per hamper</dt><dd>{formatInr(option.customisation_cost_inr)}</dd></div>
        )}
        {option.gst_amount_inr > 0 && (
          <div><dt>Tax per hamper</dt><dd>{formatInr(option.gst_amount_inr)}</dd></div>
        )}
        <div className="hamper-option__price-total">
          <dt>Total per hamper</dt><dd>{formatInr(option.total_cost_per_hamper_inr)}</dd>
        </div>
        <div><dt>Total for {recipientCount} recipients</dt><dd>{formatInr(option.total_order_cost_inr)}</dd></div>
        <div><dt>Product budget remaining per person</dt><dd>{formatInr(option.product_budget_remaining_inr)}</dd></div>
      </dl>

      <p className="hamper-option__rationale">{option.selection_rationale}</p>
      <p className="hamper-option__quantity-note">
        Quantities are per hamper; order quantities multiply each included product by {recipientCount} recipient{recipientCount === 1 ? "" : "s"}.
      </p>

      <div className="hamper-option__actions">
        <Button type="button" variant="text" aria-expanded={detailsOpen} onClick={onDetails}>
          {detailsOpen ? "Hide details" : "View details"}
        </Button>
        <label className="hamper-option__compare">
          <input
            type="checkbox"
            checked={compared}
            onChange={(event) => onCompare(event.target.checked)}
            aria-label={`Compare hamper option ${option.option_rank}`}
          />
          <span>Compare</span>
        </label>
        <Button type="button" variant={selected ? "secondary" : "primary"} aria-pressed={selected} onClick={onSelect}>
          {selected ? "Selected" : "Select this hamper"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCustomise} disabled={!selected}>
          Customise this hamper
        </Button>
      </div>

      {detailsOpen && (
        <div className="hamper-option__details">
          <h4>Included catalogue products</h4>
          <ul>
            {option.selected_products.map((product) => (
              <li key={product.product_id}>
                <span>{product.product_name} <code>{product.product_id}</code></span>
                <span>{formatInr(product.listed_sale_price_inr)} listed price · 1 per hamper</span>
              </li>
            ))}
          </ul>
          <p>Product variety: {option.category_count} catalogue categor{option.category_count === 1 ? "y" : "ies"}.</p>
        </div>
      )}
    </article>
  );
}

function HamperComparison({
  options,
  recipientCount,
}: {
  options: HamperOption[];
  recipientCount: number;
}) {
  if (options.length < 2) return null;
  const firstProductIds = new Set(optionProductIds(options[0]));
  const firstProductNames = new Map(
    options[0].selected_products.map((product) => [product.product_id, product.product_name])
  );
  const rows = options.map((option) => ({
    option,
    difference: (() => {
      if (option.option_rank === options[0].option_rank) return "Reference option";
      const optionProductSet = new Set(optionProductIds(option));
      const added = option.selected_products
        .filter((product) => !firstProductIds.has(product.product_id))
        .map((product) => product.product_name);
      const removed = options[0].selected_products
        .filter((product) => !optionProductSet.has(product.product_id))
        .map((product) => firstProductNames.get(product.product_id) ?? product.product_id);
      if (added.length === 0 && removed.length === 0) {
        return `Same products as option ${options[0].option_rank}`;
      }
      return [
        added.length > 0 ? `Adds ${added.join(", ")}` : "",
        removed.length > 0 ? `omits ${removed.join(", ")}` : "",
      ].filter(Boolean).join("; ");
    })(),
  }));

  return (
    <section className="hamper-comparison" aria-labelledby="hamper-comparison-title">
      <p className="eyebrow">Compare your shortlist</p>
      <h2 id="hamper-comparison-title">A side-by-side view.</h2>
      <div className="hamper-comparison__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Details</th>
              {options.map((option) => <th scope="col" key={option.option_rank}>Option {option.option_rank}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Included products</th>
              {options.map((option) => (
                <td key={option.option_rank}>
                  <ul>{option.selected_products.map((product) => <li key={product.product_id}>{product.product_name}</li>)}</ul>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Product variety</th>
              {options.map((option) => <td key={option.option_rank}>{option.category_count} categor{option.category_count === 1 ? "y" : "ies"}</td>)}
            </tr>
            <tr>
              <th scope="row">Cost per person</th>
              {options.map((option) => <td key={option.option_rank}>{formatInr(option.total_cost_per_hamper_inr)}</td>)}
            </tr>
            <tr>
              <th scope="row">Bulk order total ({recipientCount} recipients)</th>
              {options.map((option) => <td key={option.option_rank}>{formatInr(option.total_order_cost_inr)}</td>)}
            </tr>
            <tr>
              <th scope="row">Budget remaining</th>
              {options.map((option) => <td key={option.option_rank}>{formatInr(option.product_budget_remaining_inr)}</td>)}
            </tr>
            <tr>
              <th scope="row">Difference</th>
              {rows.map(({ option, difference }) => <td key={option.option_rank}>{difference}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function RecommendationsPage() {
  const navigate = useNavigate();
  const request = useMemo(readRecommendationRequest, []);
  const storedFlow = useMemo(readRecommendationFlow, []);
  const initialFlow =
    request && storedFlow && requestsMatch(request, storedFlow.request) ? storedFlow : null;
  const flowRef = useRef<RecommendationFlow | null>(
    request ? initialFlow ?? createRecommendationFlow(request) : null
  );
  const storedSelectionRef = useRef(initialFlow?.selectedHamper ?? null);
  const recommendationPromiseRef = useRef<Promise<RecommendResponse> | null>(null);
  const optimisationPromiseRef = useRef<Promise<OptimiseHamperResponse> | null>(null);
  const [flow, setFlow] = useState<RecommendationFlow | null>(flowRef.current);
  const [recommendations, setRecommendations] = useState<RecommendResponse | null>(
    null
  );
  const [optimisation, setOptimisation] = useState<OptimiseHamperResponse | null>(
    null
  );
  const [recommendationStatus, setRecommendationStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [optimisationStatus, setOptimisationStatus] = useState<"waiting" | "loading" | "ready" | "error">(
    "waiting"
  );
  const [recommendationError, setRecommendationError] = useState("");
  const [optimisationError, setOptimisationError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const [recommendationAttempt, setRecommendationAttempt] = useState(0);
  const [optimisationAttempt, setOptimisationAttempt] = useState(0);
  const [detailsRank, setDetailsRank] = useState<number | null>(null);
  const [compareLimitMessage, setCompareLimitMessage] = useState("");

  const persistFlow = useCallback((updates: Partial<RecommendationFlow>) => {
    const current = flowRef.current;
    if (!current) return;
    const next = { ...current, ...updates };
    flowRef.current = next;
    setFlow(next);
    try {
      writeRecommendationFlow(next);
      setStorageWarning("");
    } catch {
      setStorageWarning("This browser could not save the recommendation journey. Keep this page open while you choose an option.");
    }
  }, []);

  useEffect(() => {
    if (!request || recommendations) return;
    let active = true;
    setRecommendationStatus("loading");
    setRecommendationError("");
    const promise = recommendationPromiseRef.current ??= hamperApi.recommend(request);

    promise.then((result) => {
      if (!active) return;
      recommendationPromiseRef.current = null;
      setRecommendations(result);
      setRecommendationStatus("ready");
      persistFlow({
        request,
        recommendations: result,
        optimisationRequest: null,
        optimisation: null,
        selectedHamper: storedSelectionRef.current,
        comparedOptionRanks: [],
      });
    }).catch((error: unknown) => {
      if (!active) return;
      recommendationPromiseRef.current = null;
      setRecommendationError(errorMessage(error, "The recommendation service could not be reached. Your requirements are saved, so you can retry."));
      setRecommendationStatus("error");
    });

    return () => {
      active = false;
    };
  }, [request, recommendations, recommendationAttempt, persistFlow]);

  const optimisationRequest = useMemo<OptimiseHamperRequest | null>(() => {
    if (!request || !recommendations || recommendations.recommendations.length === 0) return null;
    return {
      recommendations: recommendations.recommendations,
      budget_per_person_inr: request.budget_per_person_inr,
      recipient_count: request.recipient_count,
      min_items: 1,
      max_items: 5,
      preferred_categories: request.preferred_categories,
      preferred_materials: request.preferred_materials,
      allow_over_budget: false,
    };
  }, [recommendations, request]);

  useEffect(() => {
    if (!request || !recommendations || !optimisationRequest || optimisation) return;
    let active = true;
    setOptimisationStatus("loading");
    setOptimisationError("");
    persistFlow({ optimisationRequest });
    const promise = optimisationPromiseRef.current ??= hamperApi.optimise(optimisationRequest);

    promise.then((result) => {
      if (!active) return;
      optimisationPromiseRef.current = null;
      setOptimisation(result);
      setOptimisationStatus("ready");
      const previousSelection = storedSelectionRef.current;
      const selectedProductIds = previousSelection?.option.selected_product_ids.slice().sort().join(",");
      const refreshedSelection = selectedProductIds
        ? result.hamper_options.find((option) => option.selected_product_ids.slice().sort().join(",") === selectedProductIds)
        : undefined;
      const selectedHamper = refreshedSelection && previousSelection
        ? { ...previousSelection, option: refreshedSelection }
        : null;
      storedSelectionRef.current = selectedHamper;
      persistFlow({ optimisationRequest, optimisation: result, selectedHamper });
    }).catch((error: unknown) => {
      if (!active) return;
      optimisationPromiseRef.current = null;
      setOptimisationError(errorMessage(error, "The hamper optimiser could not be reached. Your recommendations are saved, so you can retry."));
      setOptimisationStatus("error");
    });

    return () => {
      active = false;
    };
  }, [optimisation, optimisationAttempt, optimisationRequest, persistFlow, recommendations, request]);

  const options = optimisation?.hamper_options ?? [];
  const selectedHamper = flow?.selectedHamper ?? null;
  const comparedRanks = flow?.comparedOptionRanks ?? [];
  const comparedOptions = getComparedOptions(options, comparedRanks);

  const retryRecommendations = () => {
    recommendationPromiseRef.current = null;
    optimisationPromiseRef.current = null;
    setRecommendations(null);
    setOptimisation(null);
    setOptimisationStatus("waiting");
    setOptimisationError("");
    persistFlow({
      recommendations: null,
      optimisationRequest: null,
      optimisation: null,
      selectedHamper: null,
      comparedOptionRanks: [],
    });
    storedSelectionRef.current = null;
    setRecommendationAttempt((attempt) => attempt + 1);
  };

  const retryOptimisation = () => {
    optimisationPromiseRef.current = null;
    setOptimisation(null);
    persistFlow({ optimisation: null });
    setOptimisationAttempt((attempt) => attempt + 1);
  };

  const selectOption = (option: HamperOption) => {
    if (!request) return;
    persistFlow({
      selectedHamper: {
        option,
        productQuantities: option.selected_product_ids.map((productId) => ({
          product_id: productId,
          quantity_per_hamper: 1,
          total_quantity: request.recipient_count,
        })),
      },
    });
  };

  const compareOption = (rank: number, checked: boolean) => {
    if (!flow) return;
    const nextRanks = checked
      ? [...new Set([...flow.comparedOptionRanks, rank])]
      : flow.comparedOptionRanks.filter((item) => item !== rank);
    if (nextRanks.length > 3) {
      setCompareLimitMessage("Choose up to three options to compare.");
      return;
    }
    setCompareLimitMessage("");
    persistFlow({ comparedOptionRanks: nextRanks });
  };

  const customiseSelected = () => {
    if (!selectedHamper) return;
    navigate("/create/designer");
  };

  return (
    <section className="recommendations-page" aria-labelledby="recommendations-title">
      <Container>
        <PageHeader
          eyebrow="Gifting journey · Step 2 of 7"
          title="Your recommendations"
          description="Explore model-ranked catalogue products and compare combinations assembled by Velora’s hamper optimiser."
        />

        {storageWarning && <p className="recommendations-message recommendations-message--warning" role="status">{storageWarning}</p>}

        {!request ? (
          <div className="recommendations-empty">
            <h2>Your saved requirements are not available.</h2>
            <p>Return to the requirements step and submit your gifting brief to request real catalogue recommendations.</p>
            <Link className="button button--primary" to="/create/requirements">Return to requirements</Link>
          </div>
        ) : (
          <>
            <section className="recommendations-brief" aria-label="Requirements used for recommendations">
              <p><strong>Occasion:</strong> {request.occasion}</p>
              <p><strong>Recipients:</strong> {request.recipient_count} · {request.recipient_type}</p>
              <p><strong>Budget per person:</strong> {formatInr(request.budget_per_person_inr)}</p>
            </section>

            {recommendationStatus === "loading" && (
              <section className="recommendations-loading" role="status" aria-live="polite">
                <span className="recommendations-loading__mark" aria-hidden="true">V</span>
                <div>
                  <h2>Finding a thoughtful starting point.</h2>
                  <p>Velora is ranking products from the live catalogue against your brief.</p>
                </div>
                <div className="recommendations-skeletons" aria-hidden="true">
                  {[0, 1, 2].map((item) => <span key={item} />)}
                </div>
              </section>
            )}

            {recommendationStatus === "error" && (
              <div className="recommendations-message recommendations-message--error" role="alert">
                <p>{recommendationError}</p>
                <Button type="button" onClick={retryRecommendations}>Retry recommendations</Button>
              </div>
            )}

            {recommendationStatus === "ready" && recommendations && (
              <section className="recommendation-results" aria-labelledby="ranked-products-title">
                <div className="recommendation-results__intro">
                  <div>
                    <p className="eyebrow">Catalogue matches</p>
                    <h2 id="ranked-products-title">Products ranked for your brief.</h2>
                    <p>{recommendations.total_candidates_scored} catalogue products scored by {recommendations.model_name}.</p>
                  </div>
                  <p className="recommendation-results__score-note">{recommendations.label_note}</p>
                </div>

                {recommendations.recommendations.length > 0 ? (
                  <div className="recommendation-product-grid">
                    {recommendations.recommendations.map((product) => (
                      <RecommendationProduct key={product.product_id} product={product} />
                    ))}
                  </div>
                ) : (
                  <p className="recommendations-message" role="status">
                    The recommendation service returned no catalogue matches for this brief. Try adjusting the budget or optional preferences.
                  </p>
                )}
              </section>
            )}

            {recommendationStatus === "ready" && recommendations?.recommendations.length === 0 && (
              <div className="recommendations-no-options">
                <p>No product combinations can be assembled without ranked catalogue products.</p>
                <Link className="button button--secondary" to="/create/requirements">Review requirements</Link>
              </div>
            )}

            {recommendationStatus === "ready" && recommendations && recommendations.recommendations.length > 0 && (
              <section className="optimised-hampers" aria-labelledby="optimised-hampers-title">
                <div className="optimised-hampers__intro">
                  <div>
                    <p className="eyebrow">Combination builder</p>
                    <h2 id="optimised-hampers-title">Hamper options, within your brief.</h2>
                    <p>The existing optimiser assembled these combinations from the ranked products and budget.</p>
                  </div>
                  <div className="optimised-hampers__price-notes">
                    <p className="optimised-hampers__price-note" role="note">
                      {optimisation?.price_note ?? "Totals use catalogue product prices only."}
                    </p>
                    <p className="optimised-hampers__price-note optimised-hampers__price-note--caveat" role="note">
                      No verified packaging, customisation or tax amounts were supplied to the optimiser. These results are not final corporate quotations.
                    </p>
                  </div>
                </div>

                {optimisationStatus === "loading" && (
                  <div className="recommendations-message" role="status">Assembling combinations with the hamper optimiser…</div>
                )}
                {optimisationStatus === "error" && (
                  <div className="recommendations-message recommendations-message--error" role="alert">
                    <p>{optimisationError}</p>
                    <Button type="button" onClick={retryOptimisation}>Retry hamper optimisation</Button>
                  </div>
                )}
                {optimisationStatus === "ready" && optimisation && options.length === 0 && (
                  <div className="recommendations-message recommendations-message--empty" role="status">
                    <h3>No valid combination was returned.</h3>
                    <p>{optimisation.no_valid_combination_reason || "The optimiser could not assemble products within this budget."}</p>
                    <p>Try raising the budget or changing optional product preferences in your requirements.</p>
                    <Link className="button button--secondary" to="/create/requirements">Review requirements</Link>
                  </div>
                )}
                {optimisationStatus === "ready" && options.length > 0 && (
                  <>
                    <div className="hamper-option-grid">
                      {options.map((option) => (
                        <HamperOptionCard
                          key={option.option_rank}
                          option={option}
                          recipientCount={request.recipient_count}
                          selected={selectedHamper?.option.option_rank === option.option_rank}
                          compared={comparedRanks.includes(option.option_rank)}
                          detailsOpen={detailsRank === option.option_rank}
                          onSelect={() => selectOption(option)}
                          onCompare={(checked) => compareOption(option.option_rank, checked)}
                          onDetails={() => setDetailsRank(detailsRank === option.option_rank ? null : option.option_rank)}
                          onCustomise={customiseSelected}
                        />
                      ))}
                    </div>
                    {compareLimitMessage && <p className="recommendations-message recommendations-message--warning" role="status">{compareLimitMessage}</p>}
                    <HamperComparison options={comparedOptions} recipientCount={request.recipient_count} />
                    {selectedHamper && (
                      <div className="recommendations-selected" role="status">
                        <p>Hamper option {selectedHamper.option.option_rank} is selected. Its product IDs, per-hamper quantities and API pricing are saved for the next step.</p>
                        <Button type="button" onClick={customiseSelected}>Continue to customise</Button>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </Container>
    </section>
  );
}
