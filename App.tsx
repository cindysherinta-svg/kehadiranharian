
import React, { useState, useEffect, useMemo } from 'react';
import { AnalysisSummary, AttendanceStatus, InputEntry, DayRecord } from './types';
import { generateAttendanceSummary } from './services/geminiService';
import { storageService } from './services/storageService';
import DashboardCard from './components/DashboardCard';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title } from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title);

const SENARAI_KELAS = [
  "Aponsoi 1", "Alantas 1", "Abagos 1", "Abaal 1", "Aparu 1",
  "Aponsoi 2", "Alantas 2", "Abagos 2", "Abaal 2", "Aparu 2"
];

const LOGO_URL = "https://lh3.googleusercontent.com/d/1GW1fQoUcVKU3eZMjKn1o49lGsqmeGdY3";

const App: React.FC = () => {
  // --- States ---
  const [isAdmin, setIsAdmin] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [password, setPassword] = useState("");
  const [globalDate, setGlobalDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split('T')[0];
  });
  
  const [entries, setEntries] = useState<InputEntry[]>([]);
  const [summary, setSummary] = useState<AnalysisSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin View States
  const [adminView, setAdminView] = useState<'daily' | 'weekly'>('daily');
  const [adminDate, setAdminDate] = useState(globalDate);

  // --- Effects ---
  useEffect(() => {
    loadExistingData(globalDate);
  }, [globalDate]);

  const loadExistingData = (date: string) => {
    const saved = storageService.getDayData(date);
    const initial = SENARAI_KELAS.map((kelas, i) => ({
      id: i,
      namaKelas: kelas,
      bilanganHadir: saved?.[kelas]?.hadir.toString() || '',
      bilanganTidakHadir: saved?.[kelas]?.tidakHadir.toString() || ''
    }));
    setEntries(initial);
    setSummary(null);
  };

  // --- Handlers ---
  const handleEntryChange = (id: number, field: keyof InputEntry, value: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, [field]: value } : e));
  };

  const login = () => {
    if (password === "1234") {
      setIsAdmin(true);
      setShowLogin(false);
      setPassword("");
    } else {
      alert("Password salah!");
    }
  };

  const processAndSave = async () => {
    setLoading(true);
    setError(null);
    try {
      const validRecords: DayRecord = {};
      let totalH = 0;
      let totalTH = 0;

      entries.forEach(e => {
        if (e.bilanganHadir !== '' && e.bilanganTidakHadir !== '') {
          const h = parseInt(e.bilanganHadir);
          const th = parseInt(e.bilanganTidakHadir);
          validRecords[e.namaKelas] = { hadir: h, tidakHadir: th };
          totalH += h;
          totalTH += th;
        }
      });

      if (Object.keys(validRecords).length === 0) {
        throw new Error("Sila masukkan data untuk sekurang-kurangnya satu kelas.");
      }

      // Save to database
      storageService.saveData(globalDate, validRecords);

      const total = totalH + totalTH;
      const peratus = total > 0 ? (totalH / total) * 100 : 0;
      let status = AttendanceStatus.AMARAN;
      if (peratus >= 90) status = AttendanceStatus.CEMERLANG;
      else if (peratus >= 80) status = AttendanceStatus.BAIK;

      const partial: AnalysisSummary = {
        totalHadir: totalH,
        totalTidakHadir: totalTH,
        peratusKehadiran: peratus,
        status,
        aiReview: '',
        tarikhHariIni: globalDate
      };

      const aiReview = await generateAttendanceSummary(partial);
      setSummary({ ...partial, aiReview });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // --- Admin Logic ---
  const getWeeklyDates = (refDate: string) => {
    const d = new Date(refDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust to Monday
    const monday = new Date(d.setDate(diff));
    
    return Array.from({ length: 5 }, (_, i) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      return date.toISOString().split('T')[0];
    });
  };

  const adminStats = useMemo(() => {
    const db = storageService.getAllData();
    if (adminView === 'daily') {
      const dayData = db[adminDate] || {};
      let h = 0, th = 0;
      Object.values(dayData).forEach(v => { h += v.hadir; th += v.tidakHadir; });
      return { totalHadir: h, totalTidakHadir: th, peratus: (h+th) > 0 ? (h/(h+th))*100 : 0 };
    } else {
      const weekDates = getWeeklyDates(adminDate);
      let h = 0, th = 0;
      weekDates.forEach(d => {
        Object.values(db[d] || {}).forEach(v => { h += v.hadir; th += v.tidakHadir; });
      });
      return { totalHadir: h, totalTidakHadir: th, peratus: (h+th) > 0 ? (h/(h+th))*100 : 0 };
    }
  }, [adminView, adminDate, entries]);

  const rankings = useMemo(() => {
    const db = storageService.getAllData();
    const dates = adminView === 'daily' ? [adminDate] : getWeeklyDates(adminDate);
    const classStats: { [name: string]: { h: number, th: number } } = {};
    
    dates.forEach(d => {
      Object.entries(db[d] || {}).forEach(([name, val]) => {
        if (!classStats[name]) classStats[name] = { h: 0, th: 0 };
        classStats[name].h += val.hadir;
        classStats[name].th += val.tidakHadir;
      });
    });

    const list = Object.entries(classStats).map(([name, v]) => ({
      name,
      peratus: (v.h + v.th) > 0 ? (v.h / (v.h + v.th)) * 100 : 0
    })).sort((a, b) => b.peratus - a.peratus);

    return {
      top: list.slice(0, 3).filter(x => x.peratus >= 90),
      bottom: [...list].reverse().slice(0, 3)
    };
  }, [adminView, adminDate, entries]);

  // --- Rendering Helpers ---
  const formatMD = (iso: string) => {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20 font-sans">
      {/* Header */}
      <header className="bg-indigo-950 text-white py-10 px-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full -mr-32 -mt-32 blur-3xl"></div>
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8 relative z-10">
          <div className="flex items-center gap-6">
            <div className="bg-white p-2.5 rounded-3xl shadow-2xl transform hover:scale-105 transition-transform">
              <img src={LOGO_URL} alt="Logo" className="w-16 h-16 md:w-20 md:h-20 object-contain" crossOrigin="anonymous" />
            </div>
            <div>
              <h1 className="text-3xl md:text-5xl font-black tracking-tighter uppercase leading-none">PTE SMK TAMPARULI</h1>
              <p className="text-indigo-300 mt-2 font-bold tracking-wide flex items-center gap-2 text-sm md:text-base">
                <span className="bg-indigo-500 w-2 h-2 rounded-full animate-pulse"></span>
                SISTEM ANALISIS KEHADIRAN PINTAR
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {!isAdmin ? (
              <button 
                onClick={() => setShowLogin(true)}
                className="bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/20 p-4 rounded-2xl transition-all group"
                title="Admin Mode"
              >
                <svg className="w-6 h-6 text-indigo-200 group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002-2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
              </button>
            ) : (
              <button 
                onClick={() => setIsAdmin(false)}
                className="bg-rose-500 hover:bg-rose-600 text-white font-black py-4 px-8 rounded-2xl shadow-xl shadow-rose-500/20 transition-all flex items-center gap-2"
              >
                KELUAR ADMIN
              </button>
            )}
            <div className="bg-indigo-900/50 backdrop-blur-md px-8 py-4 rounded-3xl border border-white/10 text-center">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 block mb-1">Status Sistem</span>
              <span className="text-xl font-black">{isAdmin ? 'MOD ADMIN' : 'MOD GURU'}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 -mt-8 relative z-20">
        {!isAdmin ? (
          // --- GURU MODE ---
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <section className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-slate-100">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 border-b border-slate-50 pb-8">
                <div>
                  <h2 className="text-2xl font-black text-slate-800 flex items-center gap-3">
                    <div className="w-10 h-10 bg-indigo-50 rounded-2xl flex items-center justify-center">
                      <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
                    </div>
                    Rekod Harian
                  </h2>
                  <p className="text-slate-400 font-medium text-sm mt-1 uppercase tracking-wider italic">Masukkan data mengikut ketetapan APDM</p>
                </div>
                <div className="bg-slate-50 p-4 rounded-3xl border border-slate-200 flex items-center gap-4 group">
                  <span className="text-xs font-black text-slate-500 uppercase">Tarikh:</span>
                  <input 
                    type="date"
                    value={globalDate}
                    onChange={(e) => setGlobalDate(e.target.value)}
                    className="bg-white border-2 border-slate-100 rounded-2xl px-5 py-2.5 text-sm font-black text-indigo-700 focus:ring-4 focus:ring-indigo-500/20 outline-none transition-all cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
                <div className="hidden lg:grid grid-cols-12 gap-6 px-8 py-4 bg-slate-50/50 rounded-2xl text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                  <div className="col-span-1 text-center">ID</div>
                  <div className="col-span-5">Pusat Tingkatan 6 (Kelas)</div>
                  <div className="col-span-3 text-center">Murid Hadir</div>
                  <div className="col-span-3 text-center">Tidak Hadir</div>
                </div>
                {entries.map((e, idx) => (
                  <div key={e.id} className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 p-4 lg:p-4 bg-white hover:bg-indigo-50/30 transition-all rounded-[2rem] border-2 border-slate-100 items-center group">
                    <div className="hidden lg:flex col-span-1 justify-center text-sm font-black text-slate-200 group-hover:text-indigo-200">{idx + 1}</div>
                    <div className="col-span-5">
                      <div className="bg-slate-50 group-hover:bg-white px-6 py-3 rounded-2xl border border-slate-100 group-hover:border-indigo-100 text-sm font-bold text-slate-700 transition-all">
                        {e.namaKelas}
                      </div>
                    </div>
                    <div className="col-span-3">
                      <input 
                        type="number" placeholder="Hadir" value={e.bilanganHadir}
                        onChange={(val) => handleEntryChange(e.id, 'bilanganHadir', val.target.value)}
                        className="w-full bg-emerald-50/30 border-2 border-emerald-100/50 rounded-2xl px-6 py-3 text-sm text-center font-black text-emerald-700 focus:ring-4 focus:ring-emerald-500/20 outline-none"
                      />
                    </div>
                    <div className="col-span-3">
                      <input 
                        type="number" placeholder="T.Hadir" value={e.bilanganTidakHadir}
                        onChange={(val) => handleEntryChange(e.id, 'bilanganTidakHadir', val.target.value)}
                        className="w-full bg-rose-50/30 border-2 border-rose-100/50 rounded-2xl px-6 py-3 text-sm text-center font-black text-rose-700 focus:ring-4 focus:ring-rose-500/20 outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-12 pt-10 border-t-4 border-dashed border-slate-50 flex flex-col md:flex-row items-center gap-8">
                <button
                  onClick={processAndSave}
                  disabled={loading}
                  className="w-full md:w-auto bg-indigo-600 hover:bg-indigo-700 active:scale-95 disabled:bg-indigo-300 text-white font-black py-5 px-16 rounded-3xl transition-all shadow-2xl shadow-indigo-200 flex items-center justify-center gap-4 text-xl tracking-tight"
                >
                  {loading ? (
                    <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <>
                      <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 20 20"><path d="M7.707 10.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l6-6a1 1 0 00-1.414-1.414l-5.293 5.293-2.293-2.293z"></path></svg>
                      JANA & SIMPAN
                    </>
                  )}
                </button>
                {error && <p className="text-rose-500 font-black text-sm uppercase animate-bounce">{error}</p>}
              </div>
            </section>

            {summary && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in zoom-in-95 duration-500">
                <div className="lg:col-span-2 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <DashboardCard label="MURID HADIR" value={summary.totalHadir} colorClass="bg-white" />
                    <DashboardCard label="TIDAK HADIR" value={summary.totalTidakHadir} colorClass="bg-white" />
                    <div className="bg-indigo-700 p-12 rounded-[3rem] text-white md:col-span-2 flex flex-col md:flex-row justify-between items-center gap-10 shadow-3xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-20 -mt-20 blur-3xl"></div>
                      <div className="text-center md:text-left">
                        <p className="text-indigo-200 text-xs font-black uppercase tracking-[0.3em] mb-4">KEHADIRAN KESELURUHAN</p>
                        <h3 className="text-8xl font-black tracking-tighter">{summary.peratusKehadiran.toFixed(1)}%</h3>
                      </div>
                      <div className={`px-12 py-6 rounded-3xl border-4 font-black text-4xl uppercase tracking-tighter shadow-inner ${
                        summary.status === AttendanceStatus.CEMERLANG ? 'bg-emerald-500 border-emerald-400' :
                        summary.status === AttendanceStatus.BAIK ? 'bg-blue-500 border-blue-400' : 'bg-rose-500 border-rose-400'
                      }`}>
                        {summary.status}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-white p-10 rounded-[3rem] shadow-xl border border-slate-100 flex flex-col">
                  <h3 className="text-xl font-black mb-8 border-b-2 border-slate-50 pb-6 text-indigo-900">ULASAN AI PTE</h3>
                  <div className="text-slate-600 font-medium italic text-xl leading-relaxed flex-1">
                    "{summary.aiReview}"
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          // --- ADMIN MODE ---
          <div className="space-y-10 animate-in fade-in slide-in-from-bottom-6 duration-700">
            <section className="bg-white p-10 rounded-[3rem] shadow-2xl border border-slate-100">
              <div className="flex flex-col md:flex-row justify-between items-end gap-8 mb-12">
                <div className="space-y-6">
                  <div className="flex gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit">
                    <button 
                      onClick={() => setAdminView('daily')}
                      className={`px-8 py-3 rounded-xl font-black text-xs transition-all ${adminView === 'daily' ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500 hover:text-indigo-400'}`}
                    >HARIAN</button>
                    <button 
                      onClick={() => setAdminView('weekly')}
                      className={`px-8 py-3 rounded-xl font-black text-xs transition-all ${adminView === 'weekly' ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500 hover:text-indigo-400'}`}
                    >MINGGUAN</button>
                  </div>
                  <h2 className="text-4xl font-black text-indigo-950 uppercase tracking-tighter leading-none">
                    DASHBOARD ANALITIK <span className="text-indigo-500">{adminView === 'daily' ? 'HARIAN' : 'MINGGUAN'}</span>
                  </h2>
                </div>
                <div className="bg-indigo-50 p-6 rounded-[2rem] border-2 border-indigo-100/50">
                  <label className="text-[10px] font-black uppercase text-indigo-400 block mb-2 tracking-widest">Rujukan Tarikh</label>
                  <input 
                    type="date" value={adminDate} onChange={e => setAdminDate(e.target.value)}
                    className="bg-white border-2 border-indigo-200 rounded-2xl px-6 py-3 font-black text-indigo-700 focus:ring-4 focus:ring-indigo-500/20 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
                <div className="bg-indigo-50 p-8 rounded-[2.5rem] border border-indigo-100">
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">Purata Kehadiran</p>
                  <p className="text-5xl font-black text-indigo-900">{adminStats.peratus.toFixed(1)}%</p>
                </div>
                <div className="bg-emerald-50 p-8 rounded-[2.5rem] border border-emerald-100">
                  <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-2">Jumlah Hadir</p>
                  <p className="text-5xl font-black text-emerald-700">{adminStats.totalHadir}</p>
                </div>
                <div className="bg-rose-50 p-8 rounded-[2.5rem] border border-rose-100">
                  <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-2">Tidak Hadir</p>
                  <p className="text-5xl font-black text-rose-700">{adminStats.totalTidakHadir}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <div className="bg-slate-50 p-10 rounded-[3rem] border border-slate-200 shadow-inner">
                  <h4 className="text-sm font-black text-slate-400 uppercase mb-8 tracking-[0.2em] text-center">KOMPOSISI KEHADIRAN</h4>
                  <div className="h-[300px] flex justify-center">
                    <Pie 
                      data={{
                        labels: ['Hadir', 'Tidak Hadir'],
                        datasets: [{
                          data: [adminStats.totalHadir, adminStats.totalTidakHadir],
                          backgroundColor: ['#10b981', '#f43f5e'],
                          hoverOffset: 20
                        }]
                      }}
                      options={{ maintainAspectRatio: false }}
                    />
                  </div>
                </div>
                
                <div className="space-y-8">
                  <div className="bg-emerald-950 p-10 rounded-[3rem] text-white shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 rounded-full -mr-10 -mt-10 blur-2xl"></div>
                    <h4 className="text-xs font-black uppercase tracking-[0.3em] text-emerald-400 mb-6">TOP 3 KELAS (≥90%)</h4>
                    {rankings.top.length > 0 ? (
                      <div className="space-y-4">
                        {rankings.top.map((r, i) => (
                          <div key={r.name} className="flex justify-between items-center bg-white/10 p-5 rounded-2xl border border-white/10">
                            <span className="font-bold">{i+1}. {r.name}</span>
                            <span className="text-emerald-400 font-black text-xl">{r.peratus.toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-white/40 italic font-medium">Tiada kelas mencapai KPI 90% dalam tempoh ini.</p>
                    )}
                  </div>

                  <div className="bg-rose-950 p-10 rounded-[3rem] text-white shadow-2xl relative overflow-hidden">
                    <div className="absolute bottom-0 left-0 w-32 h-32 bg-rose-500/20 rounded-full -ml-10 -mb-10 blur-2xl"></div>
                    <h4 className="text-xs font-black uppercase tracking-[0.3em] text-rose-400 mb-6">PRESTASI TERENDAH</h4>
                    <div className="space-y-4">
                      {rankings.bottom.map((r, i) => (
                        <div key={r.name} className="flex justify-between items-center bg-white/10 p-5 rounded-2xl border border-white/10">
                          <span className="font-bold">{i+1}. {r.name}</span>
                          <span className="text-rose-400 font-black text-xl">{r.peratus.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-16 flex flex-col md:flex-row gap-6 pt-10 border-t border-slate-100">
                <button 
                  onClick={() => {
                    if (confirm("ANDA PASTI UNTUK MEMADAM SEMUA DATA REKOD? Tindakan ini tidak boleh diundur.")) {
                      storageService.clearAll();
                      alert("Semua data telah dipadam.");
                      window.location.reload();
                    }
                  }}
                  className="bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-400 font-black py-4 px-10 rounded-2xl transition-all flex items-center gap-2 text-xs uppercase tracking-widest"
                >
                  PADAM SEMUA DATA
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Login Modal */}
      {showLogin && (
        <div className="fixed inset-0 bg-indigo-950/80 backdrop-blur-2xl z-[100] flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md p-12 rounded-[3.5rem] shadow-[0_0_100px_rgba(0,0,0,0.4)] relative">
            <button onClick={() => setShowLogin(false)} className="absolute top-8 right-8 text-slate-300 hover:text-slate-500">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
            <div className="text-center mb-10">
              <div className="w-20 h-20 bg-indigo-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
                <svg className="w-10 h-10 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002-2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
              </div>
              <h3 className="text-3xl font-black text-indigo-950 tracking-tighter">PENGESAHAN ADMIN</h3>
              <p className="text-slate-400 font-bold mt-2 text-sm uppercase tracking-widest">Sila masukkan kod akses</p>
            </div>
            <div className="space-y-6">
              <input 
                type="password"
                placeholder="Kod Akses"
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && login()}
                className="w-full bg-slate-50 border-4 border-slate-100 rounded-3xl px-8 py-5 text-center text-2xl font-black tracking-[1em] focus:ring-8 focus:ring-indigo-500/10 outline-none transition-all placeholder:tracking-normal placeholder:text-slate-300"
                autoFocus
              />
              <button 
                onClick={login}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-5 rounded-3xl shadow-2xl shadow-indigo-500/20 text-xl tracking-tight transition-all active:scale-95"
              >MASUK SEKARANG</button>
            </div>
          </div>
        </div>
      )}

      <footer className="mt-20 text-center py-20 border-t border-slate-200">
        <div className="flex flex-col items-center gap-6">
          <div className="bg-white p-2 rounded-2xl shadow-sm border border-slate-100 opacity-40 grayscale">
            <img src={LOGO_URL} alt="Footer Logo" className="w-12 h-12 object-contain" crossOrigin="anonymous" />
          </div>
          <p className="font-black text-slate-400 uppercase tracking-[0.3em] text-xs">PTE SMK TAMPARULI &bull; ANALITIS PINTAR</p>
          <div className="w-16 h-1 bg-indigo-100 rounded-full"></div>
        </div>
      </footer>
    </div>
  );
};

export default App;
