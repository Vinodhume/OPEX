import React, { useEffect, useState } from "react";
import {
  ShieldAlert,
  KeyRound,
  Package,
  Link2,
  BarChart3,
  Sliders,
  ArrowLeft,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Users,
  CalendarClock,
  Bell,
  Ban,
  ShieldCheck,
  Boxes,
  ToggleLeft,
  ToggleRight,
  ClipboardList,
  Download,
  Flame,
  Clock,
  Send,
  Edit3,
} from "lucide-react";
import { api, formatDateShort, formatDateTime, formatInr, setAdminToken } from "../api";
import { GamingImage } from "./MediaAndCards";
import type {
  AdminDashboardData,
  MediafirePreview,
  Product,
  PromoConfig,
  PushAdminData,
  StoreBanners,
  StorefrontData,
  StoreOffer,
} from "../types";

export function DeveloperAccessScreen({
  onAuthorized,
  onBack,
  onNotify,
}: {
  isSignedIn?: boolean;
  onOpenCustomerAuth?: () => void;
  onAuthorized: () => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}) {
  const [statusMode, setStatusMode] = useState<
    "loading" | "env_secret" | "claimed_passcode" | "needs_first_run_setup"
  >("loading");
  const [passcode, setPasscode] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .getAdminAuthStatus()
      .then((res) => setStatusMode(res.mode))
      .catch((err) => onNotify((err as Error).message));
  }, [onNotify]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res =
        statusMode === "needs_first_run_setup"
          ? await api.claimAdminPasscode(passcode)
          : await api.verifyAdminPasscode(passcode);
      setAdminToken(res.adminToken);
      setPasscode("");
      onNotify("Developer Dashboard unlocked");
      onAuthorized();
    } catch (err) {
      const msg = (err as Error).message || "Access Denied";
      setErrorMsg(msg);
      onNotify(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <div className="rounded-3xl bg-[#0D0E13] border border-[#E11D48]/50 p-7 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="h-9 w-9 rounded-xl bg-[#060608] border border-slate-800 flex items-center justify-center text-slate-300 hover:border-slate-600"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-mono-data text-[#FF1E38]">100KSOON · DEVELOPER ACCESS</span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-white">
            {statusMode === "needs_first_run_setup"
              ? "Set Developer Password"
              : "Developer Access"}
          </h1>
          <p className="text-sm text-slate-400">
            {statusMode === "needs_first_run_setup"
              ? "Enter a developer password once to initialize secure backend access."
              : "Enter the developer password to open the Developer Dashboard."}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[#FF1E38]/15 border border-[#FF1E38]/50 px-3.5 py-2.5 text-xs font-semibold text-red-200 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF1E38]" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            required
            autoFocus
            minLength={6}
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
            placeholder={
              statusMode === "needs_first_run_setup"
                ? "Create developer password (6+ characters)"
                : "Enter developer password"
            }
            className="w-full min-h-[46px] rounded-xl bg-[#060608] border border-slate-800 px-4 text-sm text-white focus:border-[#E11D48] focus:outline-none"
          />

          <button
            type="submit"
            disabled={submitting || statusMode === "loading"}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-sm font-bold text-white hover:brightness-110 disabled:opacity-60"
          >
            {submitting
              ? "Verifying..."
              : statusMode === "needs_first_run_setup"
              ? "Initialize & Unlock Dashboard"
              : "Unlock Developer Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}

type DevPanel =
  | "stock"
  | "offers"
  | "products"
  | "sales"
  | "keys"
  | "users"
  | "subscriptions"
  | "mediafire"
  | "notifications"
  | "audit"
  | "customize";

export function DeveloperDashboardScreen({
  storefront,
  onRefreshStorefront,
  onExit,
  onNotify,
}: {
  storefront: StorefrontData;
  onRefreshStorefront: () => void;
  onExit: () => void;
  onNotify: (msg: string) => void;
}) {
  const [panel, setPanel] = useState<DevPanel>("stock");
  const [stats, setStats] = useState<AdminDashboardData | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const loadDashboard = async () => {
    setLoadingStats(true);
    try {
      const data = await api.getAdminDashboard();
      setStats(data);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const refreshAll = () => {
    loadDashboard();
    onRefreshStorefront();
  };

  return (
    <div className="space-y-6 pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-[#0D0E13] border border-slate-800 p-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            100KSOON Developer Console
          </h1>
          <p className="text-xs text-slate-400">
            RBAC-verified operations: stock toggles, plan keys, download analytics, audit logs, users & MediaFire.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loadingStats}
            className="min-h-[40px] rounded-xl border border-slate-700 bg-[#060608] px-3.5 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              onExit();
            }}
            className="min-h-[40px] rounded-xl border border-[#E11D48]/40 bg-[#161922] px-4 text-xs font-semibold text-white hover:bg-[#E11D48]/20"
          >
            Logout
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ["stock", "Stock Management", Boxes],
            ["offers", "Limited Offers", Flame],
            ["keys", "Key Management", KeyRound],
            ["sales", "Download Analytics", BarChart3],
            ["products", "Products & Tiers", Package],
            ["users", "Users & Fraud", Users],
            ["subscriptions", "Subscriptions", CalendarClock],
            ["mediafire", "MediaFire Links", Link2],
            ["notifications", "Notifications", Bell],
            ["audit", "Audit Logs", ClipboardList],
            ["customize", "Banners & Promo", Sliders],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPanel(id)}
            className={`min-h-[42px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              panel === id
                ? "bg-[#DC2626] text-white"
                : "bg-[#0D0E13] border border-slate-800 text-slate-300 hover:border-slate-600"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {panel === "stock" && (
        <StockManagementPanel
          products={storefront.products}
          onRefresh={refreshAll}
          onOpenProductEditor={() => setPanel("products")}
          onNotify={onNotify}
        />
      )}

      {panel === "offers" && (
        <OffersManagementPanel
          products={storefront.products}
          onRefreshStorefront={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "sales" && stats && (
        <SalesManagementPanel stats={stats} onRefresh={refreshAll} onNotify={onNotify} />
      )}

      {panel === "users" && stats && (
        <UsersManagementPanel stats={stats} onRefresh={refreshAll} onNotify={onNotify} />
      )}

      {panel === "subscriptions" && stats && (
        <SubscriptionsManagementPanel
          products={storefront.products}
          stats={stats}
          onRefresh={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "products" && (
        <ProductManagementPanel
          storefront={storefront}
          onRefresh={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "keys" && stats && (
        <KeyManagementPanel
          products={storefront.products}
          stats={stats}
          onRefresh={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "mediafire" && (
        <MediafireManagementPanel
          products={storefront.products}
          onRefresh={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "notifications" && stats && (
        <NotificationsPanel
          products={storefront.products}
          stats={stats}
          onRefreshStorefront={refreshAll}
          onNotify={onNotify}
        />
      )}

      {panel === "audit" && stats && <AuditLogsPanel stats={stats} />}

      {panel === "customize" && (
        <AppCustomizationPanel
          storefront={storefront}
          onRefresh={refreshAll}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

/* ==================== STOCK MANAGEMENT PANEL ==================== */
function StockManagementPanel({
  products,
  onRefresh,
  onOpenProductEditor,
  onNotify,
}: {
  products: Product[];
  onRefresh: () => void;
  onOpenProductEditor: () => void;
  onNotify: (msg: string) => void;
}) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const inStockCount = products.filter((p) => p.isInStock && p.availableKeyCount > 0).length;
  const outStockCount = products.length - inStockCount;

  const handleToggle = async (product: Product) => {
    const nextState = !product.stockToggleOn;
    setUpdatingId(product.id);
    try {
      await api.toggleProductStock(product.id, nextState);
      onNotify(
        `${product.name} marked ${nextState ? "IN STOCK" : "OUT OF STOCK"} live on homepage`
      );
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Products" value={String(products.length)} />
        <StatCard label="In Stock (Available)" value={String(inStockCount)} accent="text-emerald-400" />
        <StatCard label="Out of Stock" value={String(outStockCount)} accent="text-[#FF1E38]" />
      </div>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Live Product Stock Control
            </h2>
            <p className="text-xs text-slate-400">
              Toggle In Stock / Out of Stock per product. Updates storefront and Razorpay checkout immediately with no app rebuild.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenProductEditor}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-[#060608] px-3.5 text-xs font-semibold text-slate-200 hover:border-[#E11D48] self-start"
          >
            Edit Prices & Images
          </button>
        </div>

        <div className="divide-y divide-slate-800/80">
          {products.map((p) => {
            const available = p.stockToggleOn && p.availableKeyCount > 0;
            const busy = updatingId === p.id;
            return (
              <div
                key={p.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-14 w-14 rounded-xl bg-[#060608] border border-slate-800 p-1.5 shrink-0 flex items-center justify-center">
                    <GamingImage
                      src={p.thumbnailUrl}
                      alt={p.name}
                      className={`h-full w-full object-contain rounded-lg ${!available ? "grayscale opacity-60" : ""}`}
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white truncate">
                        {p.name}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          available ? "text-emerald-400" : "text-[#FF1E38]"
                        }`}
                      >
                        {available ? "IN STOCK" : "OUT OF STOCK"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {p.plans.map((pl) => `${pl.days}D ${formatInr(pl.pricePaise)}`).join(" · ")}
                      <span aria-hidden="true"> · </span>
                      {p.availableKeyCount} keys in vault
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggle(p)}
                    className={`min-h-[42px] rounded-xl px-4 text-xs font-bold inline-flex items-center gap-2 border transition-colors ${
                      p.stockToggleOn
                        ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25"
                        : "bg-[#FF1E38]/15 border-[#FF1E38]/50 text-red-300 hover:bg-[#FF1E38]/25"
                    } disabled:opacity-60`}
                  >
                    {p.stockToggleOn ? (
                      <ToggleRight className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <ToggleLeft className="h-5 w-5 text-[#FF1E38]" />
                    )}
                    <span>
                      {busy
                        ? "Updating..."
                        : p.stockToggleOn
                        ? "In Stock (Turn OFF)"
                        : "Out of Stock (Turn ON)"}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== USERS & FRAUD PANEL ==================== */
function UsersManagementPanel({
  stats,
  onRefresh,
  onNotify,
}: {
  stats: AdminDashboardData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = stats.users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-white">
          Registered Accounts ({stats.users.length})
        </h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search user name, email, phone..."
          className="min-h-[40px] w-full sm:w-72 rounded-xl bg-[#0D0E13] border border-slate-800 px-3.5 text-xs text-white"
        />
      </div>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Verified Contacts</th>
              <th className="py-3 px-4">Activity</th>
              <th className="py-3 px-4">Status / Role</th>
              <th className="py-3 px-4">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4">
                  <div className="font-semibold text-white">{u.display_name}</div>
                  <div className="font-mono-data text-[11px] text-slate-400">{u.email}</div>
                </td>
                <td className="py-3 px-4 text-slate-300">
                  <div>Email: {u.email_verified ? "Verified" : "Pending"}</div>
                  <div>Phone: {u.phone || "—"} {u.phone_verified ? "(Verified)" : ""}</div>
                </td>
                <td className="py-3 px-4 font-mono-data text-slate-300">
                  {u.paid_orders_count} orders · {u.active_subs_count} active
                </td>
                <td className="py-3 px-4 space-y-0.5">
                  <div className={u.is_suspended ? "text-[#FF1E38] font-bold" : "text-emerald-400 font-semibold"}>
                    {u.is_suspended ? "SUSPENDED" : "ACTIVE"}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {u.is_admin ? "Admin" : "Customer"} · Joined {formatDateShort(u.created_at)}
                  </div>
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.suspendUser(u.id, !u.is_suspended);
                          onNotify(u.is_suspended ? "Account reinstated" : "Account suspended");
                          onRefresh();
                        } catch (err) {
                          onNotify((err as Error).message);
                        }
                      }}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold inline-flex items-center gap-1 ${
                        u.is_suspended
                          ? "border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
                          : "border-[#FF1E38]/40 text-red-300 hover:bg-[#FF1E38]/10"
                      }`}
                    >
                      <Ban className="h-3 w-3" />
                      <span>{u.is_suspended ? "Reinstate" : "Suspend"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.setUserAdminRole(u.id, !u.is_admin);
                          onNotify(u.is_admin ? "Admin permission removed" : "Promoted to Admin");
                          onRefresh();
                        } catch (err) {
                          onNotify((err as Error).message);
                        }
                      }}
                      className="min-h-[34px] rounded-lg border border-slate-700 px-2.5 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 hover:border-slate-500"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>{u.is_admin ? "Revoke Admin" : "Make Admin"}</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ==================== SUBSCRIPTIONS & MANUAL ACCESS ==================== */
function SubscriptionsManagementPanel({
  products,
  stats,
  onRefresh,
  onNotify,
}: {
  products: Product[];
  stats: AdminDashboardData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [userId, setUserId] = useState(stats.users[0]?.id ?? "");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [planDays, setPlanDays] = useState("7");
  const [granting, setGranting] = useState(false);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !productId) return;
    setGranting(true);
    try {
      await api.grantSubscription(userId, productId, Number(planDays) || 7);
      onNotify("Manual product subscription granted");
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGrant}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-white">
            Grant Legitimate Product Access Manually
          </h2>
          <p className="text-xs text-slate-400">
            Assign or extend an authenticated user&apos;s subscription validity directly from the backend.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
          >
            {stats.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.display_name} ({u.email})
              </option>
            ))}
          </select>

          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={planDays}
            onChange={(e) => setPlanDays(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
          >
            <option value="7">7 Days</option>
            <option value="12">12 Days</option>
            <option value="30">30 Days</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={granting || !userId}
          className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-5 text-xs font-bold text-white"
        >
          {granting ? "Granting..." : "Grant Subscription Access"}
        </button>
      </form>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-white">
          All Subscriptions ({stats.subscriptions.length})
        </h3>
        {stats.subscriptions.length === 0 ? (
          <p className="text-xs text-slate-400">No subscriptions created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Product / Plan</th>
                  <th className="py-2.5 pr-4">Expires</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {stats.subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-4 text-slate-300">{sub.user_email}</td>
                    <td className="py-2.5 pr-4 text-white font-semibold">
                      {sub.product_name} ({sub.validity_label})
                    </td>
                    <td className="py-2.5 pr-4 font-mono-data text-slate-400">
                      {formatDateShort(sub.expires_at)}
                    </td>
                    <td
                      className={`py-2.5 pr-4 font-bold ${
                        sub.status === "ACTIVE"
                          ? "text-emerald-400"
                          : sub.status === "REVOKED"
                          ? "text-[#FF1E38]"
                          : "text-slate-400"
                      }`}
                    >
                      {sub.status}
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateSubscription(sub.id, { addDays: 7, status: "ACTIVE" });
                            onNotify("Extended +7 Days");
                            onRefresh();
                          }}
                          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-500"
                        >
                          +7 Days
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = sub.status === "REVOKED" ? "ACTIVE" : "REVOKED";
                            await api.updateSubscription(sub.id, { status: next });
                            onNotify(`Subscription set to ${next}`);
                            onRefresh();
                          }}
                          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#FF1E38]"
                        >
                          {sub.status === "REVOKED" ? "Activate" : "Revoke"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== LIMITED OFFERS MANAGEMENT PANEL ==================== */
function toLocalDateTimeInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function OffersManagementPanel({
  products,
  onRefreshStorefront,
  onNotify,
}: {
  products: Product[];
  onRefreshStorefront: () => void;
  onNotify: (msg: string) => void;
}) {
  const defaultProduct =
    products.find((p) => p.id === "prod_drip_client") ?? products[0];
  const defaultPlan =
    defaultProduct?.plans.find((pl) => pl.days === 30) ??
    defaultProduct?.plans[0] ?? { days: 30, pricePaise: 69900 };

  const [offers, setOffers] = useState<StoreOffer[]>([]);
  const [serverNow, setServerNow] = useState<number>(Date.now());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("Flash Drop — 30 Days Deal");
  const [productId, setProductId] = useState(defaultProduct?.id ?? "");
  const [planDays, setPlanDays] = useState<number>(defaultPlan.days);
  const [originalInr, setOriginalInr] = useState<string>(
    String(Math.round(defaultPlan.pricePaise / 100))
  );
  const [offerInr, setOfferInr] = useState<string>(
    String(Math.max(99, Math.round(defaultPlan.pricePaise / 100) - 200))
  );
  const [durationMinutes, setDurationMinutes] = useState<string>("1440");
  const [startsAtInput, setStartsAtInput] = useState<string>(() =>
    toLocalDateTimeInput(Date.now())
  );
  const [expiresAtInput, setExpiresAtInput] = useState<string>(() =>
    toLocalDateTimeInput(Date.now() + 1440 * 60 * 1000)
  );
  const [isPublished, setIsPublished] = useState(true);
  const [autoNotifyEnabled, setAutoNotifyEnabled] = useState(true);
  const [notifyFreqMinutes, setNotifyFreqMinutes] = useState<string>("120");

  const loadOffers = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminOffers();
      setOffers(res.offers);
      setServerNow(res.serverNow);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOffers();
  }, []);

  const syncPlanPrice = (nextProductId: string, nextPlanDays: number) => {
    const prod = products.find((p) => p.id === nextProductId);
    const plan = prod?.plans.find((pl) => pl.days === nextPlanDays);
    if (plan) {
      const regularRupees = Math.round(plan.pricePaise / 100);
      setOriginalInr(String(regularRupees));
      if (!editingId) {
        setOfferInr(String(Math.max(49, regularRupees - 150)));
      }
    }
  };

  const handleDurationChange = (minsRaw: string) => {
    setDurationMinutes(minsRaw);
    const mins = Number(minsRaw);
    if (Number.isFinite(mins) && mins > 0) {
      const startMs = new Date(startsAtInput).getTime() || Date.now();
      setExpiresAtInput(toLocalDateTimeInput(startMs + mins * 60 * 1000));
    }
  };

  const resetForm = () => {
    const p = products.find((x) => x.id === "prod_drip_client") ?? products[0];
    const pl = p?.plans.find((x) => x.days === 30) ?? p?.plans[0];
    const now = Date.now();
    setEditingId(null);
    setTitle("Flash Drop — Limited Offer");
    setProductId(p?.id ?? "");
    setPlanDays(pl?.days ?? 30);
    setOriginalInr(String(Math.round((pl?.pricePaise ?? 69900) / 100)));
    setOfferInr(String(Math.max(49, Math.round((pl?.pricePaise ?? 69900) / 100) - 200)));
    setDurationMinutes("1440");
    setStartsAtInput(toLocalDateTimeInput(now));
    setExpiresAtInput(toLocalDateTimeInput(now + 1440 * 60 * 1000));
    setIsPublished(true);
    setAutoNotifyEnabled(true);
    setNotifyFreqMinutes("120");
  };

  const startEditOffer = (offer: StoreOffer) => {
    setEditingId(offer.id);
    setTitle(offer.title);
    setProductId(offer.productId);
    setPlanDays(offer.planDays);
    setOriginalInr(String(Math.round(offer.originalPricePaise / 100)));
    setOfferInr(String(Math.round(offer.offerPricePaise / 100)));
    setDurationMinutes(String(offer.durationMinutes));
    setStartsAtInput(toLocalDateTimeInput(offer.startsAt));
    setExpiresAtInput(toLocalDateTimeInput(offer.expiresAt));
    setIsPublished(offer.isPublished);
    setAutoNotifyEnabled(offer.autoNotifyEnabled);
    setNotifyFreqMinutes(String(offer.notifyFrequencyMinutes));
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const offerPricePaise = Math.round(Number(offerInr) * 100);
    const originalPricePaise = Math.round(Number(originalInr) * 100);
    const startsAt = new Date(startsAtInput).getTime();
    const expiresAt = new Date(expiresAtInput).getTime();
    const durMins = Math.max(1, Math.round(Number(durationMinutes) || 60));
    const freqMins = Math.max(15, Math.round(Number(notifyFreqMinutes) || 120));

    if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || expiresAt <= startsAt) {
      onNotify("Expiry date & time must be after start date & time.");
      return;
    }
    if (!Number.isFinite(offerPricePaise) || offerPricePaise <= 0) {
      onNotify("Enter a valid offer price.");
      return;
    }
    if (offerPricePaise >= originalPricePaise) {
      onNotify("Offer price must be lower than the original price.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveAdminOffer({
        id: editingId ?? undefined,
        title: title.trim(),
        productId,
        planDays,
        offerPricePaise,
        originalPricePaise,
        durationMinutes: durMins,
        startsAt,
        expiresAt,
        isPublished,
        autoNotifyEnabled,
        notifyFrequencyMinutes: freqMins,
      });
      onNotify(editingId ? `Offer updated (${res.status})` : `Offer created (${res.status})`);
      resetForm();
      await loadOffers();
      onRefreshStorefront();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const activeCount = offers.filter((o) => o.status === "ACTIVE").length;
  const expiredCount = offers.filter((o) => o.status === "EXPIRED").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Offers" value={String(offers.length)} />
        <StatCard label="Active Live Offer" value={String(activeCount)} accent="text-emerald-400" />
        <StatCard label="Expired Offers" value={String(expiredCount)} accent="text-[#FF1E38]" />
      </div>

      <form
        onSubmit={handleSaveOffer}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#FF1E38]" />
              <span>{editingId ? "Edit Limited-Time Offer" : "Create Limited-Time Offer"}</span>
            </h2>
            <p className="text-xs text-slate-400">
              Server-verified countdown and checkout pricing. Expired offers stop permanently without auto-restart.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-500"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Offer Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Drop — 28% OFF"
              className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white focus:border-[#E11D48] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Product</label>
              <select
                value={productId}
                onChange={(e) => {
                  setProductId(e.target.value);
                  syncPlanPrice(e.target.value, planDays);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Validity Plan</label>
              <select
                value={planDays}
                onChange={(e) => {
                  const days = Number(e.target.value);
                  setPlanDays(days);
                  syncPlanPrice(productId, days);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              >
                <option value={7}>7 Days</option>
                <option value={12}>12 Days</option>
                <option value={30}>30 Days</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Offer Price (₹)</label>
              <input
                type="number"
                min={1}
                required
                value={offerInr}
                onChange={(e) => setOfferInr(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 font-mono-data text-sm text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Original (₹)</label>
              <input
                type="number"
                min={1}
                required
                value={originalInr}
                onChange={(e) => setOriginalInr(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 font-mono-data text-sm text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Duration (Min)</label>
              <input
                type="number"
                min={1}
                required
                value={durationMinutes}
                onChange={(e) => handleDurationChange(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 font-mono-data text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Start Date & Time</label>
              <input
                type="datetime-local"
                required
                value={startsAtInput}
                onChange={(e) => setStartsAtInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Expiry Date & Time</label>
              <input
                type="datetime-local"
                required
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 accent-[#E11D48]"
            />
            <span>Publish offer on homepage banner</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoNotifyEnabled}
              onChange={(e) => setAutoNotifyEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#E11D48]"
            />
            <span>Auto-send push reminder while active</span>
          </label>

          {autoNotifyEnabled && (
            <div className="inline-flex items-center gap-2 text-xs text-slate-300">
              <span>Every</span>
              <input
                type="number"
                min={15}
                value={notifyFreqMinutes}
                onChange={(e) => setNotifyFreqMinutes(e.target.value)}
                className="w-20 min-h-[34px] rounded-lg bg-[#060608] border border-slate-700 px-2 font-mono-data text-xs text-white"
              />
              <span>minutes</span>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
        >
          {saving ? "Saving Offer..." : editingId ? "Save Offer Changes" : "Create & Save Offer"}
        </button>
      </form>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-white">Configured Offers</h3>
            <p className="text-xs text-slate-400">
              Server clock reference: {formatDateTime(serverNow)}
            </p>
          </div>
          <button
            type="button"
            onClick={loadOffers}
            className="min-h-[36px] rounded-xl border border-slate-700 bg-[#060608] px-3 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {offers.length === 0 ? (
          <div className="rounded-xl bg-[#060608] border border-slate-800 p-6 text-center text-xs text-slate-400">
            No limited-time offers configured yet.
          </div>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => {
              const isExpired = offer.status === "EXPIRED";
              const isActive = offer.status === "ACTIVE";
              return (
                <div
                  key={offer.id}
                  className="rounded-2xl bg-[#060608] border border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <GamingImage
                      src={offer.productThumbnailUrl}
                      alt={offer.productName}
                      className="h-14 w-14 rounded-xl object-cover border border-slate-800 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white truncate">
                          {offer.title}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isActive
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : isExpired
                              ? "bg-[#FF1E38]/15 text-[#FF1E38] border border-[#FF1E38]/30"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {offer.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300">
                        {offer.productName} · {offer.planDays} Days ·{" "}
                        <span className="font-mono-data font-bold text-white">
                          {formatInr(offer.offerPricePaise)}
                        </span>{" "}
                        <span className="line-through text-slate-500 font-mono-data">
                          {formatInr(offer.originalPricePaise)}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-data text-slate-400">
                        {formatDateTime(offer.startsAt)} → {formatDateTime(offer.expiresAt)}
                        {offer.autoNotifyEnabled
                          ? ` · Auto-notify q/${offer.notifyFrequencyMinutes}m`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isExpired && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.publishAdminOffer(offer.id, !offer.isPublished);
                          onNotify(
                            !offer.isPublished
                              ? "Offer published to storefront"
                              : "Offer unpublished"
                          );
                          loadOffers();
                          onRefreshStorefront();
                        }}
                        className={`min-h-[36px] rounded-xl border px-3 text-xs font-semibold ${
                          offer.isPublished
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        {offer.isPublished ? "Unpublish" : "Publish"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEditOffer(offer)}
                      className="min-h-[36px] rounded-xl border border-slate-700 bg-[#0D0E13] px-3 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 hover:border-slate-500"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteAdminOffer(offer.id);
                        onNotify("Offer deleted");
                        loadOffers();
                        onRefreshStorefront();
                      }}
                      className="min-h-[36px] rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5 hover:bg-[#E11D48]/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== NOTIFICATIONS PANEL ==================== */
function NotificationsPanel({
  products,
  stats,
  onRefreshStorefront,
  onNotify,
}: {
  products: Product[];
  stats: AdminDashboardData;
  onRefreshStorefront: () => void;
  onNotify: (msg: string) => void;
}) {
  const [pushData, setPushData] = useState<PushAdminData | null>(null);
  const [loadingPush, setLoadingPush] = useState(true);

  const [globalEnabled, setGlobalEnabled] = useState(true);
  const [autoPromoEnabled, setAutoPromoEnabled] = useState(true);
  const [freqMinutes, setFreqMinutes] = useState("120");
  const [savingConfig, setSavingConfig] = useState(false);

  const [targetScope, setTargetScope] = useState<"push_all" | "push_product" | "in_app_user">(
    "push_all"
  );
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [userId, setUserId] = useState(stats.users[0]?.id ?? "");
  const [isPromotional, setIsPromotional] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledForInput, setScheduledForInput] = useState(() =>
    toLocalDateTimeInput(Date.now() + 30 * 60 * 1000)
  );
  const [sending, setSending] = useState(false);

  const loadPush = async () => {
    setLoadingPush(true);
    try {
      const data = await api.getAdminPush();
      setPushData(data);
      setGlobalEnabled(data.config.enabled);
      setAutoPromoEnabled(data.config.autoPromoEnabled);
      setFreqMinutes(String(data.config.autoPromoFrequencyMinutes));
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoadingPush(false);
    }
  };

  useEffect(() => {
    loadPush();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const mins = Math.max(15, Math.round(Number(freqMinutes) || 120));
      await api.updateAdminPushConfig({
        enabled: globalEnabled,
        autoPromoEnabled,
        autoPromoFrequencyMinutes: mins,
      });
      onNotify("Push notification configuration saved");
      await loadPush();
      onRefreshStorefront();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      if (targetScope === "in_app_user") {
        await api.sendUserNotification({
          userId: userId || undefined,
          title: title.trim(),
          message: message.trim(),
          type: isPromotional ? "PROMOTION" : "ANNOUNCEMENT",
        });
        onNotify("In-app notification delivered to user");
      } else {
        const scheduledMs = scheduleEnabled
          ? new Date(scheduledForInput).getTime()
          : null;
        if (scheduleEnabled && (!scheduledMs || scheduledMs <= Date.now())) {
          onNotify("Choose a future schedule date & time.");
          setSending(false);
          return;
        }
        const res = await api.sendAdminPush({
          title: title.trim(),
          message: message.trim(),
          productId: targetScope === "push_product" ? productId : null,
          isPromotional,
          scheduledFor: scheduledMs,
        });
        onNotify(
          res.scheduled
            ? "Push notification scheduled"
            : `Push campaign sent (${res.deliveredCount ?? 0} delivered, ${res.failedCount ?? 0} failed)`
        );
        await loadPush();
      }
      setTitle("");
      setMessage("");
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const pushStats = pushData?.stats;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <StatCard
          label="Active Subscribers"
          value={String(pushStats?.totalSubscribers ?? 0)}
          accent="text-emerald-400"
        />
        <StatCard
          label="Promo Eligible / Opted Out"
          value={`${pushStats?.eligiblePromoSubscribers ?? 0} / ${pushStats?.optedOutCount ?? 0}`}
        />
        <StatCard
          label="Delivered / Failed"
          value={`${pushStats?.totalDelivered ?? 0} / ${pushStats?.totalFailed ?? 0}`}
        />
        <StatCard
          label="Scheduled / App Installs"
          value={`${pushStats?.scheduledCount ?? 0} / ${pushStats?.pwaInstallCount ?? 0}`}
          accent="text-[#FF1E38]"
        />
      </div>

      {/* Global Push & Auto-Promo Settings */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Notification Automation &amp; Controls
            </h2>
            <p className="text-xs text-slate-400">
              Enable or pause Web Push delivery and configure automatic promotional offer broadcasts.
            </p>
          </div>
          <button
            type="button"
            onClick={loadPush}
            className="min-h-[36px] rounded-xl border border-slate-700 bg-[#060608] px-3 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingPush ? "animate-spin" : ""}`} />
            <span>Sync Stats</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <label className="rounded-xl bg-[#060608] border border-slate-800 px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-white">Master Push Delivery</div>
              <div className="text-[11px] text-slate-400">
                {globalEnabled ? "Active for subscribers" : "Paused globally"}
              </div>
            </div>
            <input
              type="checkbox"
              checked={globalEnabled}
              onChange={(e) => setGlobalEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#E11D48]"
            />
          </label>

          <label className="rounded-xl bg-[#060608] border border-slate-800 px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-white">Auto Promotional Alerts</div>
              <div className="text-[11px] text-slate-400">
                {autoPromoEnabled ? "Automatic offers active" : "Manual sending only"}
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoPromoEnabled}
              onChange={(e) => setAutoPromoEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#E11D48]"
            />
          </label>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">
              Auto-Promo Frequency (Minutes)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={15}
                value={freqMinutes}
                onChange={(e) => setFreqMinutes(e.target.value)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 font-mono-data text-sm text-white"
              />
              <button
                type="submit"
                disabled={savingConfig}
                className="min-h-[42px] rounded-xl bg-[#161922] border border-[#E11D48]/50 px-4 text-xs font-bold text-white hover:bg-[#DC2626]"
              >
                {savingConfig ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Send or Schedule Push Campaign */}
      <form
        onSubmit={handleSend}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <div>
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Send className="h-4 w-4 text-[#FF1E38]" />
            <span>Send or Schedule Store Notification</span>
          </h3>
          <p className="text-xs text-slate-400">
            Broadcast to all opted-in subscribers, highlight a specific product, or target one user.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Audience Target</label>
            <select
              value={targetScope}
              onChange={(e) =>
                setTargetScope(e.target.value as "push_all" | "push_product" | "in_app_user")
              }
              className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
            >
              <option value="push_all">All Push Subscribers + In-App Feed</option>
              <option value="push_product">Product-Specific Notification (All Subscribers)</option>
              <option value="in_app_user">Single User (In-App Alert)</option>
            </select>
          </div>

          {targetScope === "push_product" && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Featured Product</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {targetScope === "in_app_user" && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Select User</label>
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              >
                {stats.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Notification Title (e.g. DRIP CLIENT v4.2 Update Live)"
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
        />

        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write notification message..."
          className="w-full rounded-xl bg-[#060608] border border-slate-800 p-3.5 text-sm text-white"
        />

        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isPromotional}
              onChange={(e) => setIsPromotional(e.target.checked)}
              className="h-4 w-4 accent-[#E11D48]"
            />
            <span>Promotional alert (respects user opt-out preference)</span>
          </label>

          {targetScope !== "in_app_user" && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#E11D48]"
              />
              <span>Schedule for later</span>
            </label>
          )}

          {scheduleEnabled && targetScope !== "in_app_user" && (
            <input
              type="datetime-local"
              value={scheduledForInput}
              onChange={(e) => setScheduledForInput(e.target.value)}
              className="min-h-[38px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={sending}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
        >
          {sending
            ? "Processing..."
            : scheduleEnabled && targetScope !== "in_app_user"
            ? "Schedule Push Notification"
            : "Send Notification Now"}
        </button>
      </form>

      {/* Campaign History & Scheduled Queue */}
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <span>Push Campaign Queue &amp; Delivery History</span>
          </h3>
        </div>

        {!pushData || pushData.campaigns.length === 0 ? (
          <div className="rounded-xl bg-[#060608] border border-slate-800 p-6 text-center text-xs text-slate-400">
            No push campaigns sent or scheduled yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Campaign</th>
                  <th className="py-2.5 pr-4">Trigger</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Delivered / Failed</th>
                  <th className="py-2.5 pr-4">When</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {pushData.campaigns.map((c) => (
                  <tr key={c.id} className="text-slate-200">
                    <td className="py-3 pr-4 max-w-[260px]">
                      <div className="font-semibold text-white truncate">{c.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{c.message}</div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap font-mono-data text-[11px]">
                      {c.trigger_type} · {c.is_promotional ? "PROMO" : "CORE"}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          c.status === "SENT"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : c.status === "SCHEDULED"
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap font-mono-data">
                      {c.delivered_count} / {c.failed_count} (target {c.target_count})
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap text-[11px] text-slate-400">
                      {c.status === "SCHEDULED"
                        ? formatDateTime(c.scheduled_for)
                        : formatDateTime(c.sent_at ?? c.created_at)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {c.status === "SCHEDULED" ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.cancelScheduledPush(c.id);
                            onNotify("Scheduled campaign cancelled");
                            loadPush();
                          }}
                          className="rounded-lg border border-[#E11D48]/40 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-[#E11D48]/15"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== KEY MANAGEMENT ==================== */
function KeyManagementPanel({
  products,
  stats,
  onRefresh,
  onNotify,
}: {
  products: Product[];
  stats: AdminDashboardData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const [uploadPlanDays, setUploadPlanDays] = useState<string>("7");
  const [batchName, setBatchName] = useState("Batch_10_Keys");
  const [rawKeys, setRawKeys] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("ALL");
  const [keyTab, setKeyTab] = useState<"AVAILABLE" | "USED_OR_ASSIGNED">("AVAILABLE");
  const [submitting, setSubmitting] = useState(false);

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const fill10SequentialTemplate = () => {
    const prefix = selectedProductId.replace("prod_", "").toUpperCase().slice(0, 4) || "100K";
    const planTag = uploadPlanDays === "0" ? "ALL" : `${uploadPlanDays}D`;
    const startIdx = stats.keys.length + 1;
    const sample = Array.from({ length: 10 }, (_, idx) => {
      const code = Math.random().toString(36).slice(2, 6).toUpperCase();
      return `100K-${prefix}-${planTag}-${String(startIdx + idx).padStart(4, "0")}-${code}`;
    }).join("\n");
    setRawKeys(sample);
  };

  const handleUploadBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) return;
    const keys = rawKeys
      .split(/[\n,;]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (keys.length === 0) {
      onNotify("Enter or paste at least one activation key.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.uploadKeyBatch(
        selectedProductId,
        batchName,
        keys,
        Number(uploadPlanDays) || 0
      );
      setRawKeys("");
      onNotify(
        `Added ${res.addedTotal} unique keys (${res.skippedDuplicates} duplicates skipped, ${res.fulfilledPendingCount} pending orders fulfilled)`
      );
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const productKeys = stats.keys.filter((k) => {
    if (selectedProductId && k.product_id !== selectedProductId) return false;
    if (planFilter !== "ALL" && String(k.plan_days ?? 0) !== planFilter) return false;
    return true;
  });

  const availableList = productKeys.filter((k) => k.status === "AVAILABLE");
  const usedList = productKeys.filter((k) => k.status === "ASSIGNED" || k.status === "USED");

  return (
    <div className="space-y-6">
      {stats.notifications.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/40 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            <span>Pending Delivery Alerts ({stats.notifications.length})</span>
          </div>
          {stats.notifications.map((n) => (
            <p key={n.id} className="text-xs text-amber-200/90">
              {n.message}
            </p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Available Keys" value={String(stats.availableKeys)} accent="text-emerald-400" />
        <StatCard label="Total Assigned/Used" value={String(stats.deliveredKeys)} accent="text-slate-100" />
        <StatCard label="Redeemed (Used)" value={String(stats.usedKeys)} accent="text-slate-300" />
        <StatCard
          label="Pending Orders"
          value={String(stats.pendingOrdersCount)}
          accent={stats.pendingOrdersCount > 0 ? "text-[#FF1E38]" : "text-slate-300"}
        />
      </div>

      <form
        onSubmit={handleUploadBatch}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Upload Keys by Product &amp; Validity Plan
            </h2>
            <p className="text-xs text-slate-400">
              Remaining stock for {selectedProduct?.name ?? "product"}:{" "}
              <span className="font-mono-data text-white font-semibold">
                {selectedProduct?.availableKeyCount ?? 0}
              </span>{" "}
              · Duplicates automatically rejected
            </p>
          </div>
          <button
            type="button"
            onClick={fill10SequentialTemplate}
            className="min-h-[38px] rounded-xl border border-[#E11D48]/50 bg-[#E11D48]/10 px-3.5 text-xs font-semibold text-red-200 hover:bg-[#E11D48]/20 self-start"
          >
            Generate 10 Unique Keys
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.availableKeyCount} avail)
              </option>
            ))}
          </select>

          <select
            value={uploadPlanDays}
            onChange={(e) => setUploadPlanDays(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
          >
            <option value="7">7 Days Validity Keys</option>
            <option value="12">12 Days Validity Keys</option>
            <option value="30">30 Days Validity Keys</option>
            <option value="0">Any Plan (Universal Fallback)</option>
          </select>

          <input
            type="text"
            value={batchName}
            onChange={(e) => setBatchName(e.target.value)}
            placeholder="Batch Name"
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
        </div>

        <textarea
          rows={5}
          value={rawKeys}
          onChange={(e) => setRawKeys(e.target.value)}
          placeholder="Paste one or multiple unique keys (one per line or comma-separated)..."
          className="w-full rounded-xl bg-[#060608] border border-slate-800 p-3.5 font-mono-data text-xs text-white focus:border-[#E11D48] focus:outline-none"
        />

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-xs font-bold text-white"
        >
          {submitting ? "Uploading Batch..." : "Upload Keys to Inventory"}
        </button>
      </form>

      {/* Separated Available vs Used/Assigned Key Ledger */}
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setKeyTab("AVAILABLE")}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-bold border transition-colors ${
                keyTab === "AVAILABLE"
                  ? "bg-emerald-500/20 border-emerald-500/60 text-emerald-300"
                  : "bg-[#060608] border-slate-800 text-slate-400"
              }`}
            >
              Available Keys ({availableList.length})
            </button>
            <button
              type="button"
              onClick={() => setKeyTab("USED_OR_ASSIGNED")}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-bold border transition-colors ${
                keyTab === "USED_OR_ASSIGNED"
                  ? "bg-[#DC2626]/20 border-[#E11D48]/60 text-red-200"
                  : "bg-[#060608] border-slate-800 text-slate-400"
              }`}
            >
              Used / Assigned Keys ({usedList.length})
            </button>
          </div>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="min-h-[38px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
          >
            <option value="ALL">All Plans</option>
            <option value="7">7 Days Plan</option>
            <option value="12">12 Days Plan</option>
            <option value="30">30 Days Plan</option>
            <option value="0">Universal (Any Plan)</option>
          </select>
        </div>

        {keyTab === "AVAILABLE" ? (
          availableList.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              No available keys match the selected product and validity plan filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4">Seq</th>
                    <th className="py-2.5 pr-4">Key Value</th>
                    <th className="py-2.5 pr-4">Validity Plan</th>
                    <th className="py-2.5 pr-4">Batch</th>
                    <th className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {availableList.slice(0, 80).map((k) => (
                    <tr key={k.id}>
                      <td className="py-2.5 pr-4 font-mono-data text-slate-400">#{k.sequence_number}</td>
                      <td className="py-2.5 pr-4 font-mono-data font-semibold text-emerald-300">
                        {k.key_value}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">
                        {k.plan_days ? `${k.plan_days} Days` : "Universal"}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-400">{k.batch_id}</td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.deleteAvailableKey(k.id);
                              onNotify("Unused key removed");
                              onRefresh();
                            } catch (err) {
                              onNotify((err as Error).message);
                            }
                          }}
                          className="text-slate-400 hover:text-[#FF1E38] inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : usedList.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            No assigned or used keys recorded for this filter yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Seq</th>
                  <th className="py-2.5 pr-4">Key Value</th>
                  <th className="py-2.5 pr-4">Validity</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Assigned Buyer / Order &amp; TXN</th>
                  <th className="py-2.5">Assigned Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {usedList.slice(0, 80).map((k) => (
                  <tr key={k.id}>
                    <td className="py-2.5 pr-4 font-mono-data text-slate-400">#{k.sequence_number}</td>
                    <td className="py-2.5 pr-4 font-mono-data font-semibold text-white">{k.key_value}</td>
                    <td className="py-2.5 pr-4 text-slate-300">
                      {k.plan_days ? `${k.plan_days} Days` : "Universal"}
                    </td>
                    <td
                      className={`py-2.5 pr-4 font-semibold ${
                        k.status === "USED" ? "text-slate-400" : "text-amber-300"
                      }`}
                    >
                      {k.status}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-data text-slate-300">
                      {k.assigned_user_email ?? "—"} · #{k.assigned_order_id?.slice(0, 10) ?? "—"} ·{" "}
                      {k.razorpay_payment_id ?? "—"}
                    </td>
                    <td className="py-2.5 text-slate-400">{formatDateTime(k.assigned_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== PRODUCT MANAGEMENT (3-TIER PRICING) ==================== */
function ProductManagementPanel({
  storefront,
  onRefresh,
  onNotify,
}: {
  storefront: StorefrontData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [editingId, setEditingId] = useState<string>("");
  const [name, setName] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [price7Inr, setPrice7Inr] = useState("189");
  const [price12Inr, setPrice12Inr] = useState("299");
  const [price30Inr, setPrice30Inr] = useState("499");
  const [sortOrder, setSortOrder] = useState("10");
  const [fileSize, setFileSize] = useState("18.0 MB");
  const [categoryId, setCategoryId] = useState(storefront.categories[0]?.id ?? "cat_tactical");
  const [thumbnailUrl, setThumbnailUrl] = useState(storefront.gallery[2]?.url ?? "");
  const [mediafireUrl, setMediafireUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isInStock, setIsInStock] = useState(true);
  const [isPremium, setIsPremium] = useState(true);
  const [isTopPick, setIsTopPick] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadForEdit = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setShortDescription(p.shortDescription);
    setDescription(p.description);
    setPrice7Inr(String((p.plans.find((pl) => pl.days === 7)?.pricePaise ?? p.pricePaise) / 100));
    setPrice12Inr(String((p.plans.find((pl) => pl.days === 12)?.pricePaise ?? p.pricePaise) / 100));
    setPrice30Inr(String((p.plans.find((pl) => pl.days === 30)?.pricePaise ?? p.pricePaise) / 100));
    setSortOrder(String(p.sortOrder));
    setFileSize(p.fileSize);
    setCategoryId(p.categoryId);
    setThumbnailUrl(p.thumbnailUrl);
    setMediafireUrl("");
    setIsActive(p.isActive);
    setIsInStock(p.stockToggleOn);
    setIsPremium(p.isPremium);
    setIsTopPick(p.isTopPick);
    setIsFeatured(p.isFeatured);
  };

  const resetForm = () => {
    setEditingId("");
    setName("");
    setShortDescription("");
    setDescription("");
    setPrice7Inr("189");
    setPrice12Inr("299");
    setPrice30Inr("499");
    setSortOrder("10");
    setFileSize("18.0 MB");
    setCategoryId(storefront.categories[0]?.id ?? "cat_tactical");
    setThumbnailUrl(storefront.gallery[2]?.url ?? "");
    setMediafireUrl("");
    setIsActive(true);
    setIsInStock(true);
    setIsPremium(true);
    setIsTopPick(false);
    setIsFeatured(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.uploadImage(String(reader.result), file.name, "thumbnail");
        setThumbnailUrl(res.url);
        onNotify("Thumbnail uploaded & selected");
        onRefresh();
      } catch (err) {
        onNotify((err as Error).message);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = storefront.categories.find((c) => c.id === categoryId);
    const plans = [
      { days: 7, label: "7 Days", pricePaise: Math.round((Number(price7Inr) || 189) * 100) },
      { days: 12, label: "12 Days", pricePaise: Math.round((Number(price12Inr) || 299) * 100) },
      { days: 30, label: "30 Days", pricePaise: Math.round((Number(price30Inr) || 499) * 100) },
    ];
    setSaving(true);
    try {
      await api.upsertProduct({
        id: editingId || undefined,
        name,
        shortDescription,
        description,
        pricePaise: plans[0].pricePaise,
        plans,
        sortOrder: Number(sortOrder) || 10,
        fileSize,
        categoryId,
        categoryName: cat?.name ?? "Tactical Suites",
        thumbnailUrl,
        mediafireUrl: mediafireUrl.trim() || undefined,
        isActive,
        isInStock,
        isPremium,
        isTopPick,
        isFeatured,
      });
      onNotify(editingId ? "Product & tier pricing updated live" : "New product added live");
      resetForm();
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            {editingId ? "Edit Product" : "Add Product"}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-[#FF1E38] hover:underline">
              New Product
            </button>
          )}
        </div>

        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Product Name"
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
        />

        <input
          type="text"
          required
          value={shortDescription}
          onChange={(e) => setShortDescription(e.target.value)}
          placeholder="Short Card Description"
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
        />

        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Full Product Description"
          className="w-full rounded-xl bg-[#060608] border border-slate-800 p-3 text-sm text-white"
        />

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[11px] text-slate-400">7 Days (₹)</label>
            <input
              type="number"
              min="1"
              required
              value={price7Inr}
              onChange={(e) => setPrice7Inr(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400">12 Days (₹)</label>
            <input
              type="number"
              min="1"
              required
              value={price12Inr}
              onChange={(e) => setPrice12Inr(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400">30 Days (₹)</label>
            <input
              type="number"
              min="1"
              required
              value={price30Inr}
              onChange={(e) => setPrice30Inr(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={fileSize}
            onChange={(e) => setFileSize(e.target.value)}
            placeholder="File Size"
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            placeholder="Position Order"
            className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
        </div>

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-sm text-white"
        >
          {storefront.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300">Thumbnail Artwork</span>
            <label className="cursor-pointer text-xs font-semibold text-[#FF1E38] inline-flex items-center gap-1">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Image</span>
              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {storefront.gallery.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setThumbnailUrl(g.url)}
                className={`h-14 w-14 shrink-0 rounded-xl overflow-hidden border-2 ${
                  thumbnailUrl === g.url ? "border-[#E11D48]" : "border-slate-800"
                }`}
              >
                <GamingImage src={g.url} alt={g.label} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          <input
            type="text"
            value={thumbnailUrl}
            onChange={(e) => setThumbnailUrl(e.target.value)}
            placeholder="Image path or URL"
            className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
          />
        </div>

        <input
          type="url"
          value={mediafireUrl}
          onChange={(e) => setMediafireUrl(e.target.value)}
          placeholder={editingId ? "Optional: Update MediaFire URL" : "MediaFire URL"}
          className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-xs text-white"
        />

        <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isInStock} onChange={(e) => setIsInStock(e.target.checked)} />
            In Stock (Available)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Active in Store
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isPremium} onChange={(e) => setIsPremium(e.target.checked)} />
            Premium Label
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
            Featured
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-xs font-bold text-white"
        >
          {saving ? "Saving..." : editingId ? "Save Product Changes" : "Create Product"}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {storefront.products.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <GamingImage
                src={p.thumbnailUrl}
                alt={p.name}
                className="h-14 w-14 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{p.name}</div>
                <div className="text-xs text-slate-400 truncate">
                  {p.plans.map((pl) => `${pl.days}D ${formatInr(pl.pricePaise)}`).join(" · ")} ·{" "}
                  {p.availableKeyCount} keys ·{" "}
                  <span className={p.isActive ? "text-emerald-400" : "text-[#FF1E38]"}>
                    {p.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadForEdit(p)}
                className="min-h-[36px] rounded-lg border border-slate-700 px-3 text-xs font-semibold text-white hover:border-[#E11D48]"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.deleteProduct(p.id);
                  onNotify("Product deleted");
                  onRefresh();
                }}
                aria-label={`Delete ${p.name}`}
                className="min-h-[36px] w-9 rounded-lg border border-slate-800 flex items-center justify-center text-slate-400 hover:text-[#FF1E38]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== MEDIAFIRE MANAGEMENT ==================== */
function MediafireManagementPanel({
  products,
  onRefresh,
  onNotify,
}: {
  products: Product[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const [preview, setPreview] = useState<MediafirePreview | null>(null);
  const [newUrl, setNewUrl] = useState("");
  const [freeDownloadEnabled, setFreeDownloadEnabled] = useState(true);
  const [replaceOldFile, setReplaceOldFile] = useState(true);
  const [syncExistingBuyers, setSyncExistingBuyers] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPreview = async (pid: string) => {
    if (!pid) return;
    try {
      const data = await api.getMediafirePreview(pid);
      setPreview(data);
      setNewUrl(data.currentUrl);
      setFreeDownloadEnabled(data.freeDownloadEnabled !== false);
      setReplaceOldFile(data.replaceOldFile);
      setSyncExistingBuyers(data.syncExistingBuyers);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  useEffect(() => {
    loadPreview(selectedProductId);
  }, [selectedProductId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateMediafireLink(selectedProductId, {
        mediafireUrl: newUrl,
        freeDownloadEnabled,
        replaceOldFile,
        syncExistingBuyers,
      });
      onNotify("MediaFire link & free download setting updated live");
      await loadPreview(selectedProductId);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white">MediaFire URL Manager</h2>
          {preview?.updatedAt && (
            <span className="text-[11px] font-mono-data text-slate-400">
              Updated: {formatDateTime(preview.updatedAt)}
            </span>
          )}
        </div>

        <select
          value={selectedProductId}
          onChange={(e) => setSelectedProductId(e.target.value)}
          className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {preview && (
          <div className="rounded-xl bg-[#060608] border border-slate-800 p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Current Live Link Preview</span>
              <span className="font-mono-data text-[#FF1E38]">
                v{preview.version} · {freeDownloadEnabled ? "Free Download ON" : "Free Download OFF"}
              </span>
            </div>
            <div className="text-xs font-mono-data text-slate-200 break-all">
              {preview.currentUrl || "No URL configured yet"}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">MediaFire URL</label>
          <input
            type="url"
            required
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://www.mediafire.com/file/..."
            className="w-full min-h-[44px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
        </div>

        <div className="space-y-2 text-xs text-slate-300">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={freeDownloadEnabled}
              onChange={(e) => setFreeDownloadEnabled(e.target.checked)}
            />
            Enable Free Download button on product cards &amp; details
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={replaceOldFile}
              onChange={(e) => setReplaceOldFile(e.target.checked)}
            />
            Replace Old File (archive previous URL in history)
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={syncExistingBuyers}
              onChange={(e) => setSyncExistingBuyers(e.target.checked)}
            />
            Serve updated link to both future customers and previous buyers
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-xs font-bold text-white"
        >
          {saving ? "Saving..." : "Save Changes & Update Link"}
        </button>
      </form>
    </div>
  );
}

/* ==================== DOWNLOAD ANALYTICS, SALES & ORDERS ==================== */
function SalesManagementPanel({
  stats,
  onRefresh,
  onNotify,
}: {
  stats: AdminDashboardData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [dupResult, setDupResult] = useState<string | null>(null);
  const [apkVersion, setApkVersion] = useState(stats.apkReleaseConfig.version);
  const [apkFileName, setApkFileName] = useState(stats.apkReleaseConfig.fileName);
  const [apkUrl, setApkUrl] = useState(stats.apkReleaseConfig.externalApkUrl);
  const [apkNotes, setApkNotes] = useState(stats.apkReleaseConfig.notes);
  const [savingApk, setSavingApk] = useState(false);

  const testDuplicateProtection = async (paymentId: string) => {
    try {
      const res = await api.simulateDuplicatePayment(paymentId);
      setDupResult(`${res.message} (Key: ${res.assignedKeyValue ?? "Pending"})`);
      onNotify(res.duplicateBlocked ? "Duplicate payment safely blocked" : "Processed");
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleSaveApkConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingApk(true);
    try {
      await api.updateApkReleaseConfig({
        version: apkVersion,
        fileName: apkFileName,
        externalApkUrl: apkUrl,
        notes: apkNotes,
      });
      onNotify("APK download server configuration updated");
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSavingApk(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 8 Required Core Analytics Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total App Downloads (APK)"
          value={`${stats.totalAppDownloads} (${stats.todayAppDownloads} today)`}
          accent="text-[#FF1E38]"
        />
        <StatCard label="Registered Users" value={String(stats.totalCustomers)} />
        <StatCard
          label="Active Users"
          value={`${stats.totalActiveUsers} (${stats.activeSubscribersCount} active plans)`}
          accent="text-emerald-400"
        />
        <StatCard label="Total Purchases" value={String(stats.totalSuccessfulPayments)} />
        <StatCard
          label="Total Revenue"
          value={formatInr(stats.totalRevenuePaise)}
          accent="text-emerald-400"
        />
        <StatCard
          label="Available Keys"
          value={String(stats.availableKeys)}
          accent="text-emerald-300"
        />
        <StatCard
          label="Total Used / Assigned Keys"
          value={`${stats.deliveredKeys} (${stats.usedKeys} redeemed)`}
          accent="text-slate-100"
        />
        <StatCard
          label="Today's Revenue"
          value={`${stats.todaySalesCount} · ${formatInr(stats.todayRevenuePaise)}`}
          accent="text-slate-200"
        />
      </div>

      {/* Product-wise Sales & Inventory Analytics */}
      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-white">
            Product-Wise Sales &amp; Key Inventory
          </h2>
          <p className="text-xs text-slate-400">
            Live verified orders, revenue, stock status, available vs used keys, and product file downloads.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 pr-4">Product</th>
                <th className="py-2.5 pr-4">Stock Status</th>
                <th className="py-2.5 pr-4">Paid Purchases</th>
                <th className="py-2.5 pr-4">Revenue</th>
                <th className="py-2.5 pr-4">Available Keys</th>
                <th className="py-2.5 pr-4">Used Keys</th>
                <th className="py-2.5">File Downloads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {stats.productWiseSales.map((ps) => (
                <tr key={ps.productId}>
                  <td className="py-2.5 pr-4">
                    <div className="flex items-center gap-2.5">
                      <GamingImage
                        src={ps.thumbnailUrl}
                        alt={ps.productName}
                        className="h-8 w-8 rounded-lg object-contain bg-[#060608] border border-slate-800 shrink-0"
                      />
                      <span className="font-semibold text-white">{ps.productName}</span>
                    </div>
                  </td>
                  <td
                    className={`py-2.5 pr-4 font-bold ${
                      ps.isInStock && ps.availableKeysCount > 0
                        ? "text-emerald-400"
                        : "text-[#FF1E38]"
                    }`}
                  >
                    {ps.isInStock && ps.availableKeysCount > 0 ? "IN STOCK" : "OUT OF STOCK"}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-data text-slate-200">{ps.paidOrdersCount}</td>
                  <td className="py-2.5 pr-4 font-mono-data text-emerald-400">
                    {formatInr(ps.revenuePaise)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-data text-emerald-300">
                    {ps.availableKeysCount}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-data text-slate-300">{ps.usedKeysCount}</td>
                  <td className="py-2.5 font-mono-data text-slate-400">{ps.fileDownloadsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* APK Download Server & Hosting Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveApkConfig}
          className="lg:col-span-6 rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                APK Download Server &amp; Hosting
              </h2>
              <p className="text-xs text-slate-400">
                Tracks actual downloads via <span className="font-mono-data">/api/app/download</span> independently of user registrations.
              </p>
            </div>
            <Download className="h-5 w-5 text-[#FF1E38] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400">APK Version</label>
              <input
                type="text"
                required
                value={apkVersion}
                onChange={(e) => setApkVersion(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Release File Name</label>
              <input
                type="text"
                required
                value={apkFileName}
                onChange={(e) => setApkFileName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-400">
              External APK Hosting URL (MediaFire / GitHub Release / CDN)
            </label>
            <input
              type="url"
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              placeholder="https://www.mediafire.com/file/.../100KSOON.apk"
              className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
            />
          </div>

          <div>
            <label className="text-[11px] text-slate-400">Release Notes</label>
            <input
              type="text"
              value={apkNotes}
              onChange={(e) => setApkNotes(e.target.value)}
              className="w-full min-h-[40px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={savingApk}
              className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-5 text-xs font-bold text-white"
            >
              {savingApk ? "Saving..." : "Save APK Server Config"}
            </button>
            <a
              href="/api/app/download?source=admin_test"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setTimeout(onRefresh, 600)}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#060608] px-4 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 hover:border-[#E11D48]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Test Tracked Download</span>
            </a>
          </div>
        </form>

        <div className="lg:col-span-6 rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-white">
            Recent APK Download Events ({stats.totalAppDownloads})
          </h2>
          {stats.recentAppDownloads.length === 0 ? (
            <p className="text-xs text-slate-400">
              No APK downloads recorded yet. Actual downloads via the About page or{" "}
              <span className="font-mono-data">/api/app/download</span> appear here in real time.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Version</th>
                    <th className="py-2">Downloaded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.recentAppDownloads.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2 pr-3 font-mono-data text-slate-200">{ev.source}</td>
                      <td className="py-2 pr-3 font-mono-data text-slate-400">v{ev.version}</td>
                      <td className="py-2 text-slate-400">{formatDateTime(ev.downloaded_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {dupResult && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-4 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{dupResult}</span>
        </div>
      )}

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-white">Verified Transactions</h2>
        {stats.recentTransactions.length === 0 ? (
          <p className="text-sm text-slate-400">No completed transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Payment ID</th>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Product &amp; Plan</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Verify</th>
                  <th className="py-2.5">Replay Guard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {stats.recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-4 font-mono-data text-slate-200">{tx.razorpay_payment_id}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{tx.user_email}</td>
                    <td className="py-2.5 pr-4 text-white">
                      {tx.product_name} ({tx.validity_label})
                    </td>
                    <td className="py-2.5 pr-4 font-mono-data text-emerald-400">
                      {formatInr(tx.amount_paise)}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400">{tx.verified_via}</td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => testDuplicateProtection(tx.razorpay_payment_id)}
                        className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#E11D48]"
                      >
                        Test Replay Guard
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-white">All Orders &amp; Delivery Status</h2>
        {stats.allOrders.length === 0 ? (
          <p className="text-sm text-slate-400">No orders placed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Order ID</th>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Product / Plan</th>
                  <th className="py-2.5 pr-4">Payment Status</th>
                  <th className="py-2.5">Delivery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {stats.allOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-4 font-mono-data text-slate-400">{o.id.slice(0, 12)}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{o.user_email}</td>
                    <td className="py-2.5 pr-4 text-white">
                      {o.product_name} · {o.validity_label} · {formatInr(o.amount_paise)}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-200">{o.payment_status}</td>
                    <td className="py-2.5 font-semibold text-slate-300">{o.delivery_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== ADMIN AUDIT LOGS ==================== */
function AuditLogsPanel({ stats }: { stats: AdminDashboardData }) {
  return (
    <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-white">
          Developer Security Audit Log ({stats.auditLogs.length})
        </h2>
        <p className="text-xs text-slate-400">
          Immutable server-recorded log of developer authentication attempts, stock toggles, key uploads, and admin changes.
        </p>
      </div>

      {stats.auditLogs.length === 0 ? (
        <p className="text-xs text-slate-400">No admin actions recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5 pr-4">Admin</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5 pr-4">Target</th>
                <th className="py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {stats.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-data text-slate-300">{log.admin_email}</td>
                  <td
                    className={`py-2.5 pr-4 font-mono-data font-semibold ${
                      log.action.includes("FAILED") ? "text-[#FF1E38]" : "text-emerald-400"
                    }`}
                  >
                    {log.action}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-data text-slate-300">
                    {log.target_type} {log.target_id ? `· ${log.target_id.slice(0, 14)}` : ""}
                  </td>
                  <td className="py-2.5 font-mono-data text-slate-400 max-w-xs truncate">
                    {log.details_json}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ==================== APP CUSTOMIZATION ==================== */
function AppCustomizationPanel({
  storefront,
  onRefresh,
  onNotify,
}: {
  storefront: StorefrontData;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [banners, setBanners] = useState<StoreBanners>(storefront.banners);
  const [promo, setPromo] = useState<PromoConfig>(storefront.promoConfig);
  const [newCatName, setNewCatName] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateCustomization({ banners, promoConfig: promo });
      onNotify("Live storefront banners & promo synced");
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleBannerUpload = async (
    field: keyof StoreBanners,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.uploadImage(String(reader.result), file.name, "banner");
        setBanners((prev) => ({ ...prev, [field]: res.url }));
        onNotify("Banner image uploaded");
      } catch (err) {
        onNotify((err as Error).message);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 rounded-2xl bg-[#0D0E13] border border-slate-800 p-6 space-y-4"
      >
        <h2 className="font-display text-lg font-bold text-white">Banners & Storefront Messaging</h2>

        <div className="space-y-3">
          <input
            type="text"
            value={promo.heroTitle}
            onChange={(e) => setPromo({ ...promo, heroTitle: e.target.value })}
            placeholder="Homepage Hero Headline"
            className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <input
            type="text"
            value={promo.heroSubtitle}
            onChange={(e) => setPromo({ ...promo, heroSubtitle: e.target.value })}
            placeholder="Homepage Hero Subtitle"
            className="w-full min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={promo.promoBadge}
              onChange={(e) => setPromo({ ...promo, promoBadge: e.target.value })}
              placeholder="Promo Kicker"
              className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
            />
            <input
              type="text"
              value={promo.promoMessage}
              onChange={(e) => setPromo({ ...promo, promoMessage: e.target.value })}
              placeholder="Promo Tagline"
              className="min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
            />
          </div>
        </div>

        {(
          [
            ["heroBannerUrl", "DRIP CLIENT Hero Banner"],
            ["featuredProductsBannerUrl", "100KSOON Armory Banner"],
            ["latestUploadsBannerUrl", "Latest Releases Banner"],
            ["premiumCollectionBannerUrl", "Premium Collection Banner"],
            ["gamingResourcesBannerUrl", "Resources Banner"],
          ] as const
        ).map(([field, label]) => (
          <div key={field} className="space-y-1.5 pt-2 border-t border-slate-800/70">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">{label}</label>
              <label className="cursor-pointer text-xs text-[#FF1E38] font-semibold">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleBannerUpload(field, e)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              value={banners[field]}
              onChange={(e) => setBanners({ ...banners, [field]: e.target.value })}
              className="w-full min-h-[38px] rounded-xl bg-[#060608] border border-slate-800 px-3 text-xs text-white"
            />
          </div>
        ))}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-xs font-bold text-white"
        >
          {saving ? "Syncing..." : "Sync Banners Live"}
        </button>
      </form>

      <div className="lg:col-span-5 rounded-2xl bg-[#0D0E13] border border-slate-800 p-6 space-y-4 self-start">
        <h2 className="font-display text-lg font-bold text-white">Manage Categories</h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name"
            className="flex-1 min-h-[42px] rounded-xl bg-[#060608] border border-slate-800 px-3.5 text-sm text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!newCatName.trim()) return;
              await api.upsertCategory({
                name: newCatName.trim(),
                sortOrder: storefront.categories.length + 1,
              });
              setNewCatName("");
              onNotify("Category added");
              onRefresh();
            }}
            className="min-h-[42px] rounded-xl bg-[#DC2626] px-4 text-xs font-bold text-white inline-flex items-center gap-1"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>

        <div className="divide-y divide-slate-800/70">
          {storefront.categories.map((cat) => (
            <div key={cat.id} className="py-3 flex items-center justify-between">
              <span className="text-sm text-white">{cat.name}</span>
              <button
                type="button"
                onClick={async () => {
                  await api.deleteCategory(cat.id);
                  onNotify("Category removed");
                  onRefresh();
                }}
                className="text-slate-400 hover:text-[#FF1E38]"
                aria-label={`Delete ${cat.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent = "text-white",
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-4 space-y-1">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`font-mono-data text-xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}
