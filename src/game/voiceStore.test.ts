import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACTIVE_CHARACTER_ROSTER } from './roster';
import {
  createAimCooldownTracker,
  formatAudioFileName,
  isSupportedAudioFile,
  makeVoiceClipSlotKey,
} from './voiceStore';

describe('voiceStore helpers', () => {
  it('builds normalized character+event keys', () => {
    assert.equal(makeVoiceClipSlotKey('jagu', 'aim'), 'jagu::aim');
    assert.equal(makeVoiceClipSlotKey('  Poonam ', 'hit'), 'poonam::hit');
    assert.notEqual(makeVoiceClipSlotKey('jagu', 'aim'), makeVoiceClipSlotKey('jagu', 'hit'));
  });

  it('validates supported audio extensions and MIME types', () => {
    assert.equal(isSupportedAudioFile('shout.mp3', 'audio/mpeg'), true);
    assert.equal(isSupportedAudioFile('ready.wav', 'audio/wav'), true);
    assert.equal(isSupportedAudioFile('win.ogg', 'audio/ogg'), true);
    assert.equal(isSupportedAudioFile('clip.m4a', 'audio/mp4'), true);
    assert.equal(isSupportedAudioFile('voice.M4A', ''), true);
    assert.equal(isSupportedAudioFile('track.mp3', 'application/octet-stream'), true);

    assert.equal(isSupportedAudioFile('avatar.png', 'image/png'), false);
    assert.equal(isSupportedAudioFile('notes.txt', 'text/plain'), false);
    assert.equal(isSupportedAudioFile('malware.exe', 'application/x-msdownload'), false);
  });

  it('truncates long audio filenames while keeping extension readable', () => {
    assert.equal(formatAudioFileName('short.wav', 22), 'short.wav');
    const formatted = formatAudioFileName('super_long_character_victory_shout_clip.mp3', 20);
    assert.equal(formatted.endsWith('.mp3'), true);
    assert.ok(formatted.length <= 20);
  });

  it('enforces per-character aim cooldown without blocking other characters', () => {
    const tracker = createAimCooldownTracker(3000);
    assert.equal(tracker.shouldTrigger('jagu', 1000), true);
    assert.equal(tracker.shouldTrigger('jagu', 1500), false);
    assert.equal(tracker.shouldTrigger('jagu', 3999), false);
    // Independent per character
    assert.equal(tracker.shouldTrigger('poonam', 1500), true);
    assert.equal(tracker.shouldTrigger('poonam', 2000), false);
    // Fires again once cooldown expires
    assert.equal(tracker.shouldTrigger('jagu', 4000), true);
    // Explicit reset allows immediate trigger
    tracker.reset('jagu');
    assert.equal(tracker.shouldTrigger('jagu', 4100), true);
  });

  it('exposes unique active roster entries with valid defaults', () => {
    assert.ok(ACTIVE_CHARACTER_ROSTER.length >= 2);
    const ids = new Set(ACTIVE_CHARACTER_ROSTER.map((c) => c.id));
    assert.equal(ids.size, ACTIVE_CHARACTER_ROSTER.length);
    for (const entry of ACTIVE_CHARACTER_ROSTER) {
      assert.ok(entry.name.trim().length > 0);
      assert.ok(entry.avatarUrl.length > 0);
      assert.ok(entry.defaultAimLine.trim().length > 0);
      assert.ok(entry.defaultHitLine.trim().length > 0);
    }
  });
});
