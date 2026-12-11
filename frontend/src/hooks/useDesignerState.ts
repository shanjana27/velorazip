import { useCallback, useEffect, useReducer, useRef } from "react";
import { readRecommendationFlow, writeRecommendationFlow } from "@/services/creationSession";
import type { Product, ProductRecommendation } from "@/types";

export interface DesignerProduct {
  product_id: string;
  product_name: string;
  category: string;
  listed_sale_price_inr: number;
  listed_regular_price_inr: number;
  material_as_listed: string;
  image_filename: string;
  image_url_path: string;
  price_usage_note: string;
  quantity_per_hamper: number;
  // position in the canvas (0–1 normalised, set by arrangement engine or user drag)
  pos_x: number;
  pos_y: number;
  // z-index layer
  layer: number;
  manual_position?: boolean;
}

export interface DesignerState {
  products: DesignerProduct[];
  recipientCount: number;
  budgetPerPerson: number;
}

export const designerStateStorageKey = "velora-designer-state";

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

// ── Arrangement engine ────────────────────────────────────────────────────────
// Safe area spans the full visible box interior (back wall + floor).
// Y range 0.14–0.74 lets products sit on the floor without clipping the front lip.
const CANVAS_SAFE_X = { min: 0.10, max: 0.90 };
const CANVAS_SAFE_Y = { min: 0.14, max: 0.74 };

function layerForY(posY: number) {
  const depth = clamp(
    (posY - CANVAS_SAFE_Y.min) / (CANVAS_SAFE_Y.max - CANVAS_SAFE_Y.min),
    0,
    1
  );
  return 1 + Math.round(depth * 3);
}

function layoutMetrics(productCount: number) {
  const count = Math.max(1, productCount);
  const columns = count <= 2 ? 2 : count <= 4 ? 2 : count <= 12 ? 4 : count <= 20 ? 5 : 6;
  const rows = Math.ceil(count / columns);
  const canvasAspectRatio = count <= 8 ? 4 / 3 : count <= 12 ? 1 : count <= 20 ? 2 / 3 : 1 / 2;
  const productSize = Math.min(
    0.18,
    ((CANVAS_SAFE_X.max - CANVAS_SAFE_X.min) / columns) * 0.8,
    ((CANVAS_SAFE_Y.max - CANVAS_SAFE_Y.min) / (canvasAspectRatio * rows)) * 0.8
  );
  return { columns, rows, canvasAspectRatio, productSize };
}

export function getDesignerCanvasAspectRatio(productCount: number) {
  return layoutMetrics(productCount).canvasAspectRatio;
}

export function getDesignerProductSize(productCount: number) {
  return layoutMetrics(productCount).productSize;
}

export function getDesignerProductBounds(productCount: number) {
  const { productSize, canvasAspectRatio } = layoutMetrics(productCount);
  const halfWidth = productSize / 2;
  const halfHeight = (productSize * canvasAspectRatio) / 2;
  return {
    minX: CANVAS_SAFE_X.min + halfWidth,
    maxX: CANVAS_SAFE_X.max - halfWidth,
    minY: CANVAS_SAFE_Y.min + halfHeight,
    maxY: CANVAS_SAFE_Y.max - halfHeight,
  };
}

function r4(v: number) { return Math.round(v * 10000) / 10000; }

// Staggered grid: products in the back row sit higher (smaller Y) and
// products in the front row sit lower (larger Y), creating natural depth.
// Odd columns in each row are nudged up slightly for a non-rigid look.
function gridSlot(index: number, productCount: number) {
  const { columns, rows } = layoutMetrics(productCount);
  const row = Math.floor(index / columns);
  const col = index % columns;
  const rowCount = Math.min(columns, productCount - row * columns);

  const xRange = CANVAS_SAFE_X.max - CANVAS_SAFE_X.min;
  const yRange = CANVAS_SAFE_Y.max - CANVAS_SAFE_Y.min;
  const colStep = xRange / columns;
  const rowStep = yRange / rows;

  // Centre the partial last row
  const xOffset = (columns - rowCount) * colStep * 0.5;
  const baseX = CANVAS_SAFE_X.min + xOffset + (col + 0.5) * colStep;

  // Back rows (low row index) sit higher in the box (lower Y value)
  // Front rows (high row index) sit lower (higher Y value)
  const baseY = CANVAS_SAFE_Y.min + (row + 0.5) * rowStep;

  // Slight X spread variation per row to avoid perfect columns
  const xSpread = ((col % 3) - 1) * colStep * 0.04;
  const stagger = (row + col) % 2 === 0 ? -rowStep * 0.06 : rowStep * 0.06;
  const y = r4(clamp(baseY + stagger, CANVAS_SAFE_Y.min, CANVAS_SAFE_Y.max));

  return {
    x: r4(clamp(baseX + xSpread, CANVAS_SAFE_X.min + 0.04, CANVAS_SAFE_X.max - 0.04)),
    y,
    layer: layerForY(y),
  };
}

function gridCandidates(productCount: number) {
  const { columns, rows } = layoutMetrics(productCount);
  const bounds = getDesignerProductBounds(productCount);
  const candidateColumns = columns * 4;
  const candidateRows = rows * 4;
  return Array.from({ length: (candidateColumns + 1) * (candidateRows + 1) }, (_, index) => {
    const row = Math.floor(index / (candidateColumns + 1));
    const column = index % (candidateColumns + 1);
    const y = bounds.minY + (row * (bounds.maxY - bounds.minY)) / candidateRows;
    return {
      x: bounds.minX + (column * (bounds.maxX - bounds.minX)) / candidateColumns,
      y,
      layer: layerForY(y),
    };
  });
}

function positionsOverlap(
  left: { x: number; y: number },
  right: { x: number; y: number },
  productCount: number
) {
  const { productSize, canvasAspectRatio } = layoutMetrics(productCount);
  return (
    Math.abs(left.x - right.x) < productSize &&
    Math.abs(left.y - right.y) < productSize * canvasAspectRatio
  );
}

function arrangeProducts(products: DesignerProduct[], preserveManual: boolean): DesignerProduct[] {
  if (products.length === 0) return [];
  const candidateSlots = gridCandidates(products.length);
  const occupied = preserveManual
    ? products.filter((product) => product.manual_position).map((product) => ({ x: product.pos_x, y: product.pos_y }))
    : [];
  const arranged: DesignerProduct[] = [];

  products.forEach((product, index) => {
    if (preserveManual && product.manual_position) {
      arranged.push({ ...product, layer: layerForY(product.pos_y) });
      return;
    }

    const preferred = gridSlot(index, products.length);
    const { canvasAspectRatio } = layoutMetrics(products.length);
    const preferredIsClear = !occupied.some((position) =>
      positionsOverlap(preferred, position, products.length)
    );
    const slot = preferredIsClear
      ? preferred
      : candidateSlots
        .filter((candidate) =>
          !occupied.some((position) => positionsOverlap(candidate, position, products.length))
        )
        .sort((left, right) => {
          const leftDistance = (left.x - preferred.x) ** 2 +
            ((left.y - preferred.y) * canvasAspectRatio) ** 2;
          const rightDistance = (right.x - preferred.x) ** 2 +
            ((right.y - preferred.y) * canvasAspectRatio) ** 2;
          return leftDistance - rightDistance;
        })[0] ?? preferred;
    occupied.push({ x: slot.x, y: slot.y });
    arranged.push({
      ...product,
      pos_x: slot.x,
      pos_y: slot.y,
      layer: slot.layer,
      manual_position: false,
    });
  });
  return arranged;
}

// Assign a fresh slot to a single new product (used on ADD).
export function assignSlot(product: DesignerProduct, index: number): DesignerProduct {
  const slot = gridSlot(index, index + 1);
  return { ...product, pos_x: slot.x, pos_y: slot.y, layer: slot.layer, manual_position: false };
}

// Full rearrange: reset positions and fit the current product count to the canvas.
export function autoArrange(products: DesignerProduct[]): DesignerProduct[] {
  return arrangeProducts(products.map((product) => ({ ...product, manual_position: false })), false);
}

function fromRecommendation(p: ProductRecommendation, index: number, productCount: number): DesignerProduct {
  const slot = gridSlot(index, productCount);
  return {
    product_id: p.product_id,
    product_name: p.product_name,
    category: p.category,
    listed_sale_price_inr: p.listed_sale_price_inr,
    listed_regular_price_inr: p.listed_regular_price_inr,
    material_as_listed: p.material_as_listed,
    image_filename: p.image_filename,
    image_url_path: p.image_url_path,
    price_usage_note: p.price_usage_note,
    quantity_per_hamper: 1,
    pos_x: slot.x,
    pos_y: slot.y,
    layer: slot.layer,
    manual_position: false,
  };
}

export function fromCatalogueProduct(p: Product, index: number): DesignerProduct {
  const slot = gridSlot(index, index + 1);
  return {
    product_id: p.product_id,
    product_name: p.product_name,
    category: p.category,
    listed_sale_price_inr: p.listed_sale_price_inr,
    listed_regular_price_inr: p.listed_regular_price_inr,
    material_as_listed: p.material_as_listed,
    image_filename: p.image_filename ?? "",
    image_url_path: p.image_url_path ?? "",
    price_usage_note: p.price_usage_note,
    quantity_per_hamper: 1,
    pos_x: slot.x,
    pos_y: slot.y,
    layer: slot.layer,
    manual_position: false,
  };
}

// ── Reducer ───────────────────────────────────────────────────────────────────
type Action =
  | { type: "ADD"; product: DesignerProduct }
  | { type: "REMOVE"; product_id: string }
  | { type: "SET_QTY"; product_id: string; qty: number }
  | { type: "MOVE"; product_id: string; pos_x: number; pos_y: number }
  | { type: "REARRANGE" }
  | { type: "REPLACE"; old_id: string; product: DesignerProduct }
  | { type: "LOAD"; state: DesignerState };

function reducer(state: DesignerState, action: Action): DesignerState {
  switch (action.type) {
    case "ADD": {
      if (state.products.some((p) => p.product_id === action.product.product_id)) {
        // Already present — increment quantity instead
        return {
          ...state,
          products: state.products.map((p) =>
            p.product_id === action.product.product_id
              ? { ...p, quantity_per_hamper: p.quantity_per_hamper + 1 }
              : p
          ),
        };
      }
      return {
        ...state,
        products: arrangeProducts(
          [...state.products, { ...action.product, manual_position: false }],
          true
        ),
      };
    }
    case "REMOVE":
      return {
        ...state,
        products: arrangeProducts(
          state.products.filter((p) => p.product_id !== action.product_id),
          true
        ),
      };
    case "SET_QTY":
      return {
        ...state,
        products: state.products.map((p) =>
          p.product_id === action.product_id
            ? { ...p, quantity_per_hamper: Math.max(1, action.qty) }
            : p
        ),
      };
    case "MOVE":
      return {
        ...state,
        products: state.products.map((p) =>
          p.product_id === action.product_id
            ? {
                ...p,
                pos_x: action.pos_x,
                pos_y: action.pos_y,
                layer: layerForY(action.pos_y),
                manual_position: true,
              }
            : p
        ),
      };
    case "REARRANGE":
      return { ...state, products: autoArrange(state.products) };
    case "REPLACE": {
      const idx = state.products.findIndex((p) => p.product_id === action.old_id);
      if (idx === -1) return state;
      const updated = [...state.products];
      updated[idx] = {
        ...action.product,
        pos_x: updated[idx].pos_x,
        pos_y: updated[idx].pos_y,
        layer: updated[idx].layer,
        manual_position: updated[idx].manual_position,
      };
      return { ...state, products: updated };
    }
    case "LOAD":
      return action.state;
    default:
      return state;
  }
}

// ── Hook ──────────────────────────────────────────────────────────────────────
const MAX_HISTORY = 30;

function loadPersistedState(): DesignerState | null {
  try {
    const raw = sessionStorage.getItem(designerStateStorageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DesignerState;
    if (!Array.isArray(parsed.products)) return null;
    const products = parsed.products.map((product) => ({
      ...product,
      manual_position: product.manual_position ?? true,
    }));
    return {
      ...parsed,
      products: arrangeProducts(products, true),
    };
  } catch {
    return null;
  }
}

function buildInitialState(): DesignerState {
  const persisted = loadPersistedState();
  if (persisted) return persisted;

  const flow = readRecommendationFlow();
  const selected = flow?.selectedHamper;
  if (!selected) {
    return { products: [], recipientCount: 1, budgetPerPerson: 0 };
  }

  const products = selected.option.selected_products.map((p, i) =>
    fromRecommendation(p, i, selected.option.selected_products.length)
  );
  return {
    products: arrangeProducts(products, false),
    recipientCount: flow?.request.recipient_count ?? 1,
    budgetPerPerson: flow?.request.budget_per_person_inr ?? 0,
  };
}

export function useDesignerState() {
  const initial = buildInitialState();
  const [current, dispatch] = useReducer(reducer, initial);

  // History for undo/redo
  const past = useRef<DesignerState[]>([]);
  const future = useRef<DesignerState[]>([]);
  const skipHistory = useRef(false);

  const dispatchWithHistory = useCallback((action: Action) => {
    if (!skipHistory.current) {
      past.current = [...past.current.slice(-MAX_HISTORY + 1), current];
      future.current = [];
    }
    dispatch(action);
  }, [current]);

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    const prev = past.current[past.current.length - 1];
    past.current = past.current.slice(0, -1);
    future.current = [current, ...future.current.slice(0, MAX_HISTORY - 1)];
    skipHistory.current = true;
    dispatch({ type: "LOAD", state: prev });
    skipHistory.current = false;
  }, [current]);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    const next = future.current[0];
    future.current = future.current.slice(1);
    past.current = [...past.current.slice(-MAX_HISTORY + 1), current];
    skipHistory.current = true;
    dispatch({ type: "LOAD", state: next });
    skipHistory.current = false;
  }, [current]);

  const resetArrangement = useCallback(() => {
    dispatchWithHistory({ type: "REARRANGE" });
  }, [dispatchWithHistory]);

  const addProduct = useCallback((product: DesignerProduct) => {
    dispatchWithHistory({ type: "ADD", product });
  }, [dispatchWithHistory]);

  const removeProduct = useCallback((product_id: string) => {
    dispatchWithHistory({ type: "REMOVE", product_id });
  }, [dispatchWithHistory]);

  const setQuantity = useCallback((product_id: string, qty: number) => {
    dispatchWithHistory({ type: "SET_QTY", product_id, qty });
  }, [dispatchWithHistory]);

  const moveProduct = useCallback((product_id: string, pos_x: number, pos_y: number) => {
    // Move doesn't push to history on every pixel — caller should debounce
    dispatch({ type: "MOVE", product_id, pos_x, pos_y });
  }, []);

  const replaceProduct = useCallback((old_id: string, product: DesignerProduct) => {
    dispatchWithHistory({ type: "REPLACE", old_id, product });
  }, [dispatchWithHistory]);

  // Persist on every state change
  useEffect(() => {
    try {
      sessionStorage.setItem(designerStateStorageKey, JSON.stringify(current));
    } catch {
      // storage full — ignore
    }
    // Also sync back into the recommendation flow so the session stays coherent
    const flow = readRecommendationFlow();
    if (flow?.selectedHamper) {
      writeRecommendationFlow({
        ...flow,
        selectedHamper: {
          ...flow.selectedHamper,
          productQuantities: current.products.map((p) => ({
            product_id: p.product_id,
            quantity_per_hamper: p.quantity_per_hamper,
            total_quantity: p.quantity_per_hamper * current.recipientCount,
          })),
        },
      });
    }
  }, [current]);

  // Derived budget values
  const productSubtotal = current.products.reduce(
    (sum, p) => sum + p.listed_sale_price_inr * p.quantity_per_hamper,
    0
  );
  const totalOrderCost = productSubtotal * current.recipientCount;
  const budgetRemaining = current.budgetPerPerson - productSubtotal;
  const isOverBudget = budgetRemaining < 0;

  return {
    state: current,
    productSubtotal,
    totalOrderCost,
    budgetRemaining,
    isOverBudget,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    addProduct,
    removeProduct,
    setQuantity,
    moveProduct,
    replaceProduct,
    resetArrangement,
    undo,
    redo,
  };
}
