import type { BurnDurationSec, VoiceEffectId } from './types';

export const AVAILABLE_AVATAR_EMOJIS = [
  '⚡',
  '🎧',
  '🚀',
  '🦉',
  '🦊',
  '👾',
  '🔥',
  '💎',
  '🪐',
] as const;

export const FREE_PROFILE_PINS = [
  'Открытый доступ',
  'Звукорежиссёр',
  'Инженер',
  'Фотограф',
  'Ночной эфир',
  'Аудиофил',
] as const;

export const ALLOWED_REACTION_EMOJIS = ['🔥', '❤️', '👍', '🎧', '⚡', '😂'] as const;

export const BURN_DURATION_OPTIONS: ReadonlyArray<{
  sec: BurnDurationSec;
  short: string;
  label: string;
}> = [
  { sec: 0, short: 'Обычное', label: 'Без таймера' },
  { sec: 30, short: '30с', label: '30 секунд' },
  { sec: 300, short: '5м', label: '5 минут' },
  { sec: 3600, short: '1ч', label: '1 час' },
];

export const VOICE_EFFECTS: ReadonlyArray<{
  id: VoiceEffectId;
  label: string;
  short: string;
}> = [
  { id: 'original', label: 'Чистый', short: 'Ориг.' },
  { id: 'intercom', label: 'Рация', short: 'Рация' },
  { id: 'robot', label: 'Робот', short: 'Робот' },
  { id: 'echo', label: 'Эхо', short: 'Эхо' },
  { id: 'pitch_up', label: '+Питч', short: '+Питч' },
  { id: 'pitch_down', label: '-Питч', short: '-Питч' },
];

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const clean = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) && clean.length <= 120;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(normalizeUsername(raw));
}

export function validatePassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 6) {
    return 'Пароль должен содержать минимум 6 символов';
  }
  if (password.length > 128) {
    return 'Пароль слишком длинный';
  }
  return null;
}

export function extractHashtags(text: string): string[] {
  const seen = new Set<string>();
  const matches = text.match(/#([a-zA-Zа-яА-ЯёЁ0-9_]{2,32})/g) ?? [];
  for (const m of matches) {
    seen.add(m.slice(1).toLowerCase());
  }
  return Array.from(seen);
}

export function isValidBurnDuration(val: unknown): val is BurnDurationSec {
  return val === 0 || val === 30 || val === 300 || val === 3600;
}

export function isSafeMediaUrl(url: unknown): boolean {
  if (url === null || url === undefined || url === '') return true;
  if (typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean || clean.includes('..') || clean.includes('\\')) return false;
  return /^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(clean);
}

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function formatRelativeTimeRu(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'только что';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} мин.`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ч.`;
  const days = Math.floor(hr / 24);
  return `${days} дн.`;
}

export function formatClockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
