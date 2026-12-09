import test from 'node:test';
import assert from 'node:assert/strict';
import { pickOfflineEnglishVoice, canSpeakSafely } from '../src/audio.js';

test('pickOfflineEnglishVoice strictly prefers local en-US voices when offline and avoids hanging cloud voices', () => {
  const voices = [
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Microsoft Pattara', lang: 'th-TH', localService: true },
    { name: 'Microsoft Zira Desktop', lang: 'en-US', localService: true },
  ];
  assert.equal(pickOfflineEnglishVoice(voices, false)?.name, 'Microsoft Zira Desktop');

  // Handles underscore locale tags (en_US)
  const underscore = [{ name: 'Local Underscore', lang: 'en_US', localService: true }];
  assert.equal(pickOfflineEnglishVoice(underscore, false)?.name, 'Local Underscore');

  // Offline fallback to any local English voice when no local en-US exists
  const ukOnly = [
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Microsoft Hazel', lang: 'en-GB', localService: true },
  ];
  assert.equal(pickOfflineEnglishVoice(ukOnly, false)?.name, 'Microsoft Hazel');

  // Offline with only cloud/Thai voices returns null cleanly (never selects cloud or Thai voice)
  const cloudAndThaiOnly = [
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Microsoft Pattara', lang: 'th-TH', localService: true },
  ];
  assert.equal(pickOfflineEnglishVoice(cloudAndThaiOnly, false), null);

  // Cold-start offline empty voices list must NOT allow speaking (prevents Chrome cloud-voice hang)
  assert.equal(canSpeakSafely([], false), false);
  assert.equal(canSpeakSafely(voices, false), true);
  assert.equal(canSpeakSafely([], true), true);

  // Online still prefers local en-US first, then cloud en-US
  assert.equal(pickOfflineEnglishVoice(voices, true)?.name, 'Microsoft Zira Desktop');
  assert.equal(pickOfflineEnglishVoice(cloudAndThaiOnly, true)?.name, 'Google US English');
});
