import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import SEO from './SEO';
import ProductCard from './ProductCard';
import { useLanguage } from '../i18n/LanguageContext';
import { Button, EmptyState, ProductCardSkeleton } from './ui/Primitives';
import { cn } from '../utils/cn';

const Catalog = ({
  products,
  categories,
  loading = false,
  onAddToCart,
  onToggleFavourite,
  favourites,
}) => {
  const { t, language } = useLanguage();
  const [searchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFeatured, setShowFeatured] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const [randomizedProducts, setRandomizedProducts] = useState([]);

  useEffect(() => {
    setVisibleCount(12);
  }, [selectedCategory, searchQuery, showFeatured]);

  useEffect(() => {
    if (products && products.length > 0) {
      const shuffled = [...products].sort(() => Math.random() - 0.5);
      setRandomizedProducts(shuffled);
    }
  }, [products]);

  useEffect(() => {
    const categoryId = searchParams.get('category');
    if (categoryId) {
      setSelectedCategory(parseInt(categoryId, 10));
    }
  }, [searchParams]);

  const getCategoryLabel = (category) =>
    category?.[`name${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] ||
    category?.name ||
    '';

  const filteredProducts = (randomizedProducts.length > 0 ? randomizedProducts : products).filter(
    (product) => {
      if (selectedCategory && product.categoryId !== selectedCategory) return false;
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchName =
          product[`name${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`]
            ?.toLowerCase()
            .includes(query) || product.name.toLowerCase().includes(query);
        const matchDescription =
          product[`description${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`]
            ?.toLowerCase()
            .includes(query) || product.description?.toLowerCase().includes(query);
        const matchMaterial = product.material?.toLowerCase().includes(query);
        if (!matchName && !matchDescription && !matchMaterial) return false;
      }
      const productIdParam = searchParams.get('productId');
      if (productIdParam && product.id !== parseInt(productIdParam, 10)) return false;

      return true;
    }
  );

  const sortedProducts = showFeatured
    ? [...filteredProducts].sort((a, b) => {
        const aReviews = a.reviewCount || a.reviews?.length || 0;
        const bReviews = b.reviewCount || b.reviews?.length || 0;
        const aRating = a.rating || a.averageRating || 0;
        const bRating = b.rating || b.averageRating || 0;
        const aScore = (aReviews > 0 ? 1000 : 0) + aRating * 100 + aReviews;
        const bScore = (bReviews > 0 ? 1000 : 0) + bRating * 100 + bReviews;
        return bScore - aScore;
      })
    : filteredProducts;

  const currentCategory = selectedCategory
    ? getCategoryLabel(categories.find((c) => c.id === selectedCategory))
    : null;

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory(null);
    setShowFeatured(false);
  };

  return (
    <main className="min-h-screen bg-surface py-6 md:py-10">
      <SEO
        title={currentCategory ? `${currentCategory} - ${t.catalog.title}` : t.catalog.title}
        description="999 Premium Tools mahsulotlar katalogi. Barcha turdagi zargarlik uskunalari va asboblari."
      />

      <div className="container mx-auto px-4 lg:px-6">
        {/* Header Row */}
        <div className="mb-6 flex items-end justify-between gap-4 md:mb-8">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl md:text-4xl">
              {currentCategory || t.catalog.title}
            </h1>
            {currentCategory && (
              <p className="mt-1 text-sm font-medium text-ink-muted">{t.catalog.title}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3.5 py-1.5 font-mono text-xs font-semibold text-ink-muted tabular-nums sm:text-sm">
            <span className="text-ink">{sortedProducts.length}</span>
            <span>/</span>
            <span>{products.length}</span>
          </div>
        </div>

        {/* Sticky Search & Mobile Horizontal Filter Chips */}
        <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-outline-variant/60 bg-surface/92 px-4 py-3 backdrop-blur-xl md:static md:mx-0 md:border-none md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-4 size-5 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.common.search}
              className="h-12 w-full rounded-full border border-outline-variant bg-surface-lowest pl-12 pr-11 text-sm font-medium text-ink shadow-tonal-sm outline-none transition placeholder:text-ink-muted focus:border-primary/50 focus:ring-4 focus:ring-primary/10 sm:text-base"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 flex size-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
                aria-label="Qidiruvni tozalash"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          {/* Mobile & Tablet Horizontal Category Chips (Zero extra taps) */}
          <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
            <button
              type="button"
              onClick={() => setShowFeatured((v) => !v)}
              className={cn(
                'inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all',
                showFeatured
                  ? 'border-gold bg-gold-soft text-[#7C5A18]'
                  : 'border-outline-variant bg-surface-lowest text-ink-muted'
              )}
            >
              <Sparkles className="size-3.5" />
              <span>{t.catalog.recommended}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className={cn(
                'inline-flex h-9 flex-shrink-0 items-center rounded-full border px-4 text-xs font-semibold transition-all',
                selectedCategory === null
                  ? 'border-obsidian bg-obsidian text-white'
                  : 'border-outline-variant bg-surface-lowest text-ink-muted'
              )}
            >
              {t.catalog.allCategories}
            </button>

            {categories.map((category) => {
              const active = selectedCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategory(category.id)}
                  className={cn(
                    'inline-flex h-9 flex-shrink-0 items-center rounded-full border px-4 text-xs font-semibold transition-all',
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-outline-variant bg-surface-lowest text-ink-muted'
                  )}
                >
                  {getCategoryLabel(category)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Desktop Sidebar */}
          <aside className="hidden w-64 flex-shrink-0 lg:block">
            <div className="scrollbar-soft sticky top-24 flex max-h-[calc(100vh-7rem)] flex-col gap-5 overflow-auto rounded-3xl border border-outline-variant bg-surface-lowest p-5 shadow-tonal-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <SlidersHorizontal className="size-4 text-primary" />
                  <span>{t.catalog.categories}</span>
                </h2>
                {(selectedCategory !== null || showFeatured || searchQuery) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Tozalash
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className={cn(
                    'w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors',
                    selectedCategory === null
                      ? 'bg-obsidian text-white'
                      : 'text-ink-muted hover:bg-surface-low hover:text-ink'
                  )}
                >
                  {t.catalog.allCategories}
                </button>
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setSelectedCategory(category.id)}
                    className={cn(
                      'w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors',
                      selectedCategory === category.id
                        ? 'bg-primary text-white'
                        : 'text-ink-muted hover:bg-surface-low hover:text-ink'
                    )}
                  >
                    {getCategoryLabel(category)}
                  </button>
                ))}
              </div>

              <div className="border-t border-outline-variant pt-4">
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-surface-low px-3.5 py-3 transition hover:bg-surface-container">
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Sparkles className="size-4 text-gold" />
                    {t.catalog.recommended}
                  </span>
                  <input
                    type="checkbox"
                    checked={showFeatured}
                    onChange={(e) => setShowFeatured(e.target.checked)}
                    className="size-4 rounded border-outline accent-primary"
                  />
                </label>
              </div>
            </div>
          </aside>

          {/* Products Grid */}
          <div className="min-w-0 flex-1">
            {loading && products.length === 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : sortedProducts.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                  {sortedProducts.slice(0, visibleCount).map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAddToCart={onAddToCart}
                      onToggleFavourite={onToggleFavourite}
                      isFavourite={favourites.includes(product.id)}
                    />
                  ))}
                </div>

                {visibleCount < sortedProducts.length && (
                  <div className="mt-10 flex justify-center">
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => setVisibleCount((prev) => prev + 16)}
                    >
                      <span>{t.catalog.showMore}</span>
                      <ChevronDown className="size-4" />
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={Search}
                title={t.catalog.noProducts}
                description={t.catalog.tryAdjusting}
                actionLabel="Filtrlarni tozalash"
                onAction={resetFilters}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
};

export default Catalog;
