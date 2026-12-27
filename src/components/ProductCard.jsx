import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChevronLeft, ChevronRight, Heart, ImageOff, ShoppingBag, Star } from 'lucide-react';
import ProductModal from './ProductModal';
import { useLanguage } from '../i18n/LanguageContext';
import { getProductImages } from '../utils/productImages';
import { Badge } from './ui/Primitives';
import { cn } from '../utils/cn';

const ProductCard = ({ product, onAddToCart, onToggleFavourite, isFavourite }) => {
  const [showModal, setShowModal] = useState(false);
  const { t, language } = useLanguage();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [failedImageUrls, setFailedImageUrls] = useState([]);
  const cardRef = useRef(null);
  const heartBtnRef = useRef(null);
  const cartBtnRef = useRef(null);

  const { contextSafe } = useGSAP({ scope: cardRef });

  const images = getProductImages(product);
  const visibleImages = images.filter((image) => !failedImageUrls.includes(image.url));
  const safeImageIndex = visibleImages.length > 0 ? currentImageIndex % visibleImages.length : 0;
  const currentImage = visibleImages[safeImageIndex];

  const productName =
    product[`name${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] || product.name;
  const productDescription =
    product[`description${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] ||
    product.description;

  const handleImageError = (url) => {
    setFailedImageUrls((prev) => (prev.includes(url) ? prev : [...prev, url]));
  };

  // Tactile GSAP micro-feedback on favourite / cart tap
  const handleFavouriteClick = contextSafe(() => {
    if (heartBtnRef.current) {
      gsap.fromTo(
        heartBtnRef.current,
        { scale: 0.85 },
        { scale: 1, duration: 0.38, ease: 'back.out(2.4)', clearProps: 'transform' }
      );
    }
    onToggleFavourite?.(product.id);
  });

  const handleCartClick = contextSafe(() => {
    if (cartBtnRef.current) {
      gsap.fromTo(
        cartBtnRef.current,
        { scale: 0.95 },
        { scale: 1, duration: 0.28, ease: 'power2.out', clearProps: 'transform' }
      );
    }
    onAddToCart?.(product.id);
  });

  return (
    <>
      <article
        ref={cardRef}
        className="tonal-card group relative flex h-full flex-col overflow-hidden rounded-2xl"
      >
        {/* Status Badges */}
        {(product.featured || product.bestSeller) && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col items-start gap-1.5">
            {product.bestSeller && (
              <Badge variant="primary" className="shadow-sm">
                {t.home.bestSellers.replace('🔥 ', '')}
              </Badge>
            )}
            {product.featured && (
              <Badge variant="gold" className="shadow-sm">
                {t.catalog.recommended}
              </Badge>
            )}
          </div>
        )}

        {/* Quick Favourite Button (Top Right, 44px touch area on mobile) */}
        <button
          ref={heartBtnRef}
          type="button"
          onClick={handleFavouriteClick}
          className={cn(
            'absolute right-2.5 top-2.5 z-10 flex size-9 items-center justify-center rounded-full border shadow-sm transition-colors duration-200 sm:size-10',
            isFavourite
              ? 'border-primary bg-primary text-white shadow-sm'
              : 'border-outline-variant bg-surface-lowest/95 text-ink-muted hover:border-primary/40 hover:text-primary'
          )}
          aria-label={isFavourite ? t.product.inFavorites : t.product.addToFavorites}
        >
          <Heart className={cn('size-4 sm:size-[18px]', isFavourite && 'fill-current')} />
        </button>

        {/* Studio Product Image Container (Pure white so studio cutouts blend seamlessly) */}
        <div
          onClick={() => setShowModal(true)}
          className="relative flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden border-b border-outline-variant/60 bg-white"
        >
          {visibleImages.length > 0 ? (
            <>
              <img
                src={currentImage?.url}
                alt={productName}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain p-2 transition-transform duration-500 ease-m3-emphasized group-hover:scale-105"
                onError={() => handleImageError(currentImage?.url)}
              />

              {visibleImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex((prev) =>
                        prev === 0 ? visibleImages.length - 1 : prev - 1
                      );
                    }}
                    className="absolute left-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-surface-lowest/95 text-ink opacity-0 shadow-tonal-sm transition-opacity duration-200 hover:bg-primary hover:text-white group-hover:opacity-100"
                    aria-label="Oldingi rasm"
                  >
                    <ChevronLeft className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex((prev) =>
                        prev === visibleImages.length - 1 ? 0 : prev + 1
                      );
                    }}
                    className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-surface-lowest/95 text-ink opacity-0 shadow-tonal-sm transition-opacity duration-200 hover:bg-primary hover:text-white group-hover:opacity-100"
                    aria-label="Keyingi rasm"
                  >
                    <ChevronRight className="size-4" />
                  </button>

                  <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-obsidian/70 px-2 py-1">
                    {visibleImages.map((_, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCurrentImageIndex(index);
                        }}
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          index === safeImageIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/55'
                        )}
                        aria-label={`Rasm ${index + 1}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 text-ink-muted">
              <ImageOff className="size-8 stroke-[1.5]" />
              <span className="text-xs font-medium">{t.admin.image} {t.common.no}</span>
            </div>
          )}
        </div>

        {/* Product Details */}
        <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            {product.brand ? (
              <span className="truncate text-[11px] font-semibold text-ink-muted sm:text-xs">
                {product.brand}
              </span>
            ) : (
              <span />
            )}

            {product.reviewCount > 0 && (
              <span className="inline-flex flex-shrink-0 items-center gap-1 font-mono text-xs font-semibold text-ink tabular-nums">
                <Star className="size-3.5 fill-gold text-gold" />
                {product.rating.toFixed(1)}
              </span>
            )}
          </div>

          <h3
            onClick={() => setShowModal(true)}
            className="line-clamp-2 min-h-[2.5rem] cursor-pointer text-sm font-bold leading-snug text-ink transition-colors hover:text-primary sm:min-h-[2.75rem] sm:text-[15px]"
          >
            {productName}
          </h3>

          {productDescription && (
            <p className="line-clamp-2 text-xs leading-5 text-ink-muted">
              {productDescription}
            </p>
          )}

          {!product.inStock && (
            <p className="text-xs font-semibold text-primary">
              {t.product.outOfStock}
            </p>
          )}

          <div className="mt-auto pt-2">
            <button
              ref={cartBtnRef}
              type="button"
              onClick={handleCartClick}
              disabled={product.inStock === false}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-obsidian px-3.5 py-2 text-xs font-semibold text-white transition-all duration-200 ease-m3-emphasized hover:bg-primary active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-ink-muted sm:min-h-11 sm:text-sm"
            >
              <ShoppingBag className="size-4 flex-shrink-0" />
              <span className="truncate">{t.product.addToCart}</span>
            </button>
          </div>
        </div>
      </article>

      {showModal && (
        <ProductModal
          product={product}
          onClose={() => setShowModal(false)}
          onAddToCart={onAddToCart}
          onToggleFavourite={onToggleFavourite}
          isFavourite={isFavourite}
        />
      )}
    </>
  );
};

export default ProductCard;
