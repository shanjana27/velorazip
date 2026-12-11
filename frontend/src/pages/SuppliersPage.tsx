import { Link } from "react-router-dom";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";

const supplierInformation = [
  {
    title: "Product catalogue participation",
    description: "The public catalogue displays product records for customers to explore. A supplier portal or self-service product submission workflow is not currently available.",
  },
  {
    title: "Product information and images",
    description: "Clear product names, categories, materials and accurate descriptions help customers understand a listing. The current catalogue includes product photography; new submissions are not collected through this website.",
  },
  {
    title: "Pricing and stock",
    description: "Catalogue records contain listed price and stock-related fields, but current records mark bulk availability as needing verification. Listed retail prices are not confirmed corporate or bulk offers.",
  },
  {
    title: "Customisation",
    description: "Some product records include a custom-branding field. Current entries require verification; customisation options, costs and lead times are not confirmed by this site.",
  },
];

export function SuppliersPage() {
  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="For product makers and suppliers"
          title="Product information customers can understand"
          description="Velora presents catalogue product details to help customers explore gifting ideas. Supplier terms and product claims must be confirmed directly before use."
        />
        <div className="supplier-grid">
          {supplierInformation.map((item, index) => (
            <article className="supplier-card" key={item.title}>
              <span className="supplier-card__number">0{index + 1}</span>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
        <div className="supplier-notice" role="note">
          <h2>No supplier programme or commercial terms are published here.</h2>
          <p>
            This page does not represent a partnership, supplier agreement, minimum order
            quantity, stock commitment or confirmed pricing arrangement.
          </p>
        </div>
        <div className="public-cta public-cta--compact">
          <h2>Have a supplier enquiry?</h2>
          <p>The contact form is available for drafting, but a submission endpoint is not yet configured.</p>
          <Link className="button button--primary" to="/contact">Go to contact</Link>
        </div>
      </Container>
    </section>
  );
}
