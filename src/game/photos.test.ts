import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPhotoConfig,
  computePhotoDrawRect,
  createDefaultCharacterPhotos,
  DEFAULT_JAGU_PHOTO_URL,
  DEFAULT_POONAM_PHOTO_URL,
  isSupportedImageMime,
  isValidPhotoDataUrl,
  parseStoredPhotos,
  serializePhotos,
} from './photos';

const SAMPLE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('isValidPhotoDataUrl accepts safe image data URLs and bundled assets, rejects invalid strings', () => {
  assert.equal(isValidPhotoDataUrl(SAMPLE_PNG), true);
  assert.equal(isValidPhotoDataUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isValidPhotoDataUrl(DEFAULT_JAGU_PHOTO_URL), true);
  assert.equal(isValidPhotoDataUrl(DEFAULT_POONAM_PHOTO_URL), true);
  assert.equal(isValidPhotoDataUrl('/src/assets/images/evil/../secret.png'), false);
  assert.equal(isValidPhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidPhotoDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidPhotoDataUrl('https://example.com/photo.png'), false);
  assert.equal(isValidPhotoDataUrl(''), false);
});

test('clampPhotoConfig clamps zoom and pan offsets safely', () => {
  const cfg = clampPhotoConfig({
    dataUrl: SAMPLE_PNG,
    zoom: 99,
    offsetX: -5,
    offsetY: 2.5,
    flipX: true,
  });
  assert.ok(cfg);
  assert.equal(cfg.zoom, 2.8);
  assert.equal(cfg.offsetX, -0.5);
  assert.equal(cfg.offsetY, 0.5);
  assert.equal(cfg.flipX, true);
  assert.equal(clampPhotoConfig({ dataUrl: 'invalid' }), null);
});

test('parseStoredPhotos returns default transparent PNG sprites and preserves explicit custom uploads', () => {
  const defaults = createDefaultCharacterPhotos();
  assert.equal(defaults.jagu?.dataUrl, DEFAULT_JAGU_PHOTO_URL);
  assert.equal(defaults.poonam?.dataUrl, DEFAULT_POONAM_PHOTO_URL);
  assert.deepEqual(parseStoredPhotos(null), defaults);
  assert.deepEqual(parseStoredPhotos('{bad json'), defaults);

  const cleared = parseStoredPhotos(serializePhotos({ jagu: null, poonam: null }));
  assert.deepEqual(cleared, { jagu: null, poonam: null });

  const json = serializePhotos({
    jagu: { dataUrl: SAMPLE_PNG, zoom: 1.4, offsetX: 0.1, offsetY: -0.08, flipX: false },
    poonam: null,
  });
  const parsed = parseStoredPhotos(json);
  assert.ok(parsed.jagu);
  assert.equal(parsed.jagu.zoom, 1.4);
  assert.equal(parsed.jagu.offsetX, 0.1);
  assert.equal(parsed.jagu.offsetY, -0.08);
  assert.equal(parsed.poonam, null);

  const migratedLegacy = parseStoredPhotos(
    JSON.stringify({
      jagu: { dataUrl: '/assets/aistudio/jagu_left_d8171b6c.png', zoom: 1, offsetX: 0, offsetY: 0, flipX: false },
      poonam: { dataUrl: '/assets/aistudio/poonam_right_3fb24481.png', zoom: 1, offsetX: 0, offsetY: 0, flipX: false },
    })
  );
  assert.deepEqual(migratedLegacy, defaults);

  const migratedUnversioned = parseStoredPhotos(
    JSON.stringify({
      jagu: { dataUrl: '/assets/aistudio/jagu.png', zoom: 1, offsetX: 0, offsetY: 0, flipX: false },
      poonam: { dataUrl: '/assets/aistudio/poonam.png', zoom: 1, offsetX: 0, offsetY: 0, flipX: false },
    })
  );
  assert.deepEqual(migratedUnversioned, defaults);
});

test('computePhotoDrawRect cover-fits landscape and portrait photos around center', () => {
  const wide = computePhotoDrawRect(800, 400, 30, 30, { zoom: 1, offsetX: 0, offsetY: 0 });
  assert.equal(Math.round(wide.h), 60);
  assert.equal(Math.round(wide.w), 120);
  assert.equal(Math.round(wide.x), -60);
  assert.equal(Math.round(wide.y), -30);

  const zoomed = computePhotoDrawRect(400, 400, 30, 30, { zoom: 1.5, offsetX: 0.1, offsetY: -0.1 });
  assert.equal(Math.round(zoomed.w), 90);
  assert.equal(Math.round(zoomed.h), 90);
  assert.equal(Math.round(zoomed.x), -45 + 6);
  assert.equal(Math.round(zoomed.y), -45 - 6);
});

test('isSupportedImageMime only allows raster photo formats', () => {
  assert.equal(isSupportedImageMime('image/png'), true);
  assert.equal(isSupportedImageMime('image/jpeg'), true);
  assert.equal(isSupportedImageMime('image/webp'), true);
  assert.equal(isSupportedImageMime('image/svg+xml'), false);
  assert.equal(isSupportedImageMime('application/pdf'), false);
});
