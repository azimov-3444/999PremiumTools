import React from 'react';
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
