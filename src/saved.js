export function savedKey(user) {
  return "vb_saved_" + (user?.userId ?? "guest");
}
export function savedIds(key) {
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}
