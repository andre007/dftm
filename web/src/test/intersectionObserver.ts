// jsdom has no IntersectionObserver. This stand-in lets tests decide when the
// infinite-scroll sentinel is visible (see `setIntersecting`).
type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;
const observers = new Set<{ callback: Callback; targets: Set<Element> }>();

class FakeIntersectionObserver {
  private readonly entry: { callback: Callback; targets: Set<Element> };
  constructor(callback: Callback) {
    this.entry = { callback, targets: new Set() };
    observers.add(this.entry);
  }
  observe(target: Element) {
    this.entry.targets.add(target);
  }
  unobserve(target: Element) {
    this.entry.targets.delete(target);
  }
  disconnect() {
    observers.delete(this.entry);
  }
  takeRecords() {
    return [];
  }
}
export function installIntersectionObserver() {
  globalThis.IntersectionObserver =
    FakeIntersectionObserver as unknown as typeof IntersectionObserver;
}

export function setIntersecting(isIntersecting: boolean) {
  for (const { callback, targets } of observers) {
    callback(
      [...targets].map((target) => ({
        target,
        isIntersecting,
        intersectionRatio: isIntersecting ? 1 : 0,
      })),
    );
  }
}
