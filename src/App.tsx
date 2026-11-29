import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Home,
  LayoutGrid,
  ShoppingBag,
  Terminal,
  User as UserIcon,
  WifiOff,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { api, getAdminToken, setAdminToken, setCustomerToken } from "./api";
import { CategoriesScreen, HomeScreen } from "./components/HomeAndCategories";
import { InstallAppModal } from "./components/InstallAppModal";
import {
  Logo100KSoon,
  ProductDetailModal,
  RazorpayGatewayModal,
} from "./components/MediaAndCards";
import {
  MyPurchasesScreen,
  PaymentFailureScreen,
  PurchaseSuccessScreen,
} from "./components/OutcomeAndPurchases";
import {
  ProfileAndSettingsScreen,
  RecoveryCodeModal,
} from "./components/ProfileAndSettings";
import {
  DeveloperAccessScreen,
  DeveloperDashboardScreen,
} from "./components/DeveloperDashboard";
import { AboutAndTermsScreen } from "./components/AboutAndTerms";
import {
  useOnlineStatus,
  usePushNotifications,
  usePWAInstall,
} from "./hooks/usePWAInstall";
import type {
  CustomerSummary,
  FulfillmentOutcome,
  OrderSession,
  Product,
  StorefrontData,
  User,
} from "./types";

type ActiveView =
  | "home"
  | "categories"
  | "purchases"
  | "profile"
  | "about"
  | "purchase_success"
  | "payment_failure"
  | "developer_access"
  | "developer_dashboard";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

const EMPTY_SUMMARY: CustomerSummary = {
  orders: [],
  keys: [],
  payments: [],
  downloads: [],
  tickets: [],
  subscriptions: [],
  notifications: [],
};

export default function App() {
  const [view, setView] = useState<ActiveView>("home");
  const [storefront, setStorefront] = useState<StorefrontData | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<CustomerSummary>(EMPTY_SUMMARY);
  const [inspectedProduct, setInspectedProduct] = useState<{
    product: Product;
    planDays: number;
  } | null>(null);

  const [checkoutSession, setCheckoutSession] = useState<OrderSession | null>(null);
  const [lastBoughtItem, setLastBoughtItem] = useState<{
    product: Product;
    planDays: number;
    offerId?: string;
  } | null>(null);
  const [lastOutcome, setLastOutcome] = useState<FulfillmentOutcome | null>(null);
  const [failureInfo, setFailureInfo] = useState<{ reason: string; orderId: string | null } | null>(
    null
  );
  const [recoveryModalCode, setRecoveryModalCode] = useState<string | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const push = usePushNotifications(
    storefront?.pushPublicKey,
    storefront?.pushEnabled ?? true
  );

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  const loadStorefront = useCallback(async () => {
    try {
      const data = await api.getStorefront();
      setStorefront(data);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setLoadingStore(false);
    }
  }, [notify]);

  const loadCustomerSummary = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.getCustomerSummary();
      setSummary(data);
    } catch {
      // Session ended cleanly
    }
  }, [user]);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  useEffect(() => {
    loadCustomerSummary();
    if (user) {
      push.refresh();
    }
  }, [loadCustomerSummary, user]);

  const handleEnablePush = async () => {
    const res = await push.subscribe();
    notify(res.message);
  };

  const handleTogglePromoOptOut = async (nextOptOut: boolean) => {
    if (!user) {
      notify("Sign in to save notification preferences.");
      setView("profile");
      return;
    }
    const res = await push.togglePromoOptOut(nextOptOut);
    notify(res.message);
  };

  const handlePayNow = async (product: Product, planDays: number, offerId?: string) => {
    setInspectedProduct(null);
    setLastBoughtItem({ product, planDays, offerId });

    if (!user) {
      notify("Sign in or create an account to purchase and unlock activation keys.");
      setView("profile");
      return;
    }

    try {
      const session = await api.createOrder(product.id, planDays, false, offerId);
      if (session.mode === "razorpay_live" && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: session.razorpayKeyId,
          amount: session.amountPaise,
          currency: session.currency,
          name: "100KSOON STORE",
          description: `${session.productName} · ${session.validityLabel}`,
          order_id: session.razorpayOrderId,
          prefill: { email: session.userEmail },
          theme: { color: "#DC2626" },
          handler: async (resp: {
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const outcome = await api.verifyOrderPayment({
                appOrderId: session.appOrderId,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
              });
              setLastOutcome(outcome);
              setView("purchase_success");
              loadStorefront();
              loadCustomerSummary();
            } catch (err) {
              setFailureInfo({ reason: (err as Error).message, orderId: session.appOrderId });
              setView("payment_failure");
            }
          },
          modal: {
            ondismiss: async () => {
              await api.recordPaymentFailure(session.appOrderId, "Checkout closed before payment");
              setFailureInfo({
                reason: "Razorpay checkout was closed before completing payment.",
                orderId: session.appOrderId,
              });
              setView("payment_failure");
            },
          },
        });
        rzp.open();
      } else {
        setCheckoutSession(session);
      }
    } catch (err) {
      const msg = (err as Error).message;
      if (offerId && msg.toLowerCase().includes("expired")) {
        loadStorefront();
      }
      notify(msg);
    }
  };

  const handleSignOut = () => {
    setCustomerToken(null);
    setAdminToken(null);
    setUser(null);
    setSummary(EMPTY_SUMMARY);
    setView("home");
    notify("Signed out");
  };

  const unreadNotifs = summary.notifications.filter((n) => !n.is_read).length;
  const canOpenAdminConsole = Boolean(user?.isAdmin || getAdminToken());

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#060608] text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060608]/95 backdrop-blur-md">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
            <button
              type="button"
              onClick={() => setView("home")}
              className="shrink-0 focus-visible:outline-none"
            >
              <Logo100KSoon />
            </button>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
              {(
                [
                  ["home", "Home"],
                  ["categories", "Catalog"],
                  ["purchases", "My Purchases"],
                  ["profile", "Profile"],
                  ["about", "About"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                    view === id ? "text-[#FF1E38] font-semibold" : ""
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              {user && unreadNotifs > 0 && (
                <button
                  type="button"
                  onClick={() => setView("profile")}
                  aria-label="Unread notifications"
                  className="relative h-9 w-9 rounded-xl bg-[#0D0E13] border border-slate-800 flex items-center justify-center text-slate-200 hover:border-[#E11D48]"
                >
                  <Bell className="h-4 w-4 text-[#FF1E38]" />
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadNotifs}
                  </span>
                </button>
              )}

              {canOpenAdminConsole && (
                <button
                  type="button"
                  onClick={() => setView("developer_dashboard")}
                  className="hidden sm:inline-flex min-h-[38px] whitespace-nowrap shrink-0 rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 text-xs font-semibold text-red-200 items-center gap-1.5 hover:bg-[#E11D48]/20"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Console</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setView("profile")}
                className="min-h-[38px] whitespace-nowrap shrink-0 rounded-xl bg-[#0D0E13] border border-slate-700/70 px-4 text-xs font-semibold text-white hover:border-[#E11D48] transition-colors inline-flex items-center gap-2"
              >
                {user?.avatarUrl && (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="h-5 w-5 rounded-full object-cover"
                  />
                )}
                <span>{user ? user.displayName : "Sign In"}</span>
              </button>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-center text-xs font-medium text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              You are currently offline. Cached storefront data is visible; reconnect to complete purchases or sync keys.
            </span>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 pt-5 pb-24 md:pb-10">
          {loadingStore || !storefront ? (
            <div className="py-12 flex flex-col items-center justify-center gap-5">
              <div className="h-14 w-14 rounded-2xl bg-[#0D0E13] border border-[#E11D48]/40 flex items-center justify-center animate-pulse">
                <Logo100KSoon compact />
              </div>
              <div className="text-xs font-mono-data uppercase tracking-widest text-slate-400">
                Initializing 100KSOON Storefront...
              </div>
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-72 rounded-2xl bg-[#0D0E13] border border-slate-800 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === "home" && (
                <HomeScreen
                  products={storefront.products}
                  categories={storefront.categories}
                  banners={storefront.banners}
                  promoConfig={storefront.promoConfig}
                  activeOffer={storefront.activeOffer}
                  serverNow={storefront.serverNow}
                  pushSupported={push.supported}
                  pushEnabled={storefront.pushEnabled}
                  pushSubscribed={push.isSubscribed}
                  pushPromoOptOut={push.promoOptOut}
                  pushBusy={push.busy}
                  onEnablePush={handleEnablePush}
                  onTogglePromoOptOut={handleTogglePromoOptOut}
                  onOfferExpired={loadStorefront}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  onInspectProduct={(p, planDays) =>
                    setInspectedProduct({ product: p, planDays })
                  }
                  onPayNow={handlePayNow}
                  onExploreCategories={() => setView("categories")}
                />
              )}

              {view === "categories" && (
                <CategoriesScreen
                  products={storefront.products}
                  categories={storefront.categories}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  onInspectProduct={(p, planDays) =>
                    setInspectedProduct({ product: p, planDays })
                  }
                  onPayNow={handlePayNow}
                />
              )}

              {view === "purchases" && (
                <MyPurchasesScreen
                  orders={summary.orders}
                  isSignedIn={Boolean(user)}
                  onOpenAuth={() => setView("profile")}
                  onNotify={notify}
                  onRefreshSummary={loadCustomerSummary}
                />
              )}

              {view === "profile" && (
                <ProfileAndSettingsScreen
                  user={user}
                  summary={summary}
                  pushSupported={push.supported}
                  pushEnabled={storefront.pushEnabled}
                  pushSubscribed={push.isSubscribed}
                  pushPromoOptOut={push.promoOptOut}
                  pushBusy={push.busy}
                  pushPermission={push.permission}
                  onEnablePush={handleEnablePush}
                  onTogglePromoOptOut={handleTogglePromoOptOut}
                  onAuthSuccess={(_token, u, recCode) => {
                    setUser(u);
                    if (recCode) setRecoveryModalCode(recCode);
                  }}
                  onUserUpdated={(u) => setUser(u)}
                  onSignOut={handleSignOut}
                  onRefreshSummary={loadCustomerSummary}
                  onOpenMyPurchases={() => setView("purchases")}
                  onOpenDeveloperAccess={() => setView("developer_access")}
                  onOpenDeveloperDashboard={() => setView("developer_dashboard")}
                  onOpenAbout={() => setView("about")}
                  onRecoveryCodeIssued={(code) => setRecoveryModalCode(code)}
                  onNotify={notify}
                />
              )}

              {view === "about" && (
                <AboutAndTermsScreen
                  isSignedIn={Boolean(user)}
                  onBack={() => setView("home")}
                  onOpenSupport={() => setView("profile")}
                  onOpenDeveloperAccess={() => setView("developer_access")}
                  onOpenInstallApp={() => setInstallModalOpen(true)}
                  onNotify={notify}
                />
              )}

              {view === "purchase_success" && lastOutcome && (
                <PurchaseSuccessScreen
                  outcome={lastOutcome}
                  onNotify={notify}
                  onViewPurchases={() => {
                    loadCustomerSummary();
                    setView("purchases");
                  }}
                  onBackHome={() => setView("home")}
                />
              )}

              {view === "payment_failure" && failureInfo && (
                <PaymentFailureScreen
                  reason={failureInfo.reason}
                  orderId={failureInfo.orderId}
                  onRetry={() => {
                    if (lastBoughtItem) {
                      handlePayNow(
                        lastBoughtItem.product,
                        lastBoughtItem.planDays,
                        lastBoughtItem.offerId
                      );
                    } else {
                      setView("home");
                    }
                  }}
                  onBackHome={() => setView("home")}
                />
              )}

              {view === "developer_access" && (
                <DeveloperAccessScreen
                  onAuthorized={() => {
                    setView("developer_dashboard");
                  }}
                  onBack={() => setView("about")}
                  onNotify={notify}
                />
              )}

              {view === "developer_dashboard" && (
                <DeveloperDashboardScreen
                  storefront={storefront}
                  onRefreshStorefront={loadStorefront}
                  onExit={() => {
                    setAdminToken(null);
                    setView("home");
                    notify("Logged out of Developer Dashboard");
                  }}
                  onNotify={notify}
                />
              )}
            </motion.div>
          )}

          {view !== "about" && view !== "developer_dashboard" && view !== "developer_access" && (
            <footer className="mt-8 pt-6 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>© {new Date().getFullYear()} 100KSOON Digital Gaming Store</span>
              <button
                type="button"
                onClick={() => setView("about")}
                className="text-slate-400 hover:text-white transition-colors"
              >
                About 100KSOON · Refund &amp; Privacy Policy · Terms and Conditions
              </button>
            </footer>
          )}
        </main>

        {/* Mobile Bottom 4-Tab Thumb Navigation (<= 15% mobile height cap) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0B0C10]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-4 items-center"
        >
          {(
            [
              ["home", "Home", Home],
              ["categories", "Catalog", LayoutGrid],
              ["purchases", "Purchases", ShoppingBag],
              ["profile", "Profile", UserIcon],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
                  active ? "text-[#FF1E38]" : "text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <ProductDetailModal
          product={inspectedProduct?.product ?? null}
          initialPlanDays={inspectedProduct?.planDays ?? 7}
          onClose={() => setInspectedProduct(null)}
          onPayNow={handlePayNow}
        />

        <RazorpayGatewayModal
          session={checkoutSession}
          onClose={() => setCheckoutSession(null)}
          onSuccess={(outcome) => {
            setCheckoutSession(null);
            setLastOutcome(outcome);
            setView("purchase_success");
            loadStorefront();
            loadCustomerSummary();
          }}
          onFailure={(reason, orderId) => {
            setCheckoutSession(null);
            setFailureInfo({ reason, orderId });
            setView("payment_failure");
          }}
        />

        <RecoveryCodeModal
          recoveryCode={recoveryModalCode}
          onClose={() => setRecoveryModalCode(null)}
          onNotify={notify}
        />

        <InstallAppModal
          open={installModalOpen}
          source="about_bottom"
          platform={pwa.platform}
          isInstallable={pwa.isInstallable}
          isInstalled={pwa.isInstalled}
          onInstallPWA={pwa.installPWA}
          onClose={() => setInstallModalOpen(false)}
          onNotify={notify}
        />

        {toast && (
          <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 md:max-w-sm rounded-2xl bg-[#12141C] border border-[#E11D48]/60 px-4 py-3 text-xs font-medium text-white shadow-2xl">
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
