import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageCircle,
  Package,
  Search,
  Send,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useLanguage } from '../i18n/LanguageContext';
import { getProductImages } from '../utils/productImages';
import * as api from '../api/supabaseApi';
import { cn } from '../utils/cn';
import {
  applyOptimisticReaction,
  MessageActionBar,
  QuotedReplyBlock,
  ReactionBadges,
  ReactionPickerBar,
  ReadReceiptIcon,
} from './ui/ChatReactions';

const CHAT_TOKEN_KEY = '999pt_chat_session_token';
const CHAT_PROFILE_KEY = '999pt_chat_customer_profile';

const buildFaqChips = (t) => [
  { id: 'price', label: t.chat.faq.price, text: (p) => (p ? `${p.name} — ${t.chat.faq.price}` : t.chat.faq.price) },
  { id: 'stock', label: t.chat.faq.stock, text: (p) => (p ? `${p.name} — ${t.chat.faq.stock}` : t.chat.faq.stock) },
  { id: 'delivery', label: t.chat.faq.delivery, text: () => t.chat.faq.deliveryText },
  { id: 'warranty', label: t.chat.faq.warranty, text: (p) => (p ? `${p.name} — ${t.chat.faq.warranty}` : t.chat.faq.warranty) },
  { id: 'payment', label: t.chat.faq.payment, text: () => t.chat.faq.paymentText },
];

const formatTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

const readStoredProfile = () => {
  try {
    const raw = localStorage.getItem(CHAT_PROFILE_KEY);
    return raw ? JSON.parse(raw) : { name: '', phone: '', telegram: '' };
  } catch {
    return { name: '', phone: '', telegram: '' };
  }
};

const ChatWidget = ({ products = [], currentUser = null }) => {
  const { t, language } = useLanguage();
  const faqChips = useMemo(() => buildFaqChips(t), [t]);
  const [isOpen, setIsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerVisibleCount, setPickerVisibleCount] = useState(40);
  const [sessionToken, setSessionToken] = useState(() => localStorage.getItem(CHAT_TOKEN_KEY) || '');
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [attachedProduct, setAttachedProduct] = useState(null);
  const [sending, setSending] = useState(false);
  const [profile, setProfile] = useState(() => {
    const saved = readStoredProfile();
    if (!saved.name && currentUser?.firstName) {
      return {
        ...saved,
        name: [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' '),
      };
    }
    return saved;
  });
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const lastMessageIdRef = useRef(0);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const getProductSnapshot = useCallback(
    (product) => {
      if (!product) return null;
      const name =
        product[`name${language === 'uz' ? 'Uz' : language === 'ru' ? 'Ru' : 'En'}`] ||
        product.name ||
        '';
      const image = getProductImages(product)[0]?.url || '';
      return {
        id: product.id,
        name,
        image,
        brand: product.brand || '',
      };
    },
    [language]
  );

  // Scroll to bottom when new messages appear or chat opens
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  // Update latest message ID tracker
  useEffect(() => {
    if (messages.length > 0) {
      lastMessageIdRef.current = messages[messages.length - 1].id || 0;
    }
  }, [messages]);

  // Auto-fill customer contact profile when logged in
  useEffect(() => {
    if (!currentUser) return;
    setProfile((prev) => ({
      name: prev.name || [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' '),
      phone: prev.phone || currentUser.phone || '',
      telegram: prev.telegram || currentUser.telegram || '',
    }));
  }, [currentUser]);

  // Listen for global event from ProductModal or Profile "Chatda davom ettirish"
  useEffect(() => {
    const handleOpenEvent = (event) => {
      const product = event.detail?.product || null;
      const nextToken = event.detail?.sessionToken || '';
      if (nextToken && nextToken !== sessionToken) {
        localStorage.setItem(CHAT_TOKEN_KEY, nextToken);
        setSessionToken(nextToken);
        setMessages([]);
        lastMessageIdRef.current = 0;
      }
      if (product) {
        setAttachedProduct(getProductSnapshot(product));
      }
      setPickerOpen(false);
      setIsOpen(true);
      setTimeout(() => inputRef.current?.focus(), 180);
    };

    window.addEventListener('open-999-chat', handleOpenEvent);
    return () => window.removeEventListener('open-999-chat', handleOpenEvent);
  }, [getProductSnapshot, sessionToken]);

  // Initial load + smart polling (4s when open, 20s when closed with active session)
  const syncSession = useCallback(
    async ({ full = false } = {}) => {
      if (!sessionToken) return;
      try {
        const afterId = full ? 0 : lastMessageIdRef.current;
        const data = await api.getCustomerChatSession(sessionToken, afterId);
        if (data?.session) {
          setSession(data.session);
          if (isOpen) {
            setUnreadCount(0);
            if (data.session.unread_customer > 0) {
              api.markCustomerChatRead(sessionToken).catch(() => {});
            }
          } else {
            setUnreadCount(data.session.unread_customer || 0);
          }
        }
        const updatesMap = data?.messageUpdates || null;
        const reactionsMap = data?.reactionsByMessage || null;
        if ((Array.isArray(data?.messages) && data.messages.length > 0) || updatesMap || reactionsMap) {
          setMessages((prev) => {
            let next = full && Array.isArray(data?.messages) ? data.messages : prev;
            if (!full && Array.isArray(data?.messages) && data.messages.length > 0) {
              const existingIds = new Set(prev.map((m) => m.id));
              const fresh = data.messages.filter((m) => !existingIds.has(m.id));
              if (fresh.length > 0) next = [...prev, ...fresh];
            }
            let changed = next !== prev;
            const synced = next.map((m) => {
              const upd = updatesMap?.[m.id];
              if (upd) {
                const sameRx = JSON.stringify(upd.reactions || []) === JSON.stringify(m.reactions || []);
                const sameText = upd.text === m.text;
                const sameEdited = (upd.edited_at || null) === (m.edited_at || null);
                const sameDeleted = Boolean(upd.is_deleted) === Boolean(m.is_deleted);
                if (!sameRx || !sameText || !sameEdited || !sameDeleted) {
                  changed = true;
                  return {
                    ...m,
                    reactions: upd.reactions || [],
                    text: upd.text,
                    edited_at: upd.edited_at || null,
                    is_deleted: Boolean(upd.is_deleted),
                    ...(upd.is_deleted ? { product: null } : {}),
                  };
                }
                return m;
              }
              if (reactionsMap && reactionsMap[m.id]) {
                if (JSON.stringify(reactionsMap[m.id]) !== JSON.stringify(m.reactions || [])) {
                  changed = true;
                  return { ...m, reactions: reactionsMap[m.id] };
                }
              }
              return m;
            });
            return changed ? synced : prev;
          });
        }
      } catch (err) {
        if (err?.response?.status === 404) {
          localStorage.removeItem(CHAT_TOKEN_KEY);
          setSessionToken('');
          setSession(null);
          setMessages([]);
        }
      }
    },
    [sessionToken, isOpen]
  );

  useEffect(() => {
    if (!sessionToken) return undefined;
    syncSession({ full: messages.length === 0 });
    const interval = setInterval(() => syncSession({ full: false }), isOpen ? 4000 : 20000);
    return () => clearInterval(interval);
  }, [sessionToken, isOpen, syncSession, messages.length]);

  // Clear unread when opening chat
  useEffect(() => {
    if (isOpen && sessionToken && unreadCount > 0) {
      setUnreadCount(0);
      api.markCustomerChatRead(sessionToken).catch(() => {});
    }
  }, [isOpen, sessionToken, unreadCount]);

  // All matching products across the full catalog (1,529+ items)
  const pickerMatches = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const name = `${p.nameUz || ''} ${p.nameRu || ''} ${p.nameEn || ''} ${p.name || ''} ${p.brand || ''} ${p.id || ''}`.toLowerCase();
      return name.includes(q);
    });
  }, [products, pickerQuery]);

  const pickerResults = useMemo(
    () => pickerMatches.slice(0, pickerVisibleCount),
    [pickerMatches, pickerVisibleCount]
  );

  // Reset visible slice when search changes or picker opens
  useEffect(() => {
    setPickerVisibleCount(40);
  }, [pickerQuery, pickerOpen]);

  const handlePickerScroll = (e) => {
    const el = e.currentTarget;
    if (pickerVisibleCount < pickerMatches.length && el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
      setPickerVisibleCount((prev) => Math.min(prev + 40, pickerMatches.length));
    }
  };

  const performSend = async ({ text, product = attachedProduct, customProfile = profile }) => {
    const cleanText = String(text || '').trim();
    if (!cleanText && !product) return;

    // Require name + phone/telegram on very first message so admins can always respond
    const hasContact = Boolean(
      (customProfile.name || '').trim() &&
        ((customProfile.phone || '').trim() || (customProfile.telegram || '').trim())
    );

    if (!sessionToken && !hasContact) {
      setPendingAction({ text: cleanText, product });
      setShowProfileForm(true);
      return;
    }

    try {
      setSending(true);
      const data = await api.sendCustomerChatMessage({
        sessionToken: sessionToken || undefined,
        customerName: (customProfile.name || '').trim() || 'Mehmon',
        customerPhone: (customProfile.phone || '').trim(),
        customerTelegram: (customProfile.telegram || '').trim(),
        pageUrl: window.location.pathname + window.location.search,
        text: cleanText,
        product: product || null,
        replyTo: replyingTo || null,
      });

      if (data?.session?.session_token) {
        localStorage.setItem(CHAT_TOKEN_KEY, data.session.session_token);
        setSessionToken(data.session.session_token);
        setSession(data.session);
      }

      if (data?.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      }

      setDraft('');
      setAttachedProduct(null);
      setReplyingTo(null);
      setShowProfileForm(false);
      setPendingAction(null);
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Xabar yuborishda xatolik yuz berdi.');
    } finally {
      setSending(false);
    }
  };

  const handleProfileSubmit = (e) => {
    e.preventDefault();
    const cleanName = (profile.name || '').trim();
    const cleanPhone = (profile.phone || '').trim();
    const cleanTg = (profile.telegram || '').trim();

    if (!cleanName || (!cleanPhone && !cleanTg)) {
      toast.error(t.chat.contactError);
      return;
    }

    const saved = { name: cleanName, phone: cleanPhone, telegram: cleanTg };
    setProfile(saved);
    localStorage.setItem(CHAT_PROFILE_KEY, JSON.stringify(saved));

    if (pendingAction) {
      performSend({ ...pendingAction, customProfile: saved });
    } else {
      setShowProfileForm(false);
    }
  };

  const handleToggleReaction = async (messageId, emoji) => {
    if (!sessionToken || !messageId) return;
    setActiveReactionMsgId(null);

    // Optimistic Telegram-instant feedback
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              reactions: applyOptimisticReaction(m.reactions, {
                emoji,
                actor: 'customer',
                label: profile.name || 'Mijoz',
              }),
            }
          : m
      )
    );

    try {
      const res = await api.toggleChatMessageReaction(messageId, {
        emoji,
        sessionToken,
        role: 'customer',
      });
      if (Array.isArray(res?.reactions)) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m))
        );
      }
    } catch {
      syncSession({ full: false });
    }
  };

  const handleCopyMessage = async (msg) => {
    const content = [msg.product?.name, msg.text].filter(Boolean).join(' — ');
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msg.id);
      toast.success('Nusxalandi!');
      setTimeout(() => setCopiedMsgId((cur) => (cur === msg.id ? null : cur)), 1600);
    } catch {
      toast.error("Nusxalab bo'lmadi");
    }
  };

  const handleStartReply = (msg) => {
    setEditingMsg(null);
    setReplyingTo({
      id: msg.id,
      sender: msg.sender,
      senderName: msg.sender === 'admin' ? (msg.admin_name || '999 Mutaxassis') : (profile.name || 'Siz'),
      text: msg.text || msg.product?.name || '',
    });
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleStartEdit = (msg) => {
    setReplyingTo(null);
    setEditingMsg(msg);
    setDraft(msg.text || '');
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleDeleteMessage = async (msg) => {
    if (!sessionToken) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_deleted: true, text: '', product: null, reactions: [] } : m))
    );
    try {
      await api.deleteChatMessage(msg.id, { sessionToken, role: 'customer' });
      toast.info("Xabar o'chirildi");
    } catch (error) {
      toast.error(error?.response?.data?.error || "O'chirib bo'lmadi");
      syncSession({ full: true });
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (editingMsg) {
      const clean = draft.trim();
      if (!clean) return;
      try {
        setSending(true);
        const res = await api.editChatMessage(editingMsg.id, {
          text: clean,
          sessionToken,
          role: 'customer',
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id
              ? { ...m, text: res?.message?.text || clean, edited_at: res?.message?.edited_at || new Date().toISOString() }
              : m
          )
        );
        setEditingMsg(null);
        setDraft('');
      } catch (error) {
        toast.error(error?.response?.data?.error || 'Tahrirlab bo‘lmadi');
      } finally {
        setSending(false);
      }
      return;
    }
    performSend({ text: draft, product: attachedProduct });
  };

  const scrollToMessage = (id) => {
    const el = document.getElementById(`chat-msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-gold/60', 'rounded-2xl');
      setTimeout(() => el.classList.remove('ring-2', 'ring-gold/60', 'rounded-2xl'), 1100);
    }
  };

  const lastAdminMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender === 'admin') return messages[i].id;
    }
    return 0;
  }, [messages]);

  return (
    <>
      {/* Floating Concierge Button (positioned safely above mobile bottom navigation) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="999 Premium Tools Chat"
          className="fixed bottom-[calc(5.35rem+env(safe-area-inset-bottom))] right-4 z-[60] flex items-center gap-2.5 rounded-full border border-gold/45 bg-obsidian px-4 py-3 text-white shadow-[0_14px_34px_rgba(18,19,22,0.32)] transition-all duration-200 ease-m3-emphasized hover:scale-[1.03] hover:bg-obsidian-elevated active:scale-[0.97] lg:bottom-6 lg:right-6"
        >
          <span className="relative flex size-9 items-center justify-center rounded-full bg-gold/20 text-gold">
            <MessageCircle className="size-5 stroke-[2.1]" />
            <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-obsidian" />
          </span>
          <span className="hidden flex-col items-start pr-1 text-left sm:flex">
            <span className="text-xs font-extrabold leading-none tracking-tight text-white">
              {t.chat.buttonTitle}
            </span>
            <span className="mt-1 text-[10px] font-medium leading-none text-white/65">
              {t.chat.buttonSub}
            </span>
          </span>

          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5 font-mono text-[11px] font-bold leading-[22px] text-white ring-2 ring-surface">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Backdrop on mobile */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-[70] bg-obsidian/45 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Floating Unique Atelier Concierge Window */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="999 Premium Tools onlayn chat"
          className={cn(
            'fixed bottom-0 left-0 right-0 z-[80] flex h-[86dvh] flex-col overflow-hidden rounded-t-3xl border border-obsidian-border/30 bg-surface shadow-[0_-12px_50px_rgba(18,19,22,0.3)]',
            'lg:bottom-6 lg:left-auto lg:right-6 lg:h-[620px] lg:max-h-[calc(100vh-3rem)] lg:w-[400px] lg:rounded-3xl lg:shadow-[0_24px_70px_rgba(18,19,22,0.28)]'
          )}
        >
          {/* Obsidian & Gold Atelier Header */}
          <header className="relative flex flex-shrink-0 items-center justify-between gap-3 overflow-hidden bg-obsidian px-4 py-3.5 text-white">
            <div className="atelier-grid pointer-events-none absolute inset-0 opacity-60" />
            <div className="relative z-10 flex min-w-0 items-center gap-3">
              <div className="relative flex size-10 flex-shrink-0 items-center justify-center rounded-xl bg-obsidian-elevated font-mono text-xs font-bold text-gold ring-1 ring-gold/45">
                999
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-obsidian" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold tracking-tight text-white">
                  {t.chat.headerTitle}
                </h2>
                <p className="truncate text-[11px] font-medium text-white/65">
                  {session ? `Chat #${session.id} • ${t.chat.connected}` : t.chat.quickReply}
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPickerOpen((v) => !v);
                  setShowProfileForm(false);
                }}
                title="Uskuna tanlash"
                className={cn(
                  'flex size-9 items-center justify-center rounded-full border transition',
                  pickerOpen
                    ? 'border-gold bg-gold text-obsidian'
                    : 'border-white/15 bg-white/8 text-white/90 hover:bg-white/15'
                )}
              >
                <Wrench className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Chatni yopish"
                className="flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/90 transition hover:bg-primary hover:border-primary"
              >
                <X className="size-4" />
              </button>
            </div>
          </header>

          {/* Product Picker Drawer */}
          {pickerOpen ? (
            <div className="flex flex-1 flex-col overflow-hidden bg-surface">
              <div className="border-b border-outline-variant bg-surface-lowest p-3">
                <div className="flex items-center justify-between gap-2 pb-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Package className="size-4 text-gold" />
                    <span>
                      {t.chat.pickerTitle} ({pickerMatches.length} / {products.length})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {t.common.close}
                  </button>
                </div>
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3 size-4 text-ink-muted" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder={t.chat.pickerPlaceholder}
                    className="h-10 w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 text-sm font-medium text-ink outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
                    autoFocus
                  />
                </div>
              </div>

              <div
                onScroll={handlePickerScroll}
                className="scrollbar-soft flex-1 overflow-y-auto p-3"
              >
                {pickerResults.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {pickerResults.map((prod) => {
                      const snap = getProductSnapshot(prod);
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => {
                            setAttachedProduct(snap);
                            setPickerOpen(false);
                            setPickerQuery('');
                            setTimeout(() => inputRef.current?.focus(), 100);
                          }}
                          className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-lowest p-2.5 text-left transition hover:border-gold"
                        >
                          <div className="flex size-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-outline-variant/60 bg-white">
                            {snap.image ? (
                              <img
                                src={snap.image}
                                alt={snap.name}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-contain p-1"
                              />
                            ) : (
                              <Package className="size-5 text-ink-muted" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-bold leading-snug text-ink">
                              {snap.name}
                            </p>
                            {snap.brand && (
                              <p className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
                                {snap.brand}
                              </p>
                            )}
                          </div>
                          <span className="flex-shrink-0 rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-bold text-[#7C5A18]">
                            {t.chat.select}
                          </span>
                        </button>
                      );
                    })}

                    {pickerVisibleCount < pickerMatches.length && (
                      <button
                        type="button"
                        onClick={() =>
                          setPickerVisibleCount((prev) => Math.min(prev + 60, pickerMatches.length))
                        }
                        className="mt-1 h-10 w-full rounded-xl border border-outline-variant bg-surface-lowest text-xs font-bold text-ink transition hover:border-gold hover:text-[#7C5A18]"
                      >
                        {t.chat.showMore} ({pickerMatches.length - pickerVisibleCount} {t.chat.left})
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-ink-muted">
                    {t.chat.noProduct}
                  </div>
                )}
              </div>
            </div>
          ) : showProfileForm ? (
            /* Quick Contact Form before very first message */
            <form
              onSubmit={handleProfileSubmit}
              className="flex flex-1 flex-col justify-center gap-4 bg-surface p-6"
            >
              <div className="flex flex-col gap-1.5 text-center">
                <div className="mx-auto mb-1 flex size-12 items-center justify-center rounded-2xl bg-gold-soft text-[#7C5A18]">
                  <User className="size-6" />
                </div>
                <h3 className="text-base font-extrabold text-ink">{t.chat.contactTitle}</h3>
                <p className="text-xs leading-5 text-ink-muted">
                  {t.chat.contactDesc}
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold text-ink">{t.chat.nameLabel}</span>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                  placeholder={t.chat.namePlaceholder}
                  className="h-11 rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold text-ink">{t.chat.phoneLabel}</span>
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+998 90 123 45 67"
                  className="h-11 rounded-xl border border-outline-variant bg-surface-lowest px-3.5 font-mono text-sm font-medium text-ink outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold text-ink">{t.chat.tgLabel}</span>
                <input
                  type="text"
                  value={profile.telegram}
                  onChange={(e) => setProfile((p) => ({ ...p, telegram: e.target.value }))}
                  placeholder="@username"
                  className="h-11 rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
                />
              </label>

              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileForm(false);
                    setPendingAction(null);
                  }}
                  className="h-11 flex-1 rounded-full border border-outline bg-surface-lowest text-sm font-semibold text-ink transition hover:bg-surface-low"
                >
                  {t.chat.back}
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="h-11 flex-[2] rounded-full bg-obsidian text-sm font-bold text-white transition hover:bg-primary disabled:opacity-50"
                >
                  {sending ? t.chat.sending : t.chat.continue}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Messages Thread */}
              <div
                onClick={() => setActiveReactionMsgId(null)}
                className="scrollbar-soft flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
              >
                {messages.length === 0 ? (
                  <div className="flex flex-1 flex-col justify-center gap-4 py-4">
                    <div className="rounded-2xl border border-gold/30 bg-surface-lowest p-4 shadow-tonal-sm">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#7C5A18]">
                        <Sparkles className="size-4 text-gold" />
                        <span>{t.chat.welcomeTitle}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                        {t.chat.welcomeText}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold-soft px-3 py-1.5 text-xs font-bold text-[#7C5A18] transition hover:bg-gold hover:text-white"
                      >
                        <Wrench className="size-3.5" />
                        <span>{t.chat.pickProduct}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isCustomer = msg.sender === 'customer';
                    const myEmoji = (msg.reactions || []).find((r) => r.actor === 'customer')?.emoji || '';
                    const pickerVisible = activeReactionMsgId === msg.id;
                    const isReadByAdmin = isCustomer && (msg.id < lastAdminMsgId || (session?.unread_admin || 0) === 0);

                    if (msg.is_deleted) {
                      return (
                        <div
                          key={msg.id}
                          id={`chat-msg-${msg.id}`}
                          className={cn('flex flex-col', isCustomer ? 'items-end' : 'items-start')}
                        >
                          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-low px-3.5 py-2 text-xs italic text-ink-muted">
                            {t.chat.deleted}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        id={`chat-msg-${msg.id}`}
                        className={cn(
                          'group relative flex flex-col gap-1 transition-all',
                          isCustomer ? 'items-end' : 'items-start'
                        )}
                      >
                        {!isCustomer && (
                          <span className="px-1 text-[10px] font-bold text-ink-muted">
                            {msg.admin_name || '999 Mutaxassis'}
                            {msg.admin_source === 'telegram' ? ' · Telegram' : ''}
                          </span>
                        )}

                        {pickerVisible && (
                          <div className={cn('mb-1', isCustomer ? 'self-end' : 'self-start')}>
                            <ReactionPickerBar
                              align={isCustomer ? 'right' : 'left'}
                              currentEmoji={myEmoji}
                              onSelect={(emoji) => handleToggleReaction(msg.id, emoji)}
                            />
                          </div>
                        )}

                        <div
                          className={cn(
                            'flex max-w-full items-end gap-1.5',
                            isCustomer ? 'flex-row-reverse' : 'flex-row'
                          )}
                        >
                          <div
                            onDoubleClick={() => handleToggleReaction(msg.id, '❤️')}
                            title="Ikki marta bosib ❤️ qo'yish"
                            className={cn(
                              'max-w-[76%] cursor-pointer select-text rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-tonal-sm transition-transform active:scale-[0.99]',
                              isCustomer
                                ? 'rounded-br-md bg-obsidian text-white'
                                : 'rounded-bl-md border border-gold/30 bg-surface-lowest text-ink'
                            )}
                          >
                            <QuotedReplyBlock
                              replyTo={msg.reply_to}
                              dark={isCustomer}
                              onClick={() => scrollToMessage(msg.reply_to?.id)}
                            />

                            {msg.product?.name && (
                              <div
                                className={cn(
                                  'mb-2 flex items-center gap-2.5 rounded-xl p-2',
                                  isCustomer ? 'bg-white/10' : 'bg-surface-low'
                                )}
                              >
                                <div className="flex size-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
                                  {msg.product.image ? (
                                    <img
                                      src={msg.product.image}
                                      alt={msg.product.name}
                                      className="h-full w-full object-contain p-0.5"
                                    />
                                  ) : (
                                    <Package className="size-4 text-ink-muted" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p
                                    className={cn(
                                      'line-clamp-2 text-[11px] font-bold leading-snug',
                                      isCustomer ? 'text-white' : 'text-ink'
                                    )}
                                  >
                                    {msg.product.name}
                                  </p>
                                  {msg.product.brand && (
                                    <p
                                      className={cn(
                                        'truncate text-[10px]',
                                        isCustomer ? 'text-white/65' : 'text-ink-muted'
                                      )}
                                    >
                                      {msg.product.brand}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap break-words text-[13px]">{msg.text}</p>
                          </div>

                          <MessageActionBar
                            isOwn={isCustomer}
                            isCopied={copiedMsgId === msg.id}
                            onReact={() => setActiveReactionMsgId((cur) => (cur === msg.id ? null : msg.id))}
                            onReply={() => handleStartReply(msg)}
                            onCopy={() => handleCopyMessage(msg)}
                            onEdit={() => handleStartEdit(msg)}
                            onDelete={() => handleDeleteMessage(msg)}
                          />
                        </div>

                        <ReactionBadges
                          reactions={msg.reactions}
                          myActor="customer"
                          align={isCustomer ? 'right' : 'left'}
                          onToggle={(emoji) => handleToggleReaction(msg.id, emoji)}
                        />

                        <span className="flex items-center gap-1 px-1 font-mono text-[10px] text-ink-muted">
                          {msg.edited_at && <span className="font-sans italic opacity-80">{t.chat.edited} ·</span>}
                          {formatTime(msg.created_at)}
                          {isCustomer && <ReadReceiptIcon isRead={isReadByAdmin} />}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Frequently Asked Quick Chips (all go straight to admins!) */}
              <div className="border-t border-outline-variant/80 bg-surface-low/80 px-3 py-2">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {faqChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        performSend({
                          text: chip.text(attachedProduct),
                          product: attachedProduct,
                        })
                      }
                      className={cn(
                        'flex-shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition active:scale-95 disabled:opacity-50',
                        chip.id === 'price'
                          ? 'border-gold/55 bg-gold-soft text-[#7C5A18] hover:bg-gold hover:text-white'
                          : 'border-outline-variant bg-surface-lowest text-ink hover:border-obsidian'
                      )}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reply or Edit Preview Bar */}
              {(replyingTo || editingMsg) && (
                <div className="flex items-center gap-2.5 border-t border-gold/25 bg-surface-low px-3.5 py-2">
                  <div className="min-w-0 flex-1 border-l-2 border-gold pl-2.5">
                    <p className="text-[10px] font-bold text-[#7C5A18]">
                      {editingMsg ? t.chat.editing : `${t.chat.replyTo}: ${replyingTo.senderName}`}
                    </p>
                    <p className="truncate text-xs text-ink-muted">
                      {editingMsg ? editingMsg.text : replyingTo.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingTo(null);
                      if (editingMsg) {
                        setEditingMsg(null);
                        setDraft('');
                      }
                    }}
                    aria-label="Bekor qilish"
                    className="flex size-7 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-lowest hover:text-primary"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              )}

              {/* Attached Product Preview */}
              {attachedProduct && (
                <div className="flex items-center gap-2.5 border-t border-gold/25 bg-gold-soft/60 px-3.5 py-2">
                  <div className="flex size-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gold/25 bg-white">
                    {attachedProduct.image ? (
                      <img
                        src={attachedProduct.image}
                        alt={attachedProduct.name}
                        className="h-full w-full object-contain p-0.5"
                      />
                    ) : (
                      <Package className="size-4 text-ink-muted" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-[#7C5A18]">{t.chat.attachedLabel}</p>
                    <p className="truncate text-xs font-bold text-ink">{attachedProduct.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedProduct(null)}
                    aria-label="Uskunani olib tashlash"
                    className="flex size-7 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-lowest hover:text-primary"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleFormSubmit}
                className="flex flex-shrink-0 items-center gap-2 border-t border-outline-variant bg-surface-lowest px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5"
              >
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  title="Mahsulot biriktirish"
                  className="flex size-10 flex-shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface text-ink-muted transition hover:border-gold hover:text-ink"
                >
                  <Wrench className="size-4" />
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t.chat.inputPlaceholder}
                  className="h-10 min-w-0 flex-1 rounded-full border border-outline-variant bg-surface px-4 text-sm font-medium text-ink outline-none transition placeholder:text-ink-muted focus:border-gold focus:ring-2 focus:ring-gold/20"
                />
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !attachedProduct)}
                  aria-label="Yuborish"
                  className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-obsidian text-white transition hover:bg-primary active:scale-95 disabled:bg-surface-high disabled:text-ink-muted"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  );
};

export default ChatWidget;
