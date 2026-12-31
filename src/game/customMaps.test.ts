import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addCustomMap, deleteCustomMap, loadCustomMaps, saveCustomMaps } from './customMaps';

describe('customMaps store', () => {
  it('saves, loads, and deletes custom maps correctly', () => {
    saveCustomMaps([]);
    assert.equal(loadCustomMaps().length, 0);

    const created = addCustomMap({
      name: 'Neon Ridge',
      shortDesc: 'Steep sci-fi hills',
      baseArena: 'neon_volcano',
      hillMultiplier: 1.5,
    });

    assert.ok(created.id.startsWith('custom_'));
    assert.equal(created.name, 'Neon Ridge');

    const loaded = loadCustomMaps();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, created.id);

    const remaining = deleteCustomMap(created.id);
    assert.equal(remaining.length, 0);
    assert.equal(loadCustomMaps().length, 0);
  });
});
