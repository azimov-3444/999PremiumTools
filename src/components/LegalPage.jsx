import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import SEO from './SEO';
import { useLanguage } from '../i18n/LanguageContext';

const LegalPage = ({ type = 'privacy' }) => {
  const { t } = useLanguage();
  const isPrivacy = type === 'privacy';
  const content = isPrivacy ? t.legal?.privacy : t.legal?.terms;
  const Icon = isPrivacy ? ShieldCheck : FileText;

  return (
    <main className="min-h-screen bg-surface py-10 md:py-16">
      <SEO title={content?.title} description={content?.subtitle} />

      <div className="container mx-auto max-w-4xl px-4 lg:px-6">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-ink-muted transition hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          <span>{t.home?.title}</span>
        </Link>

        <header className="mb-8 md:mb-10">
          <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-primary-container text-primary">
            <Icon className="size-6" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {content?.title}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-ink-muted">
            {content?.subtitle}
          </p>
          {content?.updated && (
            <p className="mt-2 font-mono text-xs font-medium text-ink-muted">{content.updated}</p>
          )}
        </header>

        <div className="flex flex-col gap-5">
          {(content?.sections || []).map((section) => (
            <section key={section.heading} className="tonal-card rounded-3xl p-6 md:p-8">
              <h2 className="text-lg font-extrabold text-ink sm:text-xl">{section.heading}</h2>
              <p className="mt-3 text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
};

export default LegalPage;
