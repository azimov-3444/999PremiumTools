import React from 'react';
import { Award, CheckCircle2, Clock, Headphones, ShieldCheck, Truck } from 'lucide-react';
import SEO from './SEO';
import { useLanguage } from '../i18n/LanguageContext';

const About = () => {
  const { t } = useLanguage();

  const advantages = [
    { icon: Award, title: t.about.why.quality, text: t.about.why.qualityText },
    { icon: Clock, title: t.about.why.experience, text: t.about.why.experienceText },
    { icon: Truck, title: t.about.why.delivery, text: t.about.why.deliveryText },
    { icon: Headphones, title: t.about.why.support, text: t.about.why.supportText },
  ];

  const values = [
    { label: t.about.values.quality, text: t.about.values.qualityText },
    { label: t.about.values.service, text: t.about.values.serviceText },
    { label: t.about.values.innovation, text: t.about.values.innovationText },
    { label: t.about.values.trust, text: t.about.values.trustText },
  ];

  return (
    <main className="min-h-screen bg-surface py-10 md:py-16">
      <SEO title={t.about.title} description={t.about.subtitle} />

      <div className="container mx-auto max-w-4xl px-4 lg:px-6">
        <header className="mb-10 md:mb-12">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {t.about.title}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-ink-muted sm:text-lg">
            {t.about.subtitle}
          </p>
        </header>

        <div className="flex flex-col gap-8">
          {/* Company Story */}
          <section className="tonal-card rounded-3xl p-6 md:p-8">
            <h2 className="text-xl font-extrabold text-ink sm:text-2xl">{t.about.story.title}</h2>
            <p className="mt-4 text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">
              {t.about.story.text}
            </p>
          </section>

          {/* Advantages */}
          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-extrabold text-ink sm:text-2xl">{t.about.why.title}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {advantages.map(({ icon: Icon, title, text }) => (
                <div key={title} className="tonal-card flex items-start gap-4 rounded-2xl p-5">
                  <div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Icon className="size-5 stroke-[1.9]" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-bold text-ink">{title}</h3>
                    <p className="text-sm leading-6 text-ink-muted">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Values */}
          <section className="tonal-card rounded-3xl p-6 md:p-8">
            <h2 className="text-xl font-extrabold text-ink sm:text-2xl">{t.about.values.title}</h2>
            <ul className="mt-5 flex flex-col gap-3.5">
              {values.map((item) => (
                <li key={item.label} className="flex items-start gap-3 text-sm leading-6 sm:text-base">
                  <CheckCircle2 className="mt-1 size-5 flex-shrink-0 text-primary" />
                  <span className="text-ink-muted">
                    <strong className="font-bold text-ink">{item.label}:</strong> {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Mission */}
          <section className="rounded-3xl bg-obsidian p-6 text-white md:p-8">
            <div className="flex items-center gap-2.5 text-gold">
              <ShieldCheck className="size-5" />
              <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                {t.about.mission.title}
              </h2>
            </div>
            <p className="mt-4 text-sm leading-7 text-white/75 sm:text-base sm:leading-8">
              {t.about.mission.text}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
};

export default About;
