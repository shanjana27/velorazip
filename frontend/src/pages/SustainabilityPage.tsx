import { Link } from "react-router-dom";
import { CatalogueGrid } from "@/components/public/CatalogueGrid";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";
import { useCatalogue } from "@/hooks/useCatalogue";

export function SustainabilityPage() {
  const { products, status, retry } = useCatalogue();

  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="Product information, with context"
          title="Sustainability starts with clear evidence"
          description="Velora makes catalogue material and sustainability notes visible so customers can ask informed questions—not to apply unsupported environmental labels."
        />
        <div className="evidence-intro">
          <article>
            <span className="evidence-intro__mark" aria-hidden="true">01</span>
            <h2>What the catalogue records</h2>
            <p>
              Product records include a material-as-listed field and an evidence note.
              Some notes refer to material named in a product title; others explicitly
              say that composition needs verification.
            </p>
          </article>
          <article>
            <span className="evidence-intro__mark" aria-hidden="true">02</span>
            <h2>What still needs confirmation</h2>
            <p>
              A catalogue note is not an independent assessment, certification, sourcing
              claim or measure of environmental impact. Where the record says verification
              is needed, supplier confirmation remains outstanding.
            </p>
          </article>
        </div>

        <section className="evidence-section" aria-labelledby="evidence-products-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">From the current catalogue</p>
              <h2 id="evidence-products-title">Product notes, shown as recorded</h2>
              <p>These are catalogue observations, not sustainability certifications.</p>
            </div>
          </div>
          {status === "ready" ? (
            <div className="evidence-list">
              {products.slice(0, 5).map((product) => (
                <article className="evidence-row" key={product.product_id}>
                  <div>
                    <span className="eyebrow">{product.product_id} · {product.category}</span>
                    <h3>{product.product_name}</h3>
                    <p>Material as listed: {product.material_as_listed}</p>
                  </div>
                  <p className="evidence-row__note">{product.sustainability_evidence_note}</p>
                </article>
              ))}
            </div>
          ) : (
            <CatalogueGrid
              products={[]}
              status={status}
              retry={retry}
              emptyTitle="No product evidence is available"
              emptyDescription="The catalogue did not return product records to review."
            />
          )}
        </section>

        <div className="public-note" role="note">
          <strong>We do not label every product sustainable or eco-friendly.</strong>
          <span>Check the individual catalogue record and seek supplier confirmation for information that is incomplete or unverified.</span>
        </div>
        <div className="public-cta public-cta--compact">
          <h2>Review the catalogue details for yourself.</h2>
          <Link className="button button--primary" to="/explore">Explore gifts</Link>
        </div>
      </Container>
    </section>
  );
}
