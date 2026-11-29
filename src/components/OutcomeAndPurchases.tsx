import React, { useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Clock,
  XCircle,
  KeyRound,
  ShoppingBag,
  ArrowLeft,
  Check,
  ReceiptText,
} from "lucide-react";
import { api, formatDateShort, formatDateTime, formatInr } from "../api";
import { GamingImage } from "./MediaAndCards";
import type { CustomerOrder, FulfillmentOutcome } from "../types";

export function PurchaseSuccessScreen({
  outcome,
  onNotify,
  onViewPurchases,
  onBackHome,
}: {
  outcome: FulfillmentOutcome;
  onNotify: (msg: string) => void;
  onViewPurchases: () => void;
  onBackHome: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(outcome.downloadUrl);
  const [showReceipt, setShowReceipt] = useState(false);

  const isPending = outcome.deliveryStatus === "PENDING_DELIVERY";

  const handleCopy = async () => {
    if (!outcome.assignedKeyValue) return;
    await navigator.clipboard.writeText(outcome.assignedKeyValue);
    setCopied(true);
    onNotify("Activation key copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const { downloadUrl } = await api.getDownloadLink(outcome.orderId);
      setResolvedUrl(downloadUrl);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
      onNotify("MediaFire download link opened");
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-4 space-y-6">
      <div className="rounded-3xl bg-[#0D0E13] border border-slate-700/70 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          {isPending ? (
            <div className="h-16 w-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Clock className="h-8 w-8 text-amber-400" />
            </div>
          ) : (
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-400" />
            </div>
          )}

          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-white">
              {isPending ? "Payment Verified · Delivery Pending" : "Purchase Verified"}
            </h1>
            <p className="text-sm text-slate-400">
              {isPending
                ? "Your Razorpay payment succeeded. Key stock hit zero mid-order; our team has been notified and your subscription is active."
                : "Server-side Razorpay verification succeeded. Your key and subscription validity are now active."}
            </p>
          </div>
        </div>

        {/* Product & Validity Summary */}
        <div className="flex items-center gap-4 rounded-2xl bg-[#07080B] p-4 border border-slate-800">
          <GamingImage
            src={outcome.productThumbnailUrl}
            alt={outcome.productName}
            className="h-16 w-16 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-display text-base font-bold text-white truncate">
              {outcome.productName}
            </div>
            <div className="text-xs text-slate-300">
              Validity: {outcome.validityLabel}
              {outcome.expiresAt ? ` · Expires ${formatDateShort(outcome.expiresAt)}` : ""}
            </div>
            <div className="text-xs text-slate-400 font-mono-data truncate">
              Order: {outcome.orderId} · {formatInr(outcome.amountPaise)}
            </div>
          </div>
        </div>

        {/* Official Receipt Toggle */}
        <button
          type="button"
          onClick={() => setShowReceipt((v) => !v)}
          className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-[#07080B] px-4 text-xs font-semibold text-slate-200 hover:border-slate-600 inline-flex items-center justify-center gap-2"
        >
          <ReceiptText className="h-4 w-4 text-[#FF3B53]" />
          <span>{showReceipt ? "Hide Official Receipt" : "View Order ID & Receipt"}</span>
        </button>

        {showReceipt && (
          <div className="rounded-2xl bg-[#07080B] border border-slate-800 p-4 space-y-2 text-xs font-mono-data">
            <div className="flex justify-between">
              <span className="text-slate-400">MERCHANT</span>
              <span className="text-white">100KSOON GAMING STORE</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">ORDER ID</span>
              <span className="text-white">{outcome.orderId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">RAZORPAY PAYMENT ID</span>
              <span className="text-white">{outcome.razorpayPaymentId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">PRODUCT & PLAN</span>
              <span className="text-white">
                {outcome.productName} ({outcome.validityLabel})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">AMOUNT PAID</span>
              <span className="text-emerald-400">{formatInr(outcome.amountPaise)}</span>
            </div>
          </div>
        )}

        {/* Activation Key Card */}
        {outcome.assignedKeyValue ? (
          <div className="rounded-2xl bg-[#07080B] border border-[#E11D48]/50 p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#FF3B53]">
                <KeyRound className="h-3.5 w-3.5" />
                Assigned Activation Key
              </span>
              <span>{outcome.validityLabel}</span>
            </div>

            <div className="font-mono-data text-lg sm:text-xl font-bold tracking-wider text-white bg-[#050507] rounded-xl px-4 py-3 border border-slate-800 text-center select-all">
              {outcome.assignedKeyValue}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#14161E] text-sm font-semibold text-white hover:border-[#E11D48] inline-flex items-center justify-center gap-2 transition-colors"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? "Key Copied" : "Copy Key"}</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs text-amber-200 leading-relaxed">
            Pending Delivery: Payment ID{" "}
            <span className="font-mono-data">{outcome.razorpayPaymentId}</span> is confirmed.
            Once keys are replenished, your key will appear automatically in My Purchases.
          </div>
        )}

        {/* Download File Action */}
        <div className="space-y-3">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] border border-red-400/30 text-sm font-bold text-white hover:brightness-110 inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? "Fetching MediaFire Link..." : "Download File"}</span>
          </button>

          {resolvedUrl && (
            <div className="text-center text-xs text-slate-400 break-all">
              MediaFire Mirror:{" "}
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#FF3B53] underline"
              >
                {resolvedUrl}
              </a>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onViewPurchases}
            className="min-h-[42px] rounded-xl border border-slate-800 bg-[#07080B] text-xs font-semibold text-slate-200 hover:border-slate-600"
          >
            My Purchases
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[42px] rounded-xl border border-slate-800 bg-[#07080B] text-xs font-semibold text-slate-200 hover:border-slate-600"
          >
            Back to Store
          </button>
        </div>
      </div>
    </div>
  );
}

export function PaymentFailureScreen({
  reason,
  orderId,
  onRetry,
  onBackHome,
}: {
  reason: string;
  orderId: string | null;
  onRetry: () => void;
  onBackHome: () => void;
}) {
  return (
    <div className="max-w-md mx-auto py-8">
      <div className="rounded-3xl bg-[#0D0E13] border border-[#FF1E38]/40 p-7 text-center space-y-5">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-[#FF1E38]/15 border border-[#FF1E38]/40 flex items-center justify-center">
          <XCircle className="h-8 w-8 text-[#FF1E38]" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-white">Payment Not Completed</h1>
          <p className="text-sm text-slate-300">{reason}</p>
          {orderId && (
            <p className="text-xs text-slate-500 font-mono-data">Order Reference: {orderId}</p>
          )}
        </div>

        <p className="text-xs text-slate-400">
          No access or activation key was issued. You can retry checkout safely below.
        </p>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={onRetry}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-sm font-bold text-white hover:brightness-110"
          >
            Retry Payment
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="w-full min-h-[42px] rounded-xl border border-slate-800 text-xs font-semibold text-slate-300 inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Store</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function MyPurchasesScreen({
  orders,
  isSignedIn,
  onOpenAuth,
  onNotify,
  onRefreshSummary,
}: {
  orders: CustomerOrder[];
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
  onRefreshSummary: () => void;
}) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  if (!isSignedIn) {
    return (
      <div className="max-w-lg mx-auto py-12 text-center space-y-4 rounded-3xl bg-[#0D0E13] border border-slate-800 p-8">
        <ShoppingBag className="h-10 w-10 text-[#FF3B53] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Sign In to View Purchases</h1>
        <p className="text-sm text-slate-400">
          Your activation keys, subscription validity, receipts, and downloads are secured in your
          100KSOON account.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-6 text-sm font-bold text-white"
        >
          Sign In or Register
        </button>
      </div>
    );
  }

  const handleCopy = async (key: string) => {
    await navigator.clipboard.writeText(key);
    onNotify("Activation key copied");
  };

  const handleDownload = async (orderId: string) => {
    setDownloadingId(orderId);
    try {
      const { downloadUrl } = await api.getDownloadLink(orderId);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
      onNotify("Opening latest MediaFire download link");
      onRefreshSummary();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">My Purchases</h1>
          <p className="text-sm text-slate-400">
            Verified orders, plan validity, receipts, activation keys, and MediaFire downloads.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshSummary}
          className="min-h-[40px] rounded-xl border border-slate-800 bg-[#0D0E13] px-4 text-xs font-semibold text-slate-200 hover:border-[#E11D48]"
        >
          Refresh
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-10 text-center space-y-2">
          <p className="text-base font-semibold text-white">No purchases yet</p>
          <p className="text-sm text-slate-400">
            Choose any product plan in the store to unlock instant license delivery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl bg-[#0D0E13] border border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-start gap-4">
                <GamingImage
                  src={order.product_thumbnail_url}
                  alt={order.product_name}
                  className="h-16 w-16 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="font-display text-base font-bold text-white truncate">
                    {order.product_name}
                  </h2>
                  <div className="text-xs text-slate-300">
                    {formatInr(order.amount_paise)}
                    <span aria-hidden="true"> · </span>
                    {order.validity_label || `${order.plan_days} Days`}
                    {order.expires_at ? ` · Exp ${formatDateShort(order.expires_at)}` : ""}
                  </div>
                  <div className="text-xs font-mono-data text-slate-500 truncate">
                    Order: {order.id}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    order.payment_status === "PAID"
                      ? order.delivery_status === "DELIVERED"
                        ? "text-emerald-400"
                        : "text-amber-400"
                      : "text-[#FF1E38]"
                  }`}
                >
                  {order.payment_status === "PAID"
                    ? order.delivery_status === "DELIVERED"
                      ? "Verified"
                      : "Pending Key"
                    : order.payment_status}
                </span>
              </div>

              {order.assigned_key_value && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#07080B] border border-slate-800 px-3.5 py-2.5">
                  <span className="font-mono-data text-sm font-semibold text-slate-100 truncate">
                    {order.assigned_key_value}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.assigned_key_value!)}
                    className="min-h-[36px] shrink-0 rounded-lg bg-[#181A24] px-3 text-xs font-semibold text-white hover:bg-[#232635] inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              )}

              {order.payment_status === "PAID" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={downloadingId === order.id}
                    onClick={() => handleDownload(order.id)}
                    className="flex-1 min-h-[42px] rounded-xl bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-xs font-bold text-white hover:brightness-110 inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {downloadingId === order.id ? "Fetching..." : "Download File"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedReceiptId(expandedReceiptId === order.id ? null : order.id)
                    }
                    className="min-h-[42px] rounded-xl border border-slate-700 px-3.5 text-xs font-semibold text-slate-200 hover:border-slate-500"
                  >
                    Receipt
                  </button>
                </div>
              )}

              {expandedReceiptId === order.id && (
                <div className="rounded-xl bg-[#07080B] border border-slate-800 p-3 text-xs font-mono-data space-y-1 text-slate-300">
                  <div>ORDER ID: {order.id}</div>
                  <div>PAYMENT ID: {order.razorpay_payment_id || order.razorpay_order_id}</div>
                  <div>PAID AT: {formatDateTime(order.paid_at || order.created_at)}</div>
                  <div>VALIDITY: {order.validity_label}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
