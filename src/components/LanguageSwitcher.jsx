import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { cn } from '../utils/cn';

const LANGUAGES = [
    { code: 'uz', short: 'UZ', name: "O'zbekcha" },
    { code: 'ru', short: 'RU', name: 'Русский' },
    { code: 'en', short: 'EN', name: 'English' },
];

const LanguageSwitcher = () => {
    const { language, changeLanguage } = useLanguage();
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

    const currentLang = LANGUAGES.find((lang) => lang.code === language) || LANGUAGES[0];

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen]);

    return (
        <div ref={wrapperRef} className="relative">
            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-label="Language"
                className="flex h-10 items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3 text-xs font-bold text-ink transition-all duration-200 ease-m3-emphasized hover:border-outline hover:bg-surface-low sm:text-sm"
            >
                <Globe className="size-4 text-ink-muted" />
                <span>{currentLang.short}</span>
                <ChevronDown
                    className={cn(
                        'size-3.5 text-ink-muted transition-transform duration-200',
                        isOpen && 'rotate-180'
                    )}
                />
            </button>

            {isOpen && (
                <div
                    role="listbox"
                    className="absolute right-0 z-50 mt-2 w-40 overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest p-1.5 shadow-tonal-lg"
                >
                    {LANGUAGES.map((lang) => {
                        const active = language === lang.code;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                    changeLanguage(lang.code);
                                    setIsOpen(false);
                                }}
                                className={cn(
                                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors',
                                    active
                                        ? 'bg-primary-container text-primary-on-container'
                                        : 'text-ink hover:bg-surface-low'
                                )}
                            >
                                <span>{lang.name}</span>
                                {active && <Check className="size-4 text-primary" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default LanguageSwitcher;
