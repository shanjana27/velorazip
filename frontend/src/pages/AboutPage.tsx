import { Link } from "react-router-dom";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";

const principles = [
  ["Begin with people", "Start with the recipient, occasion and intent—not a generic product bundle."],
  ["Make choices clearer", "Keep product details, catalogue notes and pricing context visible as decisions are made."],
  ["Use AI thoughtfully", "Use recommendations to help explore options, while leaving review and confirmation to people."],
];

const capabilities = [
  "Catalogue-led product discovery",
  "AI-assisted recommendations from a gifting brief",
  "Budget inputs and catalogue-based hamper pricing",
  "Hamper records with gift-card message support",
  "Quotation generation for saved hampers",
];

export function AboutPage() {
  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="About Velora"
          title="Thoughtful gifting, made easier to shape"
          description="Velora is an AI-assisted corporate gifting platform designed to help teams explore products and bring a gifting brief together."
        />
        <div className="about-lead">
          <p className="about-lead__statement">
            A good gift feels considered. Velora is being built to make the decisions
            behind that feeling more understandable—from who the gift is for to the
            product details that still need confirmation.
          </p>
          <div className="about-lead__mark" aria-hidden="true">V</div>
        </div>
        <div className="mission-grid">
          <article>
            <p className="eyebrow">Mission</p>
            <h2>Make corporate gifting easier to curate with care.</h2>
            <p>Bring a recipient-focused brief, relevant catalogue products and pricing context into one considered process.</p>
          </article>
          <article>
            <p className="eyebrow">Vision</p>
            <h2>Help every gifting decision feel more thoughtful and transparent.</h2>
            <p>Make it easier to understand why products are suggested and which details should be confirmed before a commitment.</p>
          </article>
        </div>
        <section className="about-section" aria-labelledby="problem-title">
          <p className="eyebrow">The problem we aim to solve</p>
          <h2 id="problem-title">Too many choices, too little context.</h2>
          <p>
            Corporate gifting can involve scattered product information, unclear budget
            assumptions and repeated manual curation. Velora brings catalogue discovery
            and a structured gifting brief together, while keeping uncertain product and
            commercial details visible rather than presenting them as confirmed.
          </p>
        </section>
        <section className="about-section" aria-labelledby="principles-title">
          <p className="eyebrow">How we approach it</p>
          <h2 id="principles-title">Useful guidance, grounded in the catalogue.</h2>
          <div className="principle-grid">
            {principles.map(([title, description]) => (
              <article className="principle-card" key={title}>
                <span className="principle-card__mark" aria-hidden="true">✦</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="about-section" aria-labelledby="capabilities-about-title">
          <p className="eyebrow">Platform capabilities</p>
          <h2 id="capabilities-about-title">Built around a clear gifting journey.</h2>
          <ul className="capability-list">
            {capabilities.map((capability) => <li key={capability}>{capability}</li>)}
          </ul>
          <p className="about-caveat">
            Public interactive hamper-design and ordering flows are still being developed.
            Catalogue details and supplier terms should be confirmed before ordering.
          </p>
        </section>
        <div className="public-cta public-cta--compact">
          <h2>Explore the products in the current catalogue.</h2>
          <Link className="button button--primary" to="/explore">Explore gifts</Link>
        </div>
      </Container>
    </section>
  );
}
