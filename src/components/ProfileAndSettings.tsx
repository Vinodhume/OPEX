import React, { useEffect, useRef, useState } from "react";
import {
  User as UserIcon,
  KeyRound,
  CreditCard,
  Download,
  LifeBuoy,
  Settings,
  Shield,
  ChevronRight,
  Copy,
  CheckCircle2,
  LogOut,
  ArrowLeft,
  ShoppingBag,
  CalendarClock,
  Camera,
  Bell,
  BellOff,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  Terminal,
  X,
  ZoomIn,
  Info,
} from "lucide-react";
import {
  api,
  formatDateShort,
  formatDateTime,
  formatInr,
  setCustomerToken,
} from "../api";
import { GamingImage } from "./MediaAndCards";
import type { CustomerSummary, User } from "../types";

type ProfileSubView =
  | "hub"
  | "subscriptions"
  | "keys"
  | "payments"
  | "downloads"
  | "notifications"
  | "support"
  | "settings"
  | "privacy";

export function RecoveryCodeModal({
  recoveryCode,
  title = "Save Your Unique Recovery Code",
  onClose,
  onNotify,
}: {
  recoveryCode: string | null;
  title?: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    setConfirmed(false);
  }, [recoveryCode]);

  if (!recoveryCode) return null;

  const handleDownloadTxt = () => {
    const content = [
      "100KSOON GAMING STORE — ACCOUNT RECOVERY CREDENTIAL",
      "====================================================",
      `Recovery Code: ${recoveryCode}`,
      "",
      "Keep this code safe and private. It is shown once and stored",
      "as a one-way cryptographic hash on our servers.",
      "Using this code recovers access and generates a fresh code.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "100ksoon-recovery-code.txt";
    a.click();
    URL.revokeObjectURL(url);
    setConfirmed(true);
    onNotify("Recovery code downloaded");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#0D0E13] border border-[#E11D48]/50 p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/40 flex items-center justify-center shrink-0">
            <KeyRound className="h-5 w-5 text-[#FF1E38]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">{title}</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              This code recovers your account if you forget your password. For your security,
              it is only shown once.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#060608] border border-slate-700 p-4 text-center space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">
            One-Time Display Credential
          </div>
          <div className="font-mono-data text-lg sm:text-xl font-bold tracking-wider text-white select-all">
            {recoveryCode}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(recoveryCode);
              setConfirmed(true);
              onNotify("Recovery code copied to clipboard");
            }}
            className="min-h-[42px] rounded-xl bg-[#161922] border border-slate-700 px-4 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 hover:border-slate-500"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy Code</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            className="min-h-[42px] rounded-xl bg-[#161922] border border-slate-700 px-4 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 hover:border-slate-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save .txt</span>
          </button>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="h-4 w-4 accent-[#E11D48]"
          />
          <span>I have saved my recovery code in a secure place</span>
        </label>

        <button
          type="button"
          disabled={!confirmed}
          onClick={onClose}
          className={`w-full min-h-[44px] rounded-xl text-sm font-bold transition-all ${
            confirmed
              ? "bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-white border border-red-400/30 hover:brightness-110"
              : "bg-slate-800 text-slate-500 cursor-not-allowed"
          }`}
        >
          Continue to 100KSOON
        </button>
      </div>
    </div>
  );
}

function AvatarCropperModal({
  file,
  onClose,
  onSaved,
  onNotify,
}: {
  file: File | null;
  onClose: () => void;
  onSaved: (user: User) => void;
  onNotify: (msg: string) => void;
}) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) {
      setImgEl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 256;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#060608";
    ctx.fillRect(0, 0, size, size);

    const baseScale = Math.max(size / imgEl.width, size / imgEl.height);
    const scale = baseScale * zoom;
    const drawW = imgEl.width * scale;
    const drawH = imgEl.height * scale;
    const dx = (size - drawW) / 2 + offset.x;
    const dy = (size - drawH) / 2 + offset.y;

    ctx.drawImage(imgEl, dx, dy, drawW, drawH);
  }, [imgEl, zoom, offset]);

  if (!file) return null;

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      const res = await api.uploadAvatar(dataUrl);
      onSaved(res.user);
      onNotify("Profile photo cropped & saved");
      onClose();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#0D0E13] border border-slate-700 p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-white">Crop Profile Photo</h3>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div
            className="relative h-60 w-60 rounded-2xl overflow-hidden border-2 border-[#E11D48] bg-[#060608] cursor-grab active:cursor-grabbing touch-none"
            onPointerDown={(e) => {
              setDragging(true);
              dragStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
            }}
            onPointerMove={(e) => {
              if (!dragging) return;
              setOffset({
                x: Math.max(-180, Math.min(180, e.clientX - dragStart.current.x)),
                y: Math.max(-180, Math.min(180, e.clientY - dragStart.current.y)),
              });
            }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
          >
            <canvas ref={canvasRef} width={256} height={256} className="h-full w-full block" />
          </div>
          <p className="text-xs text-slate-400">Drag image to position · Use slider to zoom</p>
        </div>

        <div className="flex items-center gap-3">
          <ZoomIn className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-[#E11D48]"
          />
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="text-xs text-slate-400 hover:text-white shrink-0"
          >
            Reset
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-slate-700 text-xs font-semibold text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !imgEl}
            onClick={handleSave}
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-xs font-bold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Photo"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProfileAndSettingsScreen({
  user,
  summary,
  pushSupported = false,
  pushEnabled = true,
  pushSubscribed = false,
  pushPromoOptOut = false,
  pushBusy = false,
  pushPermission = "default",
  onEnablePush,
  onTogglePromoOptOut,
  onAuthSuccess,
  onUserUpdated,
  onSignOut,
  onRefreshSummary,
  onOpenMyPurchases,
  onOpenDeveloperAccess,
  onOpenDeveloperDashboard,
  onOpenAbout,
  onRecoveryCodeIssued,
  onNotify,
}: {
  user: User | null;
  summary: CustomerSummary;
  pushSupported?: boolean;
  pushEnabled?: boolean;
  pushSubscribed?: boolean;
  pushPromoOptOut?: boolean;
  pushBusy?: boolean;
  pushPermission?: NotificationPermission;
  onEnablePush?: () => void;
  onTogglePromoOptOut?: (nextOptOut: boolean) => void;
  onAuthSuccess: (token: string, user: User, recoveryCode?: string) => void;
  onUserUpdated: (user: User) => void;
  onSignOut: () => void;
  onRefreshSummary: () => void;
  onOpenMyPurchases: () => void;
  onOpenDeveloperAccess: () => void;
  onOpenDeveloperDashboard: () => void;
  onOpenAbout: () => void;
  onRecoveryCodeIssued: (code: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [subView, setSubView] = useState<ProfileSubView>("hub");
  const [cropFile, setCropFile] = useState<File | null>(null);

  if (!user) {
    return (
      <CustomerAuthPanel
        onAuthSuccess={onAuthSuccess}
        onOpenAbout={onOpenAbout}
        onNotify={onNotify}
      />
    );
  }

  if (subView === "settings") {
    return (
      <SettingsView
        user={user}
        onBack={() => setSubView("hub")}
        onUserUpdated={onUserUpdated}
        onRecoveryCodeIssued={onRecoveryCodeIssued}
        onOpenPrivacyPolicy={() => setSubView("privacy")}
        onNotify={onNotify}
      />
    );
  }

  if (subView === "privacy") {
    return (
      <PrivacyPolicyView
        onBack={() => setSubView("settings")}
        onHiddenCodeClicked={onOpenDeveloperAccess}
      />
    );
  }

  if (subView === "subscriptions") {
    return (
      <SubPageShell title="Active Subscriptions & Validity" onBack={() => setSubView("hub")}>
        {summary.subscriptions.length === 0 ? (
          <EmptyCard text="No active product plans yet. Purchase any package to unlock validity tracking." />
        ) : (
          <div className="space-y-3">
            {summary.subscriptions.map((sub) => {
              const isActive = sub.status === "ACTIVE" && sub.expires_at > Date.now();
              return (
                <div
                  key={sub.id}
                  className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <GamingImage
                      src={sub.product_thumbnail_url}
                      alt={sub.product_name}
                      className="h-14 w-14 rounded-xl object-cover shrink-0 border border-slate-800"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-white truncate">
                        {sub.product_name}
                      </div>
                      <div className="text-xs text-slate-400">
                        Plan: {sub.validity_label} · Source:{" "}
                        {sub.granted_by === "ADMIN" ? "Admin Grant" : "Razorpay"}
                      </div>
                      <div className="text-xs font-mono-data text-slate-400">
                        {formatDateShort(sub.starts_at)} — Expires {formatDateTime(sub.expires_at)}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`text-xs font-bold ${
                        isActive
                          ? "text-emerald-400"
                          : sub.status === "REVOKED"
                          ? "text-[#FF1E38]"
                          : "text-slate-400"
                      }`}
                    >
                      {isActive ? "ACTIVE" : sub.status}
                    </span>
                    <div className="text-[11px] font-mono-data text-slate-500 mt-0.5">
                      #{sub.order_id.slice(0, 12)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SubPageShell>
    );
  }

  if (subView === "keys") {
    return (
      <SubPageShell title="My Activation Keys" onBack={() => setSubView("hub")}>
        {summary.keys.length === 0 ? (
          <EmptyCard text="No activation keys assigned yet." />
        ) : (
          <div className="space-y-3">
            {summary.keys.map((k) => (
              <div
                key={k.id}
                className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-white">{k.product_name}</div>
                    <div className="text-xs text-slate-400">
                      Assigned {formatDateTime(k.assigned_at)} · TXN {k.razorpay_payment_id}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      k.status === "USED" ? "text-slate-400" : "text-emerald-400"
                    }`}
                  >
                    {k.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#060608] border border-slate-800 px-3.5 py-2.5">
                  <span className="font-mono-data text-sm font-bold text-slate-100">
                    {k.key_value}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(k.key_value);
                        onNotify("Key copied");
                      }}
                      className="min-h-[34px] rounded-lg bg-[#161922] px-3 text-xs font-semibold text-white inline-flex items-center gap-1"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </button>
                    {k.status !== "USED" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.markKeyUsed(k.key_id);
                          onNotify("Key marked as USED");
                          onRefreshSummary();
                        }}
                        className="min-h-[34px] rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-200 hover:border-emerald-500"
                      >
                        Mark Used
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SubPageShell>
    );
  }

  if (subView === "payments") {
    return (
      <SubPageShell title="Payment History" onBack={() => setSubView("hub")}>
        {summary.payments.length === 0 ? (
          <EmptyCard text="No Razorpay transactions recorded yet." />
        ) : (
          <div className="space-y-3">
            {summary.payments.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-semibold text-white truncate">
                    {p.product_name} ({p.validity_label})
                  </div>
                  <div className="text-xs font-mono-data text-slate-400 truncate">
                    Order {p.order_id.slice(0, 12)} · {p.razorpay_payment_id} · {p.method.toUpperCase()}
                  </div>
                  <div className="text-xs text-slate-500">{formatDateTime(p.created_at)}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-data text-sm font-bold text-white">
                    {formatInr(p.amount_paise)}
                  </div>
                  <div className="text-xs font-semibold text-emerald-400">{p.status}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SubPageShell>
    );
  }

  if (subView === "downloads") {
    return (
      <SubPageShell title="Download History" onBack={() => setSubView("hub")}>
        {summary.downloads.length === 0 ? (
          <EmptyCard text="No MediaFire downloads recorded yet." />
        ) : (
          <div className="space-y-3">
            {summary.downloads.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{d.product_name}</div>
                  <div className="text-xs text-slate-400 truncate">{d.download_url}</div>
                  <div className="text-xs text-slate-500">{formatDateTime(d.downloaded_at)}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const { downloadUrl } = await api.getDownloadLink(d.order_id);
                      window.open(downloadUrl, "_blank", "noopener,noreferrer");
                      onRefreshSummary();
                    } catch (err) {
                      onNotify((err as Error).message);
                    }
                  }}
                  className="min-h-[38px] shrink-0 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-3.5 text-xs font-semibold text-white"
                >
                  Re-download
                </button>
              </div>
            ))}
          </div>
        )}
      </SubPageShell>
    );
  }

  if (subView === "notifications") {
    return (
      <SubPageShell title="Account Notifications" onBack={() => setSubView("hub")}>
        <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#E11D48]/15 border border-[#E11D48]/40 flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4 text-[#FF1E38]" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">Device Push Notifications</div>
                <p className="text-xs text-slate-400">
                  {!pushSupported
                    ? "Browser push notifications are not available in this context."
                    : !pushEnabled
                    ? "Store push notifications are currently paused by the administrator."
                    : pushPermission === "denied"
                    ? "Blocked in browser settings. Allow notifications in site permissions to subscribe."
                    : pushSubscribed
                    ? "Active on this device for key releases, offers, and store announcements."
                    : "Enable real-time notifications for new builds and limited-time offers."}
                </p>
              </div>
            </div>

            {pushSupported && pushEnabled && !pushSubscribed && pushPermission !== "denied" && onEnablePush && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={onEnablePush}
                className="min-h-[38px] shrink-0 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
              >
                {pushBusy ? "Enabling..." : "Enable Push"}
              </button>
            )}
          </div>

          {onTogglePromoOptOut && (
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Promotional Offer Alerts
                </div>
                <div className="text-[11px] text-slate-400">
                  {pushPromoOptOut
                    ? "Paused — you will only receive essential account notifications."
                    : "Enabled — receive limited-time discount alerts and offer notifications."}
                </div>
              </div>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => onTogglePromoOptOut(!pushPromoOptOut)}
                className={`min-h-[34px] shrink-0 rounded-lg border px-3 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  pushPromoOptOut
                    ? "bg-[#060608] border-slate-700 text-slate-300 hover:border-[#E11D48]"
                    : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                {pushPromoOptOut ? (
                  <>
                    <BellOff className="h-3.5 w-3.5" />
                    <span>Paused</span>
                  </>
                ) : (
                  <>
                    <Bell className="h-3.5 w-3.5" />
                    <span>Active</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {summary.notifications.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await api.markNotificationsRead();
                onRefreshSummary();
                onNotify("All notifications marked read");
              }}
              className="text-xs font-semibold text-slate-300 hover:text-white"
            >
              Mark all as read
            </button>
          </div>
        )}
        {summary.notifications.length === 0 ? (
          <EmptyCard text="No announcements or account alerts right now." />
        ) : (
          <div className="space-y-3">
            {summary.notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl bg-[#0D0E13] border p-4 space-y-1 ${
                  n.is_read ? "border-slate-800" : "border-[#E11D48]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{n.title}</span>
                  <span className="text-[11px] font-mono-data text-slate-500">
                    {formatDateTime(n.created_at)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </SubPageShell>
    );
  }

  if (subView === "support") {
    return (
      <SupportView
        tickets={summary.tickets}
        onBack={() => setSubView("hub")}
        onRefreshSummary={onRefreshSummary}
        onNotify={onNotify}
      />
    );
  }

  const activeSubsCount = summary.subscriptions.filter(
    (s) => s.status === "ACTIVE" && s.expires_at > Date.now()
  ).length;
  const unreadNotifs = summary.notifications.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-10">
      <div className="rounded-3xl bg-[#0D0E13] border border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <div className="h-16 w-16 rounded-2xl overflow-hidden bg-gradient-to-br from-[#DC2626] to-[#1E222B] border border-slate-700 flex items-center justify-center">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-7 w-7 text-white" />
              )}
            </div>
            <label
              title="Upload & crop profile photo"
              className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-full bg-[#DC2626] border border-[#0D0E13] flex items-center justify-center cursor-pointer hover:brightness-110"
            >
              <Camera className="h-3.5 w-3.5 text-white" />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setCropFile(f);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold text-white truncate">
                {user.displayName}
              </h1>
              {user.isAdmin && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF1E38]">
                  ADMIN
                </span>
              )}
            </div>
            <p className="text-sm text-slate-300 truncate">
              {user.email}{" "}
              <span className={user.emailVerified ? "text-emerald-400 text-xs" : "text-amber-400 text-xs"}>
                · {user.emailVerified ? "Verified" : "Unverified"}
              </span>
            </p>
            <p className="text-xs text-slate-400">
              {activeSubsCount} active plans · {summary.orders.filter((o) => o.payment_status === "PAID").length} paid orders · Recovery {user.recoveryHint || "Active"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[42px] rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-200 hover:border-[#FF1E38] hover:text-red-200 inline-flex items-center justify-center gap-2 self-start sm:self-center"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="rounded-3xl bg-[#0D0E13] border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
        {user.isAdmin && (
          <ProfileMenuRow
            icon={<Terminal className="h-5 w-5 text-[#FF1E38]" />}
            title="Developer Admin Dashboard"
            subtitle="Manage users, products, subscriptions, orders & analytics"
            onClick={onOpenDeveloperDashboard}
          />
        )}
        <ProfileMenuRow
          icon={<ShoppingBag className="h-5 w-5 text-[#FF1E38]" />}
          title="My Purchases"
          subtitle="Orders, receipts, activation keys & MediaFire downloads"
          onClick={onOpenMyPurchases}
        />
        <ProfileMenuRow
          icon={<CalendarClock className="h-5 w-5 text-emerald-400" />}
          title="Active Subscriptions & Expiry"
          subtitle={`${activeSubsCount} active · ${summary.subscriptions.length} total plans`}
          onClick={() => setSubView("subscriptions")}
        />
        <ProfileMenuRow
          icon={<KeyRound className="h-5 w-5 text-slate-200" />}
          title="My Activation Keys"
          subtitle={`${summary.keys.length} assigned keys in your vault`}
          onClick={() => setSubView("keys")}
        />
        <ProfileMenuRow
          icon={<CreditCard className="h-5 w-5 text-emerald-400" />}
          title="Payment History"
          subtitle="Verified Razorpay transactions, order IDs & plan validity"
          onClick={() => setSubView("payments")}
        />
        <ProfileMenuRow
          icon={<Download className="h-5 w-5 text-slate-300" />}
          title="Download History"
          subtitle="Re-open MediaFire download links"
          onClick={() => setSubView("downloads")}
        />
        <ProfileMenuRow
          icon={<Bell className="h-5 w-5 text-amber-400" />}
          title="Notifications"
          subtitle={
            unreadNotifs > 0
              ? `${unreadNotifs} unread update(s)`
              : "Store broadcasts & account updates"
          }
          onClick={() => setSubView("notifications")}
        />
        <ProfileMenuRow
          icon={<LifeBuoy className="h-5 w-5 text-amber-400" />}
          title="Help & Support"
          subtitle="Submit support tickets for orders or keys"
          onClick={() => setSubView("support")}
        />
        <ProfileMenuRow
          icon={<Info className="h-5 w-5 text-slate-300" />}
          title="About 100KSOON, Policies & Terms"
          subtitle="Platform guide, refund policy, privacy & terms and conditions"
          onClick={onOpenAbout}
        />
        <ProfileMenuRow
          icon={<Settings className="h-5 w-5 text-slate-300" />}
          title="Settings, Verification & Recovery Code"
          subtitle="Crop photo, verify phone/Gmail, change password & Privacy Policy"
          onClick={() => setSubView("settings")}
        />
      </div>

      <AvatarCropperModal
        file={cropFile}
        onClose={() => setCropFile(null)}
        onSaved={(updatedUser) => onUserUpdated(updatedUser)}
        onNotify={onNotify}
      />
    </div>
  );
}

function CustomerAuthPanel({
  onAuthSuccess,
  onOpenAbout,
  onNotify,
}: {
  onAuthSuccess: (token: string, user: User, recoveryCode?: string) => void;
  onOpenAbout: () => void;
  onNotify: (msg: string) => void;
}) {
  const [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "register") {
        const res = await api.register(displayName, email, password, phone);
        setCustomerToken(res.token);
        onAuthSuccess(res.token, res.user, res.recoveryCode);
        onNotify("Account created — save your unique recovery code");
      } else if (mode === "recover") {
        const res = await api.recoverAccount(email, recoveryCode, password);
        setCustomerToken(res.token);
        onAuthSuccess(res.token, res.user, res.newRecoveryCode);
        onNotify("Account recovered & password reset");
      } else {
        const res = await api.login(email, password);
        setCustomerToken(res.token);
        onAuthSuccess(res.token, res.user);
        onNotify("Signed in to 100KSOON");
      }
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-[#0D0E13] border border-slate-800 p-6 sm:p-8 space-y-5 shadow-2xl"
      >
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === "login"
              ? "Sign In to 100KSOON"
              : mode === "register"
              ? "Create 100KSOON Account"
              : "Recover Your Account"}
          </h1>
          <p className="text-sm text-slate-400">
            {mode === "recover"
              ? "Verify your email and unique recovery code to set a new password."
              : "Access Razorpay purchases, subscriptions, activation keys, and downloads."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#060608] border border-slate-800">
          {(
            [
              ["login", "Sign In"],
              ["register", "Sign Up"],
              ["recover", "Recover"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                mode === id ? "bg-[#DC2626] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "register" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. AayushX"
                className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Phone (Optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91"
                className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">Email / Gmail Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="player@gmail.com"
            className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
          />
        </div>

        {mode === "recover" && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Unique Recovery Code</label>
            <input
              type="text"
              required
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="100K-XXXX-XXXX-XXXX"
              className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 font-mono-data text-sm text-white uppercase focus:border-[#E11D48] focus:outline-none"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">
            {mode === "recover" ? "New Password" : "Password"}
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] border border-red-400/30 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60"
        >
          {loading
            ? "Processing..."
            : mode === "login"
            ? "Sign In"
            : mode === "register"
            ? "Create Account & Generate Code"
            : "Reset Password & Rotate Code"}
        </button>
      </form>

      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={onOpenAbout}
          className="text-xs font-medium text-slate-400 hover:text-white underline-offset-4 hover:underline"
        >
          About 100KSOON, Policies &amp; Terms and Conditions
        </button>
      </div>
    </div>
  );
}

function SettingsView({
  user,
  onBack,
  onUserUpdated,
  onRecoveryCodeIssued,
  onOpenPrivacyPolicy,
  onNotify,
}: {
  user: User;
  onBack: () => void;
  onUserUpdated: (user: User) => void;
  onRecoveryCodeIssued: (code: string) => void;
  onOpenPrivacyPolicy: () => void;
  onNotify: (msg: string) => void;
}) {
  const [name, setName] = useState(user.displayName);
  const [savingName, setSavingName] = useState(false);

  const [newEmail, setNewEmail] = useState(user.email);
  const [emailOtpId, setEmailOtpId] = useState<string | null>(null);
  const [emailOtpPreview, setEmailOtpPreview] = useState<string | null>(null);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const [newPhone, setNewPhone] = useState(user.phone);
  const [phoneOtpId, setPhoneOtpId] = useState<string | null>(null);
  const [phoneOtpPreview, setPhoneOtpPreview] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState("");
  const [verifyingPhone, setVerifyingPhone] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  const [rotatePass, setRotatePass] = useState("");
  const [rotatingCode, setRotatingCode] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      const res = await api.updateProfile(name);
      onUserUpdated(res.user);
      onNotify("Display name saved");
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSavingName(false);
    }
  };

  const handleRequestOtp = async (channel: "email" | "phone") => {
    const target = channel === "email" ? newEmail : newPhone;
    try {
      const res = await api.requestContactVerification(channel, target);
      if (channel === "email") {
        setEmailOtpId(res.verificationId);
        setEmailOtpPreview(res.previewCode ?? null);
      } else {
        setPhoneOtpId(res.verificationId);
        setPhoneOtpPreview(res.previewCode ?? null);
      }
      onNotify(`6-digit verification code sent to ${res.target}`);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleConfirmOtp = async (channel: "email" | "phone") => {
    const vId = channel === "email" ? emailOtpId : phoneOtpId;
    const code = channel === "email" ? emailOtpCode : phoneOtpCode;
    if (!vId) return;
    if (channel === "email") setVerifyingEmail(true);
    else setVerifyingPhone(true);
    try {
      const res = await api.confirmContactVerification(vId, code);
      setCustomerToken(res.token);
      onUserUpdated(res.user);
      if (channel === "email") {
        setEmailOtpId(null);
        setEmailOtpCode("");
        setEmailOtpPreview(null);
      } else {
        setPhoneOtpId(null);
        setPhoneOtpCode("");
        setPhoneOtpPreview(null);
      }
      onNotify(`${channel === "email" ? "Gmail/Email" : "Phone"} verified & saved`);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setVerifyingEmail(false);
      setVerifyingPhone(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      onNotify("Password updated securely");
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setChangingPass(false);
    }
  };

  const handleRotateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setRotatingCode(true);
    try {
      const res = await api.rotateRecoveryCode(rotatePass);
      setRotatePass("");
      onUserUpdated({ ...user, recoveryHint: res.recoveryHint });
      onRecoveryCodeIssued(res.recoveryCode);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setRotatingCode(false);
    }
  };

  return (
    <SubPageShell title="Account Settings & Security" onBack={onBack}>
      <form
        onSubmit={handleSaveName}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-white">Display Name</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingName}
            className="min-h-[42px] rounded-xl bg-[#DC2626] px-5 text-xs font-bold text-white"
          >
            {savingName ? "Saving..." : "Save Name"}
          </button>
        </div>
      </form>

      {/* Gmail / Email Verification */}
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#FF1E38]" />
            <h2 className="font-display text-base font-bold text-white">Gmail / Email</h2>
          </div>
          <span className={`text-xs font-semibold ${user.emailVerified ? "text-emerald-400" : "text-amber-400"}`}>
            {user.emailVerified ? "Verified" : "Unverified"}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => handleRequestOtp("email")}
            className="min-h-[42px] rounded-xl bg-[#161922] border border-slate-700 px-4 text-xs font-semibold text-white hover:border-[#E11D48]"
          >
            Send OTP
          </button>
        </div>
        {emailOtpId && (
          <div className="rounded-xl bg-[#060608] border border-slate-800 p-3.5 space-y-2.5">
            {emailOtpPreview && (
              <div className="text-xs text-slate-300">
                Verification OTP:{" "}
                <span className="font-mono-data font-bold text-white">{emailOtpPreview}</span>
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={emailOtpCode}
                onChange={(e) => setEmailOtpCode(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="flex-1 min-h-[40px] rounded-lg bg-[#0D0E13] border border-slate-700 px-3 font-mono-data text-sm text-white"
              />
              <button
                type="button"
                disabled={verifyingEmail}
                onClick={() => handleConfirmOtp("email")}
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-bold text-white"
              >
                {verifyingEmail ? "Verifying..." : "Verify Email"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Phone Number Verification */}
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-slate-300" />
            <h2 className="font-display text-base font-bold text-white">Phone Number</h2>
          </div>
          <span className={`text-xs font-semibold ${user.phoneVerified ? "text-emerald-400" : "text-slate-400"}`}>
            {user.phoneVerified ? "Verified" : "Unverified"}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="tel"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="+91 98XXXXXXXX"
            className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => handleRequestOtp("phone")}
            className="min-h-[42px] rounded-xl bg-[#161922] border border-slate-700 px-4 text-xs font-semibold text-white hover:border-[#E11D48]"
          >
            Send OTP
          </button>
        </div>
        {phoneOtpId && (
          <div className="rounded-xl bg-[#060608] border border-slate-800 p-3.5 space-y-2.5">
            {phoneOtpPreview && (
              <div className="text-xs text-slate-300">
                Verification OTP:{" "}
                <span className="font-mono-data font-bold text-white">{phoneOtpPreview}</span>
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={phoneOtpCode}
                onChange={(e) => setPhoneOtpCode(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="flex-1 min-h-[40px] rounded-lg bg-[#0D0E13] border border-slate-700 px-3 font-mono-data text-sm text-white"
              />
              <button
                type="button"
                disabled={verifyingPhone}
                onClick={() => handleConfirmOtp("phone")}
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-bold text-white"
              >
                {verifyingPhone ? "Verifying..." : "Verify Phone"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#FF1E38]" />
          <h2 className="font-display text-base font-bold text-white">Change Password</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (6+ chars)"
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
        </div>
        <button
          type="submit"
          disabled={changingPass}
          className="min-h-[42px] rounded-xl bg-[#161922] border border-slate-700 px-5 text-xs font-semibold text-white hover:border-[#E11D48]"
        >
          {changingPass ? "Updating..." : "Update Password"}
        </button>
      </form>

      {/* Recovery Code Manager */}
      <form
        onSubmit={handleRotateCode}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-slate-300" />
            <h2 className="font-display text-base font-bold text-white">Recovery Code Manager</h2>
          </div>
          <span className="font-mono-data text-xs text-slate-400">
            Active Hint: {user.recoveryHint || "Configured"}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Generate a fresh backup recovery code (invalidates your previous recovery code immediately).
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="password"
            required
            value={rotatePass}
            onChange={(e) => setRotatePass(e.target.value)}
            placeholder="Confirm current password"
            className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={rotatingCode}
            className="min-h-[42px] rounded-xl bg-[#DC2626] px-5 text-xs font-bold text-white"
          >
            {rotatingCode ? "Generating..." : "Rotate Recovery Code"}
          </button>
        </div>
      </form>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 overflow-hidden">
        <ProfileMenuRow
          icon={<Shield className="h-5 w-5 text-[#FF1E38]" />}
          title="Privacy Policy"
          subtitle="Data security, Razorpay verification & 100KSOON terms"
          onClick={onOpenPrivacyPolicy}
        />
      </div>
    </SubPageShell>
  );
}

function PrivacyPolicyView({
  onBack,
  onHiddenCodeClicked,
}: {
  onBack: () => void;
  onHiddenCodeClicked: () => void;
}) {
  return (
    <SubPageShell title="Privacy Policy" onBack={onBack}>
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-6 space-y-5 text-sm text-slate-300 leading-relaxed">
        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-white">1. Data We Collect</h2>
          <p>
            100KSOON stores your display name, verified Gmail/phone contacts, hashed recovery
            credentials, Razorpay transaction references, and assigned activation keys so you can
            manage subscriptions and retrieve purchases reliably.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-white">2. Payment Security</h2>
          <p>
            All checkout sessions are verified server-side with Razorpay HMAC-SHA256 signatures and
            webhook validation. Card numbers and UPI credentials never touch our servers.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-white">
            3. Activation Keys & Digital Delivery
          </h2>
          <p>
            Each license key is assigned atomically once per verified purchase. Download links are
            served exclusively to verified buyers with active purchase records.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-white">4. Account & Support</h2>
          <p>
            Passwords and recovery codes are salted and hashed with cryptographic scrypt and are
            never stored in plain text. Contact Help & Support for assistance with any order.
          </p>
        </section>

        <div className="pt-8 mt-8 border-t border-slate-800/80 flex flex-col items-center justify-center gap-1.5 text-center">
          <span className="text-[11px] text-slate-600">100KSOON Store · Reference Code</span>
          <button
            type="button"
            onClick={onHiddenCodeClicked}
            className="font-mono-data text-xs tracking-widest text-slate-500 hover:text-[#FF1E38] py-2 px-4 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E11D48]"
          >
            098890098
          </button>
        </div>
      </div>
    </SubPageShell>
  );
}

function SupportView({
  tickets,
  onBack,
  onRefreshSummary,
  onNotify,
}: {
  tickets: CustomerSummary["tickets"];
  onBack: () => void;
  onRefreshSummary: () => void;
  onNotify: (msg: string) => void;
}) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.submitSupportTicket(subject, message);
      setSubject("");
      setMessage("");
      onNotify("Support ticket submitted");
      onRefreshSummary();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SubPageShell title="Help & Support" onBack={onBack}>
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-white">Open a Support Request</h2>
        <input
          type="text"
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (e.g. Order ID or key activation query)"
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
        />
        <textarea
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe your order ID or question..."
          className="w-full rounded-xl bg-[#060608] border border-slate-800 p-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-5 text-xs font-bold text-white"
        >
          {submitting ? "Submitting..." : "Submit Ticket"}
        </button>
      </form>

      {tickets.length > 0 && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{t.subject}</span>
                <span className="text-xs font-semibold text-emerald-400">{t.status}</span>
              </div>
              <p className="text-xs text-slate-400">{t.message}</p>
              <div className="text-[11px] text-slate-500">{formatDateTime(t.created_at)}</div>
            </div>
          ))}
        </div>
      )}
    </SubPageShell>
  );
}

function SubPageShell({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-10 w-10 rounded-xl bg-[#0D0E13] border border-slate-800 flex items-center justify-center text-slate-200 hover:border-[#E11D48]"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h1 className="font-display text-xl font-bold text-white">{title}</h1>
      </div>
      {children}
    </div>
  );
}

function ProfileMenuRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[64px] px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#141720] transition-colors"
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className="h-10 w-10 rounded-xl bg-[#060608] border border-slate-800 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white">{title}</div>
          <div className="text-xs text-slate-400 truncate">{subtitle}</div>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
    </button>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-8 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
      <CheckCircle2 className="h-6 w-6 text-slate-600" />
      <span>{text}</span>
    </div>
  );
}
