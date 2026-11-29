import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Laptop,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { api } from "../api";
import type { DevicePlatform } from "../hooks/usePWAInstall";

export function InstallAppModal({
  open,
  source = "homepage",
  platform,
  isInstallable,
  isInstalled,
  onInstallPWA,
  onClose,
  onNotify,
}: {
  open: boolean;
  source?: string;
  platform: DevicePlatform;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPWA: () => Promise<boolean>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [apkInfo, setApkInfo] = useState<{
    version: string;
    fileName: string;
    notes: string;
    hasExternalUrl: boolean;
  } | null>(null);
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [installingPwa, setInstallingPwa] = useState(false);

  useEffect(() => {
    if (!open) return;
    api
      .getApkDownloadInfo()
      .then((res) =>
        setApkInfo({
          version: res.version,
          fileName: res.fileName,
          notes: res.notes,
          hasExternalUrl: res.hasExternalUrl,
        })
      )
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleAndroidApkDownload = async () => {
    setDownloadingApk(true);
    try {
      const res = await api.triggerApkDownload(source);
      await api.recordInstallEvent("android_apk", source).catch(() => {});
      if (res.hasExternalUrl && res.downloadUrl) {
        const a = document.createElement("a");
        a.href = res.downloadUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.click();
        onNotify(`Downloading ${res.fileName} (v${res.version})`);
      } else {
        const manifest = JSON.stringify(
          {
            app: "100KSOON Gaming Store",
            version: res.version,
            fileName: res.fileName,
            downloadedAt: new Date().toISOString(),
          },
          null,
          2
        );
        const blob = new Blob([manifest], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `100KSOON_v${res.version}_manifest.json`;
        a.click();
        URL.revokeObjectURL(url);
        onNotify(`Package v${res.version} downloaded (${res.fileName})`);
      }
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setDownloadingApk(false);
    }
  };

  const handleDesktopInstall = async () => {
    setInstallingPwa(true);
    try {
      const accepted = await onInstallPWA();
      if (accepted) {
        onNotify("100KSOON installed on your device");
        onClose();
      } else {
        onNotify("Install prompt dismissed");
      }
    } finally {
      setInstallingPwa(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#0D0E13] border border-[#E11D48]/50 p-6 sm:p-7 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#060608] border border-slate-700 p-1.5 flex items-center justify-center shrink-0">
              <img src="/pwa-192x192.png" alt="100KSOON" className="h-full w-full rounded-xl object-contain" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-white">
                Install 100KSOON App
              </h2>
              <p className="text-xs text-slate-400">
                {platform === "android"
                  ? "Android device detected · APK & Web App install options"
                  : platform === "ios"
                  ? "iOS Safari detected · Add to Home Screen guide"
                  : "Windows / Desktop detected · Standalone PWA installation"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="h-9 w-9 rounded-full bg-[#060608] border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInstalled && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-3.5 flex items-center gap-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>100KSOON is already running in installed standalone mode on this device.</span>
          </div>
        )}

        {/* ANDROID EXPERIENCE */}
        {platform === "android" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#060608] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 text-[#FF1E38]" />
                <div className="text-sm font-bold text-white">
                  Android APK Package{" "}
                  <span className="font-mono-data text-xs text-slate-400">
                    v{apkInfo?.version ?? "2.4.0"}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Download the official 100KSOON Android package ({apkInfo?.fileName ?? "100KSOON_Store_v2.4.0.apk"}).
              </p>

              <button
                type="button"
                disabled={downloadingApk}
                onClick={handleAndroidApkDownload}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] border border-red-400/35 text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(225,29,72,0.35)] hover:brightness-110 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>{downloadingApk ? "Preparing APK Download..." : "Download Android APK"}</span>
              </button>

              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  disabled={installingPwa}
                  onClick={handleDesktopInstall}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#12141C] text-xs font-semibold text-white hover:border-[#E11D48]"
                >
                  {installingPwa ? "Opening Prompt..." : "Or Install Instant Web App (PWA)"}
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-[#060608] border border-slate-800/80 p-4 space-y-2 text-xs text-slate-300">
              <div className="font-bold text-white">Android Installation Steps</div>
              <ol className="list-decimal list-inside space-y-1 text-slate-400">
                <li>Tap <strong className="text-slate-200">Download Android APK</strong> above.</li>
                <li>Open the downloaded file from your browser Downloads bar.</li>
                <li>If prompted, allow <strong className="text-slate-200">Install unknown apps</strong> for your browser.</li>
                <li>Tap <strong className="text-slate-200">Install</strong> and open 100KSOON from your app drawer.</li>
              </ol>
            </div>
          </div>
        )}

        {/* WINDOWS / DESKTOP EXPERIENCE */}
        {platform === "desktop" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#060608] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Laptop className="h-5 w-5 text-[#FF1E38]" />
                <div className="text-sm font-bold text-white">
                  Windows / Desktop App (PWA)
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Install 100KSOON directly onto your Windows Start Menu or Desktop as a standalone app with offline caching and instant alerts.
              </p>

              {isInstallable && !isInstalled ? (
                <button
                  type="button"
                  disabled={installingPwa}
                  onClick={handleDesktopInstall}
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] border border-red-400/35 text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(225,29,72,0.35)] hover:brightness-110 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  <span>{installingPwa ? "Installing..." : "Install 100KSOON Desktop App"}</span>
                </button>
              ) : (
                <div className="rounded-xl bg-[#0D0E13] border border-slate-700/80 p-3.5 space-y-2 text-xs text-slate-300">
                  <div className="font-semibold text-white">How to Install on Windows PC (Chrome / Edge)</div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-400">
                    <li>Open this store in a top-level Chrome or Microsoft Edge tab (not an embedded preview frame).</li>
                    <li>Click the <strong className="text-slate-200">Install icon</strong> on the right side of the browser address bar.</li>
                    <li>Or open browser menu <strong className="text-slate-200">⋮ → Cast, save, and share / Apps → Install 100KSOON</strong>.</li>
                  </ol>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#060608] border border-slate-800/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">Downloading for an Android phone?</div>
                <div className="text-[11px] text-slate-400">
                  Grab the Android package ({apkInfo?.fileName ?? "100KSOON_Store_v2.4.0.apk"}) directly.
                </div>
              </div>
              <button
                type="button"
                disabled={downloadingApk}
                onClick={handleAndroidApkDownload}
                className="min-h-[38px] shrink-0 rounded-xl border border-slate-700 bg-[#12141C] px-3.5 text-xs font-semibold text-white hover:border-[#E11D48] inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5 text-[#FF1E38]" />
                <span>{downloadingApk ? "Preparing..." : "Download APK"}</span>
              </button>
            </div>
          </div>
        )}

        {/* IOS SAFARI EXPERIENCE */}
        {platform === "ios" && (
          <div className="rounded-2xl bg-[#060608] border border-slate-800 p-4 space-y-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Share className="h-4 w-4 text-[#FF1E38]" />
              <span>Install on iPhone / iPad (Safari)</span>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-400">
              <li>Tap the <strong className="text-slate-200">Share</strong> icon in the Safari toolbar.</li>
              <li>Scroll down and tap <strong className="text-slate-200">Add to Home Screen</strong>.</li>
              <li>Tap <strong className="text-slate-200">Add</strong> in the top-right corner to launch 100KSOON full-screen.</li>
            </ol>
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Verified 100KSOON installer · Installations require explicit confirmation on your device.</span>
        </div>
      </div>
    </div>
  );
}
