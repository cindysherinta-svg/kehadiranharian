
export interface AttendanceRecord {
  hadir: number;
  tidakHadir: number;
}

export interface DayRecord {
  [className: string]: AttendanceRecord;
}

export interface DatabaseSchema {
  [date: string]: DayRecord;
}

export interface InputEntry {
  id: number;
  namaKelas: string;
  bilanganHadir: string;
  bilanganTidakHadir: string;
}

export enum AttendanceStatus {
  CEMERLANG = 'Cemerlang',
  BAIK = 'Baik',
  AMARAN = 'Amaran'
}

export interface AnalysisSummary {
  totalHadir: number;
  totalTidakHadir: number;
  peratusKehadiran: number;
  status: AttendanceStatus;
  aiReview: string;
  tarikhHariIni: string;
}
