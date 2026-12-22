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
  onAimChange: (aim: AimState) => void;
  onShoot: (angleRad: number, normalizedPower: number) => void;
}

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
  private activePointerId: number | null = null;
  private isSpaceCharging = false;
  private sensitivity = 1.0;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks, initialSensitivity = 1.0) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.sensitivity = Math.max(0.4, Math.min(2.0, initialSensitivity));
    this.attach();
  }

  public setSensitivity(value: number): void {
    this.sensitivity = Math.max(0.4, Math.min(2.0, value));
  }

  public getAimState(): AimState {
    return { ...this.aim };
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
    if (!this.aim.isCharging && this.aim.power === 0 && !this.isSpaceCharging) return;
    this.aim.isCharging = false;
    this.aim.power = 0;
    this.aim.pullDistance = 0;
    this.dragStart = null;
    this.activePointerId = null;
    this.isSpaceCharging = false;
    this.callbacks.onAimChange(this.getAimState());
  }

  public destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  private attach(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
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
    // Right-click cancels an in-progress charge cleanly
    if (this.aim.isCharging) {
      e.preventDefault();
      this.resetCharge();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button === 2) {
      if (this.aim.isCharging) {
        e.preventDefault();
        this.resetCharge();
      }
      return;
    }
    if (e.button !== 0) return;

    const pt = this.clientToTable(e.clientX, e.clientY);

    if (this.callbacks.isBallInHand()) {
      this.callbacks.onBallInHandPlace(pt);
      return;
    }

    if (!this.callbacks.canShoot()) return;

    const cuePos = this.callbacks.getCueBallPosition();
    if (!cuePos) return;

    // Update angle right before locking if cursor isn't directly on cue ball center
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
    const pt = this.clientToTable(e.clientX, e.clientY);

    if (this.callbacks.isBallInHand()) {
      this.callbacks.onBallInHandHover(pt);
      return;
    }

    if (!this.callbacks.canShoot()) return;
    const cuePos = this.callbacks.getCueBallPosition();
    if (!cuePos) return;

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

    // Free aiming mode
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
    if (!this.aim.isCharging) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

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
