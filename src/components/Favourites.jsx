import React from 'react';
import { Heart } from 'lucide-react';
import ProductCard from './ProductCard';
import { useLanguage } from '../i18n/LanguageContext';
import { EmptyState } from './ui/Primitives';

const Favourites = ({ favourites, products, onAddToCart, onToggleFavourite, onNavigate }) => {
  const { t } = useLanguage();
  const favouriteProducts = products.filter((p) => favourites.includes(p.id));

  if (favouriteProducts.length === 0) {
    return (
      <main className="min-h-screen bg-surface py-8 md:py-12">
        <div className="container mx-auto max-w-4xl px-4">
          <h1 className="mb-6 text-2xl font-extrabold tracking-tight text-ink md:mb-8 md:text-3xl">
            {t.favourites.title}
          </h1>
          <EmptyState
            icon={Heart}
            title={t.favourites.empty}
            description="Yoqqan uskunalar va asboblarni saqlab qo'ying — keyinroq solishtirish va buyurtma berish oson bo'ladi."
            actionLabel="Katalogga o'tish"
            onAction={() => onNavigate?.('catalog')}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-surface py-8 md:py-12">
      <div className="container mx-auto px-4 lg:px-6">
        <div className="mb-6 flex items-end justify-between md:mb-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-3xl">
            {t.favourites.title}
          </h1>
          <span className="font-mono text-sm font-semibold text-ink-muted tabular-nums">
            {favouriteProducts.length} ta
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {favouriteProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={onAddToCart}
              onToggleFavourite={onToggleFavourite}
              isFavourite={true}
            />
          ))}
        </div>
      </div>
    </main>
  );
};

export default Favourites;
