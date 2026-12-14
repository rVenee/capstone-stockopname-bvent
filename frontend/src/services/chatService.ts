import { request } from "./api";

export type Tabel = {
  headers: string[];
  rows: (string | number)[][];
  merahKolom?: number;
};

export type AIReply = {
  status: "ok" | "ditolak" | "gagal";
  text: string;
  tabel?: Tabel;
  csv?: string;
  tindakan?: { key: "rekomendasi" | "csv"; label: string }[];
};

/** Mengirim pertanyaan ke backend (POST /chat: Text-to-SQL read-only dibatasi ke perusahaan pengguna). */
export async function askAI(pertanyaan: string): Promise<AIReply> {
  return request<AIReply>("/chat", { method: "POST", body: { pertanyaan }, timeout: 90000 });
}
