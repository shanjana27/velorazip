import { useState } from "react";
import { Link } from "react-router-dom";
import { Container } from "@/components/ui/Container";
import { CatalogueGrid } from "@/components/public/CatalogueGrid";
import { useCatalogue } from "@/hooks/useCatalogue";
import { getProductImageUrl } from "@/services/catalogueImages";

const journeySteps = [
  ["01", "Share your brief", "Tell Velora about the occasion, recipients and budget."],
  ["02", "Explore recommendations", "AI helps surface catalogue products that fit your preferences."],
  ["03", "Shape a hamper", "Bring a considered selection of products together."],
  ["04", "Add a personal touch", "Include a gift message and review product-specific customisation notes."],
  ["05", "Preview the details", "Review the proposed selection and the information recorded for each item."],
  ["06", "Prepare a quotation", "Create a quotation from the selected products and current catalogue pricing data."],
];

const occasions = [
  ["Employee appreciation", "A thoughtful gesture for the people who make work meaningful."],
  ["Corporate events", "Gifting ideas for gatherings, milestones and shared moments."],
  ["Festivals", "Explore catalogue products for seasonal and cultural occasions."],
  ["Client gifting", "Browse considered options for business relationships."],
  ["New joiner welcome", "Discover gift ideas for welcoming a new colleague."],
  ["Team milestones", "Mark achievements and moments worth remembering."],
];

const capabilities = [
  ["AI-assisted recommendations", "A trained model ranks products against a gifting brief; recommendations are a starting point for review."],
  ["Budget-aware exploration", "Compare catalogue-listed retail prices. Corporate and bulk pricing must be confirmed before quoting."],
  ["Personalisation details", "Hamper data supports a gift-card message; product branding availability still requires confirmation."],
  ["Hamper design", "The Velora journey is organised around selecting and refining products. The interactive design experience is still being developed."],
  ["Quantity-aware quotation preparation", "Quotation calculations use a saved hamper's recipient quantity; corporate and bulk pricing still needs confirmation."],
];

export function HomePage() {
  const { products, status, retry } = useCatalogue();
  const [heroImageUnavailable, setHeroImageUnavailable] = useState(false);
  const heroProduct = products[0];
  const heroImage = heroProduct ? getProductImageUrl(heroProduct) : null;

  return (
    <>
      <section className="home-hero">
        <Container className="home-hero__grid">
          <div className="home-hero__copy">
            <p className="eyebrow">Thoughtful Gifts. Beautifully Curated.</p>
            <h1>Corporate gifting, considered from the very first detail.</h1>
            <p className="home-hero__description">
              Discover meaningful catalogue products and use AI-assisted recommendations
              to shape a more personal gifting brief.
            </p>
            <div className="home-hero__actions">
              <Link className="button button--primary" to="/create/requirements">
                Start creating your hamper
              </Link>
              <Link className="button button--secondary" to="/explore">Explore gifts</Link>
            </div>
            <p className="home-hero__note">
              Recommendations are a starting point; product details and corporate pricing
              should be confirmed before an order.
            </p>
          </div>
          <div className="home-hero__visual" aria-label="A product from the Velora catalogue">
            {heroProduct && heroImage && !heroImageUnavailable ? (
              <img
                className="home-hero__image"
                src={heroImage}
                alt={heroProduct.product_name}
                onError={() => setHeroImageUnavailable(true)}
              />
            ) : (
              <div className="home-hero__image-fallback">
                <span>VELORA</span>
                <p>{status === "loading" ? "Loading catalogue imagery" : "Explore a considered collection"}</p>
              </div>
            )}
            {heroProduct && (
              <div className="home-hero__caption">
                <span className="eyebrow">{heroProduct.category}</span>
                <strong>{heroProduct.product_name}</strong>
                <span>Catalogue-listed retail price · ₹{heroProduct.listed_sale_price_inr.toLocaleString("en-IN")}</span>
              </div>
            )}
            <span className="home-hero__seal" aria-hidden="true">V</span>
          </div>
        </Container>
      </section>

      <section className="public-section" aria-labelledby="featured-products-title">
        <Container>
          <div className="section-heading">
            <div>
              <p className="eyebrow">A considered collection</p>
              <h2 id="featured-products-title">A few pieces from the catalogue</h2>
              <p>Product names, photographs and listed prices are loaded from the live catalogue.</p>
            </div>
            <Link className="text-link" to="/explore">Explore all gifts <span aria-hidden="true">→</span></Link>
          </div>
          <CatalogueGrid products={products.slice(0, 4)} status={status} retry={retry} />
        </Container>
      </section>

      <section className="public-section public-section--tinted" aria-labelledby="journey-title">
        <Container>
          <div className="section-heading section-heading--center">
            <p className="eyebrow">A clearer way to curate</p>
            <h2 id="journey-title">How Velora works</h2>
            <p>A six-step journey designed to make corporate gifting easier to shape and review.</p>
          </div>
          <ol className="journey-grid">
            {journeySteps.map(([number, title, description]) => (
              <li className="journey-card" key={number}>
                <span className="journey-card__number">{number}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <div className="section-action">
            <Link className="button button--secondary" to="/how-it-works">See how it works</Link>
          </div>
        </Container>
      </section>

      <section className="public-section" aria-labelledby="capabilities-title">
        <Container>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Made for thoughtful decisions</p>
              <h2 id="capabilities-title">A considered approach to every hamper</h2>
            </div>
          </div>
          <div className="capability-grid">
            {capabilities.map(([title, description], index) => (
              <article className="capability-card" key={title}>
                <span className="capability-card__number">0{index + 1}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="public-section public-section--tinted" aria-labelledby="occasions-title">
        <Container>
          <div className="section-heading">
            <div>
              <p className="eyebrow">For the moments that matter</p>
              <h2 id="occasions-title">Gifting for every kind of occasion</h2>
              <p>Explore ideas for teams, clients and the moments you want to recognise.</p>
            </div>
          </div>
          <div className="occasion-grid">
            {occasions.map(([title, description]) => (
              <article className="occasion-card" key={title}>
                <span className="occasion-card__mark" aria-hidden="true">✦</span>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link to="/explore">Explore gifts <span aria-hidden="true">→</span></Link>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="public-cta">
        <Container className="public-cta__inner">
          <p className="eyebrow">Begin with a brief</p>
          <h2>Make room for a more thoughtful gift.</h2>
          <p>Explore the collection or start the Velora gifting journey.</p>
          <div className="public-cta__actions">
            <Link className="button button--primary" to="/create/requirements">Start creating</Link>
            <Link className="button button--secondary" to="/explore">Explore gifts</Link>
          </div>
        </Container>
      </section>
    </>
  );
}
