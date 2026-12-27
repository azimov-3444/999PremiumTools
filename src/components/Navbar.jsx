import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Home,
  LayoutGrid,
  Heart,
  ShoppingBag,
  Phone,
  Menu,
  X,
  Shield,
  LogOut,
  User,
} from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageContext';
import { Button } from './ui/Primitives';
import { cn } from '../utils/cn';

const Navbar = ({ currentUser, onLogout, onNavigate, favouritesCount = 0, cartCount = 0 }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { t } = useLanguage();
  const location = useLocation();

  const isActive = (path) => {
    if (path === '') return location.pathname === '/';
    return location.pathname === `/${path}`;
  };

  const handleNavigation = (path) => {
    onNavigate(path);
    setMobileMenuOpen(false);
  };

  const navLinkClass = (path) =>
    cn(
      'relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 ease-m3-emphasized',
      isActive(path)
        ? 'bg-primary-container text-primary-on-container'
        : 'text-ink-muted hover:bg-surface-low hover:text-ink'
    );

  const bottomTabs = [
    { path: '', label: t.home.title, icon: Home },
    { path: 'catalog', label: t.navbar.catalog, icon: LayoutGrid },
    { path: 'favourites', label: t.navbar.favorites, icon: Heart, badge: favouritesCount },
    { path: 'cart', label: t.navbar.cartShort, icon: ShoppingBag, badge: cartCount },
    { path: 'contact', label: t.navbar.contacts, icon: Phone },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-outline-variant/80 bg-surface/95 shadow-[0_1px_0_rgba(18,19,22,0.03)] backdrop-blur-sm">
        <div className="container mx-auto px-4 lg:px-6">
          <div className="flex h-16 items-center justify-between gap-3">
            {/* Brand Hallmark */}
            <button
              type="button"
              onClick={() => handleNavigation('')}
              className="group flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="flex size-9 flex-shrink-0 items-center justify-center rounded-xl bg-obsidian font-mono text-xs font-bold tracking-tight text-white shadow-tonal-sm ring-1 ring-gold/45 transition-transform duration-200 ease-m3-emphasized group-hover:scale-105">
                999
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-extrabold tracking-tight text-ink sm:text-base">
                  999 Premium Tools
                </span>
                <span className="hidden text-[11px] font-medium text-ink-muted sm:block">
                  {t.navbar.subtitle}
                </span>
              </div>
            </button>

            {/* Desktop Navigation */}
            <nav aria-label="Asosiy navigatsiya" className="hidden items-center gap-1 lg:flex">
              <button type="button" onClick={() => handleNavigation('catalog')} className={navLinkClass('catalog')}>
                {t.navbar.catalog}
              </button>
              <button type="button" onClick={() => handleNavigation('about')} className={navLinkClass('about')}>
                {t.navbar.about}
              </button>
              <button type="button" onClick={() => handleNavigation('contact')} className={navLinkClass('contact')}>
                {t.navbar.contacts}
              </button>
            </nav>

            {/* Desktop Actions */}
            <div className="hidden items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={() => handleNavigation('favourites')}
                className={cn(
                  'relative flex size-10 items-center justify-center rounded-full border transition-all duration-200 ease-m3-emphasized',
                  isActive('favourites')
                    ? 'border-primary/20 bg-primary-container text-primary'
                    : 'border-outline-variant bg-surface-lowest text-ink hover:border-outline hover:bg-surface-low'
                )}
                aria-label={t.navbar.favorites}
              >
                <Heart className={cn('size-[18px]', favouritesCount > 0 && 'fill-primary text-primary')} />
                {favouritesCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary font-mono text-[10px] font-bold text-white ring-2 ring-surface">
                    {favouritesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavigation('cart')}
                className={cn(
                  'relative flex h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-all duration-200 ease-m3-emphasized',
                  isActive('cart')
                    ? 'border-primary/20 bg-primary-container text-primary-on-container'
                    : 'border-outline-variant bg-surface-lowest text-ink hover:border-outline hover:bg-surface-low'
                )}
                aria-label={t.navbar.cart}
              >
                <ShoppingBag className="size-[18px]" />
                <span>{t.navbar.cart}</span>
                {cartCount > 0 && (
                  <span className="flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </button>

              <LanguageSwitcher />

              {currentUser ? (
                <div className="ml-1 flex items-center gap-2 border-l border-outline-variant pl-3">
                  <button
                    type="button"
                    onClick={() => handleNavigation('profile')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition',
                      isActive('profile')
                        ? 'bg-primary-container text-primary-on-container'
                        : 'text-ink hover:bg-surface-low'
                    )}
                    title={t.profile?.title || 'Shaxsiy kabinet'}
                  >
                    <User className="size-4 text-ink-muted" />
                    <span className="max-w-28 truncate">{currentUser.firstName || 'Profil'}</span>
                  </button>
                  {['moderator', 'admin', 'super_admin'].includes(currentUser.role) && (
                    <Button variant="secondary" size="sm" onClick={() => handleNavigation('admin')}>
                      <Shield className="size-3.5" />
                      {t.navbar.adminPanel}
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={onLogout}>
                    <LogOut className="size-3.5" />
                    {t.navbar.logout}
                  </Button>
                </div>
              ) : (
                <Button variant="primary" size="sm" onClick={() => handleNavigation('login')} className="ml-1 px-5">
                  {t.navbar.login}
                </Button>
              )}
            </div>

            {/* Mobile Top Actions */}
            <div className="flex flex-shrink-0 items-center gap-2 lg:hidden">
              <LanguageSwitcher />
              <button
                type="button"
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="flex size-11 items-center justify-center rounded-full border border-outline-variant bg-surface-lowest text-ink transition-colors hover:bg-surface-low"
                aria-label="Menyu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer Menu */}
          <div
            className={cn(
              'overflow-hidden transition-all duration-300 ease-m3-emphasized lg:hidden',
              mobileMenuOpen ? 'max-h-[480px] border-t border-outline-variant py-4 opacity-100' : 'max-h-0 opacity-0'
            )}
          >
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleNavigation('about')}
                className="flex min-h-11 items-center rounded-2xl px-4 text-left text-sm font-semibold text-ink transition hover:bg-surface-low"
              >
                {t.navbar.about}
              </button>
              <button
                type="button"
                onClick={() => handleNavigation('contact')}
                className="flex min-h-11 items-center rounded-2xl px-4 text-left text-sm font-semibold text-ink transition hover:bg-surface-low"
              >
                {t.navbar.contacts}
              </button>

              {currentUser ? (
                <div className="mt-2 flex flex-col gap-2 border-t border-outline-variant pt-3">
                  <button
                    type="button"
                    onClick={() => handleNavigation('profile')}
                    className="flex min-h-11 items-center gap-2 rounded-2xl px-4 text-left text-sm font-semibold text-ink transition hover:bg-surface-low"
                  >
                    <User className="size-4 text-primary" />
                    <span>{currentUser.firstName} {currentUser.lastName} · {t.profile?.title || 'Shaxsiy kabinet'}</span>
                  </button>
                  {['moderator', 'admin', 'super_admin'].includes(currentUser.role) && (
                    <Button variant="secondary" size="md" onClick={() => handleNavigation('admin')} className="w-full justify-start">
                      <Shield className="size-4" />
                      {t.navbar.adminPanel}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => {
                      onLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full justify-start"
                  >
                    <LogOut className="size-4" />
                    {t.navbar.logout}
                  </Button>
                </div>
              ) : (
                <div className="mt-2 border-t border-outline-variant pt-3">
                  <Button variant="primary" size="md" onClick={() => handleNavigation('login')} className="w-full">
                    {t.navbar.login}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Material 3 Mobile Bottom Navigation Bar (Thumb-Zone Ergonomics) */}
      <nav
        aria-label="Mobil navigatsiya"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-outline-variant bg-surface-lowest/98 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgba(18,19,22,0.08)] lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {bottomTabs.map(({ path, label, icon: Icon, badge }) => {
            const active = isActive(path);
            return (
              <button
                key={path || 'home'}
                type="button"
                onClick={() => handleNavigation(path)}
                className="group relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors"
              >
                <span
                  className={cn(
                    'relative flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 ease-m3-emphasized',
                    active
                      ? 'bg-primary-container text-primary-on-container'
                      : 'text-ink-muted group-hover:bg-surface-low group-hover:text-ink'
                  )}
                >
                  <Icon className={cn('size-5', active && path === 'favourites' && 'fill-current')} />
                  {badge > 0 && (
                    <span className="absolute -right-0.5 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-bold leading-[18px] text-white ring-2 ring-surface-lowest">
                      {badge}
                    </span>
                  )}
                </span>
                <span className={cn('truncate max-w-full px-1', active ? 'font-bold text-ink' : 'text-ink-muted')}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};

export default Navbar;
