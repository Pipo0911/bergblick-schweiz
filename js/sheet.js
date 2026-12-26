// Blatt von unten für das Handy: drei Stufen (klein, halb, gross), ziehen oder antippen.
import { isPhone } from "./util.js?v=20261226-2";

const HEAD = 56;
const levels = () => {
  const h = window.innerHeight;
  return { peek: Math.min(230, Math.round(h * 0.32)), half: Math.round(h * 0.5), full: h - HEAD - 8 };
};

export class Sheet {
  /** @param {HTMLElement} el  @param {HTMLElement} grab  @param {HTMLElement[]} dragZones */
  constructor(el, grab, dragZones = [], { initial = "half", onChange = () => {} } = {}) {
    this.el = el; this.state = initial; this.onChange = onChange;
    grab.addEventListener("click", () => { if (!this.moved) this.set(this.state === "full" ? "half" : this.state === "half" ? "full" : "half"); });
    [grab, ...dragZones].forEach((z) => z.addEventListener("pointerdown", (e) => this.start(e)));
    addEventListener("resize", () => this.apply());
    this.apply();
  }

  height() { return isPhone() ? levels()[this.state] : null; }

  set(state) { this.state = state; this.apply(); }

  apply() {
    if (!isPhone()) { this.el.style.removeProperty("--sheet-h"); return; }
    this.el.style.setProperty("--sheet-h", `${levels()[this.state]}px`);
    this.onChange(this.state, levels()[this.state]);
  }

  start(e) {
    if (!isPhone() || e.button > 0) return;
    if (e.target.closest("input,select,textarea,a,[data-nodrag]") || (e.target.closest("button") && !e.target.closest(".grab"))) return;
    const startY = e.clientY, startH = this.el.getBoundingClientRect().height, t0 = performance.now();
    this.moved = false;
    const move = (ev) => {
      const dy = startY - ev.clientY;
      if (Math.abs(dy) > 4) this.moved = true;
      if (!this.moved) return;
      this.el.classList.add("dragging");
      const L = levels();
      this.el.style.setProperty("--sheet-h", `${Math.max(L.peek - 40, Math.min(L.full, startH + dy))}px`);
    };
    const end = (ev) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      this.el.classList.remove("dragging");
      if (!this.moved) return;
      const L = levels(), h = this.el.getBoundingClientRect().height;
      const v = (startY - ev.clientY) / Math.max(1, performance.now() - t0); // px/ms, positiv = nach oben
      let next;
      if (Math.abs(v) > 0.6) next = v > 0 ? (this.state === "peek" ? "half" : "full") : (this.state === "full" ? "half" : "peek");
      else next = Object.entries(L).sort((a, b) => Math.abs(a[1] - h) - Math.abs(b[1] - h))[0][0];
      this.set(next);
      setTimeout(() => { this.moved = false; }, 0);
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }
}
