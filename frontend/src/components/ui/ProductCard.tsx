import { useState } from "react";
import { Button } from "./Button";
import type { Product } from "@/types";
import { getProductImageUrl } from "@/services/catalogueImages";
import { Card } from "./Card";

type CardProduct = Pick<
  Product,
  "product_id" | "product_name" | "category" | "listed_sale_price_inr" | "price_usage_note" | "image_url_path"
>;

export function ProductCard<T extends CardProduct>({
  product,
  onSelect,
}: {
  product: T;
  onSelect?: (product: T) => void;
}) {
  const imageUrl = getProductImageUrl(product);
  const [imageUnavailable, setImageUnavailable] = useState(false);

  return (
    <Card className="product-card">
      <div className="product-card__image">
        {imageUrl && !imageUnavailable ? (
          <img
            src={imageUrl}
            alt={product.product_name}
            loading="lazy"
            decoding="async"
            onError={() => setImageUnavailable(true)}
          />
        ) : (
          <span role="img" aria-label={`Image unavailable for ${product.product_name}`}>
            Image unavailable
          </span>
        )}
      </div>
      <div className="product-card__content">
        <p className="eyebrow">{product.category}</p>
        <h3>{product.product_name}</h3>
        <p className="product-card__price">
          Listed retail price · ₹{product.listed_sale_price_inr.toLocaleString("en-IN")}
        </p>
        <p className="product-card__note">{product.price_usage_note}</p>
        {onSelect && (
          <Button variant="secondary" onClick={() => onSelect(product)}>
            View product details
          </Button>
        )}
      </div>
    </Card>
  );
}
