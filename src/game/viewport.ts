import { WORLD_WIDTH } from './physics';

export type ViewportLayout = 'portrait' | 'landscape-compact' | 'desktop';

export type CameraFrameKind =
  | 'title'
  | 'aim_jagu'
  | 'aim_poonam'
  | 'flight'
  | 'impact'
  | 'ko'
  | 'switch_jagu'
  | 'switch_poonam';

// Rendered world bounds matching terrain & parallax art (-900 .. WORLD_WIDTH + 900 horizontally, tall earth body below)
const RENDERED_WORLD_MIN_X = -860;
const RENDERED_WORLD_MAX_X = WORLD_WIDTH + 860;
const RENDERED_WORLD_MIN_Y = 60;
const RENDERED_WORLD_MAX_Y = 660;

export function classifyViewportLayout(width: number, height: number): ViewportLayout {
  if (height <= 500 && width > height) {
    return 'landscape-compact';
  }
  if (width < 760) {
    return 'portrait';
  }
  return 'desktop';
}

export function computeMobileMaxDragPx(width: number, height: number): number {
  const shortest = Math.min(width, height);
  if (shortest < 460) {
    return Math.round(Math.max(120, Math.min(165, shortest * 0.36)));
  }
  if (width < 760) {
    return Math.round(Math.max(145, Math.min(185, width * 0.34)));
  }
  return 185;
}

export function computeWorldScale(viewportW: number, viewportH: number, zoom: number): number {
  const baseScale = Math.min(viewportW / 1380, viewportH / 760);
  return Math.max(0.18, baseScale * zoom);
}

/**
 * Clamps camera world coordinates using the exact renderer scale and pivot
 * (viewportW * 0.5, viewportH * 0.54) so no empty space outside terrain/sky edges ever shows.
 */
export function clampCameraToArenaBounds(params: {
  x: number;
  y: number;
  zoom: number;
  viewportW: number;
  viewportH: number;
}): { x: number; y: number; zoom: number } {
  const { viewportW, viewportH, zoom } = params;
  const safeZoom = Math.max(0.30, Math.min(2.0, zoom));
  const scale = computeWorldScale(viewportW, viewportH, safeZoom);
  const halfViewW = (viewportW * 0.5) / scale;

  const minX = RENDERED_WORLD_MIN_X + halfViewW;
  const maxX = RENDERED_WORLD_MAX_X - halfViewW;
  const clampedX =
    minX > maxX
      ? (RENDERED_WORLD_MIN_X + RENDERED_WORLD_MAX_X) * 0.5
      : Math.max(minX, Math.min(maxX, params.x));

  const clampedY = Math.max(RENDERED_WORLD_MIN_Y, Math.min(RENDERED_WORLD_MAX_Y, params.y));
  return { x: clampedX, y: clampedY, zoom: safeZoom };
}

export function getResponsiveCameraFraming(
  _width: number,
  _height: number,
  kind: CameraFrameKind
): { zoom: number; yOffset: number } {
  switch (kind) {
    case 'title':
      return { zoom: 1.0, yOffset: 0 };
    case 'aim_jagu':
    case 'aim_poonam':
    case 'switch_jagu':
    case 'switch_poonam':
      return { zoom: 0.92, yOffset: -16 };
    case 'flight':
      return { zoom: 1.0, yOffset: 0 };
    case 'impact':
    case 'ko':
      return { zoom: 1.6, yOffset: 10 };
  }
}

/**
 * Computes smooth dynamic camera framing per game state:
 * - aim_jagu / aim_poonam / switch_*: frames the active shooter clearly with extra horizontal headroom toward the target direction.
 * - flight: baseline centered tracking (use computeFlightCamera for velocity look-ahead & high-arc zoom-out).
 * - impact / ko: zooms smoothly onto target/impact point to emphasize hit, headshot, or knockback.
 */
export function computeDynamicArenaCamera(params: {
  viewportW: number;
  viewportH: number;
  jaguX: number;
  poonamX: number;
  kind: CameraFrameKind;
  focusX?: number;
  focusY?: number;
  impactZoomOverride?: number;
  aimAngle?: number;
  aimPower?: number;
  isAiming?: boolean;
}): { x: number; y: number; zoom: number } {
  const {
    viewportW,
    viewportH,
    jaguX,
    poonamX,
    kind,
    focusX,
    focusY,
    impactZoomOverride,
    aimAngle,
    aimPower,
    isAiming,
  } = params;
  const frame = getResponsiveCameraFraming(viewportW, viewportH, kind);

  const midX = (jaguX + poonamX) * 0.5;
  let targetX = midX;
  let targetY = (kind === 'title' ? 430 : 470) + frame.yOffset;
  let zoom = impactZoomOverride ?? frame.zoom;

  const isAimState = kind === 'aim_jagu' || kind === 'aim_poonam';
  let aimPowerT = 0;
  let aimHighT = 0;
  if (isAimState && isAiming) {
    aimPowerT = Math.max(0, Math.min(1, ((aimPower ?? 0.5) - 0.35) / 0.65));
    aimHighT = Math.max(0, Math.min(1, ((aimAngle ?? 0.35) - 0.45) / 0.85));
    const zoomOut = Math.min(0.16, aimPowerT * 0.1 + aimHighT * 0.085);
    zoom = Math.max(0.74, zoom - zoomOut);
    targetY -= aimHighT * 48 + aimPowerT * 12;
  }

  const dist = Math.abs(poonamX - jaguX);
  const bothPlayerView = isAimState && dist <= 3850;
  if (bothPlayerView) {
    // Tighter framing so BOTH fighters and the central obstacle appear much larger and crisper
    const desiredWorldSpan = dist + Math.max(260, dist * 0.1);
    const baseScale = Math.min(viewportW / 1380, viewportH / 760);
    const fitZoom = viewportW / (desiredWorldSpan * baseScale);
    const aimZoomOut = isAiming ? Math.min(0.05, aimPowerT * 0.025 + aimHighT * 0.025) : 0;
    zoom = Math.max(0.34, Math.min(1.12, fitZoom - aimZoomOut));
    targetY = 472 + frame.yOffset - aimHighT * 42 - aimPowerT * 10;
  }

  const scale = computeWorldScale(viewportW, viewportH, zoom);
  const visibleW = viewportW / scale;
  const shooterPad = Math.max(210, Math.min(340, visibleW * 0.17));
  const aimLeadShift = isAimState && isAiming ? visibleW * 0.085 * aimPowerT : 0;

  if (kind === 'aim_jagu' || kind === 'switch_jagu') {
    if (bothPlayerView || dist < visibleW * 0.72) {
      targetX = midX - Math.min(50, dist * 0.03) + aimLeadShift * 0.28;
    } else {
      targetX = jaguX + visibleW * 0.5 - shooterPad + aimLeadShift;
    }
  } else if (kind === 'aim_poonam' || kind === 'switch_poonam') {
    if (bothPlayerView || dist < visibleW * 0.72) {
      targetX = midX + Math.min(50, dist * 0.03) - aimLeadShift * 0.28;
    } else {
      targetX = poonamX - visibleW * 0.5 + shooterPad - aimLeadShift;
    }
  } else if ((kind === 'impact' || kind === 'ko') && focusX !== undefined) {
    targetX = focusX;
    if (focusY !== undefined) {
      targetY = Math.max(320, Math.min(540, focusY - 24));
    }
  }

  return clampCameraToArenaBounds({
    x: targetX,
    y: targetY,
    zoom,
    viewportW,
    viewportH,
  });
}

/**
 * Dynamic projectile camera for ProjectileInFlight:
 * - Follows projectile in real time across the map with smooth velocity look-ahead
 * - Zooms out slightly on high arcs (arrowY < 320) so ground/target context stays clear
 * - Clamps cleanly inside rendered arena bounds
 */
export function computeFlightCamera(params: {
  viewportW: number;
  viewportH: number;
  arrowX: number;
  arrowY: number;
  arrowVx: number;
  arrowVy: number;
  jaguX: number;
  poonamX: number;
}): { x: number; y: number; zoom: number } {
  const { viewportW, viewportH, arrowX, arrowY, arrowVx, arrowVy, jaguX, poonamX } = params;

  const lookAheadX = Math.max(-180, Math.min(180, arrowVx * 0.18));
  const lookAheadY = Math.max(-80, Math.min(80, arrowVy * 0.08));

  // Follow and track the flying arrow; smoothly zoom out on high arcs for panoramic clarity
  const highArcT = Math.max(0, Math.min(1, (320 - arrowY) / 460));
  const zoom = 1.25 - highArcT * 0.21; // 1.25 -> 1.04 at apex

  const minTrackX = Math.min(300, jaguX - 60);
  const maxTrackX = Math.max(WORLD_WIDTH - 300, poonamX + 60);
  const targetX = Math.max(minTrackX, Math.min(maxTrackX, arrowX + lookAheadX));
  const targetY = Math.max(170, Math.min(520, arrowY + lookAheadY));

  return clampCameraToArenaBounds({
    x: targetX,
    y: targetY,
    zoom,
    viewportW,
    viewportH,
  });
}
