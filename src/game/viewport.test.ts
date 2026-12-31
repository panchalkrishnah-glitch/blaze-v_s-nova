import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCameraToArenaBounds,
  computeDynamicArenaCamera,
  computeFlightCamera,
} from './viewport';

test('computeDynamicArenaCamera implements closer aiming framing (title 1.0, aim zoom 0.92, flight zoom 1.0x, impact zoom 1.6x)', () => {
  const titleCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 1860,
    poonamX: 2740,
    kind: 'title',
  });
  assert.equal(titleCam.zoom, 1.0);

  const aimCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_jagu',
  });
  assert.equal(aimCam.zoom, 0.92);
  assert.ok(aimCam.y < 470, `Expected wider sky headroom during aim, got y=${aimCam.y}`);

  const poonamAimCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_poonam',
  });
  assert.equal(poonamAimCam.zoom, 0.92);
  // At 40m distance, Jagu aim camera frames Jagu on the left with generous headroom right; Poonam mirrors on the right
  assert.ok(aimCam.x > 300 && aimCam.x < 1500, `Expected Jagu aim camera framed left with headroom right, got ${aimCam.x}`);
  assert.ok(poonamAimCam.x < 4300 && poonamAimCam.x > 3100, `Expected Poonam aim camera framed right with headroom left, got ${poonamAimCam.x}`);

  // When knocked close together, camera gently biases around midpoint so both stay visible
  const closeJaguCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 1800,
    poonamX: 2500,
    kind: 'aim_jagu',
  });
  const closePoonamCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 1800,
    poonamX: 2500,
    kind: 'aim_poonam',
  });
  assert.ok(closeJaguCam.x < 2150);
  assert.ok(closePoonamCam.x > 2150);

  const flightCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'flight',
  });
  assert.equal(flightCam.zoom, 1.0);

  const impactCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'impact',
    focusX: 4100,
  });
  assert.equal(impactCam.zoom, 1.6);
  assert.equal(impactCam.x, 4100);
});

test('computeFlightCamera applies velocity look-ahead and zooms out on high arcs across 40m world', () => {
  const lowRight = computeFlightCamera({
    viewportW: 1280,
    viewportH: 720,
    arrowX: 2200,
    arrowY: 420,
    arrowVx: 600,
    arrowVy: 0,
    jaguX: 300,
    poonamX: 4300,
  });
  const lowLeft = computeFlightCamera({
    viewportW: 1280,
    viewportH: 720,
    arrowX: 2200,
    arrowY: 420,
    arrowVx: -600,
    arrowVy: 0,
    jaguX: 300,
    poonamX: 4300,
  });
  assert.equal(lowRight.zoom, 1.25);
  assert.ok(lowRight.x > 2200, 'Right-moving arrow should look ahead right');
  assert.ok(lowLeft.x < 2200, 'Left-moving arrow should look ahead left');

  const highArc = computeFlightCamera({
    viewportW: 1280,
    viewportH: 720,
    arrowX: 2300,
    arrowY: -180,
    arrowVx: 450,
    arrowVy: -50,
    jaguX: 300,
    poonamX: 4300,
  });
  assert.ok(highArc.zoom < 1.25, `Expected high arc zoom adjustment, got ${highArc.zoom}`);
});

test('clampCameraToArenaBounds prevents revealing empty space outside rendered 4600px world edges', () => {
  const farLeft = clampCameraToArenaBounds({
    x: -5000,
    y: -1000,
    zoom: 1.0,
    viewportW: 1280,
    viewportH: 720,
  });
  const farRight = clampCameraToArenaBounds({
    x: 12000,
    y: 4000,
    zoom: 1.0,
    viewportW: 1280,
    viewportH: 720,
  });
  assert.ok(farLeft.x > -860);
  assert.ok(farRight.x < 5460);
  assert.ok(farLeft.y >= 60);
  assert.ok(farRight.y <= 660);
});

test('computeDynamicArenaCamera smoothly zooms out and lifts sky headroom when aiming high or far', () => {
  const resting = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_jagu',
    aimAngle: 0.35,
    aimPower: 0.35,
    isAiming: false,
  });
  const aimingHighFar = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_jagu',
    aimAngle: 1.15,
    aimPower: 0.95,
    isAiming: true,
  });
  assert.ok(aimingHighFar.zoom < resting.zoom, `Expected zoom-out when aiming high/far, got ${aimingHighFar.zoom} vs ${resting.zoom}`);
  assert.ok(aimingHighFar.y < resting.y, `Expected higher sky headroom when aiming high, got ${aimingHighFar.y} vs ${resting.y}`);
  assert.ok(aimingHighFar.x > resting.x, `Expected slight downrange pan when aiming far, got ${aimingHighFar.x} vs ${resting.x}`);

  const poonamHighFar = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_poonam',
    aimAngle: 1.15,
    aimPower: 0.95,
    isAiming: true,
  });
  const poonamResting = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 300,
    poonamX: 4300,
    kind: 'aim_poonam',
  });
  assert.ok(poonamHighFar.zoom < poonamResting.zoom);
  assert.ok(poonamHighFar.x < poonamResting.x, 'Expected Poonam far aim to pan slightly left toward target');
});

test('computeDynamicArenaCamera frames both players comfortably at 1800px-2600px spacing', () => {
  const cam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 1100,
    poonamX: 3500, // 2400px apart
    kind: 'aim_jagu',
  });
  assert.ok(cam.zoom < 0.72 && cam.zoom >= 0.30, `Expected zoomed-out dual view, got zoom=${cam.zoom}`);
  const scale = Math.min(1280 / 1380, 720 / 760) * cam.zoom;
  const halfVisibleW = 640 / scale;
  assert.ok(1100 >= cam.x - halfVisibleW, 'Jagu should remain visible in frame');
  assert.ok(3500 <= cam.x + halfVisibleW, 'Poonam should remain visible in frame');

  const wideCam = computeDynamicArenaCamera({
    viewportW: 1280,
    viewportH: 720,
    jaguX: 500,
    poonamX: 4100, // 3600px apart
    kind: 'aim_jagu',
  });
  assert.ok(wideCam.zoom >= 0.30 && wideCam.zoom < 0.50, `Expected wide dual zoom at 3600px, got ${wideCam.zoom}`);
  const wideScale = Math.min(1280 / 1380, 720 / 760) * wideCam.zoom;
  const wideHalfW = 640 / wideScale;
  assert.ok(500 >= wideCam.x - wideHalfW, 'Jagu should remain visible at 3600px');
  assert.ok(4100 <= wideCam.x + wideHalfW, 'Poonam should remain visible at 3600px');
});
