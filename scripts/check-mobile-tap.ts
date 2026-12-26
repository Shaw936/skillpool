import assert from 'node:assert/strict';
import { BilliardsInputController } from '../src/renderer/inputController';
import { TOTAL_CANVAS_HEIGHT, TOTAL_CANVAS_WIDTH } from '../src/config/gameConfig';

type Listener = (event: PointerEvent) => void;

class FakeTarget {
  listeners = new Map<string, Listener[]>();
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: Listener) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item !== listener)
    );
  }
  emit(type: string, event: PointerEvent) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

class FakeCanvas extends FakeTarget {
  getBoundingClientRect() {
    return {
      left: 0,
      top: 0,
      right: TOTAL_CANVAS_WIDTH,
      bottom: TOTAL_CANVAS_HEIGHT,
      width: TOTAL_CANVAS_WIDTH,
      height: TOTAL_CANVAS_HEIGHT,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    };
  }
  setPointerCapture() {}
}

function pointerEvent(id: number, x: number, y: number): PointerEvent {
  return {
    pointerId: id,
    pointerType: 'touch',
    button: 0,
    clientX: x,
    clientY: y,
    preventDefault() {},
  } as unknown as PointerEvent;
}

function setup(initial: {
  canShoot?: boolean;
  ballInHand?: boolean;
  conveyor?: boolean;
  consumeTap?: boolean;
  touchSeparated?: boolean;
} = {}) {
  const state = {
    canShoot: initial.canShoot ?? true,
    ballInHand: initial.ballInHand ?? false,
    conveyor: initial.conveyor ?? false,
    consumeTap: initial.consumeTap ?? false,
  };
  let taps = 0;
  let placed = 0;
  let confirmed = 0;
  const canvas = new FakeCanvas();
  const host = new FakeTarget();
  (globalThis as unknown as { window: FakeTarget }).window = host;
  const controller = new BilliardsInputController(
    canvas as unknown as HTMLCanvasElement,
    {
      getCueBallPosition: () => ({ x: 420, y: 200 }),
      canShoot: () => state.canShoot,
      isBallInHand: () => state.ballInHand,
      onBallInHandHover: () => {},
      onBallInHandPlace: () => {
        placed++;
      },
      onTableTap: () => state.consumeTap,
      isPlacingConveyor: () => state.conveyor,
      onConveyorHover: () => {},
      onConveyorConfirm: () => {
        confirmed++;
      },
      onConveyorCancel: () => {},
      onAimChange: () => {},
      onShoot: () => {},
      onSurfaceTap: () => {
        taps++;
      },
    },
    1,
    initial.touchSeparated ?? true
  );

  return {
    state,
    get taps() {
      return taps;
    },
    get placed() {
      return placed;
    },
    get confirmed() {
      return confirmed;
    },
    down(id: number, x = 500, y = 200) {
      const event = pointerEvent(id, x, y);
      host.emit('pointerdown', event); // window capture listener,
      canvas.emit('pointerdown', event);
    },
    secondFingerDown(id: number, x = 100, y = 100) {
      host.emit('pointerdown', pointerEvent(id, x, y));
    },
    move(id: number, x: number, y: number) {
      host.emit('pointermove', pointerEvent(id, x, y));
    },
    up(id: number, x = 500, y = 200) {
      host.emit('pointerup', pointerEvent(id, x, y));
    },
    cancel(id: number) {
      host.emit('pointercancel', pointerEvent(id, 500, 200));
    },
    destroy() {
      controller.destroy();
    },
  };
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('short single-finger tap opens the surface menu callback', () => {
  const qa = setup();
  qa.down(1);
  qa.up(1, 504, 203);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

check('dragging beyond the tap slop aims without opening the menu', () => {
  const qa = setup();
  qa.down(1);
  qa.move(1, 535, 180);
  qa.up(1, 535, 180);
  assert.equal(qa.taps, 0);
  qa.down(2);
  qa.up(2);
  assert.equal(qa.taps, 1, 'a following tap must still work');
  qa.destroy();
});

check('a dragged gesture while input is locked releases its pointer for the next tap', () => {
  const qa = setup({ canShoot: false });
  qa.down(1);
  qa.move(1, 540, 200);
  qa.up(1, 540, 200);
  assert.equal(qa.taps, 0);
  qa.down(2);
  qa.up(2);
  assert.equal(qa.taps, 1, 'a drag during ball motion must not leave the table pointer stuck');
  qa.destroy();
});

check('a second finger anywhere cancels a pending surface tap', () => {
  const qa = setup();
  qa.down(1);
  qa.secondFingerDown(2);
  qa.up(1);
  assert.equal(qa.taps, 0);
  qa.down(3);
  qa.up(3);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

check('a tap consumed by a skill is not also reported as a menu tap', () => {
  const qa = setup({ consumeTap: true });
  qa.down(1);
  qa.up(1);
  assert.equal(qa.taps, 0);
  qa.state.consumeTap = false;
  qa.down(2);
  qa.up(2);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

check('mobile ball-in-hand release keeps preview without auto-placing or opening the menu', () => {
  const qa = setup({ ballInHand: true });
  qa.down(1);
  qa.move(1, 520, 200);
  qa.up(1, 520, 200);
  assert.equal(qa.placed, 0, 'releasing the drag must wait for the confirm button');
  assert.equal(qa.taps, 0);
  // Dragging again repositions the preview, still without auto-placing.
  qa.down(2, 300, 180);
  qa.move(2, 320, 180);
  qa.up(2, 320, 180);
  assert.equal(qa.placed, 0, 'a second reposition must also wait for confirmation');
  assert.equal(qa.taps, 0);
  qa.state.ballInHand = false;
  qa.down(3);
  qa.up(3);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

check('desktop-layout touch ball-in-hand keeps its immediate click/tap placement', () => {
  const qa = setup({ ballInHand: true, touchSeparated: false });
  qa.down(1);
  qa.move(1, 520, 200);
  qa.up(1, 520, 200);
  assert.equal(qa.placed, 1);
  assert.equal(qa.taps, 0);
  qa.destroy();
});

check('conveyor placement keeps priority over the menu tap and recovers afterwards', () => {
  const qa = setup({ conveyor: true });
  qa.down(1);
  qa.move(1, 530, 210);
  qa.up(1, 530, 210);
  assert.equal(qa.confirmed, 1);
  assert.equal(qa.taps, 0);
  qa.state.conveyor = false;
  qa.down(2);
  qa.up(2);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

check('a cancelled gesture never opens the menu', () => {
  const qa = setup();
  qa.down(1);
  qa.cancel(1);
  assert.equal(qa.taps, 0);
  qa.down(2);
  qa.up(2);
  assert.equal(qa.taps, 1);
  qa.destroy();
});

console.log(`Mobile tap checks passed: ${passed}`);
