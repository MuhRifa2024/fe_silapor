// Penilaian Petugas Terbaik.
// Skor 0-100 = 40% ketepatan waktu + 30% kepuasan pelapor + 30% produktivitas.
export const BOBOT = { ketepatan: 0.4, kepuasan: 0.3, produktivitas: 0.3 };

// Petugas baru dinilai setelah menyelesaikan minimal sejumlah laporan pada periode itu.
export const MIN_SELESAI = 3;

// Jumlah rating "bayangan" bernilai rata-rata umum (rata-rata Bayes): petugas dengan sedikit rating
// ditarik ke rata-rata seluruh petugas, sehingga satu bintang 5 tidak mengalahkan banyak rating bagus.
const RATING_BAYANGAN = 5;

const toDate = (v) => {
  if (!v) return null;
  const d = new Date(typeof v === "string" ? v.replace(" ", "T") : v);
  return isNaN(d.getTime()) ? null : d;
};

/**
 * @param {Array} laporan daftar laporan pada periode yang dinilai
 * @param {Date} sekarang waktu acuan untuk laporan terbuka yang sudah lewat tenggat
 * @returns {{ peringkat: Array, belumMemenuhi: Array }}
 */
export function hitungPeringkatPetugas(laporan, sekarang = new Date()) {
  const per = {};
  for (const l of laporan) {
    const nama = l.petugas?.nama || l.kategori?.petugas?.nama;
    if (!nama || l.status === "ditolak") continue;
    const p = (per[nama] ??= { nama, selesai: 0, ratings: [], dinilaiWaktu: 0, tepatWaktu: 0 });
    const tenggat = toDate(l.tenggat_waktu);

    if (l.status === "selesai") {
      p.selesai += 1;
      if (l.rating > 0) p.ratings.push(Number(l.rating));
      const selesai = toDate(l.tanggal_selesai);
      if (tenggat && selesai) {
        p.dinilaiWaktu += 1;
        if (selesai <= tenggat) p.tepatWaktu += 1;
      }
    } else if (tenggat && tenggat < sekarang) {
      // Masih terbuka padahal sudah lewat tenggat: dihitung terlambat
      p.dinilaiWaktu += 1;
    }
    // Laporan tanpa tenggat waktu tidak ikut menilai ketepatan waktu
  }

  const semua = Object.values(per);
  const semuaRating = semua.flatMap((p) => p.ratings);
  const ratingUmum = semuaRating.length ? semuaRating.reduce((a, b) => a + b, 0) / semuaRating.length : 3;

  const memenuhi = semua.filter((p) => p.selesai >= MIN_SELESAI);
  const maksSelesai = Math.max(1, ...memenuhi.map((p) => p.selesai));

  const nilai = (p) => {
    const jumlahRating = p.ratings.reduce((a, b) => a + b, 0);
    const ratingRata = p.ratings.length ? jumlahRating / p.ratings.length : null;
    const ratingDisesuaikan = (RATING_BAYANGAN * ratingUmum + jumlahRating) / (RATING_BAYANGAN + p.ratings.length);
    const kepuasan = (ratingDisesuaikan - 1) / 4; // skala bintang 1-5 menjadi 0-1
    // Penghalusan Laplace: data sedikit tidak langsung bernilai 0% atau 100%
    const ketepatan = (p.tepatWaktu + 1) / (p.dinilaiWaktu + 2);
    const produktivitas = p.selesai / maksSelesai;
    const skor = 100 * (BOBOT.ketepatan * ketepatan + BOBOT.kepuasan * kepuasan + BOBOT.produktivitas * produktivitas);
    return {
      nama: p.nama,
      selesai: p.selesai,
      jumlahRating: p.ratings.length,
      ratingRata,
      tepatWaktu: p.tepatWaktu,
      dinilaiWaktu: p.dinilaiWaktu,
      persenTepat: p.dinilaiWaktu ? Math.round((p.tepatWaktu / p.dinilaiWaktu) * 100) : null,
      nilaiKetepatan: Math.round(ketepatan * 100),
      nilaiKepuasan: Math.round(kepuasan * 100),
      nilaiProduktivitas: Math.round(produktivitas * 100),
      skor: Math.round(skor * 10) / 10,
    };
  };

  const peringkat = memenuhi
    .map(nilai)
    .sort((a, b) => b.skor - a.skor || b.nilaiKetepatan - a.nilaiKetepatan || b.selesai - a.selesai || a.nama.localeCompare(b.nama))
    .map((p, i) => ({ ...p, peringkat: i + 1 }));

  const belumMemenuhi = semua
    .filter((p) => p.selesai < MIN_SELESAI)
    .map((p) => ({ nama: p.nama, selesai: p.selesai }))
    .sort((a, b) => b.selesai - a.selesai || a.nama.localeCompare(b.nama));

  return { peringkat, belumMemenuhi };
}
