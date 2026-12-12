// Unduhan laporan rekapitulasi yang sudah rapi: Excel (.xlsx asli) dan PDF.
// Library dimuat hanya saat tombol unduh diklik agar halaman Statistik tetap ringan.
//
// Bentuk data:
// {
//   namaFile, judul, periode, tanggalCetak,
//   kolom: [{ header, key, lebar, tipe: "angka" | "persen" | "teks" }],
//   baris: [{ [key]: nilai }], total: { [key]: nilai } | null,
//   ringkasan: [[indikator, nilai, keterangan]],
//   peringkat: [...hasil hitungPeringkatPetugas], belumMemenuhi: [...], keteranganPenilaian: [teks]
// }

const UNGU = "4338CA";
const UNGU_MUDA = "E0E7FF";
const ABU_GARIS = "CBD5E1";
const ABU_SELANG = "F8FAFC";

const KOLOM_PERINGKAT = [
  { header: "Peringkat", key: "peringkat", lebar: 11, tipe: "angka" },
  { header: "Nama Petugas", key: "nama", lebar: 26, tipe: "teks" },
  { header: "Skor Akhir (0-100)", key: "skor", lebar: 16, tipe: "angka" },
  { header: "Nilai Ketepatan Waktu (40%)", key: "nilaiKetepatan", lebar: 18, tipe: "angka" },
  { header: "Nilai Kepuasan (30%)", key: "nilaiKepuasan", lebar: 16, tipe: "angka" },
  { header: "Nilai Produktivitas (30%)", key: "nilaiProduktivitas", lebar: 17, tipe: "angka" },
  { header: "Laporan Selesai", key: "selesai", lebar: 14, tipe: "angka" },
  { header: "Tepat Waktu", key: "tepatWaktuTeks", lebar: 16, tipe: "teks" },
  { header: "Rating Rata-rata", key: "ratingTeks", lebar: 18, tipe: "teks" },
];

const barisPeringkat = (peringkat) =>
  peringkat.map((p) => ({
    ...p,
    tepatWaktuTeks: p.dinilaiWaktu ? `${p.tepatWaktu}/${p.dinilaiWaktu} (${p.persenTepat}%)` : "Belum ada tenggat",
    ratingTeks: p.ratingRata ? `${p.ratingRata.toFixed(1)} dari ${p.jumlahRating} rating` : "Belum ada rating",
  }));

const teksSel = (kol, v) => {
  if (v === "") return "";
  if (v === null || v === undefined) return "-";
  if (kol.tipe === "persen") return `${Math.round(v * 100)}%`;
  return String(v);
};

function unduhBlob(blob, namaFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─────────────────────────────── EXCEL ───────────────────────────────

function tabelExcel(ws, { judul, sub, kolom, baris, total, mulaiBaris = 1 }) {
  ws.columns = kolom.map((k) => ({ key: k.key, width: k.lebar }));
  const n = kolom.length;
  let r = mulaiBaris;

  ws.mergeCells(r, 1, r, n);
  ws.getCell(r, 1).value = judul;
  ws.getCell(r, 1).font = { bold: true, size: 14, color: { argb: "FF" + UNGU } };
  r += 1;
  for (const s of sub) {
    ws.mergeCells(r, 1, r, n);
    ws.getCell(r, 1).value = s;
    ws.getCell(r, 1).font = { size: 10, color: { argb: "FF475569" } };
    r += 1;
  }
  r += 1;

  const garis = { style: "thin", color: { argb: "FF" + ABU_GARIS } };
  const border = { top: garis, left: garis, bottom: garis, right: garis };

  const header = ws.getRow(r);
  kolom.forEach((k, i) => {
    const c = header.getCell(i + 1);
    c.value = k.header;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + UNGU } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    c.border = border;
  });
  header.height = 32;
  const barisHeader = r;
  r += 1;

  const isiBaris = (data, gaya) => {
    const row = ws.getRow(r);
    kolom.forEach((k, i) => {
      const c = row.getCell(i + 1);
      const v = data[k.key];
      c.value = v === null || v === undefined ? "-" : v;
      if (v === "") c.value = null;
      if (k.tipe === "persen" && typeof v === "number") c.numFmt = "0%";
      c.alignment = { vertical: "middle", horizontal: k.tipe === "teks" ? "left" : "center", wrapText: true };
      c.border = border;
      if (gaya.isi) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + gaya.isi } };
      if (gaya.tebal) c.font = { bold: true };
    });
    r += 1;
  };
  baris.forEach((b, i) => isiBaris(b, { isi: i % 2 ? ABU_SELANG : null }));
  if (total) isiBaris(total, { isi: UNGU_MUDA, tebal: true });

  return { barisHeader, barisAkhir: r - 1 };
}

export async function unduhExcel(data) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "SiLapor";
  wb.created = new Date();
  const sub = [data.periode, `Tanggal ekspor: ${data.tanggalCetak}`];
  const cetak = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  const ws1 = wb.addWorksheet("Rekapitulasi", { pageSetup: cetak });
  const t1 = tabelExcel(ws1, { judul: data.judul, sub, kolom: data.kolom, baris: data.baris, total: data.total });
  ws1.views = [{ state: "frozen", ySplit: t1.barisHeader }];

  const ws2 = wb.addWorksheet("Ringkasan Kinerja", { pageSetup: cetak });
  tabelExcel(ws2, {
    judul: "Ringkasan Indikator Kinerja",
    sub,
    kolom: [
      { header: "Indikator", key: "a", lebar: 32, tipe: "teks" },
      { header: "Nilai", key: "b", lebar: 22, tipe: "teks" },
      { header: "Keterangan", key: "c", lebar: 58, tipe: "teks" },
    ],
    baris: data.ringkasan.map(([a, b, c]) => ({ a, b: String(b), c })),
  });

  const ws3 = wb.addWorksheet("Peringkat Petugas", { pageSetup: cetak });
  const t3 = tabelExcel(ws3, {
    judul: "Peringkat Petugas",
    sub,
    kolom: KOLOM_PERINGKAT,
    baris: barisPeringkat(data.peringkat),
  });
  let r = t3.barisAkhir + 2;
  if (!data.peringkat.length) {
    ws3.getCell(r, 1).value = "Belum ada petugas yang memenuhi syarat penilaian pada periode ini.";
    r += 2;
  }
  if (data.belumMemenuhi.length) {
    ws3.getCell(r, 1).value =
      "Belum dinilai (kurang dari batas minimal laporan selesai): " +
      data.belumMemenuhi.map((p) => `${p.nama} (${p.selesai})`).join(", ");
    ws3.getCell(r, 1).font = { italic: true, color: { argb: "FF64748B" } };
    r += 2;
  }
  ws3.getCell(r, 1).value = "Cara penilaian:";
  ws3.getCell(r, 1).font = { bold: true };
  for (const teks of data.keteranganPenilaian) {
    r += 1;
    ws3.getCell(r, 1).value = `• ${teks}`;
  }

  const buffer = await wb.xlsx.writeBuffer();
  unduhBlob(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${data.namaFile}.xlsx`
  );
}

// ──────────────────────────────── PDF ────────────────────────────────

export async function unduhPdf(data) {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const lebarHalaman = doc.internal.pageSize.getWidth();
  const tinggiHalaman = doc.internal.pageSize.getHeight();
  const kiri = 14;

  const ungu = [67, 56, 202];
  const gaya = {
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2, valign: "middle" },
    headStyles: { fillColor: ungu, textColor: 255, fontStyle: "bold", halign: "center" },
    footStyles: { fillColor: [224, 231, 255], textColor: [30, 27, 75], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: kiri, right: kiri, top: 18, bottom: 16 },
  };
  const rataKolom = (kolom) =>
    Object.fromEntries(kolom.map((k, i) => [i, { halign: k.tipe === "teks" ? "left" : "center" }]));
  const subjudul = (teks, y) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59);
    doc.text(teks, kiri, y);
    return y + 3;
  };
  // Pindah halaman bila sisa ruang tidak cukup, agar tabel tidak terpotong di bagian bawah
  const posisiBerikut = (jarak = 10, butuh = 40) => {
    const y = doc.lastAutoTable.finalY + jarak;
    if (y > tinggiHalaman - butuh) {
      doc.addPage();
      return 22;
    }
    return y;
  };

  // Kop laporan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...ungu);
  doc.text("SISTEM INFORMASI PENGADUAN FASILITAS KAMPUS (SILAPOR)", kiri, 16);
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(data.judul, kiri, 23);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${data.periode}   |   Tanggal ekspor: ${data.tanggalCetak}`, kiri, 29);
  doc.setDrawColor(...ungu);
  doc.setLineWidth(0.6);
  doc.line(kiri, 32, lebarHalaman - kiri, 32);

  autoTable(doc, {
    ...gaya,
    startY: 36,
    head: [data.kolom.map((k) => k.header)],
    body: data.baris.map((b) => data.kolom.map((k) => teksSel(k, b[k.key]))),
    foot: data.total
      ? [data.kolom.map((k) => ({ content: teksSel(k, data.total[k.key]), styles: { halign: k.tipe === "teks" ? "left" : "center" } }))]
      : undefined,
    showFoot: "lastPage",
    columnStyles: rataKolom(data.kolom),
  });

  let y = subjudul("Ringkasan Indikator Kinerja", posisiBerikut(9, 16 + (data.ringkasan.length + 1) * 7.5));
  autoTable(doc, {
    ...gaya,
    startY: y,
    head: [["Indikator", "Nilai", "Keterangan"]],
    body: data.ringkasan.map(([a, b, c]) => [a, String(b), c]),
    columnStyles: { 0: { cellWidth: 70, fontStyle: "bold" }, 1: { cellWidth: 45, halign: "center" } },
  });

  y = subjudul("Peringkat Petugas", posisiBerikut(9, 16 + (Math.max(1, data.peringkat.length) + 1) * 9));
  const rows = barisPeringkat(data.peringkat);
  autoTable(doc, {
    ...gaya,
    startY: y,
    head: [KOLOM_PERINGKAT.map((k) => k.header)],
    body: rows.length
      ? rows.map((b) => KOLOM_PERINGKAT.map((k) => teksSel(k, b[k.key])))
      : [[{ content: "Belum ada petugas yang memenuhi syarat penilaian pada periode ini.", colSpan: KOLOM_PERINGKAT.length, styles: { halign: "center" } }]],
    columnStyles: rataKolom(KOLOM_PERINGKAT),
  });

  // Catatan dipindah utuh ke halaman baru bila tidak muat, agar tidak terpecah ke halaman yang hampir kosong
  const tinggiCatatan = (baris) => doc.splitTextToSize(baris, lebarHalaman - 2 * kiri).length * 3.6 + 0.8;
  y = doc.lastAutoTable.finalY + 6;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const catatan = [
    ...(data.belumMemenuhi.length
      ? ["Belum dinilai (kurang dari batas minimal laporan selesai): " + data.belumMemenuhi.map((p) => `${p.nama} (${p.selesai})`).join(", ")]
      : []),
    "Cara penilaian:",
    ...data.keteranganPenilaian.map((t) => `- ${t}`),
  ];
  if (y + catatan.reduce((t, b) => t + tinggiCatatan(b), 0) > tinggiHalaman - 13) {
    doc.addPage();
    y = 22;
  }
  for (const baris of catatan) {
    const pecah = doc.splitTextToSize(baris, lebarHalaman - 2 * kiri);
    doc.setFont("helvetica", baris === "Cara penilaian:" ? "bold" : "normal");
    doc.text(pecah, kiri, y);
    y += tinggiCatatan(baris);
  }

  // Nomor halaman di setiap halaman
  const jumlah = doc.getNumberOfPages();
  for (let i = 1; i <= jumlah; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text("SiLapor - Laporan Rekapitulasi Pengaduan Fasilitas", kiri, tinggiHalaman - 8);
    doc.text(`Halaman ${i} dari ${jumlah}`, lebarHalaman - kiri, tinggiHalaman - 8, { align: "right" });
  }

  doc.save(`${data.namaFile}.pdf`);
}
