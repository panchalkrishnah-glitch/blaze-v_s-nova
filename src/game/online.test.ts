import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimUniqueEventId,
  createThrottleGate,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseNetMessage,
  PEER_ID_PREFIX,
  roomCodeToPeerId,
} from './online';

test('room code generation, normalization, validation, and peer ID mapping', () => {
  assert.equal(generateRoomCode(() => 0), '1000');
  assert.equal(generateRoomCode(() => 0.999999), '9999');
  assert.equal(isValidRoomCode('4821'), true);
  assert.equal(isValidRoomCode('482'), false);
  assert.equal(isValidRoomCode('abcd'), false);
  assert.equal(normalizeRoomCode('48-21a9'), '4821');
  assert.equal(roomCodeToPeerId('48-21'), `${PEER_ID_PREFIX}4821`);
});

test('createThrottleGate enforces minimum interval between aim packets', () => {
  const gate = createThrottleGate(70);
  assert.equal(gate(100), true);
  assert.equal(gate(130), false);
  assert.equal(gate(169), false);
  assert.equal(gate(170), true);
});

test('claimUniqueEventId prevents duplicate WebRTC shot execution', () => {
  const seen = new Set<number>();
  assert.equal(claimUniqueEventId(seen, 1, 3), true);
  assert.equal(claimUniqueEventId(seen, 1, 3), false);
  assert.equal(claimUniqueEventId(seen, 2, 3), true);
  assert.equal(claimUniqueEventId(seen, 3, 3), true);
  assert.equal(claimUniqueEventId(seen, 4, 3), true);
  assert.equal(seen.size, 3);
});

test('parseNetMessage accepts valid multiplayer packets and rejects malformed input', () => {
  const fire = parseNetMessage({
    type: 'fire',
    shotId: 7,
    shooter: 'jagu',
    x: 240,
    y: 616,
    targetX: 1620,
    targetY: 612,
    jaguHp: 85,
    poonamHp: 64,
    angleRad: 0.65,
    power: 0.8,
    kind: 'heavy',
    wind: -5,
  });
  assert.ok(fire && fire.type === 'fire' && fire.kind === 'heavy');
  assert.equal(fire.targetX, 1620);
  assert.equal(fire.targetY, 612);
  assert.equal(fire.jaguHp, 85);
  assert.equal(fire.poonamHp, 64);

  const fireWithBadOptional = parseNetMessage({
    type: 'fire',
    shotId: 8,
    shooter: 'poonam',
    x: 1560,
    y: 616,
    targetX: Number.NaN,
    angleRad: 0.5,
    power: 0.7,
    kind: 'normal',
    wind: 3,
  });
  assert.ok(fireWithBadOptional && fireWithBadOptional.type === 'fire');
  assert.equal(fireWithBadOptional.targetX, undefined);

  const sync = parseNetMessage({
    type: 'turn_sync',
    payload: {
      syncId: 2,
      round: 2,
      wind: -6,
      turnPhase: 'poonam_aim',
      jaguHp: 77,
      poonamHp: 65,
      jaguX: 190,
      jaguY: 614,
      poonamX: 1620,
      poonamY: 612,
      jaguStock: { triple: 2, heavy: 1, fire: 2, eagle: 2, heal: 2 },
      poonamStock: { triple: 2, heavy: 2, fire: 1, eagle: 2, heal: 2 },
      winner: null,
    },
  });
  assert.ok(sync && sync.type === 'turn_sync' && sync.payload.jaguX === 190);

  assert.equal(parseNetMessage(null), null);
  assert.equal(parseNetMessage({ type: 'unknown' }), null);
  assert.equal(parseNetMessage({ type: 'fire', shooter: 'ghost' }), null);
  assert.equal(parseNetMessage({ type: 'chat', sender: 'jagu', text: '   ', timestamp: 12 }), null);
});
