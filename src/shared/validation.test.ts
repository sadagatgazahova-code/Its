import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHashtags,
  isSafeMediaUrl,
  isValidBurnDuration,
  isValidEmail,
  isValidUsername,
  validatePassword,
} from './validation';

test('email, username, and password validators enforce rules', () => {
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidUsername('@valid_name_1'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(validatePassword('123456'), null);
  assert.ok(validatePassword('123'));
});

test('hashtag extraction, burn duration, and safe media URL checks work', () => {
  assert.deepEqual(extractHashtags('Привет #Android и #звук и снова #android'), ['android', 'звук']);
  assert.equal(isValidBurnDuration(30), true);
  assert.equal(isValidBurnDuration(999), false);
  assert.equal(isSafeMediaUrl('/src/assets/images/feed_city_dusk_1796969765295.jpg'), true);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('/src/assets/images/../../etc/passwd'), false);
});
