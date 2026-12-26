const period = 1000 / 60;

// Stay aligned with the display clock on 60, 120, 144 and 240 Hz panels.
// Keep fractional time across refreshes, but never replay a queue of missed frames.
export class FrameClock {
  private due = 0;
  private activeUntil = 0;

  wake(now: number) {
    this.activeUntil = now + 2000;
  }

  take(now: number, active: boolean) {
    if (active) this.wake(now);
    if (now + .35 < this.due) return false;
    this.due = now - this.due > period ? now + period : this.due + period;
    return true;
  }

  idle(now: number) { return now > this.activeUntil; }
}

export function playbackClock(canvas: HTMLCanvasElement) {
  const clock = new FrameClock();
  const wake = () => clock.wake(performance.now());
  const held = new Set<string>();
  window.addEventListener('keydown', e => {
    held.add(e.code);
    wake();
  });
  window.addEventListener('keyup', e => { held.delete(e.code); wake(); });
  window.addEventListener('blur', () => held.clear());
  for (const event of ['pointerdown','pointermove','wheel','input','resize']) {
    window.addEventListener(event, wake, { passive:true });
  }
  new ResizeObserver(wake).observe(canvas);
  document.addEventListener('visibilitychange',wake);
  let last = 0;
  return (now:number, active:boolean) => {
    if (document.hidden || !clock.take(now,active || held.size>0)) return false;
    // Poll while paused so asynchronously loaded models and terrain still appear.
    if (clock.idle(now) && now-last < 195) return false;
    last = now;
    return true;
  };
}
