import React, { useEffect, useState } from 'react';
import { ImageOff, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { getProductImages } from '../utils/productImages';
import { Button, EmptyState, Separator } from './ui/Primitives';

const weightUnits = ['kg', 'gr'];

const Cart = ({
  cart,
  onUpdateQuantity,
  onUpdateAmountGrams,
  onRemoveFromCart,
  onSubmitOrder,
  onNavigate,
  products,
  currentUser = null,
}) => {
  const { t, language } = useLanguage();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerTelegram: '',
    deliveryAddress: '',
    message: '',
  });

  // Auto-fill checkout details from logged-in client profile
  useEffect(() => {
    if (!currentUser) return;
    const defaultAddr =
      (currentUser.savedAddresses || []).find((a) => a.isDefault)?.address ||
      currentUser.savedAddresses?.[0]?.address ||
      '';
    setForm((prev) => ({
      ...prev,
      customerName:
        prev.customerName || [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' '),
      customerPhone: prev.customerPhone || currentUser.phone || '',
      customerTelegram: prev.customerTelegram || currentUser.telegram || '',
      deliveryAddress: prev.deliveryAddress || defaultAddr,
    }));
  }, [currentUser, checkoutOpen]);

  const getProduct = (productId) =>
    products.find((product) => Number(product.id) === Number(productId));
  const getProductName = (product) =>
    product?.[`name${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] ||
    product?.name ||
    '';
  const getUnitLabel = (unit) => {
    if (unit === 'kg') return 'kg';
    if (unit === 'gr') return 'gr';
    return t.cart.unitPiece;
  };

  const orderItems = cart
    .map((item) => {
      const product = getProduct(item.productId);
      if (!product) return null;

      const unit = product.unit || 'piece';
      return {
        product,
        productName: getProductName(product),
        unit,
        isWeight: weightUnits.includes(unit),
        quantity: item.quantity || 1,
        amountGrams: item.amountGrams || 100,
        image: getProductImages(product)[0]?.url,
      };
    })
    .filter(Boolean);

  const totalItems = orderItems.reduce((sum, item) => sum + (item.isWeight ? 1 : item.quantity), 0);

  const handleFormChange = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.customerName.trim() || !form.customerPhone.trim()) {
      setError(t.cart.requiredError);
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      await onSubmitOrder({
        ...form,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        customerTelegram: form.customerTelegram.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        message: form.message.trim(),
        items: orderItems.map((item) => ({
          productId: item.product.id,
          productName: item.productName,
          unit: item.unit,
          quantity: item.isWeight ? 1 : item.quantity,
          amountGrams: item.isWeight ? item.amountGrams : undefined,
        })),
      });
      setCheckoutOpen(false);
      setForm({
        customerName: '',
        customerPhone: '',
        customerTelegram: '',
        message: '',
      });
    } catch (submitError) {
      console.error('Order submit error:', submitError);
      setError(
        submitError.message || t.cart.submitError
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <main className="min-h-screen bg-surface py-8 md:py-12">
        <div className="container mx-auto max-w-4xl px-4">
          <h1 className="mb-6 text-2xl font-extrabold tracking-tight text-ink md:mb-8 md:text-3xl">
            {t.cart.title}
          </h1>
          <EmptyState
            icon={ShoppingBag}
            title={t.cart.emptyTitle}
            description={t.cart.emptyDesc}
            actionLabel={t.cart.goCatalog}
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
          <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-3xl">{t.cart.title}</h1>
          <span className="font-mono text-sm font-semibold text-ink-muted tabular-nums">
            {totalItems} {t.cart.itemsCount}
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
          <div className="flex flex-col gap-3 lg:col-span-2">
            {orderItems.map((item) => (
              <div
                key={item.product.id}
                className="tonal-card flex gap-4 rounded-2xl p-3.5 sm:p-5"
              >
                <div className="flex size-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-outline-variant/60 bg-white sm:size-24">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.productName}
                      className="h-full w-full object-contain p-1.5"
                    />
                  ) : (
                    <ImageOff className="size-7 text-ink-muted" />
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                  <div>
                    <h3 className="line-clamp-2 text-sm font-bold text-ink sm:text-base">
                      {item.productName}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-ink-muted">
                      {t.cart.unitLabel}: {getUnitLabel(item.unit)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    {item.isWeight ? (
                      <label className="flex flex-1 items-center gap-2">
                        <span className="text-xs font-semibold text-ink-muted sm:text-sm">
                          {t.cart.gram}:
                        </span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.amountGrams}
                          onChange={(event) =>
                            onUpdateAmountGrams(item.product.id, event.target.value)
                          }
                          className="h-10 w-full max-w-36 rounded-xl border border-outline-variant bg-surface-lowest px-3 font-mono text-sm font-semibold text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                        />
                      </label>
                    ) : (
                      <div className="inline-flex h-10 items-center rounded-full border border-outline-variant bg-surface-low p-1">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.product.id, item.quantity - 1)}
                          className="flex size-8 items-center justify-center rounded-full text-ink transition hover:bg-surface-lowest"
                          aria-label="Kamaytirish"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="min-w-9 text-center font-mono text-sm font-bold text-ink tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.product.id, item.quantity + 1)}
                          className="flex size-8 items-center justify-center rounded-full text-ink transition hover:bg-surface-lowest"
                          aria-label="Oshirish"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveFromCart(item.product.id)}
                      className="flex size-10 items-center justify-center rounded-full text-ink-muted transition hover:bg-primary-container hover:text-primary"
                      aria-label="Savatchadan olib tashlash"
                    >
                      <Trash2 className="size-[18px]" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:col-span-1">
            <div className="tonal-card flex flex-col gap-5 rounded-3xl p-6 lg:sticky lg:top-24">
              <h2 className="text-lg font-extrabold text-ink">{t.cart.summary}</h2>
              <Separator />
              <div className="flex items-center justify-between text-sm text-ink-muted">
                <span>{t.cart.selectedItems}</span>
                <span className="font-mono font-bold text-ink tabular-nums">{totalItems} {t.cart.unitPiece}</span>
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={() => setCheckoutOpen(true)}
                className="w-full"
              >
                {t.cart.placeOrder}
              </Button>
            </div>
          </aside>
        </div>
      </div>

      {/* Checkout Dialog (M3 Extra-Large Rounded Sheet) */}
      {checkoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-dialog-title"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-obsidian/65 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmit}
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-outline-variant bg-surface-lowest shadow-tonal-lg"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-surface-lowest/95 px-6 py-4 backdrop-blur-xl">
              <div>
                <h3 id="checkout-dialog-title" className="text-lg font-extrabold text-ink">
                  {t.cart.confirmTitle}
                </h3>
                <p className="text-xs font-medium text-ink-muted">999 Premium Tools</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="flex size-10 items-center justify-center rounded-full bg-surface-low text-ink transition hover:bg-primary hover:text-white"
                aria-label={t.cart.close}
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex flex-col gap-5 p-6">
              <div className="rounded-2xl bg-surface-low p-4">
                <h4 className="mb-3 text-xs font-bold text-ink-muted">
                  {t.cart.selectedItems} ({orderItems.length})
                </h4>
                <div className="flex flex-col gap-2">
                  {orderItems.map((item, index) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-surface-lowest px-3.5 py-2.5 text-sm"
                    >
                      <span className="truncate font-semibold text-ink">
                        {index + 1}. {item.productName}
                      </span>
                      <span className="flex-shrink-0 font-mono text-xs font-bold text-primary tabular-nums">
                        {item.isWeight ? `${item.amountGrams} gr` : `${item.quantity} ${t.cart.unitPiece}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-ink">{t.cart.nameLabel}</span>
                  <input
                    type="text"
                    value={form.customerName}
                    onChange={(event) => handleFormChange('customerName', event.target.value)}
                    className="h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                    placeholder={t.cart.namePlaceholder}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-ink">{t.cart.phoneLabel}</span>
                  <input
                    type="tel"
                    value={form.customerPhone}
                    onChange={(event) => handleFormChange('customerPhone', event.target.value)}
                    className="h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 font-mono text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                    placeholder="+998"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">{t.cart.telegramLabel}</span>
                <input
                  type="text"
                  value={form.customerTelegram}
                  onChange={(event) => handleFormChange('customerTelegram', event.target.value)}
                  className="h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                  placeholder="@username"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">
                  {t.contact.address} ({t.common.optional})
                </span>
                {currentUser?.savedAddresses?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {currentUser.savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => handleFormChange('deliveryAddress', addr.address)}
                        className="rounded-full border border-outline-variant bg-surface-low px-3 py-1 text-[11px] font-bold text-ink transition hover:border-gold hover:bg-gold-soft"
                      >
                        {addr.label}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={form.deliveryAddress}
                  onChange={(event) => handleFormChange('deliveryAddress', event.target.value)}
                  className="h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                  placeholder={t.profile?.addressPlaceholder || "To'liq manzil yoki mo'ljal..."}
                />
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">
                  {t.cart.messageLabel}
                </span>
                <textarea
                  value={form.message}
                  onChange={(event) => handleFormChange('message', event.target.value)}
                  rows="4"
                  className="w-full resize-none rounded-xl border border-outline-variant bg-surface-lowest p-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                  placeholder={t.cart.messagePlaceholder}
                />
              </label>

              {error && (
                <div className="rounded-xl bg-primary-container px-4 py-3 text-sm font-semibold text-primary-on-container">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? t.cart.submitting : t.cart.submit}
              </Button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};

export default Cart;
