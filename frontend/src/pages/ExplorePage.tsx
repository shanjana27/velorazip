import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Modal } from "@/components/ui/Modal";
import { CatalogueGrid } from "@/components/public/CatalogueGrid";
import { PageHeader } from "@/components/ui/PageHeader";
import { useCatalogue } from "@/hooks/useCatalogue";
import { getProductImageUrl } from "@/services/catalogueImages";
import type { Product } from "@/types";

function ProductDetails({ product }: { product: Product }) {
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const imageUrl = getProductImageUrl(product);
  let productPageUrl: string | null = null;

  try {
    const url = new URL(product.product_page_url);
    if (url.protocol === "https:" || url.protocol === "http:") {
      productPageUrl = url.toString();
    }
  } catch {
    productPageUrl = null;
  }

  return (
    <div className="product-detail">
      <div className="product-detail__visual">
        {imageUrl && !imageUnavailable ? (
          <img
            src={imageUrl}
            alt={product.product_name}
            onError={() => setImageUnavailable(true)}
          />
        ) : (
          <span role="img" aria-label={`Image unavailable for ${product.product_name}`}>
            Image unavailable
          </span>
        )}
      </div>
      <div className="product-detail__content">
        <p className="eyebrow">{product.category}</p>
        <p className="product-detail__price">
          Listed retail price · ₹{product.listed_sale_price_inr.toLocaleString("en-IN")}
        </p>
        <p className="product-detail__note">{product.price_usage_note}</p>
        <dl className="product-detail__facts">
          <div><dt>Product ID</dt><dd>{product.product_id}</dd></div>
          <div><dt>Product type</dt><dd>{product.product_type}</dd></div>
          <div><dt>Material as listed</dt><dd>{product.material_as_listed}</dd></div>
          <div>
            <dt>Catalogue evidence note</dt>
            <dd>{product.sustainability_evidence_note}</dd>
          </div>
          <div>
            <dt>Custom branding information</dt>
            <dd>{product.custom_branding_available}</dd>
          </div>
        </dl>
        <p className="product-detail__caveat">
          Product, material, branding and price information is shown as recorded in the
          catalogue; confirm current commercial and product details before ordering.
        </p>
        {productPageUrl && (
          <a
            className="text-link"
            href={productPageUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            View the catalogue source <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </div>
  );
}

export function ExplorePage() {
  const { products, status, retry } = useCatalogue();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [material, setMaterial] = useState("");
  const [productType, setProductType] = useState("");
  const [sortOrder, setSortOrder] = useState("catalogue");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category))].sort(),
    [products]
  );
  const materials = useMemo(
    () => [...new Set(products.map((product) => product.material_as_listed))].sort(),
    [products]
  );
  const productTypes = useMemo(
    () => [...new Set(products.map((product) => product.product_type))].sort(),
    [products]
  );
  const visibleProducts = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    const filtered = products.filter((product) =>
      (!needle || product.product_name.toLocaleLowerCase().includes(needle)) &&
      (!category || product.category === category) &&
      (!material || product.material_as_listed === material) &&
      (!productType || product.product_type === productType)
    );

    if (sortOrder === "price-ascending") {
      filtered.sort((left, right) => left.listed_sale_price_inr - right.listed_sale_price_inr);
    } else if (sortOrder === "price-descending") {
      filtered.sort((left, right) => right.listed_sale_price_inr - left.listed_sale_price_inr);
    }
    return filtered;
  }, [products, search, category, material, productType, sortOrder]);

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setMaterial("");
    setProductType("");
    setSortOrder("catalogue");
  };

  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="The Velora collection"
          title="Explore gifts"
          description="Browse product information from the live catalogue. Listed retail prices and product notes are shown as supplied; confirm current corporate pricing and details before ordering."
        />
        <div className="catalogue-toolbar" aria-label="Catalogue filters">
          <div className="catalogue-toolbar__search">
            <label className="form-label" htmlFor="product-search">Search by product name</label>
            <input
              className="form-control"
              id="product-search"
              type="search"
              placeholder="Try a product name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="catalogue-toolbar__filters">
            <label className="form-field" htmlFor="category-filter">
              <span className="form-label">Category</span>
              <select
                className="form-control"
                id="category-filter"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="form-field" htmlFor="material-filter">
              <span className="form-label">Material as listed</span>
              <select
                className="form-control"
                id="material-filter"
                value={material}
                onChange={(event) => setMaterial(event.target.value)}
              >
                <option value="">All materials</option>
                {materials.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="form-field" htmlFor="type-filter">
              <span className="form-label">Product type</span>
              <select
                className="form-control"
                id="type-filter"
                value={productType}
                onChange={(event) => setProductType(event.target.value)}
              >
                <option value="">All types</option>
                {productTypes.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="form-field" htmlFor="price-sort">
              <span className="form-label">Sort by listed price</span>
              <select
                className="form-control"
                id="price-sort"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
              >
                <option value="catalogue">Catalogue order</option>
                <option value="price-ascending">Price: low to high</option>
                <option value="price-descending">Price: high to low</option>
              </select>
            </label>
          </div>
        </div>

        {status === "ready" && (
          <div className="catalogue-results">
            <p aria-live="polite">
              {visibleProducts.length} {visibleProducts.length === 1 ? "product" : "products"}
            </p>
            <Button variant="text" onClick={clearFilters}>Clear filters</Button>
          </div>
        )}
        {status === "ready" && visibleProducts.length === 0 ? (
          <div className="catalogue-empty">
            <h2>No products match those filters</h2>
            <p>Try a different product name or clear the selected filters.</p>
            <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
          </div>
        ) : (
          <CatalogueGrid
            products={visibleProducts}
            status={status}
            retry={retry}
            onSelect={setSelectedProduct}
          />
        )}

        <div className="explore-cta">
          <p>Found something that could belong in a hamper?</p>
          <Link className="button button--primary" to="/create/requirements">
            Start creating a hamper
          </Link>
        </div>
      </Container>

      <Modal
        className="modal--wide"
        open={Boolean(selectedProduct)}
        title={selectedProduct?.product_name ?? "Product details"}
        onClose={() => setSelectedProduct(null)}
      >
        {selectedProduct && (
          <ProductDetails key={selectedProduct.product_id} product={selectedProduct} />
        )}
      </Modal>
    </section>
  );
}
