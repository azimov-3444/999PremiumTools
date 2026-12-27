import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Compass, Home } from 'lucide-react';
import SEO from './SEO';
import { useLanguage } from '../i18n/LanguageContext';
import { Button } from './ui/Primitives';

const NotFound = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-surface px-4 py-16">
      <SEO title={t.notFound?.title} description={t.notFound?.description} />

      <div className="tonal-card flex w-full max-w-lg flex-col items-center rounded-3xl px-6 py-14 text-center sm:px-10">
        <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-obsidian font-mono text-xl font-extrabold text-gold ring-1 ring-gold/40">
          404
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          {t.notFound?.title}
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-6 text-ink-muted sm:text-base">
          {t.notFound?.description}
        </p>

        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button variant="primary" size="md" onClick={() => navigate('/')}>
            <Home className="size-4" />
            <span>{t.notFound?.goHome}</span>
          </Button>
          <Button variant="outline" size="md" onClick={() => navigate('/catalog')}>
            <Compass className="size-4" />
            <span>{t.notFound?.goCatalog}</span>
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </main>
  );
};

export default NotFound;
