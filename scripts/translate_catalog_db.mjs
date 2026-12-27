import mongoose from 'mongoose';
import { connectDB } from '../server/db.js';
import { Product, Category } from '../server/models.js';
import { translateBatch, preCleanCatalogText, postCleanTranslatedText } from '../server/translator.js';

const hasCyrillic = (s = '') => /[\u0400-\u04FF]/.test(String(s || ''));

// Returns true if text contains at least one translatable alphabetic word (not just model numbers like "MH-699" or "210")
const hasTranslatableWord = (s = '') => {
    const cleaned = String(s || '')
        .replace(/\b[A-Z]{0,3}\d+[A-Z0-9\-/.*]*\b/gi, '') // strip model codes / numbers
        .replace(/\b(mm|cm|kg|g|gr|ml|l|pcs|rpm|hss|led|lcd|usb|ac|dc|v|w|hz)\b/gi, '')
        .trim();
    return /[a-zA-Z\u0400-\u04FF]{3,}/.test(cleaned);
};

// Choose the cleanest source string (prefer Russian when Cyrillic exists, otherwise name_uz / name)
const pickSourceText = (uz, ru, en, fallback = '') => {
    const cRu = String(ru || '').trim();
    const cUz = String(uz || '').trim();
    const cEn = String(en || '').trim();
    if (cRu && hasCyrillic(cRu)) return cRu;
    if (cUz) return cUz;
    if (cRu) return cRu;
    if (cEn) return cEn;
    return String(fallback || '').trim();
};

const run = async () => {
    await connectDB();

    // 1. Clean & translate all categories (fixing known typos like "Magnetic Tumbller", "Кампрессоры", "Scales ")
    const catOverrides = {
        'Galtovka': { name_uz: 'Galtovka', name_ru: 'Галтовка', name_en: 'Magnetic Tumbler' },
        'Bur Chotkalar': { name_uz: 'Bur shyotkalar', name_ru: 'Полировальные щётки', name_en: 'Polishing Brushes' },
        'Moykalar': { name_uz: 'Moykalar', name_ru: 'Мойки', name_en: 'Washers & Cleaners' },
        'Analitik Torozlar': { name_uz: 'Analitik tarozilar', name_ru: 'Аналитические весы', name_en: 'Analytical Scales' },
        'Torozlar': { name_uz: 'Tarozilar', name_ru: 'Весы', name_en: 'Scales' },
        'Barcha': { name_uz: 'Barchasi', name_ru: 'Все', name_en: 'All' },
        'Kompressorlar': { name_uz: 'Kompressorlar', name_ru: 'Компрессоры', name_en: 'Compressors' },
        'Apok': { name_uz: 'Apok (opoka)', name_ru: 'Опока', name_en: 'Casting Flasks' },
    };

    const categories = await Category.find().lean();
    let updatedCats = 0;
    for (const cat of categories) {
        const key = String(cat.name || '').trim();
        let next = catOverrides[key];
        if (!next) {
            const src = pickSourceText(cat.name_uz, cat.name_ru, cat.name_en, cat.name);
            if (!src) continue;
            const [uz] = await translateBatch([src], 'uz');
            const [ru] = await translateBatch([src], 'ru');
            const [en] = await translateBatch([src], 'en');
            next = {
                name_uz: (uz || cat.name_uz || src).trim(),
                name_ru: (ru || cat.name_ru || src).trim(),
                name_en: (en || cat.name_en || src).trim(),
            };
        }
        if (
            next.name_uz !== cat.name_uz ||
            next.name_ru !== cat.name_ru ||
            next.name_en !== cat.name_en
        ) {
            await Category.updateOne({ id: cat.id }, { $set: next });
            updatedCats += 1;
            console.log(`Category #${cat.id}: "${key}" -> UZ:"${next.name_uz}" | RU:"${next.name_ru}" | EN:"${next.name_en}"`);
        }
    }
    console.log(`Categories updated: ${updatedCats}/${categories.length}`);

    // 2. Scan all products and collect those needing UZ / RU / EN name or description translation
    const products = await Product.find()
        .select('id name name_uz name_ru name_en description description_uz description_ru description_en')
        .lean();

    const toTranslateName = [];
    const toTranslateDesc = [];

    for (const p of products) {
        const srcName = pickSourceText(p.name_uz, p.name_ru, p.name_en, p.name);
        const uzName = String(p.name_uz || '').trim();
        const ruName = String(p.name_ru || '').trim();
        const enName = String(p.name_en || '').trim();

        const needsName =
            !uzName ||
            !ruName ||
            !enName ||
            hasCyrillic(uzName) ||
            hasCyrillic(enName) ||
            ((uzName === enName || uzName === ruName) && hasTranslatableWord(srcName));

        if (needsName && srcName) {
            toTranslateName.push({ id: p.id, src: srcName, uz: uzName, ru: ruName, en: enName });
        }

        const srcDesc = pickSourceText(p.description_uz, p.description_ru, p.description_en, p.description);
        if (srcDesc) {
            const uzDesc = String(p.description_uz || '').trim();
            const ruDesc = String(p.description_ru || '').trim();
            const enDesc = String(p.description_en || '').trim();
            const needsDesc =
                !uzDesc ||
                !ruDesc ||
                !enDesc ||
                hasCyrillic(uzDesc) ||
                hasCyrillic(enDesc) ||
                ((uzDesc === enDesc || uzDesc === ruDesc) && hasTranslatableWord(srcDesc));
            if (needsDesc) {
                toTranslateDesc.push({ id: p.id, src: srcDesc, uz: uzDesc, ru: ruDesc, en: enDesc });
            }
        }
    }

    console.log(`Total products: ${products.length} | Names to translate: ${toTranslateName.length} | Descriptions to translate: ${toTranslateDesc.length}`);

    // Deduplicate identical source strings to drastically cut API calls and maximize speed!
    const uniqueNameSources = Array.from(new Set(toTranslateName.map((x) => preCleanCatalogText(x.src))));
    console.log(`Unique name strings to translate: ${uniqueNameSources.length}`);

    const nameCacheUz = new Map();
    const nameCacheRu = new Map();
    const nameCacheEn = new Map();

    const STEP = 50;
    for (let i = 0; i < uniqueNameSources.length; i += STEP) {
        const slice = uniqueNameSources.slice(i, i + STEP);
        const [uzOut, ruOut, enOut] = await Promise.all([
            translateBatch(slice, 'uz'),
            translateBatch(slice, 'ru'),
            translateBatch(slice, 'en'),
        ]);
        slice.forEach((srcKey, idx) => {
            nameCacheUz.set(srcKey, postCleanTranslatedText(uzOut[idx] || srcKey, 'uz'));
            nameCacheRu.set(srcKey, postCleanTranslatedText(ruOut[idx] || srcKey, 'ru'));
            nameCacheEn.set(srcKey, postCleanTranslatedText(enOut[idx] || srcKey, 'en'));
        });
        console.log(`Name batch progress: ${Math.min(i + STEP, uniqueNameSources.length)}/${uniqueNameSources.length}`);
    }

    const bulkOps = [];
    for (const item of toTranslateName) {
        const key = preCleanCatalogText(item.src);
        const nextUz = (!item.uz || hasCyrillic(item.uz) || item.uz === item.en || item.uz === item.ru)
            ? (nameCacheUz.get(key) || item.uz || item.src)
            : item.uz;
        const nextRu = (!item.ru || !hasCyrillic(item.ru) || item.ru === item.uz)
            ? (nameCacheRu.get(key) || item.ru || item.src)
            : item.ru;
        const nextEn = (!item.en || hasCyrillic(item.en) || item.en === item.uz || item.en === item.ru)
            ? (nameCacheEn.get(key) || item.en || item.src)
            : item.en;

        if (nextUz !== item.uz || nextRu !== item.ru || nextEn !== item.en) {
            bulkOps.push({
                updateOne: {
                    filter: { id: item.id },
                    update: {
                        $set: {
                            name_uz: nextUz,
                            name_ru: nextRu,
                            name_en: nextEn,
                        }
                    }
                }
            });
        }
    }

    // Translate missing/untranslated descriptions
    if (toTranslateDesc.length > 0) {
        const uniqueDescSources = Array.from(new Set(toTranslateDesc.map((x) => preCleanCatalogText(x.src))));
        console.log(`Unique descriptions to translate: ${uniqueDescSources.length}`);
        const dUz = new Map();
        const dRu = new Map();
        const dEn = new Map();
        for (let i = 0; i < uniqueDescSources.length; i += 10) {
            const slice = uniqueDescSources.slice(i, i + 10);
            const [uzOut, ruOut, enOut] = await Promise.all([
                translateBatch(slice, 'uz'),
                translateBatch(slice, 'ru'),
                translateBatch(slice, 'en'),
            ]);
            slice.forEach((srcKey, idx) => {
                dUz.set(srcKey, postCleanTranslatedText(uzOut[idx] || srcKey, 'uz'));
                dRu.set(srcKey, postCleanTranslatedText(ruOut[idx] || srcKey, 'ru'));
                dEn.set(srcKey, postCleanTranslatedText(enOut[idx] || srcKey, 'en'));
            });
            console.log(`Desc batch progress: ${Math.min(i + 10, uniqueDescSources.length)}/${uniqueDescSources.length}`);
        }

        for (const item of toTranslateDesc) {
            const key = preCleanCatalogText(item.src);
            const nextUz = (!item.uz || hasCyrillic(item.uz) || item.uz === item.en) ? (dUz.get(key) || item.uz || item.src) : item.uz;
            const nextRu = (!item.ru || !hasCyrillic(item.ru) || item.ru === item.uz) ? (dRu.get(key) || item.ru || item.src) : item.ru;
            const nextEn = (!item.en || hasCyrillic(item.en) || item.en === item.uz) ? (dEn.get(key) || item.en || item.src) : item.en;
            if (nextUz !== item.uz || nextRu !== item.ru || nextEn !== item.en) {
                bulkOps.push({
                    updateOne: {
                        filter: { id: item.id },
                        update: {
                            $set: {
                                description_uz: nextUz,
                                description_ru: nextRu,
                                description_en: nextEn,
                            }
                        }
                    }
                });
            }
        }
    }

    if (bulkOps.length > 0) {
        for (let i = 0; i < bulkOps.length; i += 200) {
            const chunk = bulkOps.slice(i, i + 200);
            await Product.bulkWrite(chunk, { ordered: false });
        }
    }
    console.log(`DONE! Product bulk updates applied: ${bulkOps.length}`);

    // Print verification stats & sample updated docs
    const after = await Product.find().select('id name_uz name_ru name_en').lean();
    console.log('POST_STATS:', {
        total: after.length,
        uzHasCyr: after.filter((p) => hasCyrillic(p.name_uz)).length,
        enHasCyr: after.filter((p) => hasCyrillic(p.name_en)).length,
        emptyUz: after.filter((p) => !p.name_uz).length,
        emptyRu: after.filter((p) => !p.name_ru).length,
        emptyEn: after.filter((p) => !p.name_en).length,
    });
    const sampleIds = [332, 486, 229, 231, 76, 10];
    console.log('SAMPLES_AFTER:', JSON.stringify(after.filter((p) => sampleIds.includes(p.id)), null, 2));

    await mongoose.disconnect();
};

run().catch(async (err) => {
    console.error('Translation migration failed:', err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
});
