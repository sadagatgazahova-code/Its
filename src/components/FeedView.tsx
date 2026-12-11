import React, { useState } from 'react';
import {
  Heart,
  MessageCircle,
  Repeat2,
  BarChart2,
  Image as ImageIcon,
  Send,
  X,
  Plus,
  Check,
  MessageSquare,
} from 'lucide-react';
import type { AuthUser, CommentDto, PostDto } from '../shared/types';
import { formatCompactCount, formatRelativeTimeRu } from '../shared/validation';
import { api } from '../utils/api';

const STUDIO_PHOTOS = [
  { label: 'Рабочий стол', url: '/src/assets/images/feed_coffee_setup_1796969765833.jpg' },
  { label: 'Синтезатор', url: '/src/assets/images/feed_synth_studio_1796969763010.jpg' },
  { label: 'Вечерний город', url: '/src/assets/images/feed_city_dusk_1796969765295.jpg' },
];

interface FeedViewProps {
  currentUser: AuthUser | null;
  posts: PostDto[];
  filter: 'all' | 'following' | 'polls';
  activeTag: string | null;
  activeClan: string | null;
  loading: boolean;
  onFilterChange: (next: 'all' | 'following' | 'polls') => void;
  onClearExtraFilter: () => void;
  onSelectTag: (tag: string) => void;
  onRequireAuth: () => void;
  onPostCreated: (post: PostDto) => void;
  onPostUpdated: (post: PostDto) => void;
  onStartDmWithAuthor: (userId: string) => void;
}

export function FeedView({
  currentUser,
  posts,
  filter,
  activeTag,
  activeClan,
  loading,
  onFilterChange,
  onClearExtraFilter,
  onSelectTag,
  onRequireAuth,
  onPostCreated,
  onPostUpdated,
  onStartDmWithAuthor,
}: FeedViewProps) {
  const [draft, setDraft] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [showPollBuilder, setShowPollBuilder] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const [openCommentsFor, setOpenCommentsFor] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentDto[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setComposerError(null);
    const trimmed = draft.trim();
    if (!trimmed) {
      setComposerError('Напишите текст поста');
      return;
    }
    const cleanPoll = showPollBuilder ? pollOptions.map((o) => o.trim()).filter(Boolean) : undefined;
    if (showPollBuilder && (!cleanPoll || cleanPoll.length < 2)) {
      setComposerError('Добавьте минимум 2 варианта ответа для опроса');
      return;
    }
    setPublishing(true);
    try {
      const res = await api.createPost({
        content: trimmed,
        imageUrl: selectedImage,
        pollOptions: cleanPoll,
      });
      onPostCreated(res.post);
      setDraft('');
      setSelectedImage(null);
      setShowImagePicker(false);
      setShowPollBuilder(false);
      setPollOptions(['', '']);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Ошибка публикации');
    } finally {
      setPublishing(false);
    }
  }

  async function handleLike(postId: string) {
    if (!currentUser) return onRequireAuth();
    try {
      const res = await api.toggleLike(postId);
      onPostUpdated(res.post);
    } catch {
      // handled gracefully
    }
  }

  async function handleRepost(postId: string) {
    if (!currentUser) return onRequireAuth();
    try {
      const res = await api.toggleRepost(postId);
      onPostUpdated(res.post);
    } catch {
      // handled gracefully
    }
  }

  async function handleVote(postId: string, optionId: string) {
    if (!currentUser) return onRequireAuth();
    try {
      const res = await api.votePoll(postId, optionId);
      onPostUpdated(res.post);
    } catch {
      // handled gracefully
    }
  }

  async function toggleComments(postId: string) {
    if (openCommentsFor === postId) {
      setOpenCommentsFor(null);
      return;
    }
    setOpenCommentsFor(postId);
    setCommentDraft('');
    try {
      const res = await api.getComments(postId);
      setCommentsMap((prev) => ({ ...prev, [postId]: res.comments }));
    } catch {
      // ignore
    }
  }

  async function handleAddComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    const text = commentDraft.trim();
    if (!text) return;
    try {
      const res = await api.createComment(postId, text);
      setCommentsMap((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), res.comment],
      }));
      setCommentDraft('');
      const target = posts.find((p) => p.id === postId);
      if (target) {
        onPostUpdated({ ...target, commentsCount: target.commentsCount + 1 });
      }
    } catch {
      // ignore
    }
  }

  function renderContentWithTags(text: string) {
    const parts = text.split(/(#[a-zA-Zа-яА-ЯёЁ0-9_]{2,40})/g);
    return parts.map((part, idx) =>
      part.startsWith('#') ? (
        <button
          key={idx}
          type="button"
          onClick={() => onSelectTag(part.slice(1).toLowerCase())}
          className="text-[#2589FF] hover:underline font-medium cursor-pointer"
        >
          {part}
        </button>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      ),
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAECEF] dark:bg-[#1C1C21]" role="tablist" aria-label="Фильтр ленты">
          {(
            [
              { id: 'all', label: 'Все посты' },
              { id: 'following', label: 'Подписки' },
              { id: 'polls', label: 'Опросы' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => onFilterChange(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-[#141418] text-[#141414] dark:text-white shadow-xs'
                  : 'text-[#5A5D66] dark:text-[#9EA2AE] hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(activeTag || activeClan) && (
          <button
            type="button"
            onClick={onClearExtraFilter}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2589FF] hover:underline min-h-[36px] px-2 cursor-pointer"
          >
            <span>Фильтр: {activeTag ? `#${activeTag}` : `клан ${activeClan}`}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleCreatePost}
        className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-4"
      >
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-full bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-lg shrink-0">
            {currentUser?.avatarEmoji ?? '⚡'}
          </div>
          <div className="flex-1 min-w-0">
            <label htmlFor="post-composer-input" className="sr-only">
              Новый пост
            </label>
            <textarea
              id="post-composer-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={2}
              placeholder={
                currentUser
                  ? 'Поделитесь мыслью, добавьте #хэштег или опрос...'
                  : 'Войдите по почте, чтобы публиковать посты и голосовать...'
              }
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#141414] dark:text-[#F4F4F6] placeholder:text-[#7A7E89] focus:outline-none"
            />

            {selectedImage && (
              <div className="relative mt-2 rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
                <img
                  src={selectedImage}
                  alt="Выбранное фото"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  aria-label="Удалить фото"
                  className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {showImagePicker && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {STUDIO_PHOTOS.map((photo) => (
                  <button
                    key={photo.url}
                    type="button"
                    onClick={() => {
                      setSelectedImage(photo.url);
                      setShowImagePicker(false);
                    }}
                    className="group relative rounded-xl overflow-hidden border border-black/10 dark:border-white/10 aspect-4/3 cursor-pointer"
                  >
                    <img
                      src={photo.url}
                      alt={photo.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1 text-[11px] font-medium text-white text-left">
                      {photo.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {showPollBuilder && (
              <div className="mt-3 space-y-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                {pollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                    }}
                    placeholder={`Вариант ${idx + 1}`}
                    aria-label={`Вариант опроса ${idx + 1}`}
                    className="w-full h-10 px-3 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                  />
                ))}
                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions([...pollOptions, ''])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2589FF] hover:underline py-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Добавить вариант
                  </button>
                )}
              </div>
            )}

            {composerError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {composerError}
              </p>
            )}

            <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowImagePicker((v) => !v)}
                  aria-label="Прикрепить фото"
                  className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    showImagePicker || selectedImage
                      ? 'text-[#2589FF] bg-[#2589FF]/10'
                      : 'text-[#5A5D66] dark:text-[#9EA2AE] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">Фото</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPollBuilder((v) => !v)}
                  aria-label="Добавить опрос"
                  className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    showPollBuilder
                      ? 'text-[#2589FF] bg-[#2589FF]/10'
                      : 'text-[#5A5D66] dark:text-[#9EA2AE] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <BarChart2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Опрос</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={publishing}
                className="min-h-[40px] px-4 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {publishing ? 'Публикация...' : 'Опубликовать'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Posts list */}
      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-8 text-center text-sm text-[#5A5D66] dark:text-[#9EA2AE]">
          Загружаем ленту...
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-8 text-center text-sm text-[#5A5D66] dark:text-[#9EA2AE]">
          По выбранному фильтру пока нет постов.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const comments = commentsMap[post.id] ?? [];
            const isCommentsOpen = openCommentsFor === post.id;

            return (
              <article
                key={post.id}
                className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-lg shrink-0">
                      {post.author.avatarEmoji}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[15px] text-[#141414] dark:text-[#F4F4F6] truncate">
                          {post.author.displayName}
                        </span>
                        {post.author.verified && (
                          <Check className="w-3.5 h-3.5 text-[#2589FF] shrink-0" aria-label="Подтверждён" />
                        )}
                      </div>
                      <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] flex items-center gap-1.5 flex-wrap">
                        <span>@{post.author.username}</span>
                        {post.author.pinLabel && post.author.pinLabel !== 'Без значка' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{post.author.pinLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTimeRu(post.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {(!currentUser || currentUser.id !== post.author.id) && (
                    <button
                      type="button"
                      onClick={() => onStartDmWithAuthor(post.author.id)}
                      aria-label={`Написать ${post.author.displayName}`}
                      className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#2589FF] hover:bg-[#2589FF]/10 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Написать</span>
                    </button>
                  )}
                </div>

                <p className="mt-3 text-[15px] leading-relaxed text-[#141414] dark:text-[#EAECEF] whitespace-pre-wrap break-words">
                  {renderContentWithTags(post.content)}
                </p>

                {post.imageUrl && !brokenImages[post.id] && (
                  <div className="mt-3 rounded-xl overflow-hidden border border-black/[0.06] dark:border-white/[0.08]">
                    <img
                      src={post.imageUrl}
                      alt={`Иллюстрация к посту ${post.author.displayName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [post.id]: true }))}
                      className="w-full max-h-[360px] object-cover"
                    />
                  </div>
                )}

                {post.quotedPost && (
                  <div className="mt-3 rounded-xl bg-[#F6F7F9] dark:bg-[#131317] border border-black/[0.06] dark:border-white/[0.08] p-3">
                    <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] flex items-center gap-1.5">
                      <span>{post.quotedPost.author.avatarEmoji}</span>
                      <span className="font-semibold text-[#141414] dark:text-[#F4F4F6]">
                        {post.quotedPost.author.displayName}
                      </span>
                      <span>@{post.quotedPost.author.username}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#3D4047] dark:text-[#C5C8D1] line-clamp-3">
                      {post.quotedPost.content}
                    </p>
                  </div>
                )}

                {post.poll && (
                  <div className="mt-3 space-y-2">
                    {post.poll.options.map((opt) => {
                      const pct =
                        post.poll && post.poll.totalVotes > 0
                          ? Math.round((opt.votes / post.poll.totalVotes) * 100)
                          : 0;
                      const isVoted = post.poll?.votedOptionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleVote(post.id, opt.id)}
                          className={`relative w-full min-h-[42px] px-3.5 py-2 rounded-xl border text-left overflow-hidden transition-colors cursor-pointer ${
                            isVoted
                              ? 'border-[#2589FF] bg-[#2589FF]/5'
                              : 'border-black/10 dark:border-white/10 hover:border-[#2589FF]/50'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-[#2589FF]/12 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium text-[#141414] dark:text-[#F4F4F6]">{opt.label}</span>
                            <span className="font-mono tabular-nums text-xs font-semibold text-[#5A5D66] dark:text-[#9EA2AE]">
                              {pct}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] tabular-nums">
                      Всего голосов: {post.poll.totalVotes}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-3.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#5A5D66] dark:text-[#9EA2AE]">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => handleLike(post.id)}
                      aria-label={`Лайкнуть пост ${post.author.displayName}`}
                      className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                        post.isLiked
                          ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.isLiked ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{formatCompactCount(post.likesCount)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleComments(post.id)}
                      aria-label={`Комментарии к посту ${post.author.displayName}`}
                      className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                        isCommentsOpen
                          ? 'text-[#2589FF] bg-[#2589FF]/10'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span className="tabular-nums">{formatCompactCount(post.commentsCount)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRepost(post.id)}
                      aria-label={`Репостнуть пост ${post.author.displayName}`}
                      className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                        post.isReposted
                          ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <Repeat2 className="w-4 h-4" />
                      <span className="tabular-nums">{formatCompactCount(post.repostsCount)}</span>
                    </button>
                  </div>

                  <span className="tabular-nums text-[12px] text-[#7A7E89]">
                    {formatCompactCount(post.viewsCount)} просм.
                  </span>
                </div>

                {/* Comments drawer */}
                {isCommentsOpen && (
                  <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
                    {comments.length === 0 ? (
                      <p className="text-xs text-[#7A7E89]">Комментариев пока нет — напишите первый.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {comments.map((c) => (
                          <div key={c.id} className="flex gap-2.5 text-sm">
                            <span className="text-base shrink-0 mt-0.5">{c.author.avatarEmoji}</span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="font-semibold text-[#141414] dark:text-[#F4F4F6]">
                                  {c.author.displayName}
                                </span>
                                <span className="text-[#7A7E89]">{formatRelativeTimeRu(c.createdAt)}</span>
                              </div>
                              <p className="text-[#2C2F36] dark:text-[#D5D8E0] text-sm mt-0.5 break-words">{c.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => handleAddComment(e, post.id)} className="flex gap-2">
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Написать комментарий..."
                        aria-label="Текст комментария"
                        className="flex-1 h-10 px-3 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
                      />
                      <button
                        type="submit"
                        aria-label="Отправить комментарий"
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white flex items-center justify-center cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
