import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { signSessionToken, verifySessionToken } from './server/auth';
import { AppStore } from './server/store';
import { buildZipBuffer, collectAndroidFiles } from './server/zip';
import type { WsClientEvent, WsServerEvent } from './src/shared/types';

const PORT = Number(process.env.PORT) || 3000;
const ANDROID_ROOT = path.resolve(process.cwd(), 'android');

const app = express();
app.use(express.json({ limit: '4mb' }));

const store = new AppStore();

function extractBearerToken(req: express.Request): string | null {
  const raw = req.headers.authorization;
  if (!raw || !raw.startsWith('Bearer ')) return null;
  return raw.slice(7).trim() || null;
}

function getViewerId(req: express.Request): string | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = store.getUserById(payload.sub);
  return user ? user.id : null;
}

function requireAuth(req: express.Request, res: express.Response): string | null {
  const uid = getViewerId(req);
  if (!uid) {
    res.status(401).json({ error: 'Требуется вход по почте' });
    return null;
  }
  return uid;
}

// --- WebSocket real-time hub ---
interface ConnectedClient {
  ws: WebSocket;
  userId: string | null;
}
const clients = new Set<ConnectedClient>();

function getOnlineUserIds(): string[] {
  const ids = new Set<string>();
  for (const c of clients) {
    if (c.userId) ids.add(c.userId);
  }
  return Array.from(ids);
}

function broadcastEvent(event: WsServerEvent, targetUserIds?: string[] | null): void {
  const raw = JSON.stringify(event);
  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (targetUserIds && (!c.userId || !targetUserIds.includes(c.userId))) continue;
    c.ws.send(raw);
  }
}

// Background sweep for burn-after-read messages
setInterval(() => {
  const expired = store.pruneExpiredMessages();
  for (const item of expired) {
    broadcastEvent({ type: 'message:expired', chatId: item.chatId, messageId: item.messageId });
  }
}, 2000);

// --- Auth Routes (Email + Password, NO phone / NO captcha) ---
app.post('/api/v1/auth/register', (req, res) => {
  const { email, password, username, displayName, avatarEmoji } = req.body ?? {};
  const result = store.registerByEmail({ email, password, username, displayName, avatarEmoji });
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  const accessToken = signSessionToken(result.user.id, result.user.email);
  res.status(201).json({ accessToken, user: result.user });
});

app.post('/api/v1/auth/sign-in', (req, res) => {
  const { email, password } = req.body ?? {};
  const result = store.signInByEmail({ email, password });
  if ('error' in result) {
    res.status(401).json({ error: result.error });
    return;
  }
  const accessToken = signSessionToken(result.user.id, result.user.email);
  res.json({ accessToken, user: result.user });
});

app.get('/api/v1/auth/me', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const user = store.getUserById(uid);
  if (!user) {
    res.status(404).json({ error: 'Пользователь не найден' });
    return;
  }
  res.json({ user });
});

app.post('/api/v1/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

// --- Users & Discovery ---
app.get('/api/users', (req, res) => {
  const viewerId = getViewerId(req);
  res.json({
    users: store.listUsers(viewerId),
    onlineUserIds: getOnlineUserIds(),
  });
});

app.patch('/api/users/me', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const { displayName, bio, avatarEmoji, pinLabel } = req.body ?? {};
  const result = store.updateProfile(uid, { displayName, bio, avatarEmoji, pinLabel });
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ user: result.user });
});

app.post('/api/users/:userId/follow', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const result = store.toggleFollow(uid, req.params.userId);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.get('/api/discovery', (req, res) => {
  const viewerId = getViewerId(req);
  res.json({
    hashtags: store.getTrendingHashtags(),
    clans: store.getTopClans(),
    users: store.listUsers(viewerId),
    onlineUserIds: getOnlineUserIds(),
  });
});

// --- Posts, Polls & Comments ---
app.get('/api/posts', (req, res) => {
  const viewerId = getViewerId(req);
  const filterRaw = typeof req.query.filter === 'string' ? req.query.filter : 'all';
  const filter = filterRaw === 'following' || filterRaw === 'polls' ? filterRaw : 'all';
  const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
  const clan = typeof req.query.clan === 'string' ? req.query.clan : undefined;
  const authorId = typeof req.query.authorId === 'string' ? req.query.authorId : undefined;
  res.json({ posts: store.listPosts(viewerId, { filter, tag, clan, authorId }) });
});

app.post('/api/posts', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const { content, imageUrl, pollOptions, quotedPostId } = req.body ?? {};
  const result = store.createPost(uid, { content, imageUrl, pollOptions, quotedPostId });
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastEvent({ type: 'post:new', post: result.post });
  res.status(201).json({ post: result.post });
});

app.post('/api/posts/:postId/like', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const result = store.toggleLike(uid, req.params.postId);
  if ('error' in result) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/posts/:postId/repost', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const result = store.toggleRepost(uid, req.params.postId);
  if ('error' in result) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/posts/:postId/vote', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId : '';
  const result = store.votePoll(uid, req.params.postId, optionId);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.get('/api/posts/:postId/comments', (req, res) => {
  res.json({ comments: store.listComments(req.params.postId) });
});

app.post('/api/posts/:postId/comments', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const content = typeof req.body?.content === 'string' ? req.body.content : '';
  const result = store.createComment(uid, req.params.postId, content);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// --- Open Messenger & Portal Rooms (No premium paywalls!) ---
app.get('/api/v1/messenger/chats', (req, res) => {
  const viewerId = getViewerId(req);
  res.json({
    chats: store.listChats(viewerId),
    onlineUserIds: getOnlineUserIds(),
  });
});

app.post('/api/v1/messenger/rooms', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const { title, description, avatarEmoji, topicTag } = req.body ?? {};
  const result = store.createOpenRoom(uid, { title, description, avatarEmoji, topicTag });
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastEvent({ type: 'chat:created', chat: result.chat });
  res.status(201).json({ chat: result.chat });
});

app.post('/api/v1/messenger/dm', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const peerUserId = typeof req.body?.peerUserId === 'string' ? req.body.peerUserId : '';
  const result = store.openOrCreateDm(uid, peerUserId);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  if (result.created) {
    broadcastEvent({ type: 'chat:created', chat: result.chat }, [uid, peerUserId]);
  }
  res.json({ chat: result.chat });
});

app.get('/api/v1/messenger/chats/:chatId/messages', (req, res) => {
  const viewerId = getViewerId(req);
  const result = store.listMessages(viewerId, req.params.chatId);
  if ('error' in result) {
    res.status(403).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/v1/messenger/chats/:chatId/messages', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const { content, replyToId, voice, burnAfterSec } = req.body ?? {};
  const result = store.sendMessage(uid, req.params.chatId, {
    content,
    replyToId,
    voice,
    burnAfterSec,
  });
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastEvent({ type: 'message:new', message: result.message }, result.chatMemberIds);
  res.status(201).json({ message: result.message });
});

app.post('/api/v1/messenger/chats/:chatId/messages/:messageId/reactions', (req, res) => {
  const uid = requireAuth(req, res);
  if (!uid) return;
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
  const result = store.toggleReaction(uid, req.params.chatId, req.params.messageId, emoji);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastEvent(
    {
      type: 'message:reaction',
      chatId: req.params.chatId,
      messageId: req.params.messageId,
      reactions: result.reactions,
    },
    result.chatMemberIds,
  );
  res.json({ reactions: result.reactions });
});

// --- Android Studio Project Export & Explorer ---
app.get('/api/android/files', (_req, res) => {
  const files = collectAndroidFiles(ANDROID_ROOT);
  res.json({
    packageName: 'com.itdopen.app',
    minSdk: 29,
    targetSdk: 35,
    files,
  });
});

app.get('/api/android/download', (_req, res) => {
  const files = collectAndroidFiles(ANDROID_ROOT);
  if (files.length === 0) {
    res.status(404).json({ error: 'Android-проект не найден' });
    return;
  }
  const zip = buildZipBuffer(
    files.map((f) => ({
      name: `itd-open-android/${f.path}`,
      data: Buffer.from(f.content, 'utf8'),
    })),
  );
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="itd-open-android.zip"');
  res.send(zip);
});

async function start() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const client: ConnectedClient = { ws, userId: null };
    clients.add(client);

    // Optional query token for native Android Ktor WebSocket clients (/ws?token=...)
    try {
      const url = new URL(req.url ?? '/ws', 'http://localhost');
      const token = url.searchParams.get('token');
      if (token) {
        const payload = verifySessionToken(token);
        if (payload && store.getUserById(payload.sub)) {
          client.userId = payload.sub;
          ws.send(JSON.stringify({ type: 'auth:ok', userId: client.userId, onlineUserIds: getOnlineUserIds() }));
          broadcastEvent({ type: 'presence', onlineUserIds: getOnlineUserIds() });
        }
      }
    } catch {
      // Ignore malformed URL
    }

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as WsClientEvent;
        if (parsed.type === 'auth' && typeof parsed.token === 'string') {
          const payload = verifySessionToken(parsed.token);
          if (payload && store.getUserById(payload.sub)) {
            client.userId = payload.sub;
            ws.send(JSON.stringify({ type: 'auth:ok', userId: client.userId, onlineUserIds: getOnlineUserIds() }));
            broadcastEvent({ type: 'presence', onlineUserIds: getOnlineUserIds() });
          } else {
            ws.send(JSON.stringify({ type: 'auth:error', message: 'Недействительный токен' }));
          }
        } else if (parsed.type === 'typing' && client.userId && typeof parsed.chatId === 'string') {
          if (store.canAccessChat(client.userId, parsed.chatId)) {
            const u = store.getUserById(client.userId);
            if (u) {
              broadcastEvent({
                type: 'typing',
                chatId: parsed.chatId,
                userId: u.id,
                displayName: u.displayName,
              });
            }
          }
        }
      } catch {
        // Ignore invalid JSON frames
      }
    });

    ws.on('close', () => {
      clients.delete(client);
      if (client.userId) {
        broadcastEvent({ type: 'presence', onlineUserIds: getOnlineUserIds() });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ITD Open server listening on http://0.0.0.0:${PORT}`);
  });
}

start();
