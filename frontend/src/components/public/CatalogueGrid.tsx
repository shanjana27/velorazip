import { Link } from "react-router-dom";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { ProductCard } from "@/components/ui/ProductCard";
import type { Product } from "@/types";
import type { CatalogueStatus } from "@/hooks/useCatalogue";

export function CatalogueGrid({
  products,
  status,
  retry,
  onSelect,
  emptyTitle = "No catalogue products yet",
  emptyDescription = "Products will appear here when the catalogue service is available.",
}: {
  products: Product[];
  status: CatalogueStatus;
  retry: () => void;
  onSelect?: (product: Product) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (status === "loading") {
    return (
      <div className="product-grid" aria-busy="true" aria-label="Loading catalogue products">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="product-card product-card--loading" key={index}>
            <div className="product-card__image product-card__image--loading" />
            <div className="product-card__content">
              <LoadingSkeleton lines={3} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (status === "error") {
    return (
      <ErrorState
        title="The catalogue is unavailable"
        description="We could not load product information. Please try again when the catalogue service is available."
        onRetry={retry}
      />
    );
  }

  if (status === "empty" || products.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={<Link className="button button--secondary" to="/explore">Explore the catalogue</Link>}
      />
    );
  }

  return (
    <div className="product-grid">
      {products.map((product) => (
        <ProductCard key={product.product_id} product={product} onSelect={onSelect} />
      ))}
    </div>
  );
}
