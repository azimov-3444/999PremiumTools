/* global process */
// Backend translation utility powered by Google Translate free endpoint (gtx)
// with MyMemory fallback and jewelry-domain normalization for UZ / RU / EN.

const DELIMITER = '\n[[[SEP]]]\n';
const MAX_QUERY_CHARS = 3500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Normalize common slang / mixed-script jewelry catalog typos BEFORE translating
export const preCleanCatalogText = (text = '') => {
    return String(text || '')
        // Normalize attached Cyrillic piece counts like "10шт" -> "10 шт"
        .replace(/(\d+)\s*шт\.?/gi, '$1 шт')
        .replace(/(\d+)\s*г(?![а-яa-z])/gi, '$1 g')
        .replace(/(\d+)\s*кг(?![а-яa-z])/gi, '$1 kg')
        .replace(/(\d+)\s*мм(?![а-яa-z])/gi, '$1 mm')
        .replace(/(\d+)\s*л(?![а-яa-z])/gi, '$1 L')
        // Fix common catalog typos/transliterations so translator understands them cleanly
        .replace(/\bTOROZLAR\b/gi, 'Весы')
        .replace(/\bTOROZI\b/gi, 'Весы')
        .replace(/\bSVIRLO\b/gi, 'Сверло')
        .replace(/\bSHANPUN\b/gi, 'Шампунь')
        .replace(/\bCHOTKALAR\b/gi, 'Щётки')
        .replace(/\bCHOTKA\b/gi, 'Щётка')
        .replace(/\bBURMASHINKA\b/gi, 'Бормашинка')
        .replace(/\bGRAVIROVKA\b/gi, 'Гравировка')
        .replace(/\bKARBARON\b/gi, 'Карборундовый')
        .replace(/\bGALTOVKA\b/gi, 'Галтовка')
        .replace(/\bPROKAT\b/gi, 'Прокатный станок')
        .replace(/\bAPOK\b/gi, 'Опока')
        .replace(/\bMOYKA\b/gi, 'Мойка')
        .replace(/\bMOYKALAR\b/gi, 'Мойки')
        .replace(/\s+/g, ' ')
        .trim();
};

// Post-clean target language text (fix remaining Cyrillic unit tags in UZ/EN, tidy spacing)
export const postCleanTranslatedText = (text = '', targetLang = 'uz') => {
    let out = String(text || '').replace(/\s+/g, ' ').trim();
    if (targetLang === 'uz') {
        out = out
            .replace(/(\d+)\s*шт\.?/gi, '$1 dona')
            .replace(/\bшт\.?\b/gi, 'dona')
            .replace(/\bTarozi\b/gi, 'Tarozi')
            .replace(/\bShy?otka\b/gi, 'Shyotka')
            .replace(/\bQayta ishlash mashinasi\b/gi, 'Bormashinka')
            .replace(/\s+([,.)])/g, '$1')
            .replace(/(\()\s+/g, '$1');
    } else if (targetLang === 'en') {
        out = out
            .replace(/(\d+)\s*шт\.?/gi, '$1 pcs')
            .replace(/\bшт\.?\b/gi, 'pcs')
            .replace(/(\d+)\s*dona\b/gi, '$1 pcs')
            .replace(/\s+([,.)])/g, '$1')
            .replace(/(\()\s+/g, '$1');
    } else if (targetLang === 'ru') {
        out = out
            .replace(/(\d+)\s*pcs\.?\b/gi, '$1 шт')
            .replace(/(\d+)\s*dona\b/gi, '$1 шт')
            .replace(/Кампрессоры/gi, 'Компрессоры')
            .replace(/\s+([,.)])/g, '$1')
            .replace(/(\()\s+/g, '$1');
    }
    return out;
};

// Single HTTP call to Google Translate free gtx endpoint
const googleTranslateRaw = async (text, targetLang, sourceLang = 'auto') => {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; 999PremiumTools/1.0)'
        }
    });
    if (!response.ok) {
        throw new Error(`Google Translate HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data?.[0])) {
        throw new Error('Unexpected Google Translate response');
    }
    return data[0].map((part) => (part && part[0] ? part[0] : '')).join('');
};

// Fallback single-text call to MyMemory API
const myMemoryTranslate = async (text, targetLang, sourceLang = 'ru') => {
    const src = sourceLang === 'auto' ? 'ru' : sourceLang;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${src}|${targetLang}`;
    const response = await fetch(url);
    if (!response.ok) return text;
    const data = await response.json();
    if (data?.responseStatus === 200 && data?.responseData?.translatedText) {
        return data.responseData.translatedText;
    }
    return text;
};

/**
 * Translates an array of strings efficiently in batched requests to Google Translate gtx,
 * falling back to individual retries and MyMemory if needed.
 */
export const translateBatch = async (texts = [], targetLang = 'uz', sourceLang = 'auto') => {
    if (!Array.isArray(texts) || texts.length === 0) return [];

    // Group into safe chunks under MAX_QUERY_CHARS
    const chunks = [];
    let current = [];
    let currentLen = 0;

    for (let i = 0; i < texts.length; i += 1) {
        const cleaned = preCleanCatalogText(texts[i] || '');
        const addLen = cleaned.length + DELIMITER.length;
        if (current.length > 0 && (currentLen + addLen > MAX_QUERY_CHARS || current.length >= 25)) {
            chunks.push(current);
            current = [];
            currentLen = 0;
        }
        current.push({ index: i, text: cleaned });
        currentLen += addLen;
    }
    if (current.length > 0) chunks.push(current);

    const results = new Array(texts.length).fill('');

    for (let c = 0; c < chunks.length; c += 1) {
        const chunk = chunks[c];
        const nonEmpty = chunk.filter((item) => item.text.length > 0);
        if (nonEmpty.length === 0) continue;

        const joined = nonEmpty.map((item) => item.text).join(DELIMITER);
        let parts = null;

        for (let attempt = 1; attempt <= 3; attempt += 1) {
            try {
                const translated = await googleTranslateRaw(joined, targetLang, sourceLang);
                const split = translated.split(/\s*\[\[\[\s*SEP\s*\]\]\]\s*/i);
                if (split.length === nonEmpty.length) {
                    parts = split;
                    break;
                }
                // Delimiter count mismatch -> fall back to per-item translation for this chunk
                break;
            } catch (err) {
                if (attempt === 3) {
                    console.warn(`Batch translate error (${targetLang}):`, err.message);
                } else {
                    await sleep(600 * attempt);
                }
            }
        }

        if (parts && parts.length === nonEmpty.length) {
            nonEmpty.forEach((item, idx) => {
                results[item.index] = postCleanTranslatedText(parts[idx], targetLang);
            });
        } else {
            // Translate one-by-one safely when delimiter wasn't preserved
            for (const item of nonEmpty) {
                try {
                    const one = await googleTranslateRaw(item.text, targetLang, sourceLang);
                    results[item.index] = postCleanTranslatedText(one, targetLang);
                } catch {
                    const fallback = await myMemoryTranslate(item.text, targetLang, sourceLang);
                    results[item.index] = postCleanTranslatedText(fallback, targetLang);
                }
                await sleep(120);
            }
        }

        if (c < chunks.length - 1) {
            await sleep(process.env.TRANSLATE_DELAY_MS ? Number(process.env.TRANSLATE_DELAY_MS) : 250);
        }
    }

    return results;
};

/**
 * Translates a product/category name & optional description into all 3 languages (uz, ru, en).
 */
export const translateFields = async ({ name = '', description = '', sourceLang = 'auto' } = {}) => {
    const cleanName = String(name || '').trim();
    const cleanDesc = String(description || '').trim();
    const inputs = cleanDesc ? [cleanName, cleanDesc] : [cleanName];

    const [uzRes, ruRes, enRes] = await Promise.all([
        translateBatch(inputs, 'uz', sourceLang),
        translateBatch(inputs, 'ru', sourceLang),
        translateBatch(inputs, 'en', sourceLang),
    ]);

    return {
        name_uz: uzRes[0] || cleanName,
        name_ru: ruRes[0] || cleanName,
        name_en: enRes[0] || cleanName,
        description_uz: cleanDesc ? (uzRes[1] || cleanDesc) : '',
        description_ru: cleanDesc ? (ruRes[1] || cleanDesc) : '',
        description_en: cleanDesc ? (enRes[1] || cleanDesc) : '',
    };
};
