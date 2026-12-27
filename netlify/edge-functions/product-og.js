const API_ORIGIN = 'https://999-premium-tools.vercel.app';
const SITE_ORIGIN = 'https://999premiumtools.com';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeJsonForScript = (obj) =>
  JSON.stringify(obj).replace(/</g, '\\u003c');

const replaceMetaTag = (html, pattern, replacement) => {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace('</head>', `  ${replacement}\n</head>`);
};

export default async function handler(request, context) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/product\/(\d+)\/?$/i);
  if (!match) {
    return context.next();
  }

  const productId = match[1];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);

  try {
    const [response, metaRes] = await Promise.all([
      context.next(),
      fetch(`${API_ORIGIN}/api/products/${productId}/meta`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }).catch(() => null),
    ]);

    clearTimeout(timeoutId);

    const contentType = response.headers.get('content-type') || '';
    if (!metaRes || !metaRes.ok || !contentType.includes('text/html')) {
      return response;
    }

    const meta = await metaRes.json().catch(() => null);
    if (!meta || !meta.title) {
      return response;
    }

    const fullTitle = `${meta.title} | 999 Premium Tools`;
    const description = meta.description || `${meta.title} — 999 Premium Tools`;
    const image = meta.image || `${SITE_ORIGIN}/logo.png`;
    const canonicalUrl = meta.url || `${SITE_ORIGIN}/product/${productId}`;

    let html = await response.text();

    // Update standard SEO tags
    html = replaceMetaTag(
      html,
      /<title>[\s\S]*?<\/title>/i,
      `<title>${escapeHtml(fullTitle)}</title>`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+name=["']title["'][^>]*>/i,
      `<meta name="title" content="${escapeHtml(fullTitle)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+name=["']description["'][^>]*>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`
    );
    html = replaceMetaTag(
      html,
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
    );

    // Update Open Graph tags (Telegram / Facebook / WhatsApp)
    html = replaceMetaTag(
      html,
      /<meta\s+property=["']og:type["'][^>]*>/i,
      `<meta property="og:type" content="product" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+property=["']og:title["'][^>]*>/i,
      `<meta property="og:title" content="${escapeHtml(fullTitle)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+property=["']og:description["'][^>]*>/i,
      `<meta property="og:description" content="${escapeHtml(description)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+property=["']og:image["'][^>]*>/i,
      `<meta property="og:image" content="${escapeHtml(image)}" />`
    );

    // Update Twitter Card tags
    html = replaceMetaTag(
      html,
      /<meta\s+(?:property|name)=["']twitter:url["'][^>]*>/i,
      `<meta name="twitter:url" content="${escapeHtml(canonicalUrl)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+(?:property|name)=["']twitter:title["'][^>]*>/i,
      `<meta name="twitter:title" content="${escapeHtml(fullTitle)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+(?:property|name)=["']twitter:description["'][^>]*>/i,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+(?:property|name)=["']twitter:image["'][^>]*>/i,
      `<meta name="twitter:image" content="${escapeHtml(image)}" />`
    );

    // Build Product + BreadcrumbList JSON-LD for Google/Yandex
    const productSchema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: meta.title,
      description,
      image: [image],
      sku: `999PT-${meta.id}`,
      brand: {
        '@type': 'Brand',
        name: meta.brand || '999 Premium Tools',
      },
      url: canonicalUrl,
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        availability: meta.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        seller: {
          '@type': 'Organization',
          name: '999 Premium Tools',
        },
      },
    };

    if (meta.reviewCount > 0 && meta.rating > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: meta.rating,
        reviewCount: meta.reviewCount,
      };
    }

    const breadcrumbItems = [
      { '@type': 'ListItem', position: 1, name: '999 Premium Tools', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Katalog', item: `${SITE_ORIGIN}/catalog` },
    ];
    if (meta.categoryId && meta.categoryName) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name: meta.categoryName,
        item: `${SITE_ORIGIN}/catalog?category=${meta.categoryId}`,
      });
    }
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: meta.title,
      item: canonicalUrl,
    });

    const breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    };

    const jsonLdTag = `  <script type="application/ld+json">${escapeJsonForScript([productSchema, breadcrumbSchema])}</script>\n</head>`;
    html = html.replace('</head>', jsonLdTag);

    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.set('cache-control', 'public, max-age=300, s-maxage=600');

    return new Response(html, {
      status: response.status,
      headers,
    });
  } catch {
    clearTimeout(timeoutId);
    return context.next();
  }
}
