import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Package, ShieldCheck, Truck } from 'lucide-react';
import * as api from '../api/supabaseApi';
import { useLanguage } from '../i18n/LanguageContext';
import { ORDER_STEPS, formatOrderItemAmount, getOrderStatusInfo } from '../utils/orderHelpers';
import { cn } from '../utils/cn';

const LIMIT_OPTIONS = [5, 8, 10];

const formatRelativeTime = (iso) => {
  if (!iso) return '';
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'hozir';
  if (diffMin < 60) return `${diffMin} daq oldin`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} soat oldin`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} kun oldin`;
};

const RecentOrdersStrip = () => {
  const { t } = useLanguage();
  const [limit, setLimit] = useState(5);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    try {
      const data = await api.getRecentPublicOrders(limit);
      if (Array.isArray(data)) {
        setOrders(data);
      }
    } catch {
      // Keep quiet on storefront if network blips
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 30000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  if (!loading && orders.length === 0) return null;

  return (
    <section className="container mx-auto mt-10 px-4 lg:px-6">
      <div className="tonal-card overflow-hidden rounded-3xl p-5 sm:p-6 md:p-7">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
              <Truck className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
                {t.recentOrders?.title || "So'nggi buyurtmalar"}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>
                  {t.recentOrders?.subtitle || 'Buyurtmachilar shaxsiy maʼlumotlari maxfiy saqlanadi'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            {LIMIT_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setLimit(opt)}
                className={cn(
                  'rounded-full border px-3 py-1 font-mono text-xs font-bold transition',
                  limit === opt
                    ? 'border-obsidian bg-obsidian text-white'
                    : 'border-outline-variant bg-surface-lowest text-ink-muted hover:border-outline hover:text-ink'
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {loading && orders.length === 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface-container" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {orders.map((order) => {
              const info = getOrderStatusInfo(order.status, t);
              const progressPct = Math.max(
                10,
                Math.round(((info.stepIndex + 1) / ORDER_STEPS.length) * 100)
              );

              return (
                <article
                  key={order.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-outline-variant bg-surface-lowest p-4 transition hover:border-gold/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-extrabold text-ink">#{order.id}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-muted">
                        <Clock className="size-3" />
                        <span>{formatRelativeTime(order.created_at)}</span>
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold leading-4',
                        info.badgeClass
                      )}
                    >
                      {order.customer_confirmed && <CheckCircle2 className="size-3" />}
                      <span className="truncate max-w-[110px]">{info.label}</span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    {(order.items || []).slice(0, 2).map((item, idx) => (
                      <div
                        key={`${order.id}-${idx}`}
                        className="flex items-center justify-between gap-2 text-xs text-ink"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Package className="size-3 flex-shrink-0 text-gold" />
                          <span className="truncate font-medium">{item.product_name}</span>
                        </span>
                        <span className="flex-shrink-0 font-mono text-[11px] font-bold text-ink-muted tabular-nums">
                          {formatOrderItemAmount(item)}
                        </span>
                      </div>
                    ))}
                    {order.items_count > 2 && (
                      <p className="text-[11px] font-semibold text-ink-muted">
                        +{order.items_count - 2} {t.recentOrders?.moreItems || 'ta mahsulot'}
                      </p>
                    )}
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        info.stepIndex >= 4 ? 'bg-emerald-500' : info.stepIndex >= 2 ? 'bg-primary' : 'bg-gold'
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default RecentOrdersStrip;
