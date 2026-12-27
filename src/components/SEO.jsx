import React from 'react';
import { Helmet } from 'react-helmet-async';

const SEO = ({ title, description, keywords, image, url, canonical, type = 'website', jsonLd = null }) => {
    const siteTitle = '999 Premium Tools';
    const fullTitle = title ? `${title} | ${siteTitle}` : siteTitle;
    const defaultDescription = "Toshkentda eng sifatli zargarlik uskunalari, polir mashinalar, tarozi va o'lchov asboblari. Kafolat va yetkazib berish xizmati.";
    const defaultKeywords = "zargarlik uskunalari, zargar asboblari, polir mashina, tarozi, mikroskop, toshkent zargar, 999 premium tools";
    const defaultImage = 'https://999premiumtools.com/logo.png';
    const defaultUrl = 'https://999premiumtools.com/';
    const resolvedUrl = canonical || url || defaultUrl;

    return (
        <Helmet>
            {/* Standard metadata tags */}
            <title>{fullTitle}</title>
            <meta name='description' content={description || defaultDescription} />
            <meta name='keywords' content={keywords || defaultKeywords} />
            <link rel='canonical' href={resolvedUrl} />

            {/* Open Graph tags */}
            <meta property='og:type' content={type} />
            <meta property='og:site_name' content={siteTitle} />
            <meta property='og:title' content={fullTitle} />
            <meta property='og:description' content={description || defaultDescription} />
            <meta property='og:image' content={image || defaultImage} />
            <meta property='og:url' content={resolvedUrl} />

            {/* Twitter tags */}
            <meta name='twitter:card' content='summary_large_image' />
            <meta name='twitter:title' content={fullTitle} />
            <meta name='twitter:description' content={description || defaultDescription} />
            <meta name='twitter:image' content={image || defaultImage} />

            {/* Optional Structured Data (JSON-LD) */}
            {jsonLd && (
                <script type='application/ld+json'>
                    {JSON.stringify(jsonLd)}
                </script>
            )}
        </Helmet>
    );
};

export default SEO;
