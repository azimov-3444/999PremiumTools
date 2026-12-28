import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  ImageOff,
  Maximize2,
  Send,
  Share2,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'react-toastify';
import * as api from '../api/supabaseApi';
import SEO from './SEO';
import ProductCard from './ProductCard';
import { useLanguage } from '../i18n/LanguageContext';
import { getProductImages } from '../utils/productImages';
import { Badge, Button } from './ui/Primitives';
import { cn } from '../utils/cn';

const SITE_ORIGIN = 'https://999premiumtools.com';

const ProductDetail = ({
  products = [],
  categories = [],
  productsLoading = false,
  onAddToCart,
  onToggleFavourite,
  favourites = [],
}) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const pd = t.productDetail || {};

  const numericId = Number(id);
  const productFromList = useMemo(
    () => products.find((p) => Number(p.id) === numericId) || null,
    [products, numericId]
  );

  const [fetchedProduct, setFetchedProduct] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [fetchDone, setFetchDone] = useState(false);

  const [activeImage, setActiveImage] = useState(0);
  const [failedImageUrls, setFailedImageUrls] = useState([]);
  const [failedHdUrls, setFailedHdUrls] = useState([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('details');
  const [copied, setCopied] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    userName: '',
    userEmail: '',
    rating: 5,
    comment: '',
  });

  const product = productFromList || (fetchedProduct && Number(fetchedProduct.id) === numericId ? fetchedProduct : null);

  // Scroll to top and reset local view state when navigating between products
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setActiveImage(0);
    setFailedImageUrls([]);
    setFailedHdUrls([]);
    setLightboxOpen(false);
    setActiveTab('details');
    setShowReviewForm(false);
    setCopied(false);
    setFetchDone(false);
    setFetchedProduct(null);
  }, [numericId]);

  // Direct cold load fallback: fetch single product if not yet in list
  useEffect(() => {
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setFetchDone(true);
      return;
    }
    if (productFromList) return;

    let cancelled = false;
    setFetching(true);
    api
      .getProductById(numericId)
      .then((data) => {
        if (!cancelled) {
          setFetchedProduct(data || null);
        }
      })
      .catch(() => {
        if (!cancelled) setFetchedProduct(null);
      })
      .finally(() => {
        if (!cancelled) {
          setFetching(false);
          setFetchDone(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [numericId, productFromList]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const loadReviews = useCallback(async () => {
    if (!product?.id) return;
    try {
      setLoadingReviews(true);
      const reviewsData = await api.getProductReviews(product.id);
      setReviews(reviewsData);
      if (reviewsData.length > 0) {
        const total = reviewsData.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
        setAverageRating(total / reviewsData.length);
      } else {
        setAverageRating(0);
      }
    } catch (error) {
      console.error('Error loading reviews:', error);
    } finally {
      setLoadingReviews(false);
    }
  }, [product?.id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const langSuffix = language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En';
  const category = useMemo(
    () => (product ? categories.find((c) => Number(c.id) === Number(product.categoryId)) || null : null),
    [categories, product]
  );
  const categoryLabel = category?.[`name${langSuffix}`] || category?.name || '';

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => Number(p.id) !== Number(product.id) && Number(p.categoryId) === Number(product.categoryId))
      .sort((a, b) => Number(b.inStock !== false) - Number(a.inStock !== false) || Number(a.id) - Number(b.id))
      .slice(0, 4);
  }, [products, product]);

  const handleImageError = (url) => {
    setFailedImageUrls((prev) => (prev.includes(url) ? prev : [...prev, url]));
  };

  const handleStageImageError = (imgObj) => {
    if (!imgObj) return;
    if (imgObj.hdUrl && imgObj.hdUrl !== imgObj.url && !failedHdUrls.includes(imgObj.hdUrl)) {
      setFailedHdUrls((prev) => [...prev, imgObj.hdUrl]);
      return;
    }
    handleImageError(imgObj.url);
  };

  const handleSubmitReview = async (event) => {
    event.preventDefault();
    if (!product || !reviewForm.userName.trim() || !reviewForm.comment.trim()) {
      toast.error(t.common.error);
      return;
    }

    try {
      setSubmitting(true);
      await api.addReview({
        productId: product.id,
        userName: reviewForm.userName,
        userEmail: reviewForm.userEmail,
        rating: reviewForm.rating,
        comment: reviewForm.comment,
      });
      setReviewForm({ userName: '', userEmail: '', rating: 5, comment: '' });
      setShowReviewForm(false);
      await loadReviews();
      toast.success(t.contact.messageSent);
    } catch (error) {
      toast.error(`${t.common.error}: ${error.message || 'Tizim xatosi'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (rating, interactive = false, onRatingChange = null) => (
    <div className="flex gap-1">
      {Array.from({ length: 5 }, (_, index) => {
        const value = index + 1;
        return (
          <button
            key={value}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onRatingChange?.(value)}
            className={cn(
              'rounded transition-transform',
              interactive ? 'cursor-pointer hover:scale-110' : 'cursor-default'
            )}
            aria-label={`${value} ${t.productModal.rating}`}
          >
            <Star
              className={cn(
                'size-5',
                value <= rating ? 'fill-gold text-gold' : 'fill-transparent text-outline'
              )}
            />
          </button>
        );
      })}
    </div>
  );

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(
      language === 'uz' ? 'uz-UZ' : language === 'ru' ? 'ru-RU' : 'en-US',
      { year: 'numeric', month: 'short', day: 'numeric' }
    );
  };

  // Loading state on cold direct visit
  if (!product && (fetching || (productsLoading && !fetchDone))) {
    return (
      <main className="min-h-[70vh] bg-surface py-6 md:py-10">
        <div className="container mx-auto px-4 lg:px-6">
          <div className="mb-6 h-5 w-64 animate-pulse rounded-full bg-surface-high" />
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="aspect-[4/3] animate-pulse rounded-3xl bg-surface-high lg:col-span-6" />
            <div className="space-y-4 lg:col-span-6">
              <div className="h-6 w-32 animate-pulse rounded-full bg-surface-high" />
              <div className="h-10 w-3/4 animate-pulse rounded-2xl bg-surface-high" />
              <div className="h-14 w-full animate-pulse rounded-2xl bg-surface-high" />
              <div className="h-32 w-full animate-pulse rounded-2xl bg-surface-high" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Not Found state
  if (!product) {
    return (
      <main className="min-h-[65vh] bg-surface py-16">
        <SEO
          title={pd.notFoundTitle || 'Mahsulot topilmadi'}
          canonical={`${SITE_ORIGIN}/product/${encodeURIComponent(id || '')}`}
        />
        <div className="container mx-auto flex flex-col items-center px-4 text-center">
          <div className="mb-5 flex size-20 items-center justify-center rounded-3xl border border-outline-variant bg-surface-lowest text-ink-muted shadow-tonal-sm">
            <ImageOff className="size-9 stroke-[1.5]" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
            {pd.notFoundTitle || 'Mahsulot topilmadi'}
          </h1>
          <p className="mt-2 max-w-md text-sm text-ink-muted sm:text-base">
            {pd.notFoundDesc || "Ushbu mahsulot o'chirilgan yoki havola noto'g'ri bo'lishi mumkin."}
          </p>
          <Button className="mt-6" onClick={() => navigate('/catalog')}>
            <ArrowLeft className="size-4" />
            <span>{pd.backToCatalog || 'Katalogga qaytish'}</span>
          </Button>
        </div>
      </main>
    );
  }

  const productName = product[`name${langSuffix}`] || product.name;
  const productDescription = product[`description${langSuffix}`] || product.description || '';
  const images = getProductImages(product).filter((img) => !failedImageUrls.includes(img.url));
  const safeImageIndex = images.length > 0 ? activeImage % images.length : 0;
  const currentImage = images[safeImageIndex];
  const resolveStageSrc = (img) => {
    if (!img) return '';
    if (img.hdUrl && !failedHdUrls.includes(img.hdUrl)) return img.hdUrl;
    return img.url;
  };
  const currentStageSrc = resolveStageSrc(currentImage);
  const isFavourite = favourites.includes(product.id);

  const canonicalUrl = `${SITE_ORIGIN}/product/${product.id}`;
  const ogImageUrl = (() => {
    const firstUrl = currentStageSrc || resolveStageSrc(images[0]) || '';
    if (firstUrl.startsWith('http://') || firstUrl.startsWith('https://')) return firstUrl;
    if (firstUrl.startsWith('/')) return `${SITE_ORIGIN}${firstUrl}`;
    return `${SITE_ORIGIN}/logo.png`;
  })();
  const seoDescription = (
    productDescription ||
    `${productName}${categoryLabel ? ` — ${categoryLabel}` : ''}. 999 Premium Tools — Toshkentda professional zargarlik uskunalari va asboblari.`
  )
    .replace(/\s+/g, ' ')
    .slice(0, 160);

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: productName,
    description: seoDescription,
    image: images.length > 0
      ? images
          .map((i) => i.url)
          .filter((u) => u.startsWith('http://') || u.startsWith('https://'))
      : [ogImageUrl],
    sku: `999PT-${product.id}`,
    brand: {
      '@type': 'Brand',
      name: product.brand || '999 Premium Tools',
    },
    url: canonicalUrl,
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      availability:
        product.inStock !== false
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: '999 Premium Tools',
      },
    },
  };

  if (reviews.length > 0 && averageRating > 0) {
    productSchema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(averageRating.toFixed(1)),
      reviewCount: reviews.length,
    };
  }

  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: '999 Premium Tools', item: `${SITE_ORIGIN}/` },
    { '@type': 'ListItem', position: 2, name: pd.catalog || 'Katalog', item: `${SITE_ORIGIN}/catalog` },
  ];
  if (category) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: categoryLabel,
      item: `${SITE_ORIGIN}/catalog?category=${category.id}`,
    });
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: productName,
    item: canonicalUrl,
  });

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  };

  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(productName)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      toast.success(pd.linkCopied || 'Mahsulot havolasi nusxalandi!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(canonicalUrl);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${productName} | 999 Premium Tools`,
        text: seoDescription,
        url: canonicalUrl,
      });
    } catch {
      // user cancelled
    }
  };

  return (
    <main className="min-h-screen bg-surface py-5 md:py-9">
      <SEO
        title={productName}
        description={seoDescription}
        image={ogImageUrl}
        canonical={canonicalUrl}
        type="product"
        jsonLd={[productSchema, breadcrumbSchema]}
      />

      <div className="container mx-auto px-4 lg:px-6">
        {/* Top Navigation: Breadcrumbs + Back */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
            <Link to="/" className="transition hover:text-primary">
              {pd.home || 'Bosh sahifa'}
            </Link>
            <span>/</span>
            <Link to="/catalog" className="transition hover:text-primary">
              {pd.catalog || 'Katalog'}
            </Link>
            {category && (
              <>
                <span>/</span>
                <Link
                  to={`/catalog?category=${category.id}`}
                  className="transition hover:text-primary"
                >
                  {categoryLabel}
                </Link>
              </>
            )}
            <span>/</span>
            <span className="max-w-[200px] truncate text-ink sm:max-w-xs">{productName}</span>
          </nav>

          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/catalog'))}
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-primary/40 hover:text-primary sm:text-sm"
          >
            <ArrowLeft className="size-4" />
            <span>{pd.back || 'Orqaga'}</span>
          </button>
        </div>

        {/* Main 2-column Product Stage */}
        <section className="tonal-card overflow-hidden rounded-3xl p-4 sm:p-6 md:p-8 lg:p-10">
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 lg:gap-10">
            {/* Left: Image Gallery */}
            <div className="flex flex-col gap-4 lg:col-span-6">
              <div className="group relative flex aspect-[4/3] min-h-[290px] w-full items-center justify-center overflow-hidden rounded-3xl border border-outline-variant/70 bg-white sm:min-h-[380px] lg:min-h-[440px]">
                {/* Badges */}
                <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap gap-2">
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
                  {Number(product.discount) > 0 && (
                    <Badge variant="primary" className="shadow-sm">
                      -{Number(product.discount)}%
                    </Badge>
                  )}
                </div>

                {currentImage ? (
                  <>
                    <img
                      src={currentStageSrc}
                      alt={productName}
                      onClick={() => setLightboxOpen(true)}
                      className="h-full w-full cursor-zoom-in object-contain p-4 transition-transform duration-500 ease-m3-emphasized group-hover:scale-[1.03] sm:p-8"
                      onError={() => handleStageImageError(currentImage)}
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest/95 px-3 py-1.5 text-xs font-semibold text-ink-muted shadow-sm transition hover:text-primary"
                      aria-label={pd.zoomHint || 'Kattalashtirish'}
                    >
                      <Maximize2 className="size-3.5" />
                      <span className="hidden sm:inline">{pd.zoomHint || 'Kattalashtirish'}</span>
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-ink-muted">
                    <ImageOff className="size-12 stroke-[1.5]" />
                    <span className="text-sm font-semibold">
                      {t.admin.image} {t.common.no}
                    </span>
                  </div>
                )}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImage((curr) => (curr === 0 ? images.length - 1 : curr - 1))
                      }
                      className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-outline-variant bg-surface-lowest/95 text-ink shadow-tonal-sm transition hover:bg-primary hover:text-white"
                      aria-label="Oldingi rasm"
                    >
                      <ChevronLeft className="size-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImage((curr) => (curr === images.length - 1 ? 0 : curr + 1))
                      }
                      className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-outline-variant bg-surface-lowest/95 text-ink shadow-tonal-sm transition hover:bg-primary hover:text-white"
                      aria-label="Keyingi rasm"
                    >
                      <ChevronRight className="size-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnails */}
              {images.length > 1 && (
                <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                  {images.map((img, idx) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => setActiveImage(idx)}
                      className={cn(
                        'size-20 flex-shrink-0 overflow-hidden rounded-2xl border-2 bg-white transition sm:size-24',
                        idx === safeImageIndex
                          ? 'border-primary ring-4 ring-primary/15'
                          : 'border-outline-variant opacity-75 hover:opacity-100'
                      )}
                      aria-label={`Rasm ${idx + 1}`}
                    >
                      <img
                        src={img.url}
                        alt=""
                        className="h-full w-full object-contain p-1"
                        onError={() => handleImageError(img.url)}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Product Info & Actions */}
            <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {category ? (
                    <Link
                      to={`/catalog?category=${category.id}`}
                      className="inline-flex items-center rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-primary-on-container transition hover:opacity-90"
                    >
                      {categoryLabel}
                    </Link>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-primary-on-container">
                      999 Premium Tools
                    </span>
                  )}
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-1 font-mono text-xs font-semibold text-ink-muted">
                    {pd.productCode || 'Kod'}: #{product.id}
                  </span>
                </div>

                <h1 className="mt-3 break-words text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  {productName}
                </h1>
              </div>

              {/* Rating Summary */}
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-outline-variant/80 bg-surface-low px-4 py-3">
                {renderStars(Math.round(averageRating))}
                <span className="font-mono text-sm font-bold text-ink tabular-nums">
                  {averageRating > 0 ? averageRating.toFixed(1) : '—'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="text-xs font-semibold text-ink-muted hover:text-primary hover:underline"
                >
                  ({reviews.length} {t.productModal.reviews.toLowerCase()})
                </button>
              </div>

              {/* Quick Info Cards (No public prices) */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-outline-variant/80 bg-surface-lowest p-3.5 shadow-tonal-sm">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {t.admin.stock}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={cn(
                        'size-2.5 rounded-full',
                        product.inStock !== false ? 'bg-emerald-500 animate-pulse' : 'bg-primary'
                      )}
                    />
                    <p
                      className={cn(
                        'text-sm font-bold',
                        product.inStock !== false ? 'text-emerald-700' : 'text-primary'
                      )}
                    >
                      {product.inStock !== false ? t.product.inStock : t.product.outOfStock}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-outline-variant/80 bg-surface-lowest p-3.5 shadow-tonal-sm">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {t.product.brand}
                  </p>
                  <p className="mt-1.5 truncate text-sm font-bold text-ink">
                    {product.brand || '999 Premium Tools'}
                  </p>
                </div>

                <div className="col-span-2 rounded-2xl border border-outline-variant/80 bg-surface-lowest p-3.5 shadow-tonal-sm sm:col-span-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {t.product.unit}
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-ink">{product.unit || 'piece'}</p>
                </div>
              </div>

              {/* Primary Action Buttons */}
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onAddToCart?.(product.id)}
                  disabled={product.inStock === false}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-obsidian px-6 py-3 text-sm font-bold text-white shadow-tonal-sm transition hover:bg-primary active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-ink-muted"
                >
                  <ShoppingBag className="size-4" />
                  <span>{t.product.addToCart}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavourite?.(product.id)}
                  className={cn(
                    'flex min-h-12 items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-bold transition active:scale-[0.98]',
                    isFavourite
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-outline-variant bg-surface-lowest text-ink hover:border-primary/40 hover:text-primary'
                  )}
                >
                  <Heart className={cn('size-4', isFavourite && 'fill-current')} />
                  <span>{isFavourite ? t.product.inFavorites : t.product.addToFavorites}</span>
                </button>
              </div>

              {/* Share Row (Telegram + Copy Link + Native Share) */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-outline-variant/80 bg-surface-low p-3">
                <span className="mr-1 text-xs font-bold text-ink-muted">
                  {pd.share || 'Ulashish'}:
                </span>
                <a
                  href={telegramShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#229ED9] px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-105"
                >
                  <Send className="size-3.5" />
                  <span>{pd.shareTelegram || 'Telegramda ulashish'}</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3.5 py-2 text-xs font-bold text-ink transition hover:border-primary/40 hover:text-primary"
                >
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  <span>{pd.copyLink || 'Havolani nusxalash'}</span>
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3.5 py-2 text-xs font-bold text-ink transition hover:border-primary/40 hover:text-primary"
                    aria-label={pd.share || 'Ulashish'}
                  >
                    <Share2 className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Tabs: Description & Reviews */}
              <div className="mt-1">
                <div className="rounded-2xl bg-surface-low p-1">
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('details')}
                      className={cn(
                        'rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm',
                        activeTab === 'details'
                          ? 'bg-surface-lowest text-ink shadow-tonal-sm'
                          : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {t.productModal.description}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reviews')}
                      className={cn(
                        'rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm',
                        activeTab === 'reviews'
                          ? 'bg-surface-lowest text-ink shadow-tonal-sm'
                          : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {t.productModal.reviews} ({reviews.length})
                    </button>
                  </div>
                </div>

                <div className="mt-3 rounded-2xl border border-outline-variant/80 bg-surface-lowest p-5 shadow-tonal-sm">
                  {activeTab === 'details' ? (
                    productDescription ? (
                      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink sm:text-base">
                        {productDescription}
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-ink-muted">{t.common.noResults}</p>
                    )
                  ) : (
                    <div>
                      <div className="mb-4 flex items-center justify-between gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                          {t.productModal.reviews} ({reviews.length})
                        </h2>
                        <button
                          type="button"
                          onClick={() => setShowReviewForm((v) => !v)}
                          className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-primary/90"
                        >
                          {showReviewForm ? t.productModal.cancel : t.productModal.writeReview}
                        </button>
                      </div>

                      {showReviewForm && (
                        <form
                          onSubmit={handleSubmitReview}
                          className="mb-5 space-y-3 rounded-2xl border border-outline-variant bg-surface-low p-4"
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <input
                              type="text"
                              value={reviewForm.userName}
                              onChange={(e) => setReviewForm({ ...reviewForm, userName: e.target.value })}
                              className="w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                              placeholder={t.productModal.yourName}
                              required
                            />
                            <input
                              type="email"
                              value={reviewForm.userEmail}
                              onChange={(e) => setReviewForm({ ...reviewForm, userEmail: e.target.value })}
                              className="w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                              placeholder={t.productModal.yourEmail}
                            />
                          </div>
                          <div>
                            <p className="mb-1.5 text-xs font-bold text-ink-muted">{t.productModal.rating}</p>
                            {renderStars(reviewForm.rating, true, (rating) =>
                              setReviewForm({ ...reviewForm, rating })
                            )}
                          </div>
                          <textarea
                            value={reviewForm.comment}
                            onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                            rows={3}
                            className="w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                            placeholder={t.productModal.yourReview}
                            required
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setShowReviewForm(false)}
                            >
                              {t.productModal.cancel}
                            </Button>
                            <Button type="submit" size="sm" disabled={submitting}>
                              {submitting ? '...' : t.productModal.submit}
                            </Button>
                          </div>
                        </form>
                      )}

                      {loadingReviews ? (
                        <div className="space-y-3">
                          <div className="h-16 animate-pulse rounded-xl bg-surface-low" />
                          <div className="h-16 animate-pulse rounded-xl bg-surface-low" />
                        </div>
                      ) : reviews.length === 0 ? (
                        <div className="py-6 text-center">
                          <p className="text-sm font-bold text-ink">{t.productModal.noReviews}</p>
                          <p className="mt-1 text-xs text-ink-muted">{t.productModal.beFirst}</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {reviews.map((review) => (
                            <article
                              key={review.id}
                              className="rounded-2xl border border-outline-variant/60 bg-surface-low p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-bold text-ink">{review.user_name}</p>
                                  <p className="text-[11px] text-ink-muted">{formatDate(review.created_at)}</p>
                                </div>
                                {renderStars(review.rating)}
                              </div>
                              <p className="mt-2 text-sm leading-relaxed text-ink">{review.comment}</p>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-10 md:mt-14">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                {pd.relatedProducts || "O'xshash mahsulotlar"}
              </h2>
              {category && (
                <Link
                  to={`/catalog?category=${category.id}`}
                  className="text-xs font-bold text-primary hover:underline sm:text-sm"
                >
                  {t.catalog.allCategories} →
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {relatedProducts.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  onAddToCart={onAddToCart}
                  onToggleFavourite={onToggleFavourite}
                  isFavourite={favourites.includes(item.id)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Lightbox Zoom Modal */}
      {lightboxOpen && currentImage && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-obsidian/95 p-4 backdrop-blur-sm"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-primary"
            aria-label={t.productModal.close}
          >
            <X className="size-6" />
          </button>
          <img
            src={currentStageSrc}
            alt={productName}
            onClick={(e) => e.stopPropagation()}
            onError={() => handleStageImageError(currentImage)}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl bg-white object-contain p-3 shadow-2xl"
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImage((curr) => (curr === 0 ? images.length - 1 : curr - 1));
                }}
                className="absolute left-4 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-primary"
                aria-label="Oldingi rasm"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImage((curr) => (curr === images.length - 1 ? 0 : curr + 1));
                }}
                className="absolute right-4 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-primary"
                aria-label="Keyingi rasm"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
};

export default ProductDetail;
