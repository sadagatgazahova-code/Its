import test from 'node:test';
import assert from 'node:assert/strict';
import { AppStore } from './store';

test('email registration, duplicate rejection, and email sign-in work end-to-end', () => {
  const store = new AppStore(null);
  const reg = store.registerByEmail({
    email: 'Alice@Example.com',
    password: 'password123',
    username: 'alice_kt',
    displayName: 'Алиса',
    avatarEmoji: '🦊',
  });
  assert.ok('user' in reg);
  assert.equal(reg.user.email, 'alice@example.com');
  assert.equal(reg.user.username, 'alice_kt');

  const dup = store.registerByEmail({
    email: 'alice@example.com',
    password: 'password123',
    username: 'alice_other',
    displayName: 'Алиса 2',
  });
  assert.ok('error' in dup);

  const okLogin = store.signInByEmail({ email: 'alice@example.com', password: 'password123' });
  assert.ok('user' in okLogin);
  assert.equal(okLogin.user.id, reg.user.id);

  const badLogin = store.signInByEmail({ email: 'alice@example.com', password: 'wrong' });
  assert.ok('error' in badLogin);
});

test('posts, poll voting, open DMs without paywall, and burn-after-read TTL pruning work', () => {
  const store = new AppStore(null);
  const reg = store.registerByEmail({
    email: 'bob@example.com',
    password: 'password123',
    username: 'bob_dev',
    displayName: 'Боб',
  });
  assert.ok('user' in reg);
  const bobId = reg.user.id;

  const postRes = store.createPost(bobId, {
    content: 'Проверяем опрос #тест',
    pollOptions: ['Да', 'Конечно'],
  });
  assert.ok('post' in postRes);
  const postId = postRes.post.id;

  const voteRes = store.votePoll(bobId, postId, 'opt_1');
  assert.ok('post' in voteRes);
  assert.equal(voteRes.post.poll?.totalVotes, 1);
  assert.equal(voteRes.post.poll?.votedOptionId, 'opt_1');

  // Open DM with any seeded user immediately (no premium gate)
  const dm = store.openOrCreateDm(bobId, 'u_mira');
  assert.ok('chat' in dm);
  assert.equal(dm.chat.kind, 'dm');

  // Burn-after-read message expires cleanly after TTL
  const sent = store.sendMessage(bobId, dm.chat.id, {
    content: 'Сгорающее сообщение',
    burnAfterSec: 30,
  });
  assert.ok('message' in sent);
  assert.ok(sent.message.expiresAt);

  const futureMs = Date.parse(sent.message.expiresAt) + 1000;
  const pruned = store.pruneExpiredMessages(futureMs);
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].messageId, sent.message.id);
});
