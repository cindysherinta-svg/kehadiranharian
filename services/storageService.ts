
import { DatabaseSchema, DayRecord } from "../types";

const STORAGE_KEY = "pte_tamparuli_kehadiran_v1";

export const storageService = {
  saveData: (date: string, records: DayRecord) => {
    const db = storageService.getAllData();
    db[date] = records;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  },

  getAllData: (): DatabaseSchema => {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : {};
  },

  getDayData: (date: string): DayRecord | null => {
    const db = storageService.getAllData();
    return db[date] || null;
  },

  clearAll: () => {
    localStorage.removeItem(STORAGE_KEY);
  }
};
