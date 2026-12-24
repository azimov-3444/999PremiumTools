import React from 'react';
import { Check, CheckCheck, Copy, Pencil, Reply, SmilePlus, Trash2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export const REACTION_EMOJIS = ['❤️', '👍', '🔥', '👏', '😂', '😮', '🙏'];

export const groupReactions = (reactions = [], myActor = '') => {
  const map = new Map();
  for (const r of reactions) {
    if (!r?.emoji) continue;
    const entry = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false, labels: [] };
    entry.count += 1;
    if (r.actor === myActor) entry.mine = true;
    if (r.label) entry.labels.push(r.label);
    map.set(r.emoji, entry);
  }
  return Array.from(map.values());
};

export const applyOptimisticReaction = (reactions = [], { emoji, actor, label = '' }) => {
  const next = Array.isArray(reactions) ? [...reactions] : [];
  const idx = next.findIndex((r) => r.actor === actor);
  if (idx >= 0 && next[idx].emoji === emoji) {
    next.splice(idx, 1);
  } else if (idx >= 0) {
    next[idx] = { emoji, actor, label };
  } else {
    next.push({ emoji, actor, label });
  }
  return next;
};

export const ReactionPickerBar = ({ align = 'left', currentEmoji = '', onSelect }) => (
  <div
    className={cn(
      'z-30 flex items-center gap-0.5 rounded-full border border-outline-variant bg-surface-lowest px-1.5 py-1 shadow-[0_10px_28px_rgba(18,19,22,0.18)]',
      align === 'right' ? 'origin-bottom-right' : 'origin-bottom-left'
    )}
    onClick={(e) => e.stopPropagation()}
  >
    {REACTION_EMOJIS.map((emoji) => (
      <button
        key={emoji}
        type="button"
        onClick={() => onSelect(emoji)}
        className={cn(
          'flex size-8 items-center justify-center rounded-full text-lg leading-none transition-transform duration-150 hover:scale-125 active:scale-95',
          currentEmoji === emoji ? 'bg-gold-soft ring-1 ring-gold/45' : 'hover:bg-surface-low'
        )}
        aria-label={`Reaksiya ${emoji}`}
      >
        {emoji}
      </button>
    ))}
  </div>
);

export const ReactionBadges = ({ reactions = [], myActor = '', align = 'left', onToggle }) => {
  const grouped = groupReactions(reactions, myActor);
  if (grouped.length === 0) return null;

  return (
    <div
      className={cn(
        'mt-0.5 flex flex-wrap gap-1',
        align === 'right' ? 'justify-end' : 'justify-start'
      )}
    >
      {grouped.map((g) => (
        <button
          key={g.emoji}
          type="button"
          onClick={() => onToggle(g.emoji)}
          title={g.labels.join(', ')}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold leading-5 transition-transform duration-150 hover:scale-105 active:scale-95',
            g.mine
              ? 'border-gold/60 bg-gold-soft text-[#7C5A18] shadow-sm'
              : 'border-outline-variant bg-surface-lowest text-ink hover:border-gold/40'
          )}
        >
          <span className="text-[13px] leading-none">{g.emoji}</span>
          {g.count > 1 && <span className="font-mono text-[10px] tabular-nums">{g.count}</span>}
        </button>
      ))}
    </div>
  );
};

// Shared Telegram-style compact action strip (Reply, Copy, Edit*, Delete*, React)
export const MessageActionBar = ({
  isOwn = false,
  isCopied = false,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onDelete,
}) => (
  <div className="mb-0.5 flex flex-shrink-0 items-center gap-0.5 rounded-full border border-outline-variant/80 bg-surface-lowest px-1 py-0.5 opacity-85 shadow-sm transition lg:opacity-0 lg:group-hover:opacity-100">
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onReact?.();
      }}
      title="Reaksiya"
      aria-label="Reaksiya qo'yish"
      className="flex size-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
    >
      <SmilePlus className="size-3.5" />
    </button>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onReply?.();
      }}
      title="Javob berish (Reply)"
      aria-label="Javob berish"
      className="flex size-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
    >
      <Reply className="size-3.5" />
    </button>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onCopy?.();
      }}
      title="Nusxalash"
      aria-label="Nusxalash"
      className="flex size-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
    >
      {isCopied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
    </button>
    {isOwn && (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit?.();
          }}
          title="Tahrirlash"
          aria-label="Tahrirlash"
          className="flex size-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-low hover:text-ink"
        >
          <Pencil className="size-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.();
          }}
          title="O'chirish"
          aria-label="O'chirish"
          className="flex size-6 items-center justify-center rounded-full text-ink-muted transition hover:bg-primary-container hover:text-primary"
        >
          <Trash2 className="size-3" />
        </button>
      </>
    )}
  </div>
);

export const QuotedReplyBlock = ({ replyTo, dark = false, onClick }) => {
  if (!replyTo?.text) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'mb-2 flex w-full flex-col items-start rounded-lg border-l-2 px-2.5 py-1.5 text-left transition',
        dark
          ? 'border-gold bg-white/10 hover:bg-white/15'
          : 'border-gold bg-surface-low hover:bg-surface-container'
      )}
    >
      <span className={cn('text-[10px] font-bold', dark ? 'text-gold' : 'text-[#7C5A18]')}>
        {replyTo.sender_name || (replyTo.sender === 'admin' ? '999 Mutaxassis' : 'Mijoz')}
      </span>
      <span
        className={cn(
          'line-clamp-2 text-[11px] leading-snug',
          dark ? 'text-white/75' : 'text-ink-muted'
        )}
      >
        {replyTo.text}
      </span>
    </button>
  );
};

export const ReadReceiptIcon = ({ isRead = false }) =>
  isRead ? (
    <CheckCheck className="size-3.5 text-gold" title="O'qildi" />
  ) : (
    <Check className="size-3.5 text-ink-muted" title="Yuborildi" />
  );
