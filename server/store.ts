import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPassword } from './auth';
import type {
  AuthUser,
  BurnDurationSec,
  ChatMessageDto,
  ChatSummaryDto,
  ClanStat,
  CommentDto,
  HashtagStat,
  PostDto,
  UserPublic,
  VoiceNotePayload,
} from '../src/shared/types';
import {
  ALLOWED_REACTION_EMOJIS,
  AVAILABLE_AVATAR_EMOJIS,
  FREE_PROFILE_PINS,
  extractHashtags,
  isSafeMediaUrl,
  isValidBurnDuration,
  isValidEmail,
  isValidUsername,
  normalizeEmail,
  normalizeUsername,
  validatePassword,
} from '../src/shared/validation';

interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  username: string;
  displayName: string;
  avatarEmoji: string;
  pinLabel: string;
  bio: string;
  verified: boolean;
  createdAt: string;
}

interface PollRecord {
  options: Array<{ id: string; label: string }>;
  votesByUser: Record<string, string>;
}

interface PostRecord {
  id: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  likedBy: string[];
  repostedBy: string[];
  viewsCount: number;
  poll: PollRecord | null;
  quotedPostId: string | null;
  createdAt: string;
}

interface CommentRecord {
  id: string;
  postId: string;
  authorId: string;
  content: string;
  createdAt: string;
}

interface ChatRecord {
  id: string;
  kind: 'group' | 'dm';
  title: string;
  avatarEmoji: string;
  description: string;
  topicTag: string;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}

interface MessageRecord {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  replyToId: string | null;
  voice: VoiceNotePayload | null;
  reactions: Record<string, string[]>;
  burnAfterSec: BurnDurationSec;
  expiresAt: string | null;
  createdAt: string;
}

interface PersistedState {
  version: number;
  users: UserRecord[];
  follows: Array<{ followerId: string; followeeId: string }>;
  posts: PostRecord[];
  comments: CommentRecord[];
  chats: ChatRecord[];
  messages: MessageRecord[];
}

function createInitialState(): PersistedState {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  const hrAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

  const users: UserRecord[] = [
    {
      id: 'u_demo',
      email: 'demo@itd.open',
      passwordHash: hashPassword('demo1234'),
      username: 'artem_open',
      displayName: 'Артём Соколов',
      avatarEmoji: '⚡',
      pinLabel: 'Открытый доступ',
      bio: 'Тестирую открытый бэкенд, вход по почте и голосовой DSP без подписок.',
      verified: true,
      createdAt: hrAgo(72),
    },
    {
      id: 'u_mira',
      email: 'mira@itd.open',
      passwordHash: hashPassword('mira1234'),
      username: 'mira_sound',
      displayName: 'Мира Волкова',
      avatarEmoji: '🎧',
      pinLabel: 'Звукорежиссёр',
      bio: 'Собираю модульные синты и пишу голосовые через фильтр рации.',
      verified: true,
      createdAt: hrAgo(120),
    },
    {
      id: 'u_denis',
      email: 'denis@itd.open',
      passwordHash: hashPassword('denis1234'),
      username: 'denis_kt',
      displayName: 'Денис Морозов',
      avatarEmoji: '🚀',
      pinLabel: 'Инженер',
      bio: 'Kotlin, Jetpack Compose, C++ NDK и открытые протоколы без лишних стен.',
      verified: true,
      createdAt: hrAgo(96),
    },
    {
      id: 'u_kira',
      email: 'kira@itd.open',
      passwordHash: hashPassword('kira1234'),
      username: 'kira_night',
      displayName: 'Кира Лебедева',
      avatarEmoji: '🦉',
      pinLabel: 'Фотограф',
      bio: 'Снимаю вечерний город на плёнку и сижу в ночном портале.',
      verified: false,
      createdAt: hrAgo(48),
    },
  ];

  const follows = [
    { followerId: 'u_demo', followeeId: 'u_mira' },
    { followerId: 'u_demo', followeeId: 'u_denis' },
    { followerId: 'u_mira', followeeId: 'u_denis' },
    { followerId: 'u_mira', followeeId: 'u_kira' },
    { followerId: 'u_denis', followeeId: 'u_mira' },
    { followerId: 'u_kira', followeeId: 'u_demo' },
  ];

  const posts: PostRecord[] = [
    {
      id: 'p_1',
      authorId: 'u_denis',
      content:
        'Перенесли вход полностью на почту + пароль и открыли все чаты без подписок. В Android-клиенте сразу подключены Ktor, WebSocket, Room и свой C++ VoiceEngine. #android #открытыйкод #итд',
      imageUrl: '/src/assets/images/feed_coffee_setup_1796969765833.jpg',
      likedBy: ['u_demo', 'u_mira', 'u_kira'],
      repostedBy: ['u_mira'],
      viewsCount: 418,
      poll: {
        options: [
          { id: 'opt_1', label: 'Сгорающие сообщения по таймеру' },
          { id: 'opt_2', label: 'Voice FX студия прямо в чатах' },
          { id: 'opt_3', label: 'Открытый Портал живых комнат' },
        ],
        votesByUser: {
          u_mira: 'opt_2',
          u_kira: 'opt_1',
          u_denis: 'opt_2',
        },
      },
      quotedPostId: null,
      createdAt: minAgo(18),
    },
    {
      id: 'p_2',
      authorId: 'u_mira',
      content:
        'Записала новый пресет «Рация» и «Робот» для голосовых заметок. Теперь эффекты работают и на Android через NDK, и в браузере через Web Audio API — заходите в комнату «Voice FX и звук» послушать. #звук #voicefx',
      imageUrl: '/src/assets/images/feed_synth_studio_1796969763010.jpg',
      likedBy: ['u_denis', 'u_kira'],
      repostedBy: [],
      viewsCount: 287,
      poll: null,
      quotedPostId: null,
      createdAt: minAgo(52),
    },
    {
      id: 'p_3',
      authorId: 'u_kira',
      content:
        'Вечерний кадр после дождя. Кайф, что теперь в ленту и чаты можно отправлять фото и голосовые свободно, без платных ограничений на профиль и значки. #фото #ночнойэфир',
      imageUrl: '/src/assets/images/feed_city_dusk_1796969765295.jpg',
      likedBy: ['u_demo', 'u_mira'],
      repostedBy: ['u_demo'],
      viewsCount: 194,
      poll: null,
      quotedPostId: 'p_1',
      createdAt: hrAgo(3),
    },
  ];

  const comments: CommentRecord[] = [
    {
      id: 'c_1',
      postId: 'p_1',
      authorId: 'u_mira',
      content: 'Вход по почте без SMS-ожиданий и капч — просто спасение.',
      createdAt: minAgo(12),
    },
    {
      id: 'c_2',
      postId: 'p_1',
      authorId: 'u_kira',
      content: 'Забрала сгорающие сообщения на 5 минут для быстрых переписок в личке.',
      createdAt: minAgo(7),
    },
    {
      id: 'c_3',
      postId: 'p_2',
      authorId: 'u_denis',
      content: 'RingMod в C++ движке звучит очень чисто, почти без задержки.',
      createdAt: minAgo(35),
    },
  ];

  const chats: ChatRecord[] = [
    {
      id: 'chat_general',
      kind: 'group',
      title: 'Общий зал',
      avatarEmoji: '⚡',
      description: 'Открытый чат для всех участников. Пишите, тестируйте таймер сгорания и реакции.',
      topicTag: 'общее',
      memberIds: ['u_demo', 'u_mira', 'u_denis', 'u_kira'],
      createdAt: hrAgo(72),
      updatedAt: minAgo(4),
    },
    {
      id: 'chat_voice',
      kind: 'group',
      title: 'Voice FX и звук',
      avatarEmoji: '🎧',
      description: 'Тест голосовых сообщений с DSP-фильтрами: Рация, Робот, Эхо и Питч.',
      topicTag: 'звук',
      memberIds: ['u_demo', 'u_mira', 'u_denis'],
      createdAt: hrAgo(60),
      updatedAt: minAgo(19),
    },
    {
      id: 'chat_android',
      kind: 'group',
      title: 'Android / Kotlin',
      avatarEmoji: '🚀',
      description: 'Сборка Compose-клиента, Ktor WebSocket, Room и C++ libvoiceengine.so.',
      topicTag: 'код',
      memberIds: ['u_demo', 'u_denis'],
      createdAt: hrAgo(40),
      updatedAt: minAgo(31),
    },
    {
      id: 'chat_dm_demo_mira',
      kind: 'dm',
      title: '',
      avatarEmoji: '🎧',
      description: '',
      topicTag: 'личка',
      memberIds: ['u_demo', 'u_mira'],
      createdAt: hrAgo(24),
      updatedAt: minAgo(15),
    },
  ];

  const messages: MessageRecord[] = [
    {
      id: 'm_1',
      chatId: 'chat_general',
      senderId: 'u_denis',
      content: 'Добро пожаловать в открытый зал! Здесь чаты доступны сразу после входа по почте — никаких премиум-барьеров.',
      replyToId: null,
      voice: null,
      reactions: { '🔥': ['u_mira', 'u_kira'], '👍': ['u_demo'] },
      burnAfterSec: 0,
      expiresAt: null,
      createdAt: minAgo(25),
    },
    {
      id: 'm_2',
      chatId: 'chat_general',
      senderId: 'u_kira',
      content: 'Проверьте кнопку таймера рядом с полем ввода — можно отправлять сгорающие сообщения на 30 секунд или 5 минут.',
      replyToId: 'm_1',
      voice: null,
      reactions: { '⚡': ['u_denis'] },
      burnAfterSec: 0,
      expiresAt: null,
      createdAt: minAgo(4),
    },
    {
      id: 'm_3',
      chatId: 'chat_voice',
      senderId: 'u_mira',
      content: 'Тест эффекта «Рация» из нашей Voice FX студии',
      replyToId: null,
      voice: {
        durationSec: 4,
        effect: 'intercom',
        waveform: [18, 34, 62, 48, 84, 71, 40, 66, 92, 55, 38, 74, 82, 45, 29, 51, 63, 32, 24, 16],
        audioDataUrl: null,
      },
      reactions: { '❤️': ['u_denis'] },
      burnAfterSec: 0,
      expiresAt: null,
      createdAt: minAgo(19),
    },
    {
      id: 'm_4',
      chatId: 'chat_android',
      senderId: 'u_denis',
      content: 'Весь проект Android (Kotlin + Jetpack Compose + C++ NDK VoiceEngine) доступен во вкладке «Android» — можно сразу скачать архивом .zip.',
      replyToId: null,
      voice: null,
      reactions: { '🚀': ['u_demo'] },
      burnAfterSec: 0,
      expiresAt: null,
      createdAt: minAgo(31),
    },
    {
      id: 'm_5',
      chatId: 'chat_dm_demo_mira',
      senderId: 'u_mira',
      content: 'Привет! Личка открыта для всех без ограничений. Зацени новые фильтры голоса.',
      replyToId: null,
      voice: null,
      reactions: {},
      burnAfterSec: 0,
      expiresAt: null,
      createdAt: minAgo(15),
    },
  ];

  return {
    version: 1,
    users,
    follows,
    posts,
    comments,
    chats,
    messages,
  };
}

export class AppStore {
  private state: PersistedState;
  private persistPath: string | null;

  constructor(persistPath: string | null = path.resolve(process.cwd(), '.data/itd-open-db.json')) {
    this.persistPath = persistPath;
    this.state = this.load();
  }

  private load(): PersistedState {
    if (this.persistPath && fs.existsSync(this.persistPath)) {
      try {
        const raw = fs.readFileSync(this.persistPath, 'utf8');
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && parsed.version === 1 && Array.isArray(parsed.users)) {
          return parsed;
        }
      } catch {
        // Fallback to clean seed if file is corrupted
      }
    }
    const fresh = createInitialState();
    this.save(fresh);
    return fresh;
  }

  private save(nextState: PersistedState = this.state): void {
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf8');
      fs.renameSync(tmp, this.persistPath);
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private userToPublic(user: UserRecord, viewerId: string | null): UserPublic {
    const followersCount = this.state.follows.filter((f) => f.followeeId === user.id).length;
    const followingCount = this.state.follows.filter((f) => f.followerId === user.id).length;
    const postsCount = this.state.posts.filter((p) => p.authorId === user.id).length;
    const isFollowing = viewerId
      ? this.state.follows.some((f) => f.followerId === viewerId && f.followeeId === user.id)
      : false;
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarEmoji: user.avatarEmoji,
      pinLabel: user.pinLabel,
      bio: user.bio,
      verified: user.verified,
      followersCount,
      followingCount,
      postsCount,
      isFollowing,
      createdAt: user.createdAt,
    };
  }

  private userToAuth(user: UserRecord): AuthUser {
    return {
      ...this.userToPublic(user, user.id),
      email: user.email,
    };
  }

  getUserById(userId: string): AuthUser | null {
    const u = this.state.users.find((x) => x.id === userId);
    return u ? this.userToAuth(u) : null;
  }

  listUsers(viewerId: string | null): UserPublic[] {
    return this.state.users.map((u) => this.userToPublic(u, viewerId));
  }

  registerByEmail(input: {
    email: string;
    password: string;
    username: string;
    displayName: string;
    avatarEmoji?: string;
  }): { user: AuthUser } | { error: string } {
    const email = normalizeEmail(input.email ?? '');
    if (!isValidEmail(email)) return { error: 'Введите корректный email' };
    const passErr = validatePassword(input.password ?? '');
    if (passErr) return { error: passErr };
    const username = normalizeUsername(input.username ?? '');
    if (!isValidUsername(username)) {
      return { error: 'Никнейм: 3–24 символа (латиница, цифры, _)' };
    }
    const displayName = (input.displayName ?? '').trim().slice(0, 48);
    if (displayName.length < 2) {
      return { error: 'Имя должно содержать минимум 2 символа' };
    }
    if (this.state.users.some((u) => u.email === email)) {
      return { error: 'Эта почта уже зарегистрирована' };
    }
    if (this.state.users.some((u) => u.username === username)) {
      return { error: 'Этот @никнейм уже занят' };
    }

    const avatarEmoji =
      input.avatarEmoji && (AVAILABLE_AVATAR_EMOJIS as readonly string[]).includes(input.avatarEmoji)
        ? input.avatarEmoji
        : AVAILABLE_AVATAR_EMOJIS[0];

    const record: UserRecord = {
      id: `u_${crypto.randomBytes(6).toString('hex')}`,
      email,
      passwordHash: hashPassword(input.password),
      username,
      displayName,
      avatarEmoji,
      pinLabel: 'Открытый доступ',
      bio: '',
      verified: false,
      createdAt: new Date().toISOString(),
    };

    this.state.users.push(record);
    // Automatically add every new user to all open group chats so chats are immediately accessible!
    for (const chat of this.state.chats) {
      if (chat.kind === 'group' && !chat.memberIds.includes(record.id)) {
        chat.memberIds.push(record.id);
      }
    }
    this.save();
    return { user: this.userToAuth(record) };
  }

  signInByEmail(input: { email: string; password: string }): { user: AuthUser } | { error: string } {
    const email = normalizeEmail(input.email ?? '');
    if (!isValidEmail(email)) return { error: 'Введите корректный email' };
    const user = this.state.users.find((u) => u.email === email);
    if (!user || !verifyPassword(input.password ?? '', user.passwordHash)) {
      return { error: 'Неверная почта или пароль' };
    }
    return { user: this.userToAuth(user) };
  }

  updateProfile(
    userId: string,
    patch: { displayName?: string; bio?: string; avatarEmoji?: string; pinLabel?: string },
  ): { user: AuthUser } | { error: string } {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) return { error: 'Пользователь не найден' };

    if (typeof patch.displayName === 'string') {
      const clean = patch.displayName.trim().slice(0, 48);
      if (clean.length < 2) return { error: 'Имя должно содержать минимум 2 символа' };
      user.displayName = clean;
    }
    if (typeof patch.bio === 'string') {
      user.bio = patch.bio.trim().slice(0, 220);
    }
    if (
      typeof patch.avatarEmoji === 'string' &&
      (AVAILABLE_AVATAR_EMOJIS as readonly string[]).includes(patch.avatarEmoji)
    ) {
      user.avatarEmoji = patch.avatarEmoji;
    }
    if (
      typeof patch.pinLabel === 'string' &&
      (FREE_PROFILE_PINS as readonly string[]).includes(patch.pinLabel)
    ) {
      user.pinLabel = patch.pinLabel;
    }
    this.save();
    return { user: this.userToAuth(user) };
  }

  toggleFollow(viewerId: string, targetUserId: string): { isFollowing: boolean; followersCount: number } | { error: string } {
    if (viewerId === targetUserId) return { error: 'Нельзя подписаться на себя' };
    const target = this.state.users.find((u) => u.id === targetUserId);
    if (!target) return { error: 'Пользователь не найден' };
    const idx = this.state.follows.findIndex(
      (f) => f.followerId === viewerId && f.followeeId === targetUserId,
    );
    let isFollowing = false;
    if (idx >= 0) {
      this.state.follows.splice(idx, 1);
    } else {
      this.state.follows.push({ followerId: viewerId, followeeId: targetUserId });
      isFollowing = true;
    }
    this.save();
    const followersCount = this.state.follows.filter((f) => f.followeeId === targetUserId).length;
    return { isFollowing, followersCount };
  }

  private postToDto(post: PostRecord, viewerId: string | null): PostDto {
    const authorRec = this.state.users.find((u) => u.id === post.authorId) ?? this.state.users[0];
    const commentsCount = this.state.comments.filter((c) => c.postId === post.id).length;

    let pollDto: PostDto['poll'] = null;
    if (post.poll) {
      const votes = Object.values(post.poll.votesByUser);
      pollDto = {
        options: post.poll.options.map((opt) => ({
          id: opt.id,
          label: opt.label,
          votes: votes.filter((v) => v === opt.id).length,
        })),
        totalVotes: votes.length,
        votedOptionId: viewerId ? (post.poll.votesByUser[viewerId] ?? null) : null,
      };
    }

    let quotedPost: PostDto['quotedPost'] = null;
    if (post.quotedPostId) {
      const q = this.state.posts.find((p) => p.id === post.quotedPostId);
      if (q) {
        const qa = this.state.users.find((u) => u.id === q.authorId);
        if (qa) {
          quotedPost = {
            id: q.id,
            author: {
              id: qa.id,
              username: qa.username,
              displayName: qa.displayName,
              avatarEmoji: qa.avatarEmoji,
              pinLabel: qa.pinLabel,
              verified: qa.verified,
            },
            content: q.content,
            createdAt: q.createdAt,
          };
        }
      }
    }

    return {
      id: post.id,
      author: this.userToPublic(authorRec, viewerId),
      content: post.content,
      imageUrl: post.imageUrl,
      likesCount: post.likedBy.length,
      commentsCount,
      repostsCount: post.repostedBy.length,
      viewsCount: post.viewsCount,
      isLiked: viewerId ? post.likedBy.includes(viewerId) : false,
      isReposted: viewerId ? post.repostedBy.includes(viewerId) : false,
      poll: pollDto,
      quotedPost,
      createdAt: post.createdAt,
    };
  }

  listPosts(
    viewerId: string | null,
    opts?: { filter?: 'all' | 'following' | 'polls'; tag?: string; clan?: string; authorId?: string },
  ): PostDto[] {
    let list = [...this.state.posts];
    if (opts?.filter === 'following' && viewerId) {
      const followees = new Set(
        this.state.follows.filter((f) => f.followerId === viewerId).map((f) => f.followeeId),
      );
      followees.add(viewerId);
      list = list.filter((p) => followees.has(p.authorId));
    } else if (opts?.filter === 'polls') {
      list = list.filter((p) => p.poll !== null);
    }
    if (opts?.tag) {
      const cleanTag = opts.tag.replace(/^#/, '').toLowerCase();
      list = list.filter((p) => extractHashtags(p.content).includes(cleanTag));
    }
    if (opts?.clan) {
      const clanUsers = new Set(this.state.users.filter((u) => u.avatarEmoji === opts.clan).map((u) => u.id));
      list = list.filter((p) => clanUsers.has(p.authorId));
    }
    if (opts?.authorId) {
      list = list.filter((p) => p.authorId === opts.authorId);
    }
    list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return list.map((p) => this.postToDto(p, viewerId));
  }

  createPost(
    authorId: string,
    input: { content: string; imageUrl?: string | null; pollOptions?: string[]; quotedPostId?: string | null },
  ): { post: PostDto } | { error: string } {
    const content = (input.content ?? '').trim();
    if (content.length < 1 || content.length > 1000) {
      return { error: 'Текст поста должен быть от 1 до 1000 символов' };
    }
    const imageUrl = input.imageUrl ?? null;
    if (!isSafeMediaUrl(imageUrl)) {
      return { error: 'Недопустимый формат изображения' };
    }
    let poll: PollRecord | null = null;
    if (Array.isArray(input.pollOptions) && input.pollOptions.length > 0) {
      const cleanOpts = input.pollOptions.map((o) => String(o).trim().slice(0, 80)).filter(Boolean);
      if (cleanOpts.length < 2 || cleanOpts.length > 4) {
        return { error: 'В опросе должно быть от 2 до 4 вариантов' };
      }
      poll = {
        options: cleanOpts.map((label, i) => ({ id: `opt_${i + 1}`, label })),
        votesByUser: {},
      };
    }

    const quotedPostId =
      input.quotedPostId && this.state.posts.some((p) => p.id === input.quotedPostId)
        ? input.quotedPostId
        : null;

    const record: PostRecord = {
      id: `p_${crypto.randomBytes(6).toString('hex')}`,
      authorId,
      content,
      imageUrl,
      likedBy: [],
      repostedBy: [],
      viewsCount: 1,
      poll,
      quotedPostId,
      createdAt: new Date().toISOString(),
    };
    this.state.posts.unshift(record);
    this.save();
    return { post: this.postToDto(record, authorId) };
  }

  toggleLike(viewerId: string, postId: string): { post: PostDto } | { error: string } {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { error: 'Пост не найден' };
    const idx = post.likedBy.indexOf(viewerId);
    if (idx >= 0) post.likedBy.splice(idx, 1);
    else post.likedBy.push(viewerId);
    this.save();
    return { post: this.postToDto(post, viewerId) };
  }

  toggleRepost(viewerId: string, postId: string): { post: PostDto } | { error: string } {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post) return { error: 'Пост не найден' };
    const idx = post.repostedBy.indexOf(viewerId);
    if (idx >= 0) post.repostedBy.splice(idx, 1);
    else post.repostedBy.push(viewerId);
    this.save();
    return { post: this.postToDto(post, viewerId) };
  }

  votePoll(viewerId: string, postId: string, optionId: string): { post: PostDto } | { error: string } {
    const post = this.state.posts.find((p) => p.id === postId);
    if (!post || !post.poll) return { error: 'Опрос не найден' };
    if (!post.poll.options.some((o) => o.id === optionId)) return { error: 'Вариант не найден' };
    post.poll.votesByUser[viewerId] = optionId;
    this.save();
    return { post: this.postToDto(post, viewerId) };
  }

  listComments(postId: string): CommentDto[] {
    return this.state.comments
      .filter((c) => c.postId === postId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((c) => {
        const a = this.state.users.find((u) => u.id === c.authorId) ?? this.state.users[0];
        return {
          id: c.id,
          postId: c.postId,
          author: {
            id: a.id,
            username: a.username,
            displayName: a.displayName,
            avatarEmoji: a.avatarEmoji,
            pinLabel: a.pinLabel,
            verified: a.verified,
          },
          content: c.content,
          createdAt: c.createdAt,
        };
      });
  }

  createComment(authorId: string, postId: string, contentRaw: string): { comment: CommentDto } | { error: string } {
    if (!this.state.posts.some((p) => p.id === postId)) return { error: 'Пост не найден' };
    const content = (contentRaw ?? '').trim();
    if (content.length < 1 || content.length > 500) {
      return { error: 'Комментарий должен быть от 1 до 500 символов' };
    }
    const rec: CommentRecord = {
      id: `c_${crypto.randomBytes(6).toString('hex')}`,
      postId,
      authorId,
      content,
      createdAt: new Date().toISOString(),
    };
    this.state.comments.push(rec);
    this.save();
    const a = this.state.users.find((u) => u.id === authorId) ?? this.state.users[0];
    return {
      comment: {
        id: rec.id,
        postId: rec.postId,
        author: {
          id: a.id,
          username: a.username,
          displayName: a.displayName,
          avatarEmoji: a.avatarEmoji,
          pinLabel: a.pinLabel,
          verified: a.verified,
        },
        content: rec.content,
        createdAt: rec.createdAt,
      },
    };
  }

  getTrendingHashtags(): HashtagStat[] {
    const counts = new Map<string, number>();
    for (const p of this.state.posts) {
      for (const tag of extractHashtags(p.content)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }

  getTopClans(): ClanStat[] {
    const map = new Map<string, { membersCount: number; postsCount: number }>();
    for (const u of this.state.users) {
      const cur = map.get(u.avatarEmoji) ?? { membersCount: 0, postsCount: 0 };
      cur.membersCount += 1;
      cur.postsCount += this.state.posts.filter((p) => p.authorId === u.id).length;
      map.set(u.avatarEmoji, cur);
    }
    return Array.from(map.entries())
      .map(([emoji, stats]) => ({ emoji, ...stats }))
      .sort((a, b) => b.membersCount - a.membersCount || b.postsCount - a.postsCount)
      .slice(0, 6);
  }

  pruneExpiredMessages(nowMs: number = Date.now()): Array<{ chatId: string; messageId: string }> {
    const expired: Array<{ chatId: string; messageId: string }> = [];
    const remaining: MessageRecord[] = [];
    for (const m of this.state.messages) {
      if (m.expiresAt && Date.parse(m.expiresAt) <= nowMs) {
        expired.push({ chatId: m.chatId, messageId: m.id });
      } else {
        remaining.push(m);
      }
    }
    if (expired.length > 0) {
      this.state.messages = remaining;
      this.save();
    }
    return expired;
  }

  private chatToSummary(chat: ChatRecord, viewerId: string | null): ChatSummaryDto {
    this.pruneExpiredMessages();
    const msgs = this.state.messages
      .filter((m) => m.chatId === chat.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const last = msgs[0] ?? null;
    const lastSender = last ? this.state.users.find((u) => u.id === last.senderId) : null;

    let peerUser: UserPublic | null = null;
    let title = chat.title;
    let avatarEmoji = chat.avatarEmoji;

    if (chat.kind === 'dm') {
      const peerId = chat.memberIds.find((id) => id !== viewerId) ?? chat.memberIds[0];
      const peerRec = this.state.users.find((u) => u.id === peerId);
      if (peerRec) {
        peerUser = this.userToPublic(peerRec, viewerId);
        title = peerRec.displayName;
        avatarEmoji = peerRec.avatarEmoji;
      }
    }

    return {
      id: chat.id,
      kind: chat.kind,
      title,
      avatarEmoji,
      description: chat.description,
      topicTag: chat.topicTag,
      membersCount: chat.kind === 'group' ? Math.max(chat.memberIds.length, this.state.users.length) : chat.memberIds.length,
      peerUser,
      lastMessage: last
        ? {
            id: last.id,
            senderName: lastSender?.displayName ?? 'Участник',
            content: last.voice ? `Голосовое (${last.voice.durationSec}с)` : last.content,
            isVoice: last.voice !== null,
            createdAt: last.createdAt,
          }
        : null,
      updatedAt: last?.createdAt ?? chat.updatedAt,
    };
  }

  listChats(viewerId: string | null): ChatSummaryDto[] {
    const visible = this.state.chats.filter((c) => {
      if (c.kind === 'group') return true;
      return viewerId ? c.memberIds.includes(viewerId) : false;
    });
    return visible
      .map((c) => this.chatToSummary(c, viewerId))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  createOpenRoom(
    creatorId: string,
    input: { title: string; description?: string; avatarEmoji?: string; topicTag?: string },
  ): { chat: ChatSummaryDto } | { error: string } {
    const title = (input.title ?? '').trim().slice(0, 48);
    if (title.length < 2) return { error: 'Название комнаты должно быть не короче 2 символов' };
    const description = (input.description ?? '').trim().slice(0, 180) || 'Открытая комната Портала';
    const topicTag = (input.topicTag ?? 'портал').trim().toLowerCase().slice(0, 24) || 'портал';
    const avatarEmoji =
      input.avatarEmoji && (AVAILABLE_AVATAR_EMOJIS as readonly string[]).includes(input.avatarEmoji)
        ? input.avatarEmoji
        : '🪐';
    const nowIso = new Date().toISOString();
    const record: ChatRecord = {
      id: `chat_${crypto.randomBytes(6).toString('hex')}`,
      kind: 'group',
      title,
      avatarEmoji,
      description,
      topicTag,
      memberIds: this.state.users.map((u) => u.id),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.chats.unshift(record);
    this.save();
    return { chat: this.chatToSummary(record, creatorId) };
  }

  openOrCreateDm(viewerId: string, peerUserId: string): { chat: ChatSummaryDto; created: boolean } | { error: string } {
    if (viewerId === peerUserId) return { error: 'Нельзя открыть личку с самим собой' };
    if (!this.state.users.some((u) => u.id === peerUserId)) {
      return { error: 'Пользователь не найден' };
    }
    const existing = this.state.chats.find(
      (c) =>
        c.kind === 'dm' &&
        c.memberIds.length === 2 &&
        c.memberIds.includes(viewerId) &&
        c.memberIds.includes(peerUserId),
    );
    if (existing) {
      return { chat: this.chatToSummary(existing, viewerId), created: false };
    }
    const nowIso = new Date().toISOString();
    const record: ChatRecord = {
      id: `dm_${crypto.randomBytes(6).toString('hex')}`,
      kind: 'dm',
      title: '',
      avatarEmoji: '💬',
      description: '',
      topicTag: 'личка',
      memberIds: [viewerId, peerUserId],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.chats.unshift(record);
    this.save();
    return { chat: this.chatToSummary(record, viewerId), created: true };
  }

  canAccessChat(viewerId: string | null, chatId: string): boolean {
    const chat = this.state.chats.find((c) => c.id === chatId);
    if (!chat) return false;
    if (chat.kind === 'group') return true;
    return viewerId ? chat.memberIds.includes(viewerId) : false;
  }

  private messageToDto(m: MessageRecord): ChatMessageDto {
    const sender = this.state.users.find((u) => u.id === m.senderId) ?? this.state.users[0];
    let replyTo: ChatMessageDto['replyTo'] = null;
    if (m.replyToId) {
      const ref = this.state.messages.find((x) => x.id === m.replyToId);
      if (ref) {
        const refSender = this.state.users.find((u) => u.id === ref.senderId);
        replyTo = {
          id: ref.id,
          senderName: refSender?.displayName ?? 'Участник',
          content: ref.voice ? `Голосовое (${ref.voice.durationSec}с)` : ref.content.slice(0, 100),
        };
      }
    }
    return {
      id: m.id,
      chatId: m.chatId,
      sender: {
        id: sender.id,
        username: sender.username,
        displayName: sender.displayName,
        avatarEmoji: sender.avatarEmoji,
        pinLabel: sender.pinLabel,
        verified: sender.verified,
      },
      content: m.content,
      replyTo,
      voice: m.voice,
      reactions: m.reactions,
      burnAfterSec: m.burnAfterSec,
      expiresAt: m.expiresAt,
      createdAt: m.createdAt,
    };
  }

  listMessages(viewerId: string | null, chatId: string): { messages: ChatMessageDto[] } | { error: string } {
    if (!this.canAccessChat(viewerId, chatId)) return { error: 'Чат недоступен' };
    this.pruneExpiredMessages();
    const list = this.state.messages
      .filter((m) => m.chatId === chatId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((m) => this.messageToDto(m));
    return { messages: list };
  }

  sendMessage(
    senderId: string,
    chatId: string,
    input: {
      content?: string;
      replyToId?: string | null;
      voice?: VoiceNotePayload | null;
      burnAfterSec?: BurnDurationSec;
    },
  ): { message: ChatMessageDto; chatMemberIds: string[] | null } | { error: string } {
    const chat = this.state.chats.find((c) => c.id === chatId);
    if (!chat) return { error: 'Чат не найден' };
    if (chat.kind === 'dm' && !chat.memberIds.includes(senderId)) {
      return { error: 'Нет доступа к этому чату' };
    }
    if (chat.kind === 'group' && !chat.memberIds.includes(senderId)) {
      chat.memberIds.push(senderId);
    }

    const content = (input.content ?? '').trim().slice(0, 1500);
    const voice = input.voice ?? null;

    if (!voice && content.length === 0) {
      return { error: 'Введите сообщение или запишите голосовое' };
    }

    let safeVoice: VoiceNotePayload | null = null;
    if (voice) {
      const validEffects = new Set(['original', 'pitch_up', 'pitch_down', 'robot', 'intercom', 'echo']);
      const effect = validEffects.has(voice.effect) ? voice.effect : 'original';
      const durationSec = Math.max(1, Math.min(180, Math.round(Number(voice.durationSec) || 1)));
      const waveform = Array.isArray(voice.waveform)
        ? voice.waveform.slice(0, 32).map((n) => Math.max(8, Math.min(100, Math.round(Number(n) || 20))))
        : [20, 45, 70, 50, 80, 60, 35, 55, 75, 40, 25, 45];
      let audioDataUrl: string | null = null;
      if (
        typeof voice.audioDataUrl === 'string' &&
        (voice.audioDataUrl.startsWith('data:audio/wav;base64,') ||
          voice.audioDataUrl.startsWith('data:audio/webm;base64,') ||
          voice.audioDataUrl.startsWith('data:audio/ogg;base64,')) &&
        voice.audioDataUrl.length <= 2_500_000
      ) {
        audioDataUrl = voice.audioDataUrl;
      }
      safeVoice = { durationSec, effect, waveform, audioDataUrl };
    }

    const burnAfterSec: BurnDurationSec = isValidBurnDuration(input.burnAfterSec) ? input.burnAfterSec : 0;
    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = burnAfterSec > 0 ? new Date(nowMs + burnAfterSec * 1000).toISOString() : null;

    const replyToId =
      input.replyToId && this.state.messages.some((m) => m.id === input.replyToId && m.chatId === chatId)
        ? input.replyToId
        : null;

    const rec: MessageRecord = {
      id: `m_${crypto.randomBytes(6).toString('hex')}`,
      chatId,
      senderId,
      content,
      replyToId,
      voice: safeVoice,
      reactions: {},
      burnAfterSec,
      expiresAt,
      createdAt,
    };

    this.state.messages.push(rec);
    chat.updatedAt = createdAt;
    this.save();

    return {
      message: this.messageToDto(rec),
      chatMemberIds: chat.kind === 'dm' ? [...chat.memberIds] : null,
    };
  }

  toggleReaction(
    viewerId: string,
    chatId: string,
    messageId: string,
    emoji: string,
  ): { reactions: Record<string, string[]>; chatMemberIds: string[] | null } | { error: string } {
    if (!(ALLOWED_REACTION_EMOJIS as readonly string[]).includes(emoji)) {
      return { error: 'Неподдерживаемая реакция' };
    }
    const chat = this.state.chats.find((c) => c.id === chatId);
    if (!chat) return { error: 'Чат не найден' };
    if (chat.kind === 'dm' && !chat.memberIds.includes(viewerId)) {
      return { error: 'Нет доступа к чату' };
    }
    const msg = this.state.messages.find((m) => m.id === messageId && m.chatId === chatId);
    if (!msg) return { error: 'Сообщение не найдено' };

    const list = msg.reactions[emoji] ?? [];
    const idx = list.indexOf(viewerId);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(viewerId);
    }
    if (list.length === 0) {
      delete msg.reactions[emoji];
    } else {
      msg.reactions[emoji] = list;
    }
    this.save();
    return {
      reactions: msg.reactions,
      chatMemberIds: chat.kind === 'dm' ? [...chat.memberIds] : null,
    };
  }
}
