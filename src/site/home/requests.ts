/** Counts what this page has asked of other websites. The browser keeps the list, so the number is measured. */
const isElsewhere = (name: string): boolean => {
  const url = new URL(name, location.href);
  return /^https?:$/.test(url.protocol) && url.origin !== location.origin;
};

export function countRequests(box: HTMLElement): void {
  if (typeof PerformanceObserver === 'undefined') return;
  const number = box.querySelector('[data-count]');
  if (!number) return;
  let count = 0;
  const show = (): void => {
    number.textContent = String(count);
  };
  new PerformanceObserver((list) => {
    count += list.getEntries().filter((e) => isElsewhere(e.name)).length;
    show();
  }).observe({ type: 'resource', buffered: true });
  show();
  box.hidden = false;
}
