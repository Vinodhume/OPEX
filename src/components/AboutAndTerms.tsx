import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { api } from "../api";
import { Logo100KSoon } from "./MediaAndCards";

const TERMS_SECTIONS: Array<{ num: number; title: string; body: string }> = [
  {
    num: 1,
    title: "Account responsibility",
    body: "You are responsible for maintaining accurate account details, protecting your login credentials, and securing any device where you remain signed in. Activity initiated from your authenticated session is treated as authorized by you.",
  },
  {
    num: 2,
    title: "Product availability",
    body: "Product stock status, pricing tiers (7 Days, 12 Days, and 30 Days), and key inventory are managed dynamically through our catalog database. Items marked Out of Stock cannot be purchased until inventory is replenished by the store administrator.",
  },
  {
    num: 3,
    title: "Payment confirmation",
    body: "All orders are processed exclusively through Razorpay and verified on our backend server using cryptographic signature and webhook checks. Payment screenshots or client-side claims are never accepted as proof of payment.",
  },
  {
    num: 4,
    title: "Digital product delivery",
    body: "Upon verified payment confirmation, one unique license key is atomically assigned from inventory to your account alongside the corresponding MediaFire download link. Orders are never unlocked when payment fails or is cancelled.",
  },
  {
    num: 5,
    title: "Product validity and expiry",
    body: "Each license plan remains valid strictly for the duration selected at checkout (such as 7, 12, or 30 days) calculated from the verified purchase timestamp. Subscription expiry dates are visible in your profile under Active Subscriptions & Expiry.",
  },
  {
    num: 6,
    title: "Recovery code responsibility",
    body: "Every newly registered account receives a one-time recovery code stored only as a cryptographic hash on our servers. You are responsible for saving your recovery code safely. Rotating or using the code invalidates previous recovery codes.",
  },
  {
    num: 7,
    title: "Refund and cancellation policy",
    body: "Because digital activation keys and file downloads are delivered immediately after payment confirmation, completed orders are generally non-refundable once a key has been issued. If a verified payment fails to assign a key or a duplicate charge occurs, contact support with your Order ID and Razorpay Payment ID for resolution.",
  },
  {
    num: 8,
    title: "Prohibited misuse",
    body: "You must not attempt to tamper with payment verification, share single-user activation keys across multiple accounts, scrape or overload store endpoints, automate unauthorized checkout requests, or distribute malicious files through support channels.",
  },
  {
    num: 9,
    title: "Account suspension policy",
    body: "Accounts involved in payment chargeback abuse, signature tampering, credential sharing abuse, or repeated policy violations may be suspended or have active subscriptions revoked by the store administrator without prior notice.",
  },
  {
    num: 10,
    title: "Customer support",
    body: "Support requests regarding orders, payment verification, download links, or account access can be submitted directly inside the Help & Support section of your profile. Please include your Order ID so our team can assist faster.",
  },
  {
    num: 11,
    title: "Privacy and data protection",
    body: "We collect only the account details, verified contact information, transaction IDs, and key assignments needed to operate the store. Passwords and recovery codes are salted and hashed with scrypt, and payment card or UPI credentials are never stored on 100KSOON servers.",
  },
  {
    num: 12,
    title: "Changes to terms and conditions",
    body: "100KSOON may update product offerings, pricing tiers, policies, or these Terms and Conditions to reflect operational improvements. Continued use of the storefront after updates are published constitutes acceptance of the revised terms.",
  },
];

export function AboutAndTermsScreen({
  isSignedIn,
  onBack,
  onOpenSupport,
  onOpenDeveloperAccess,
  onOpenInstallApp,
  onNotify,
}: {
  isSignedIn: boolean;
  onBack: () => void;
  onOpenSupport: () => void;
  onOpenDeveloperAccess: () => void;
  onOpenInstallApp: () => void;
  onNotify: (msg: string) => void;
}) {
  const [apkInfo, setApkInfo] = useState<{
    version: string;
    fileName: string;
    notes: string;
    hasExternalUrl: boolean;
    totalAppDownloads: number;
  } | null>(null);
  const [downloadingApk, setDownloadingApk] = useState(false);

  useEffect(() => {
    api
      .getApkDownloadInfo()
      .then(setApkInfo)
      .catch(() => {});
  }, []);

  const handleDownloadApk = async () => {
    setDownloadingApk(true);
    try {
      const res = await api.triggerApkDownload("about_page");
      setApkInfo((prev) =>
        prev
          ? { ...prev, totalAppDownloads: res.totalAppDownloads }
          : {
              version: res.version,
              fileName: res.fileName,
              notes: "",
              hasExternalUrl: res.hasExternalUrl,
              totalAppDownloads: res.totalAppDownloads,
            }
      );
      if (res.hasExternalUrl && res.downloadUrl) {
        window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
        onNotify(`Opening ${res.fileName} (v${res.version})`);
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
        onNotify(`Release v${res.version} downloaded (${res.fileName})`);
      }
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setDownloadingApk(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-10 w-10 rounded-xl bg-[#0D0E13] border border-slate-800 flex items-center justify-center text-slate-200 hover:border-[#E11D48]"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            About 100KSOON & Store Policies
          </h1>
          <p className="text-xs text-slate-400">
            Platform guide, digital delivery details, privacy, refund policy & terms
          </p>
        </div>
      </div>

      {/* Hero / About Brand Card */}
      <section className="rounded-3xl bg-[#0D0E13] border border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="space-y-2">
            <Logo100KSoon />
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              100KSOON is a digital gaming catalog and license-delivery platform built with a fast,
              mobile-first storefront, server-verified Razorpay payments, atomic license key
              allocation, and centralized MediaFire release management.
            </p>
          </div>
        </div>

        {/* APK Release / Download Card */}
        <div className="rounded-2xl bg-[#060608] border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-[#DC2626]/15 border border-[#E11D48]/40 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5 text-[#FF1E38]" />
            </div>
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-white">
                100KSOON Official Store App{" "}
                <span className="font-mono-data text-xs text-slate-400">
                  v{apkInfo?.version ?? "2.4.0"}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {apkInfo?.notes || "Official 100KSOON Android storefront package"} · File:{" "}
                <span className="font-mono-data text-slate-300">
                  {apkInfo?.fileName ?? "100KSOON_Store_v2.4.0.apk"}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={downloadingApk}
            onClick={handleDownloadApk}
            className="min-h-[42px] shrink-0 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] border border-red-400/30 px-4 text-xs font-bold text-white inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloadingApk ? "Preparing..." : "Download App Release"}</span>
          </button>
        </div>
      </section>

      {/* Core Information Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InfoCard
          icon={<Info className="h-4 w-4 text-[#FF1E38]" />}
          title="App Purpose & Features"
          body="Browse verified digital gaming suites, compare 7-day, 12-day, and 30-day access tiers, complete secure Razorpay checkout, retrieve activation keys inside your personal vault, and re-download authorized packages anytime."
        />
        <InfoCard
          icon={<KeyRound className="h-4 w-4 text-emerald-400" />}
          title="Digital Product Information"
          body="All catalog items are digital license packages delivered with unique activation keys and MediaFire archive links. Live stock indicators reflect real key availability and administrator inventory status."
        />
        <InfoCard
          icon={<CreditCard className="h-4 w-4 text-emerald-400" />}
          title="Payment & Order Information"
          body="Orders use Razorpay with strict server-side pricing and cryptographic HMAC signature verification. Every completed order records a unique Order ID, Payment ID, itemized receipt, validity window, and exact expiry date."
        />
        <InfoCard
          icon={<HelpCircle className="h-4 w-4 text-amber-400" />}
          title="Customer Support Information"
          body="Need help with an Order ID, key activation, or verification? Use the built-in Help & Support ticket desk inside your Profile to contact the 100KSOON team directly."
          action={
            <button
              type="button"
              onClick={onOpenSupport}
              className="mt-2 text-xs font-semibold text-[#FF1E38] hover:underline"
            >
              {isSignedIn ? "Open Help & Support →" : "Sign In for Support Tickets →"}
            </button>
          }
        />
        <InfoCard
          icon={<RefreshCcw className="h-4 w-4 text-slate-300" />}
          title="Refund Policy"
          body="Digital keys are single-use and delivered immediately after verified payment confirmation, so completed orders are non-refundable once revealed. Verified failed transactions never unlock keys, and duplicate charges or undelivered paid orders are reviewed promptly via Support."
        />
        <InfoCard
          icon={<Lock className="h-4 w-4 text-slate-300" />}
          title="Privacy Policy"
          body="We store only your profile name, verified contact records, hashed passwords and recovery codes, and purchase history. Payment credentials are handled by Razorpay and never stored on 100KSOON servers. Keys and receipts remain private to your account."
        />
      </div>

      {/* Detailed Terms and Conditions */}
      <section className="rounded-3xl bg-[#0D0E13] border border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-800/80 pb-4">
          <FileText className="h-5 w-5 text-[#FF1E38]" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">Terms and Conditions</h2>
            <p className="text-xs text-slate-400">
              Please review the rules governing 100KSOON accounts, payments, digital keys, and usage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5">
          {TERMS_SECTIONS.map((sec) => (
            <div
              key={sec.num}
              className="rounded-2xl bg-[#060608] border border-slate-800/90 p-4 space-y-1.5"
            >
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <span className="font-mono-data text-xs text-[#FF1E38]">
                  {String(sec.num).padStart(2, "0")}.
                </span>
                <span>{sec.title}</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[#060608] border border-slate-800/70 p-4 flex items-center gap-3 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            Last updated for 100KSOON Storefront. All product availability, license allocations, and
            payment records are enforced server-side.
          </span>
        </div>

        {/* Subtle Developer Access Option at the bottom of Terms and Conditions */}
        <div className="pt-4 mt-4 border-t border-slate-800/60 flex justify-center">
          <button
            type="button"
            onClick={onOpenDeveloperAccess}
            className="text-[11px] text-slate-600 hover:text-slate-400 py-2 px-3 rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-700"
          >
            Developer Access
          </button>
        </div>
      </section>

      {/* Large Prominent INSTALL APP Button at the Absolute Bottom of About Page */}
      <div className="pt-2">
        <button
          type="button"
          onClick={onOpenInstallApp}
          className="w-full min-h-[58px] rounded-2xl bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] border border-red-400/40 px-6 text-base font-extrabold tracking-wide text-white shadow-[0_0_28px_rgba(225,29,72,0.35)] hover:brightness-110 active:scale-[0.99] inline-flex items-center justify-center gap-3 transition-all"
        >
          <Download className="h-5 w-5 stroke-[2.5]" />
          <span>INSTALL APP</span>
        </button>
      </div>
    </div>
  );
}

function InfoCard({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-2">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="font-display text-base font-bold text-white">{title}</h2>
      </div>
      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{body}</p>
      {action}
    </section>
  );
}
