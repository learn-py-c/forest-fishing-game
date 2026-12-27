// Standalone save storage: the Muse Space version persists the save
// document through server actions; locally it lives in localStorage
// under one key. Same call shape either way.
const KEY = "forest-fishing-save-v1";

export const api = {
  async getSave(_args: Record<string, never>): Promise<{ data: string | null }> {
    try { return { data: localStorage.getItem(KEY) }; }
    catch { return { data: null }; }
  },
  async putSave(args: { data: string }): Promise<{ ok: boolean }> {
    try { localStorage.setItem(KEY, args.data); } catch { /* private mode */ }
    return { ok: true };
  },
  async resetSave(_args: Record<string, never>): Promise<{ ok: boolean }> {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    return { ok: true };
  },
};
