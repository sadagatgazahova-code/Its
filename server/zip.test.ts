import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildZipBuffer, collectAndroidFiles } from './zip';

test('collectAndroidFiles collects full Kotlin, Rust JNI bridge, and Gradle project files', () => {
  const androidRoot = path.resolve(process.cwd(), 'android');
  const files = collectAndroidFiles(androidRoot);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('settings.gradle.kts'));
  assert.ok(paths.includes('gradle.properties'));
  assert.ok(paths.includes('gradle/wrapper/gradle-wrapper.properties'));
  assert.ok(paths.includes('app/build.gradle.kts'));
  assert.ok(paths.includes('app/src/main/AndroidManifest.xml'));
  assert.ok(!paths.includes('app/src/main/cpp/voice_engine.cpp'));
  assert.ok(paths.includes('app/src/main/java/com/itdopen/app/MainActivity.kt'));
  assert.ok(paths.includes('app/src/main/java/com/itdopen/app/audio/VoiceEngine.kt'));
  assert.ok(paths.includes('app/src/main/java/com/itdopen/app/audio/AndroidVoiceRecorder.kt'));
  assert.ok(paths.includes('app/src/main/java/com/itdopen/app/server/RustBackend.kt'));
  assert.ok(paths.includes('app/src/main/res/drawable/ic_launcher.xml'));
  assert.ok(files.every((f) => f.size > 0 && !f.path.includes('..')));
});

test('buildZipBuffer produces valid PKZIP archive with local and central directory signatures', () => {
  const zip = buildZipBuffer([
    { name: 'hello.txt', data: Buffer.from('itd-open', 'utf8') },
    { name: 'nested/info.txt', data: Buffer.from('voice-fx', 'utf8') },
  ]);

  assert.equal(zip.readUInt32LE(0), 0x04034b50); // local file header
  assert.ok(zip.includes(Buffer.from('hello.txt', 'utf8')));
  assert.ok(zip.includes(Buffer.from('nested/info.txt', 'utf8')));
  // EOCD signature at end - 22 bytes (no zip comment)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
});
