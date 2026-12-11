import type {
  AndroidProjectFile,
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
} from '../shared/types';

// Session token is kept strictly in JS memory (never localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'X-Platform': 'web-android-preview',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Ошибка запроса (${res.status})`);
  }
  return data as T;
}

export const api = {
  register(body: {
    email: string;
    password: string;
    username: string;
    displayName: string;
    avatarEmoji?: string;
  }) {
    return apiFetch<{ accessToken: string; user: AuthUser }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  signIn(body: { email: string; password: string }) {
    return apiFetch<{ accessToken: string; user: AuthUser }>('/api/v1/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  logout() {
    return apiFetch<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' });
  },

  getDiscovery() {
    return apiFetch<{
      hashtags: HashtagStat[];
      clans: ClanStat[];
      users: UserPublic[];
      onlineUserIds: string[];
    }>('/api/discovery');
  },

  getPosts(params?: { filter?: 'all' | 'following' | 'polls'; tag?: string; clan?: string; authorId?: string }) {
    const qs = new URLSearchParams();
    if (params?.filter) qs.set('filter', params.filter);
    if (params?.tag) qs.set('tag', params.tag);
    if (params?.clan) qs.set('clan', params.clan);
    if (params?.authorId) qs.set('authorId', params.authorId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ posts: PostDto[] }>(`/api/posts${suffix}`);
  },

  createPost(body: {
    content: string;
    imageUrl?: string | null;
    pollOptions?: string[];
    quotedPostId?: string | null;
  }) {
    return apiFetch<{ post: PostDto }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  toggleLike(postId: string) {
    return apiFetch<{ post: PostDto }>(`/api/posts/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
    });
  },

  toggleRepost(postId: string) {
    return apiFetch<{ post: PostDto }>(`/api/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'POST',
    });
  },

  votePoll(postId: string, optionId: string) {
    return apiFetch<{ post: PostDto }>(`/api/posts/${encodeURIComponent(postId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    });
  },

  getComments(postId: string) {
    return apiFetch<{ comments: CommentDto[] }>(`/api/posts/${encodeURIComponent(postId)}/comments`);
  },

  createComment(postId: string, content: string) {
    return apiFetch<{ comment: CommentDto }>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  toggleFollow(userId: string) {
    return apiFetch<{ isFollowing: boolean; followersCount: number }>(
      `/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' },
    );
  },

  updateProfile(body: { displayName?: string; bio?: string; avatarEmoji?: string; pinLabel?: string }) {
    return apiFetch<{ user: AuthUser }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  getChats() {
    return apiFetch<{ chats: ChatSummaryDto[]; onlineUserIds: string[] }>('/api/v1/messenger/chats');
  },

  createRoom(body: { title: string; description?: string; avatarEmoji?: string; topicTag?: string }) {
    return apiFetch<{ chat: ChatSummaryDto }>('/api/v1/messenger/rooms', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  openDm(peerUserId: string) {
    return apiFetch<{ chat: ChatSummaryDto }>('/api/v1/messenger/dm', {
      method: 'POST',
      body: JSON.stringify({ peerUserId }),
    });
  },

  getMessages(chatId: string) {
    return apiFetch<{ messages: ChatMessageDto[] }>(
      `/api/v1/messenger/chats/${encodeURIComponent(chatId)}/messages`,
    );
  },

  sendMessage(
    chatId: string,
    body: {
      content?: string;
      replyToId?: string | null;
      voice?: VoiceNotePayload | null;
      burnAfterSec?: BurnDurationSec;
    },
  ) {
    return apiFetch<{ message: ChatMessageDto }>(
      `/api/v1/messenger/chats/${encodeURIComponent(chatId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  toggleReaction(chatId: string, messageId: string, emoji: string) {
    return apiFetch<{ reactions: Record<string, string[]> }>(
      `/api/v1/messenger/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      },
    );
  },

  getAndroidFiles() {
    return apiFetch<{
      packageName: string;
      minSdk: number;
      targetSdk: number;
      files: AndroidProjectFile[];
    }>('/api/android/files');
  },
};
