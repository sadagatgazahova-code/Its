import React, { useEffect, useState } from 'react';
import { LogOut, Check } from 'lucide-react';
import type { AuthUser, PostDto } from '../shared/types';
import { AVAILABLE_AVATAR_EMOJIS, FREE_PROFILE_PINS } from '../shared/validation';
import { api } from '../utils/api';

interface ProfileViewProps {
  currentUser: AuthUser | null;
  userPosts: PostDto[];
  onProfileUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  onRequireAuth: () => void;
}

export function ProfileView({
  currentUser,
  userPosts,
  onProfileUpdated,
  onLogout,
  onRequireAuth,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(currentUser?.displayName ?? '');
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [avatarEmoji, setAvatarEmoji] = useState(currentUser?.avatarEmoji ?? '⚡');
  const [pinLabel, setPinLabel] = useState(currentUser?.pinLabel ?? 'Открытый доступ');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setDisplayName(currentUser.displayName);
      setBio(currentUser.bio);
      setAvatarEmoji(currentUser.avatarEmoji);
      setPinLabel(currentUser.pinLabel || 'Открытый доступ');
    }
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-[#141414] dark:text-[#F4F4F6]">Войдите по почте</h2>
        <p className="text-sm text-[#5A5D66] dark:text-[#9EA2AE] max-w-sm mx-auto">
          Настройте свой профиль, выберите клан-аватар и бесплатный значок — все возможности доступны без подписки.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-5 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold cursor-pointer"
        >
          Войти или зарегистрироваться
        </button>
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await api.updateProfile({ displayName, bio, avatarEmoji, pinLabel });
      onProfileUpdated(res.user);
      setSavedMsg('Профиль обновлён');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-3xl shrink-0">
              {currentUser.avatarEmoji}
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#141414] dark:text-[#F4F4F6]">{currentUser.displayName}</h2>
              <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] mt-0.5 flex flex-wrap items-center gap-1.5">
                <span>@{currentUser.username}</span>
                <span aria-hidden="true">·</span>
                <span>{currentUser.email}</span>
                {currentUser.pinLabel && currentUser.pinLabel !== 'Без значка' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#2589FF] font-medium">{currentUser.pinLabel}</span>
                  </>
                )}
              </div>
              <div className="mt-2 text-xs text-[#5A5D66] dark:text-[#9EA2AE] tabular-nums flex items-center gap-3">
                <span>
                  <strong className="text-[#141414] dark:text-white">{currentUser.postsCount}</strong> постов
                </span>
                <span>
                  <strong className="text-[#141414] dark:text-white">{currentUser.followersCount}</strong> подписчиков
                </span>
                <span>
                  <strong className="text-[#141414] dark:text-white">{currentUser.followingCount}</strong> подписок
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] px-3 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Выйти</span>
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-6 pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
                Имя в профиле
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />
            </div>

            <div>
              <label htmlFor="profile-pin" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
                Бесплатный значок профиля
              </label>
              <select
                id="profile-pin"
                value={pinLabel}
                onChange={(e) => setPinLabel(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              >
                {FREE_PROFILE_PINS.map((pin) => (
                  <option key={pin} value={pin}>
                    {pin}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="profile-bio" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
              О себе
            </label>
            <textarea
              id="profile-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Расскажите о себе..."
              className="w-full p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1.5">
              Клан-аватар
            </span>
            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_AVATAR_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatarEmoji(emoji)}
                  aria-label={`Аватар ${emoji}`}
                  className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center cursor-pointer ${
                    avatarEmoji === emoji
                      ? 'bg-[#2589FF]/15 ring-2 ring-[#2589FF]'
                      : 'bg-[#F5F5F7] dark:bg-[#232328]'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          {savedMsg && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {savedMsg}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Сохраняем...' : 'Сохранить изменения'}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5">
        <h3 className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] mb-3">
          Ваши публикации ({userPosts.length})
        </h3>
        {userPosts.length === 0 ? (
          <p className="text-sm text-[#7A7E89]">Вы ещё не опубликовали ни одного поста.</p>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {userPosts.map((p) => (
              <div key={p.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm text-[#141414] dark:text-[#EAECEF]">{p.content}</p>
                <div className="mt-1.5 text-xs text-[#7A7E89] tabular-nums">
                  Лайков: {p.likesCount} · Комментариев: {p.commentsCount}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
