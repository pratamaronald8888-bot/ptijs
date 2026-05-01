import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Camera, CheckCircle2, XCircle, Clock, RefreshCw, Loader2, CameraOff } from "lucide-react";
import { toast } from "sonner";
import { attendanceAPI, authAPI } from "../../../services/api";
import { formatSessionTypeLabel } from "../../lib/terminology";

type ScanStatus = "idle" | "scanning" | "success" | "invalid" | "expired" | "error" | "no-session";

interface ActiveSession {
  id: number;
  session_date: string;
  session_type: string;
  qr_code: string;
}

interface ParsedQrPayload {
  sessionId: number | null;
  token: string | null;
}

const getCameraAccessErrorMessage = (error: unknown) => {
  if (!(error instanceof Error)) {
    return "Izin kamera ditolak atau kamera tidak tersedia.";
  }

  switch (error.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Izin kamera ditolak. Izinkan akses kamera di browser lalu coba lagi.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Kamera tidak ditemukan di perangkat ini.";
    case "NotReadableError":
    case "TrackStartError":
      return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi.";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "Kamera belakang tidak tersedia. Coba gunakan browser/perangkat lain.";
    case "AbortError":
      return "Akses kamera dibatalkan. Silakan coba lagi.";
    default:
      return error.message || "Izin kamera ditolak atau kamera tidak tersedia.";
  }
};

export default function ScanQRPage() {
  const [scanStatus, setScanStatus] = useState<ScanStatus>("idle");
  const [sessionName, setSessionName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [scannerMessage, setScannerMessage] = useState("Arahkan kamera ke QR absensi yang ditampilkan admin.");
  const [isCameraReady, setIsCameraReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);
  const isSubmittingRef = useRef(false);
  const user = authAPI.getStoredUser();
  const isSecureContextReady = typeof window !== "undefined" ? window.isSecureContext : false;
  const isCameraSupported =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function";

  useEffect(() => {
    loadActiveSession();

    return () => {
      stopScanner();
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        stopScanner();
        setScanStatus((current) => (current === "scanning" ? "idle" : current));
        setScannerMessage((current) =>
          current.includes("kamera dijeda")
            ? current
            : "Preview kamera dijeda saat aplikasi berpindah tab. Tekan scan lagi untuk melanjutkan."
        );
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;

    if (scanStatus !== "scanning" || !video || !stream) {
      return;
    }

    video.srcObject = stream;

    const handleLoadedMetadata = () => {
      setIsCameraReady(true);
      void video.play().catch((error) => {
        setScanStatus("error");
        setScannerMessage("Preview kamera gagal diputar.");
      });
    };

    const handleVideoError = () => {
      setScanStatus("error");
      setScannerMessage("Preview kamera gagal ditampilkan.");
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("error", handleVideoError);

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    }

    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("error", handleVideoError);
    };
  }, [scanStatus]);

  const stopScanner = () => {
    if (scanFrameRef.current) {
      cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }

    setIsCameraReady(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const loadActiveSession = async (options?: { preserveStatus?: boolean }) => {
    try {
      const session = await attendanceAPI.getActiveSession();
      if (!session) {
        setActiveSession(null);
        stopScanner();
        setScanStatus("no-session");
        setScannerMessage("Belum ada sesi absensi aktif saat ini.");
        return;
      }
      setActiveSession(session as ActiveSession);
      if (!options?.preserveStatus) {
        setScanStatus("idle");
        setScannerMessage("Arahkan kamera ke QR absensi yang ditampilkan admin.");
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "";
      setActiveSession(null);
      stopScanner();

      if (errorMessage.toLowerCase().includes("no active session")) {
        setScanStatus("no-session");
        setScannerMessage("Belum ada sesi absensi aktif saat ini.");
        return;
      }

      setScanStatus("error");
      setScannerMessage("Tidak bisa memuat sesi absensi aktif.");
    }
  };

  const parseQrPayload = (rawValue?: string): ParsedQrPayload => {
    if (!rawValue) {
      return { sessionId: null, token: null };
    }

    const normalized = rawValue.trim();

    try {
      const parsedUrl = new URL(normalized);
      const sessionMatch = parsedUrl.pathname.match(/\/api\/attendance\/qr\/(\d+)$/i);
      return {
        sessionId: sessionMatch ? Number(sessionMatch[1]) : null,
        token: parsedUrl.searchParams.get("token"),
      };
    } catch {
      const match = normalized.match(/\/api\/attendance\/qr\/(\d+)(?:\?token=([a-zA-Z0-9_-]+))?\s*$/i);
      return {
        sessionId: match ? Number(match[1]) : null,
        token: match?.[2] || null,
      };
    }
  };

  const handleScanSuccess = async (scannedSessionId: number, qrToken: string | null) => {
    if (!activeSession || !user || isSubmittingRef.current) {
      return;
    }

    if (scannedSessionId !== activeSession.id) {
      toast.error("QR code ini bukan untuk sesi absensi yang sedang aktif.");
      return;
    }

    if (!qrToken) {
      setScanStatus("expired");
      setScannerMessage("QR code ini tidak memiliki token yang valid. Silakan scan QR terbaru.");
      toast.error("QR code lama atau tidak valid.");
      return;
    }

    isSubmittingRef.current = true;
    setIsLoading(true);

    try {
      await attendanceAPI.recordQRAttendance(activeSession.id, user.id, qrToken);
      setSessionName(formatSessionTypeLabel(activeSession.session_type));
      setScanStatus("success");
      setScannerMessage("QR berhasil dibaca dan kehadiranmu sudah tercatat.");
      stopScanner();
      await loadActiveSession({ preserveStatus: true });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";

      if (errorMessage.includes("no longer valid") || errorMessage.includes("closed")) {
        setScanStatus("expired");
      } else if (errorMessage.includes("already")) {
        setScanStatus("invalid");
      } else {
        setScanStatus("error");
      }

      setScannerMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  };

  const scanLoop = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || video.readyState < 2) {
      scanFrameRef.current = requestAnimationFrame(scanLoop);
      return;
    }

    try {
      const width = video.videoWidth;
      const height = video.videoHeight;

      if (!width || !height) {
        scanFrameRef.current = requestAnimationFrame(scanLoop);
        return;
      }

      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d", { willReadFrequently: true });

      if (!context) {
        setScanStatus("error");
        setScannerMessage("Browser tidak bisa membaca frame kamera untuk scan QR.");
        return;
      }

      context.drawImage(video, 0, 0, width, height);
      const imageData = context.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert",
      });
      const parsedQr = parseQrPayload(code?.data);
      const sessionId = parsedQr.sessionId;

      if (sessionId) {
        await handleScanSuccess(sessionId, parsedQr.token);
        return;
      }
    } catch {
      // Ignore intermittent detector errors and continue scanning.
    }

    scanFrameRef.current = requestAnimationFrame(scanLoop);
  };

  const handleStartScan = async () => {
    if (!activeSession || !user) {
      setScanStatus("error");
      setScannerMessage("Tidak ada sesi aktif atau kamu belum login.");
      toast.error("No active session or user not logged in");
      return;
    }

    if (!isCameraSupported) {
      setScanStatus("error");
      setScannerMessage("Browser ini tidak mendukung akses kamera untuk scan QR.");
      toast.error("Browser ini belum mendukung kamera");
      return;
    }

    if (!isSecureContextReady) {
      setScanStatus("error");
      setScannerMessage("Kamera hanya bisa dipakai di HTTPS atau localhost. Ini wajib terutama di iPhone Safari.");
      toast.error("Buka aplikasi lewat HTTPS atau localhost untuk memakai kamera");
      return;
    }

    try {
      stopScanner();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });

      streamRef.current = stream;
      setScanStatus("scanning");
      setScannerMessage("Kamera dimulai. Tunggu preview muncul, lalu arahkan QR code ke dalam bingkai.");

      scanFrameRef.current = requestAnimationFrame(scanLoop);
    } catch (error) {
      stopScanner();
      setScanStatus("error");
      const message = getCameraAccessErrorMessage(error);
      setScannerMessage(message);
      toast.error(message);
    }
  };

  const handleReset = async () => {
    stopScanner();
    setSessionName("");
    setIsLoading(false);
    isSubmittingRef.current = false;
    await loadActiveSession();
  };

  if (!user) {
    return (
      <div className="space-y-6 overflow-x-hidden">
        <div>
          <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Scan QR Code</h1>
          <p className="mt-1 text-gray-600">Please log in first</p>
        </div>
        <Card className="mx-auto w-full max-w-md rounded-xl border-red-200 bg-white shadow-xl">
          <CardContent className="p-8 text-center">
            <XCircle className="mx-auto mb-4 h-16 w-16 text-red-500" />
            <p className="text-red-600">User not logged in</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Scan QR Code</h1>
        <p className="mt-1 text-gray-600">Gunakan kamera untuk memindai QR absensi yang ditampilkan admin.</p>
      </div>

      <div className="flex min-h-[520px] items-center justify-center sm:min-h-[600px]">
        <Card className="w-full max-w-md rounded-xl border-amber-100 bg-white shadow-xl">
          <CardHeader className="border-b border-amber-100 text-center">
            <CardTitle className="text-[#8B2500]">QR Code Scanner</CardTitle>
          </CardHeader>

          <CardContent className="p-4 sm:p-8">
            <div className="relative mb-6 aspect-square overflow-hidden rounded-xl bg-[#F6F4EC]">
              <canvas ref={canvasRef} className="hidden" />
              {scanStatus === "scanning" ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 block h-full w-full bg-black object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-40 w-40 rounded-3xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)] sm:h-48 sm:w-48" />
                  </div>
                  <div className="pointer-events-none absolute inset-x-8 top-8 h-1 rounded-full bg-[#F4A024] shadow-[0_0_18px_rgba(244,160,36,0.9)] animate-pulse" />
                  {!isCameraReady && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/65 px-6 text-center text-sm text-white">
                      Menyambungkan preview kamera...
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-center">
                  {scanStatus === "success" && (
                    <div className="w-full px-4">
                      <div className="rounded-[2rem] bg-gradient-to-br from-emerald-50 via-white to-green-100 px-5 py-8 shadow-inner sm:px-6 sm:py-10">
                        <div className="relative mx-auto mb-5 flex h-28 w-28 items-center justify-center">
                          <div className="absolute inset-0 rounded-full bg-green-200/70 animate-ping" />
                          <div className="absolute inset-3 rounded-full bg-green-300/60 animate-pulse" />
                          <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-green-100 shadow-[0_0_40px_rgba(34,197,94,0.35)]">
                            <CheckCircle2 className="h-12 w-12 animate-bounce text-green-600" />
                          </div>
                        </div>
                        <h3 className="mb-2 text-lg font-bold text-green-700 sm:text-xl">Attendance Recorded</h3>
                        <p className="text-gray-700">Your attendance has been recorded successfully for this session</p>
                        {sessionName && (
                          <div className="mt-5 rounded-2xl border border-green-200 bg-white/80 p-4 shadow-sm">
                            <p className="text-sm font-medium text-green-800">{sessionName}</p>
                            <p className="mt-1 text-xs text-green-700">{new Date().toLocaleTimeString()}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {scanStatus === "invalid" && (
                    <div>
                      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-red-100">
                        <XCircle className="h-12 w-12 text-red-600" />
                      </div>
                      <h3 className="mb-2 text-lg font-bold text-red-700 sm:text-xl">Already Checked In</h3>
                      <p className="text-gray-700">You already marked present for this session</p>
                    </div>
                  )}

                  {scanStatus === "expired" && (
                    <div>
                      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
                        <Clock className="h-12 w-12 text-amber-600" />
                      </div>
                      <h3 className="mb-2 text-lg font-bold text-amber-700 sm:text-xl">Session Closed</h3>
                      <p className="text-gray-700">This attendance session has ended</p>
                    </div>
                  )}

                  {scanStatus === "no-session" && (
                    <div>
                      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gray-100">
                        <CameraOff className="h-12 w-12 text-gray-500" />
                      </div>
                      <h3 className="mb-2 text-lg font-bold text-[#8B2500] sm:text-xl">Belum Ada Sesi Aktif</h3>
                      <p className="text-gray-700">Minta admin membuka sesi absensi terlebih dahulu.</p>
                    </div>
                  )}

                  {(scanStatus === "idle" || scanStatus === "error") && (
                    <div>
                      <Camera className="mx-auto mb-4 h-16 w-16 text-gray-400" />
                      <p className="text-gray-700">{activeSession ? "Ready to scan" : "Scanner not ready"}</p>
                      {activeSession && <p className="mt-2 text-xs text-gray-500">{formatSessionTypeLabel(activeSession.session_type)}</p>}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-[#8B2500]">
              {scannerMessage}
            </div>

            {!isSecureContextReady ? (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                Kamera browser butuh HTTPS atau `localhost`. Di iPhone Safari, scan QR tidak akan jalan kalau situs dibuka lewat HTTP biasa.
              </div>
            ) : null}

            <div className="space-y-3">
              {(scanStatus === "idle" || scanStatus === "error" || scanStatus === "no-session") && (
                <Button
                  onClick={activeSession ? handleStartScan : loadActiveSession}
                  disabled={isLoading}
                  className="w-full rounded-xl bg-[#F4A024] py-6 text-lg text-white shadow-md hover:bg-[#d68d1f] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Menyiapkan...
                    </>
                  ) : activeSession ? (
                    <>
                      <Camera className="mr-2 h-5 w-5" />
                      Start Scanning
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-5 w-5" />
                      Check for Active Session
                    </>
                  )}
                </Button>
              )}

              {scanStatus === "scanning" && (
                <Button
                  onClick={handleReset}
                  variant="outline"
                  className="w-full rounded-xl border-amber-200 py-6 text-lg text-[#8B2500]"
                >
                  Stop Camera
                </Button>
              )}

              {(scanStatus === "success" || scanStatus === "invalid" || scanStatus === "expired") && (
                <Button
                  onClick={handleReset}
                  className="w-full rounded-xl bg-[#F4A024] py-6 text-lg text-white shadow-md hover:bg-[#d68d1f]"
                >
                  <RefreshCw className="mr-2 h-5 w-5" />
                  Scan Another
                </Button>
              )}
            </div>

            <div className="mt-6 rounded-lg bg-amber-50 p-4">
              <p className="mb-2 text-sm font-medium text-[#8B2500]">How to use:</p>
              <ul className="space-y-1 text-xs text-gray-700">
                <li>- Klik tombol scan untuk membuka kamera</li>
                <li>- Arahkan kamera ke QR absensi dari admin</li>
                <li>- Tunggu sampai QR terbaca otomatis</li>
                <li>- Kehadiran baru dicatat setelah QR valid</li>
                <li>- Di iPhone Safari, kamera hanya akan jalan kalau aplikasi dibuka via HTTPS atau localhost</li>
                <li>- Jika preview hitam atau gagal terbuka, cek izin kamera browser dan tutup aplikasi lain yang sedang memakai kamera</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
