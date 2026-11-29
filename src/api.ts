import type {
  AdminDashboardData,
  ApkReleaseConfig,
  CustomerSummary,
  FulfillmentOutcome,
  MediafirePreview,
  OrderSession,
  PromoConfig,
  PushAdminData,
  StoreBanners,
  StorefrontData,
  StoreOffer,
  User,
} from "./types";

let customerToken: string | null = null;
let adminToken: string | null = null;

export function setCustomerToken(token: string | null): void {
  customerToken = token;
}

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

export function getCustomerToken(): string | null {
  return customerToken;
}

export function getAdminToken(): string | null {
  return adminToken;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  authMode: "none" | "customer" | "admin" = "none"
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (authMode === "customer" && customerToken) {
    headers.set("Authorization", `Bearer ${customerToken}`);
  } else if (authMode === "admin") {
    const token = adminToken || customerToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatInr(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

export function formatDateTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export const api = {
  getStorefront: () => requestJson<StorefrontData>("/api/storefront"),

  getApkDownloadInfo: () =>
    requestJson<{
      version: string;
      fileName: string;
      notes: string;
      hasExternalUrl: boolean;
      totalAppDownloads: number;
    }>("/api/app/download-info"),

  triggerApkDownload: (source = "about_page") =>
    requestJson<{
      recorded: boolean;
      version: string;
      fileName: string;
      hasExternalUrl: boolean;
      downloadUrl: string;
      totalAppDownloads: number;
    }>("/api/app/download", {
      method: "POST",
      body: JSON.stringify({ source }),
    }),

  recordFreeDownload: (productId: string) =>
    requestJson<{ downloadUrl: string }>(
      `/api/products/${encodeURIComponent(productId)}/free-download`,
      { method: "POST" }
    ),

  register: (displayName: string, email: string, password: string, phone = "") =>
    requestJson<{ token: string; user: User; recoveryCode: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ displayName, email, password, phone }),
    }),

  login: (email: string, password: string) =>
    requestJson<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  recoverAccount: (email: string, recoveryCode: string, newPassword: string) =>
    requestJson<{ token: string; user: User; newRecoveryCode: string }>("/api/auth/recover", {
      method: "POST",
      body: JSON.stringify({ email, recoveryCode, newPassword }),
    }),

  rotateRecoveryCode: (currentPassword: string) =>
    requestJson<{ recoveryCode: string; recoveryHint: string }>(
      "/api/auth/rotate-recovery-code",
      {
        method: "POST",
        body: JSON.stringify({ currentPassword }),
      },
      "customer"
    ),

  changePassword: (currentPassword: string, newPassword: string) =>
    requestJson<{ ok: boolean }>(
      "/api/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      "customer"
    ),

  getMe: () => requestJson<{ user: User }>("/api/auth/me", {}, "customer"),

  updateProfile: (displayName: string) =>
    requestJson<{ ok: boolean; user: User }>(
      "/api/auth/profile",
      {
        method: "PUT",
        body: JSON.stringify({ displayName }),
      },
      "customer"
    ),

  uploadAvatar: (dataUrl: string) =>
    requestJson<{ avatarUrl: string; user: User }>(
      "/api/auth/avatar",
      {
        method: "POST",
        body: JSON.stringify({ dataUrl }),
      },
      "customer"
    ),

  requestContactVerification: (channel: "email" | "phone", target: string) =>
    requestJson<{
      sent: boolean;
      verificationId: string;
      channel: "email" | "phone";
      target: string;
      previewCode?: string;
    }>(
      "/api/auth/verify-contact/request",
      {
        method: "POST",
        body: JSON.stringify({ channel, target }),
      },
      "customer"
    ),

  confirmContactVerification: (verificationId: string, code: string) =>
    requestJson<{ ok: boolean; token: string; user: User }>(
      "/api/auth/verify-contact/confirm",
      {
        method: "POST",
        body: JSON.stringify({ verificationId, code }),
      },
      "customer"
    ),

  createOrder: (
    productId: string,
    planDays: number,
    allowEmptyStockTest = false,
    offerId?: string
  ) =>
    requestJson<OrderSession>(
      "/api/orders/create",
      {
        method: "POST",
        body: JSON.stringify({ productId, planDays, allowEmptyStockTest, offerId }),
      },
      "customer"
    ),

  recordInstallEvent: (platform: string, source: string) =>
    requestJson<{ recorded: boolean }>("/api/install/event", {
      method: "POST",
      body: JSON.stringify({ platform, source }),
    }),

  getPushStatus: (endpoint = "") =>
    requestJson<{
      pushEnabled: boolean;
      publicKey: string;
      subscribed: boolean;
      promoOptOut: boolean;
    }>(
      `/api/push/status${endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : ""}`,
      {},
      "customer"
    ),

  subscribePush: (payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    deviceType: string;
    promoOptOut?: boolean;
  }) =>
    requestJson<{ ok: boolean; subscribed: boolean; promoOptOut: boolean }>(
      "/api/push/subscribe",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "customer"
    ),

  updatePushPreferences: (promoOptOut: boolean, endpoint = "") =>
    requestJson<{ ok: boolean; promoOptOut: boolean }>(
      "/api/push/preferences",
      {
        method: "POST",
        body: JSON.stringify({ promoOptOut, endpoint }),
      },
      "customer"
    ),

  signSandboxPayment: (orderId: string, method: string) =>
    requestJson<{ razorpayPaymentId: string; razorpaySignature: string; method: string }>(
      `/api/orders/${encodeURIComponent(orderId)}/sandbox-sign`,
      {
        method: "POST",
        body: JSON.stringify({ method }),
      },
      "customer"
    ),

  verifyOrderPayment: (payload: {
    appOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    method?: string;
  }) =>
    requestJson<FulfillmentOutcome>(
      "/api/orders/verify",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "customer"
    ),

  recordPaymentFailure: (orderId: string, reason: string) =>
    requestJson<{ ok: boolean }>(
      `/api/orders/${encodeURIComponent(orderId)}/fail`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
      "customer"
    ),

  getDownloadLink: (orderId: string) =>
    requestJson<{ downloadUrl: string }>(
      `/api/orders/${encodeURIComponent(orderId)}/download`,
      { method: "POST" },
      "customer"
    ),

  getCustomerSummary: () =>
    requestJson<CustomerSummary>("/api/customer/summary", {}, "customer"),

  markNotificationsRead: () =>
    requestJson<{ ok: boolean }>("/api/customer/notifications/read", { method: "POST" }, "customer"),

  markKeyUsed: (keyId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/customer/keys/${encodeURIComponent(keyId)}/use`,
      { method: "POST" },
      "customer"
    ),

  submitSupportTicket: (subject: string, message: string) =>
    requestJson<{ ok: boolean; id: string }>(
      "/api/customer/support",
      {
        method: "POST",
        body: JSON.stringify({ subject, message }),
      },
      "customer"
    ),

  getAdminAuthStatus: () =>
    requestJson<{
      configured: boolean;
      mode: "env_secret" | "claimed_passcode" | "needs_first_run_setup";
    }>("/api/admin/auth/status"),

  claimAdminPasscode: (passcode: string) =>
    requestJson<{ adminToken: string }>("/api/admin/auth/claim", {
      method: "POST",
      body: JSON.stringify({ passcode }),
    }),

  verifyAdminPasscode: (passcode: string) =>
    requestJson<{ adminToken: string }>("/api/admin/auth/verify", {
      method: "POST",
      body: JSON.stringify({ passcode }),
    }),

  getAdminDashboard: () =>
    requestJson<AdminDashboardData>("/api/admin/dashboard", {}, "admin"),

  suspendUser: (userId: string, suspended: boolean) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(userId)}/suspend`,
      { method: "POST", body: JSON.stringify({ suspended }) },
      "admin"
    ),

  setUserAdminRole: (userId: string, isAdmin: boolean) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      { method: "POST", body: JSON.stringify({ isAdmin }) },
      "admin"
    ),

  grantSubscription: (userId: string, productId: string, planDays: number) =>
    requestJson<{ ok: boolean }>(
      "/api/admin/subscriptions/grant",
      { method: "POST", body: JSON.stringify({ userId, productId, planDays }) },
      "admin"
    ),

  updateSubscription: (subId: string, payload: { status?: string; addDays?: number }) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/subscriptions/${encodeURIComponent(subId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
      "admin"
    ),

  sendUserNotification: (payload: { userId?: string; title: string; message: string; type?: string }) =>
    requestJson<{ ok: boolean }>(
      "/api/admin/notifications",
      { method: "POST", body: JSON.stringify(payload) },
      "admin"
    ),

  uploadKeyBatch: (productId: string, batchName: string, keys: string[], planDays = 0) =>
    requestJson<{ addedTotal: number; skippedDuplicates: number; fulfilledPendingCount: number }>(
      "/api/admin/keys/batch",
      {
        method: "POST",
        body: JSON.stringify({ productId, batchName, keys, planDays }),
      },
      "admin"
    ),

  deleteAvailableKey: (keyId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/keys/${encodeURIComponent(keyId)}`,
      { method: "DELETE" },
      "admin"
    ),

  updateApkReleaseConfig: (payload: ApkReleaseConfig) =>
    requestJson<{ ok: boolean; config: ApkReleaseConfig }>(
      "/api/admin/app-release",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  upsertProduct: (payload: Record<string, unknown>) =>
    requestJson<{ ok: boolean; productId: string }>(
      "/api/admin/products",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  toggleProductStock: (productId: string, isInStock: boolean) =>
    requestJson<{ ok: boolean; productId: string; isInStock: boolean }>(
      `/api/admin/products/${encodeURIComponent(productId)}/stock`,
      {
        method: "PATCH",
        body: JSON.stringify({ isInStock }),
      },
      "admin"
    ),

  deleteProduct: (id: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      "admin"
    ),

  getMediafirePreview: (productId: string) =>
    requestJson<MediafirePreview>(
      `/api/admin/mediafire/${encodeURIComponent(productId)}`,
      {},
      "admin"
    ),

  updateMediafireLink: (
    productId: string,
    payload: {
      mediafireUrl: string;
      freeDownloadEnabled?: boolean;
      replaceOldFile: boolean;
      syncExistingBuyers: boolean;
    }
  ) =>
    requestJson<{
      ok: boolean;
      currentUrl: string;
      freeDownloadEnabled: boolean;
      updatedAt: number;
    }>(
      `/api/admin/mediafire/${encodeURIComponent(productId)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  upsertCategory: (payload: { id?: string; name: string; sortOrder: number }) =>
    requestJson<{ ok: boolean; id: string }>(
      "/api/admin/categories",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  deleteCategory: (id: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      "admin"
    ),

  updateCustomization: (payload: { banners?: StoreBanners; promoConfig?: PromoConfig }) =>
    requestJson<{ ok: boolean }>(
      "/api/admin/customization",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  uploadImage: (dataUrl: string, label: string, slot: string) =>
    requestJson<{ url: string }>(
      "/api/admin/upload-image",
      {
        method: "POST",
        body: JSON.stringify({ dataUrl, label, slot }),
      },
      "admin"
    ),

  simulateDuplicatePayment: (razorpayPaymentId: string) =>
    requestJson<{ duplicateBlocked: boolean; assignedKeyValue: string | null; message: string }>(
      "/api/admin/test/simulate-duplicate-payment",
      {
        method: "POST",
        body: JSON.stringify({ razorpayPaymentId }),
      },
      "admin"
    ),

  getAdminOffers: () =>
    requestJson<{ serverNow: number; offers: StoreOffer[] }>("/api/admin/offers", {}, "admin"),

  saveAdminOffer: (payload: {
    id?: string;
    title: string;
    productId: string;
    planDays: number;
    offerPricePaise: number;
    originalPricePaise: number;
    durationMinutes: number;
    startsAt: number;
    expiresAt: number;
    isPublished: boolean;
    autoNotifyEnabled: boolean;
    notifyFrequencyMinutes: number;
  }) =>
    requestJson<{ ok: boolean; id: string; status: string }>(
      "/api/admin/offers",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  publishAdminOffer: (offerId: string, isPublished: boolean) =>
    requestJson<{ ok: boolean; isPublished: boolean; status: string }>(
      `/api/admin/offers/${encodeURIComponent(offerId)}/publish`,
      {
        method: "PATCH",
        body: JSON.stringify({ isPublished }),
      },
      "admin"
    ),

  deleteAdminOffer: (offerId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/offers/${encodeURIComponent(offerId)}`,
      { method: "DELETE" },
      "admin"
    ),

  getAdminPush: () => requestJson<PushAdminData>("/api/admin/push", {}, "admin"),

  updateAdminPushConfig: (payload: {
    enabled?: boolean;
    autoPromoEnabled?: boolean;
    autoPromoFrequencyMinutes?: number;
  }) =>
    requestJson<{ ok: boolean; config: PushAdminData["config"] }>(
      "/api/admin/push/config",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  sendAdminPush: (payload: {
    title: string;
    message: string;
    productId?: string | null;
    isPromotional?: boolean;
    scheduledFor?: number | null;
  }) =>
    requestJson<{
      ok: boolean;
      scheduled: boolean;
      campaignId: string;
      targetCount?: number;
      deliveredCount?: number;
      failedCount?: number;
    }>(
      "/api/admin/push/send",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "admin"
    ),

  cancelScheduledPush: (campaignId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/push/campaigns/${encodeURIComponent(campaignId)}`,
      { method: "DELETE" },
      "admin"
    ),
};
