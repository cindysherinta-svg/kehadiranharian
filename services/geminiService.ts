
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisSummary } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function generateAttendanceSummary(
  data: AnalysisSummary
): Promise<string> {
  const prompt = `
    Sebagai sistem analisis kehadiran sekolah PTE SMK TAMPARULI, berikan ringkasan ringkas dan profesional tentang prestasi kehadiran hari ini dalam Bahasa Melayu.
    
    Data Hari Ini (${data.tarikhHariIni}):
    - Jumlah Hadir: ${data.totalHadir}
    - Jumlah Tidak Hadir: ${data.totalTidakHadir}
    - Peratus Kehadiran: ${data.peratusKehadiran.toFixed(2)}%
    - Status: ${data.status}
    
    Arahan:
    1. Berikan kata-kata semangat atau teguran membina berdasarkan status.
    2. Pastikan nada suara adalah formal tetapi mesra, sesuai untuk institusi Tingkatan Enam.
    3. Ringkasan tidak melebihi 3-4 ayat.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || "Gagal menjana ringkasan AI.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Maaf, sistem AI tidak dapat menjana ulasan buat masa ini.";
  }
}
