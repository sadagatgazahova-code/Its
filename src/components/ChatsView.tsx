import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Mic,
  Play,
  Plus,
  Reply,
  Send,
  Square,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  BurnDurationSec,
  ChatMessageDto,
  ChatSummaryDto,
  UserPublic,
  VoiceEffectId,
  VoiceNotePayload,
} from '../shared/types';
import {
  ALLOWED_REACTION_EMOJIS,
  BURN_DURATION_OPTIONS,
  VOICE_EFFECTS,
  formatClockTime,
} from '../shared/validation';
import { api } from '../utils/api';
import { generateSyntheticVoiceClip, processRecordedBlob } from '../utils/voiceFx';

interface ChatsViewProps {
  currentUser: AuthUser | null;
  chats: ChatSummaryDto[];
  selectedChatId: string | null;
  messages: ChatMessageDto[];
  users: UserPublic[];
  onlineUserIds: string[];
  typingLabel: string | null;
  onSelectChat: (chatId: string) => void;
  onMessageSent: (msg: ChatMessageDto) => void;
  onReactionUpdated: (chatId: string, messageId: string, reactions: Record<string, string[]>) => void;
  onOpenDm: (peerUserId: string) => void;
  onTyping: (chatId: string) => void;
  onRequireAuth: () => void;
}

export function ChatsView({
  currentUser,
  chats,
  selectedChatId,
  messages,
  users,
  onlineUserIds,
  typingLabel,
  onSelectChat,
  onMessageSent,
  onReactionUpdated,
  onOpenDm,
  onTyping,
  onRequireAuth,
}: ChatsViewProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessageDto | null>(null);
  const [burnSec, setBurnSec] = useState<BurnDurationSec>(0);
  const [showVoiceStudio, setShowVoiceStudio] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState<VoiceEffectId>('intercom');
  const [recording, setRecording] = useState(false);
  const [pendingVoice, setPendingVoice] = useState<VoiceNotePayload | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(selectedChatId));
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [playingId, setPlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeChat = chats.find((c) => c.id === selectedChatId) ?? null;

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedChatId]);

  function handlePickChat(chatId: string) {
    onSelectChat(chatId);
    setMobileShowThread(true);
    setReplyTo(null);
  }

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    if (!activeChat) return;
    const text = draft.trim();
    if (!text && !pendingVoice) return;
    try {
      const res = await api.sendMessage(activeChat.id, {
        content: text,
        replyToId: replyTo?.id ?? null,
        voice: pendingVoice,
        burnAfterSec: burnSec,
      });
      onMessageSent(res.message);
      setDraft('');
      setReplyTo(null);
      setPendingVoice(null);
      setShowVoiceStudio(false);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Ошибка отправки');
    }
  }

  async function handleReaction(messageId: string, emoji: string) {
    if (!currentUser) return onRequireAuth();
    if (!activeChat) return;
    try {
      const res = await api.toggleReaction(activeChat.id, messageId, emoji);
      onReactionUpdated(activeChat.id, messageId, res.reactions);
    } catch {
      // ignore
    }
  }

  async function toggleMicRecording() {
    setVoiceError(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        try {
          const processed = await processRecordedBlob(blob, selectedEffect);
          setPendingVoice(processed);
        } catch {
          setPendingVoice(generateSyntheticVoiceClip(selectedEffect, 2));
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setVoiceError('Микрофон недоступен — нажмите «Тест-сэмпл», чтобы проверить DSP-эффект.');
    }
  }

  function createSynthVoice() {
    setVoiceError(null);
    const clip = generateSyntheticVoiceClip(selectedEffect, 2);
    setPendingVoice(clip);
  }

  function playVoice(id: string, payload: VoiceNotePayload) {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (playingId === id) {
      setPlayingId(null);
      return;
    }
    const url = payload.audioDataUrl || generateSyntheticVoiceClip(payload.effect, payload.durationSec).audioDataUrl;
    if (!url) return;
    const audio = new Audio(url);
    audioPlayerRef.current = audio;
    setPlayingId(id);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
  }

  function formatBurnRemaining(expiresAt: string | null): string | null {
    if (!expiresAt) return null;
    const leftSec = Math.max(0, Math.ceil((Date.parse(expiresAt) - nowTick) / 1000));
    if (leftSec >= 60) {
      const m = Math.floor(leftSec / 60);
      const s = leftSec % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    return `${leftSec}с`;
  }

  const otherUsers = users.filter((u) => !currentUser || u.id !== currentUser.id);

  return (
    <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] overflow-hidden grid grid-cols-1 lg:grid-cols-[310px_1fr] h-[calc(100vh-148px)] lg:h-[calc(100vh-84px)] min-h-[540px]">
      {/* Left: Chat List */}
      <aside
        className={`border-r border-black/[0.06] dark:border-white/[0.08] flex flex-col min-h-0 ${
          mobileShowThread && activeChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#141414] dark:text-[#F4F4F6]">Открытые чаты</h2>
            <p className="text-xs text-[#5A5D66] dark:text-[#9EA2AE]">Доступны всем без подписки</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) return onRequireAuth();
              setShowNewDmModal((v) => !v);
            }}
            aria-label="Начать новый личный чат"
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#2589FF]/10 text-[#2589FF] hover:bg-[#2589FF]/20 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Личка</span>
          </button>
        </div>

        {showNewDmModal && (
          <div className="p-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#131317] space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5A5D66] dark:text-[#9EA2AE]">
              <span>Открыть диалог с любым участником</span>
              <button
                type="button"
                onClick={() => setShowNewDmModal(false)}
                aria-label="Закрыть выбор собеседника"
                className="p-1 hover:text-[#141414] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1 max-h-44 overflow-y-auto">
              {otherUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    onOpenDm(u.id);
                    setShowNewDmModal(false);
                    setMobileShowThread(true);
                  }}
                  className="w-full min-h-[42px] px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span>{u.avatarEmoji}</span>
                    <span className="text-sm font-medium text-[#141414] dark:text-[#F4F4F6] truncate">
                      {u.displayName}
                    </span>
                  </span>
                  <span className="text-xs text-[#7A7E89]">@{u.username}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-black/[0.04] dark:divide-white/[0.05]">
          {chats.map((chat) => {
            const isActive = chat.id === activeChat?.id;
            const isPeerOnline = chat.peerUser ? onlineUserIds.includes(chat.peerUser.id) : false;
            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => handlePickChat(chat.id)}
                className={`w-full min-h-[68px] px-4 py-3 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#2589FF]/10 dark:bg-[#2589FF]/15'
                    : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="w-11 h-11 rounded-2xl bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-xl shrink-0">
                  {chat.avatarEmoji}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#141414] dark:text-[#F4F4F6] truncate">
                      {chat.title}
                    </span>
                    {chat.lastMessage && (
                      <span className="text-[11px] font-mono tabular-nums text-[#7A7E89] shrink-0">
                        {formatClockTime(chat.lastMessage.createdAt)}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[#5A5D66] dark:text-[#9EA2AE] truncate">
                    {chat.lastMessage
                      ? `${chat.lastMessage.senderName}: ${chat.lastMessage.content}`
                      : chat.description || 'Начните диалог'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#7A7E89]">
                    {chat.kind === 'group'
                      ? `Комната · ${chat.membersCount} уч.`
                      : isPeerOnline
                        ? 'Личка · в сети'
                        : 'Личка'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Thread */}
      <section
        className={`flex flex-col min-h-0 ${
          !mobileShowThread || !activeChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {!activeChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-sm text-[#5A5D66] dark:text-[#9EA2AE]">
            Выберите комнату или личный диалог слева.
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Назад к списку чатов"
                  className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="w-10 h-10 rounded-xl bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-lg shrink-0">
                  {activeChat.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] truncate">
                    {activeChat.title}
                  </h3>
                  <p className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] truncate">
                    {typingLabel
                      ? typingLabel
                      : activeChat.kind === 'group'
                        ? `Открытая комната · участников: ${activeChat.membersCount}`
                        : `Личный диалог · @${activeChat.peerUser?.username ?? ''}`}
                  </p>
                </div>
              </div>

              <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] hidden sm:block whitespace-nowrap">
                {onlineUserIds.length > 0 ? `В сети: ${onlineUserIds.length}` : 'Чат синхронизирован'}
              </div>
            </header>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FB] dark:bg-[#111114]">
              {messages.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#7A7E89]">
                  Здесь пока тихо. Напишите первое сообщение или отправьте голосовое с эффектом.
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = currentUser?.id === msg.sender.id;
                  const burnLeft = formatBurnRemaining(msg.expiresAt);
                  const fxMeta = msg.voice
                    ? VOICE_EFFECTS.find((e) => e.id === msg.voice?.effect)?.label ?? msg.voice.effect
                    : null;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 overflow-hidden ${
                          isMine
                            ? 'bg-[#2589FF] text-white'
                            : 'bg-white dark:bg-[#1C1C21] text-[#141414] dark:text-[#F4F4F6] border border-black/[0.06] dark:border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px] opacity-80 mb-1">
                          <span className="font-semibold truncate">
                            {msg.sender.avatarEmoji} {msg.sender.displayName}
                          </span>
                          <span className="font-mono tabular-nums flex items-center gap-1.5 shrink-0">
                            {burnLeft && (
                              <span className="inline-flex items-center gap-0.5 font-semibold" title="Сгорающее сообщение">
                                <Flame className="w-3 h-3" />
                                {burnLeft}
                              </span>
                            )}
                            <span>{formatClockTime(msg.createdAt)}</span>
                          </span>
                        </div>

                        {msg.replyTo && (
                          <div
                            className={`mb-1.5 rounded-lg px-2.5 py-1.5 text-xs overflow-hidden ${
                              isMine ? 'bg-white/15 text-white/95' : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#5A5D66] dark:text-[#9EA2AE]'
                            }`}
                          >
                            <div className="font-semibold truncate">{msg.replyTo.senderName}</div>
                            <div className="line-clamp-2 break-words opacity-90">{msg.replyTo.content}</div>
                          </div>
                        )}

                        {msg.voice && (
                          <div
                            className={`mb-1.5 rounded-xl p-2.5 flex items-center gap-3 ${
                              isMine ? 'bg-white/15' : 'bg-[#F4F5F8] dark:bg-[#131317]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => playVoice(msg.id, msg.voice!)}
                              aria-label={`Воспроизвести голосовое (${fxMeta})`}
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                                isMine ? 'bg-white text-[#2589FF]' : 'bg-[#2589FF] text-white'
                              }`}
                            >
                              {playingId === msg.id ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                            </button>
                            <div className="flex-1 min-w-[120px]">
                              <div className="flex items-end gap-[2px] h-6">
                                {msg.voice.waveform.map((bar, i) => (
                                  <span
                                    key={i}
                                    className={`w-1 rounded-full ${isMine ? 'bg-white/85' : 'bg-[#2589FF]/80'}`}
                                    style={{ height: `${Math.max(20, bar)}%` }}
                                  />
                                ))}
                              </div>
                              <div className="mt-1 text-[11px] opacity-80 font-mono tabular-nums">
                                {msg.voice.durationSec}с · FX: {fxMeta}
                              </div>
                            </div>
                          </div>
                        )}

                        {msg.content && (
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>
                        )}
                      </div>

                      {/* Reactions & Reply row */}
                      <div className="mt-1 flex items-center gap-1 flex-wrap px-1">
                        {Object.entries(msg.reactions).map(([emoji, uids]) => {
                          if (uids.length === 0) return null;
                          const reacted = currentUser ? uids.includes(currentUser.id) : false;
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleReaction(msg.id, emoji)}
                              className={`h-7 px-2 rounded-lg text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                                reacted
                                  ? 'bg-[#2589FF]/15 text-[#2589FF] font-semibold'
                                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#5A5D66] dark:text-[#9EA2AE] hover:bg-black/10'
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="tabular-nums">{uids.length}</span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => handleReaction(msg.id, ALLOWED_REACTION_EMOJIS[0])}
                          aria-label="Добавить реакцию"
                          className="h-7 px-1.5 rounded-lg text-xs text-[#7A7E89] hover:text-[#141414] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          aria-label={`Ответить ${msg.sender.displayName}`}
                          className="h-7 px-1.5 rounded-lg text-xs text-[#7A7E89] hover:text-[#141414] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Voice FX Studio Drawer */}
            {showVoiceStudio && (
              <div className="px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-[#F5F6F9] dark:bg-[#151519] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141414] dark:text-[#F4F4F6] flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#2589FF]" />
                    Voice FX студия (DSP-фильтры)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowVoiceStudio(false);
                      setPendingVoice(null);
                    }}
                    aria-label="Закрыть Voice FX студию"
                    className="p-1 text-[#7A7E89] hover:text-[#141414] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {VOICE_EFFECTS.map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => setSelectedEffect(fx.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        selectedEffect === fx.id
                          ? 'bg-[#2589FF] text-white'
                          : 'bg-white dark:bg-[#232328] text-[#141414] dark:text-[#F4F4F6] border border-black/10 dark:border-white/10'
                      }`}
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMicRecording}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      recording
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#141414] dark:bg-white text-white dark:text-[#141414]'
                    }`}
                  >
                    {recording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{recording ? 'Остановить запись' : 'Записать микрофон'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={createSynthVoice}
                    className="min-h-[40px] px-3.5 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold text-[#141414] dark:text-[#F4F4F6] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Синтез-сэмпл ({VOICE_EFFECTS.find((e) => e.id === selectedEffect)?.short})
                  </button>

                  {pendingVoice && (
                    <button
                      type="button"
                      onClick={() => playVoice('preview', pendingVoice)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#2589FF]/15 text-[#2589FF] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Прослушать ({pendingVoice.durationSec}с)</span>
                    </button>
                  )}
                </div>

                {voiceError && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">{voiceError}</p>
                )}
              </div>
            )}

            {/* Reply / Burn banner */}
            {(replyTo || burnSec > 0) && (
              <div className="px-4 py-2 border-t border-black/[0.06] dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#141418] flex items-center justify-between gap-2 text-xs">
                <div className="truncate text-[#5A5D66] dark:text-[#9EA2AE]">
                  {replyTo && (
                    <span>
                      Ответ <strong className="text-[#141414] dark:text-white">{replyTo.sender.displayName}</strong>:{' '}
                      {replyTo.content || 'Голосовое'}
                    </span>
                  )}
                  {replyTo && burnSec > 0 && ' · '}
                  {burnSec > 0 && (
                    <span className="text-amber-600 dark:text-amber-400 font-medium">
                      Сгорающее сообщение: {BURN_DURATION_OPTIONS.find((b) => b.sec === burnSec)?.label}
                    </span>
                  )}
                </div>
                {replyTo && (
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Отменить ответ"
                    className="p-1 text-[#7A7E89] hover:text-[#141414] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Input bar */}
            <form
              onSubmit={handleSendText}
              className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#18181B] flex items-center gap-2"
            >
              <label htmlFor="burn-select" className="sr-only">
                Таймер сгорания сообщения
              </label>
              <select
                id="burn-select"
                value={burnSec}
                onChange={(e) => setBurnSec(Number(e.target.value) as BurnDurationSec)}
                className={`h-11 px-2.5 rounded-xl border text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2589FF] ${
                  burnSec > 0
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-black/10 dark:border-white/10 bg-[#F5F5F7] dark:bg-[#111114] text-[#5A5D66] dark:text-[#9EA2AE]'
                }`}
              >
                {BURN_DURATION_OPTIONS.map((opt) => (
                  <option key={opt.sec} value={opt.sec}>
                    {opt.short}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (!currentUser) return onRequireAuth();
                  setShowVoiceStudio((v) => !v);
                }}
                aria-label="Открыть Voice FX студию"
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  showVoiceStudio || pendingVoice
                    ? 'bg-[#2589FF]/15 text-[#2589FF]'
                    : 'bg-[#F5F5F7] dark:bg-[#111114] text-[#5A5D66] dark:text-[#9EA2AE] hover:text-[#141414] dark:hover:text-white'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>

              <input
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (activeChat && currentUser) onTyping(activeChat.id);
                }}
                placeholder={
                  pendingVoice
                    ? 'Подпись к голосовому (необязательно)...'
                    : currentUser
                      ? 'Написать сообщение...'
                      : 'Войдите по почте, чтобы писать в чат...'
                }
                aria-label="Текст сообщения"
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#111114] border border-black/10 dark:border-white/10 text-sm text-[#141414] dark:text-[#F4F4F6] focus:outline-none focus:ring-2 focus:ring-[#2589FF]"
              />

              <button
                type="submit"
                aria-label="Отправить сообщение"
                className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white flex items-center justify-center cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
