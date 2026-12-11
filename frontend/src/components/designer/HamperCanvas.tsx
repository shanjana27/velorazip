import { useCallback, useRef, useState } from "react";
import { getProductImageUrls } from "@/services/catalogueImages";
import {
  getDesignerCanvasAspectRatio,
  getDesignerProductBounds,
  getDesignerProductSize,
  type DesignerProduct,
} from "@/hooks/useDesignerState";
import type { PersonalisationConfig } from "@/types";

interface HamperCanvasProps {
  products: DesignerProduct[];
  onMove: (product_id: string, pos_x: number, pos_y: number) => void;
  onRemove: (product_id: string) => void;
  onDrop?: (product_id: string) => void;
  personalisation?: PersonalisationConfig;
  readOnly?: boolean;
}

interface DragState {
  product_id: string;
  startMouseX: number;
  startMouseY: number;
  startPosX: number;
  startPosY: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

// Shadow scale and opacity based on Y depth (lower = closer = stronger shadow)
function shadowProps(posY: number, productSize: number) {
  const depth = clamp((posY - 0.12) / 0.62, 0, 1);
  const opacity = 0.20 + depth * 0.25;
  const scaleX = productSize * (0.60 + depth * 0.20);
  const scaleY = scaleX * 0.22;
  return { opacity, scaleX, scaleY };
}

export function HamperCanvas({ products, onMove, onRemove, onDrop, personalisation, readOnly = false }: HamperCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<DragState | null>(null);
  const [dragOver, setDragOver] = useState(false);
  // Track which products have failed their cutout PNG (fall back to JPEG)
  const [cutoutErrors, setCutoutErrors] = useState<Set<string>>(new Set());
  // Track which products have failed even the JPEG fallback
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  const getCanvasRect = () => canvasRef.current?.getBoundingClientRect() ?? null;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, product: DesignerProduct) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      setDragging({
        product_id: product.product_id,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        startPosX: product.pos_x,
        startPosY: product.pos_y,
      });
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragging) return;
      const rect = getCanvasRect();
      if (!rect) return;
      const dx = (e.clientX - dragging.startMouseX) / rect.width;
      const dy = (e.clientY - dragging.startMouseY) / rect.height;
      const bounds = getDesignerProductBounds(products.length);
      const nx = clamp(dragging.startPosX + dx, bounds.minX, bounds.maxX);
      const ny = clamp(dragging.startPosY + dy, bounds.minY, bounds.maxY);
      onMove(dragging.product_id, nx, ny);
    },
    [dragging, onMove, products.length]
  );

  const handlePointerUp = useCallback(() => setDragging(null), []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragOver(false), []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const productId = e.dataTransfer.getData("text/plain");
      if (productId && onDrop) onDrop(productId);
    },
    [onDrop]
  );

  const sorted = [...products].sort((a, b) => a.layer - b.layer);
  const productSize = getDesignerProductSize(products.length);

  return (
    <div
      ref={canvasRef}
      className={`hamper-canvas${dragOver ? " hamper-canvas--drag-over" : ""}`}
      style={{ aspectRatio: getDesignerCanvasAspectRatio(products.length) }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="Hamper composition canvas"
      role="region"
    >
      {/* Gift box structure */}
      <div className="hamper-box" aria-hidden="true">
        <div className="hamper-box__rim" />
        <div className="hamper-box__back-wall" />
        <div className="hamper-box__left-wall" />
        <div className="hamper-box__right-wall" />
        <div className="hamper-box__floor" />
        {/* Decorative tissue stays inside the box layer, beneath products. */}
        <div className="hamper-box__tissue">
          <svg className="hamper-tissue__art" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <defs>
              <linearGradient id="hamper-tissue-paper" x1="0" y1="0" x2="0.8" y2="1">
                <stop offset="0" stopColor="#f6eddf" />
                <stop offset="0.55" stopColor="#ecdec7" />
                <stop offset="1" stopColor="#d8c09c" />
              </linearGradient>
              <linearGradient id="hamper-tissue-base" x1="0" y1="0" x2="0.82" y2="1">
                <stop offset="0" stopColor="#e4d1b3" />
                <stop offset="0.38" stopColor="#eee2cf" />
                <stop offset="1" stopColor="#e8d8c0" />
              </linearGradient>
              <linearGradient id="hamper-tissue-floor" x1="0" y1="0" x2="0.6" y2="1">
                <stop offset="0" stopColor="#f4ead9" />
                <stop offset="0.56" stopColor="#eee0ca" />
                <stop offset="1" stopColor="#dcc4a1" />
              </linearGradient>
              <linearGradient id="hamper-tissue-fold" x1="0" y1="0" x2="1" y2="0.9">
                <stop offset="0" stopColor="#fff8eb" stopOpacity="0.66" />
                <stop offset="0.55" stopColor="#e9d7bb" stopOpacity="0.16" />
                <stop offset="1" stopColor="#ae8d65" stopOpacity="0.2" />
              </linearGradient>
              <linearGradient id="hamper-tissue-crease" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#fffaf1" stopOpacity="0.72" />
                <stop offset="1" stopColor="#aa8962" stopOpacity="0.26" />
              </linearGradient>
              <filter id="hamper-tissue-shadow" x="-25%" y="-25%" width="150%" height="160%">
                <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#634a2e" floodOpacity="0.12" />
              </filter>
              <filter id="hamper-filler-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#805663" floodOpacity="0.12" />
              </filter>
            </defs>

            <rect width="1000" height="720" fill="url(#hamper-tissue-base)" />
            <path
              d="M0 250 C93 231 167 255 245 243 C324 230 389 254 467 242 C543 230 615 256 692 239 C773 221 848 251 923 235 C954 229 981 232 1000 239 V720 H0 Z"
              fill="url(#hamper-tissue-floor)"
              filter="url(#hamper-tissue-shadow)"
            />
            <g filter="url(#hamper-tissue-shadow)">
              <g transform="translate(0 40) scale(0.68)">
                <path d="M-12 248 C22 226 28 178 61 151 C85 131 107 151 121 171 C140 151 163 165 171 187 C200 204 205 232 181 249 C151 256 139 279 102 277 C65 291 24 273 -12 286 Z" fill="url(#hamper-tissue-paper)" />
                <path d="M19 300 C43 270 42 233 69 214 C89 198 112 218 124 241 C145 223 165 238 174 262 C156 282 150 309 122 319 C84 328 51 310 19 300 Z" fill="url(#hamper-tissue-paper)" opacity="0.9" />
              </g>
              <g transform="translate(1000 40) scale(-0.68 0.68)">
                <path d="M-12 248 C22 226 28 178 61 151 C85 131 107 151 121 171 C140 151 163 165 171 187 C200 204 205 232 181 249 C151 256 139 279 102 277 C65 291 24 273 -12 286 Z" fill="url(#hamper-tissue-paper)" />
                <path d="M19 300 C43 270 42 233 69 214 C89 198 112 218 124 241 C145 223 165 238 174 262 C156 282 150 309 122 319 C84 328 51 310 19 300 Z" fill="url(#hamper-tissue-paper)" opacity="0.9" />
              </g>
              <g transform="translate(225 118) scale(0.55)">
                <path d="M407 252 C433 230 444 202 468 197 C490 193 500 219 512 231 C532 211 553 221 563 243 C584 261 576 281 550 286 C523 278 505 299 479 291 C451 296 428 278 407 252 Z" fill="url(#hamper-tissue-paper)" opacity="0.75" />
              </g>
              <g transform="translate(0 150) scale(0.52)">
                <path d="M24 511 C47 493 58 469 78 465 C97 461 105 481 119 491 C135 478 154 487 164 506 C150 524 136 544 110 542 C80 554 47 535 24 511 Z" fill="url(#hamper-tissue-paper)" opacity="0.82" />
              </g>
              <g transform="translate(1000 150) scale(-0.52 0.52)">
                <path d="M24 511 C47 493 58 469 78 465 C97 461 105 481 119 491 C135 478 154 487 164 506 C150 524 136 544 110 542 C80 554 47 535 24 511 Z" fill="url(#hamper-tissue-paper)" opacity="0.82" />
              </g>
            </g>

            <g fill="none" strokeLinecap="round">
              <g transform="translate(0 40) scale(0.68)">
                <path d="M16 246 C47 226 49 186 78 163 M44 275 C79 256 80 232 106 207" stroke="url(#hamper-tissue-crease)" strokeWidth="4" />
                <path d="M31 298 C59 285 64 255 85 239" stroke="#b99b71" strokeOpacity="0.34" strokeWidth="3" />
              </g>
              <g transform="translate(1000 40) scale(-0.68 0.68)">
                <path d="M16 246 C47 226 49 186 78 163 M44 275 C79 256 80 232 106 207" stroke="url(#hamper-tissue-crease)" strokeWidth="4" />
                <path d="M31 298 C59 285 64 255 85 239" stroke="#b99b71" strokeOpacity="0.34" strokeWidth="3" />
              </g>
              <g transform="translate(225 118) scale(0.55)">
                <path d="M432 256 C455 242 462 225 479 218" stroke="#b99b71" strokeOpacity="0.34" strokeWidth="3" />
              </g>
              <g transform="translate(0 150) scale(0.52)">
                <path d="M43 508 C69 499 76 482 91 478" stroke="#fffaf0" strokeOpacity="0.78" strokeWidth="3" />
              </g>
              <g transform="translate(1000 150) scale(-0.52 0.52)">
                <path d="M43 508 C69 499 76 482 91 478" stroke="#fffaf0" strokeOpacity="0.78" strokeWidth="3" />
              </g>
            </g>

            <g fill="none" strokeLinecap="round">
              <path d="M24 208 C113 240 158 208 231 242 M71 257 C132 283 177 261 219 288 M778 230 C848 202 906 226 977 192" stroke="url(#hamper-tissue-crease)" strokeWidth="4" />
              <path d="M45 503 C101 477 138 496 184 474 C228 452 264 481 294 516 M36 568 C90 542 128 557 170 535 M704 501 C750 474 790 457 838 479 C883 500 927 470 974 490" stroke="url(#hamper-tissue-crease)" strokeWidth="4" />
              <path d="M286 356 C329 332 368 351 408 329 M462 393 C511 367 552 386 591 359 M651 318 C696 341 734 314 772 333 M359 613 C414 585 453 609 493 588 M541 564 C580 540 619 556 660 533" stroke="#b89b75" strokeOpacity="0.22" strokeWidth="3" />
              <path d="M30 216 C96 246 141 223 203 249 M804 239 C868 210 920 231 971 202 M57 517 C108 492 144 516 186 493 M816 510 C867 482 913 507 961 484" stroke="#fffaf1" strokeOpacity="0.7" strokeWidth="2.5" />
            </g>

            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#hamper-filler-shadow)" opacity="0.64">
              <g>
                <path d="M22 350 C34 337 44 342 40 352 C36 362 27 359 31 351" stroke="#e8bec7" strokeWidth="4" />
                <path d="M55 342 C64 350 57 360 50 367 M68 354 C78 345 89 351 85 360 C81 368 73 365 77 358" stroke="#f3d9de" strokeWidth="3.5" />
                <path d="M28 383 C38 374 48 380 45 389 C42 397 33 394 36 387 M65 386 C75 377 86 382 82 391 C78 399 70 396 74 389" stroke="#dca9b4" strokeWidth="4" />
                <path d="M103 371 C112 360 122 365 118 374 C114 383 106 380 110 372 M136 381 C145 373 154 378 151 386" stroke="#edc5cd" strokeWidth="3.5" />
                <path d="M19 425 C30 415 39 421 35 430 C31 438 23 435 27 427 M53 418 C62 410 72 415 69 424 C66 432 58 429 61 421" stroke="#f3dce0" strokeWidth="3.5" />
                <path d="M89 427 C99 417 109 422 105 431 C101 440 93 436 97 428 M127 420 C137 412 146 417 143 426" stroke="#dfaeb9" strokeWidth="4" />
                <path d="M32 474 C42 463 52 469 48 478 C44 487 36 483 40 475 M70 468 C80 459 90 464 86 473 C82 482 74 478 78 470" stroke="#f2d5da" strokeWidth="3.5" />
                <path d="M110 467 C120 457 130 462 126 471 C122 480 114 476 118 468 M146 480 C155 471 164 476 160 484" stroke="#e5b7c1" strokeWidth="3.5" />
                <path d="M22 517 C33 507 43 513 39 522 C35 531 27 527 31 519 M58 513 C68 504 78 509 74 518 C70 527 62 523 66 515" stroke="#f2d5da" strokeWidth="4" />
                <path d="M95 525 C105 515 115 520 111 529 C107 538 99 534 103 526 M137 518 C147 510 156 515 152 524" stroke="#e8bec7" strokeWidth="3.5" />
                <path d="M31 565 C41 554 51 560 47 569 C43 578 35 574 39 566 M72 570 C82 560 92 565 88 574 C84 583 76 579 80 571" stroke="#edc5cd" strokeWidth="4" />
                <path d="M113 557 C123 547 133 552 129 561 C125 570 117 566 121 558 M145 572 C154 564 163 569 159 577" stroke="#f3d9de" strokeWidth="3.5" />
                <path d="M22 617 C33 607 43 613 39 622 C35 631 27 627 31 619 M59 611 C69 602 79 607 75 616 C71 625 63 621 67 613" stroke="#dca9b4" strokeWidth="4" />
                <path d="M96 622 C106 612 116 617 112 626 C108 635 100 631 104 623 M137 612 C147 604 156 609 152 618" stroke="#f3dce0" strokeWidth="3.5" />
              </g>
              <g transform="translate(1000 0) scale(-1 1)">
                <path d="M22 350 C34 337 44 342 40 352 C36 362 27 359 31 351" stroke="#e8bec7" strokeWidth="4" />
                <path d="M55 342 C64 350 57 360 50 367 M68 354 C78 345 89 351 85 360 C81 368 73 365 77 358" stroke="#f3d9de" strokeWidth="3.5" />
                <path d="M28 383 C38 374 48 380 45 389 C42 397 33 394 36 387 M65 386 C75 377 86 382 82 391 C78 399 70 396 74 389" stroke="#dca9b4" strokeWidth="4" />
                <path d="M103 371 C112 360 122 365 118 374 C114 383 106 380 110 372 M136 381 C145 373 154 378 151 386" stroke="#edc5cd" strokeWidth="3.5" />
                <path d="M19 425 C30 415 39 421 35 430 C31 438 23 435 27 427 M53 418 C62 410 72 415 69 424 C66 432 58 429 61 421" stroke="#f3dce0" strokeWidth="3.5" />
                <path d="M89 427 C99 417 109 422 105 431 C101 440 93 436 97 428 M127 420 C137 412 146 417 143 426" stroke="#dfaeb9" strokeWidth="4" />
                <path d="M32 474 C42 463 52 469 48 478 C44 487 36 483 40 475 M70 468 C80 459 90 464 86 473 C82 482 74 478 78 470" stroke="#f2d5da" strokeWidth="3.5" />
                <path d="M110 467 C120 457 130 462 126 471 C122 480 114 476 118 468 M146 480 C155 471 164 476 160 484" stroke="#e5b7c1" strokeWidth="3.5" />
                <path d="M22 517 C33 507 43 513 39 522 C35 531 27 527 31 519 M58 513 C68 504 78 509 74 518 C70 527 62 523 66 515" stroke="#f2d5da" strokeWidth="4" />
                <path d="M95 525 C105 515 115 520 111 529 C107 538 99 534 103 526 M137 518 C147 510 156 515 152 524" stroke="#e8bec7" strokeWidth="3.5" />
                <path d="M31 565 C41 554 51 560 47 569 C43 578 35 574 39 566 M72 570 C82 560 92 565 88 574 C84 583 76 579 80 571" stroke="#edc5cd" strokeWidth="4" />
                <path d="M113 557 C123 547 133 552 129 561 C125 570 117 566 121 558 M145 572 C154 564 163 569 159 577" stroke="#f3d9de" strokeWidth="3.5" />
                <path d="M22 617 C33 607 43 613 39 622 C35 631 27 627 31 619 M59 611 C69 602 79 607 75 616 C71 625 63 621 67 613" stroke="#dca9b4" strokeWidth="4" />
                <path d="M96 622 C106 612 116 617 112 626 C108 635 100 631 104 623 M137 612 C147 604 156 609 152 618" stroke="#f3dce0" strokeWidth="3.5" />
              </g>
              <path d="M330 465 C340 454 350 460 346 469 C342 478 334 474 338 466 M358 474 C367 464 377 470 373 479" stroke="#e8bec7" strokeWidth="3.5" />
              <path d="M415 527 C425 516 435 522 431 531 C427 540 419 536 423 528 M445 539 C454 529 464 534 460 543" stroke="#f3d9de" strokeWidth="3.5" />
              <path d="M569 463 C579 452 589 458 585 467 C581 476 573 472 577 464 M599 476 C608 466 618 471 614 480" stroke="#dca9b4" strokeWidth="3.5" />
              <path d="M650 534 C660 523 670 529 666 538 C662 547 654 543 658 535 M681 545 C690 535 700 540 696 549" stroke="#edc5cd" strokeWidth="3.5" />
              <path d="M485 603 C495 592 505 598 501 607 C497 616 489 612 493 604" stroke="#f2d5da" strokeWidth="3.5" />
            </g>
          </svg>
        </div>
        <div className="hamper-box__foreground-filler" aria-hidden="true">
          <svg className="hamper-tissue__art" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" opacity="0.68">
              <path d="M18 671 C28 655 42 660 38 672 C34 683 24 679 29 670 M45 695 C55 682 68 687 65 698 C62 707 53 704 57 696" stroke="#e8bec7" />
              <path d="M982 671 C972 655 958 660 962 672 C966 683 976 679 971 670 M955 695 C945 682 932 687 935 698 C938 707 947 704 943 696" stroke="#f3d9de" />
            </g>
          </svg>
        </div>
        <div className="hamper-box__front-lip" />
      </div>
      {personalisation && (personalisation.company_name || personalisation.company_logo_data_url) && (
        <div className="hamper-brand-plaque" aria-label="Company branding">
          {personalisation.company_logo_data_url && (
            <img src={personalisation.company_logo_data_url} alt="" />
          )}
          {personalisation.company_name && <span>{personalisation.company_name}</span>}
        </div>
      )}
      {personalisation?.ribbon_enabled && (
        <div
          className={`hamper-ribbon hamper-ribbon--${personalisation.ribbon_colour} hamper-ribbon--${personalisation.ribbon_style}`}
          aria-label={`${personalisation.ribbon_colour} ${personalisation.ribbon_style} ribbon`}
        >
          <span />
          <span />
        </div>
      )}

      {/* Fine filler curls peek from beneath each item without covering its image. */}
      {sorted.map((product) => (
        <div
          key={`filler-${product.product_id}`}
          className="hamper-product__filler"
          style={{
            left: `${product.pos_x * 100}%`,
            top: `${(product.pos_y + productSize * 0.43) * 100}%`,
            width: `${productSize * 0.72 * 100}%`,
            height: `${productSize * 0.2 * 100}%`,
            zIndex: product.layer + 2,
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 44" preserveAspectRatio="none">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
              <path d="M8 27 C15 15 27 17 29 27 C31 35 21 38 18 31 C16 26 23 23 27 28" stroke="#e8bec7" />
              <path d="M42 34 C48 24 59 23 63 31 C67 39 56 41 54 34 C53 29 60 27 64 31" stroke="#f3d9de" />
              <path d="M77 29 C83 18 95 18 98 27 C101 35 91 39 87 32 C85 27 92 24 97 28" stroke="#dca9b4" />
            </g>
          </svg>
        </div>
      ))}

      {/* Floor shadow ellipses — z-index 2, below products (z-index 3+) */}
      {sorted.map((product) => {
        const { opacity, scaleX, scaleY } = shadowProps(product.pos_y, productSize);
        const isDraggingThis = dragging?.product_id === product.product_id;
        return (
          <div
            key={`shadow-${product.product_id}`}
            className="hamper-product__shadow"
            style={{
              left: `${product.pos_x * 100}%`,
              top: `${product.pos_y * 100}%`,
              width: `${scaleX * 100}%`,
              height: `${scaleY * 100}%`,
              opacity: isDraggingThis ? opacity * 0.35 : opacity,
              zIndex: product.layer + 2,
            }}
            aria-hidden="true"
          />
        );
      })}

      {/* Products — z-index 3+ */}
      {sorted.map((product) => {
        const { cutout, original } = getProductImageUrls(product);
        const hasCutoutError = cutoutErrors.has(product.product_id);
        const hasImageError = imageErrors.has(product.product_id);
        const isDraggingThis = dragging?.product_id === product.product_id;

        // Decide which URL to use
        const useCutout = cutout && !hasCutoutError;
        const useOriginal = original && !hasImageError;
        const showFallback = hasImageError || (!cutout && !original);

        return (
          <div
            key={product.product_id}
            className={`hamper-product${isDraggingThis ? " hamper-product--dragging" : ""}${useCutout ? " hamper-product--cutout" : ""}`}
            style={{
              left: `${product.pos_x * 100}%`,
              top: `${product.pos_y * 100}%`,
              width: `${productSize * 100}%`,
              zIndex: product.layer + 3 + (isDraggingThis ? 20 : 0),
            }}
            onPointerDown={readOnly ? undefined : (e) => handlePointerDown(e, product)}
            title={product.product_name}
          >
            {!showFallback && (
              <img
                src={useCutout ? cutout! : original!}
                alt={product.product_name}
                draggable={false}
                onError={() => {
                  if (useCutout) {
                    // Cutout failed — try original JPEG
                    setCutoutErrors((prev) => new Set(prev).add(product.product_id));
                  } else {
                    // Original also failed — show text fallback
                    setImageErrors((prev) => new Set(prev).add(product.product_id));
                  }
                }}
              />
            )}
            {showFallback && (
              <div className="hamper-product__fallback">
                <span>{product.product_name.slice(0, 2).toUpperCase()}</span>
              </div>
            )}
            {!readOnly && (
              <button
                className="hamper-product__remove"
                type="button"
                aria-label={`Remove ${product.product_name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(product.product_id);
                }}
              >
                ×
              </button>
            )}
            {product.quantity_per_hamper > 1 && (
              <span className="hamper-product__qty">{product.quantity_per_hamper}</span>
            )}
          </div>
        );
      })}

      {products.length === 0 && (
        <div className="hamper-canvas__empty">
          <p>Drag products here or add them from the library</p>
        </div>
      )}
    </div>
  );
}
