import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  ArrowRight,
  ArrowUpRight,
  Flame,
  Headphones,
  Microscope,
  Package,
  Scale,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import SEO from './SEO';
import ProductCard from './ProductCard';
import { Badge, Button, ProductCardSkeleton } from './ui/Primitives';

gsap.registerPlugin(useGSAP);

const Landing = ({
  products = [],
  categories = [],
  carouselItems = [],
  favourites = [],
  productsLoading = false,
  categoriesLoading = false,
  onToggleFavourite,
  onAddToCart,
  onNavigate,
}) => {
  const { t, language } = useLanguage();
  const [activeBanner, setActiveBanner] = useState(0);
  const [landingSeed] = useState(() => Math.floor(Math.random() * 0x7fffffff) + 1);
  const pageRef = useRef(null);

  const localizedField = (item, base) =>
    item?.[`${base}${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] || item?.[base] || '';

  const localizedName = (item) => localizedField(item, 'name');

  const bannerItems = useMemo(
    () => carouselItems.filter((item) => item.image),
    [carouselItems]
  );

  const currentBanner = bannerItems[activeBanner] || null;
  const heroTitleText = localizedField(currentBanner, 'title') || t.landing.heroTitle;
  const heroSubtitleText = localizedField(currentBanner, 'description') || t.landing.heroSubtitle;
  const heroButtonText = localizedField(currentBanner, 'buttonText') || t.landing.exploreCatalog;
  const heroButtonLink = currentBanner?.link || '';

  const handleHeroCta = () => {
    if (!heroButtonLink) {
      onNavigate('catalog');
      return;
    }
    if (/^https?:\/\//i.test(heroButtonLink)) {
      window.open(heroButtonLink, '_blank', 'noopener,noreferrer');
      return;
    }
    onNavigate(heroButtonLink.replace(/^\/+/, ''));
  };

  // Surface featured / best-selling equipment on landing page in fresh random order per visit
  const showcaseProducts = useMemo(() => {
    if (!products.length) return [];
    const rank = (id) => {
      let h = ((Number(id) || 0) ^ landingSeed) >>> 0;
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      return (h ^ (h >>> 16)) >>> 0;
    };
    const prioritized = [...products]
      .filter((p) => p.inStock !== false)
      .sort((a, b) => {
        const aScore = (a.bestSeller ? 2 : 0) + (a.featured ? 1 : 0);
        const bScore = (b.bestSeller ? 2 : 0) + (b.featured ? 1 : 0);
        if (bScore !== aScore) return bScore - aScore;
        return rank(a.id) - rank(b.id);
      });
    return prioritized.slice(0, 4);
  }, [products, landingSeed]);

  useEffect(() => {
    if (bannerItems.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveBanner((current) => (current + 1) % bannerItems.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [bannerItems.length]);

  useEffect(() => {
    if (activeBanner >= bannerItems.length) {
      setActiveBanner(0);
    }
  }, [activeBanner, bannerItems.length]);

  // Orchestrated GSAP hero entrance on mount (no scroll-event listeners that can jank scrolling)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const heroTl = gsap.timeline({
          defaults: { ease: 'power3.out', duration: 0.65 },
        });

        heroTl
          .from('.hero-stagger', {
            y: 20,
            opacity: 0,
            stagger: 0.07,
            clearProps: 'transform,opacity',
          })
          .from(
            '.hero-metric',
            {
              y: 16,
              opacity: 0,
              stagger: 0.06,
              duration: 0.48,
              clearProps: 'transform,opacity',
            },
            '-=0.3'
          );
      });

      return () => mm.revert();
    },
    { scope: pageRef }
  );

  // Lightweight IntersectionObserver reveal for static lower sections (zero scroll-handler overhead)
  useEffect(() => {
    const root = pageRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return undefined;
    const sections = root.querySelectorAll('.reveal-section');
    if (!sections.length) return undefined;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    sections.forEach((el) => {
      el.style.transition = 'opacity 520ms cubic-bezier(0.2, 0, 0, 1), transform 520ms cubic-bezier(0.2, 0, 0, 1)';
      el.style.opacity = '0';
      el.style.transform = 'translateY(18px)';
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );

    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const heroStats = [
    {
      value: t.landing.experienceYears,
      title: t.landing.experienceTitle,
      text: t.landing.experienceText,
    },
    {
      value: t.landing.happyCustomers,
      title: t.landing.customersTitle,
      text: t.landing.customersText,
    },
    {
      value: t.landing.productsCount,
      title: t.landing.productsTitle,
      text: t.landing.productsText,
    },
  ];

  const features = [
    {
      title: t.landing.features.quality,
      text: t.landing.features.qualityText,
      icon: Sparkles,
    },
    {
      title: t.landing.features.shipping,
      text: t.landing.features.shippingText,
      icon: Truck,
    },
    {
      title: t.landing.features.support,
      text: t.landing.features.supportText,
      icon: Headphones,
    },
    {
      title: t.landing.features.warranty,
      text: t.landing.features.warrantyText,
      icon: ShieldCheck,
    },
  ];

  const getCategoryIcon = (categoryName = '') => {
    const name = categoryName.toLowerCase();
    if (name.includes('polir') || name.includes('silliq') || name.includes('shlif')) return Wrench;
    if (name.includes('tarozi') || name.includes("o'lch") || name.includes('ves') || name.includes('scale')) return Scale;
    if (name.includes('mikroskop') || name.includes('optik') || name.includes('lupa') || name.includes('micro')) return Microscope;
    if (name.includes('quyish') || name.includes('qolip') || name.includes('pech') || name.includes('cast')) return Flame;
    return Package;
  };

  return (
    <main ref={pageRef} className="overflow-x-clip bg-surface">
      <SEO title={t.landing.heroTitle} description={t.landing.heroSubtitle} />

      {/* Editorial Atelier Hero */}
      <section className="relative bg-obsidian text-white">
        <div className="relative min-h-[520px] overflow-hidden sm:min-h-[600px] lg:min-h-[660px]">
          {bannerItems.length > 0 ? (
            bannerItems.map((banner, index) => (
              <img
                key={banner.id || `${banner.image}-${index}`}
                src={banner.image}
                alt=""
                fetchPriority={index === 0 ? 'high' : 'auto'}
                decoding="async"
                className={`absolute inset-0 h-full w-full object-cover transition-all duration-[1100ms] ease-m3-emphasized ${
                  index === activeBanner ? 'scale-100 opacity-55' : 'scale-[1.03] opacity-0'
                }`}
              />
            ))
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_30%,rgba(200,30,43,0.22),transparent_48%),linear-gradient(135deg,#121316_0%,#1C1E24_100%)]" />
          )}

          {/* Architectural directional scrim so copy always maintains >= 7:1 contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-obsidian/85 via-obsidian/70 to-obsidian md:bg-gradient-to-r md:from-obsidian md:via-obsidian/85 md:to-obsidian/30" />
          <div className="atelier-grid pointer-events-none absolute inset-0 opacity-70" />

          <div className="container relative z-10 mx-auto flex min-h-[520px] flex-col justify-center px-4 py-14 sm:min-h-[600px] sm:px-6 lg:min-h-[660px] lg:px-8">
            <div className="max-w-2xl">
              <div className="hero-stagger inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur-md sm:text-sm">
                <span className="size-2 rounded-full bg-gold" />
                <span>{t.landing.badge}</span>
              </div>

              <h1 className="hero-stagger text-balance mt-5 text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.75rem]">
                {heroTitleText}
              </h1>

              <p className="hero-stagger mt-4 max-w-xl text-sm leading-6 text-white/75 sm:mt-6 sm:text-lg sm:leading-8">
                {heroSubtitleText}
              </p>

              <div className="hero-stagger mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleHeroCta}
                  className="w-full sm:w-auto"
                >
                  <span>{heroButtonText}</span>
                  <ArrowRight className="size-4" />
                </Button>
                <Button
                  variant="glass"
                  size="lg"
                  onClick={() => onNavigate('contact')}
                  className="w-full sm:w-auto"
                >
                  {t.landing.consultation}
                </Button>
              </div>
            </div>

            {bannerItems.length > 1 && (
              <div className="mt-10 flex items-center gap-2 sm:mt-12">
                {bannerItems.map((banner, index) => (
                  <button
                    key={banner.id || index}
                    type="button"
                    onClick={() => setActiveBanner(index)}
                    className={`h-1.5 rounded-full transition-all duration-300 ease-m3-emphasized ${
                      index === activeBanner ? 'w-10 bg-gold' : 'w-2.5 bg-white/35 hover:bg-white/65'
                    }`}
                    aria-label={`Banner ${index + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Precision Metrics Strip */}
      <section className="container relative z-20 mx-auto -mt-8 px-4 sm:-mt-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-3 divide-x divide-outline-variant rounded-3xl border border-outline-variant bg-surface-lowest p-4 shadow-tonal-md sm:p-6 md:p-8">
          {heroStats.map((stat) => (
            <div key={stat.title} className="hero-metric flex flex-col items-center px-2 text-center sm:items-start sm:px-6 sm:text-left">
              <p className="font-mono text-2xl font-bold tracking-tight text-primary tabular-nums sm:text-4xl">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-bold leading-snug text-ink sm:mt-2 sm:text-base">
                {stat.title}
              </p>
              <p className="mt-1 hidden text-sm leading-6 text-ink-muted md:block">
                {stat.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Direct Equipment Showcase (Reduces interaction cost on landing) */}
      {(showcaseProducts.length > 0 || productsLoading) && (
        <section className="container mx-auto px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <Badge variant="gold" className="mb-3">
                999 Tanlov
              </Badge>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                {t.home?.bestSellers ? t.home.bestSellers.replace('🔥 ', '') : 'Ommabop uskunalar'}
              </h2>
            </div>
            <Button
              variant="outline"
              size="md"
              onClick={() => onNavigate('catalog')}
              className="self-start sm:self-auto"
            >
              <span>{t.catalog.allCategories}</span>
              <ArrowUpRight className="size-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {showcaseProducts.length > 0
              ? showcaseProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={onAddToCart}
                    onToggleFavourite={onToggleFavourite}
                    isFavourite={favourites.includes(product.id)}
                  />
                ))
              : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
          </div>
        </section>
      )}

      {/* Categories Section */}
      {(categories.length > 0 || categoriesLoading) && (
        <section className="container mx-auto px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="mb-8 flex flex-col gap-3 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                {t.landing.categoriesTitle}
              </h2>
              <p className="mt-2 text-sm leading-6 text-ink-muted sm:text-base sm:leading-7">
                {t.landing.categoriesSubtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {categories.length > 0
              ? categories.slice(0, 8).map((category) => {
                  const CategoryIcon = getCategoryIcon(localizedName(category));
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => onNavigate(`catalog?category=${category.id}`)}
                      className="tonal-card group flex flex-col items-start rounded-2xl p-4 text-left sm:p-6"
                    >
                      <span className="flex size-11 items-center justify-center rounded-xl bg-surface-low text-ink transition-colors duration-200 ease-m3-emphasized group-hover:bg-primary group-hover:text-white sm:size-12">
                        <CategoryIcon className="size-5 stroke-[1.8]" />
                      </span>
                      <span className="mt-4 block text-sm font-bold leading-snug text-ink transition-colors group-hover:text-primary sm:mt-6 sm:text-base">
                        {localizedName(category)}
                      </span>
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-ink-muted transition-colors group-hover:text-primary sm:mt-3">
                        <span>{t.landing.openCategory}</span>
                        <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                      </span>
                    </button>
                  );
                })
              : Array.from({ length: 8 }, (_, i) => (
                  <div
                    key={i}
                    className="h-36 animate-pulse rounded-2xl border border-outline-variant bg-surface-lowest p-4 sm:h-40 sm:p-6"
                  >
                    <div className="size-11 rounded-xl bg-surface-container" />
                    <div className="mt-5 h-4 w-3/4 rounded-full bg-surface-container" />
                    <div className="mt-3 h-3 w-1/2 rounded-full bg-surface-container" />
                  </div>
                ))}
          </div>
        </section>
      )}

      {/* Advantages Band (Tonal Surface Low) */}
      <section className="reveal-section border-y border-outline-variant bg-surface-low/80 py-16 sm:py-20 lg:py-24">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
              {t.landing.whyTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink-muted sm:text-base sm:leading-7">
              {t.landing.whySubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="flex flex-col rounded-2xl border border-outline-variant bg-surface-lowest p-6"
                >
                  <div className="flex size-11 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Icon className="size-5 stroke-[1.9]" />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink-muted">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing Store CTA */}
      <section className="reveal-section container mx-auto px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-obsidian px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="atelier-grid pointer-events-none absolute inset-0 opacity-60" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_15%,rgba(200,30,43,0.22),transparent_42%)]" />

          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-balance text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                {t.landing.bottomTitle}
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/75 sm:text-base sm:leading-7">
                {t.landing.bottomSubtitle}
              </p>
            </div>
            <div className="flex flex-shrink-0 flex-col gap-3 sm:flex-row">
              <Button
                variant="primary"
                size="lg"
                onClick={() => onNavigate('catalog')}
                className="w-full sm:w-auto"
              >
                <span>{t.landing.enterStore}</span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default Landing;
