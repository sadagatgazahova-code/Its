export type BurnDurationSec = 0 | 30 | 300 | 3600;

export type VoiceEffectId =
  | 'original'
  | 'intercom'
  | 'robot'
  | 'echo'
  | 'pitch_up'
  | 'pitch_down';

export interface VoiceNotePayload {
  durationSec: number;
  effect: VoiceEffectId;
  waveform: number[];
  audioDataUrl: string | null;
}

export interface UserPublic {
  id: string;
  username: string;
  displayName: string;
  avatarEmoji: string;
  pinLabel: string;
  bio: string;
  verified: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing: boolean;
  createdAt: string;
}

export interface AuthUser extends UserPublic {
  email: string;
}

export interface PostAuthorMini {
  id: string;
  username: string;
  displayName: string;
  avatarEmoji: string;
  pinLabel: string;
  verified: boolean;
}

export interface PollOptionDto {
  id: string;
  label: string;
  votes: number;
}

export interface PostPollDto {
  options: PollOptionDto[];
  totalVotes: number;
  votedOptionId: string | null;
}

export interface QuotedPostDto {
  id: string;
  author: PostAuthorMini;
  content: string;
  createdAt: string;
}

export interface PostDto {
  id: string;
  author: UserPublic;
  content: string;
  imageUrl: string | null;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  viewsCount: number;
  isLiked: boolean;
  isReposted: boolean;
  poll: PostPollDto | null;
  quotedPost: QuotedPostDto | null;
  createdAt: string;
}

export interface CommentDto {
  id: string;
  postId: string;
  author: PostAuthorMini;
  content: string;
  createdAt: string;
}

export interface HashtagStat {
  tag: string;
  count: number;
}

export interface ClanStat {
  emoji: string;
  membersCount: number;
  postsCount: number;
}

export interface ChatLastMessageDto {
  id: string;
  senderName: string;
  content: string;
  isVoice: boolean;
  createdAt: string;
}

export interface ChatSummaryDto {
  id: string;
  kind: 'group' | 'dm';
  title: string;
  avatarEmoji: string;
  description: string;
  topicTag: string;
  membersCount: number;
  peerUser: UserPublic | null;
  lastMessage: ChatLastMessageDto | null;
  updatedAt: string;
}

export interface ChatMessageDto {
  id: string;
  chatId: string;
  sender: PostAuthorMini;
  content: string;
  replyTo: {
    id: string;
    senderName: string;
    content: string;
  } | null;
  voice: VoiceNotePayload | null;
  reactions: Record<string, string[]>;
  burnAfterSec: BurnDurationSec;
  expiresAt: string | null;
  createdAt: string;
}

export interface AndroidProjectFile {
  path: string;
  language: 'kotlin' | 'cpp' | 'cmake' | 'xml' | 'gradle';
  size: number;
  content: string;
}

export type WsClientEvent =
  | { type: 'auth'; token: string }
  | { type: 'typing'; chatId: string };

export type WsServerEvent =
  | { type: 'auth:ok'; userId: string; onlineUserIds: string[] }
  | { type: 'auth:error'; message: string }
  | { type: 'presence'; onlineUserIds: string[] }
  | { type: 'typing'; chatId: string; userId: string; displayName: string }
  | { type: 'post:new'; post: PostDto }
  | { type: 'chat:created'; chat: ChatSummaryDto }
  | { type: 'message:new'; message: ChatMessageDto }
  | { type: 'message:reaction'; chatId: string; messageId: string; reactions: Record<string, string[]> }
  | { type: 'message:expired'; chatId: string; messageId: string };
