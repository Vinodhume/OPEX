import React, { useState } from "react";
import {
  ShieldCheck,
  X,
  CreditCard,
  AlertTriangle,
  Lock,
  ArrowRight,
  Download,
  Crown,
  ExternalLink,
} from "lucide-react";
import { api, formatInr } from "../api";
import type { FulfillmentOutcome, OrderSession, Product, ProductPlan } from "../types";

function getSafeMediafireHref(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function Logo100KSoon({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="silverPlate" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F1F5F9" />
            <stop offset="50%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="crimsonCore" x1="12" y1="8" x2="24" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF2E4C" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
        </defs>
        <path
          d="M18 2L31 7.5V17.2C31 24.9 25.4 31.3 18 34C10.6 31.3 5 24.9 5 17.2V7.5L18 2Z"
          fill="#0B0C10"
          stroke="url(#silverPlate)"
          strokeWidth="2"
        />
        <path
          d="M18 7.5L25.5 11.2V17.4C25.5 22.1 22.3 26.2 18 28C13.7 26.2 10.5 22.1 10.5 17.4V11.2L18 7.5Z"
          fill="url(#crimsonCore)"
        />
        <path d="M18 11.5L20.4 17.5L18 23.5L15.6 17.5L18 11.5Z" fill="#F8FAFC" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-extrabold tracking-tight text-slate-100 whitespace-nowrap">
          100K<span className="text-[#FF1E38]">SOON</span>
        </span>
      )}
    </div>
  );
}

export function GamingImage({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A0B10] via-[#0B0C10] to-[#141720] p-4 text-center ${className}`}
      >
        <ShieldCheck className="h-8 w-8 text-[#FF1E38]/80 mb-2" />
        <span className="text-xs font-medium text-slate-400 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ProductCard({
  product,
  onInspect,
  featuredHighlight = false,
  layout = "grid",
}: {
  product: Product;
  onInspect: (p: Product, planDays: number) => void;
  onPayNow?: (p: Product, planDays: number) => void;
  featuredHighlight?: boolean;
  layout?: "grid" | "compact";
}) {
  const inStock = product.isInStock && product.availableKeyCount > 0;
  const isFeatured = Boolean(product.isFeatured || product.id === "prod_drip_client");
  const plans =
    product.plans.length > 0
      ? product.plans
      : [{ days: 7, label: "7 Days", pricePaise: product.pricePaise }];
  const [selectedDays, setSelectedDays] = useState<number>(plans[0].days);
  const activePlan: ProductPlan = plans.find((pl) => pl.days === selectedDays) ?? plans[0];
  const freeHref = product.freeDownloadEnabled ? getSafeMediafireHref(product.freeDownloadUrl) : null;

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl bg-[#0D0E13] border transition-transform duration-200 ${
        featuredHighlight
          ? "border-[#E11D48]/65 shadow-[0_0_32px_rgba(225,29,72,0.18)] sm:col-span-2"
          : inStock
          ? "border-slate-700/60 hover:-translate-y-0.5 hover:border-[#E11D48]/80"
          : "border-slate-800/80 opacity-85"
      } ${layout === "compact" ? "w-[285px] shrink-0" : "w-full"}`}
    >
      <div className={featuredHighlight ? "grid grid-cols-1 md:grid-cols-12 flex-1" : "flex flex-col flex-1"}>
        <button
          type="button"
          onClick={() => onInspect(product, activePlan.days)}
          className={`relative overflow-hidden bg-[#060608] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E38] flex items-center justify-center p-3 ${
            featuredHighlight
              ? "md:col-span-5 min-h-[220px] md:min-h-full"
              : "aspect-[4/3] w-full"
          }`}
        >
          <div
            className={`pointer-events-none absolute inset-0 ${
              inStock
                ? "bg-[radial-gradient(circle_at_center,rgba(225,29,72,0.18),transparent_70%)]"
                : "bg-black/45"
            }`}
          />
          {isFeatured && (
            <span className="absolute left-3 top-3 z-30 inline-flex items-center gap-1 rounded-md bg-[#E11D48] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
              <Crown className="h-3 w-3" />
              FEATURED
            </span>
          )}
          <GamingImage
            src={product.thumbnailUrl}
            alt={product.name}
            className={`relative z-10 h-full w-full object-contain rounded-xl transition-transform duration-300 ${
              inStock ? "group-hover:scale-[1.04]" : "grayscale opacity-60"
            }`}
          />
          {!featuredHighlight && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0D0E13] to-transparent z-20" />
          )}
        </button>

        <div
          className={`flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3.5 ${
            featuredHighlight ? "md:col-span-7" : ""
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="truncate">
                {product.categoryName}
                <span aria-hidden="true"> · </span>
                {product.fileSize}
              </span>
              <span
                className={
                  inStock
                    ? "text-emerald-400 font-semibold shrink-0"
                    : "text-[#FF1E38] font-bold shrink-0"
                }
              >
                {inStock ? `IN STOCK · ${product.availableKeyCount}` : "OUT OF STOCK"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onInspect(product, activePlan.days)}
              className="block text-left w-full focus-visible:outline-none"
            >
              <h3
                className={`font-display font-bold text-slate-100 leading-snug line-clamp-1 group-hover:text-[#FF3B53] transition-colors ${
                  featuredHighlight ? "text-xl sm:text-2xl" : "text-lg"
                }`}
              >
                {product.name}
              </h3>
            </button>

            <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
              {product.shortDescription}
            </p>

            {/* Validity Tier Selector with per-plan prices */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {plans.map((plan) => {
                const selected = plan.days === activePlan.days;
                return (
                  <button
                    key={plan.days}
                    type="button"
                    onClick={() => setSelectedDays(plan.days)}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 text-center border transition-colors ${
                      selected
                        ? "bg-[#E11D48]/20 border-[#E11D48] text-white"
                        : "bg-[#08090C] border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide">
                      {plan.label}
                    </div>
                    <div className="font-mono-data text-xs font-bold text-slate-100">
                      {formatInr(plan.pricePaise)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2.5 border-t border-slate-800/80">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {activePlan.label} Plan Price
              </span>
              <span className="font-mono-data text-lg font-extrabold text-white">
                {formatInr(activePlan.pricePaise)}
              </span>
            </div>

            {/* Large Prominent BUY NOW button */}
            <button
              type="button"
              disabled={!inStock}
              onClick={() => {
                if (inStock) onInspect(product, activePlan.days);
              }}
              className={`w-full whitespace-nowrap rounded-xl font-extrabold tracking-wide inline-flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E38] ${
                featuredHighlight ? "min-h-[50px] text-sm" : "min-h-[44px] text-xs"
              } ${
                inStock
                  ? featuredHighlight
                    ? "bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] text-white border border-red-300/40 shadow-[0_0_24px_rgba(225,29,72,0.4)] hover:brightness-110 active:scale-[0.98]"
                    : "bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-white border border-red-400/35 shadow-[0_0_14px_rgba(220,38,38,0.25)] hover:brightness-110 active:scale-[0.98]"
                  : "bg-slate-800/80 text-slate-500 border border-slate-700/50 cursor-not-allowed"
              }`}
            >
              <span>{inStock ? "BUY NOW" : "OUT OF STOCK"}</span>
              {inStock && <ArrowRight className="h-4 w-4" />}
            </button>

            {/* Smaller FREE DOWNLOAD button placed directly below BUY NOW */}
            {freeHref ? (
              <a
                href={freeHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  api.recordFreeDownload(product.id).catch(() => {});
                }}
                className="w-full min-h-[34px] rounded-lg border border-slate-700/80 bg-[#08090C] px-3 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="h-3.5 w-3.5 text-slate-400" />
                <span>FREE DOWNLOAD</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[34px] rounded-lg border border-slate-800/70 bg-[#08090C]/60 px-3 text-[11px] font-medium text-slate-600 cursor-not-allowed inline-flex items-center justify-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>FREE DOWNLOAD UNAVAILABLE</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProductDetailModal({
  product,
  initialPlanDays,
  onClose,
  onPayNow,
}: {
  product: Product | null;
  initialPlanDays: number;
  onClose: () => void;
  onPayNow: (p: Product, planDays: number) => void;
}) {
  const [selectedDays, setSelectedDays] = useState(initialPlanDays);

  React.useEffect(() => {
    setSelectedDays(initialPlanDays);
  }, [initialPlanDays, product?.id]);

  if (!product) return null;
  const inStock = product.isInStock && product.availableKeyCount > 0;
  const isFeatured = Boolean(product.isFeatured || product.id === "prod_drip_client");
  const plans =
    product.plans.length > 0
      ? product.plans
      : [{ days: 7, label: "7 Days", pricePaise: product.pricePaise }];
  const activePlan = plans.find((pl) => pl.days === selectedDays) ?? plans[0];
  const freeHref = product.freeDownloadEnabled ? getSafeMediafireHref(product.freeDownloadUrl) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-[#0D0E13] border border-slate-700/60 overflow-hidden shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-52 w-full bg-[#060608] flex items-center justify-center p-4">
          {isFeatured && (
            <span className="absolute left-4 top-4 z-20 inline-flex items-center gap-1 rounded-md bg-[#E11D48] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Crown className="h-3 w-3" />
              FEATURED
            </span>
          )}
          <GamingImage
            src={product.thumbnailUrl}
            alt={product.name}
            className={`h-full w-full object-contain ${!inStock ? "grayscale opacity-65" : ""}`}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E13] via-transparent to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-slate-200 hover:bg-black/90"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.fileSize}</span>
              <span aria-hidden="true">·</span>
              <span className={inStock ? "text-emerald-400 font-semibold" : "text-[#FF1E38] font-bold"}>
                {inStock ? `IN STOCK · ${product.availableKeyCount} keys available` : "OUT OF STOCK"}
              </span>
            </div>

            <h2 className="font-display text-2xl font-bold text-white">{product.name}</h2>

            <p className="text-sm text-slate-300 leading-relaxed">{product.shortDescription}</p>
            {product.description && product.description !== product.shortDescription && (
              <p className="text-xs text-slate-400 leading-relaxed">{product.description}</p>
            )}
          </div>

          {/* BUY KEY / RAZORPAY PLAN SELECTION */}
          <div className="rounded-2xl bg-[#07080B] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF3B53]">
                BUY KEY · Select Validity Plan
              </span>
              <span className="text-[11px] text-slate-400">Instant Key Delivery</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {plans.map((pl) => {
                const active = pl.days === activePlan.days;
                return (
                  <button
                    key={pl.days}
                    type="button"
                    onClick={() => setSelectedDays(pl.days)}
                    className={`min-h-[56px] rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? "bg-[#E11D48]/15 border-[#E11D48] text-white"
                        : "bg-[#0D0E13] border-slate-800 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="text-xs font-semibold">{pl.label}</div>
                    <div className="font-mono-data text-sm font-bold text-slate-100">
                      {formatInr(pl.pricePaise)}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
              <div>
                <div className="text-xs text-slate-400">Razorpay Checkout · {activePlan.label}</div>
                <div className="font-mono-data text-2xl font-extrabold text-white">
                  {formatInr(activePlan.pricePaise)}
                </div>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  if (inStock) onPayNow(product, activePlan.days);
                }}
                className={`min-h-[48px] whitespace-nowrap rounded-xl px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 transition-all ${
                  inStock
                    ? "bg-gradient-to-r from-[#FF1E38] via-[#DC2626] to-[#991B1B] text-white border border-red-400/35 shadow-[0_0_20px_rgba(225,29,72,0.35)] hover:brightness-110"
                    : "bg-slate-800 text-slate-500 cursor-not-allowed"
                }`}
              >
                <span>{inStock ? "BUY NOW" : "OUT OF STOCK"}</span>
                {inStock && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* FREE DOWNLOAD SECTION */}
          <div className="rounded-2xl bg-[#07080B] border border-slate-800/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                FREE DOWNLOAD
              </span>
              <span className="text-[11px] text-slate-500">MediaFire Mirror</span>
            </div>

            {freeHref ? (
              <a
                href={freeHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  api.recordFreeDownload(product.id).catch(() => {});
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0D0E13] px-4 text-xs font-semibold text-slate-200 hover:border-[#E11D48] hover:text-white inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="h-4 w-4 text-[#FF3B53]" />
                <span>FREE DOWNLOAD ({product.fileSize})</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-[#0D0E13]/60 px-4 text-xs font-medium text-slate-500 cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                <Download className="h-4 w-4" />
                <span>Free Download Currently Disabled</span>
              </button>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">
              If you experience any difficulty downloading the file, try using a VPN connection and
              attempt the download again.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RazorpayGatewayModal({
  session,
  onClose,
  onSuccess,
  onFailure,
}: {
  session: OrderSession | null;
  onClose: () => void;
  onSuccess: (outcome: FulfillmentOutcome) => void;
  onFailure: (reason: string, orderId: string) => void;
}) {
  const [method, setMethod] = useState<"upi" | "card" | "netbanking">("upi");
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!session) return null;

  const handleSandboxSuccess = async () => {
    setProcessing(true);
    setErrorMsg("");
    try {
      const signed = await api.signSandboxPayment(session.appOrderId, method);
      const outcome = await api.verifyOrderPayment({
        appOrderId: session.appOrderId,
        razorpayPaymentId: signed.razorpayPaymentId,
        razorpaySignature: signed.razorpaySignature,
        method: signed.method,
      });
      onSuccess(outcome);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSimulateFailure = async () => {
    setProcessing(true);
    const reason = "Payment declined or cancelled by customer at Razorpay gateway";
    try {
      await api.recordPaymentFailure(session.appOrderId, reason);
    } finally {
      setProcessing(false);
      onFailure(reason, session.appOrderId);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#0D0E13] border border-slate-700/70 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 bg-[#14161E] border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-[#FF1E38]" />
            <div>
              <h3 className="font-display text-base font-bold text-white">100KSOON · Razorpay</h3>
              <p className="text-xs text-slate-400 font-mono-data">{session.razorpayOrderId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3.5 rounded-2xl bg-[#07080B] p-3.5 border border-slate-800">
            <GamingImage
              src={session.productThumbnailUrl}
              alt={session.productName}
              className="h-14 w-14 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white truncate">{session.productName}</div>
              <div className="text-xs text-slate-400">
                {session.validityLabel} · {session.userEmail}
              </div>
            </div>
            <div className="font-mono-data text-lg font-bold text-slate-100">
              {formatInr(session.amountPaise)}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Payment Method</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["upi", "UPI / QR"],
                  ["card", "Card"],
                  ["netbanking", "NetBanking"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMethod(id)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                    method === id
                      ? "bg-[#E11D48]/20 border-[#E11D48] text-white"
                      : "bg-[#07080B] border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#07080B] p-3 border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Server-verified Razorpay HMAC-SHA256 checkout. Access and license keys unlock only
              after backend verification.
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#FF1E38]/15 border border-[#FF1E38]/40 p-3 text-xs text-red-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={processing}
              onClick={handleSandboxSuccess}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] border border-red-400/30 text-white text-sm font-bold hover:brightness-110 disabled:opacity-60"
            >
              {processing ? "Verifying Payment..." : `PAY NOW · ${formatInr(session.amountPaise)}`}
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={handleSimulateFailure}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-transparent text-slate-300 text-xs font-medium hover:border-[#FF1E38]/60 hover:text-red-200"
            >
              Simulate Payment Failure
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
