import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Home,
  MessageCircle,
  Moon,
  Smartphone,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import type {
  AuthUser,
  ChatMessageDto,
  ChatSummaryDto,
  ClanStat,
  HashtagStat,
  PostDto,
  UserPublic,
  WsServerEvent,
} from './shared/types';
import { api, setAuthToken } from './utils/api';
import { AuthModal } from './components/AuthModal';
import { FeedView } from './components/FeedView';
import { ChatsView } from './components/ChatsView';
import { PortalView } from './components/PortalView';
import { ProfileView } from './components/ProfileView';
import { AndroidProjectView } from './components/AndroidProjectView';

type TabId = 'feed' | 'chats' | 'portal' | 'profile' | 'android';

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('feed');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  // Feed state
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedFilter, setFeedFilter] = useState<'all' | 'following' | 'polls'>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeClan, setActiveClan] = useState<string | null>(null);

  // Discovery state
  const [hashtags, setHashtags] = useState<HashtagStat[]>([]);
  const [clans, setClans] = useState<ClanStat[]>([]);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  // Messenger state
  const [chats, setChats] = useState<ChatSummaryDto[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessageDto[]>>({});
  const [typingByChat, setTypingByChat] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const typingTimerRef = useRef<Record<string, number>>({});

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    try {
      const res = await api.getPosts({
        filter: feedFilter,
        tag: activeTag ?? undefined,
        clan: activeClan ?? undefined,
      });
      setPosts(res.posts);
    } finally {
      setFeedLoading(false);
    }
  }, [feedFilter, activeTag, activeClan]);

  const loadDiscoveryAndChats = useCallback(async () => {
    try {
      const [disc, chatRes] = await Promise.all([api.getDiscovery(), api.getChats()]);
      setHashtags(disc.hashtags);
      setClans(disc.clans);
      setUsers(disc.users);
      setOnlineUserIds(disc.onlineUserIds);
      setChats(chatRes.chats);
      setSelectedChatId((prev) => prev ?? chatRes.chats[0]?.id ?? null);
    } catch {
      // ignore transient startup errors
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    loadDiscoveryAndChats();
  }, [loadDiscoveryAndChats, currentUser?.id]);

  useEffect(() => {
    if (!selectedChatId) return;
    api
      .getMessages(selectedChatId)
      .then((res) => {
        setMessagesByChat((prev) => ({ ...prev, [selectedChatId]: res.messages }));
      })
      .catch(() => {});
  }, [selectedChatId, currentUser?.id]);

  // Real-time WebSocket connection
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      // Authenticate socket when user is logged in
      const token = apiTokenRef.current;
      if (token) {
        ws.send(JSON.stringify({ type: 'auth', token }));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as WsServerEvent;
        if (msg.type === 'auth:ok' || msg.type === 'presence') {
          setOnlineUserIds(msg.onlineUserIds);
        } else if (msg.type === 'message:new') {
          const incoming = msg.message;
          setMessagesByChat((prev) => {
            const existing = prev[incoming.chatId] ?? [];
            if (existing.some((m) => m.id === incoming.id)) return prev;
            return { ...prev, [incoming.chatId]: [...existing, incoming] };
          });
          setChats((prev) =>
            prev.map((c) =>
              c.id === incoming.chatId
                ? {
                    ...c,
                    updatedAt: incoming.createdAt,
                    lastMessage: {
                      id: incoming.id,
                      senderName: incoming.sender.displayName,
                      content: incoming.voice
                        ? `Голосовое (${incoming.voice.durationSec}с)`
                        : incoming.content,
                      isVoice: incoming.voice !== null,
                      createdAt: incoming.createdAt,
                    },
                  }
                : c,
            ),
          );
        } else if (msg.type === 'message:reaction') {
          setMessagesByChat((prev) => ({
            ...prev,
            [msg.chatId]: (prev[msg.chatId] ?? []).map((m) =>
              m.id === msg.messageId ? { ...m, reactions: msg.reactions } : m,
            ),
          }));
        } else if (msg.type === 'message:expired') {
          setMessagesByChat((prev) => ({
            ...prev,
            [msg.chatId]: (prev[msg.chatId] ?? []).filter((m) => m.id !== msg.messageId),
          }));
        } else if (msg.type === 'typing') {
          if (msg.userId === currentUserRef.current?.id) return;
          setTypingByChat((prev) => ({ ...prev, [msg.chatId]: `${msg.displayName} печатает...` }));
          window.clearTimeout(typingTimerRef.current[msg.chatId]);
          typingTimerRef.current[msg.chatId] = window.setTimeout(() => {
            setTypingByChat((prev) => {
              const next = { ...prev };
              delete next[msg.chatId];
              return next;
            });
          }, 2500);
        } else if (msg.type === 'chat:created') {
          setChats((prev) => (prev.some((c) => c.id === msg.chat.id) ? prev : [msg.chat, ...prev]));
        } else if (msg.type === 'post:new') {
          setPosts((prev) => (prev.some((p) => p.id === msg.post.id) ? prev : [msg.post, ...prev]));
        }
      } catch {
        // ignore invalid frames
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, []);

  const apiTokenRef = useRef<string | null>(null);
  const currentUserRef = useRef<AuthUser | null>(null);
  currentUserRef.current = currentUser;

  function handleAuthenticated(token: string, user: AuthUser) {
    setAuthToken(token);
    apiTokenRef.current = token;
    setCurrentUser(user);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth', token }));
    }
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setAuthToken(null);
    apiTokenRef.current = null;
    setCurrentUser(null);
  }

  async function handleOpenDm(peerUserId: string) {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await api.openDm(peerUserId);
      setChats((prev) => (prev.some((c) => c.id === res.chat.id) ? prev : [res.chat, ...prev]));
      setSelectedChatId(res.chat.id);
      setActiveTab('chats');
    } catch {
      // ignore
    }
  }

  async function handleToggleFollow(userId: string) {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await api.toggleFollow(userId);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, isFollowing: res.isFollowing, followersCount: res.followersCount } : u,
        ),
      );
    } catch {
      // ignore
    }
  }

  function handleSendTyping(chatId: string) {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && currentUser) {
      wsRef.current.send(JSON.stringify({ type: 'typing', chatId }));
    }
  }

  const publicRooms = useMemo(() => chats.filter((c) => c.kind === 'group'), [chats]);
  const userPosts = useMemo(
    () => (currentUser ? posts.filter((p) => p.author.id === currentUser.id) : []),
    [posts, currentUser],
  );

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'feed', label: 'Лента', icon: Home },
    { id: 'chats', label: 'Чаты', icon: MessageCircle },
    { id: 'portal', label: 'Портал', icon: Compass },
    { id: 'profile', label: 'Профиль', icon: UserIcon },
    { id: 'android', label: 'Android', icon: Smartphone },
  ];

  const isWideWorkspace = activeTab === 'chats' || activeTab === 'android';

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10] text-[#141414] dark:text-[#F4F4F6]">
      {/* Mobile Top Bar (52px compact) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/90 dark:bg-[#141418]/90 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-4">
        <span className="text-base font-extrabold tracking-tight font-display whitespace-nowrap">
          ИТД
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            aria-label="Переключить тему"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#5A5D66] dark:text-[#9EA2AE]"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="min-h-[38px] px-3 rounded-xl bg-[#F2F3F7] dark:bg-[#232328] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{currentUser.avatarEmoji}</span>
              <span className="max-w-[100px] truncate">{currentUser.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2589FF] text-white text-xs font-semibold whitespace-nowrap"
            >
              Войти
            </button>
          )}
        </div>
      </header>

      {/* Main Desktop + Mobile Container */}
      <div className="max-w-[1320px] mx-auto px-3 sm:px-6 lg:py-6 pb-20 lg:pb-8">
        <div
          className={`grid gap-6 items-start ${
            isWideWorkspace
              ? 'grid-cols-1 lg:grid-cols-[232px_1fr]'
              : 'grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)_296px]'
          }`}
        >
          {/* Desktop Left Rail */}
          <aside className="hidden lg:flex flex-col sticky top-6 space-y-5">
            <div className="flex items-center justify-between px-2">
              <span className="text-2xl font-extrabold tracking-tight font-display">ИТД</span>
              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                aria-label="Переключить светлую или тёмную тему"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#5A5D66] dark:text-[#9EA2AE] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <nav className="space-y-1" aria-label="Основная навигация">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-[15px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-[#18181B] text-[#2589FF] shadow-xs border border-black/[0.06] dark:border-white/[0.08]'
                        : 'text-[#4B4E57] dark:text-[#A4A8B3] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="w-full p-3 rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-3 text-left hover:border-[#2589FF]/40 transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-xl shrink-0">
                    {currentUser.avatarEmoji}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] truncate">
                      {currentUser.displayName}
                    </div>
                    <div className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] truncate">
                      @{currentUser.username}
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Войти по почте
                </button>
              )}
            </div>
          </aside>

          {/* Center Main Workspace */}
          <main className="min-w-0 pt-3 lg:pt-0">
            {activeTab === 'feed' && (
              <FeedView
                currentUser={currentUser}
                posts={posts}
                filter={feedFilter}
                activeTag={activeTag}
                activeClan={activeClan}
                loading={feedLoading}
                onFilterChange={(f) => setFeedFilter(f)}
                onClearExtraFilter={() => {
                  setActiveTag(null);
                  setActiveClan(null);
                }}
                onSelectTag={(tag) => setActiveTag(tag)}
                onRequireAuth={() => setAuthModalOpen(true)}
                onPostCreated={(post) => {
                  setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]));
                  loadDiscoveryAndChats();
                }}
                onPostUpdated={(updated) => {
                  setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                }}
                onStartDmWithAuthor={handleOpenDm}
              />
            )}

            {activeTab === 'chats' && (
              <ChatsView
                currentUser={currentUser}
                chats={chats}
                selectedChatId={selectedChatId}
                messages={selectedChatId ? (messagesByChat[selectedChatId] ?? []) : []}
                users={users}
                onlineUserIds={onlineUserIds}
                typingLabel={selectedChatId ? (typingByChat[selectedChatId] ?? null) : null}
                onSelectChat={(id) => setSelectedChatId(id)}
                onMessageSent={(msg) => {
                  setMessagesByChat((prev) => {
                    const list = prev[msg.chatId] ?? [];
                    if (list.some((m) => m.id === msg.id)) return prev;
                    return { ...prev, [msg.chatId]: [...list, msg] };
                  });
                }}
                onReactionUpdated={(chatId, messageId, reactions) => {
                  setMessagesByChat((prev) => ({
                    ...prev,
                    [chatId]: (prev[chatId] ?? []).map((m) =>
                      m.id === messageId ? { ...m, reactions } : m,
                    ),
                  }));
                }}
                onOpenDm={handleOpenDm}
                onTyping={handleSendTyping}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'portal' && (
              <PortalView
                currentUser={currentUser}
                rooms={publicRooms}
                onlineCount={onlineUserIds.length}
                onEnterRoom={(chatId) => {
                  setSelectedChatId(chatId);
                  setActiveTab('chats');
                }}
                onRoomCreated={(chat) => {
                  setChats((prev) => (prev.some((c) => c.id === chat.id) ? prev : [chat, ...prev]));
                  setSelectedChatId(chat.id);
                  setActiveTab('chats');
                }}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                currentUser={currentUser}
                userPosts={userPosts}
                onProfileUpdated={(u) => {
                  setCurrentUser(u);
                  loadDiscoveryAndChats();
                  loadFeed();
                }}
                onLogout={handleLogout}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'android' && <AndroidProjectView />}
          </main>

          {/* Desktop Right Discovery Column */}
          {!isWideWorkspace && (
            <aside className="hidden lg:block sticky top-6 space-y-4">
              {/* Trending hashtags */}
              <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-4">
                <h2 className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] mb-3">В тренде</h2>
                <div className="space-y-1">
                  {hashtags.map((h) => (
                    <button
                      key={h.tag}
                      type="button"
                      onClick={() => {
                        setActiveClan(null);
                        setActiveTag(h.tag);
                        setActiveTab('feed');
                      }}
                      className="w-full py-1.5 px-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.05] flex items-center justify-between text-sm transition-colors cursor-pointer"
                    >
                      <span className="font-medium text-[#2589FF]">#{h.tag}</span>
                      <span className="text-xs font-mono tabular-nums text-[#7A7E89]">{h.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Top Clans */}
              <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-4">
                <h2 className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] mb-3">Топ кланов</h2>
                <div className="space-y-1">
                  {clans.map((c) => (
                    <button
                      key={c.emoji}
                      type="button"
                      onClick={() => {
                        setActiveTag(null);
                        setActiveClan(c.emoji);
                        setActiveTab('feed');
                      }}
                      className="w-full py-1.5 px-2 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.05] flex items-center justify-between text-sm transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-lg">{c.emoji}</span>
                        <span className="text-xs text-[#5A5D66] dark:text-[#9EA2AE] tabular-nums">
                          {c.membersCount} уч. · {c.postsCount} пост.
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* People */}
              <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-4">
                <h2 className="text-sm font-bold text-[#141414] dark:text-[#F4F4F6] mb-3">Участники</h2>
                <div className="space-y-3">
                  {users
                    .filter((u) => !currentUser || u.id !== currentUser.id)
                    .slice(0, 4)
                    .map((u) => (
                      <div key={u.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-[#F2F3F7] dark:bg-[#232328] flex items-center justify-center text-base shrink-0">
                            {u.avatarEmoji}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#141414] dark:text-[#F4F4F6] truncate">
                              {u.displayName}
                            </div>
                            <div className="text-xs text-[#7A7E89] truncate">@{u.username}</div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleFollow(u.id)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            u.isFollowing
                              ? 'bg-[#F2F3F7] dark:bg-[#232328] text-[#5A5D66] dark:text-[#9EA2AE]'
                              : 'bg-[#141414] dark:bg-white text-white dark:text-[#141414]'
                          }`}
                        >
                          {u.isFollowing ? 'Вы подписаны' : 'Читать'}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Fixed Bottom Android-style Tab Bar (60px height -> total sticky 112px <= 15% of 844px) */}
      <nav
        aria-label="Мобильная навигация"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#141418]/95 backdrop-blur-md border-t border-black/[0.08] dark:border-white/[0.08] grid grid-cols-5 h-[60px] pb-safe"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                isActive ? 'text-[#2589FF]' : 'text-[#5A5D66] dark:text-[#9EA2AE]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
