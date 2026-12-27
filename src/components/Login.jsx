import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { toast } from 'react-toastify';
import * as api from '../api/supabaseApi';
import { useLanguage } from '../i18n/LanguageContext';
import { Button } from './ui/Primitives';

const Login = ({ onAuthSuccess }) => {
  const { t } = useLanguage();
  const [error, setError] = useState('');
  const [tgAuth, setTgAuth] = useState(null); // { code, botUrl }
  const [tgLoading, setTgLoading] = useState(false);
  const tgPollRef = useRef(null);

  // Two-Step Verification (2FA second password) state
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFaHint, setTwoFaHint] = useState('');
  const [twoFaName, setTwoFaName] = useState('');
  const [twoFaPassword, setTwoFaPassword] = useState('');
  const [verifying2FA, setVerifying2FA] = useState(false);

  const stopPolling = () => {
    if (tgPollRef.current) {
      clearInterval(tgPollRef.current);
      tgPollRef.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const handleTelegramLogin = async () => {
    try {
      setError('');
      setTgLoading(true);
      const data = await api.initTelegramLogin();
      if (!data?.code || !data?.botUrl) {
        setError(t.login.tgUnavailable || 'Telegram bot hozircha ulanmagan.');
        setTgLoading(false);
        return;
      }

      setTgAuth({ code: data.code, botUrl: data.botUrl });
      window.open(data.botUrl, '_blank', 'noopener,noreferrer');

      stopPolling();
      tgPollRef.current = setInterval(async () => {
        try {
          const res = await api.checkTelegramLoginStatus(data.code);
          if (res?.status === 'requires_2fa') {
            stopPolling();
            setTgLoading(false);
            setRequires2FA(true);
            setTwoFaHint(res.hint || '');
            setTwoFaName(res.firstName || '');
            return;
          }
          if (res?.status === 'approved' && res?.user) {
            stopPolling();
            setTgLoading(false);
            setTgAuth(null);
            toast.success(t.login.tgSuccess || 'Telegram orqali muvaffaqiyatli kirdingiz!');
            onAuthSuccess?.(res.user);
          }
        } catch (err) {
          if (err?.response?.status === 410 || err?.response?.status === 404) {
            stopPolling();
            setTgLoading(false);
            setTgAuth(null);
            setError(t.login.tgExpired || "Kirish kodi muddati tugadi. Qayta urinib ko'ring.");
          }
        }
      }, 2000);
    } catch {
      setTgLoading(false);
      setError(t.login.tgUnavailable || 'Telegram orqali kirishda xatolik yuz berdi.');
    }
  };

  const resetToStart = () => {
    stopPolling();
    setTgAuth(null);
    setTgLoading(false);
    setRequires2FA(false);
    setTwoFaPassword('');
    setTwoFaHint('');
    setTwoFaName('');
    setError('');
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    if (!tgAuth?.code || !twoFaPassword) {
      setError(t.login.twoFaRequired || 'Ikki bosqichli parolni kiriting.');
      return;
    }

    try {
      setVerifying2FA(true);
      setError('');
      const user = await api.verifyTelegram2FA(tgAuth.code, twoFaPassword);
      if (user) {
        toast.success(t.login.tgSuccess || 'Muvaffaqiyatli kirdingiz!');
        onAuthSuccess?.(user);
      }
    } catch (err) {
      setError(err?.response?.data?.error || t.login.twoFaInvalid || "Ikki bosqichli parol noto'g'ri.");
    } finally {
      setVerifying2FA(false);
    }
  };

  const inputClass =
    'h-12 w-full rounded-xl border border-outline-variant bg-surface-lowest px-4 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10';

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface px-4 py-12">
      <div className="tonal-card w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-obsidian font-mono text-sm font-bold text-white ring-1 ring-gold/45">
            {requires2FA ? <Lock className="size-5 text-gold" /> : '999'}
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {requires2FA
              ? t.login.twoFaTitle || 'Ikki bosqichli autentifikatsiya'
              : t.login.tgHeadline || "Telegram orqali kirish"}
          </h1>
          <p className="mt-2 max-w-xs text-sm leading-5 text-ink-muted">
            {requires2FA
              ? `${twoFaName ? `${twoFaName}, ` : ''}${t.login.twoFaDesc || 'hisobingizni tasdiqlash uchun ikkinchi parolingizni kiriting.'}`
              : t.login.tgSubtitle || "Telegram bot havolasini bosib 'Start' tugmasini bosing — veb-saytga avtomatik ro'yxatdan o'tasiz va kirasiz."}
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-primary-container px-4 py-3 text-sm font-semibold text-primary-on-container">
            {error}
          </div>
        )}

        {requires2FA ? (
          <form onSubmit={handleVerify2FA} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">
                {t.login.twoFaLabel || 'Ikkinchi parol'}
              </span>
              <input
                type="password"
                value={twoFaPassword}
                onChange={(e) => {
                  setTwoFaPassword(e.target.value);
                  setError('');
                }}
                className={inputClass}
                placeholder="••••••••"
                autoFocus
              />
            </label>

            {twoFaHint && (
              <p className="rounded-xl bg-surface-low px-3.5 py-2 text-xs font-medium text-ink-muted">
                <strong>{t.login.twoFaHintLabel || 'Eslatma'}:</strong> {twoFaHint}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" disabled={verifying2FA} className="w-full">
              <ShieldCheck className="size-4" />
              <span>
                {verifying2FA
                  ? t.common.loading
                  : t.login.twoFaConfirm || 'Tasdiqlash va kirish'}
              </span>
            </Button>

            <button
              type="button"
              onClick={resetToStart}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-ink-muted transition hover:text-ink"
            >
              <ArrowLeft className="size-3.5" />
              <span>{t.login.backToLogin || 'Ortga'}</span>
            </button>
          </form>
        ) : tgAuth ? (
          <div className="flex flex-col items-center gap-3.5 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center">
            <Loader2 className="size-7 animate-spin text-sky-600" />
            <p className="text-sm font-bold text-sky-950">
              {t.login.tgWaiting || 'Telegram botda "Start" tugmasini bosing — avtomatik ro‘yxatdan o‘tasiz va kirasiz.'}
            </p>
            <a
              href={tgAuth.botUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#229ED9] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1a8bc2]"
            >
              <Send className="size-4" />
              <span>{t.login.tgOpenBot || 'Telegram botni ochish'}</span>
            </a>
            <button
              type="button"
              onClick={resetToStart}
              className="text-xs font-semibold text-ink-muted hover:text-ink"
            >
              {t.productModal.cancel}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <button
              type="button"
              onClick={handleTelegramLogin}
              disabled={tgLoading}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[#229ED9] px-6 text-base font-extrabold text-white shadow-md shadow-sky-500/20 transition hover:bg-[#1a8bc2] active:scale-[0.98] disabled:opacity-60"
            >
              <Send className="size-5" />
              <span>{t.login.tgButton || "Telegram orqali kirish / ro'yxatdan o'tish"}</span>
            </button>

            <div className="grid gap-3 rounded-2xl bg-surface-low p-4 text-xs text-ink-muted">
              <div className="flex items-start gap-2.5">
                <UserCheck className="mt-0.5 size-4 flex-shrink-0 text-emerald-600" />
                <span>
                  {t.login.tgBenefit1 || "1 bosishda hisob ochiladi va telefon raqami ulanadi"}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Send className="mt-0.5 size-4 flex-shrink-0 text-sky-600" />
                <span>
                  {t.login.tgBenefit2 || "Buyurtma holati o'zgarganda Telegramda xabar keladi"}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 flex-shrink-0 text-gold" />
                <span>
                  {t.login.tgBenefit3 || "Adminlar uchun profil sozlamalarida 2 bosqichli parol (2FA) mavjud"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default Login;
