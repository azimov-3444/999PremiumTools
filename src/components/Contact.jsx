import React, { useState } from 'react';
import { Check, Clock, Copy, CreditCard, MapPin, Phone, ShieldCheck, Truck } from 'lucide-react';
import { toast } from 'react-toastify';
import SEO from './SEO';
import { useLanguage } from '../i18n/LanguageContext';

const CopyButton = ({ value, label }) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} ${t.common.copied}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t.common.copyFailed);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`${label} nusxalash`}
      aria-label={`${label} nusxalash`}
      className="inline-flex size-7 flex-shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-lowest text-ink-muted transition hover:border-gold hover:text-ink"
    >
      {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
    </button>
  );
};

const Contact = () => {
  const { t } = useLanguage();

  return (
    <main className="min-h-screen bg-surface py-10 md:py-16">
      <SEO title={t.contact.title} description={t.contact.subtitle} />

      <div className="container mx-auto max-w-6xl px-4 lg:px-6">
        <header className="mb-8 md:mb-12">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {t.contact.title}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-ink-muted sm:text-lg">
            {t.contact.subtitle}
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Contact Information */}
          <section className="tonal-card flex flex-col justify-between gap-6 rounded-3xl p-6 md:p-8">
            <div className="flex flex-col gap-5">
              <h2 className="text-xl font-extrabold text-ink md:text-2xl">
                {t.contact.getInTouch}
              </h2>

              <div className="flex flex-col gap-3.5">
                <div className="flex items-start gap-4 rounded-2xl bg-surface-low p-4">
                  <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <MapPin className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-ink">{t.contact.address}</h3>
                    <div className="mt-1 flex items-start justify-between gap-2">
                      <p className="text-sm leading-6 text-ink-muted">{t.contact.addressFull}</p>
                      <CopyButton value={t.contact.addressFull} label="Manzil" />
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-2xl bg-surface-low p-4">
                  <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Phone className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-ink">{t.contact.phone}</h3>
                    <div className="mt-1 flex flex-col gap-1.5 font-mono text-sm text-ink-muted">
                      <div className="flex items-center justify-between gap-2">
                        <a href="tel:+998935959090" className="transition hover:text-primary">
                          +998 93 595 90 90
                        </a>
                        <CopyButton value="+998 93 595 90 90" label="Telefon" />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <a href="tel:+998335959090" className="transition hover:text-primary">
                          +998 33 595 90 90
                        </a>
                        <CopyButton value="+998 33 595 90 90" label="Telefon" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-2xl bg-surface-low p-4">
                  <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Clock className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ink">{t.contact.workTime}</h3>
                    <p className="mt-1 text-sm text-ink-muted">
                      {t.contact.weekdays}: {t.contact.weekdaysTime}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-outline-variant pt-5">
              <h3 className="mb-3 text-sm font-bold text-ink">{t.delivery.social}</h3>
              <div className="flex gap-3">
                <a
                  href="https://www.instagram.com/999premium_tools"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-obsidian px-4 text-sm font-semibold text-white transition hover:bg-primary"
                >
                  Instagram
                </a>
                <a
                  href="https://t.me/Magazin999premium"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Telegram"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-white transition hover:bg-[#AD1924]"
                >
                  Telegram
                </a>
              </div>
            </div>
          </section>

          {/* Map */}
          <section className="tonal-card flex flex-col gap-5 rounded-3xl p-6 md:p-8">
            <h2 className="text-xl font-extrabold text-ink md:text-2xl">
              {t.delivery.location.title}
            </h2>

            <div className="aspect-video overflow-hidden rounded-2xl border border-outline-variant bg-surface-low">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d577.9831935817151!2d69.19093659559249!3d41.28262105713107!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x38ae892f2b3a19d7%3A0xa3c3b21670766683!2s999%20PREMIUM%20Tools!5e0!3m2!1sru!2s!4v1782640764986!5m2!1sru!2s"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen=""
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                title="999 Premium Tools Address"
              />
            </div>

            <div className="rounded-2xl bg-surface-low p-4">
              <h3 className="mb-2 text-sm font-bold text-ink">{t.delivery.location.howToGet}</h3>
              <ul className="flex flex-col gap-1.5 text-sm text-ink-muted">
                <li>• {t.delivery.location.metro}</li>
                <li>• {t.delivery.location.bus}</li>
                <li>• {t.delivery.location.taxi}</li>
                <li>• {t.delivery.location.car}</li>
              </ul>
            </div>
          </section>
        </div>

        {/* Delivery & Payment Info */}
        <section className="tonal-card mt-6 rounded-3xl p-6 md:mt-8 md:p-8">
          <h2 className="mb-6 text-xl font-extrabold text-ink md:text-2xl">{t.delivery.title}</h2>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            <div className="flex flex-col gap-3 rounded-2xl bg-surface-low p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <Truck className="size-5" />
                </span>
                <h3 className="text-base font-bold text-ink">{t.delivery.shipping.title}</h3>
              </div>
              <ul className="flex flex-col gap-1.5 text-sm text-ink-muted">
                <li>• {t.delivery.shipping.tashkent}</li>
                <li>• {t.delivery.shipping.regions}</li>
                <li>• {t.delivery.shipping.free}</li>
                <li>• {t.delivery.shipping.courier}</li>
              </ul>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl bg-surface-low p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <CreditCard className="size-5" />
                </span>
                <h3 className="text-base font-bold text-ink">{t.delivery.payment.title}</h3>
              </div>
              <ul className="flex flex-col gap-1.5 text-sm text-ink-muted">
                <li>• {t.delivery.payment.cash}</li>
                <li>• {t.delivery.payment.card}</li>
                <li>• {t.delivery.payment.apps}</li>
                <li>• {t.delivery.payment.transfer}</li>
              </ul>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl bg-surface-low p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <ShieldCheck className="size-5" />
                </span>
                <h3 className="text-base font-bold text-ink">{t.delivery.warranty.title}</h3>
              </div>
              <ul className="flex flex-col gap-1.5 text-sm text-ink-muted">
                <li>• {t.delivery.warranty.official}</li>
                <li>• {t.delivery.warranty.return}</li>
                <li>• {t.delivery.warranty.service}</li>
                <li>• {t.delivery.warranty.exchange}</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

export default Contact;
