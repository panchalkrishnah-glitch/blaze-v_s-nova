import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultVoiceSettings,
  DEFAULT_JAGU_HIT_LINE,
  DEFAULT_POONAM_HIT_LINE,
  hasHindiVoice,
  MAX_VOICE_LINE_LENGTH,
  normalizeVoiceSettings,
  parseStoredVoiceSettings,
  pickBestVoice,
  sanitizeVoiceLine,
  scoreVoiceCandidate,
  serializeVoiceSettings,
  VOICE_PROSODY,
} from './voice';

test('default voice settings preserve custom Jagu and Poonam Hindi hit lines', () => {
  const defaults = createDefaultVoiceSettings();
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.banterEnabled, true);
  assert.equal(defaults.jaguHitLine, DEFAULT_JAGU_HIT_LINE);
  assert.equal(defaults.poonamHitLine, DEFAULT_POONAM_HIT_LINE);
  assert.equal(defaults.lang, 'hi-IN');
});

test('VOICE_PROSODY tunes Jagu deeper and Poonam higher with natural rates', () => {
  assert.ok(VOICE_PROSODY.jagu.pitch < VOICE_PROSODY.poonam.pitch);
  assert.ok(VOICE_PROSODY.jagu.pitch < 1.0);
  assert.ok(VOICE_PROSODY.poonam.pitch > 1.0);
  assert.ok(VOICE_PROSODY.jagu.rate < 1.0 && VOICE_PROSODY.jagu.rate >= 0.85);
  assert.ok(VOICE_PROSODY.poonam.rate >= 1.0 && VOICE_PROSODY.poonam.rate <= 1.15);
});

test('sanitizeVoiceLine collapses whitespace, trims length, and falls back when empty', () => {
  assert.equal(sanitizeVoiceLine('   Arre   wah!   ', 'Fallback'), 'Arre wah!');
  assert.equal(sanitizeVoiceLine('   ', 'Fallback'), 'Fallback');
  assert.equal(sanitizeVoiceLine(null, 'Fallback'), 'Fallback');
  const long = 'a'.repeat(MAX_VOICE_LINE_LENGTH + 25);
  assert.equal(sanitizeVoiceLine(long, 'Fallback').length, MAX_VOICE_LINE_LENGTH);
});

test('normalizeVoiceSettings and parseStoredVoiceSettings round-trip safely', () => {
  assert.deepEqual(parseStoredVoiceSettings(null), createDefaultVoiceSettings());
  assert.deepEqual(parseStoredVoiceSettings('{broken'), createDefaultVoiceSettings());

  const custom = normalizeVoiceSettings({
    enabled: false,
    banterEnabled: true,
    jaguHitLine: '  Oye Poonam!  ',
    poonamHitLine: '  Oye Jagu!  ',
    preferredVoiceURI: 'google-hi-1',
    lang: 'en-IN',
  });
  assert.equal(custom.enabled, false);
  assert.equal(custom.banterEnabled, true);
  assert.equal(custom.jaguHitLine, 'Oye Poonam!');
  assert.equal(custom.poonamHitLine, 'Oye Jagu!');
  assert.equal(custom.preferredVoiceURI, 'google-hi-1');
  assert.equal(custom.lang, 'en-IN');

  const roundTrip = parseStoredVoiceSettings(serializeVoiceSettings(custom));
  assert.deepEqual(roundTrip, custom);

  const badLang = normalizeVoiceSettings({ lang: 'zz-ZZ' });
  assert.equal(badLang.lang, 'hi-IN');
});

test('pickBestVoice prefers saved URI, then natural hi-IN neural/Google voices, then en-IN, then default', () => {
  const voices = [
    { name: 'US Default', lang: 'en-US', voiceURI: 'us-default', default: true, localService: true },
    { name: 'espeak Hindi', lang: 'hi-IN', voiceURI: 'espeak-hi', localService: true },
    { name: 'India English', lang: 'en-IN', voiceURI: 'en-in-1', localService: true },
    { name: 'Google हिन्दी', lang: 'hi-IN', voiceURI: 'google-hi', localService: false },
    { name: 'Microsoft Madhur Online (Natural) - Hindi (India)', lang: 'hi-IN', voiceURI: 'ms-madhur', localService: false },
    { name: 'Microsoft Swara Online (Natural) - Hindi (India)', lang: 'hi-IN', voiceURI: 'ms-swara', localService: false },
  ];

  assert.equal(pickBestVoice([], '', 'hi-IN'), null);
  assert.equal(pickBestVoice(voices, 'en-in-1', 'hi-IN')?.voiceURI, 'en-in-1');
  assert.equal(pickBestVoice(voices, 'missing-uri', 'hi-IN', 'jagu')?.voiceURI, 'ms-madhur');
  assert.equal(pickBestVoice(voices, 'missing-uri', 'hi-IN', 'poonam')?.voiceURI, 'ms-swara');
  assert.ok(
    scoreVoiceCandidate(voices[3], 'hi-IN') > scoreVoiceCandidate(voices[1], 'hi-IN'),
    'Natural Google Hindi voice should outrank robotic espeak Hindi voice'
  );
  assert.equal(pickBestVoice(voices.filter((v) => !v.lang.startsWith('hi')), '', 'hi-IN')?.voiceURI, 'en-in-1');
  assert.equal(pickBestVoice([voices[0]], '', 'hi-IN')?.voiceURI, 'us-default');
});

test('hasHindiVoice detects Hindi voice packs case-insensitively', () => {
  assert.equal(hasHindiVoice([{ name: 'US', lang: 'en-US', voiceURI: 'u' }]), false);
  assert.equal(hasHindiVoice([{ name: 'Hindi', lang: 'HI-in', voiceURI: 'h' }]), true);
});
