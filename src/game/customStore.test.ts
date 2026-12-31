import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyWeaponDamageMultiplier,
  applyWeaponKnockbackMultiplier,
  buildUnifiedRoster,
  buildWeaponOptions,
  clampWeaponMultiplier,
  DEFAULT_P1_CHAR_ID,
  DEFAULT_P2_CHAR_ID,
  DEFAULT_WEAPON_ID,
  getSpriteNativeFacing,
  isValidImageFile,
  parseStoredSelection,
  resolveSelection,
  sanitizeCustomName,
  shouldFlipFighterSprite,
  swapLoadoutSides,
} from './customStore';

describe('customStore helpers', () => {
  it('sanitizes names and falls back when blank', () => {
    assert.equal(sanitizeCustomName('  Super   Hero  ', 'Archer'), 'Super Hero');
    assert.equal(sanitizeCustomName('   ', 'Archer'), 'Archer');
    assert.equal(sanitizeCustomName('A'.repeat(40), 'Archer', 12).length, 12);
  });

  it('clamps weapon multipliers safely within bounds', () => {
    assert.equal(clampWeaponMultiplier(1.54), 1.5);
    assert.equal(clampWeaponMultiplier(0.05), 0.4);
    assert.equal(clampWeaponMultiplier(99), 3.0);
    assert.equal(clampWeaponMultiplier(Number.NaN), 1);
  });

  it('applies damage and knockback multipliers accurately', () => {
    assert.equal(applyWeaponDamageMultiplier(20, 1.5), 30);
    assert.equal(applyWeaponDamageMultiplier(10, 0.5), 5);
    assert.equal(applyWeaponDamageMultiplier(1, 0.4), 1);

    const kb = applyWeaponKnockbackMultiplier(400, -300, 1.6);
    assert.equal(kb.vx, 640);
    assert.ok(kb.vy < -300);
  });

  it('validates supported image files', () => {
    assert.equal(isValidImageFile('hero.png', 'image/png'), true);
    assert.equal(isValidImageFile('axe.webp', 'image/webp'), true);
    assert.equal(isValidImageFile('spear.PNG', ''), true);
    assert.equal(isValidImageFile('song.mp3', 'audio/mpeg'), false);
    assert.equal(isValidImageFile('notes.txt', 'text/plain'), false);
  });

  it('resolves selection safely when custom IDs are deleted', () => {
    const valid = resolveSelection(
      { p1CharacterId: 'char_1', p2CharacterId: 'char_missing', weaponId: 'wpn_gone' },
      ['char_1'],
      ['wpn_1']
    );
    assert.equal(valid.p1CharacterId, 'char_1');
    assert.equal(valid.p2CharacterId, DEFAULT_P2_CHAR_ID);
    assert.equal(valid.weaponId, DEFAULT_WEAPON_ID);
  });

  it('parses corrupted or empty stored selection safely', () => {
    const empty = parseStoredSelection(null);
    assert.equal(empty.p1CharacterId, DEFAULT_P1_CHAR_ID);
    const bad = parseStoredSelection('{invalid json');
    assert.equal(bad.weaponId, DEFAULT_WEAPON_ID);
  });

  it('builds unified roster and weapon lists preserving defaults first', () => {
    const fakeBlob = new Blob(['x'], { type: 'image/png' });
    const roster = buildUnifiedRoster(
      [{ id: 'char_a', name: 'Aarav', mimeType: 'image/png', size: 1, accent: '#10B981', createdAt: 1, blob: fakeBlob }],
      { char_a: 'blob:char_a' }
    );
    assert.equal(roster.length, 3);
    assert.equal(roster[0].id, 'jagu');
    assert.equal(roster[1].id, 'poonam');
    assert.equal(roster[2].id, 'char_a');
    assert.equal(roster[2].isCustom, true);
    assert.equal(roster[2].avatarUrl, 'blob:char_a');

    const weapons = buildWeaponOptions(
      [{ id: 'wpn_a', name: 'Trident', mimeType: 'image/png', size: 1, damageMultiplier: 1.4, knockbackMultiplier: 1.8, createdAt: 1, blob: fakeBlob }],
      { wpn_a: 'blob:wpn_a' }
    );
    assert.equal(weapons.length, 2);
    assert.equal(weapons[0].id, DEFAULT_WEAPON_ID);
    assert.equal(weapons[1].name, 'Trident');
    assert.equal(weapons[1].damageMultiplier, 1.4);
  });

  it('swaps P1 and P2 sides while preserving the active weapon', () => {
    const swapped = swapLoadoutSides({
      p1CharacterId: 'jagu',
      p2CharacterId: 'char_custom',
      weaponId: 'wpn_fire',
    });
    assert.deepEqual(swapped, {
      p1CharacterId: 'char_custom',
      p2CharacterId: 'jagu',
      weaponId: 'wpn_fire',
    });
  });

  it('computes native facing and flip flags so P1 faces right and P2 faces left', () => {
    // Default Jagu natively faces RIGHT (+1)
    assert.equal(getSpriteNativeFacing('jagu', false), 1);
    assert.equal(shouldFlipFighterSprite('jagu', false, 1), false);
    assert.equal(shouldFlipFighterSprite('jagu', false, -1), true);

    // Default Poonam natively faces LEFT (-1), keeping CANADA cap unmirrored on P2
    assert.equal(getSpriteNativeFacing('poonam', false), -1);
    assert.equal(shouldFlipFighterSprite('poonam', false, -1), false);
    assert.equal(shouldFlipFighterSprite('poonam', false, 1), true);

    // Custom uploaded sprites assume RIGHT (+1) native facing
    assert.equal(getSpriteNativeFacing('char_abc', true), 1);
    assert.equal(shouldFlipFighterSprite('char_abc', true, 1), false);
    assert.equal(shouldFlipFighterSprite('char_abc', true, -1), true);
  });
});
