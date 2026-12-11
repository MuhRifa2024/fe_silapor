"use client";

import { useEffect, useState } from "react";
import { Check, User, Lock, Eye, EyeOff, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { changePassword, updateProfileEmail, updateProfileName, verifyProfileEmail } from "@/services/authService";
import PasswordStrengthIndicator, { isPasswordStrong } from "@/components/ui/PasswordStrengthIndicator";

export default function ProfilPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Name state
  const [nama, setNama] = useState("");
  const [isUpdatingName, setIsUpdatingName] = useState(false);

  // Email state
  const [email, setEmail] = useState("");
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState(null); // email (tersamar) yang sedang menunggu kode verifikasi
  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  // Password state
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser && storedUser !== "undefined") {
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
        setNama(parsed.nama || "");
        setEmail(parsed.email || "");
      } catch (e) {
        console.error("Invalid user JSON", e);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const getInitials = (name) => {
    if (!name) return "U";
    return name.substring(0, 2).toUpperCase();
  };

  const getRoleLabel = (role) => {
    switch (role) {
      case "admin": return "Administrator";
      case "petugas": return "Teknisi / Petugas";
      case "mahasiswa": return "Mahasiswa (Pelapor)";
      case "dosen": return "Dosen (Pelapor)";
      case "staff": return "Staff Kampus (Pelapor)";
      default: return "Pengguna";
    }
  };

  // Simpan perubahan Nama (untuk semua role, termasuk Petugas & Pelapor)
  const handleNameSave = async (e) => {
    e.preventDefault();
    if (!nama.trim()) {
      toast.error("Nama lengkap tidak boleh kosong");
      return;
    }

    setIsUpdatingName(true);
    try {
      const res = await updateProfileName({ nama: nama.trim() });
      toast.success(res?.message || "Nama profil berhasil diperbarui!");
      if (res?.data) {
        const updatedUser = { ...user, nama: res.data.nama };
        setUser(updatedUser);
        localStorage.setItem("user", JSON.stringify(updatedUser));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Gagal memperbarui nama profil");
    } finally {
      setIsUpdatingName(false);
    }
  };

  const emailUnchanged = email.trim().toLowerCase() === (user?.email || "").toLowerCase();

  // Kirim kode verifikasi ke email yang diisi; email baru disimpan setelah kode dikonfirmasi
  const sendEmailCode = async (target) => {
    setIsUpdatingEmail(true);
    try {
      const res = await updateProfileEmail({ email: target });
      toast.success(res?.message || "Kode verifikasi telah dikirim");
      setPendingEmail(target);
      setOtpSentTo(res?.data?.email || target);
      setOtp("");
      setResendIn(60);
    } catch (error) {
      toast.error(error.response?.data?.message || "Gagal mengirim kode verifikasi");
    } finally {
      setIsUpdatingEmail(false);
    }
  };

  const handleEmailSave = (e) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Alamat email tidak boleh kosong");
      return;
    }
    sendEmailCode(email.trim());
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error("Masukkan 6 digit kode verifikasi");
      return;
    }

    setIsVerifying(true);
    try {
      const res = await verifyProfileEmail({ otp: otp.trim() });
      toast.success(res?.message || "Email pemulihan berhasil diverifikasi!");
      const updatedUser = { ...user, email: res?.data?.email || pendingEmail, email_verified: true };
      setUser(updatedUser);
      setEmail(updatedUser.email);
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setOtpSentTo(null);
      setOtp("");
    } catch (error) {
      toast.error(error.response?.data?.message || "Kode verifikasi salah");
    } finally {
      setIsVerifying(false);
    }
  };

  const needsInitialPassword = user?.has_password === false;

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if ((!needsInitialPassword && !oldPassword) || !newPassword || !confirmPassword) {
      toast.error("Semua field password harus diisi");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Password baru dan konfirmasi tidak cocok");
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      toast.error("Password baru harus memenuhi seluruh kombinasi kriteria keamanan");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = needsInitialPassword
        ? { new_password: newPassword }
        : { old_password: oldPassword, new_password: newPassword };

      await changePassword(payload);

      if (needsInitialPassword) {
        const updatedUser = { ...user, has_password: true };
        setUser(updatedUser);
        localStorage.setItem("user", JSON.stringify(updatedUser));
        toast.success("Password berhasil dibuat! Sekarang Anda juga bisa login manual pakai Username & Password.");
      } else {
        toast.success("Password berhasil diubah!");
      }

      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || "Gagal mengubah password. Pastikan password lama benar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="animate-pulse space-y-4 p-8 text-center text-muted-foreground">Memuat profil...</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl pb-10">
      {/* Page Header */}
      <div className="border-b border-border pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Profil Saya</h1>
        <p className="text-muted-foreground mt-1">Informasi akun, nama profil, dan keamanan</p>
      </div>

      {/* Profile Card */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-border">
          <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl shrink-0">
            {getInitials(user?.nama || user?.username)}
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">{user?.nama || "User"}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{getRoleLabel(user?.role)}</p>
          </div>
        </div>

        {/* Info & Edit Nama Section */}
        <div className="space-y-5">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <User className="w-4 h-4" /> Informasi Akun & Edit Profil
          </h3>

          {/* Form Edit Nama Lengkap */}
          <form onSubmit={handleNameSave} className="space-y-2">
            <Label htmlFor="nama" className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Nama Lengkap (Dapat Diedit)</span>
              {nama.trim() !== user?.nama && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">Ada perubahan yang belum disimpan</span>
              )}
            </Label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <Input
                id="nama"
                type="text"
                placeholder="Masukkan nama lengkap..."
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="bg-background border-border text-foreground h-11 rounded-xl flex-1"
                required
              />
              <Button
                type="submit"
                disabled={isUpdatingName || nama.trim() === user?.nama}
                className="h-11 rounded-xl px-5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
              >
                {isUpdatingName ? "Menyimpan..." : "Simpan Nama"}
              </Button>
            </div>
          </form>

          {/* Field Username / Inisial (Terkunci) */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-muted-foreground" /> Username / Inisial (Terkunci)
            </Label>
            <div className="w-full bg-muted/40 border border-border/80 rounded-xl px-4 py-2.5 text-muted-foreground text-sm font-medium flex items-center justify-between">
              <span>{user?.username || "-"}</span>
              <span className="text-[11px] font-medium text-muted-foreground/70 bg-muted px-2.5 py-0.5 rounded-md">
                Tidak dapat diubah
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Username digunakan sebagai identitas unik sistem dan tidak dapat diubah sendiri.
            </p>
          </div>
        </div>
      </div>

      {/* Email Pemulihan Card */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Mail className="w-4 h-4" /> Email Pemulihan Sandi
          </h3>
          {user?.email && user?.email_verified ? (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-full px-2.5 py-0.5">
              Terverifikasi
            </span>
          ) : (
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-full px-2.5 py-0.5">
              {user?.email ? "Belum Terverifikasi" : "Belum Diisi"}
            </span>
          )}
        </div>

        <p className="text-xs text-muted-foreground mb-4">
          Email ini digunakan untuk menerima kode OTP saat Anda lupa kata sandi. Email harus diverifikasi dengan kode yang dikirim ke alamat tersebut sebelum dapat dipakai.
        </p>

        <form onSubmit={handleEmailSave} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Input
                type="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-background border-border text-foreground h-11 rounded-xl pl-10"
                required
              />
              <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
            <Button
              type="submit"
              disabled={isUpdatingEmail || (emailUnchanged && user?.email_verified) || (otpSentTo && resendIn > 0)}
              className="h-11 rounded-xl px-5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isUpdatingEmail ? "Mengirim..." : emailUnchanged && user?.email ? "Kirim Kode Verifikasi" : "Simpan Email"}
            </Button>
          </div>
        </form>

        {otpSentTo && (
          <form onSubmit={handleVerifyEmail} className="mt-4 space-y-2 bg-muted/40 border border-border/60 rounded-xl p-4">
            <Label htmlFor="otp-email" className="text-xs font-semibold text-foreground">
              Kode verifikasi telah dikirim ke {otpSentTo}
            </Label>
            <div className="flex flex-col sm:flex-row gap-3">
              <Input
                id="otp-email"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6 digit kode"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="bg-background border-border text-foreground h-11 rounded-xl tracking-[0.4em] font-semibold sm:max-w-[180px]"
              />
              <Button
                type="submit"
                disabled={isVerifying || otp.length !== 6}
                className="h-11 rounded-xl px-5 font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {isVerifying ? "Memverifikasi..." : "Verifikasi"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {resendIn > 0 ? (
                `Kirim ulang kode dalam ${resendIn} detik`
              ) : (
                <button type="button" onClick={() => sendEmailCode(pendingEmail)} disabled={isUpdatingEmail} className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Kirim ulang kode
                </button>
              )}
            </p>
          </form>
        )}
      </div>

      {/* Change / Create Password Card */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Lock className="w-4 h-4" /> {needsInitialPassword ? "Buat Password Akun" : "Ganti Password"}
          </h3>
          {needsInitialPassword && (
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-full px-2.5 py-0.5">
              Belum Ada Password Manual
            </span>
          )}
        </div>

        {needsInitialPassword && (
          <p className="text-xs text-muted-foreground mb-4 bg-muted/40 border border-border/60 rounded-xl p-3">
            Anda login melalui akun Google dan belum menyetel password manual. Buat password di sini jika sewaktu-waktu ingin login menggunakan <strong>Username &amp; Password</strong>.
          </p>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          {/* Old Password - hanya ditampilkan jika user sudah punya password manual */}
          {!needsInitialPassword && (
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-foreground">Password Saat Ini</Label>
              <div className="relative">
                <Input
                  type={showOld ? "text" : "password"}
                  placeholder="Masukkan password saat ini..."
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full bg-background border-border rounded-xl pr-11 text-foreground text-sm"
                />
                <button type="button" onClick={() => setShowOld(!showOld)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                  {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* New Password */}
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-foreground">Password Baru</Label>
            <div className="relative">
              <Input
                type={showNew ? "text" : "password"}
                placeholder="Minimal 8 karakter kombinasi..."
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-background border-border rounded-xl pr-11 text-foreground text-sm"
              />
              <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <PasswordStrengthIndicator password={newPassword} />
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-foreground">Konfirmasi Password Baru</Label>
            <div className="relative">
              <Input
                type={showConfirm ? "text" : "password"}
                placeholder="Ulangi password baru..."
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-background border-border rounded-xl pr-11 text-foreground text-sm"
              />
              <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button type="submit" disabled={isSubmitting} className="rounded-xl font-semibold gap-2 bg-indigo-600 hover:bg-indigo-700 text-white">
              <Check className="w-4 h-4" />
              {isSubmitting ? "Menyimpan..." : needsInitialPassword ? "Buat Password" : "Simpan Password Baru"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
