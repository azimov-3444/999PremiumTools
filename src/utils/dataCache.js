const CACHE_PREFIX = '999pt_cache_v1_';

// Strip oversized inline data:image/ URLs before writing to localStorage so quota is never exceeded
const sanitizeForStorage = (value) => {
  if (Array.isArray(value)) {
    return value.map(sanitizeForStorage);
  }
  if (value && typeof value === 'object') {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (typeof val === 'string' && val.startsWith('data:image/') && val.length > 2048) {
        cleaned[key] = '';
      } else {
        cleaned[key] = sanitizeForStorage(val);
      }
    }
    return cleaned;
  }
  return value;
};

export const readCache = (key, maxAgeMs = 1000 * 60 * 60 * 24) => {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
};

export const writeCache = (key, data, { stripLargeDataUrls = false } = {}) => {
  try {
    const payload = stripLargeDataUrls ? sanitizeForStorage(data) : data;
    localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ ts: Date.now(), data: payload })
    );
  } catch {
    // Ignore quota / private-mode storage errors silently
  }
};

export const clearCache = (key) => {
  try {
    localStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // Ignore
  }
};
