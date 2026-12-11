import React, { useState } from 'react';
import { X, Mail, Lock, User, AtSign } from 'lucide-react';
import { AVAILABLE_AVATAR_EMOJIS } from '../shared/validation';
import { api } from '../utils/api';
import type { AuthUser } from '../shared/types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState<string>('⚡');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await api.signIn({ email, password });
        onAuthenticated(res.accessToken, res.user);
      } else {
        const res = await api.register({ email, password, username, displayName, avatarEmoji });
        onAuthenticated(res.accessToken, res.user);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить вход');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoAccount() {
    setMode('signin');
    setEmail('demo@itd.open');
    setPassword('demo1234');
    setError(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-black/10 dark:border-white/10 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold tracking-tight text-[#141414] dark:text-[#F4F4F6]">
              {mode === 'signin' ? 'Вход по почте' : 'Регистрация по почте'}
            </h2>
            <p className="mt-1 text-sm text-[#5A5D66] dark:text-[#9EA2AE]">
              Без номера телефона, SMS и подписок. Все чаты и Voice FX открыты сразу.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно входа"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5A5D66] hover:text-[#141414] dark:text-[#9EA2AE] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F0F1F4] dark:bg-[#232328]">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'signin'
                ? 'bg-white dark:bg-[#18181B] text-[#141414] dark:text-white shadow-sm'
                : 'text-[#5A5D66] dark:text-[#9EA2AE] hover:text-[#141414] dark:hover:text-white'
            }`}
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white dark:bg-[#18181B] text-[#141414] dark:text-white shadow-sm'
                : 'text-[#5A5D66] dark:text-[#9EA2AE] hover:text-[#141414] dark:hover:text-white'
            }`}
          >
            Создать аккаунт
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
              Электронная почта
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7E89]" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
                    Имя
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7E89]" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Максим"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-username" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
                    Никнейм
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7E89]" />
                    <input
                      id="auth-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="maxim_dev"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
                  Клан-аватар (бесплатно)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {AVAILABLE_AVATAR_EMOJIS.slice(0, 12).map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setAvatarEmoji(emoji)}
                      aria-label={`Выбрать аватар ${emoji}`}
                      className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center transition-colors ${
                        avatarEmoji === emoji
                          ? 'bg-[#2589FF]/15 ring-2 ring-[#2589FF]'
                          : 'bg-[#F5F5F7] dark:bg-[#232328] hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
              Пароль
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7E89]" />
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {submitting
              ? 'Подождите...'
              : mode === 'signin'
                ? 'Войти по почте'
                : 'Зарегистрироваться'}
          </button>

          {mode === 'signin' && (
            <button
              type="button"
              onClick={fillDemoAccount}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] hover:text-[#141414] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              Подставить тестовый аккаунт (demo@itd.open)
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
