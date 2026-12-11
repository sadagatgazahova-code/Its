import React, { useState } from 'react';
import { ArrowRight, Plus, Users } from 'lucide-react';
import type { AuthUser, ChatSummaryDto } from '../shared/types';
import { AVAILABLE_AVATAR_EMOJIS } from '../shared/validation';
import { api } from '../utils/api';

interface PortalViewProps {
  currentUser: AuthUser | null;
  rooms: ChatSummaryDto[];
  onlineCount: number;
  onEnterRoom: (chatId: string) => void;
  onRoomCreated: (chat: ChatSummaryDto) => void;
  onRequireAuth: () => void;
}

export function PortalView({
  currentUser,
  rooms,
  onlineCount,
  onEnterRoom,
  onRoomCreated,
  onRequireAuth,
}: PortalViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topicTag, setTopicTag] = useState('портал');
  const [avatarEmoji, setAvatarEmoji] = useState<string>('🪐');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    setError(null);
    if (title.trim().length < 2) {
      setError('Название комнаты должно быть не короче 2 символов');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createRoom({
        title: title.trim(),
        description: description.trim(),
        topicTag: topicTag.trim(),
        avatarEmoji,
      });
      onRoomCreated(res.chat);
      setTitle('');
      setDescription('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания комнаты');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#141414] dark:text-[#F4F4F6]">
            Открытый Портал комнат
          </h2>
          <p className="mt-1 text-sm text-[#5A5D66] dark:text-[#9EA2AE]">
            Вход в любую комнату в один клик — без инвайтов, подписок и закрытых списков. Сейчас в сети: {Math.max(1, onlineCount)}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) return onRequireAuth();
            setShowForm((v) => !v);
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Скрыть форму' : 'Создать комнату'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="room-title" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1">
                Название комнаты
              </label>
              <input
                id="room-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Ночной джем"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />
            </div>
            <div>
              <label htmlFor="room-topic" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1">
                Тема
              </label>
              <input
                id="room-topic"
                type="text"
                value={topicTag}
                onChange={(e) => setTopicTag(e.target.value)}
                placeholder="звук, код, дизайн..."
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="room-desc" className="block text-xs font-medium text-[#5A5D66] dark:text-[#9EA2AE] mb-1">
              Описание
            </label>
            <input
              id="room-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="О чём общаемся в этой комнате..."
              className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {AVAILABLE_AVATAR_EMOJIS.slice(0, 10).map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setAvatarEmoji(emoji)}
                aria-label={`Иконка комнаты ${emoji}`}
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

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="min-h-[42px] px-5 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold cursor-pointer"
          >
            {creating ? 'Создаём...' : 'Открыть комнату'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {rooms.map((room) => (
          <div
            key={room.id}
            className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-2xl shrink-0">
                  {room.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#141414] dark:text-[#F4F4F6] truncate">
                    {room.title}
                  </h3>
                  <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] flex items-center gap-1.5">
                    <span>#{room.topicTag}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3 h-3" />
                      {room.membersCount} уч.
                    </span>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#3D4047] dark:text-[#C5C8D1]">
                {room.description}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEnterRoom(room.id)}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#F2F3F7] dark:bg-[#232328] hover:bg-[#2589FF] hover:text-white text-[#141414] dark:text-[#F4F4F6] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Войти в комнату</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
