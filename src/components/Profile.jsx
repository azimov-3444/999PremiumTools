import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FileDown,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { toast } from 'react-toastify';
import SEO from './SEO';
import * as api from '../api/supabaseApi';
import { useLanguage } from '../i18n/LanguageContext';
import {
  ORDER_STEPS,
  formatOrderItemAmount,
  getOrderStatusInfo,
  printOrderReceiptPdf,
} from '../utils/orderHelpers';
import { Button, EmptyState } from './ui/Primitives';
import { cn } from '../utils/cn';

const formatDateTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const Profile = ({ currentUser, onProfileUpdated, onReorder, onNavigate, onLogout }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('orders');

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    firstName: currentUser?.firstName || '',
    lastName: currentUser?.lastName || '',
    phone: currentUser?.phone || '',
    telegram: currentUser?.telegram || '',
    companyName: currentUser?.companyName || '',
  });
  const [addresses, setAddresses] = useState(currentUser?.savedAddresses || []);
  const [newAddress, setNewAddress] = useState({ label: '', address: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [confirmingOrderId, setConfirmingOrderId] = useState(null);

  // Chats state
  const [chats, setChats] = useState([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [loadingChatThread, setLoadingChatThread] = useState(false);

  // Two-Step Verification (2FA) settings state
  const [twoFaForm, setTwoFaForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    hint: currentUser?.twoFaHint || '',
  });
  const [saving2FA, setSaving2FA] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setProfileForm({
      firstName: currentUser.firstName || '',
      lastName: currentUser.lastName || '',
      phone: currentUser.phone || '',
      telegram: currentUser.telegram || '',
      companyName: currentUser.companyName || '',
    });
    setAddresses(currentUser.savedAddresses || []);
  }, [currentUser]);

  const loadOrders = useCallback(async () => {
    try {
      setLoadingOrders(true);
      const data = await api.getMyOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  const loadChats = useCallback(async () => {
    try {
      setLoadingChats(true);
      const data = await api.getMyChats();
      setChats(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    } finally {
      setLoadingChats(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    loadChats();
  }, [loadOrders, loadChats]);

  const handleSaveProfile = async (e) => {
    e?.preventDefault();
    try {
      setSavingProfile(true);
      const updated = await api.updateMyProfile({
        ...profileForm,
        savedAddresses: addresses.map((a) => ({
          id: a.id,
          label: a.label,
          address: a.address,
          is_default: Boolean(a.isDefault),
        })),
      });
      onProfileUpdated?.(updated);
      toast.success(t.profile?.savedSuccess || 'Profil maʼlumotlari saqlandi!');
    } catch (error) {
      toast.error(error?.response?.data?.error || t.common.error);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = () => {
    if (!newAddress.address.trim()) return;
    const item = {
      id: `addr_${Date.now()}`,
      label: newAddress.label.trim() || t.profile?.defaultAddressLabel || 'Manzil',
      address: newAddress.address.trim(),
      isDefault: addresses.length === 0,
    };
    setAddresses((prev) => [...prev, item]);
    setNewAddress({ label: '', address: '' });
  };

  const handleSetDefaultAddress = (id) => {
    setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
  };

  const handleDeleteAddress = (id) => {
    setAddresses((prev) => {
      const next = prev.filter((a) => a.id !== id);
      if (next.length > 0 && !next.some((a) => a.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  };

  const handleConfirmDelivered = async (orderId) => {
    try {
      setConfirmingOrderId(orderId);
      const res = await api.confirmOrderDelivered(orderId);
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      }
      toast.success(t.profile?.confirmSuccess || 'Buyurtma qabul qilingani tasdiqlandi!');
    } catch (error) {
      toast.error(error?.response?.data?.error || t.common.error);
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleOpenChatThread = async (session) => {
    setSelectedChatId(session.id);
    try {
      setLoadingChatThread(true);
      const res = await api.getMyChatMessages(session.id);
      setChatMessages(res?.messages || []);
    } catch {
      toast.error(t.common.error);
    } finally {
      setLoadingChatThread(false);
    }
  };

  const handleContinueInWidget = (session) => {
    if (!session?.session_token) return;
    localStorage.setItem('999pt_chat_session_token', session.session_token);
    window.dispatchEvent(
      new CustomEvent('open-999-chat', { detail: { sessionToken: session.session_token } })
    );
  };

  const handleEnableOrUpdate2FA = async (e) => {
    e.preventDefault();
    if (twoFaForm.newPassword.length < 4) {
      toast.error(t.profile?.twoFaMinLength || "Parol kamida 4 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (twoFaForm.newPassword !== twoFaForm.confirmPassword) {
      toast.error(t.profile?.twoFaMismatch || 'Parollar bir xil emas.');
      return;
    }

    try {
      setSaving2FA(true);
      const updated = await api.updateMy2FA({
        enabled: true,
        currentPassword: twoFaForm.currentPassword || undefined,
        newPassword: twoFaForm.newPassword,
        hint: twoFaForm.hint,
      });
      onProfileUpdated?.(updated);
      setTwoFaForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
        hint: updated.twoFaHint || '',
      });
      toast.success(t.profile?.twoFaEnabledSuccess || 'Ikki bosqichli autentifikatsiya yoqildi!');
    } catch (error) {
      toast.error(error?.response?.data?.error || t.common.error);
    } finally {
      setSaving2FA(false);
    }
  };

  const handleDisable2FA = async () => {
    if (!twoFaForm.currentPassword) {
      toast.error(t.profile?.twoFaCurrentRequired || "O'chirish uchun joriy 2FA parolni kiriting.");
      return;
    }
    try {
      setSaving2FA(true);
      const updated = await api.updateMy2FA({
        enabled: false,
        currentPassword: twoFaForm.currentPassword,
      });
      onProfileUpdated?.(updated);
      setTwoFaForm({ currentPassword: '', newPassword: '', confirmPassword: '', hint: '' });
      toast.info(t.profile?.twoFaDisabledSuccess || "Ikki bosqichli autentifikatsiya o'chirildi.");
    } catch (error) {
      toast.error(error?.response?.data?.error || t.common.error);
    } finally {
      setSaving2FA(false);
    }
  };

  const inputClass =
    'h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10';

  const tabs = [
    { id: 'orders', label: t.profile?.tabOrders || 'Buyurtmalarim', icon: Package, count: orders.length },
    { id: 'profile', label: t.profile?.tabInfo || 'Shaxsiy maʼlumotlar', icon: User },
    { id: 'chats', label: t.profile?.tabChats || 'Mening chatlarim', icon: MessageCircle, count: chats.length },
    { id: 'security', label: t.profile?.tabSecurity || 'Xavfsizlik (2FA)', icon: ShieldCheck },
  ];

  return (
    <main className="min-h-screen bg-surface py-8 md:py-12">
      <SEO title={t.profile?.title || 'Shaxsiy kabinet'} />

      <div className="container mx-auto max-w-5xl px-4 lg:px-6">
        {/* Header Card */}
        <section className="relative mb-6 overflow-hidden rounded-3xl bg-obsidian p-6 text-white shadow-tonal-md sm:p-8">
          <div className="atelier-grid pointer-events-none absolute inset-0 opacity-60" />
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex size-14 flex-shrink-0 items-center justify-center rounded-2xl bg-obsidian-elevated font-mono text-lg font-extrabold text-gold ring-1 ring-gold/45">
                {(currentUser?.firstName?.[0] || 'M').toUpperCase()}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
                  {[currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ') ||
                    t.profile?.title ||
                    'Shaxsiy kabinet'}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/70">
                  {['moderator', 'admin', 'super_admin'].includes(currentUser?.role) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-2.5 py-0.5 font-bold text-gold ring-1 ring-gold/40">
                      <ShieldCheck className="size-3" />
                      {currentUser.role === 'super_admin'
                        ? 'Super Admin'
                        : currentUser.role === 'admin'
                        ? 'Admin'
                        : 'Moderator'}
                    </span>
                  )}
                  {currentUser?.companyName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-white">
                      <Building2 className="size-3 text-gold" />
                      {currentUser.companyName}
                    </span>
                  )}
                  {currentUser?.phone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="size-3 text-gold" />
                      {currentUser.phone}
                    </span>
                  )}
                  {currentUser?.telegramChatId && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-bold text-emerald-300">
                      <Send className="size-3" />
                      {t.profile?.telegramConnected || 'Telegram ulangan'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {['moderator', 'admin', 'super_admin'].includes(currentUser?.role) && (
                <Button variant="primary" size="sm" onClick={() => onNavigate?.('admin')}>
                  <ShieldCheck className="size-4" />
                  <span>{t.navbar.adminPanel}</span>
                </Button>
              )}
              <Button variant="glass" size="sm" onClick={() => onNavigate?.('catalog')}>
                {t.navbar.catalog}
              </Button>
              <Button variant="outline" size="sm" onClick={onLogout} className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white">
                {t.navbar.logout}
              </Button>
            </div>
          </div>
        </section>

        {/* Tab Bar */}
        <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex h-11 flex-shrink-0 items-center gap-2 rounded-full border px-5 text-sm font-bold transition-all',
                  active
                    ? 'border-obsidian bg-obsidian text-white shadow-tonal-sm'
                    : 'border-outline-variant bg-surface-lowest text-ink-muted hover:border-outline hover:text-ink'
                )}
              >
                <Icon className="size-4" />
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 font-mono text-[11px]',
                      active ? 'bg-gold text-obsidian' : 'bg-surface-low text-ink'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Orders */}
        {activeTab === 'orders' && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ink">
                {t.profile?.tabOrders || 'Buyurtmalarim'} ({orders.length})
              </h2>
              <button
                type="button"
                onClick={loadOrders}
                className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3.5 py-1.5 text-xs font-bold text-ink-muted transition hover:border-outline hover:text-ink"
              >
                <RefreshCw className="size-3.5" />
                <span>{t.profile?.refresh || 'Yangilash'}</span>
              </button>
            </div>

            {loadingOrders ? (
              <div className="flex flex-col gap-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-44 animate-pulse rounded-3xl bg-surface-container" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <EmptyState
                icon={Package}
                title={t.profile?.noOrders || "Hali buyurtmalaringiz yo'q"}
                description={
                  t.profile?.noOrdersDesc ||
                  'Katalogdan kerakli uskunalarni tanlab birinchi buyurtmangizni rasmiylashtiring.'
                }
                actionLabel={t.cart.goCatalog}
                onAction={() => onNavigate?.('catalog')}
              />
            ) : (
              orders.map((order) => {
                const info = getOrderStatusInfo(order.status, t);
                const canConfirm =
                  !order.customer_confirmed && ['delivered', 'shipped'].includes(order.status);

                return (
                  <article key={order.id} className="tonal-card flex flex-col gap-5 rounded-3xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-mono text-lg font-extrabold text-ink">
                            #{order.id}
                          </h3>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold',
                              info.badgeClass
                            )}
                          >
                            {order.customer_confirmed && <CheckCircle2 className="size-3.5" />}
                            {info.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-ink-muted">
                          {formatDateTime(order.created_at)}
                          {order.handled_by ? ` · ${t.profile?.manager || 'Menejer'}: ${order.handled_by}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {canConfirm && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={confirmingOrderId === order.id}
                            onClick={() => handleConfirmDelivered(order.id)}
                          >
                            <CheckCircle2 className="size-4" />
                            <span>
                              {confirmingOrderId === order.id
                                ? t.cart.submitting
                                : t.profile?.confirmReceived || 'Keldi / Qabul qildim'}
                            </span>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onReorder?.(order.items)}
                        >
                          <RotateCcw className="size-3.5" />
                          <span>{t.profile?.reorder || 'Qayta buyurtma'}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => printOrderReceiptPdf(order, t)}
                        >
                          <FileDown className="size-4" />
                          <span>PDF</span>
                        </Button>
                      </div>
                    </div>

                    {/* Visual Status Stepper */}
                    {!info.isCancelled && (
                      <div className="overflow-x-auto pb-1">
                        <div className="grid min-w-[540px] grid-cols-6 gap-2">
                          {ORDER_STEPS.map((stepKey, idx) => {
                            const done = idx <= info.stepIndex;
                            const current = idx === info.stepIndex;
                            return (
                              <div key={stepKey} className="flex flex-col items-center gap-1.5 text-center">
                                <div className="flex w-full items-center">
                                  <div
                                    className={cn(
                                      'h-1 flex-1 rounded-full',
                                      idx === 0 ? 'invisible' : done ? 'bg-emerald-500' : 'bg-surface-container'
                                    )}
                                  />
                                  <span
                                    className={cn(
                                      'flex size-7 flex-shrink-0 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold transition',
                                      done
                                        ? 'border-emerald-500 bg-emerald-500 text-white'
                                        : 'border-outline-variant bg-surface-lowest text-ink-muted',
                                      current && 'ring-4 ring-emerald-500/20'
                                    )}
                                  >
                                    {done ? <CheckCircle2 className="size-3.5" /> : idx + 1}
                                  </span>
                                  <div
                                    className={cn(
                                      'h-1 flex-1 rounded-full',
                                      idx === ORDER_STEPS.length - 1
                                        ? 'invisible'
                                        : idx < info.stepIndex
                                        ? 'bg-emerald-500'
                                        : 'bg-surface-container'
                                    )}
                                  />
                                </div>
                                <span
                                  className={cn(
                                    'text-[10px] font-bold leading-tight',
                                    current ? 'text-ink' : done ? 'text-emerald-700' : 'text-ink-muted'
                                  )}
                                >
                                  {t.orderStatus?.[stepKey] || stepKey}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Order Items */}
                    <div className="rounded-2xl bg-surface-low p-3.5">
                      <div className="flex flex-col gap-2">
                        {(order.items || []).map((item, idx) => (
                          <div
                            key={`${order.id}-${idx}`}
                            className="flex items-center justify-between gap-3 rounded-xl bg-surface-lowest px-3.5 py-2 text-sm"
                          >
                            <span className="truncate font-semibold text-ink">
                              {idx + 1}. {item.product_name}
                            </span>
                            <span className="flex-shrink-0 font-mono text-xs font-bold text-primary tabular-nums">
                              {formatOrderItemAmount(item)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {order.delivery_address && (
                        <p className="mt-2.5 flex items-center gap-1.5 px-1 text-xs font-medium text-ink-muted">
                          <Truck className="size-3.5 text-gold" />
                          <span>{order.delivery_address}</span>
                        </p>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        )}

        {/* Tab 2: Personal Info & Saved Addresses */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="grid gap-6 lg:grid-cols-2">
            <section className="tonal-card flex flex-col gap-4 rounded-3xl p-6">
              <h2 className="text-lg font-extrabold text-ink">
                {t.profile?.tabInfo || 'Shaxsiy maʼlumotlar'}
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">{t.login.firstName}</span>
                  <input
                    type="text"
                    value={profileForm.firstName}
                    onChange={(e) => setProfileForm((p) => ({ ...p, firstName: e.target.value }))}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">{t.login.lastName}</span>
                  <input
                    type="text"
                    value={profileForm.lastName}
                    onChange={(e) => setProfileForm((p) => ({ ...p, lastName: e.target.value }))}
                    className={inputClass}
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-ink">{t.contact.phone}</span>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+998 90 123 45 67"
                  className={cn(inputClass, 'font-mono')}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-ink">Telegram @username</span>
                <input
                  type="text"
                  value={profileForm.telegram}
                  onChange={(e) => setProfileForm((p) => ({ ...p, telegram: e.target.value }))}
                  placeholder="@username"
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-ink">
                  {t.profile?.companyLabel || 'Ustaxona / Kompaniya nomi'}
                </span>
                <input
                  type="text"
                  value={profileForm.companyName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, companyName: e.target.value }))}
                  placeholder={t.profile?.companyPlaceholder || 'Masalan: Gold Master Atelier'}
                  className={inputClass}
                />
              </label>

              <p className="text-xs font-medium text-ink-muted">
                {t.profile?.autoFillHint ||
                  'Bu maʼlumotlar Savatcha va Jonli Chatda avtomatik to‘ldiriladi.'}
              </p>

              <Button type="submit" variant="primary" size="lg" disabled={savingProfile} className="mt-1">
                <Save className="size-4" />
                <span>{savingProfile ? t.common.loading : t.admin.save}</span>
              </Button>
            </section>

            <section className="tonal-card flex flex-col gap-4 rounded-3xl p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
                <MapPin className="size-5 text-primary" />
                <span>{t.profile?.addressesTitle || 'Saqlangan manzillar'}</span>
              </h2>

              <div className="flex flex-col gap-2.5">
                {addresses.length === 0 ? (
                  <p className="rounded-2xl bg-surface-low p-4 text-xs font-medium text-ink-muted">
                    {t.profile?.noAddresses || "Hali manzil saqlanmagan."}
                  </p>
                ) : (
                  addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={cn(
                        'flex items-start justify-between gap-3 rounded-2xl border p-3.5',
                        addr.isDefault
                          ? 'border-gold/60 bg-gold-soft/40'
                          : 'border-outline-variant bg-surface-lowest'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-ink">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-white">
                              <Star className="size-2.5 fill-current" />
                              {t.profile?.defaultBadge || 'Asosiy'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-5 text-ink-muted">{addr.address}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className="flex size-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-gold-soft hover:text-[#7C5A18]"
                            title={t.profile?.setDefault || 'Asosiy qilish'}
                          >
                            <Star className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="flex size-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-primary-container hover:text-primary"
                          title={t.admin.delete}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-auto flex flex-col gap-2.5 border-t border-outline-variant pt-4">
                <input
                  type="text"
                  value={newAddress.label}
                  onChange={(e) => setNewAddress((a) => ({ ...a, label: e.target.value }))}
                  placeholder={t.profile?.addressLabelPlaceholder || 'Nomi (masalan: Ustaxona, Uy)'}
                  className={inputClass}
                />
                <input
                  type="text"
                  value={newAddress.address}
                  onChange={(e) => setNewAddress((a) => ({ ...a, address: e.target.value }))}
                  placeholder={t.profile?.addressPlaceholder || "To'liq manzil yoki mo'ljal..."}
                  className={inputClass}
                />
                <Button type="button" variant="outline" size="md" onClick={handleAddAddress}>
                  <Plus className="size-4" />
                  <span>{t.profile?.addAddress || "Manzil qo'shish"}</span>
                </Button>
                <p className="text-[11px] text-ink-muted">
                  {t.profile?.saveAddressHint ||
                    "Yangi manzil qo'shgandan keyin chapdagi 'Saqlash' tugmasini bosing."}
                </p>
              </div>
            </section>
          </form>
        )}

        {/* Tab 3: Chat History */}
        {activeTab === 'chats' && (
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <div className="tonal-card flex max-h-[540px] flex-col overflow-hidden rounded-3xl">
              <div className="border-b border-outline-variant px-5 py-4">
                <h2 className="text-sm font-extrabold text-ink">
                  {t.profile?.tabChats || 'Mening chatlarim'} ({chats.length})
                </h2>
              </div>
              <div className="scrollbar-soft flex-1 overflow-y-auto">
                {loadingChats ? (
                  <div className="py-12 text-center text-xs text-ink-muted">{t.common.loading}</div>
                ) : chats.length === 0 ? (
                  <div className="p-6 text-center text-xs text-ink-muted">
                    {t.profile?.noChats || 'Hozircha murojaatlar tarixi yo‘q.'}
                  </div>
                ) : (
                  chats.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleOpenChatThread(s)}
                      className={cn(
                        'flex w-full flex-col gap-1 border-b border-outline-variant/60 px-4 py-3.5 text-left transition',
                        selectedChatId === s.id ? 'bg-primary-container/60' : 'hover:bg-surface-low'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-ink">
                          Chat #{s.id}
                        </span>
                        <span className="text-[10px] font-medium text-ink-muted">
                          {formatDateTime(s.last_message_at)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-ink-muted">{s.last_message_text || '—'}</p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="tonal-card flex h-[540px] flex-col overflow-hidden rounded-3xl">
              {!selectedChatId ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                  <MessageCircle className="size-10 text-ink-muted/60" />
                  <p className="text-sm font-bold text-ink">
                    {t.profile?.selectChat || "Chapdan chatni tanlang"}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-outline-variant bg-obsidian px-5 py-3.5 text-white">
                    <span className="font-mono text-sm font-bold">Chat #{selectedChatId}</span>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const s = chats.find((c) => c.id === selectedChatId);
                        handleContinueInWidget(s);
                      }}
                    >
                      <MessageCircle className="size-3.5" />
                      <span>{t.profile?.continueChat || 'Chatda davom ettirish'}</span>
                    </Button>
                  </div>
                  <div className="scrollbar-soft flex flex-1 flex-col gap-3 overflow-y-auto p-4">
                    {loadingChatThread ? (
                      <div className="py-12 text-center text-xs text-ink-muted">{t.common.loading}</div>
                    ) : (
                      chatMessages.map((msg) => {
                        const isCustomer = msg.sender === 'customer';
                        if (msg.is_deleted) return null;
                        return (
                          <div
                            key={msg.id}
                            className={cn('flex flex-col gap-1', isCustomer ? 'items-end' : 'items-start')}
                          >
                            {!isCustomer && (
                              <span className="px-1 text-[10px] font-bold text-ink-muted">
                                {msg.admin_name || '999 Mutaxassis'}
                              </span>
                            )}
                            <div
                              className={cn(
                                'max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm',
                                isCustomer
                                  ? 'rounded-br-md bg-obsidian text-white'
                                  : 'rounded-bl-md border border-outline-variant bg-surface-lowest text-ink'
                              )}
                            >
                              {msg.product?.name && (
                                <p className="mb-1 text-[11px] font-bold text-gold">
                                  🔧 {msg.product.name}
                                </p>
                              )}
                              <p className="whitespace-pre-wrap break-words text-[13px]">{msg.text}</p>
                            </div>
                            <span className="px-1 font-mono text-[10px] text-ink-muted">
                              {formatDateTime(msg.created_at)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Security / Two-Step Verification (2FA) */}
        {activeTab === 'security' && (
          <section className="mx-auto max-w-xl">
            <form onSubmit={handleEnableOrUpdate2FA} className="tonal-card flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex size-12 flex-shrink-0 items-center justify-center rounded-2xl',
                      currentUser?.twoFaEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-surface-low text-ink-muted'
                    )}
                  >
                    <ShieldCheck className="size-6" />
                  </span>
                  <div>
                    <h2 className="text-lg font-extrabold text-ink">
                      {t.profile?.twoFaTitle || 'Ikki bosqichli autentifikatsiya (2FA)'}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      {t.profile?.twoFaDesc ||
                        "Telegram orqali kirgandan keyin qo'shimcha parol so'raladi. Ayniqsa adminlar uchun tavsiya etiladi."}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-bold',
                    currentUser?.twoFaEnabled
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-surface-low text-ink-muted'
                  )}
                >
                  {currentUser?.twoFaEnabled
                    ? t.profile?.twoFaStatusOn || 'Yoqilgan'
                    : t.profile?.twoFaStatusOff || "O'chirilgan"}
                </span>
              </div>

              {currentUser?.twoFaEnabled && (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">
                    {t.profile?.twoFaCurrentLabel || 'Joriy 2FA parol'}
                  </span>
                  <input
                    type="password"
                    value={twoFaForm.currentPassword}
                    onChange={(e) => setTwoFaForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    className={inputClass}
                    placeholder="••••••••"
                  />
                </label>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">
                    {currentUser?.twoFaEnabled
                      ? t.profile?.twoFaNewLabel || 'Yangi 2FA parol'
                      : t.profile?.twoFaSetLabel || '2FA parol o‘rnating'}
                  </span>
                  <input
                    type="password"
                    value={twoFaForm.newPassword}
                    onChange={(e) => setTwoFaForm((f) => ({ ...f, newPassword: e.target.value }))}
                    className={inputClass}
                    placeholder="••••••••"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-ink">
                    {t.profile?.twoFaConfirmLabel || 'Parolni takrorlang'}
                  </span>
                  <input
                    type="password"
                    value={twoFaForm.confirmPassword}
                    onChange={(e) => setTwoFaForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    className={inputClass}
                    placeholder="••••••••"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-ink">
                  {t.profile?.twoFaHintLabel || 'Parol eslatmasi (ixtiyoriy)'}
                </span>
                <input
                  type="text"
                  value={twoFaForm.hint}
                  onChange={(e) => setTwoFaForm((f) => ({ ...f, hint: e.target.value }))}
                  className={inputClass}
                  placeholder={t.profile?.twoFaHintPlaceholder || "Masalan: tug'ilgan yil emas"}
                />
              </label>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Button type="submit" variant="primary" size="lg" disabled={saving2FA} className="flex-1">
                  <Save className="size-4" />
                  <span>
                    {saving2FA
                      ? t.common.loading
                      : currentUser?.twoFaEnabled
                      ? t.profile?.twoFaUpdateBtn || 'Parolni yangilash'
                      : t.profile?.twoFaEnableBtn || '2FA ni yoqish'}
                  </span>
                </Button>

                {currentUser?.twoFaEnabled && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={saving2FA}
                    onClick={handleDisable2FA}
                  >
                    {t.profile?.twoFaDisableBtn || "O'chirish"}
                  </Button>
                )}
              </div>
            </form>
          </section>
        )}
      </div>
    </main>
  );
};

export default Profile;
