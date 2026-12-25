"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { loginUser, googleLogin } from "@/services/authService";
import swalAlert from "@/lib/swal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { motion } from "framer-motion";
import Image from "next/image";
import { ShieldCheck, Eye, EyeOff } from "lucide-react";

const loginSchema = z.object({
  username: z.string().min(1, "Username/NIM wajib diisi"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export default function LoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const tokenClientRef = useRef(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const handleGoogleTokenCallback = useCallback(async (tokenResponse) => {
    if (tokenResponse?.error) {
      console.error("Google auth error:", tokenResponse);
      toast.error("Google Auth error: " + (tokenResponse.error_description || tokenResponse.error));
      setIsGoogleLoading(false);
      return;
    }

    if (tokenResponse && tokenResponse.access_token) {
      let email = "";
      try {
        const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });
        const googleProfile = await userInfoRes.json();

        if (!googleProfile.email) {
          toast.error("Gagal mendapatkan email dari akun Google Anda");
          setIsGoogleLoading(false);
          return;
        }

        email = googleProfile.email;
        const res = await googleLogin({
          token: tokenResponse.access_token,
          email,
        });

        if (res?.data?.token && res?.data?.user) {
          localStorage.setItem("token", res.data.token);
          localStorage.setItem("user", JSON.stringify(res.data.user));
          toast.success(`Login berhasil! Selamat datang, ${res.data.user.nama}`);
          window.location.href = "/dashboard";
        } else {
          toast.error(res?.message || "Gagal memproses login Google");
          setIsGoogleLoading(false);
        }
      } catch (err) {
        if (err.response?.status === 403) {
          setIsGoogleLoading(false);
          const { isConfirmed, dismiss } = await swalAlert.fire({
            icon: "warning",
            title: "Email belum terdaftar",
            text: `${email} belum terdaftar di SiLapor. Gunakan email yang sudah terdaftar atau buat akun terlebih dahulu.`,
            showCancelButton: true,
            confirmButtonText: "Buat Akun",
            cancelButtonText: "Pakai Email Lain",
          });
          if (isConfirmed) {
            router.push("/register");
          } else if (dismiss === "cancel") {
            setIsGoogleLoading(true);
            tokenClientRef.current?.requestAccessToken({ prompt: "select_account" });
          }
          return;
        }
        console.error("Error proses login Google:", err);
        if (err.response?.status === 404) {
          toast.error("Server Backend belum di-restart! Silakan restart server Go (go run main.go) agar endpoint baru terbaca.", {
            duration: 8000,
          });
        } else {
          const errMsg = err.response?.data?.message || err.message || "Gagal menghubungi server backend";
          toast.error(errMsg);
        }
        setIsGoogleLoading(false);
      }
    } else {
      setIsGoogleLoading(false);
    }
  }, [router]);

  const initGoogleClient = useCallback(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.oauth2) return null;

    return window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "email profile openid",
      callback: handleGoogleTokenCallback,
      error_callback: (err) => {
        console.error("Google error:", err);
        setIsGoogleLoading(false);
        if (err?.type === "popup_closed" || String(err?.message).includes("Popup window closed")) {
          toast.error("Popup Google ditutup atau diblokir browser. Pastikan membuka lewat http://localhost:3001 dan izinkan pop-up.");
        } else {
          toast.error("Login Google dibatalkan atau terjadi kesalahan");
        }
      },
    });
  }, [handleGoogleTokenCallback]);

  // Load Google Identity Services Script
  useEffect(() => {
    if (window.google?.accounts?.oauth2) {
      tokenClientRef.current = initGoogleClient();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      tokenClientRef.current = initGoogleClient();
    };
    document.body.appendChild(script);

    return () => {
      try {
        document.body.removeChild(script);
      } catch (e) {
        // Abaikan jika script sudah terlepas
      }
    };
  }, [initGoogleClient]);

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const response = await loginUser(data);
      if (response?.data?.token && response?.data?.user) {
        localStorage.setItem("token", response.data.token);
        localStorage.setItem("user", JSON.stringify(response.data.user));
        toast.success("Login berhasil!");
        window.location.href = "/dashboard";
      } else {
        toast.error(response?.message || "Gagal memproses respon login");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Login gagal. Silakan periksa kembali kredensial Anda.");
    } finally {
      setIsLoading(false);
    }
  };

  // Handler klik tombol Google -> membuka halaman resmi "Pilih Akun" Google
  const handleGoogleLogin = () => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    if (!clientId) {
      toast.error(
        "Google Client ID belum terpasang di .env.local",
        { duration: 5000 }
      );
      return;
    }

    if (!window.google?.accounts?.oauth2) {
      toast.error("Sedang memuat layanan Google, silakan klik lagi dalam 1-2 detik...");
      return;
    }

    const client = tokenClientRef.current || initGoogleClient();
    if (!client) {
      toast.error("Gagal menyiapkan Google Client");
      return;
    }
    tokenClientRef.current = client;

    setIsGoogleLoading(true);
    try {
      client.requestAccessToken({ prompt: "select_account" });
    } catch (err) {
      console.error("Request token error:", err);
      setIsGoogleLoading(false);
      toast.error("Gagal membuka Google: " + err.message);
    }
  };

  return (
    <div className="min-h-screen w-full relative flex items-center justify-start p-6 sm:p-12 md:p-24 overflow-hidden bg-slate-50">
      {/* Full-screen Background Image */}
      <div className="absolute inset-0 z-0">
        <Image 
          src="/silapor_bg_light.png" 
          alt="Campus daytime" 
          fill
          className="object-cover opacity-100"
          priority
        />
        {/* Subtle light gradient overlay to ensure text readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/50 to-transparent" />
      </div>

      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.7 }}
        className="z-10 w-full max-w-md flex flex-col gap-6"
      >
        {/* Header / Brand */}
        <div className="space-y-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center shadow-sm border border-indigo-200">
              <ShieldCheck className="w-6 h-6 text-indigo-600" />
            </div>
            <h1 className="text-2xl font-bold tracking-widest uppercase">
              <span className="text-orange-500">Si</span>
              <span className="text-indigo-600">Lapor</span>
            </h1>
          </div>
          <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight mt-4">
            Welcome to SiLapor
          </h2>
          <p className="text-slate-600 text-lg">
            Manage Campus Operations Seamlessly.
          </p>
        </div>

        {/* Glassmorphism Form Card */}
        <div className="bg-white/60 backdrop-blur-xl border border-white/80 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          {/* Subtle inner glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-1 bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />
          
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 relative z-10">
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-indigo-900/70 text-xs font-bold uppercase tracking-wider">USERNAME / EMAIL / NIM</Label>
                <Input
                  id="username"
                  placeholder="Masukkan username, email, atau NIM"
                  className="bg-white/50 border-slate-200 text-slate-900 placeholder:text-slate-400 h-12 rounded-xl focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
                  {...register("username")}
                />
                {errors.username && <p className="text-red-500 text-sm">{errors.username.message}</p>}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-indigo-900/70 text-xs font-bold uppercase tracking-wider">PASSWORD</Label>
                  <Link href="/lupa-password" className="text-xs text-indigo-600 hover:text-indigo-500 hover:underline font-semibold transition-colors">
                    Lupa Password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    className="bg-white/50 border-slate-200 text-slate-900 placeholder:text-slate-400 h-12 rounded-xl pr-12 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
                  </button>
                </div>
                {errors.password && <p className="text-red-500 text-sm">{errors.password.message}</p>}
              </div>
            </div>

            <Button 
              type="submit" 
              className="w-full h-12 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-[0_0_20px_rgba(79,70,229,0.3)] transition-all hover:shadow-[0_0_25px_rgba(79,70,229,0.5)]" 
              disabled={isLoading || isGoogleLoading}
            >
              {isLoading ? "MEMPROSES..." : "LOG IN"}
            </Button>
          </form>

          {/* Pemisah ATAU */}
          <div className="relative flex py-5 items-center">
            <div className="flex-grow border-t border-slate-300/80"></div>
            <span className="flex-shrink mx-4 text-xs font-bold text-slate-500 uppercase tracking-widest">
              atau
            </span>
            <div className="flex-grow border-t border-slate-300/80"></div>
          </div>

          {/* Tombol Masuk dengan Google Resmi */}
          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleLogin}
            disabled={isLoading || isGoogleLoading}
            className="w-full h-12 bg-white/90 hover:bg-white text-slate-700 font-semibold rounded-xl border border-slate-300/90 shadow-sm flex items-center justify-center gap-3 transition-all hover:shadow-md hover:border-slate-400 cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{isGoogleLoading ? "Membuka Google..." : "Masuk dengan Google"}</span>
          </Button>

          <div className="mt-8 pt-6 border-t border-slate-200/60 text-center text-sm">
            <span className="text-slate-500">Belum punya akun? </span>
            <Link href="/register" className="text-indigo-600 hover:text-indigo-500 hover:underline font-medium transition-colors">
              Daftar di sini
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
