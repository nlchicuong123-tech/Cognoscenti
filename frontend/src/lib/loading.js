// Delay the indicator for fast operations and share it across overlapping requests.
const pending = new Map();

function refreshIndicator() {
  const overlay = document.getElementById('app-loading');
  if (!overlay) return;
  const visible = [...pending.values()].find((entry) => entry.visible);
  overlay.hidden = !visible;
  if (visible) document.getElementById('app-loading-message').textContent = visible.message;
}

export function beginLoading(message, delay = 250) {
  const key = Symbol('loading');
  const entry = { message, visible: false };
  pending.set(key, entry);
  const timer = setTimeout(() => { entry.visible = true; refreshIndicator(); }, delay);
  return () => {
    clearTimeout(timer);
    pending.delete(key);
    refreshIndicator();
  };
}
