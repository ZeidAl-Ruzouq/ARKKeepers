import { CENTER_LANE, LANE_COUNT } from './match.js?v=6';
export class RunnerControls {
  constructor(canvas, { onLane, onJump, onUse, onSprint }) {
    this.enabled = false;
    this.lane = CENTER_LANE;
    this.jumpNumber = 0;
    this.onLane = onLane;
    this.onJump = onJump;
    this.onUse = onUse;
    this.onSprint = onSprint;
    this.sprintNumber = 0;
    this.useNumber = 0;
    window.addEventListener('keydown', (event) => {
      if (!this.enabled || event.target.closest('input, textarea, dialog')) return;
      const key = event.key.toLowerCase();
      if (
        ['a', 'd', 'w', 'arrowleft', 'arrowright', 'arrowup', ' ', 'e', 'q', 'shift'].includes(key)
      )
        event.preventDefault();
      if (event.repeat) return;
      if (key === 'q') this.use();
      if (key === 'shift') this.sprint();
      if (key === 'a' || key === 'arrowleft') this.move(-1);
      if (key === 'd' || key === 'arrowright') this.move(1);
      if (['w', 'arrowup', ' ', 'e'].includes(key)) this.jump();
    });
    let touch = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.enabled || touch) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!touch || touch.id !== event.pointerId) return;
      const dx = event.clientX - touch.x;
      const dy = event.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 27 && Math.abs(dx) > Math.abs(dy)) this.move(Math.sign(dx));
      else this.jump();
    });
    const cancel = () => {
      touch = null;
    };
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    window.addEventListener('blur', cancel);
  }
  move(direction) {
    if (!this.enabled) return;
    this.lane = Math.max(0, Math.min(LANE_COUNT - 1, this.lane + direction));
    this.onLane(this.lane);
  }
  jump() {
    if (!this.enabled) return;
    this.jumpNumber = Math.max(this.jumpNumber + 1, Date.now());
    this.onJump(this.jumpNumber);
  }
  use() {
    if (!this.enabled) return;
    this.useNumber = Math.max(this.useNumber + 1, Date.now());
    this.onUse?.(this.useNumber);
  }
  sprint() {
    if (!this.enabled) return;
    this.sprintNumber = Math.max(this.sprintNumber + 1, Date.now());
    this.onSprint?.(this.sprintNumber);
  }
  reset(lane = CENTER_LANE) {
    this.lane = Math.round(lane);
    this.jumpNumber = 0;
    this.useNumber = 0;
    this.sprintNumber = 0;
  }
}
