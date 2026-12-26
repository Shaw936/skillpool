import {
  GAME_CONFIG,
  TOTAL_CANVAS_HEIGHT,
  TOTAL_CANVAS_WIDTH,
} from '../config/gameConfig';
import type { AimState, Vec2 } from '../types/game';

export interface InputCallbacks {
  getCueBallPosition: () => Vec2 | null;
  canShoot: () => boolean;
  isBallInHand: () => boolean;
  onBallInHandHover: (pos: Vec2) => void;
  onBallInHandPlace: (pos: Vec2) => void;
  /** Optional intercept for table taps (e.g. Esdeath selecting/switching a pocket to seal). Return true to consume. */
  onTableTap?: (pos: Vec2) => boolean;
  /** Celeste conveyor placement mode: hover previews, click/tap confirms, right-click cancels */
  isPlacingConveyor?: () => boolean;
  onConveyorHover?: (pos: Vec2) => void;
  onConveyorConfirm?: (pos: Vec2) => void;
  onConveyorCancel?: () => void;
  onConveyorRotate?: (deltaRad: number) => void;
  onAimChange: (aim: AimState) => void;
  onShoot: (angleRad: number, normalizedPower: number) => void;
  /** A short single-finger touch tap that did not start aiming, charging, or a skill action. */
  onSurfaceTap?: () => void;
}

const TOUCH_TAP_MAX_DISTANCE = 10;
const TOUCH_TAP_MAX_DURATION_MS = 450;

/**
 * Decoupled Canvas pointer & keyboard input controller for aiming,
 * pull-back power charging, precision aiming (Shift), and shot cancellation.
 */
export class BilliardsInputController {
  private canvas: HTMLCanvasElement;
  private callbacks: InputCallbacks;

  private aim: AimState = {
    angle: 0,
    isCharging: false,
    power: 0,
    pullDistance: 0,
    isPrecisionMode: false,
  };

  private dragStart: Vec2 | null = null;
  private lockedAngle = 0;
  private lastPointerAngle: number | null = null;
  private lastTouchClient: Vec2 | null = null;
  private activePointerId: number | null = null;
  private isTouchAiming = false;
  private isTouchBihDragging = false;
  private isSpaceCharging = false;
  private touchSeparatedMode = false;
  private sensitivity = 1.0;
  private isTouchBeltDragging = false;
  private lastPointerTable: Vec2 | null = null;
  private tapCandidate: {
    pointerId: number;
    clientX: number;
    clientY: number;
    startedAt: number;
  } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: InputCallbacks,
    initialSensitivity = 1.0,
    initialTouchSeparatedMode = false
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.sensitivity = Math.max(0.4, Math.min(2.0, initialSensitivity));
    this.touchSeparatedMode = initialTouchSeparatedMode;
    this.attach();
  }

  public setSensitivity(value: number): void {
    this.sensitivity = Math.max(0.4, Math.min(2.0, value));
  }

  public setTouchSeparatedMode(enabled: boolean): void {
    this.touchSeparatedMode = enabled;
  }

  public togglePrecisionMode(): void {
    this.aim.isPrecisionMode = !this.aim.isPrecisionMode;
    this.callbacks.onAimChange(this.getAimState());
  }

  /**
   * External vertical Power Slider API for mobile touch-separated shooting.
   * Updates charge power & cue pull-back without altering the locked aim angle.
   */
  public setExternalPower(normalizedPower: number, isCharging: boolean): void {
    if (!this.callbacks.canShoot()) {
      this.resetCharge();
      return;
    }
    const clamped = Math.max(0, Math.min(1, normalizedPower));
    if (isCharging && !this.aim.isCharging) {
      this.lockedAngle = this.aim.angle;
    }
    this.aim.isCharging = isCharging;
    this.aim.power = clamped;
    this.aim.pullDistance = clamped * GAME_CONFIG.physics.maxPullDistance;
    this.callbacks.onAimChange(this.getAimState());
  }

  /**
   * Releases the external Power Slider: fires if above minReleasePower, else cancels cleanly.
   */
  public releaseExternalPower(): void {
    if (!this.aim.isCharging) return;
    const power = this.aim.power;
    const angle = this.aim.angle;
    this.resetCharge();
    if (power >= GAME_CONFIG.physics.minReleasePower && this.callbacks.canShoot()) {
      this.callbacks.onShoot(angle, power);
    }
  }

  public getAimState(): AimState {
    return { ...this.aim };
  }

  /** Last table-space pointer position, used to start a skill placement under the cursor. */
  public getLastTablePoint(): Vec2 | null {
    return this.lastPointerTable ? { ...this.lastPointerTable } : null;
  }

  /**
   * Called once per animation frame to smoothly advance Spacebar hold-to-charge.
   * Charges smoothly at `spaceChargeRate * sensitivity` and holds steady at 100% when full.
   */
  public update(dt: number): void {
    if (!this.isSpaceCharging) return;
    if (!this.callbacks.canShoot()) {
      this.resetCharge();
      return;
    }

    if (this.aim.power < 1) {
      const rate = GAME_CONFIG.physics.spaceChargeRate * this.sensitivity;
      const nextPower = Math.min(1, this.aim.power + rate * dt);
      this.aim.power = nextPower;
      this.aim.pullDistance = nextPower * GAME_CONFIG.physics.maxPullDistance;
      this.callbacks.onAimChange(this.getAimState());
    }
  }

  public resetCharge(): void {
    if (
      !this.aim.isCharging &&
      this.aim.power === 0 &&
      !this.isSpaceCharging &&
      !this.isTouchAiming &&
      !this.isTouchBihDragging &&
      !this.isTouchBeltDragging &&
      this.tapCandidate === null
    ) {
      return;
    }
    this.aim.isCharging = false;
    this.aim.power = 0;
    this.aim.pullDistance = 0;
    this.dragStart = null;
    this.activePointerId = null;
    this.isTouchAiming = false;
    this.isTouchBihDragging = false;
    this.isTouchBeltDragging = false;
    this.lastTouchClient = null;
    this.isSpaceCharging = false;
    this.tapCandidate = null;
    this.callbacks.onAimChange(this.getAimState());
  }

  public destroy(): void {
    window.removeEventListener('pointerdown', this.handleWindowPointerDown, true);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  private attach(): void {
    window.addEventListener('pointerdown', this.handleWindowPointerDown, true);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  /**
   * Converts browser client coordinates into playing-surface logical coordinates
   * where (0, 0) is top-left inner cushion corner.
   */
  private clientToTable(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = TOTAL_CANVAS_WIDTH / rect.width;
    const scaleY = TOTAL_CANVAS_HEIGHT / rect.height;
    const canvasX = (clientX - rect.left) * scaleX;
    const canvasY = (clientY - rect.top) * scaleY;
    const rail = GAME_CONFIG.table.railWidth;
    return {
      x: canvasX - rail,
      y: canvasY - rail,
    };
  }

  private handleContextMenu = (e: MouseEvent): void => {
    // Right-click cancels an in-progress charge or conveyor placement cleanly
    e.preventDefault();
    if (this.callbacks.isPlacingConveyor?.()) {
      this.callbacks.onConveyorCancel?.();
      return;
    }
    if (this.aim.isCharging) {
      this.resetCharge();
    }
  };

  private handleWindowPointerDown = (e: PointerEvent): void => {
    // A second finger anywhere (e.g. on the power slider or a button) cancels a pending tap.
    if (this.tapCandidate && e.pointerId !== this.tapCandidate.pointerId) {
      this.tapCandidate = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.callbacks.isPlacingConveyor?.()) return;
    e.preventDefault();
    if (e.deltaY === 0) return;
    const step =
      ((GAME_CONFIG.skills.celeste.rotateStepDeg * Math.PI) / 180) *
      (e.shiftKey ? 0.34 : 1);
    this.callbacks.onConveyorRotate?.(Math.sign(e.deltaY) * step);
  };

  private beginTapCandidate(e: PointerEvent): void {
    this.activePointerId = e.pointerId;
    this.tapCandidate = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      startedAt: performance.now(),
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button === 2) {
      if (this.callbacks.isPlacingConveyor?.()) {
        e.preventDefault();
        this.callbacks.onConveyorCancel?.();
        return;
      }
      if (this.aim.isCharging) {
        e.preventDefault();
        this.resetCharge();
      }
      return;
    }
    if (e.button !== 0) return;

    // Ignore secondary fingers while an active pointer gesture is already in progress
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) {
      this.tapCandidate = null;
      return;
    }
    this.tapCandidate = null;

    const pt = this.clientToTable(e.clientX, e.clientY);
    this.lastPointerTable = pt;
    if (this.callbacks.isPlacingConveyor?.()) {
      const isTouchGesture = e.pointerType === 'touch' || this.touchSeparatedMode;
      if (isTouchGesture) {
        this.activePointerId = e.pointerId;
        this.isTouchBeltDragging = true;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events without pointer capture support
        }
        this.callbacks.onConveyorHover?.(pt);
      } else {
        this.callbacks.onConveyorHover?.(pt);
        this.callbacks.onConveyorConfirm?.(pt);
      }
      return;
    }
    if (this.callbacks.onTableTap?.(pt)) {
      return;
    }
    const isTouchGesture = e.pointerType === 'touch' || this.touchSeparatedMode;

    if (this.callbacks.isBallInHand()) {
      if (isTouchGesture) {
        // Touch Ball-in-Hand: drag to preview green/red placement ring, release to place!
        this.activePointerId = e.pointerId;
        this.isTouchBihDragging = true;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        this.callbacks.onBallInHandHover(pt);
        return;
      }
      this.callbacks.onBallInHandPlace(pt);
      return;
    }

    if (!this.callbacks.canShoot()) {
      if (isTouchGesture) this.beginTapCandidate(e);
      return;
    }

    const cuePos = this.callbacks.getCueBallPosition();
    if (!cuePos) {
      if (isTouchGesture) this.beginTapCandidate(e);
      return;
    }

    // Mobile / Touch-Separated Mode: dragging anywhere on the table rotates aim smoothly;
    // releasing locks the aim angle without firing (power is controlled by the side Power Slider).
    if (isTouchGesture) {
      this.beginTapCandidate(e);
      this.isTouchAiming = true;
      this.lastTouchClient = { x: e.clientX, y: e.clientY };
      const dx = pt.x - cuePos.x;
      const dy = pt.y - cuePos.y;
      this.lastPointerAngle = Math.hypot(dx, dy) > 8 ? Math.atan2(dy, dx) : null;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      return;
    }

    // Desktop Mouse Mode: click & pull back to charge and shoot
    const dx = pt.x - cuePos.x;
    const dy = pt.y - cuePos.y;
    if (!this.aim.isPrecisionMode && Math.hypot(dx, dy) > 8) {
      this.aim.angle = Math.atan2(dy, dx);
    }

    this.lockedAngle = this.aim.angle;
    this.dragStart = pt;
    this.activePointerId = e.pointerId;
    this.aim.isCharging = true;
    this.aim.power = 0;
    this.aim.pullDistance = 0;

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture support
    }

    this.callbacks.onAimChange(this.getAimState());
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.tapCandidate && this.tapCandidate.pointerId === e.pointerId) {
      const moved = Math.hypot(
        e.clientX - this.tapCandidate.clientX,
        e.clientY - this.tapCandidate.clientY
      );
      if (moved > TOUCH_TAP_MAX_DISTANCE) {
        this.tapCandidate = null;
      }
    }

    // Strictly ignore unrelated pointers during an active touch/drag gesture
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) {
      return;
    }

    const pt = this.clientToTable(e.clientX, e.clientY);
    this.lastPointerTable = pt;
    if (this.callbacks.isPlacingConveyor?.()) {
      if (e.pointerType !== 'touch' || this.isTouchBeltDragging) {
        this.callbacks.onConveyorHover?.(pt);
      }
      return;
    }

    if (this.callbacks.isBallInHand()) {
      if (this.isTouchBihDragging || e.pointerType !== 'touch') {
        this.callbacks.onBallInHandHover(pt);
      }
      return;
    }

    if (!this.callbacks.canShoot()) return;
    const cuePos = this.callbacks.getCueBallPosition();
    if (!cuePos) return;

    // Touch-Separated Smooth Aim Rotation (works anywhere on the table without covering the cue ball!)
    if (this.isTouchAiming) {
      const dx = pt.x - cuePos.x;
      const dy = pt.y - cuePos.y;
      const dist = Math.hypot(dx, dy);
      const fineScale = this.aim.isPrecisionMode ? 0.28 : 0.85;

      if (dist > 36 && this.lastPointerAngle !== null) {
        const rawAngle = Math.atan2(dy, dx);
        let delta = rawAngle - this.lastPointerAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this.aim.angle += delta * Math.min(1.35, fineScale * this.sensitivity);
        this.lastPointerAngle = rawAngle;
      } else if (this.lastTouchClient) {
        // Near cue ball center: fall back to smooth vertical/horizontal screen swipe to avoid pole jitter
        const moveDy = e.clientY - this.lastTouchClient.y;
        const moveDx = e.clientX - this.lastTouchClient.x;
        const swipeDelta = (moveDy - moveDx * 0.35) * 0.0055 * fineScale * this.sensitivity;
        this.aim.angle += swipeDelta;
        this.lastPointerAngle = dist > 8 ? Math.atan2(dy, dx) : null;
      }

      this.lastTouchClient = { x: e.clientX, y: e.clientY };
      this.callbacks.onAimChange(this.getAimState());
      return;
    }

    if (this.aim.isCharging && this.dragStart) {
      // Project drag vector onto backward direction (-cos, -sin) of locked aim angle
      const backX = -Math.cos(this.lockedAngle);
      const backY = -Math.sin(this.lockedAngle);
      const vx = pt.x - this.dragStart.x;
      const vy = pt.y - this.dragStart.y;
      const rawPull = vx * backX + vy * backY;

      const maxPull = GAME_CONFIG.physics.maxPullDistance;
      const effectivePull = rawPull * this.sensitivity;
      const clampedPull = Math.max(0, Math.min(maxPull, effectivePull));
      this.aim.pullDistance = clampedPull;
      this.aim.power = clampedPull / maxPull;
      this.callbacks.onAimChange(this.getAimState());
      return;
    }

    // Desktop free hover aiming mode (ignore touch hover noise)
    if (e.pointerType === 'touch') return;
    const dx = pt.x - cuePos.x;
    const dy = pt.y - cuePos.y;
    if (Math.hypot(dx, dy) < 6) return;

    const rawAngle = Math.atan2(dy, dx);
    if (this.aim.isPrecisionMode && this.lastPointerAngle !== null) {
      let delta = rawAngle - this.lastPointerAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.aim.angle += delta * Math.min(0.85, 0.32 * this.sensitivity);
    } else {
      this.aim.angle = rawAngle;
    }
    this.lastPointerAngle = rawAngle;
    this.callbacks.onAimChange(this.getAimState());
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    // Touch conveyor placement: drag to position the preview, release to confirm
    if (this.isTouchBeltDragging) {
      this.isTouchBeltDragging = false;
      this.activePointerId = null;
      if (this.callbacks.isPlacingConveyor?.()) {
        this.callbacks.onConveyorConfirm?.(this.clientToTable(e.clientX, e.clientY));
      }
      return;
    }

    // Touch Ball-in-Hand release: keep the preview at the final dragged spot.
    // Mobile (touch-separated) placement is committed by its explicit confirm button.
    if (this.isTouchBihDragging) {
      this.isTouchBihDragging = false;
      this.activePointerId = null;
      const pt = this.clientToTable(e.clientX, e.clientY);
      if (this.callbacks.isBallInHand()) {
        if (this.touchSeparatedMode) {
          this.callbacks.onBallInHandHover(pt);
        } else {
          this.callbacks.onBallInHandPlace(pt);
        }
      }
      return;
    }

    // Touch-Separated Aim release: lock current aim angle cleanly without shooting
    if (this.isTouchAiming) {
      this.isTouchAiming = false;
      this.activePointerId = null;
      this.lastPointerAngle = null;
      this.lastTouchClient = null;
      this.finishSurfaceTap(e);
      return;
    }

    if (!this.aim.isCharging) {
      const wasTap = this.tapCandidate?.pointerId === e.pointerId;
      this.activePointerId = null;
      if (wasTap) this.finishSurfaceTap(e);
      else this.tapCandidate = null;
      return;
    }

    const power = this.aim.power;
    const angle = this.lockedAngle;
    this.resetCharge();

    if (power >= GAME_CONFIG.physics.minReleasePower && this.callbacks.canShoot()) {
      this.callbacks.onShoot(angle, power);
    }
  };

  private handlePointerCancel = (): void => {
    this.resetCharge();
  };

  private finishSurfaceTap(e: PointerEvent): void {
    const candidate = this.tapCandidate;
    this.tapCandidate = null;
    if (!candidate || candidate.pointerId !== e.pointerId) return;
    if (performance.now() - candidate.startedAt > TOUCH_TAP_MAX_DURATION_MS) return;
    if (
      Math.hypot(e.clientX - candidate.clientX, e.clientY - candidate.clientY) >
      TOUCH_TAP_MAX_DISTANCE
    ) {
      return;
    }
    this.callbacks.onSurfaceTap?.();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') {
      if (!this.aim.isPrecisionMode) {
        this.aim.isPrecisionMode = true;
        this.callbacks.onAimChange(this.getAimState());
      }
      return;
    }

    if (e.key === 'Escape' && this.aim.isCharging) {
      this.resetCharge();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && !this.aim.isCharging && this.callbacks.canShoot()) {
        this.lockedAngle = this.aim.angle;
        this.isSpaceCharging = true;
        this.aim.isCharging = true;
        this.aim.power = 0.04;
        this.aim.pullDistance = 0.04 * GAME_CONFIG.physics.maxPullDistance;
        this.callbacks.onAimChange(this.getAimState());
      }
      return;
    }

    if (!this.callbacks.canShoot() || this.aim.isCharging) return;

    // Fine keyboard angle nudging (ArrowLeft/Right or A/D)
    const step = (e.shiftKey ? 0.006 : 0.032) * this.sensitivity;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      this.aim.angle -= step;
      this.callbacks.onAimChange(this.getAimState());
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      this.aim.angle += step;
      this.callbacks.onAimChange(this.getAimState());
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') {
      this.aim.isPrecisionMode = false;
      this.callbacks.onAimChange(this.getAimState());
      return;
    }

    if (e.code === 'Space' && this.isSpaceCharging) {
      e.preventDefault();
      const power = this.aim.power;
      const angle = this.lockedAngle;
      this.resetCharge();
      if (power >= GAME_CONFIG.physics.minReleasePower && this.callbacks.canShoot()) {
        this.callbacks.onShoot(angle, power);
      }
    }
  };
}
