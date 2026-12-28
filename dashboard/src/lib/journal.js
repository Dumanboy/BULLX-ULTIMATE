const KEY = "bullx.journal.v1";

export function readJournal() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveScan(entry) {
  const next = [{ ...entry, id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}` }, ...readJournal()].slice(0, 40);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function removeScan(id) {
  const next = readJournal().filter((item) => item.id !== id);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function clearJournal() {
  window.localStorage.removeItem(KEY);
  return [];
}