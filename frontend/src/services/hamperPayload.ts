import type { HamperConfig, PersonalisationConfig } from "@/types";
import type { DesignerState } from "@/hooks/useDesignerState";
import { readRecommendationFlow } from "@/services/creationSession";

export function createHamperPayload(
  name: string,
  state: DesignerState,
  personalisation: PersonalisationConfig
): HamperConfig {
  const flow = readRecommendationFlow();
  return {
    name: name.trim() || "Untitled hamper",
    occasion: flow?.request.occasion ?? "Corporate gifting",
    recipient_type: flow?.request.recipient_type ?? "Recipients",
    recipient_count: state.recipientCount,
    budget_per_person_inr: Math.max(1, state.budgetPerPerson),
    sustainability_priority: flow?.request.sustainability_priority ?? 3,
    preferred_categories: flow?.request.preferred_categories ?? [],
    preferred_materials: flow?.request.preferred_materials ?? [],
    selected_products: state.products.map((product) => product.product_id),
    product_quantities: state.products.map((product) => ({
      product_id: product.product_id,
      quantity_per_hamper: product.quantity_per_hamper,
    })),
    product_positions: state.products.map((product) => ({
      product_id: product.product_id,
      pos_x: product.pos_x,
      pos_y: product.pos_y,
      layer: product.layer,
      manual_position: product.manual_position,
    })),
    personalisation,
    ribbon_colour: personalisation.ribbon_enabled ? personalisation.ribbon_colour : undefined,
    gift_card_message: personalisation.gift_card_message,
    status: "draft",
  };
}

