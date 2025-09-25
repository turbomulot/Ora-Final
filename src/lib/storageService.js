// storageService.js - very simple localStorage wrapper for demo
const KEY = 'ora-p2p-keys-v1';

export const StorageService = {
  async getKeys() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },
  async saveKeys(obj) {
    localStorage.setItem(KEY, JSON.stringify(obj));
  }
};
