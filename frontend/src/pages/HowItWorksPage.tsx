import { Link } from "react-router-dom";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";

const stages = [
  {
    number: "01",
    title: "Requirements",
    description: "Set out the occasion, recipient group, quantity, per-person budget and product preferences that should shape the brief.",
    detail: "A clear brief gives the recommendation service useful context. Avoid adding personal or sensitive recipient data.",
  },
  {
    number: "02",
    title: "AI recommendations",
    description: "The recommendation model ranks products from the current catalogue against the gifting brief.",
    detail: "Recommendations are decision support, not a guarantee of suitability, availability or supplier acceptance.",
  },
  {
    number: "03",
    title: "Hamper designer",
    description: "Bring products together and review the combination against the intended budget.",
    detail: "The planned designer will build on catalogue product data and pricing inputs. Its public interactive experience is still in development.",
  },
  {
    number: "04",
    title: "Personalisation",
    description: "Consider a gift-card message and review product-specific branding information.",
    detail: "The hamper data supports a text message. Product branding availability is marked as needing verification in the current catalogue.",
  },
  {
    number: "05",
    title: "Final preview",
    description: "Review the selected products and the recorded details before preparing a quotation.",
    detail: "Check material notes, listed prices and any information that requires supplier confirmation.",
  },
  {
    number: "06",
    title: "Quotation",
    description: "A quotation can be generated from a saved hamper using the current catalogue and pricing inputs.",
    detail: "Catalogue price notes identify listed retail prices and ask customers to confirm current corporate or bulk prices before quoting.",
  },
];

export function HowItWorksPage() {
  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="The Velora journey"
          title="From a thoughtful brief to a considered hamper"
          description="Velora brings product discovery, AI-assisted recommendations and hamper pricing into one guided journey."
        />
        <div className="journey-intro">
          <span className="journey-intro__line" aria-hidden="true" />
          <p>
            AI assists with product recommendations. Pricing is calculated from catalogue
            prices and supplied pricing inputs; it is not a supplier-confirmed corporate
            quote unless those terms have been verified.
          </p>
        </div>
        <ol className="process-list">
          {stages.map((stage) => (
            <li className="process-step" key={stage.number}>
              <span className="process-step__number">{stage.number}</span>
              <div className="process-step__content">
                <h2>{stage.title}</h2>
                <p>{stage.description}</p>
                <p className="process-step__detail">{stage.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="public-note" role="note">
          <strong>The requirements wizard and AI recommendation request are available.</strong>
          <span>The hamper designer, personalisation, final preview and quotation pages currently provide route foundations; their complete interactive journeys are planned for later stages.</span>
        </div>
        <div className="public-cta public-cta--compact">
          <h2>Start with the gifting brief.</h2>
          <Link className="button button--primary" to="/create/requirements">Start creating</Link>
        </div>
      </Container>
    </section>
  );
}
