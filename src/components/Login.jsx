import React, { useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Button } from './ui/Primitives';

const Login = ({ onLogin }) => {
  const { t } = useLanguage();
  const [isRegister, setIsRegister] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.email || !formData.password) {
      setError(t.login.error);
      return;
    }

    if (isRegister && (!formData.firstName || !formData.lastName)) {
      setError(t.login.error);
      return;
    }

    const success = await onLogin(formData, isRegister);
    if (!success) {
      setError(isRegister ? t.login.emailExists : t.login.invalidCreds);
    }
  };

  const inputClass =
    'h-11 w-full rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-sm font-medium text-ink outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10';

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface px-4 py-12">
      <div className="tonal-card w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-obsidian font-mono text-sm font-bold text-white ring-1 ring-gold/45">
            999
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {isRegister ? t.login.signUp : t.login.signIn}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">999 Premium Tools</p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-primary-container px-4 py-3 text-sm font-semibold text-primary-on-container">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isRegister && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">{t.login.firstName}</span>
                <input
                  type="text"
                  name="firstName"
                  value={formData.firstName}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder={t.login.firstName}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">{t.login.lastName}</span>
                <input
                  type="text"
                  name="lastName"
                  value={formData.lastName}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder={t.login.lastName}
                />
              </label>
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink">{t.login.email}</span>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className={inputClass}
              placeholder="email@example.com"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink">{t.login.password}</span>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              className={inputClass}
              placeholder="••••••••"
            />
          </label>

          <Button type="submit" variant="primary" size="lg" className="mt-2 w-full">
            {isRegister ? t.login.register : t.login.submit}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
              setFormData({ firstName: '', lastName: '', email: '', password: '' });
            }}
            className="text-sm font-semibold text-primary hover:underline"
          >
            {isRegister ? t.login.haveAccount : t.login.noAccount}
          </button>
        </div>
      </div>
    </main>
  );
};

export default Login;
