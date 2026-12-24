import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, MapPin, Phone } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

const Footer = ({ categories = [] }) => {
  const { t, language } = useLanguage();
  const currentYear = new Date().getFullYear();

  const getCategoryName = (category) => {
    if (!category) return '';
    const langSuffix = language.charAt(0).toUpperCase() + language.slice(1);
    const propName = `name${langSuffix}`;
    return category[propName] || category.name || category.nameUz;
  };

  const footerCategories = [...categories].reverse().slice(0, 5);

  return (
    <footer className="mt-16 border-t border-obsidian-border bg-obsidian text-white/70">
      <div className="container mx-auto px-4 py-14 lg:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-obsidian-elevated font-mono text-xs font-bold text-white ring-1 ring-gold/45">
                999
              </span>
              <div>
                <h3 className="text-base font-extrabold text-white">999 Premium Tools</h3>
                <p className="text-xs text-white/50">Toshkent · Zargarlik uskunalari</p>
              </div>
            </div>
            <p className="max-w-xs text-sm leading-6 text-white/65">
              Professional zargarlik uskunalari va asboblari. Eng sifatli mahsulotlar va ishonchli
              servis.
            </p>
            <div className="flex gap-2.5 pt-1">
              <a
                href="https://t.me/Magazin999premium"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="flex size-10 items-center justify-center rounded-full border border-white/12 bg-white/6 text-white transition hover:border-primary hover:bg-primary"
              >
                <svg className="size-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.14.18-.357.295-.6.295-.002 0-.003 0-.005 0l.213-3.054 5.56-5.022c.24-.213-.054-.334-.373-.121l-6.869 4.326-2.96-.924c-.64-.203-.658-.64.135-.954l11.566-4.458c.538-.196 1.006.128.832.941z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/999premium_tools"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex size-10 items-center justify-center rounded-full border border-white/12 bg-white/6 text-white transition hover:border-primary hover:bg-primary"
              >
                <svg className="size-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-bold text-white">{t.footer.quickLinks}</h3>
            <ul className="flex flex-col gap-2.5 text-sm">
              <li>
                <Link to="/" className="transition hover:text-white">
                  {t.home.title}
                </Link>
              </li>
              <li>
                <Link to="/catalog" className="transition hover:text-white">
                  {t.catalog.title}
                </Link>
              </li>
              <li>
                <Link to="/favourites" className="transition hover:text-white">
                  {t.navbar.favorites}
                </Link>
              </li>
              <li>
                <Link to="/about" className="transition hover:text-white">
                  {t.about.title}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition hover:text-white">
                  {t.contact.title}
                </Link>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-bold text-white">{t.footer.categories}</h3>
            <ul className="flex flex-col gap-2.5 text-sm">
              {footerCategories.length > 0 ? (
                footerCategories.map((category) => (
                  <li key={category.id}>
                    <Link
                      to={`/catalog?category=${category.id}`}
                      className="transition hover:text-white"
                    >
                      {getCategoryName(category)}
                    </Link>
                  </li>
                ))
              ) : (
                <li className="text-white/40">{t.common.noResults}</li>
              )}
              <li className="pt-1">
                <Link
                  to="/catalog"
                  className="inline-flex items-center gap-1 font-semibold text-gold transition hover:text-white"
                >
                  <span>{t.catalog.allCategories}</span>
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Info */}
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-bold text-white">{t.footer.contact}</h3>
            <ul className="flex flex-col gap-3.5 text-sm">
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-4 flex-shrink-0 text-gold" />
                <span>{t.footer.address}</span>
              </li>
              <li className="flex items-start gap-3">
                <Phone className="mt-0.5 size-4 flex-shrink-0 text-gold" />
                <div className="flex flex-col gap-1 font-mono text-xs sm:text-sm">
                  <a href="tel:+998935959090" className="transition hover:text-white">
                    +998 93 595 90 90
                  </a>
                  <a href="tel:+998335959090" className="transition hover:text-white">
                    +998 33 595 90 90
                  </a>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Clock className="mt-0.5 size-4 flex-shrink-0 text-gold" />
                <span>{t.footer.workTime}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-obsidian-border">
        <div className="container mx-auto flex flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-white/45 md:flex-row lg:px-6">
          <p>
            © {currentYear} 999 Premium Tools. {t.footer.rights}.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/privacy" className="transition hover:text-white">
              Maxfiylik Siyosati
            </Link>
            <Link to="/terms" className="transition hover:text-white">
              Foydalanish Shartlari
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
