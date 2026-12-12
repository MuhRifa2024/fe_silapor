"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  ResponsiveContainer, LineChart, Line, Legend, AreaChart, Area 
} from "recharts";
import { 
  Calendar, TrendingUp, BarChart3, Clock, AlertTriangle, Star, 
  Award, CheckCircle2, XCircle, Download, Printer, Filter, 
  ArrowUpRight, FileSpreadsheet, FileText, RefreshCw, Layers
} from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { getLaporanList } from "@/services/laporanService";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { hitungPeringkatPetugas, MIN_SELESAI } from "@/lib/peringkatPetugas";

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

// Helper parsing tanggal aman
const parseDate = (dStr) => {
  if (!dStr) return null;
  const clean = typeof dStr === "string" && dStr.includes(" ") && !dStr.includes("T") 
    ? dStr.replace(" ", "T") 
    : dStr;
  const d = new Date(clean);
  return isNaN(d.getTime()) ? null : d;
};

// Format durasi jam ke Hari + Jam
const formatDuration = (hours) => {
  if (!hours || hours <= 0) return "0 jam";
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days} hari ${remainingHours} jam` : `${days} hari`;
};

export default function StatistikPage() {
  const [laporanRaw, setLaporanRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter States
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [trendTab, setTrendTab] = useState("bulanan"); // "mingguan" | "bulanan" | "tahunan"
  const [rekapTab, setRekapTab] = useState("bulanan"); // "bulanan" | "tahunan"

  const fetchData = async () => {
    try {
      const res = await getLaporanList();
      const list = res.data || [];
      setLaporanRaw(list);
    } catch (error) {
      console.error("Gagal memuat data statistik:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  // 1. Ekstraksi Tahun yang Tersedia
  const availableYears = useMemo(() => {
    const set = new Set();
    set.add(currentYear);
    laporanRaw.forEach(l => {
      const d = parseDate(l.tanggal_lapor);
      if (d) set.add(d.getFullYear());
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [laporanRaw, currentYear]);

  // 2. Olah Data Metrik Utama & Ringkasan
  const summaryMetrics = useMemo(() => {
    const totalSemua = laporanRaw.length;
    
    // Laporan Bulan Ini (Kalender Saat Ini)
    const bulanIniReports = laporanRaw.filter(l => {
      const d = parseDate(l.tanggal_lapor);
      return d && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });

    // Laporan Tahun Terpilih
    const tahunTerpilihReports = laporanRaw.filter(l => {
      const d = parseDate(l.tanggal_lapor);
      return d && d.getFullYear() === Number(selectedYear);
    });

    // Total Selesai pada tahun terpilih
    const selesaiTahunIni = tahunTerpilihReports.filter(l => l.status === "selesai").length;
    const rateTahunIni = tahunTerpilihReports.length > 0 
      ? Math.round((selesaiTahunIni / tahunTerpilihReports.length) * 100) 
      : 0;

    // Rata-rata waktu penyelesaian pada tahun terpilih
    const laporanSelesai = tahunTerpilihReports.filter(l => l.status === "selesai");
    let avgHours = 0;
    if (laporanSelesai.length > 0) {
      let totalMs = 0;
      let validCount = 0;
      laporanSelesai.forEach(l => {
        const createTime = parseDate(l.tanggal_lapor);
        const finishTime = parseDate(l.tanggal_selesai);
        if (createTime && finishTime) {
          const diff = finishTime.getTime() - createTime.getTime();
          if (diff > 0) {
            totalMs += diff;
            validCount++;
          }
        }
      });
      if (validCount > 0) {
        avgHours = Math.round((totalMs / validCount) / (1000 * 60 * 60));
      }
    }

    // Dieskalasi (Prioritas Tinggi)
    const dieskalasi = laporanRaw.filter(l => l.prioritas === "tinggi").length;

    // Petugas Terbaik (penilaian adil, lihat lib/peringkatPetugas.js) & Teraktif pada tahun terpilih
    const { peringkat: peringkatPetugas, belumMemenuhi } = hitungPeringkatPetugas(tahunTerpilihReports);
    const terbaik = peringkatPetugas[0];
    const bestPetugas = terbaik ? terbaik.nama : "Belum cukup data";
    const bestMetrik = terbaik
      ? `Skor ${terbaik.skor} | ${terbaik.selesai} selesai | ${terbaik.persenTepat ?? "-"}% tepat waktu`
      : `Minimal ${MIN_SELESAI} laporan selesai di ${selectedYear}`;

    const jumlahSelesai = {};
    tahunTerpilihReports.forEach(l => {
      const nama = l.petugas?.nama || l.kategori?.petugas?.nama;
      if (nama && l.status === "selesai") jumlahSelesai[nama] = (jumlahSelesai[nama] || 0) + 1;
    });
    const [topPetugas, topCount] = Object.entries(jumlahSelesai)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ["Belum ada", 0];

    return {
      totalSemua,
      totalBulanIni: bulanIniReports.length,
      namaBulanIni: MONTH_NAMES[currentMonth],
      totalTahunTerpilih: tahunTerpilihReports.length,
      selesaiTahunIni,
      rateTahunIni,
      avgHours,
      dieskalasi,
      topPetugas,
      topCount,
      bestPetugas,
      bestMetrik,
      peringkatPetugas,
      belumMemenuhi
    };
  }, [laporanRaw, selectedYear, currentMonth, currentYear]);

  // 3. Olah Data Rekapitulasi Bulanan (12 Bulan untuk Selected Year)
  const rekapBulanan = useMemo(() => {
    const list = MONTH_NAMES.map((name, idx) => ({
      idx,
      bulan: idx + 1,
      nama: name,
      short: MONTH_SHORT[idx],
      total: 0,
      selesai: 0,
      diproses: 0,
      ditolak: 0,
      rate: 0,
      avgHours: 0,
      totalMs: 0,
      countDur: 0
    }));

    laporanRaw.forEach(l => {
      const d = parseDate(l.tanggal_lapor);
      if (!d || d.getFullYear() !== Number(selectedYear)) return;
      const m = d.getMonth();
      list[m].total += 1;

      if (l.status === "selesai") {
        list[m].selesai += 1;
        const selDate = parseDate(l.tanggal_selesai);
        if (selDate) {
          const dur = selDate.getTime() - d.getTime();
          if (dur > 0) {
            list[m].totalMs += dur;
            list[m].countDur += 1;
          }
        }
      } else if (l.status === "ditolak") {
        list[m].ditolak += 1;
      } else {
        list[m].diproses += 1;
      }
    });

    list.forEach(item => {
      item.rate = item.total > 0 ? Math.round((item.selesai / item.total) * 100) : 0;
      if (item.countDur > 0) {
        item.avgHours = Math.round((item.totalMs / item.countDur) / (1000 * 60 * 60));
      }
    });

    return list;
  }, [laporanRaw, selectedYear]);

  // Grand Total untuk Rekap Bulanan
  const totalRekapBulanan = useMemo(() => {
    const sum = rekapBulanan.reduce(
      (acc, curr) => ({
        total: acc.total + curr.total,
        selesai: acc.selesai + curr.selesai,
        diproses: acc.diproses + curr.diproses,
        ditolak: acc.ditolak + curr.ditolak,
        totalMs: acc.totalMs + curr.totalMs,
        countDur: acc.countDur + curr.countDur,
      }),
      { total: 0, selesai: 0, diproses: 0, ditolak: 0, totalMs: 0, countDur: 0 }
    );
    const rate = sum.total > 0 ? Math.round((sum.selesai / sum.total) * 100) : 0;
    const avgHours = sum.countDur > 0 ? Math.round((sum.totalMs / sum.countDur) / (1000 * 60 * 60)) : 0;
    return { ...sum, rate, avgHours };
  }, [rekapBulanan]);

  // 4. Olah Data Rekapitulasi Tahunan (Multi-Tahun)
  const rekapTahunan = useMemo(() => {
    const yearlyMap = {};
    availableYears.forEach(y => {
      yearlyMap[y] = {
        tahun: y,
        total: 0,
        selesai: 0,
        diproses: 0,
        ditolak: 0,
        rate: 0,
        avgHours: 0,
        totalMs: 0,
        countDur: 0
      };
    });

    laporanRaw.forEach(l => {
      const d = parseDate(l.tanggal_lapor);
      if (!d) return;
      const y = d.getFullYear();
      if (!yearlyMap[y]) {
        yearlyMap[y] = {
          tahun: y,
          total: 0,
          selesai: 0,
          diproses: 0,
          ditolak: 0,
          rate: 0,
          avgHours: 0,
          totalMs: 0,
          countDur: 0
        };
      }
      yearlyMap[y].total += 1;
      if (l.status === "selesai") {
        yearlyMap[y].selesai += 1;
        const selDate = parseDate(l.tanggal_selesai);
        if (selDate) {
          const dur = selDate.getTime() - d.getTime();
          if (dur > 0) {
            yearlyMap[y].totalMs += dur;
            yearlyMap[y].countDur += 1;
          }
        }
      } else if (l.status === "ditolak") {
        yearlyMap[y].ditolak += 1;
      } else {
        yearlyMap[y].diproses += 1;
      }
    });

    return Object.values(yearlyMap)
      .map(item => {
        const rate = item.total > 0 ? Math.round((item.selesai / item.total) * 100) : 0;
        const avgHours = item.countDur > 0 ? Math.round((item.totalMs / item.countDur) / (1000 * 60 * 60)) : 0;
        return { ...item, rate, avgHours };
      })
      .sort((a, b) => b.tahun - a.tahun);
  }, [laporanRaw, availableYears]);

  // 5. Olah Data Tren Mingguan (Senin - Minggu bulan ini)
  const dataTrenMingguan = useMemo(() => {
    const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const map = { "Senin": 0, "Selasa": 0, "Rabu": 0, "Kamis": 0, "Jumat": 0, "Sabtu": 0, "Minggu": 0 };
    
    laporanRaw.forEach(l => {
      const d = parseDate(l.tanggal_lapor);
      if (d && d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        const dayName = days[d.getDay()];
        if (map[dayName] !== undefined) {
          map[dayName]++;
        }
      }
    });

    return ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"].map(k => ({
      name: k,
      laporan: map[k]
    }));
  }, [laporanRaw, currentMonth, currentYear]);

  // 6. Olah Data Kategori
  const dataKategori = useMemo(() => {
    const katMap = {};
    laporanRaw.forEach(l => {
      const k = l.kategori?.nama_kategori || "Umum";
      katMap[k] = (katMap[k] || 0) + 1;
    });
    return Object.keys(katMap)
      .map(k => ({ name: k, total: katMap[k] }))
      .sort((a, b) => b.total - a.total);
  }, [laporanRaw]);

  // 7. Status evaluasi per periode (dipakai tabel layar dan file unduhan)
  const statusBulan = (b) => {
    if (b.total === 0) return "Tidak Ada Laporan";
    if (Number(selectedYear) === currentYear && b.idx === currentMonth) return "Sedang Berjalan";
    if (b.rate >= 80) return "Optimal";
    if (b.rate >= 50) return "Cukup Baik";
    return "Perlu Evaluasi";
  };
  const statusTahun = (y) => (y.rate >= 80 ? "Optimal" : y.rate >= 50 ? "Cukup Baik" : "Perlu Evaluasi");

  // 8. Data laporan yang diunduh (Excel & PDF memakai data yang sama dengan tabel di layar)
  const buatDataUnduh = (type) => {
    const isBulanan = type === "bulanan";
    const now = new Date();
    const tanggalCetak = now.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) +
      ", " + now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) + " WIB";
    const durasi = (jam, ada) => (ada ? formatDuration(jam) : "-");
    const kolomData = [
      { header: "Total Masuk", key: "total", lebar: 12, tipe: "angka" },
      { header: "Selesai", key: "selesai", lebar: 10, tipe: "angka" },
      { header: "Sedang Diproses", key: "diproses", lebar: 12, tipe: "angka" },
      { header: "Ditolak", key: "ditolak", lebar: 10, tipe: "angka" },
      { header: "Tingkat Penyelesaian", key: "rate", lebar: 14, tipe: "persen" },
      { header: "Rata-rata Waktu Selesai", key: "durasi", lebar: 20, tipe: "teks" },
      { header: "Status Evaluasi", key: "status", lebar: 18, tipe: "teks" },
    ];
    const ringkas = (x) => ({ total: x.total, selesai: x.selesai, diproses: x.diproses, ditolak: x.ditolak, rate: x.rate / 100 });

    const ringkasan = isBulanan
      ? [
          ["Total Pengaduan Masuk", totalRekapBulanan.total, `Seluruh laporan fasilitas tahun ${selectedYear}`],
          ["Pengaduan Selesai", totalRekapBulanan.selesai, "Berhasil ditangani petugas"],
          ["Sedang Diproses", totalRekapBulanan.diproses, "Dalam tahap pengerjaan"],
          ["Pengaduan Ditolak", totalRekapBulanan.ditolak, "Ditolak / tidak relevan"],
          ["Tingkat Penyelesaian", `${totalRekapBulanan.rate}%`, "Persentase laporan yang selesai"],
          ["Rata-rata Waktu Selesai", durasi(totalRekapBulanan.avgHours, totalRekapBulanan.countDur > 0), "Dari laporan masuk sampai selesai"],
          ["Laporan Prioritas Tinggi", summaryMetrics.dieskalasi, "Prioritas tinggi / risiko SLA"],
          ["Petugas Terbaik", summaryMetrics.bestPetugas, summaryMetrics.bestMetrik],
          ["Petugas Teraktif", summaryMetrics.topPetugas, `Menyelesaikan ${summaryMetrics.topCount} laporan`],
        ]
      : [
          ["Total Seluruh Laporan", summaryMetrics.totalSemua, "Akumulasi laporan dari seluruh tahun"],
          ["Total Laporan Selesai", laporanRaw.filter(l => l.status === "selesai").length, "Telah tuntas dikerjakan"],
          ["Laporan Prioritas Tinggi", laporanRaw.filter(l => l.prioritas === "tinggi").length, "Laporan prioritas tinggi tercatat"],
        ];

    return {
      namaFile: isBulanan ? `Laporan_Bulanan_SiLapor_${selectedYear}` : "Laporan_Tahunan_SiLapor",
      judul: isBulanan ? `Laporan Rekapitulasi Pengaduan Bulanan Tahun ${selectedYear}` : "Laporan Rekapitulasi Pengaduan Tahunan",
      periode: isBulanan ? `Periode: Januari - Desember ${selectedYear}` : "Periode: seluruh tahun",
      tanggalCetak,
      kolom: [
        { header: "No", key: "no", lebar: 6, tipe: "angka" },
        isBulanan
          ? { header: "Bulan", key: "periode", lebar: 14, tipe: "teks" }
          : { header: "Tahun", key: "periode", lebar: 10, tipe: "angka" },
        ...kolomData,
      ],
      baris: isBulanan
        ? rekapBulanan.map((b, i) => ({ no: i + 1, periode: b.nama, ...ringkas(b), durasi: durasi(b.avgHours, b.countDur > 0), status: statusBulan(b) }))
        : rekapTahunan.map((y, i) => ({ no: i + 1, periode: y.tahun, ...ringkas(y), durasi: durasi(y.avgHours, y.countDur > 0), status: statusTahun(y) })),
      total: isBulanan
        ? { no: "", periode: "TOTAL", ...ringkas(totalRekapBulanan), durasi: durasi(totalRekapBulanan.avgHours, totalRekapBulanan.countDur > 0), status: "" }
        : null,
      ringkasan,
      // Peringkat petugas selalu untuk tahun terpilih
      peringkat: summaryMetrics.peringkatPetugas,
      belumMemenuhi: summaryMetrics.belumMemenuhi,
      keteranganPenilaian: [
        `Periode penilaian: tahun ${selectedYear}. Petugas dinilai bila menyelesaikan minimal ${MIN_SELESAI} laporan; laporan ditolak tidak dihitung.`,
        "Skor akhir = 40% ketepatan waktu + 30% kepuasan pelapor + 30% produktivitas (skala 0-100).",
        "Ketepatan waktu: laporan selesai sebelum tenggat dibanding semua laporan bertenggat, termasuk laporan terbuka yang sudah lewat tenggat. Laporan tanpa tenggat tidak dihitung. Nilai dihaluskan agar data sedikit tidak langsung 0% atau 100%.",
        "Kepuasan pelapor: rata-rata rating yang disesuaikan dengan jumlah rating, sehingga sedikit rating ditarik ke rata-rata seluruh petugas. Petugas tanpa rating mendapat nilai rata-rata.",
        "Produktivitas: jumlah laporan selesai dibanding petugas dengan laporan selesai terbanyak.",
        "Bila skor sama, diutamakan ketepatan waktu lebih tinggi, lalu laporan selesai lebih banyak.",
      ],
    };
  };

  const [sedangMengunduh, setSedangMengunduh] = useState(null);
  const handleUnduh = async (format, type) => {
    setSedangMengunduh(format);
    try {
      const { unduhExcel, unduhPdf } = await import("@/lib/exportLaporan");
      await (format === "pdf" ? unduhPdf : unduhExcel)(buatDataUnduh(type));
    } catch (error) {
      console.error("Gagal membuat file laporan:", error);
      toast.error("Gagal membuat file laporan. Silakan coba lagi.");
    } finally {
      setSedangMengunduh(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse max-w-[1240px] mx-auto pb-10">
        <div className="h-10 bg-white/50 dark:bg-slate-800/50 rounded w-1/4"></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map(i => <div key={i} className="h-28 bg-white/50 dark:bg-slate-800/50 rounded-xl"></div>)}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="h-84 bg-white/50 dark:bg-slate-800/50 rounded-xl"></div>
          <div className="h-84 bg-white/50 dark:bg-slate-800/50 rounded-xl"></div>
        </div>
        <div className="h-96 bg-white/50 dark:bg-slate-800/50 rounded-xl"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-[1240px] mx-auto pb-16 print:p-0 print:max-w-none">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/50 dark:border-slate-800/60 pb-6 print:border-none">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Statistik & Kinerja
            </h1>
            <Badge variant="outline" className="text-xs bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20">
              Admin Analytics
            </Badge>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Pantau efektivitas fasilitas kampus, SLA perbaikan, dan rekapitulasi laporan bulanan & tahunan.
          </p>
        </div>

        {/* Global Controls & Filters */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {/* Tahun Selector */}
          <div className="flex items-center gap-1.5 bg-white/70 dark:bg-slate-800/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
            <Calendar className="w-4 h-4 text-indigo-500" />
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tahun:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Pilih Tahun Laporan"
              className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
            >
              {availableYears.map(y => (
                <option key={y} value={y} className="dark:bg-slate-900 dark:text-slate-100">{y}</option>
              ))}
            </select>
          </div>

          {/* Tombol Refresh */}
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title="Muat Ulang Data"
            className="p-2 rounded-lg bg-white/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-indigo-500" : ""}`} />
          </button>

          {/* Tombol Cetak */}
          <button
            onClick={handlePrint}
            title="Cetak Halaman Laporan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors shadow-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>

          {/* Tombol Unduh Excel (.xlsx) */}
          <button
            onClick={() => handleUnduh("excel", rekapTab)}
            disabled={!!sedangMengunduh}
            title="Unduh laporan Excel (.xlsx) yang sudah rapi"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs hover:shadow-emerald-500/25 transition-all active:scale-95 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{sedangMengunduh === "excel" ? "Menyiapkan..." : `Excel (${rekapTab === "bulanan" ? `Bulanan ${selectedYear}` : "Tahunan"})`}</span>
          </button>

          {/* Tombol Unduh PDF */}
          <button
            onClick={() => handleUnduh("pdf", rekapTab)}
            disabled={!!sedangMengunduh}
            title="Unduh laporan PDF siap cetak"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs hover:shadow-rose-500/25 transition-all active:scale-95 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{sedangMengunduh === "pdf" ? "Menyiapkan..." : "PDF"}</span>
          </button>
        </div>
      </div>

      {/* 1. TOP STATS CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Card 1: Total Laporan Bulan Ini */}
        <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-white/50 dark:border-slate-700/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bulan Ini
              </CardTitle>
              <Calendar className="w-4 h-4 text-indigo-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-slate-800 dark:text-slate-100">
              {summaryMetrics.totalBulanIni}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Periode {summaryMetrics.namaBulanIni} {currentYear}
            </p>
          </CardContent>
        </Card>

        {/* Card 2: Total Laporan Tahun Terpilih */}
        <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-indigo-200/50 dark:border-indigo-900/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-indigo-500/10">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Tahun {selectedYear}
              </CardTitle>
              <Layers className="w-4 h-4 text-indigo-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
              {summaryMetrics.totalTahunTerpilih}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>{summaryMetrics.selesaiTahunIni} Selesai</span>
              <span>•</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{summaryMetrics.rateTahunIni}% Rate</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Rata-rata Waktu Selesai */}
        <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-white/50 dark:border-slate-700/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Waktu Selesai
              </CardTitle>
              <Clock className="w-4 h-4 text-blue-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-slate-800 dark:text-slate-100">
              {formatDuration(summaryMetrics.avgHours)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Rata-rata waktu selesai {selectedYear}
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Laporan Dieskalasi */}
        <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-rose-200/50 dark:border-rose-900/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-rose-500/15">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Dieskalasi
              </CardTitle>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400">
              {summaryMetrics.dieskalasi}
            </div>
            <p className="text-xs text-rose-500/80 dark:text-rose-400/80 mt-1 font-medium">
              Laporan prioritas tinggi / SLA
            </p>
          </CardContent>
        </Card>

        {/* Card 5: Petugas Terbaik */}
        <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-amber-200/50 dark:border-amber-900/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-amber-500/15">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-500">
                Petugas Terbaik
              </CardTitle>
              <Award className="w-4 h-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-slate-800 dark:text-slate-100 truncate" title={summaryMetrics.bestPetugas}>
              {summaryMetrics.bestPetugas}
            </div>
            <p
              className="text-xs text-amber-600/90 dark:text-amber-400/90 mt-1 font-medium truncate"
              title="Skor = 40% ketepatan waktu + 30% kepuasan pelapor + 30% produktivitas. Rincian peringkat ada di file Excel/PDF."
            >
              {summaryMetrics.bestMetrik}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2. CHARTS SECTION (Tren Berkala + Distribusi Kategori) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Chart: Tren Laporan Dinamis (Mingguan / Bulanan / Tahunan) */}
        <Card className="lg:col-span-7 bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-white/50 dark:border-slate-700/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
            <div>
              <CardTitle className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-500" />
                Tren Laporan Fasilitas
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {trendTab === "mingguan" && "Volume pengaduan harian pada bulan berjalan"}
                {trendTab === "bulanan" && `Statistik 12 bulan sepanjang tahun ${selectedYear}`}
                {trendTab === "tahunan" && "Perbandingan volume laporan antar tahun"}
              </CardDescription>
            </div>

            {/* Toggle Mode Periode Grafik */}
            <div className="inline-flex p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-lg border border-slate-200/50 dark:border-slate-700/50 text-xs font-semibold">
              <button
                onClick={() => setTrendTab("mingguan")}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  trendTab === "mingguan" 
                    ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs" 
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Mingguan
              </button>
              <button
                onClick={() => setTrendTab("bulanan")}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  trendTab === "bulanan" 
                    ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs" 
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Bulanan ({selectedYear})
              </button>
              <button
                onClick={() => setTrendTab("tahunan")}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  trendTab === "tahunan" 
                    ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs" 
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Tahunan
              </button>
            </div>
          </CardHeader>

          <CardContent className="h-[320px] pt-4">
            {/* VIEW MINGGUAN */}
            {trendTab === "mingguan" && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dataTrenMingguan}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.15)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: "rgba(15, 23, 42, 0.9)", backdropFilter: "blur(8px)", borderColor: "rgba(255,255,255,0.1)", color: "#fff", borderRadius: "8px", fontWeight: "bold" }} 
                  />
                  <Line 
                    type="monotone" 
                    dataKey="laporan" 
                    name="Laporan Masuk"
                    stroke="#f97316" 
                    strokeWidth={3} 
                    dot={{ r: 4, fill: "#f97316", strokeWidth: 2, stroke: "#fff" }} 
                    activeDot={{ r: 6, fill: "#f97316" }} 
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            {/* VIEW BULANAN (12 Bulan) */}
            {trendTab === "bulanan" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rekapBulanan} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.15)" />
                  <XAxis dataKey="short" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: "rgba(15, 23, 42, 0.9)", backdropFilter: "blur(8px)", borderColor: "rgba(255,255,255,0.1)", color: "#fff", borderRadius: "8px", fontWeight: "bold" }} 
                  />
                  <Legend verticalAlign="top" height={36} iconType="circle" />
                  <Bar dataKey="total" name="Total Masuk" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="selesai" name="Selesai Ditangani" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="diproses" name="Sedang Proses" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {/* VIEW TAHUNAN */}
            {trendTab === "tahunan" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...rekapTahunan].reverse()} barGap={8}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.15)" />
                  <XAxis dataKey="tahun" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontWeight: 500, fontSize: 12 }} />
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: "rgba(15, 23, 42, 0.9)", backdropFilter: "blur(8px)", borderColor: "rgba(255,255,255,0.1)", color: "#fff", borderRadius: "8px", fontWeight: "bold" }} 
                  />
                  <Legend verticalAlign="top" height={36} iconType="circle" />
                  <Bar dataKey="total" name="Total Pengaduan" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="selesai" name="Selesai Ditangani" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="ditolak" name="Ditolak" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Right Chart: Kategori Kerusakan */}
        <Card className="lg:col-span-5 bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-white/50 dark:border-slate-700/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-500" />
              Laporan per Kategori
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
              Distribusi jenis kerusakan fasilitas kampus
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[320px] pt-4">
            {dataKategori.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dataKategori} layout="vertical" margin={{ left: 10, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(148, 163, 184, 0.15)" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    width={100}
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: "#64748b", fontSize: 11, fontWeight: 500 }} 
                  />
                  <RechartsTooltip 
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} 
                    contentStyle={{ backgroundColor: "rgba(15, 23, 42, 0.9)", backdropFilter: "blur(8px)", borderColor: "rgba(255,255,255,0.1)", color: "#fff", borderRadius: "8px", fontWeight: "bold" }} 
                  />
                  <Bar dataKey="total" name="Total Laporan" fill="#4f46e5" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-slate-500 dark:text-slate-400 font-medium text-sm">
                Belum ada data laporan
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3. DEDICATED REKAPITULASI REPORT SECTION (Laporan Bulanan & Tahunan) */}
      <Card className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border-white/50 dark:border-slate-700/50 shadow-[0_8px_30px_rgba(0,0,0,0.04)] overflow-hidden">
        <CardHeader className="border-b border-slate-200/50 dark:border-slate-800/60 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-indigo-500" />
                <CardTitle className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Tabel Rekapitulasi Laporan Berkala
                </CardTitle>
              </div>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Data resmi agregasi bulanan & tahunan untuk pelaporan pertanggungjawaban fasilitas kampus.
              </CardDescription>
            </div>

            {/* Tab Switcher & Export */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 bg-slate-100/90 dark:bg-slate-800/90 rounded-lg border border-slate-200/50 dark:border-slate-700/50 text-xs font-semibold">
                <button
                  onClick={() => setRekapTab("bulanan")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                    rekapTab === "bulanan"
                      ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Rekap Bulanan ({selectedYear})</span>
                </button>
                <button
                  onClick={() => setRekapTab("tahunan")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                    rekapTab === "tahunan"
                      ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Rekap Tahunan (Semua)</span>
                </button>
              </div>

              {/* Tombol Unduh Excel (.xlsx) */}
              <button
                onClick={() => handleUnduh("excel", rekapTab)}
                disabled={!!sedangMengunduh}
                title="Unduh laporan Excel (.xlsx) yang sudah rapi"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{sedangMengunduh === "excel" ? "Menyiapkan..." : "Unduh Excel"}</span>
              </button>

              {/* Tombol Unduh PDF */}
              <button
                onClick={() => handleUnduh("pdf", rekapTab)}
                disabled={!!sedangMengunduh}
                title="Unduh laporan PDF siap cetak"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{sedangMengunduh === "pdf" ? "Menyiapkan..." : "Unduh PDF"}</span>
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            {rekapTab === "bulanan" ? (
              /* TABEL REKAP BULANAN */
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100/50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 text-xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">No</th>
                    <th className="py-3 px-4">Bulan</th>
                    <th className="py-3 px-4 text-center">Total Masuk</th>
                    <th className="py-3 px-4 text-center">Selesai</th>
                    <th className="py-3 px-4 text-center">Dalam Proses</th>
                    <th className="py-3 px-4 text-center">Ditolak</th>
                    <th className="py-3 px-4 text-center">Tingkat Penyelesaian</th>
                    <th className="py-3 px-4 text-center">Rata-rata Waktu</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/40 text-slate-800 dark:text-slate-200 text-xs">
                  {rekapBulanan.map((b, idx) => {
                    const isCurrent = Number(selectedYear) === currentYear && b.idx === currentMonth;
                    return (
                      <tr 
                        key={b.idx}
                        className={`hover:bg-slate-500/5 dark:hover:bg-slate-700/20 transition-colors ${
                          isCurrent ? "bg-indigo-50/40 dark:bg-indigo-950/20 font-medium" : ""
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          {b.nama}
                          {isCurrent && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                              Berjalan
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800 dark:text-slate-100">
                          {b.total}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                            {b.selesai}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                            {b.diproses}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                            {b.ditolak}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-16 bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-full rounded-full transition-all"
                                style={{ width: `${b.rate}%` }}
                              />
                            </div>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 w-8 text-right">
                              {b.rate}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center text-slate-600 dark:text-slate-400 font-mono">
                          {b.countDur > 0 ? formatDuration(b.avgHours) : "-"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {b.total === 0 ? (
                            <span className="text-slate-400">Tidak ada laporan</span>
                          ) : b.rate >= 80 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Optimal
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                              <Clock className="w-3.5 h-3.5" /> Berlangsung
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-bold text-xs text-slate-900 dark:text-slate-100 border-t-2 border-slate-300 dark:border-slate-700">
                    <td colSpan={2} className="py-3.5 px-4 uppercase tracking-wider">
                      TOTAL TAHUN {selectedYear}
                    </td>
                    <td className="py-3.5 px-4 text-center font-extrabold text-indigo-600 dark:text-indigo-400 text-sm">
                      {totalRekapBulanan.total}
                    </td>
                    <td className="py-3.5 px-4 text-center text-emerald-600 dark:text-emerald-400 text-sm">
                      {totalRekapBulanan.selesai}
                    </td>
                    <td className="py-3.5 px-4 text-center text-amber-600 dark:text-amber-400 text-sm">
                      {totalRekapBulanan.diproses}
                    </td>
                    <td className="py-3.5 px-4 text-center text-rose-600 dark:text-rose-400 text-sm">
                      {totalRekapBulanan.ditolak}
                    </td>
                    <td className="py-3.5 px-4 text-center text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      {totalRekapBulanan.rate}%
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                      {totalRekapBulanan.countDur > 0 ? formatDuration(totalRekapBulanan.avgHours) : "-"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        Akumulasi
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            ) : (
              /* TABEL REKAP TAHUNAN */
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100/50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 text-xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">No</th>
                    <th className="py-3 px-4">Tahun</th>
                    <th className="py-3 px-4 text-center">Total Pengaduan</th>
                    <th className="py-3 px-4 text-center">Selesai</th>
                    <th className="py-3 px-4 text-center">Sedang Proses</th>
                    <th className="py-3 px-4 text-center">Ditolak</th>
                    <th className="py-3 px-4 text-center">Tingkat Penyelesaian</th>
                    <th className="py-3 px-4 text-center">Rata-rata Waktu Selesai</th>
                    <th className="py-3 px-4 text-right">Status Evaluasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/40 text-slate-800 dark:text-slate-200 text-xs">
                  {rekapTahunan.map((y, idx) => {
                    const isSelected = y.tahun === Number(selectedYear);
                    return (
                      <tr 
                        key={y.tahun}
                        className={`hover:bg-slate-500/5 dark:hover:bg-slate-700/20 transition-colors ${
                          isSelected ? "bg-indigo-50/40 dark:bg-indigo-950/20 font-medium" : ""
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          Tahun {y.tahun}
                          {y.tahun === currentYear && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                              Tahun Ini
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                          {y.total}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                            {y.selesai}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                            {y.diproses}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                            {y.ditolak}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-20 bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-full rounded-full transition-all"
                                style={{ width: `${y.rate}%` }}
                              />
                            </div>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 w-9 text-right">
                              {y.rate}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {formatDuration(y.avgHours)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {y.rate >= 80 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Sangat Baik
                            </span>
                          ) : y.rate >= 50 ? (
                            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Cukup Baik
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" /> Perlu Evaluasi
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
