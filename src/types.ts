export interface User {
  id: string;
  displayName: string;
  email: string;
  phone: string;
  avatarUrl: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  recoveryHint: string;
  isAdmin: boolean;
  isSuspended: boolean;
  role: "customer" | "admin";
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductPlan {
  days: number;
  label: string;
  pricePaise: number;
}

export interface Product {
  id: string;
  name: string;
  shortDescription: string;
  description: string;
  thumbnailUrl: string;
  pricePaise: number;
  plans: ProductPlan[];
  sortOrder: number;
  fileSize: string;
  categoryId: string;
  categoryName: string;
  isActive: boolean;
  isInStock: boolean;
  stockToggleOn: boolean;
  isPremium: boolean;
  isTopPick: boolean;
  isFeatured: boolean;
  salesCount: number;
  downloadCount: number;
  availableKeyCount: number;
  inventoryStatus: "AVAILABLE" | "EXHAUSTED";
  freeDownloadUrl?: string;
  freeDownloadEnabled?: boolean;
  freeDownloadUpdatedAt?: number | null;
  createdAt: number;
}

export interface StoreBanners {
  heroBannerUrl: string;
  premiumCollectionBannerUrl: string;
  latestUploadsBannerUrl: string;
  featuredProductsBannerUrl: string;
  gamingResourcesBannerUrl: string;
  promoBannerUrl: string;
}

export interface PromoConfig {
  heroTitle: string;
  heroSubtitle: string;
  promoBadge: string;
  promoMessage: string;
}

export interface GalleryImage {
  id: string;
  label: string;
  slot: string;
  url: string;
}

export interface StoreOffer {
  id: string;
  title: string;
  productId: string;
  productName: string;
  productThumbnailUrl: string;
  productInStock: boolean;
  planDays: number;
  offerPricePaise: number;
  originalPricePaise: number;
  durationMinutes: number;
  startsAt: number;
  expiresAt: number;
  isPublished: boolean;
  autoNotifyEnabled: boolean;
  notifyFrequencyMinutes: number;
  lastNotifiedAt: number | null;
  status: "DRAFT" | "ACTIVE" | "EXPIRED" | "UNPUBLISHED";
  createdAt: number;
  updatedAt: number;
}

export interface StorefrontData {
  serverNow: number;
  activeOffer: StoreOffer | null;
  pushPublicKey: string;
  pushEnabled: boolean;
  categories: Category[];
  products: Product[];
  banners: StoreBanners;
  promoConfig: PromoConfig;
  gallery: GalleryImage[];
  razorpayConfigured: boolean;
}

export interface OrderSession {
  mode: "razorpay_live" | "razorpay_test_gateway";
  appOrderId: string;
  razorpayOrderId: string;
  razorpayKeyId: string;
  amountPaise: number;
  planDays: number;
  validityLabel: string;
  currency: string;
  productName: string;
  productThumbnailUrl: string;
  userEmail: string;
}

export interface FulfillmentOutcome {
  alreadyProcessed: boolean;
  orderId: string;
  paymentStatus: "PAID";
  deliveryStatus: "DELIVERED" | "PENDING_DELIVERY";
  assignedKeyValue: string | null;
  downloadUrl: string | null;
  productName: string;
  productThumbnailUrl: string;
  razorpayPaymentId: string;
  amountPaise: number;
  planDays: number;
  validityLabel: string;
  expiresAt: number | null;
}

export interface CustomerOrder {
  id: string;
  product_id: string;
  product_name: string;
  product_thumbnail_url: string;
  amount_paise: number;
  plan_days: number;
  validity_label: string;
  expires_at: number | null;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  payment_status: "CREATED" | "PAID" | "FAILED";
  delivery_status: "AWAITING_PAYMENT" | "DELIVERED" | "PENDING_DELIVERY";
  assigned_key_value: string | null;
  created_at: number;
  paid_at: number | null;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  user_email: string;
  product_id: string;
  product_name: string;
  product_thumbnail_url: string;
  order_id: string;
  plan_days: number;
  validity_label: string;
  starts_at: number;
  expires_at: number;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
  granted_by: "PURCHASE" | "ADMIN";
  created_at: number;
}

export interface UserNotification {
  id: string;
  user_id: string | null;
  title: string;
  message: string;
  type: string;
  is_read: number;
  created_at: number;
}

export interface AssignedKey {
  id: string;
  key_id: string;
  key_value: string;
  product_id: string;
  plan_days?: number;
  product_name: string;
  product_thumbnail_url: string;
  order_id: string;
  razorpay_payment_id: string;
  status: "ASSIGNED" | "USED";
  assigned_at: number;
  used_at: number | null;
}

export interface PaymentRecord {
  id: string;
  razorpay_payment_id: string;
  order_id: string;
  product_name: string;
  amount_paise: number;
  plan_days: number;
  validity_label: string;
  method: string;
  status: string;
  verified_via: string;
  created_at: number;
}

export interface DownloadRecord {
  id: string;
  order_id: string;
  product_name: string;
  download_url: string;
  downloaded_at: number;
}

export interface SupportTicket {
  id: string;
  subject: string;
  message: string;
  status: string;
  created_at: number;
}

export interface CustomerSummary {
  orders: CustomerOrder[];
  keys: AssignedKey[];
  payments: PaymentRecord[];
  downloads: DownloadRecord[];
  tickets: SupportTicket[];
  subscriptions: SubscriptionRecord[];
  notifications: UserNotification[];
}

export interface AdminUserRecord {
  id: string;
  display_name: string;
  email: string;
  phone: string;
  avatar_url: string;
  email_verified: number;
  phone_verified: number;
  is_admin: number;
  is_suspended: number;
  created_at: number;
  paid_orders_count: number;
  active_subs_count: number;
}

export interface AdminKeyRecord {
  id: string;
  product_id: string;
  plan_days: number;
  product_name: string;
  key_value: string;
  batch_id: string;
  sequence_number: number;
  status: "AVAILABLE" | "ASSIGNED" | "USED";
  assigned_user_email: string | null;
  assigned_order_id: string | null;
  razorpay_payment_id: string | null;
  created_at: number;
  assigned_at: number | null;
}

export interface ProductSalesStat {
  productId: string;
  productName: string;
  thumbnailUrl: string;
  isInStock: boolean;
  fileDownloadsCount: number;
  paidOrdersCount: number;
  revenuePaise: number;
  availableKeysCount: number;
  usedKeysCount: number;
}

export interface AppDownloadEvent {
  id: string;
  source: string;
  version: string;
  user_agent: string;
  date_key: string;
  downloaded_at: number;
}

export interface ApkReleaseConfig {
  version: string;
  fileName: string;
  externalApkUrl: string;
  notes: string;
}

export interface AdminAuditLog {
  id: string;
  admin_user_id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: number;
}

export interface AdminDashboardData {
  totalAppDownloads: number;
  todayAppDownloads: number;
  recentAppDownloads: AppDownloadEvent[];
  apkReleaseConfig: ApkReleaseConfig;
  totalProductFileDownloads: number;
  totalCustomers: number;
  totalActiveUsers: number;
  activeSubscribersCount: number;
  totalSuccessfulPayments: number;
  todaySalesCount: number;
  todayRevenuePaise: number;
  totalRevenuePaise: number;
  availableKeys: number;
  assignedOnlyKeys: number;
  deliveredKeys: number;
  usedKeys: number;
  pendingOrdersCount: number;
  productWiseSales: ProductSalesStat[];
  auditLogs: AdminAuditLog[];
  pendingOrders: Array<{
    id: string;
    product_id: string;
    product_name: string;
    user_email: string;
    razorpay_payment_id: string;
    paid_at: number;
  }>;
  notifications: Array<{
    id: string;
    message: string;
    product_name: string;
    created_at: number;
  }>;
  recentTransactions: Array<{
    id: string;
    razorpay_payment_id: string;
    order_id: string;
    user_email: string;
    product_name: string;
    amount_paise: number;
    plan_days: number;
    validity_label: string;
    method: string;
    status: string;
    verified_via: string;
    created_at: number;
  }>;
  allOrders: Array<{
    id: string;
    user_email: string;
    product_name: string;
    amount_paise: number;
    validity_label: string;
    payment_status: string;
    delivery_status: string;
    razorpay_payment_id: string | null;
    created_at: number;
  }>;
  keys: AdminKeyRecord[];
  deliveryHistory: AssignedKey[];
  users: AdminUserRecord[];
  subscriptions: SubscriptionRecord[];
}

export interface MediafirePreview {
  currentUrl: string;
  version: number;
  freeDownloadEnabled: boolean;
  syncExistingBuyers: boolean;
  replaceOldFile: boolean;
  replacedHistory: Array<{
    url: string;
    replacedAt: number;
    replacedOldFile: boolean;
  }>;
  updatedAt?: number | null;
}

export interface PushCampaign {
  id: string;
  title: string;
  message: string;
  product_id: string | null;
  trigger_type: "MANUAL" | "SCHEDULED" | "AUTO_PROMO";
  is_promotional: number;
  status: "SCHEDULED" | "SENT" | "CANCELLED";
  scheduled_for: number | null;
  sent_at: number | null;
  target_count: number;
  delivered_count: number;
  failed_count: number;
  created_at: number;
}

export interface PushAdminData {
  config: {
    enabled: boolean;
    autoPromoEnabled: boolean;
    autoPromoFrequencyMinutes: number;
    lastAutoPromoAt: number;
  };
  publicKey: string;
  stats: {
    totalSubscribers: number;
    eligiblePromoSubscribers: number;
    optedOutCount: number;
    totalCampaigns: number;
    totalDelivered: number;
    totalFailed: number;
    scheduledCount: number;
    pwaInstallCount: number;
  };
  campaigns: PushCampaign[];
}
