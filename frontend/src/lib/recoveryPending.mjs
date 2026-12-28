// A new recovery code is shown until the person says they saved it, even after a reload or Back.
// It stays in this tab only, and is removed on "I saved it" and on signing out.
const KEY = "apollo.recovery";
let memory = null; // For a browser that blocks storage.

export const pendingRecovery = {
  get() {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || memory; } catch { return memory; }
  },
  set(value) {
    memory = value;
    try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* memory still has it */ }
  },
  clear() {
    memory = null;
    try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ }
  },
};
