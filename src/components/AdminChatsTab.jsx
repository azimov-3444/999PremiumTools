import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Search,
  Send,
  User,
  X,
} from 'lucide-react';
import { toast } from 'react-toastify';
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

const ADMIN_QUICK_REPLIES = [
  'Assalomu alaykum! Hozir aniqlashtirib yozaman.',
  'Ha, sotuvda bor ✅',
  "Toshkent bo'yicha va viloyatlarga yetkazib beramiz.",
  'Rasmiy kafolat va servis mavjud.',
];

const formatDateTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const AdminChatsTab = ({ currentUser, onUnreadChange }) => {
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const adminName =
    [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ') ||
    currentUser?.email ||
    'Admin';
  const adminActor = `admin:${adminName.trim().toLowerCase()}`;

  const loadSessions = useCallback(async () => {
    try {
      const data = await api.getAdminChats(statusFilter);
      const list = data?.sessions || [];
      setSessions(list);
      onUnreadChange?.(data?.totalUnread || 0);
    } catch (error) {
      console.error('Load admin chats error:', error);
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, onUnreadChange]);

  const loadThread = useCallback(async (id, { silent = false } = {}) => {
    if (!id) return;
    try {
      if (!silent) setLoadingThread(true);
      const data = await api.getAdminChatMessages(id);
      if (data?.session) {
        setActiveSession(data.session);
        setSessions((prev) =>
          prev.map((s) => (s.id === id ? { ...s, unread_admin: 0 } : s))
        );
      }
      if (Array.isArray(data?.messages)) {
        setMessages(data.messages);
      }
    } catch (error) {
      if (!silent) toast.error('Chat tarixini yuklashda xatolik yuz berdi.');
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
    const timer = setInterval(loadSessions, 7000);
    return () => clearInterval(timer);
  }, [loadSessions]);

  useEffect(() => {
    if (!selectedId) return undefined;
    loadThread(selectedId);
    const timer = setInterval(() => loadThread(selectedId, { silent: true }), 5000);
    return () => clearInterval(timer);
  }, [selectedId, loadThread]);

  const filteredSessions = sessions.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(s.id).includes(q) ||
      (s.customer_name || '').toLowerCase().includes(q) ||
      (s.customer_phone || '').toLowerCase().includes(q) ||
      (s.customer_telegram || '').toLowerCase().includes(q) ||
      (s.last_message_text || '').toLowerCase().includes(q)
    );
  });

  const handleCopyText = async (text, key = 'inline') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(key);
      toast.success('Nusxalandi!');
      setTimeout(() => setCopiedMsgId((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      toast.error("Nusxalab bo'lmadi");
    }
  };

  const handleStartReply = (msg) => {
    setEditingMsg(null);
    setReplyingTo({
      id: msg.id,
      sender: msg.sender,
      senderName: msg.sender === 'admin' ? (msg.admin_name || 'Admin') : (activeSession?.customer_name || 'Mijoz'),
      text: msg.text || msg.product?.name || '',
    });
  };

  const handleStartEdit = (msg) => {
    setReplyingTo(null);
    setEditingMsg(msg);
    setReplyText(msg.text || '');
  };

  const handleDeleteMessage = async (msg) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_deleted: true, text: '', product: null, reactions: [] } : m))
    );
    try {
      await api.deleteChatMessage(msg.id, { role: 'admin' });
      toast.info("Xabar o'chirildi");
      loadSessions();
    } catch (error) {
      toast.error(error?.response?.data?.error || "O'chirib bo'lmadi");
      loadThread(selectedId, { silent: true });
    }
  };

  const lastCustomerMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender === 'customer') return messages[i].id;
    }
    return 0;
  }, [messages]);

  const handleSendReply = async (textToSend = replyText) => {
    const clean = String(textToSend || '').trim();
    if (!clean || !selectedId) return;

    if (editingMsg && textToSend === replyText) {
      try {
        setSending(true);
        const res = await api.editChatMessage(editingMsg.id, {
          text: clean,
          role: 'admin',
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id
              ? { ...m, text: res?.message?.text || clean, edited_at: res?.message?.edited_at || new Date().toISOString() }
              : m
          )
        );
        setEditingMsg(null);
        setReplyText('');
        loadSessions();
        toast.success('Xabar tahrirlandi!');
      } catch (error) {
        toast.error(error?.response?.data?.error || 'Tahrirlab bo‘lmadi.');
      } finally {
        setSending(false);
      }
      return;
    }

    try {
      setSending(true);
      const data = await api.sendAdminChatReply(selectedId, {
        adminName,
        text: clean,
        replyTo: replyingTo || null,
      });
      if (data?.message) {
        setMessages((prev) => [...prev, data.message]);
      }
      setReplyText('');
      setReplyingTo(null);
      loadSessions();
      toast.success('Javob yuborildi!');
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Javob yuborishda xatolik.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId, emoji) => {
    setActiveReactionMsgId(null);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              reactions: applyOptimisticReaction(m.reactions, {
                emoji,
                actor: adminActor,
                label: adminName,
              }),
            }
          : m
      )
    );
    try {
      const res = await api.toggleChatMessageReaction(messageId, {
        emoji,
        role: 'admin',
        actorName: adminName,
      });
      if (Array.isArray(res?.reactions)) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m))
        );
      }
    } catch {
      loadThread(selectedId, { silent: true });
    }
  };

  const handleToggleStatus = async () => {
    if (!activeSession) return;
    const next = activeSession.status === 'closed' ? 'open' : 'closed';
    try {
      const data = await api.updateChatStatus(activeSession.id, next);
      if (data?.session) {
        setActiveSession(data.session);
        loadSessions();
        toast.success(next === 'closed' ? 'Chat yopildi' : 'Chat qayta ochildi');
      }
    } catch {
      toast.error('Holatni yangilab bo\'lmadi');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      {/* Left pane: Conversation List */}
      <div className="flex max-h-[680px] flex-col overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-outline-variant p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <MessageCircle className="size-5 text-primary" />
              Mijoz chatlari ({sessions.length})
            </h3>
            <button
              type="button"
              onClick={loadSessions}
              className="flex size-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
              title="Yangilash"
            >
              <RefreshCw className="size-4" />
            </button>
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 size-4 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ism, telefon, #ID..."
              className="h-9 w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 text-xs font-medium outline-none focus:border-primary"
            />
          </div>

          <div className="flex gap-1.5">
            {[
              { id: 'all', label: 'Hammasi' },
              { id: 'unread', label: 'Javobsiz' },
              { id: 'closed', label: 'Yopilgan' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={cn(
                  'rounded-full px-3 py-1 text-[11px] font-bold transition',
                  statusFilter === f.id
                    ? 'bg-obsidian text-white'
                    : 'bg-surface-low text-ink-muted hover:text-ink'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="scrollbar-soft flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="py-12 text-center text-xs text-ink-muted">Yuklanmoqda...</div>
          ) : filteredSessions.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">Hozircha chatlar yo‘q</div>
          ) : (
            filteredSessions.map((s) => {
              const active = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={cn(
                    'flex w-full flex-col gap-1 border-b border-outline-variant/60 px-4 py-3 text-left transition',
                    active ? 'bg-primary-container/60' : 'hover:bg-surface-low'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate text-sm font-bold text-ink">
                      <span>{s.customer_name || 'Mehmon'}</span>
                      <span className="font-mono text-[10px] text-ink-muted">#{s.id}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {s.unread_admin > 0 && (
                        <span className="flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-mono text-[10px] font-bold leading-5 text-white">
                          {s.unread_admin}
                        </span>
                      )}
                      {s.status === 'closed' && (
                        <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                          Yopilgan
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {s.last_message_sender === 'admin' ? 'Siz: ' : ''}
                    {s.last_message_text || '—'}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-ink-muted">
                    <span>{s.customer_phone || s.customer_telegram || ''}</span>
                    <span className="font-mono">{formatDateTime(s.last_message_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right pane: Selected Thread */}
      <div className="flex h-[680px] flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-sm">
        {!activeSession ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-surface-low text-ink-muted">
              <MessageCircle className="size-7" />
            </div>
            <p className="text-sm font-bold text-ink">Chapdan biror chatni tanlang</p>
            <p className="max-w-sm text-xs text-ink-muted">
              Bu yerda mijozning barcha yozishmalari, tanlagan uskunasi, telefoni va Telegram javoblar bir joyda ko‘rinadi.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant bg-obsidian px-4 py-3 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 flex-shrink-0 items-center justify-center rounded-xl bg-obsidian-elevated text-gold ring-1 ring-gold/40">
                  <User className="size-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="flex items-center gap-2 truncate text-sm font-extrabold">
                    <span>{activeSession.customer_name}</span>
                    <span className="font-mono text-xs text-gold">#{activeSession.id}</span>
                  </h4>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/70">
                    {activeSession.customer_phone && (
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <a
                          href={`tel:${activeSession.customer_phone}`}
                          className="inline-flex items-center gap-1 hover:text-gold"
                        >
                          <Phone className="size-3" />
                          {activeSession.customer_phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyText(activeSession.customer_phone, 'phone')}
                          title="Telefonni nusxalash"
                          className="text-white/60 transition hover:text-gold"
                        >
                          <Copy className="size-3" />
                        </button>
                      </span>
                    )}
                    {activeSession.customer_telegram && (
                      <a
                        href={`https://t.me/${activeSession.customer_telegram.replace('@', '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-gold"
                      >
                        <ExternalLink className="size-3" />
                        {activeSession.customer_telegram}
                      </a>
                    )}
                    {activeSession.page_url && (
                      <span className="truncate opacity-70">Sahifa: {activeSession.page_url}</span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleStatus}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition',
                  activeSession.status === 'closed'
                    ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-white/10 text-white hover:bg-primary'
                )}
              >
                <CheckCircle2 className="size-3.5" />
                <span>{activeSession.status === 'closed' ? 'Qayta ochish' : 'Chatni yopish'}</span>
              </button>
            </div>

            {/* Messages */}
            <div
              onClick={() => setActiveReactionMsgId(null)}
              className="scrollbar-soft flex flex-1 flex-col gap-3 overflow-y-auto p-4"
            >
              {loadingThread ? (
                <div className="py-12 text-center text-xs text-ink-muted">Yuklanmoqda...</div>
              ) : (
                messages.map((msg) => {
                  const isAdmin = msg.sender === 'admin';
                  const myEmoji = (msg.reactions || []).find((r) => r.actor === adminActor)?.emoji || '';
                  const pickerVisible = activeReactionMsgId === msg.id;
                  const isReadByCustomer = isAdmin && (msg.id < lastCustomerMsgId || (activeSession?.unread_customer || 0) === 0);

                  if (msg.is_deleted) {
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex flex-col', isAdmin ? 'items-end' : 'items-start')}
                      >
                        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-low px-4 py-2 text-xs italic text-ink-muted">
                          Xabar o‘chirildi
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={cn('group relative flex flex-col gap-1', isAdmin ? 'items-end' : 'items-start')}
                    >
                      <span className="px-1 text-[10px] font-bold text-ink-muted">
                        {isAdmin
                          ? `${msg.admin_name || 'Admin'} · ${msg.admin_source === 'telegram' ? 'Telegram' : 'Web Panel'}`
                          : activeSession.customer_name}
                      </span>

                      {pickerVisible && (
                        <div className={cn('mb-1', isAdmin ? 'self-end' : 'self-start')}>
                          <ReactionPickerBar
                            align={isAdmin ? 'right' : 'left'}
                            currentEmoji={myEmoji}
                            onSelect={(emoji) => handleToggleReaction(msg.id, emoji)}
                          />
                        </div>
                      )}

                      <div
                        className={cn(
                          'flex max-w-full items-end gap-1.5',
                          isAdmin ? 'flex-row-reverse' : 'flex-row'
                        )}
                      >
                        <div
                          onDoubleClick={() => handleToggleReaction(msg.id, '❤️')}
                          title="Ikki marta bosib ❤️ qo'yish"
                          className={cn(
                            'max-w-[74%] cursor-pointer rounded-2xl px-4 py-2.5 text-sm shadow-tonal-sm',
                            isAdmin
                              ? 'rounded-br-md bg-obsidian text-white'
                              : 'rounded-bl-md border border-outline-variant bg-white text-ink'
                          )}
                        >
                          <QuotedReplyBlock replyTo={msg.reply_to} dark={isAdmin} />

                          {msg.product?.name && (
                            <div
                              className={cn(
                                'mb-2 flex items-center gap-2.5 rounded-xl p-2',
                                isAdmin ? 'bg-white/10' : 'bg-surface-low'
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
                                <p className="text-xs font-bold">{msg.product.name}</p>
                                {msg.product.brand && (
                                  <p className="text-[10px] opacity-70">{msg.product.brand}</p>
                                )}
                              </div>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        </div>

                        <MessageActionBar
                          isOwn={isAdmin}
                          isCopied={copiedMsgId === msg.id}
                          onReact={() => setActiveReactionMsgId((cur) => (cur === msg.id ? null : msg.id))}
                          onReply={() => handleStartReply(msg)}
                          onCopy={() => handleCopyText([msg.product?.name, msg.text].filter(Boolean).join(' — '), msg.id)}
                          onEdit={() => handleStartEdit(msg)}
                          onDelete={() => handleDeleteMessage(msg)}
                        />
                      </div>

                      <ReactionBadges
                        reactions={msg.reactions}
                        myActor={adminActor}
                        align={isAdmin ? 'right' : 'left'}
                        onToggle={(emoji) => handleToggleReaction(msg.id, emoji)}
                      />

                      <span className="flex items-center gap-1 px-1 font-mono text-[10px] text-ink-muted">
                        {msg.edited_at && <span className="font-sans italic opacity-80">tahrirlangan ·</span>}
                        {formatDateTime(msg.created_at)}
                        {isAdmin && <ReadReceiptIcon isRead={isReadByCustomer} />}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Reply / Edit Preview Bar */}
            {(replyingTo || editingMsg) && (
              <div className="flex items-center gap-2 border-t border-gold/25 bg-gold-soft/50 px-4 py-2">
                <div className="min-w-0 flex-1 border-l-2 border-gold pl-2.5">
                  <p className="text-[10px] font-bold text-[#7C5A18]">
                    {editingMsg ? 'Xabarni tahrirlash' : `Javob: ${replyingTo.senderName}`}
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
                      setReplyText('');
                    }
                  }}
                  aria-label="Bekor qilish"
                  className="flex size-7 items-center justify-center rounded-full text-ink-muted transition hover:bg-white hover:text-primary"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            {/* Quick Reply Templates */}
            <div className="border-t border-outline-variant bg-surface-low px-3 py-2">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {ADMIN_QUICK_REPLIES.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    disabled={sending}
                    onClick={() => handleSendReply(qr)}
                    className="flex-shrink-0 rounded-full border border-outline-variant bg-white px-3 py-1 text-[11px] font-semibold text-ink transition hover:border-primary hover:text-primary disabled:opacity-50"
                  >
                    {qr}
                  </button>
                ))}
              </div>
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendReply();
              }}
              className="flex items-center gap-2 border-t border-outline-variant bg-white p-3"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Mijozga javob yozing..."
                className="h-11 flex-1 rounded-full border border-outline-variant bg-surface px-4 text-sm font-medium outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white transition hover:bg-[#AD1924] disabled:opacity-50"
              >
                <Send className="size-4" />
                <span>Yuborish</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminChatsTab;
