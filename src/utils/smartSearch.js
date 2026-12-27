// Smart Cyrillic <-> Latin transliteration & typo-tolerant search utility
// Allows jewelers to search seamlessly in Uzbek Latin, Uzbek/Russian Cyrillic, English, or with minor typos.

const CYRILLIC_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's',
  ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu',
  я: 'ya',
  // Uzbek Cyrillic extras
  ў: 'o', ғ: 'g', қ: 'q', ҳ: 'h',
};

// Lightweight domain synonym normalization so "tarozi" <-> "torozi", "svirlo" <-> "sverlo", "sht" <-> "dona/pcs"
const TOKEN_CANONICAL = {
  torozi: 'tarozi',
  torozlar: 'tarozi',
  tarozlar: 'tarozi',
  svirlo: 'sverlo',
  sverla: 'sverlo',
  shanpun: 'shampun',
  chotka: 'shyotka',
  chotkalar: 'shyotka',
  shotka: 'shyotka',
  sht: 'dona',
  pcs: 'dona',
  burmashinka: 'bormashinka',
  bormashina: 'bormashinka',
  x: 'h',
};

export const cyrillicToLatin = (value = '') => {
  const str = String(value || '');
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    const lower = ch.toLowerCase();
    out += Object.prototype.hasOwnProperty.call(CYRILLIC_MAP, lower) ? CYRILLIC_MAP[lower] : lower;
  }
  return out;
};

export const normalizeSearchText = (value = '') => {
  return cyrillicToLatin(value)
    // Normalize Uzbek apostrophes (o', oʻ, o’, g', etc.)
    .replace(/[`'‘’ʼʻ´]/g, '')
    // Separate numbers attached to Cyrillic/Latin unit words (e.g. "10шт" -> "10 sht")
    .replace(/(\d)([a-z]+)/g, '$1 $2')
    .replace(/([a-z]+)(\d)/g, '$1 $2')
    // Replace punctuation / symbols with spaces
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
};

const canonicalizeToken = (token) => TOKEN_CANONICAL[token] || token;

// Fast O(n) check for Levenshtein distance <= 1 (handles 1 insertion, deletion, or substitution)
export const levenshteinWithin1 = (a, b) => {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (la > lb) {
        i += 1;
      } else if (lb > la) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
};

/**
 * Checks whether all query tokens match the provided product fields
 * across Cyrillic, Latin, synonyms, and 1-character typos (for tokens >= 5 chars).
 */
export const matchesSmartQuery = (fields = [], query = '') => {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  if (queryTokens.length === 0) return true;

  const haystack = normalizeSearchText(
    fields.filter((f) => f !== null && f !== undefined && f !== '').join(' ')
  );
  if (!haystack) return false;

  const haystackWords = haystack.split(' ').filter(Boolean);
  const canonicalWords = haystackWords.map(canonicalizeToken);

  return queryTokens.every((rawToken) => {
    const token = canonicalizeToken(rawToken);
    // Exact substring match (fast path for models like "mh699", "ds800", partial prefixes like "polir")
    if (haystack.includes(rawToken) || haystack.includes(token)) return true;

    // Also match collapsed version without spaces (e.g. "mh-699" vs "mh699")
    if (rawToken.length >= 3 && haystack.replace(/\s+/g, '').includes(rawToken)) return true;

    // Allow common x <-> h interchangeability in Uzbek/Russian loanwords (e.g. "kuhnya"/"kuxnya", "hss")
    const altH = token.replace(/x/g, 'h');
    const altX = token.replace(/h/g, 'x');
    if (haystack.includes(altH) || haystack.includes(altX)) return true;

    // Fuzzy typo tolerance (edit distance <= 1) for words >= 5 characters (e.g. "mikraskop" -> "mikroskop")
    if (token.length >= 5) {
      return canonicalWords.some((w) => w.length >= 4 && levenshteinWithin1(token, w));
    }
    return false;
  });
};

export const getProductSearchFields = (product) => [
  product?.id,
  product?.name,
  product?.nameUz,
  product?.name_uz,
  product?.nameRu,
  product?.name_ru,
  product?.nameEn,
  product?.name_en,
  product?.description,
  product?.descriptionUz,
  product?.description_uz,
  product?.descriptionRu,
  product?.description_ru,
  product?.descriptionEn,
  product?.description_en,
  product?.brand,
  product?.material,
];
