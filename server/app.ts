import crypto from "crypto";
import express from "express";
import * as webpush from "web-push";
import {
  dbAll,
  dbGet,
  dbRun,
  dbTransaction,
  ensureDbInitialized,
  isRemoteTursoConfigured,
} from "./db.ts";
import {
  addKeyBatchAtomic,
  fulfillVerifiedOrder,
  verifyHmacSha256Hex,
} from "./fulfillment.ts";

export interface AuthTokenPayload {
  uid: string;
  email: string;
  role: "customer" | "admin";
  exp: number;
}

interface ProductPlan {
  days: number;
  label: string;
  pricePaise: number;
}

interface PushGlobalConfig {
  enabled: boolean;
  autoPromoEnabled: boolean;
  autoPromoFrequencyMinutes: number;
  lastAutoPromoAt: number;
}

interface RuntimeSecrets {
  sessionSecret: string;
  sandboxSigningSecret: string;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedAppPromise: Promise<express.Express> | null = null;
let cachedRuntimeSecrets: RuntimeSecrets | null = null;
let cachedVapidKeys: VapidKeys | null = null;

function asyncHandler(
  fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<unknown>
): express.RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

async function getRuntimeSecrets(): Promise<RuntimeSecrets> {
  const envSession = process.env.SESSION_SECRET?.trim();
  const envRazorpay = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (envSession && envRazorpay) {
    return { sessionSecret: envSession, sandboxSigningSecret: envRazorpay };
  }
  if (cachedRuntimeSecrets) {
    return {
      sessionSecret: envSession || cachedRuntimeSecrets.sessionSecret,
      sandboxSigningSecret: envRazorpay || cachedRuntimeSecrets.sandboxSigningSecret,
    };
  }

  const row = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'runtime_secrets'"
  );
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Partial<RuntimeSecrets>;
      if (parsed.sessionSecret && parsed.sandboxSigningSecret) {
        cachedRuntimeSecrets = {
          sessionSecret: parsed.sessionSecret,
          sandboxSigningSecret: parsed.sandboxSigningSecret,
        };
        return {
          sessionSecret: envSession || cachedRuntimeSecrets.sessionSecret,
          sandboxSigningSecret: envRazorpay || cachedRuntimeSecrets.sandboxSigningSecret,
        };
      }
    } catch {
      // Regenerate below
    }
  }

  const generated: RuntimeSecrets = {
    sessionSecret: envSession || crypto.randomBytes(32).toString("hex"),
    sandboxSigningSecret: envRazorpay || crypto.randomBytes(32).toString("hex"),
  };

  await dbRun(
    "INSERT OR IGNORE INTO admin_settings (key, value_json, updated_at) VALUES ('runtime_secrets', ?, ?)",
    [JSON.stringify(generated), Date.now()]
  );

  const persisted = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'runtime_secrets'"
  );
  if (persisted) {
    try {
      const parsed = JSON.parse(persisted.value_json) as Partial<RuntimeSecrets>;
      if (parsed.sessionSecret && parsed.sandboxSigningSecret) {
        cachedRuntimeSecrets = {
          sessionSecret: parsed.sessionSecret,
          sandboxSigningSecret: parsed.sandboxSigningSecret,
        };
        return {
          sessionSecret: envSession || cachedRuntimeSecrets.sessionSecret,
          sandboxSigningSecret: envRazorpay || cachedRuntimeSecrets.sandboxSigningSecret,
        };
      }
    } catch {
      // Fall back to generated
    }
  }

  cachedRuntimeSecrets = generated;
  return generated;
}

async function getOrInitVapidKeys(): Promise<VapidKeys> {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:support@100ksoon.store";
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject };
  }
  if (cachedVapidKeys) return cachedVapidKeys;

  const row = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'vapid_keys'"
  );
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Partial<VapidKeys>;
      if (parsed.publicKey && parsed.privateKey) {
        cachedVapidKeys = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || subject,
        };
        return cachedVapidKeys;
      }
    } catch {
      // Regenerate below
    }
  }

  const generated = webpush.generateVAPIDKeys();
  const payload: VapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };

  await dbRun(
    "INSERT OR IGNORE INTO admin_settings (key, value_json, updated_at) VALUES ('vapid_keys', ?, ?)",
    [JSON.stringify(payload), Date.now()]
  );

  const persisted = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'vapid_keys'"
  );
  if (persisted) {
    try {
      const parsed = JSON.parse(persisted.value_json) as Partial<VapidKeys>;
      if (parsed.publicKey && parsed.privateKey) {
        cachedVapidKeys = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || subject,
        };
        return cachedVapidKeys;
      }
    } catch {
      // Fallback below
    }
  }

  cachedVapidKeys = payload;
  return payload;
}

function signToken(payload: AuthTokenPayload, sessionSecret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token: string, sessionSecret: string): AuthTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AuthTokenPayload;
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const storedBuf = Buffer.from(hex, "hex");
  return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf);
}

function generateRecoveryCode(): { plain: string; hint: string; hash: string } {
  const raw = crypto.randomBytes(6).toString("hex").toUpperCase();
  const plain = `100K-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  const normalized = plain.replace(/[^A-Z0-9]/g, "");
  return {
    plain,
    hint: `••••-${raw.slice(8, 12)}`,
    hash: hashSecret(normalized),
  };
}

function serializeUser(row: Record<string, unknown>, roleOverride?: "customer" | "admin") {
  const isAdmin = Boolean(row.is_admin);
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    email: String(row.email),
    phone: String(row.phone ?? ""),
    avatarUrl: String(row.avatar_url ?? ""),
    emailVerified: Boolean(row.email_verified),
    phoneVerified: Boolean(row.phone_verified),
    recoveryHint: String(row.recovery_hint ?? ""),
    isAdmin,
    isSuspended: Boolean(row.is_suspended),
    role: roleOverride ?? (isAdmin ? "admin" : "customer"),
  };
}

function extractBearer(req: express.Request, sessionSecret: string): AuthTokenPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return verifyToken(authHeader.slice(7).trim(), sessionSecret);
}

function validateMediafireUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:") {
    throw new Error("MediaFire link must use HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "mediafire.com" && !host.endsWith(".mediafire.com")) {
    throw new Error("Download URL must belong to mediafire.com.");
  }
  return parsed.toString();
}

function validateSafeAssetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (
    trimmed.startsWith("/api/assets/") ||
    trimmed.startsWith("/src/assets/") ||
    trimmed.startsWith("/assets/") ||
    trimmed.startsWith("/uploads/")
  ) {
    return trimmed;
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Invalid image URL protocol.");
  }
  return parsed.toString();
}

function validateSafeHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("URL must use HTTPS or HTTP.");
  }
  return parsed.toString();
}

async function getApkReleaseConfig(): Promise<{
  version: string;
  fileName: string;
  externalApkUrl: string;
  notes: string;
}> {
  const row = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'apk_release_config'"
  );
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Record<string, unknown>;
      return {
        version: String(parsed.version || "2.4.0"),
        fileName: String(parsed.fileName || "100KSOON_Store_v2.4.0.apk"),
        externalApkUrl: String(parsed.externalApkUrl || ""),
        notes: String(parsed.notes || "Official 100KSOON Android storefront package"),
      };
    } catch {
      // Fallback below
    }
  }
  return {
    version: "2.4.0",
    fileName: "100KSOON_Store_v2.4.0.apk",
    externalApkUrl: "",
    notes: "Official 100KSOON Android storefront package",
  };
}

async function logAdminAudit(
  admin: { uid: string; email: string },
  action: string,
  targetType: string,
  targetId = "",
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    await dbRun(
      `INSERT INTO admin_audit_logs (
        id, admin_user_id, admin_email, action, target_type, target_id, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        admin.uid,
        admin.email,
        action,
        targetType,
        targetId,
        JSON.stringify(details),
        Date.now(),
      ]
    );
  } catch (err) {
    console.error("Failed to record admin audit log:", err);
  }
}

async function recordAppDownloadEvent(
  req: express.Request,
  source: string,
  version: string,
  sessionSecret: string
): Promise<void> {
  const now = Date.now();
  const dateKey = new Date(now).toISOString().slice(0, 10);
  const rawIp = String(req.headers["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "unknown")
    .split(",")[0]
    .trim();
  const ipHash = crypto.createHmac("sha256", sessionSecret).update(rawIp).digest("hex").slice(0, 16);
  const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 180);
  const referer = String(req.headers.referer ?? "").slice(0, 180);

  await dbRun(
    `INSERT INTO app_downloads (
      id, source, version, user_agent, ip_hash, referer, date_key, downloaded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      source.slice(0, 48),
      version,
      userAgent,
      ipHash,
      referer,
      dateKey,
      now,
    ]
  );
}

function hasLiveRazorpayConfig(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function parsePlans(plansJson: unknown, fallbackPricePaise: number): ProductPlan[] {
  try {
    const parsed = JSON.parse(String(plansJson || "[]")) as ProductPlan[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback below
  }
  return [
    { days: 7, label: "7 Days", pricePaise: fallbackPricePaise },
    { days: 12, label: "12 Days", pricePaise: Math.round(fallbackPricePaise * 1.6) },
    { days: 30, label: "30 Days", pricePaise: Math.round(fallbackPricePaise * 2.5) },
  ];
}

async function getPushGlobalConfig(): Promise<PushGlobalConfig> {
  const row = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'push_global_config'"
  );
  if (row) {
    try {
      const p = JSON.parse(row.value_json) as Partial<PushGlobalConfig>;
      return {
        enabled: p.enabled !== false,
        autoPromoEnabled: Boolean(p.autoPromoEnabled),
        autoPromoFrequencyMinutes: Math.max(1, Number(p.autoPromoFrequencyMinutes ?? 120)),
        lastAutoPromoAt: Number(p.lastAutoPromoAt ?? 0),
      };
    } catch {
      // fallback
    }
  }
  return {
    enabled: true,
    autoPromoEnabled: false,
    autoPromoFrequencyMinutes: 120,
    lastAutoPromoAt: 0,
  };
}

async function savePushGlobalConfig(next: PushGlobalConfig): Promise<void> {
  await dbRun(
    "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('push_global_config', ?, ?)",
    [JSON.stringify(next), Date.now()]
  );
}

async function expireDueOffers(now = Date.now()): Promise<void> {
  await dbRun(
    `UPDATE offers
     SET status = 'EXPIRED', is_published = 0, updated_at = ?
     WHERE status = 'ACTIVE' AND expires_at <= ?`,
    [now, now]
  );
}

function serializeOfferRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    productId: String(row.product_id),
    productName: String(row.product_name ?? ""),
    productThumbnailUrl: String(row.product_thumbnail_url ?? ""),
    productInStock:
      row.product_is_in_stock !== undefined
        ? Boolean(row.product_is_in_stock) && Number(row.available_key_count ?? 0) > 0
        : true,
    planDays: Number(row.plan_days),
    offerPricePaise: Number(row.offer_price_paise),
    originalPricePaise: Number(row.original_price_paise),
    durationMinutes: Number(row.duration_minutes),
    startsAt: Number(row.starts_at),
    expiresAt: Number(row.expires_at),
    isPublished: Boolean(row.is_published),
    autoNotifyEnabled: Boolean(row.auto_notify_enabled),
    notifyFrequencyMinutes: Number(row.notify_frequency_minutes ?? 120),
    lastNotifiedAt: row.last_notified_at ? Number(row.last_notified_at) : null,
    status: String(row.status) as "DRAFT" | "ACTIVE" | "EXPIRED" | "UNPUBLISHED",
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

async function getActiveStoreOffer(now = Date.now()) {
  await expireDueOffers(now);
  const row = await dbGet(
    `SELECT o.*, p.name AS product_name, p.thumbnail_url AS product_thumbnail_url, p.is_in_stock AS product_is_in_stock,
       (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status = 'AVAILABLE') AS available_key_count
     FROM offers o
     JOIN products p ON p.id = o.product_id
     WHERE o.is_published = 1 AND o.status = 'ACTIVE' AND o.starts_at <= ? AND o.expires_at > ? AND p.is_active = 1
     ORDER BY o.updated_at DESC
     LIMIT 1`,
    [now, now]
  );
  return row ? serializeOfferRow(row) : null;
}

async function dispatchPushCampaign(input: {
  title: string;
  message: string;
  productId?: string | null;
  triggerType: "MANUAL" | "SCHEDULED" | "AUTO_PROMO";
  isPromotional: boolean;
  existingCampaignId?: string;
}): Promise<{
  campaignId: string;
  targetCount: number;
  deliveredCount: number;
  failedCount: number;
}> {
  const vapid = await getOrInitVapidKeys();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const now = Date.now();
  const cfg = await getPushGlobalConfig();
  if (!cfg.enabled) {
    throw new Error("Push notifications are currently disabled by developer settings.");
  }

  await dbRun(
    `INSERT INTO user_notifications (id, user_id, title, message, type, is_read, created_at)
     VALUES (?, NULL, ?, ?, ?, 0, ?)`,
    [
      crypto.randomUUID(),
      input.title,
      input.message,
      input.isPromotional ? "PROMO" : "ANNOUNCEMENT",
      now,
    ]
  );

  const subs = input.isPromotional
    ? await dbAll("SELECT * FROM push_subscriptions WHERE is_active = 1 AND promo_opt_out = 0")
    : await dbAll("SELECT * FROM push_subscriptions WHERE is_active = 1");

  const campaignId = input.existingCampaignId || crypto.randomUUID();
  const payload = JSON.stringify({
    title: input.title,
    body: input.message,
    url: "/",
    productId: input.productId || "",
    campaignId,
    tag: input.productId ? `100ksoon-${input.productId}` : "100ksoon-store",
  });

  let deliveredCount = 0;
  let failedCount = 0;

  if (subs.length > 0) {
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: String(sub.endpoint),
              keys: {
                p256dh: String(sub.p256dh),
                auth: String(sub.auth),
              },
            },
            payload
          );
          deliveredCount++;
        } catch (err: unknown) {
          failedCount++;
          const statusCode = Number((err as { statusCode?: number })?.statusCode ?? 0);
          if (statusCode === 404 || statusCode === 410) {
            await dbRun(
              "UPDATE push_subscriptions SET is_active = 0, updated_at = ? WHERE id = ?",
              [Date.now(), String(sub.id)]
            );
          }
        }
      })
    );
  }

  if (input.existingCampaignId) {
    await dbRun(
      `UPDATE push_campaigns
       SET status = 'SENT', sent_at = ?, target_count = ?, delivered_count = ?, failed_count = ?
       WHERE id = ?`,
      [now, subs.length, deliveredCount, failedCount, campaignId]
    );
  } else {
    await dbRun(
      `INSERT INTO push_campaigns (
        id, title, message, product_id, trigger_type, is_promotional, status, scheduled_for, sent_at,
        target_count, delivered_count, failed_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'SENT', NULL, ?, ?, ?, ?, ?)`,
      [
        campaignId,
        input.title,
        input.message,
        input.productId || null,
        input.triggerType,
        input.isPromotional ? 1 : 0,
        now,
        subs.length,
        deliveredCount,
        failedCount,
        now,
      ]
    );
  }

  return { campaignId, targetCount: subs.length, deliveredCount, failedCount };
}

export async function runNotificationAndOfferScheduler(): Promise<{
  expiredChecked: boolean;
  scheduledDispatched: number;
  autoPromoSent: boolean;
}> {
  await ensureDbInitialized();
  const now = Date.now();
  await expireDueOffers(now);

  const cfg = await getPushGlobalConfig();
  if (!cfg.enabled) {
    return { expiredChecked: true, scheduledDispatched: 0, autoPromoSent: false };
  }

  let scheduledDispatched = 0;
  let autoPromoSent = false;

  const dueScheduled = await dbAll(
    "SELECT * FROM push_campaigns WHERE status = 'SCHEDULED' AND scheduled_for <= ? ORDER BY scheduled_for ASC",
    [now]
  );

  for (const camp of dueScheduled) {
    try {
      await dispatchPushCampaign({
        title: String(camp.title),
        message: String(camp.message),
        productId: camp.product_id ? String(camp.product_id) : null,
        triggerType: "SCHEDULED",
        isPromotional: Boolean(camp.is_promotional),
        existingCampaignId: String(camp.id),
      });
      scheduledDispatched++;
    } catch (err) {
      console.error("Scheduled push failed:", err);
    }
  }

  const activeOffer = await getActiveStoreOffer(now);
  if (activeOffer && activeOffer.autoNotifyEnabled) {
    const freqMs = Math.max(1, activeOffer.notifyFrequencyMinutes) * 60 * 1000;
    const lastSent = activeOffer.lastNotifiedAt ?? activeOffer.startsAt;
    if (now - lastSent >= freqMs) {
      const subsRow = await dbGet<{ c: number }>(
        "SELECT COUNT(*) as c FROM push_subscriptions WHERE is_active = 1 AND promo_opt_out = 0"
      );
      if (Number(subsRow?.c ?? 0) > 0) {
        try {
          await dispatchPushCampaign({
            title: `${activeOffer.title}: ${activeOffer.productName}`,
            message: `${activeOffer.planDays} Days access for ₹${Math.round(
              activeOffer.offerPricePaise / 100
            )} (was ₹${Math.round(activeOffer.originalPricePaise / 100)}) — Limited time only!`,
            productId: activeOffer.productId,
            triggerType: "AUTO_PROMO",
            isPromotional: true,
          });
          await dbRun("UPDATE offers SET last_notified_at = ?, updated_at = ? WHERE id = ?", [
            now,
            now,
            activeOffer.id,
          ]);
          autoPromoSent = true;
        } catch (err) {
          console.error("Auto-promo offer notification failed:", err);
        }
      }
      return { expiredChecked: true, scheduledDispatched, autoPromoSent };
    }
  }

  if (cfg.autoPromoEnabled) {
    const freqMs = Math.max(1, cfg.autoPromoFrequencyMinutes) * 60 * 1000;
    if (now - cfg.lastAutoPromoAt >= freqMs) {
      const subsRow = await dbGet<{ c: number }>(
        "SELECT COUNT(*) as c FROM push_subscriptions WHERE is_active = 1 AND promo_opt_out = 0"
      );
      if (Number(subsRow?.c ?? 0) > 0) {
        try {
          await dispatchPushCampaign({
            title: "100KSOON Store Update",
            message:
              "Explore DRIP CLIENT, DragNov & H4X Cheat instant activation keys on 100KSOON.",
            productId: null,
            triggerType: "AUTO_PROMO",
            isPromotional: true,
          });
          await savePushGlobalConfig({ ...cfg, lastAutoPromoAt: now });
          autoPromoSent = true;
        } catch (err) {
          console.error("Global auto-promo notification failed:", err);
        }
      }
    }
  }

  return { expiredChecked: true, scheduledDispatched, autoPromoSent };
}

export async function createExpressApp(): Promise<express.Express> {
  await ensureDbInitialized();
  const secrets = await getRuntimeSecrets();
  const vapid = await getOrInitVapidKeys();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const app = express();
  app.set("trust proxy", 1);

  const requireUser: express.RequestHandler = asyncHandler(async (req, res, next) => {
    const payload = extractBearer(req, secrets.sessionSecret);
    if (!payload) {
      res.status(401).json({ error: "Sign in required to perform this action." });
      return;
    }
    const userRow = await dbGet<{ id: string; is_suspended: number }>(
      "SELECT id, is_suspended FROM users WHERE id = ?",
      [payload.uid]
    );
    if (!userRow) {
      res.status(401).json({ error: "Account not found." });
      return;
    }
    if (userRow.is_suspended) {
      res.status(403).json({ error: "This account has been suspended by an administrator." });
      return;
    }
    (req as express.Request & { user: AuthTokenPayload }).user = payload;
    next();
  });

  const requireAdmin: express.RequestHandler = asyncHandler(async (req, res, next) => {
    const payload = extractBearer(req, secrets.sessionSecret);
    if (!payload) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    if (payload.uid === "developer_console" && payload.role === "admin") {
      (req as express.Request & { user: AuthTokenPayload }).user = payload;
      next();
      return;
    }

    const userRow = await dbGet<{ id: string; is_admin: number; is_suspended: number }>(
      "SELECT id, is_admin, is_suspended FROM users WHERE id = ?",
      [payload.uid]
    );

    if (!userRow || userRow.is_suspended) {
      res.status(403).json({ error: "Account unavailable or suspended." });
      return;
    }
    if (payload.role !== "admin" && !userRow.is_admin) {
      res.status(403).json({ error: "Developer backend authorization required." });
      return;
    }
    (req as express.Request & { user: AuthTokenPayload }).user = payload;
    next();
  });

  // Razorpay Webhook MUST receive rawBody for HMAC-SHA256 verification
  app.post(
    "/api/webhooks/razorpay",
    express.raw({ type: "application/json" }),
    asyncHandler(async (req, res) => {
      const signature = String(req.headers["x-razorpay-signature"] ?? "");
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
      const rawBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");

      if (!webhookSecret || !verifyHmacSha256Hex(rawBuffer, signature, webhookSecret)) {
        res.status(400).json({ error: "Invalid Razorpay webhook signature" });
        return;
      }

      try {
        const eventPayload = JSON.parse(rawBuffer.toString("utf8")) as Record<string, unknown>;
        const eventName = String(eventPayload.event ?? "");
        const entity = (
          (eventPayload.payload as Record<string, unknown> | undefined)?.payment as
            | Record<string, unknown>
            | undefined
        )?.entity as Record<string, unknown> | undefined;

        if (
          (eventName === "payment.captured" || eventName === "order.paid") &&
          entity?.order_id &&
          entity?.id
        ) {
          const orderRow = await dbGet<{ id: string }>(
            "SELECT id FROM orders WHERE razorpay_order_id = ?",
            [String(entity.order_id)]
          );

          if (orderRow) {
            await fulfillVerifiedOrder({
              orderId: orderRow.id,
              razorpayOrderId: String(entity.order_id),
              razorpayPaymentId: String(entity.id),
              paymentMethod: String(entity.method ?? "razorpay"),
              verifiedVia: "WEBHOOK",
            });
          }
        } else if (eventName === "payment.failed" && entity?.order_id) {
          await dbRun(
            `UPDATE orders
             SET payment_status = 'FAILED',
                 failure_reason = ?
             WHERE razorpay_order_id = ? AND payment_status = 'CREATED'`,
            [
              String(entity.error_description ?? "Payment failed at Razorpay"),
              String(entity.order_id),
            ]
          );
        }

        res.status(200).json({ status: "ok" });
      } catch (err) {
        console.error("Webhook error:", err);
        res.status(500).json({ error: "Webhook processing failed" });
      }
    })
  );

  app.use(express.json({ limit: "6mb" }));

  // ==================== HEALTH, CRON & PERSISTENT DB ASSETS ====================
  app.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      await dbGet("SELECT 1 AS ok");
      res.json({
        ok: true,
        database: isRemoteTursoConfigured() ? "turso" : "libsql_local",
        razorpayConfigured: hasLiveRazorpayConfig(),
        serverNow: Date.now(),
      });
    })
  );

  const handleCronScheduler = asyncHandler(async (req, res) => {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = String(req.headers.authorization ?? "");
    if (cronSecret) {
      const expected = `Bearer ${cronSecret}`;
      const a = Buffer.from(authHeader, "utf8");
      const b = Buffer.from(expected, "utf8");
      const matchesCronSecret = a.length === b.length && crypto.timingSafeEqual(a, b);
      const adminPayload = extractBearer(req, secrets.sessionSecret);
      const isAdminToken = adminPayload?.role === "admin";
      if (!matchesCronSecret && !isAdminToken) {
        res.status(401).json({ error: "Unauthorized cron invocation." });
        return;
      }
    }
    const result = await runNotificationAndOfferScheduler();
    res.json({ ok: true, ...result, ranAt: Date.now() });
  });

  app.get("/api/cron/scheduler", handleCronScheduler);
  app.post("/api/cron/scheduler", handleCronScheduler);

  app.get(
    "/api/assets/:id",
    asyncHandler(async (req, res) => {
      const assetId = String(req.params.id ?? "").trim();
      if (!assetId) {
        res.status(400).json({ error: "Asset ID required." });
        return;
      }
      const row = await dbGet<{ mime_type: string; data_base64: string }>(
        "SELECT mime_type, data_base64 FROM uploaded_assets WHERE id = ?",
        [assetId]
      );
      if (!row) {
        res.status(404).json({ error: "Asset not found." });
        return;
      }
      const buf = Buffer.from(String(row.data_base64), "base64");
      res.setHeader("Content-Type", String(row.mime_type || "image/png"));
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(buf);
    })
  );

  // ==================== AUTH, RECOVERY & VERIFIED PROFILE ROUTES ====================
  app.post(
    "/api/auth/register",
    asyncHandler(async (req, res) => {
      const displayName = String(req.body?.displayName ?? "").trim();
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      const phone = String(req.body?.phone ?? "").trim();

      if (!displayName || !email || !email.includes("@") || password.length < 6) {
        res
          .status(400)
          .json({ error: "Display name, valid email, and password (6+ chars) required." });
        return;
      }

      const existing = await dbGet("SELECT id FROM users WHERE email = ?", [email]);
      if (existing) {
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }

      const uid = crypto.randomUUID();
      const now = Date.now();
      const passwordHash = hashSecret(password);
      const recovery = generateRecoveryCode();

      await dbRun(
        `INSERT INTO users (
          id, display_name, email, password_hash, phone, avatar_url,
          email_verified, phone_verified, recovery_code_hash, recovery_hint,
          is_admin, is_suspended, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', 0, 0, ?, ?, 0, 0, ?, ?)`,
        [uid, displayName, email, passwordHash, phone, recovery.hash, recovery.hint, now, now]
      );

      await dbRun(
        `INSERT INTO user_notifications (id, user_id, title, message, type, is_read, created_at)
         VALUES (?, ?, 'Welcome to 100KSOON', 'Save your unique recovery code securely. You can manage profile verification and subscriptions anytime.', 'SYSTEM', 0, ?)`,
        [crypto.randomUUID(), uid, now]
      );

      const token = signToken(
        {
          uid,
          email,
          role: "customer",
          exp: now + 1000 * 60 * 60 * 24 * 7,
        },
        secrets.sessionSecret
      );

      const userRow = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      res.json({
        token,
        user: serializeUser(userRow, "customer"),
        recoveryCode: recovery.plain,
      });
    })
  );

  app.post(
    "/api/auth/login",
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");

      const user = await dbGet("SELECT * FROM users WHERE email = ?", [email]);

      if (!user || !verifySecret(password, String(user.password_hash))) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      if (user.is_suspended) {
        res.status(403).json({ error: "This account is suspended. Contact 100KSOON support." });
        return;
      }

      const role = user.is_admin ? "admin" : "customer";
      const token = signToken(
        {
          uid: String(user.id),
          email: String(user.email),
          role,
          exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
        },
        secrets.sessionSecret
      );

      res.json({
        token,
        user: serializeUser(user, role),
      });
    })
  );

  app.post(
    "/api/auth/recover",
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const rawCode = String(req.body?.recoveryCode ?? "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      const newPassword = String(req.body?.newPassword ?? "");

      if (!email || !rawCode || newPassword.length < 6) {
        res
          .status(400)
          .json({ error: "Email, recovery code, and new password (6+ chars) required." });
        return;
      }

      const user = await dbGet("SELECT * FROM users WHERE email = ?", [email]);

      if (
        !user ||
        !user.recovery_code_hash ||
        !verifySecret(rawCode, String(user.recovery_code_hash))
      ) {
        res.status(403).json({ error: "Invalid email or recovery code." });
        return;
      }

      if (user.is_suspended) {
        res.status(403).json({ error: "Suspended accounts cannot be recovered automatically." });
        return;
      }

      const now = Date.now();
      const newPassHash = hashSecret(newPassword);
      const rotated = generateRecoveryCode();

      await dbRun(
        `UPDATE users
         SET password_hash = ?, recovery_code_hash = ?, recovery_hint = ?, updated_at = ?
         WHERE id = ?`,
        [newPassHash, rotated.hash, rotated.hint, now, String(user.id)]
      );

      const role = user.is_admin ? "admin" : "customer";
      const token = signToken(
        {
          uid: String(user.id),
          email: String(user.email),
          role,
          exp: now + 1000 * 60 * 60 * 24 * 7,
        },
        secrets.sessionSecret
      );

      const updatedRow = (await dbGet("SELECT * FROM users WHERE id = ?", [String(user.id)]))!;

      res.json({
        token,
        user: serializeUser(updatedRow, role),
        newRecoveryCode: rotated.plain,
      });
    })
  );

  app.post(
    "/api/auth/rotate-recovery-code",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const currentPassword = String(req.body?.currentPassword ?? "");
      const user = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      if (!verifySecret(currentPassword, String(user.password_hash))) {
        res.status(403).json({ error: "Current password is incorrect." });
        return;
      }
      const rotated = generateRecoveryCode();
      await dbRun(
        "UPDATE users SET recovery_code_hash = ?, recovery_hint = ?, updated_at = ? WHERE id = ?",
        [rotated.hash, rotated.hint, Date.now(), uid]
      );

      res.json({ recoveryCode: rotated.plain, recoveryHint: rotated.hint });
    })
  );

  app.post(
    "/api/auth/change-password",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const currentPassword = String(req.body?.currentPassword ?? "");
      const newPassword = String(req.body?.newPassword ?? "");
      if (newPassword.length < 6) {
        res.status(400).json({ error: "New password must be at least 6 characters." });
        return;
      }
      const user = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      if (!verifySecret(currentPassword, String(user.password_hash))) {
        res.status(403).json({ error: "Current password is incorrect." });
        return;
      }
      await dbRun("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [
        hashSecret(newPassword),
        Date.now(),
        uid,
      ]);
      res.json({ ok: true });
    })
  );

  app.get(
    "/api/auth/me",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid, role } = (req as express.Request & { user: AuthTokenPayload }).user;
      const user = await dbGet("SELECT * FROM users WHERE id = ?", [uid]);
      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      res.json({ user: serializeUser(user, role) });
    })
  );

  app.put(
    "/api/auth/profile",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const displayName = String(req.body?.displayName ?? "").trim();
      if (!displayName) {
        res.status(400).json({ error: "Display name cannot be empty." });
        return;
      }
      await dbRun("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?", [
        displayName,
        Date.now(),
        uid,
      ]);
      const updated = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      res.json({ ok: true, user: serializeUser(updated) });
    })
  );

  app.post(
    "/api/auth/avatar",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const dataUrl = String(req.body?.dataUrl ?? "");
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: "Invalid cropped image format." });
        return;
      }
      const mimeType = `image/${match[1] === "jpg" ? "jpeg" : match[1]}`;
      const assetId = `avatar_${uid.slice(0, 8)}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const now = Date.now();
      const avatarUrl = `/api/assets/${assetId}`;

      await dbTransaction(async (tx) => {
        await dbRun(
          "INSERT INTO uploaded_assets (id, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?)",
          [assetId, mimeType, match[2], now],
          tx
        );
        await dbRun(
          "UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?",
          [avatarUrl, now, uid],
          tx
        );
      });

      const updated = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      res.json({ avatarUrl, user: serializeUser(updated) });
    })
  );

  app.post(
    "/api/auth/verify-contact/request",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const channel = req.body?.channel === "phone" ? "phone" : "email";
      const target = String(req.body?.target ?? "").trim();

      if (channel === "email") {
        const normalized = target.toLowerCase();
        if (!normalized.includes("@") || normalized.length < 5) {
          res.status(400).json({ error: "Enter a valid Gmail or email address." });
          return;
        }
        const conflict = await dbGet("SELECT id FROM users WHERE email = ? AND id != ?", [
          normalized,
          uid,
        ]);
        if (conflict) {
          res.status(409).json({ error: "This email is already registered to another account." });
          return;
        }
      } else {
        const cleaned = target.replace(/[^0-9+]/g, "");
        if (cleaned.length < 10 || cleaned.length > 15) {
          res.status(400).json({ error: "Enter a valid phone number (10-15 digits)." });
          return;
        }
      }

      const otp = String(crypto.randomInt(100000, 999999));
      const now = Date.now();
      const id = crypto.randomUUID();
      const normalizedTarget =
        channel === "email" ? target.toLowerCase() : target.replace(/[^0-9+]/g, "");

      await dbRun(
        `INSERT INTO verification_codes (id, user_id, channel, target, code_hash, expires_at, consumed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        [id, uid, channel, normalizedTarget, hashSecret(otp), now + 1000 * 60 * 10, now]
      );

      res.json({
        sent: true,
        verificationId: id,
        channel,
        target: normalizedTarget,
        previewCode: otp,
      });
    })
  );

  app.post(
    "/api/auth/verify-contact/confirm",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid, role } = (req as express.Request & { user: AuthTokenPayload }).user;
      const verificationId = String(req.body?.verificationId ?? "").trim();
      const code = String(req.body?.code ?? "").trim();

      const record = await dbGet(
        "SELECT * FROM verification_codes WHERE id = ? AND user_id = ?",
        [verificationId, uid]
      );

      if (!record || record.consumed || Number(record.expires_at) < Date.now()) {
        res.status(400).json({ error: "Verification code expired or invalid." });
        return;
      }

      if (!verifySecret(code, String(record.code_hash))) {
        res.status(403).json({ error: "Incorrect 6-digit verification code." });
        return;
      }

      const now = Date.now();
      await dbTransaction(async (tx) => {
        await dbRun(
          "UPDATE verification_codes SET consumed = 1 WHERE id = ?",
          [verificationId],
          tx
        );
        if (record.channel === "email") {
          await dbRun(
            "UPDATE users SET email = ?, email_verified = 1, updated_at = ? WHERE id = ?",
            [String(record.target), now, uid],
            tx
          );
        } else {
          await dbRun(
            "UPDATE users SET phone = ?, phone_verified = 1, updated_at = ? WHERE id = ?",
            [String(record.target), now, uid],
            tx
          );
        }
      });

      const updated = (await dbGet("SELECT * FROM users WHERE id = ?", [uid]))!;
      const freshToken = signToken(
        {
          uid,
          email: String(updated.email),
          role,
          exp: now + 1000 * 60 * 60 * 24 * 7,
        },
        secrets.sessionSecret
      );

      res.json({ ok: true, token: freshToken, user: serializeUser(updated, role) });
    })
  );

  // ==================== PUBLIC STOREFRONT ====================
  app.get(
    "/api/storefront",
    asyncHandler(async (_req, res) => {
      const now = Date.now();
      const [activeOffer, pushConfig, categories, products, bannersRow, promoRow, gallery] =
        await Promise.all([
          getActiveStoreOffer(now),
          getPushGlobalConfig(),
          dbAll("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC"),
          dbAll(
            `SELECT
               p.id, p.name, p.short_description, p.description, p.thumbnail_url,
               p.price_paise, p.plans_json, p.sort_order, p.file_size, p.category_id, p.category_name,
               p.is_active, p.is_in_stock, p.is_premium, p.is_top_pick, p.is_featured,
               p.sales_count, p.download_count, p.created_at,
               dl.current_url AS free_download_url,
               dl.free_download_enabled AS free_download_enabled,
               dl.updated_at AS free_download_updated_at,
               (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status = 'AVAILABLE') AS available_key_count
             FROM products p
             LEFT JOIN download_links dl ON dl.product_id = p.id
             ORDER BY p.sort_order ASC, p.created_at DESC`
          ),
          dbGet<{ value_json: string }>(
            "SELECT value_json FROM admin_settings WHERE key = 'banners'"
          ),
          dbGet<{ value_json: string }>(
            "SELECT value_json FROM admin_settings WHERE key = 'promo_config'"
          ),
          dbAll("SELECT id, label, slot, url FROM product_images ORDER BY created_at DESC"),
        ]);

      res.json({
        serverNow: now,
        activeOffer,
        pushPublicKey: vapid.publicKey,
        pushEnabled: pushConfig.enabled,
        categories: categories.map((c) => ({
          id: String(c.id),
          name: String(c.name),
          sortOrder: Number(c.sort_order),
          isActive: Boolean(c.is_active),
        })),
        products: products.map((p) => {
          const available = Number(p.available_key_count ?? 0);
          const toggleOn = p.is_in_stock === undefined ? true : Boolean(p.is_in_stock);
          const inStock = toggleOn && available > 0;
          const basePrice = Number(p.price_paise);
          let safeDownloadUrl = "";
          if (p.free_download_url) {
            try {
              safeDownloadUrl = validateSafeHttpUrl(String(p.free_download_url));
            } catch {
              safeDownloadUrl = "";
            }
          }
          const freeDownloadEnabled =
            p.free_download_enabled === undefined || p.free_download_enabled === null
              ? true
              : Boolean(p.free_download_enabled);
          return {
            id: String(p.id),
            name: String(p.name),
            shortDescription: String(p.short_description),
            description: String(p.description),
            thumbnailUrl: String(p.thumbnail_url),
            pricePaise: basePrice,
            plans: parsePlans(p.plans_json, basePrice),
            sortOrder: Number(p.sort_order ?? 10),
            fileSize: String(p.file_size),
            categoryId: String(p.category_id),
            categoryName: String(p.category_name),
            isActive: Boolean(p.is_active),
            isInStock: inStock,
            stockToggleOn: toggleOn,
            isPremium: Boolean(p.is_premium),
            isTopPick: Boolean(p.is_top_pick),
            isFeatured: Boolean(p.is_featured),
            salesCount: Number(p.sales_count),
            downloadCount: Number(p.download_count),
            availableKeyCount: available,
            inventoryStatus: inStock ? "AVAILABLE" : "EXHAUSTED",
            freeDownloadUrl: safeDownloadUrl,
            freeDownloadEnabled: freeDownloadEnabled && Boolean(safeDownloadUrl),
            freeDownloadUpdatedAt: p.free_download_updated_at
              ? Number(p.free_download_updated_at)
              : null,
            createdAt: Number(p.created_at),
          };
        }),
        banners: bannersRow ? JSON.parse(bannersRow.value_json) : {},
        promoConfig: promoRow ? JSON.parse(promoRow.value_json) : {},
        gallery,
        razorpayConfigured: hasLiveRazorpayConfig(),
      });
    })
  );

  // ==================== INSTALL EVENTS & PUSH SUBSCRIPTIONS ====================
  app.post(
    "/api/install/event",
    asyncHandler(async (req, res) => {
      const platform = String(req.body?.platform ?? "desktop").trim().slice(0, 40);
      const source = String(req.body?.source ?? "install_button").trim().slice(0, 60);
      const ua = String(req.headers["user-agent"] ?? "").slice(0, 200);
      await dbRun(
        "INSERT INTO install_events (id, platform, source, user_agent, created_at) VALUES (?, ?, ?, ?, ?)",
        [crypto.randomUUID(), platform, source, ua, Date.now()]
      );
      res.json({ recorded: true });
    })
  );

  app.get(
    "/api/push/status",
    asyncHandler(async (req, res) => {
      const cfg = await getPushGlobalConfig();
      const actor = extractBearer(req, secrets.sessionSecret);
      const endpoint = String(req.query.endpoint ?? "").trim();

      let subRow: Record<string, unknown> | undefined;
      if (endpoint) {
        subRow = await dbGet(
          "SELECT promo_opt_out, is_active FROM push_subscriptions WHERE endpoint = ?",
          [endpoint]
        );
      } else if (actor?.uid) {
        subRow = await dbGet(
          "SELECT promo_opt_out, is_active FROM push_subscriptions WHERE user_id = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 1",
          [actor.uid]
        );
      }

      res.json({
        pushEnabled: cfg.enabled,
        publicKey: vapid.publicKey,
        subscribed: Boolean(subRow && subRow.is_active),
        promoOptOut: Boolean(subRow?.promo_opt_out),
      });
    })
  );

  app.post(
    "/api/push/subscribe",
    asyncHandler(async (req, res) => {
      const endpoint = String(req.body?.endpoint ?? "").trim();
      const p256dh = String(req.body?.keys?.p256dh ?? "").trim();
      const auth = String(req.body?.keys?.auth ?? "").trim();
      const deviceType = String(req.body?.deviceType ?? "desktop").trim().slice(0, 32);
      const promoOptOut = req.body?.promoOptOut ? 1 : 0;

      if (!endpoint || !p256dh || !auth) {
        res.status(400).json({ error: "Valid push subscription keys are required." });
        return;
      }

      try {
        const parsed = new URL(endpoint);
        if (parsed.protocol !== "https:") {
          res.status(400).json({ error: "Push endpoint must use HTTPS." });
          return;
        }
      } catch {
        res.status(400).json({ error: "Invalid push endpoint URL." });
        return;
      }

      const actor = extractBearer(req, secrets.sessionSecret);
      const now = Date.now();
      await dbRun(
        `INSERT INTO push_subscriptions (
          id, endpoint, p256dh, auth, user_id, device_type, promo_opt_out, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_id = COALESCE(excluded.user_id, push_subscriptions.user_id),
          device_type = excluded.device_type,
          promo_opt_out = excluded.promo_opt_out,
          is_active = 1,
          updated_at = excluded.updated_at`,
        [
          crypto.randomUUID(),
          endpoint,
          p256dh,
          auth,
          actor?.uid ?? null,
          deviceType,
          promoOptOut,
          now,
          now,
        ]
      );

      res.json({ ok: true, subscribed: true, promoOptOut: Boolean(promoOptOut) });
    })
  );

  app.post(
    "/api/push/preferences",
    asyncHandler(async (req, res) => {
      const endpoint = String(req.body?.endpoint ?? "").trim();
      const promoOptOut = req.body?.promoOptOut ? 1 : 0;
      const actor = extractBearer(req, secrets.sessionSecret);
      const now = Date.now();

      if (endpoint) {
        await dbRun(
          "UPDATE push_subscriptions SET promo_opt_out = ?, updated_at = ? WHERE endpoint = ?",
          [promoOptOut, now, endpoint]
        );
      } else if (actor?.uid) {
        await dbRun(
          "UPDATE push_subscriptions SET promo_opt_out = ?, updated_at = ? WHERE user_id = ?",
          [promoOptOut, now, actor.uid]
        );
      } else {
        res.status(400).json({ error: "Subscription endpoint or authenticated user required." });
        return;
      }

      res.json({ ok: true, promoOptOut: Boolean(promoOptOut) });
    })
  );

  app.post(
    "/api/products/:id/free-download",
    asyncHandler(async (req, res) => {
      const productId = String(req.params.id ?? "").trim();
      const row = await dbGet<{ current_url: string; free_download_enabled: number }>(
        `SELECT dl.current_url, dl.free_download_enabled
         FROM products p
         JOIN download_links dl ON dl.product_id = p.id
         WHERE p.id = ? AND p.is_active = 1`,
        [productId]
      );

      if (!row || !row.free_download_enabled || !row.current_url) {
        res
          .status(404)
          .json({ error: "Free download link is currently unavailable for this product." });
        return;
      }

      let safeUrl: string;
      try {
        safeUrl = validateSafeHttpUrl(row.current_url);
      } catch {
        res.status(400).json({ error: "Configured download link is invalid." });
        return;
      }

      await dbRun("UPDATE products SET download_count = download_count + 1 WHERE id = ?", [
        productId,
      ]);
      res.json({ downloadUrl: safeUrl });
    })
  );

  // ==================== PUBLIC APK DOWNLOAD SERVER & ANALYTICS ====================
  app.get(
    "/api/app/download-info",
    asyncHandler(async (_req, res) => {
      const [config, countRow] = await Promise.all([
        getApkReleaseConfig(),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM app_downloads"),
      ]);
      res.json({
        version: config.version,
        fileName: config.fileName,
        notes: config.notes,
        hasExternalUrl: Boolean(config.externalApkUrl),
        totalAppDownloads: Number(countRow?.c ?? 0),
      });
    })
  );

  app.get(
    "/api/app/download",
    asyncHandler(async (req, res) => {
      const config = await getApkReleaseConfig();
      const source = String(req.query.source ?? "direct_apk").trim() || "direct_apk";
      await recordAppDownloadEvent(req, source, config.version, secrets.sessionSecret);

      if (config.externalApkUrl) {
        res.redirect(302, config.externalApkUrl);
        return;
      }

      const manifest = {
        app: "100KSOON Gaming Store",
        version: config.version,
        fileName: config.fileName,
        notes: config.notes,
        downloadedAt: new Date().toISOString(),
        info: "Configure an external APK hosting URL (MediaFire/CDN/GitHub Release) inside Developer Console -> Download Analytics to enable direct APK binary redirects.",
      };
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="100KSOON_v${config.version}_manifest.json"`
      );
      res.send(JSON.stringify(manifest, null, 2));
    })
  );

  app.post(
    "/api/app/download",
    asyncHandler(async (req, res) => {
      const config = await getApkReleaseConfig();
      const source = String(req.body?.source ?? "about_page").trim() || "about_page";
      await recordAppDownloadEvent(req, source, config.version, secrets.sessionSecret);
      const countRow = await dbGet<{ c: number }>("SELECT COUNT(*) as c FROM app_downloads");
      res.json({
        recorded: true,
        version: config.version,
        fileName: config.fileName,
        hasExternalUrl: Boolean(config.externalApkUrl),
        downloadUrl: config.externalApkUrl || `/api/app/download?source=${encodeURIComponent(source)}`,
        totalAppDownloads: Number(countRow?.c ?? 0),
      });
    })
  );

  // ==================== ORDERS & RAZORPAY CHECKOUT ====================
  app.post(
    "/api/orders/create",
    requireUser,
    asyncHandler(async (req, res) => {
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const productId = String(req.body?.productId ?? "").trim();
      const requestedDays = Number(req.body?.planDays ?? 7);
      const requestedOfferId = String(req.body?.offerId ?? "").trim();

      if (!productId) {
        res.status(400).json({ error: "productId is required." });
        return;
      }

      const product = await dbGet(
        `SELECT p.*,
          (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status = 'AVAILABLE') AS available_key_count
         FROM products p WHERE p.id = ?`,
        [productId]
      );

      if (!product || !product.is_active) {
        res.status(404).json({ error: "Product is unavailable." });
        return;
      }

      const plans = parsePlans(product.plans_json, Number(product.price_paise));
      const chosenPlan = plans.find((pl) => pl.days === requestedDays) ?? plans[0];

      const matchingRow = await dbGet<{ c: number }>(
        `SELECT COUNT(*) as c FROM key_inventory
         WHERE product_id = ? AND status = 'AVAILABLE' AND (plan_days = ? OR plan_days = 0)`,
        [productId, chosenPlan.days]
      );
      const matchingKeysForPlan = Number(matchingRow?.c ?? 0);

      if (!product.is_in_stock || (matchingKeysForPlan <= 0 && !req.body?.allowEmptyStockTest)) {
        res.status(409).json({
          error:
            "OUT OF STOCK — This product or validity plan is currently unavailable for purchase.",
        });
        return;
      }

      const now = Date.now();
      await expireDueOffers(now);

      let amountPaise = chosenPlan.pricePaise;

      if (requestedOfferId) {
        const offerRow = await dbGet("SELECT * FROM offers WHERE id = ?", [requestedOfferId]);

        if (
          !offerRow ||
          String(offerRow.product_id) !== productId ||
          Number(offerRow.plan_days) !== chosenPlan.days ||
          !offerRow.is_published ||
          String(offerRow.status) !== "ACTIVE" ||
          Number(offerRow.starts_at) > now ||
          Number(offerRow.expires_at) <= now
        ) {
          res.status(410).json({
            error: "This limited-time offer has expired or is no longer active.",
          });
          return;
        }

        const offerPrice = Number(offerRow.offer_price_paise);
        if (offerPrice >= 100 && offerPrice < chosenPlan.pricePaise) {
          amountPaise = offerPrice;
        }
      } else {
        const liveOffer = await getActiveStoreOffer(now);
        if (
          liveOffer &&
          liveOffer.productId === productId &&
          liveOffer.planDays === chosenPlan.days &&
          liveOffer.offerPricePaise >= 100 &&
          liveOffer.offerPricePaise < chosenPlan.pricePaise
        ) {
          amountPaise = liveOffer.offerPricePaise;
        }
      }

      const orderId = `ord_${crypto.randomUUID().slice(0, 12)}`;
      let razorpayOrderId = `order_test_${crypto.randomBytes(8).toString("hex")}`;
      let mode: "razorpay_live" | "razorpay_test_gateway" = "razorpay_test_gateway";
      let keyId = "";

      if (hasLiveRazorpayConfig()) {
        const authBasic = Buffer.from(
          `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
        ).toString("base64");
        const rzpResp = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            Authorization: `Basic ${authBasic}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: "INR",
            receipt: orderId,
            notes: {
              appOrderId: orderId,
              userId: user.uid,
              productId,
              planDays: chosenPlan.days,
            },
          }),
        });
        if (!rzpResp.ok) {
          const errBody = await rzpResp.text();
          res.status(502).json({ error: `Razorpay order creation failed: ${errBody}` });
          return;
        }
        const rzpJson = (await rzpResp.json()) as { id: string };
        razorpayOrderId = rzpJson.id;
        mode = "razorpay_live";
        keyId = String(process.env.RAZORPAY_KEY_ID);
      }

      await dbRun(
        `INSERT INTO orders (
          id, user_id, user_email, product_id, product_name, product_thumbnail_url,
          amount_paise, plan_days, validity_label, currency, razorpay_order_id, payment_status, delivery_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'CREATED', 'AWAITING_PAYMENT', ?)`,
        [
          orderId,
          user.uid,
          user.email,
          productId,
          String(product.name),
          String(product.thumbnail_url),
          amountPaise,
          chosenPlan.days,
          chosenPlan.label,
          razorpayOrderId,
          now,
        ]
      );

      res.json({
        mode,
        appOrderId: orderId,
        razorpayOrderId,
        razorpayKeyId: keyId,
        amountPaise,
        planDays: chosenPlan.days,
        validityLabel: chosenPlan.label,
        currency: "INR",
        productName: String(product.name),
        productThumbnailUrl: String(product.thumbnail_url),
        userEmail: user.email,
      });
    })
  );

  app.post(
    "/api/orders/:orderId/sandbox-sign",
    requireUser,
    asyncHandler(async (req, res) => {
      if (hasLiveRazorpayConfig()) {
        res
          .status(403)
          .json({ error: "Sandbox helper disabled when live Razorpay keys are configured." });
        return;
      }
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const order = await dbGet("SELECT * FROM orders WHERE id = ?", [String(req.params.orderId)]);
      if (!order || order.user_id !== user.uid) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      const razorpayPaymentId = `pay_test_${crypto.randomBytes(8).toString("hex")}`;
      const signature = crypto
        .createHmac("sha256", secrets.sandboxSigningSecret)
        .update(`${String(order.razorpay_order_id)}|${razorpayPaymentId}`)
        .digest("hex");
      res.json({
        razorpayPaymentId,
        razorpaySignature: signature,
        method: String(req.body?.method ?? "upi"),
      });
    })
  );

  app.post(
    "/api/orders/verify",
    requireUser,
    asyncHandler(async (req, res) => {
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const appOrderId = String(req.body?.appOrderId ?? "").trim();
      const razorpayPaymentId = String(req.body?.razorpayPaymentId ?? "").trim();
      const razorpaySignature = String(req.body?.razorpaySignature ?? "").trim();
      const method = String(req.body?.method ?? "razorpay").trim();

      if (!appOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: "Missing payment verification fields." });
        return;
      }

      const order = await dbGet("SELECT * FROM orders WHERE id = ?", [appOrderId]);
      if (!order) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      if (order.user_id !== user.uid) {
        res.status(403).json({ error: "You do not own this order." });
        return;
      }

      const serverRazorpayOrderId = String(order.razorpay_order_id);
      const activeSecret = hasLiveRazorpayConfig()
        ? String(process.env.RAZORPAY_KEY_SECRET)
        : secrets.sandboxSigningSecret;

      const validSignature = verifyHmacSha256Hex(
        `${serverRazorpayOrderId}|${razorpayPaymentId}`,
        razorpaySignature,
        activeSecret
      );

      if (!validSignature) {
        await dbRun(
          "UPDATE orders SET payment_status = 'FAILED', failure_reason = 'Invalid payment signature' WHERE id = ? AND payment_status = 'CREATED'",
          [appOrderId]
        );
        res
          .status(403)
          .json({ error: "Payment signature verification failed. Purchase not unlocked." });
        return;
      }

      let verifiedMethod = method;
      if (hasLiveRazorpayConfig()) {
        const authBasic = Buffer.from(
          `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
        ).toString("base64");
        const payResp = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
          { headers: { Authorization: `Basic ${authBasic}` } }
        );
        if (!payResp.ok) {
          res.status(502).json({ error: "Could not verify payment with Razorpay API." });
          return;
        }
        const payData = (await payResp.json()) as {
          order_id: string;
          status: string;
          method?: string;
        };
        if (
          payData.order_id !== serverRazorpayOrderId ||
          (payData.status !== "captured" && payData.status !== "authorized")
        ) {
          res.status(400).json({ error: `Razorpay payment status invalid: ${payData.status}` });
          return;
        }
        verifiedMethod = payData.method || verifiedMethod;
      }

      const outcome = await fulfillVerifiedOrder({
        orderId: appOrderId,
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId,
        paymentMethod: verifiedMethod,
        verifiedVia: hasLiveRazorpayConfig() ? "SIGNATURE" : "TEST_GATEWAY",
      });

      res.json(outcome);
    })
  );

  app.post(
    "/api/orders/:orderId/fail",
    requireUser,
    asyncHandler(async (req, res) => {
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const reason = String(req.body?.reason ?? "Payment cancelled by customer").slice(0, 280);
      await dbRun(
        "UPDATE orders SET payment_status = 'FAILED', failure_reason = ? WHERE id = ? AND user_id = ? AND payment_status = 'CREATED'",
        [reason, String(req.params.orderId), user.uid]
      );
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/orders/:orderId/download",
    requireUser,
    asyncHandler(async (req, res) => {
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const order = await dbGet("SELECT * FROM orders WHERE id = ?", [String(req.params.orderId)]);

      if (!order || (order.user_id !== user.uid && user.role !== "admin")) {
        res.status(403).json({ error: "Access denied for this order download." });
        return;
      }
      if (order.payment_status !== "PAID") {
        res.status(402).json({ error: "Payment verification required before downloading." });
        return;
      }

      const linkRow = await dbGet("SELECT * FROM download_links WHERE product_id = ?", [
        String(order.product_id),
      ]);

      const downloadUrl =
        (linkRow && linkRow.sync_existing_buyers ? String(linkRow.current_url) : null) ??
        (order.issued_download_url ? String(order.issued_download_url) : null) ??
        (linkRow ? String(linkRow.current_url) : null);

      if (!downloadUrl) {
        res.status(404).json({ error: "Download link unavailable." });
        return;
      }

      const now = Date.now();
      await dbRun(
        `INSERT INTO download_history (
          id, user_id, order_id, product_id, product_name, download_url, downloaded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          user.uid,
          String(order.id),
          String(order.product_id),
          String(order.product_name),
          downloadUrl,
          now,
        ]
      );
      await dbRun("UPDATE products SET download_count = download_count + 1 WHERE id = ?", [
        String(order.product_id),
      ]);

      res.json({ downloadUrl });
    })
  );

  // ==================== CUSTOMER SUMMARY, SUBSCRIPTIONS & NOTIFICATIONS ====================
  app.get(
    "/api/customer/summary",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      const now = Date.now();

      await dbRun(
        "UPDATE subscriptions SET status = 'EXPIRED', updated_at = ? WHERE user_id = ? AND status = 'ACTIVE' AND expires_at < ?",
        [now, uid, now]
      );

      const [orders, keys, payments, downloads, tickets, subscriptions, notifications] =
        await Promise.all([
          dbAll("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC", [uid]),
          dbAll("SELECT * FROM key_assignments WHERE user_id = ? ORDER BY assigned_at DESC", [uid]),
          dbAll("SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC", [uid]),
          dbAll("SELECT * FROM download_history WHERE user_id = ? ORDER BY downloaded_at DESC", [
            uid,
          ]),
          dbAll("SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC", [uid]),
          dbAll("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC", [uid]),
          dbAll(
            "SELECT * FROM user_notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 30",
            [uid]
          ),
        ]);

      res.json({ orders, keys, payments, downloads, tickets, subscriptions, notifications });
    })
  );

  app.post(
    "/api/customer/notifications/read",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid } = (req as express.Request & { user: AuthTokenPayload }).user;
      await dbRun("UPDATE user_notifications SET is_read = 1 WHERE user_id = ?", [uid]);
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/customer/keys/:keyId/use",
    requireUser,
    asyncHandler(async (req, res) => {
      const { uid, role } = (req as express.Request & { user: AuthTokenPayload }).user;
      const keyId = String(req.params.keyId);
      const assignment = await dbGet("SELECT * FROM key_assignments WHERE key_id = ?", [keyId]);

      if (!assignment || (assignment.user_id !== uid && role !== "admin")) {
        res.status(403).json({ error: "Key not found in your account." });
        return;
      }

      const now = Date.now();
      await dbTransaction(async (tx) => {
        await dbRun(
          "UPDATE key_assignments SET status = 'USED', used_at = ? WHERE key_id = ?",
          [now, keyId],
          tx
        );
        await dbRun(
          "UPDATE key_inventory SET status = 'USED', used_at = ? WHERE id = ?",
          [now, keyId],
          tx
        );
      });

      res.json({ ok: true, status: "USED" });
    })
  );

  app.post(
    "/api/customer/support",
    requireUser,
    asyncHandler(async (req, res) => {
      const user = (req as express.Request & { user: AuthTokenPayload }).user;
      const subject = String(req.body?.subject ?? "").trim();
      const message = String(req.body?.message ?? "").trim();
      if (!subject || !message) {
        res.status(400).json({ error: "Subject and message are required." });
        return;
      }
      const id = crypto.randomUUID();
      await dbRun(
        "INSERT INTO support_tickets (id, user_id, user_email, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, 'OPEN', ?)",
        [id, user.uid, user.email, subject, message, Date.now()]
      );
      res.json({ ok: true, id });
    })
  );

  // ==================== DEVELOPER ADMIN AUTH & RBAC (PASSWORD-ONLY) ====================
  app.get(
    "/api/admin/auth/status",
    asyncHandler(async (_req, res) => {
      const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE?.trim());
      const stored = await dbGet<{ value_json: string }>(
        "SELECT value_json FROM admin_settings WHERE key = 'admin_credentials'"
      );
      res.json({
        configured: envPasscodeSet || Boolean(stored),
        mode: envPasscodeSet ? "env_secret" : stored ? "claimed_passcode" : "needs_first_run_setup",
      });
    })
  );

  app.post(
    "/api/admin/auth/claim",
    asyncHandler(async (req, res) => {
      if (process.env.ADMIN_PASSCODE?.trim()) {
        res.status(403).json({ error: "Admin passcode is managed via server environment." });
        return;
      }
      const existing = await dbGet<{ value_json: string }>(
        "SELECT value_json FROM admin_settings WHERE key = 'admin_credentials'"
      );
      if (existing) {
        res.status(409).json({ error: "Admin passcode has already been claimed." });
        return;
      }
      const passcode = String(req.body?.passcode ?? "").trim();
      if (passcode.length < 6) {
        res.status(400).json({ error: "Admin passcode must be at least 6 characters." });
        return;
      }

      const now = Date.now();
      const actor = extractBearer(req, secrets.sessionSecret);
      const adminActor = {
        uid: actor?.uid || "developer_console",
        email: actor?.email || "developer@100ksoon.local",
      };

      await dbTransaction(async (tx) => {
        await dbRun(
          "INSERT INTO admin_settings (key, value_json, updated_at) VALUES ('admin_credentials', ?, ?)",
          [JSON.stringify({ passwordHash: hashSecret(passcode), claimedBy: adminActor.email }), now],
          tx
        );
        if (actor?.uid) {
          await dbRun(
            "UPDATE users SET is_admin = 1, updated_at = ? WHERE id = ?",
            [now, actor.uid],
            tx
          );
        }
      });

      const adminToken = signToken(
        {
          uid: "developer_console",
          email: adminActor.email,
          role: "admin",
          exp: now + 1000 * 60 * 60 * 12,
        },
        secrets.sessionSecret
      );
      await logAdminAudit(adminActor, "ADMIN_PASSCODE_CLAIMED", "admin_auth", adminActor.uid, {});
      res.json({ adminToken });
    })
  );

  app.post(
    "/api/admin/auth/verify",
    asyncHandler(async (req, res) => {
      const passcode = String(req.body?.passcode ?? "").trim();
      if (!passcode) {
        res.status(400).json({ error: "Password is required." });
        return;
      }

      const envPass = process.env.ADMIN_PASSCODE?.trim();
      let authorized = false;

      if (envPass) {
        const a = Buffer.from(passcode, "utf8");
        const b = Buffer.from(envPass, "utf8");
        authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else {
        const stored = await dbGet<{ value_json: string }>(
          "SELECT value_json FROM admin_settings WHERE key = 'admin_credentials'"
        );
        if (stored) {
          const parsed = JSON.parse(stored.value_json) as { passwordHash: string };
          authorized = verifySecret(passcode, parsed.passwordHash);
        }
      }

      const actor = extractBearer(req, secrets.sessionSecret);
      const adminActor = {
        uid: actor?.uid || "developer_console",
        email: actor?.email || "developer@100ksoon.local",
      };

      if (!authorized) {
        await logAdminAudit(adminActor, "ADMIN_AUTH_FAILED", "admin_auth", adminActor.uid, {});
        res.status(403).json({ error: "Access Denied — Invalid developer password." });
        return;
      }

      const adminToken = signToken(
        {
          uid: "developer_console",
          email: adminActor.email,
          role: "admin",
          exp: Date.now() + 1000 * 60 * 60 * 12,
        },
        secrets.sessionSecret
      );
      await logAdminAudit(adminActor, "ADMIN_AUTH_VERIFIED", "admin_auth", adminActor.uid, {});
      res.json({ adminToken });
    })
  );

  // ==================== DEVELOPER ADMIN CONSOLE ROUTES ====================
  app.get(
    "/api/admin/dashboard",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const now = Date.now();
      const todayKey = new Date(now).toISOString().slice(0, 10);

      const [
        totalCustomersRow,
        totalActiveUsersRow,
        activeSubscribersRow,
        totalAppDownloadsRow,
        todayAppDownloadsRow,
        recentAppDownloads,
        totalProductFileDownloadsRow,
        totalPaymentsRow,
        revenueAggRow,
        todayAggRow,
        keyCounts,
        productWiseSalesRaw,
        pendingOrders,
        notifications,
        recentTransactions,
        allOrders,
        keys,
        deliveryHistory,
        users,
        subscriptions,
        auditLogs,
        apkReleaseConfig,
      ] = await Promise.all([
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM users"),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE is_suspended = 0"),
        dbGet<{ c: number }>(
          "SELECT COUNT(DISTINCT user_id) as c FROM subscriptions WHERE status = 'ACTIVE' AND expires_at > ?",
          [now]
        ),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM app_downloads"),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM app_downloads WHERE date_key = ?", [
          todayKey,
        ]),
        dbAll(
          "SELECT id, source, version, user_agent, date_key, downloaded_at FROM app_downloads ORDER BY downloaded_at DESC LIMIT 25"
        ),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM download_history"),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM payments WHERE status = 'CAPTURED'"),
        dbGet<{ total: number }>(
          "SELECT COALESCE(SUM(amount_paise), 0) as total FROM payments WHERE status = 'CAPTURED'"
        ),
        dbGet<{ c: number; total: number }>(
          "SELECT COUNT(*) as c, COALESCE(SUM(amount_paise), 0) as total FROM payments WHERE status = 'CAPTURED' AND date_key = ?",
          [todayKey]
        ),
        dbAll<{ status: string; c: number }>(
          "SELECT status, COUNT(*) as c FROM key_inventory GROUP BY status"
        ),
        dbAll(
          `SELECT
             p.id AS productId,
             p.name AS productName,
             p.thumbnail_url AS thumbnailUrl,
             p.is_in_stock AS isInStock,
             p.download_count AS fileDownloadsCount,
             (SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.payment_status = 'PAID') AS paidOrdersCount,
             (SELECT COALESCE(SUM(o.amount_paise), 0) FROM orders o WHERE o.product_id = p.id AND o.payment_status = 'PAID') AS revenuePaise,
             (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status = 'AVAILABLE') AS availableKeysCount,
             (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status IN ('ASSIGNED', 'USED')) AS usedKeysCount
           FROM products p
           ORDER BY p.sort_order ASC`
        ),
        dbAll("SELECT * FROM orders WHERE delivery_status = 'PENDING_DELIVERY' ORDER BY paid_at ASC"),
        dbAll("SELECT * FROM admin_notifications WHERE resolved = 0 ORDER BY created_at DESC LIMIT 20"),
        dbAll("SELECT * FROM payments ORDER BY created_at DESC LIMIT 40"),
        dbAll("SELECT * FROM orders ORDER BY created_at DESC LIMIT 60"),
        dbAll(
          `SELECT k.*, p.name AS product_name
           FROM key_inventory k
           LEFT JOIN products p ON p.id = k.product_id
           ORDER BY k.sequence_number ASC`
        ),
        dbAll("SELECT * FROM key_assignments ORDER BY assigned_at DESC LIMIT 50"),
        dbAll(
          `SELECT
             u.id, u.display_name, u.email, u.phone, u.avatar_url,
             u.email_verified, u.phone_verified, u.is_admin, u.is_suspended, u.created_at,
             (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.payment_status = 'PAID') AS paid_orders_count,
             (SELECT COUNT(*) FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'ACTIVE') AS active_subs_count
           FROM users u
           ORDER BY u.created_at DESC`
        ),
        dbAll("SELECT * FROM subscriptions ORDER BY created_at DESC LIMIT 60"),
        dbAll("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100"),
        getApkReleaseConfig(),
      ]);

      const countMap: Record<string, number> = { AVAILABLE: 0, ASSIGNED: 0, USED: 0 };
      for (const row of keyCounts) countMap[String(row.status)] = Number(row.c ?? 0);

      const productWiseSales = productWiseSalesRaw.map((r) => ({
        productId: String(r.productId),
        productName: String(r.productName),
        thumbnailUrl: String(r.thumbnailUrl),
        isInStock: Boolean(r.isInStock),
        fileDownloadsCount: Number(r.fileDownloadsCount ?? 0),
        paidOrdersCount: Number(r.paidOrdersCount ?? 0),
        revenuePaise: Number(r.revenuePaise ?? 0),
        availableKeysCount: Number(r.availableKeysCount ?? 0),
        usedKeysCount: Number(r.usedKeysCount ?? 0),
      }));

      res.json({
        totalAppDownloads: Number(totalAppDownloadsRow?.c ?? 0),
        todayAppDownloads: Number(todayAppDownloadsRow?.c ?? 0),
        recentAppDownloads,
        apkReleaseConfig,
        totalProductFileDownloads: Number(totalProductFileDownloadsRow?.c ?? 0),
        totalCustomers: Number(totalCustomersRow?.c ?? 0),
        totalActiveUsers: Number(totalActiveUsersRow?.c ?? 0),
        activeSubscribersCount: Number(activeSubscribersRow?.c ?? 0),
        totalSuccessfulPayments: Number(totalPaymentsRow?.c ?? 0),
        todaySalesCount: Number(todayAggRow?.c ?? 0),
        todayRevenuePaise: Number(todayAggRow?.total ?? 0),
        totalRevenuePaise: Number(revenueAggRow?.total ?? 0),
        availableKeys: countMap.AVAILABLE,
        assignedOnlyKeys: countMap.ASSIGNED,
        deliveredKeys: countMap.ASSIGNED + countMap.USED,
        usedKeys: countMap.USED,
        pendingOrdersCount: pendingOrders.length,
        productWiseSales,
        auditLogs,
        pendingOrders,
        notifications,
        recentTransactions,
        allOrders,
        keys,
        deliveryHistory,
        users,
        subscriptions,
      });
    })
  );

  app.put(
    "/api/admin/app-release",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const version = String(req.body?.version ?? "2.4.0").trim() || "2.4.0";
      const fileName =
        String(req.body?.fileName ?? "100KSOON_Store_v2.4.0.apk").trim() || "100KSOON_Store.apk";
      const notes = String(req.body?.notes ?? "").trim();
      const rawUrl = String(req.body?.externalApkUrl ?? "").trim();

      let externalApkUrl = "";
      if (rawUrl) {
        try {
          externalApkUrl = validateSafeHttpUrl(rawUrl);
        } catch (err) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
      }

      const nextConfig = { version, fileName, externalApkUrl, notes };
      await dbRun(
        "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('apk_release_config', ?, ?)",
        [JSON.stringify(nextConfig), Date.now()]
      );

      await logAdminAudit(admin, "APK_RELEASE_CONFIG_UPDATED", "app_release", version, {
        fileName,
        hasExternalUrl: Boolean(externalApkUrl),
      });

      res.json({ ok: true, config: nextConfig });
    })
  );

  app.post(
    "/api/admin/users/:id/suspend",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const targetUserId = String(req.params.id);
      if (targetUserId === admin.uid) {
        res.status(400).json({ error: "Cannot suspend your own active admin account." });
        return;
      }
      const suspended = req.body?.suspended ? 1 : 0;
      await dbRun("UPDATE users SET is_suspended = ?, updated_at = ? WHERE id = ?", [
        suspended,
        Date.now(),
        targetUserId,
      ]);
      await logAdminAudit(
        admin,
        suspended ? "USER_SUSPENDED" : "USER_REINSTATED",
        "user",
        targetUserId,
        { suspended: Boolean(suspended) }
      );
      res.json({ ok: true, suspended: Boolean(suspended) });
    })
  );

  app.post(
    "/api/admin/users/:id/role",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const targetUserId = String(req.params.id);
      if (targetUserId === admin.uid) {
        res.status(400).json({ error: "Cannot revoke your own admin permission." });
        return;
      }
      const isAdmin = req.body?.isAdmin ? 1 : 0;
      await dbRun("UPDATE users SET is_admin = ?, updated_at = ? WHERE id = ?", [
        isAdmin,
        Date.now(),
        targetUserId,
      ]);
      await logAdminAudit(admin, "USER_ROLE_UPDATED", "user", targetUserId, {
        isAdmin: Boolean(isAdmin),
      });
      res.json({ ok: true, isAdmin: Boolean(isAdmin) });
    })
  );

  app.post(
    "/api/admin/subscriptions/grant",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const userId = String(req.body?.userId ?? "").trim();
      const productId = String(req.body?.productId ?? "").trim();
      const planDays = Math.max(1, Math.min(365, Number(req.body?.planDays ?? 30)));

      const [userRow, productRow] = await Promise.all([
        dbGet("SELECT * FROM users WHERE id = ?", [userId]),
        dbGet("SELECT * FROM products WHERE id = ?", [productId]),
      ]);

      if (!userRow || !productRow) {
        res.status(404).json({ error: "User or product not found." });
        return;
      }

      const now = Date.now();
      const expiresAt = now + planDays * 24 * 60 * 60 * 1000;
      const subId = crypto.randomUUID();

      await dbRun(
        `INSERT INTO subscriptions (
          id, user_id, user_email, product_id, product_name, product_thumbnail_url,
          order_id, plan_days, validity_label, starts_at, expires_at, status, granted_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'ADMIN', ?, ?)`,
        [
          subId,
          userId,
          String(userRow.email),
          productId,
          String(productRow.name),
          String(productRow.thumbnail_url),
          `admin_grant_${subId.slice(0, 8)}`,
          planDays,
          `${planDays} Days`,
          now,
          expiresAt,
          now,
          now,
        ]
      );

      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      await logAdminAudit(admin, "SUBSCRIPTION_GRANTED", "subscription", subId, {
        userId,
        productId,
        planDays,
      });
      res.json({ ok: true, id: subId });
    })
  );

  app.put(
    "/api/admin/subscriptions/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const subId = String(req.params.id);
      const status = String(req.body?.status ?? "").trim();
      const addDays = Number(req.body?.addDays ?? 0);
      const existing = await dbGet("SELECT * FROM subscriptions WHERE id = ?", [subId]);

      if (!existing) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }

      const now = Date.now();
      let nextExpires = Number(existing.expires_at);
      let nextPlanDays = Number(existing.plan_days);

      if (addDays !== 0) {
        const base = Math.max(now, nextExpires);
        nextExpires = base + addDays * 24 * 60 * 60 * 1000;
        nextPlanDays = Math.max(1, nextPlanDays + addDays);
      }

      const nextStatus =
        status === "ACTIVE" || status === "EXPIRED" || status === "REVOKED"
          ? status
          : String(existing.status);

      await dbRun(
        `UPDATE subscriptions
         SET status = ?, expires_at = ?, plan_days = ?, validity_label = ?, updated_at = ?
         WHERE id = ?`,
        [nextStatus, nextExpires, nextPlanDays, `${nextPlanDays} Days`, now, subId]
      );

      await logAdminAudit(admin, "SUBSCRIPTION_UPDATED", "subscription", subId, {
        nextStatus,
        addDays,
      });
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/admin/notifications",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const userId = String(req.body?.userId ?? "").trim() || null;
      const title = String(req.body?.title ?? "").trim();
      const message = String(req.body?.message ?? "").trim();
      const type = String(req.body?.type ?? "ANNOUNCEMENT").trim();

      if (!title || !message) {
        res.status(400).json({ error: "Notification title and message required." });
        return;
      }

      const id = crypto.randomUUID();
      await dbRun(
        `INSERT INTO user_notifications (id, user_id, title, message, type, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
        [id, userId, title, message, type, Date.now()]
      );

      await logAdminAudit(admin, "NOTIFICATION_SENT", "notification", id, {
        userId: userId ?? "ALL",
        title,
      });
      res.json({ ok: true, id });
    })
  );

  // ==================== ADMIN PUSH NOTIFICATION & SCHEDULER ROUTES ====================
  app.get(
    "/api/admin/push",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const [
        config,
        totalSubscribersRow,
        optedOutRow,
        aggRow,
        scheduledRow,
        campaigns,
        pwaInstallRow,
      ] = await Promise.all([
        getPushGlobalConfig(),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM push_subscriptions WHERE is_active = 1"),
        dbGet<{ c: number }>(
          "SELECT COUNT(*) as c FROM push_subscriptions WHERE is_active = 1 AND promo_opt_out = 1"
        ),
        dbGet<{ totalCampaigns: number; totalDelivered: number; totalFailed: number }>(
          `SELECT
             COUNT(*) AS totalCampaigns,
             COALESCE(SUM(delivered_count), 0) AS totalDelivered,
             COALESCE(SUM(failed_count), 0) AS totalFailed
           FROM push_campaigns WHERE status = 'SENT'`
        ),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM push_campaigns WHERE status = 'SCHEDULED'"),
        dbAll("SELECT * FROM push_campaigns ORDER BY created_at DESC LIMIT 40"),
        dbGet<{ c: number }>("SELECT COUNT(*) as c FROM install_events"),
      ]);

      const totalSubscribers = Number(totalSubscribersRow?.c ?? 0);
      const optedOutCount = Number(optedOutRow?.c ?? 0);

      res.json({
        config,
        publicKey: vapid.publicKey,
        stats: {
          totalSubscribers,
          eligiblePromoSubscribers: Math.max(0, totalSubscribers - optedOutCount),
          optedOutCount,
          totalCampaigns: Number(aggRow?.totalCampaigns ?? 0),
          totalDelivered: Number(aggRow?.totalDelivered ?? 0),
          totalFailed: Number(aggRow?.totalFailed ?? 0),
          scheduledCount: Number(scheduledRow?.c ?? 0),
          pwaInstallCount: Number(pwaInstallRow?.c ?? 0),
        },
        campaigns,
      });
    })
  );

  app.put(
    "/api/admin/push/config",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const current = await getPushGlobalConfig();
      const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : current.enabled;
      const autoPromoEnabled =
        req.body?.autoPromoEnabled !== undefined
          ? Boolean(req.body.autoPromoEnabled)
          : current.autoPromoEnabled;
      const freq = Math.max(
        1,
        Math.min(
          10080,
          Number(req.body?.autoPromoFrequencyMinutes ?? current.autoPromoFrequencyMinutes) || 120
        )
      );
      const next: PushGlobalConfig = {
        ...current,
        enabled,
        autoPromoEnabled,
        autoPromoFrequencyMinutes: freq,
      };
      await savePushGlobalConfig(next);
      await logAdminAudit(admin, "PUSH_CONFIG_UPDATED", "push_config", "global", {
        enabled,
        autoPromoEnabled,
        autoPromoFrequencyMinutes: freq,
      });
      res.json({ ok: true, config: next });
    })
  );

  app.post(
    "/api/admin/push/send",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const title = String(req.body?.title ?? "").trim();
      const message = String(req.body?.message ?? "").trim();
      const productId = String(req.body?.productId ?? "").trim() || null;
      const isPromotional = req.body?.isPromotional !== false;
      const scheduledFor = req.body?.scheduledFor ? Number(req.body.scheduledFor) : null;

      if (!title || !message) {
        res.status(400).json({ error: "Notification title and message are required." });
        return;
      }

      const cfg = await getPushGlobalConfig();
      if (!cfg.enabled) {
        res
          .status(409)
          .json({ error: "Global push notifications are disabled. Enable them first." });
        return;
      }

      const now = Date.now();
      if (scheduledFor && scheduledFor > now + 5000) {
        const id = crypto.randomUUID();
        await dbRun(
          `INSERT INTO push_campaigns (
            id, title, message, product_id, trigger_type, is_promotional, status, scheduled_for, sent_at,
            target_count, delivered_count, failed_count, created_at
          ) VALUES (?, ?, ?, ?, 'SCHEDULED', ?, 'SCHEDULED', ?, NULL, 0, 0, 0, ?)`,
          [id, title, message, productId, isPromotional ? 1 : 0, scheduledFor, now]
        );

        await logAdminAudit(admin, "PUSH_SCHEDULED", "push_campaign", id, {
          title,
          scheduledFor,
          productId,
        });
        res.json({ ok: true, scheduled: true, campaignId: id });
        return;
      }

      try {
        const outcome = await dispatchPushCampaign({
          title,
          message,
          productId,
          triggerType: "MANUAL",
          isPromotional,
        });
        await logAdminAudit(admin, "PUSH_SENT", "push_campaign", outcome.campaignId, {
          title,
          productId,
          targetCount: outcome.targetCount,
          deliveredCount: outcome.deliveredCount,
        });
        res.json({ ok: true, scheduled: false, ...outcome });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
    })
  );

  app.delete(
    "/api/admin/push/campaigns/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const campaignId = String(req.params.id);
      await dbRun(
        "UPDATE push_campaigns SET status = 'CANCELLED' WHERE id = ? AND status = 'SCHEDULED'",
        [campaignId]
      );
      await logAdminAudit(admin, "PUSH_CAMPAIGN_CANCELLED", "push_campaign", campaignId, {});
      res.json({ ok: true });
    })
  );

  // ==================== ADMIN LIMITED-TIME OFFERS MANAGEMENT ====================
  app.get(
    "/api/admin/offers",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      await expireDueOffers(Date.now());
      const rows = await dbAll(
        `SELECT o.*, p.name AS product_name, p.thumbnail_url AS product_thumbnail_url, p.is_in_stock AS product_is_in_stock,
           (SELECT COUNT(*) FROM key_inventory k WHERE k.product_id = p.id AND k.status = 'AVAILABLE') AS available_key_count
         FROM offers o
         LEFT JOIN products p ON p.id = o.product_id
         ORDER BY o.updated_at DESC`
      );
      res.json({ serverNow: Date.now(), offers: rows.map(serializeOfferRow) });
    })
  );

  app.post(
    "/api/admin/offers",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const body = req.body ?? {};
      const id = String(body.id ?? "").trim() || `offer_${crypto.randomUUID().slice(0, 8)}`;
      const title = String(body.title ?? "SPECIAL LIMITED-TIME OFFER").trim();
      const productId = String(body.productId ?? "").trim();
      const planDays = Number(body.planDays ?? 30);
      const offerPricePaise = Math.round(Number(body.offerPricePaise ?? 0));
      const originalPricePaise = Math.round(Number(body.originalPricePaise ?? 0));
      const durationMinutes = Math.max(1, Number(body.durationMinutes ?? 60));
      const now = Date.now();
      const startsAt = body.startsAt ? Number(body.startsAt) : now;
      const expiresAt = body.expiresAt
        ? Number(body.expiresAt)
        : startsAt + durationMinutes * 60 * 1000;
      const isPublished = body.isPublished ? 1 : 0;
      const autoNotifyEnabled = body.autoNotifyEnabled !== false ? 1 : 0;
      const notifyFrequencyMinutes = Math.max(1, Number(body.notifyFrequencyMinutes ?? 120));

      if (!title || !productId) {
        res.status(400).json({ error: "Offer title and product selection are required." });
        return;
      }

      const product = await dbGet<{ id: string; name: string }>(
        "SELECT id, name FROM products WHERE id = ?",
        [productId]
      );
      if (!product) {
        res.status(404).json({ error: "Selected product not found." });
        return;
      }

      if (
        !Number.isInteger(offerPricePaise) ||
        !Number.isInteger(originalPricePaise) ||
        offerPricePaise < 100 ||
        offerPricePaise >= originalPricePaise
      ) {
        res.status(400).json({
          error: "Offer price must be at least ₹1 and strictly lower than the original price.",
        });
        return;
      }

      if (expiresAt <= startsAt) {
        res.status(400).json({ error: "Expiry date/time must be after start date/time." });
        return;
      }

      if (isPublished && expiresAt <= now) {
        res.status(400).json({
          error: "Cannot publish an offer whose expiry time is already in the past.",
        });
        return;
      }

      const status = expiresAt <= now ? "EXPIRED" : isPublished ? "ACTIVE" : "UNPUBLISHED";

      const existing = await dbGet("SELECT id FROM offers WHERE id = ?", [id]);
      if (existing) {
        await dbRun(
          `UPDATE offers SET
            title = ?, product_id = ?, plan_days = ?, offer_price_paise = ?, original_price_paise = ?,
            duration_minutes = ?, starts_at = ?, expires_at = ?, is_published = ?, auto_notify_enabled = ?,
            notify_frequency_minutes = ?, status = ?, updated_at = ?
           WHERE id = ?`,
          [
            title,
            productId,
            planDays,
            offerPricePaise,
            originalPricePaise,
            durationMinutes,
            startsAt,
            expiresAt,
            isPublished,
            autoNotifyEnabled,
            notifyFrequencyMinutes,
            status,
            now,
            id,
          ]
        );
      } else {
        await dbRun(
          `INSERT INTO offers (
            id, title, product_id, plan_days, offer_price_paise, original_price_paise,
            duration_minutes, starts_at, expires_at, is_published, auto_notify_enabled,
            notify_frequency_minutes, last_notified_at, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
          [
            id,
            title,
            productId,
            planDays,
            offerPricePaise,
            originalPricePaise,
            durationMinutes,
            startsAt,
            expiresAt,
            isPublished,
            autoNotifyEnabled,
            notifyFrequencyMinutes,
            status,
            now,
            now,
          ]
        );
      }

      if (isPublished && status === "ACTIVE") {
        await dbRun(
          "UPDATE offers SET is_published = 0, status = 'UNPUBLISHED', updated_at = ? WHERE id != ? AND is_published = 1",
          [now, id]
        );
      }

      await logAdminAudit(admin, existing ? "OFFER_UPDATED" : "OFFER_CREATED", "offer", id, {
        title,
        productId,
        offerPricePaise,
        isPublished: Boolean(isPublished),
      });

      res.json({ ok: true, id, status });
    })
  );

  app.patch(
    "/api/admin/offers/:id/publish",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const offerId = String(req.params.id ?? "").trim();
      const isPublished = req.body?.isPublished ? 1 : 0;
      const now = Date.now();
      await expireDueOffers(now);

      const existing = await dbGet("SELECT * FROM offers WHERE id = ?", [offerId]);
      if (!existing) {
        res.status(404).json({ error: "Offer not found." });
        return;
      }

      if (isPublished && Number(existing.expires_at) <= now) {
        res.status(409).json({
          error:
            "Expired offers never restart automatically. Edit the offer with a new expiry time to publish.",
        });
        return;
      }

      const nextStatus =
        Number(existing.expires_at) <= now ? "EXPIRED" : isPublished ? "ACTIVE" : "UNPUBLISHED";
      await dbTransaction(async (tx) => {
        if (isPublished) {
          await dbRun(
            "UPDATE offers SET is_published = 0, status = 'UNPUBLISHED', updated_at = ? WHERE id != ? AND is_published = 1",
            [now, offerId],
            tx
          );
        }
        await dbRun(
          "UPDATE offers SET is_published = ?, status = ?, updated_at = ? WHERE id = ?",
          [isPublished, nextStatus, now, offerId],
          tx
        );
      });

      await logAdminAudit(
        admin,
        isPublished ? "OFFER_PUBLISHED" : "OFFER_UNPUBLISHED",
        "offer",
        offerId,
        {}
      );
      res.json({ ok: true, isPublished: Boolean(isPublished), status: nextStatus });
    })
  );

  app.delete(
    "/api/admin/offers/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const offerId = String(req.params.id);
      await dbRun("DELETE FROM offers WHERE id = ?", [offerId]);
      await logAdminAudit(admin, "OFFER_DELETED", "offer", offerId, {});
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/admin/keys/batch",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const productId = String(req.body?.productId ?? "").trim();
      const planDays = Number(req.body?.planDays ?? 0);
      const batchName =
        String(req.body?.batchName ?? "").trim() || `Batch_${new Date().toISOString().slice(0, 10)}`;
      const keys = Array.isArray(req.body?.keys)
        ? req.body.keys.map((k: unknown) => String(k ?? ""))
        : [];

      if (!productId || keys.length === 0) {
        res.status(400).json({ error: "productId and non-empty keys list required." });
        return;
      }

      try {
        const result = await addKeyBatchAtomic({ productId, planDays, batchName, keys });
        await logAdminAudit(admin, "KEYS_BATCH_UPLOADED", "key_inventory", productId, {
          planDays,
          batchName,
          addedTotal: result.addedTotal,
          skippedDuplicates: result.skippedDuplicates,
        });
        res.json(result);
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
    })
  );

  app.delete(
    "/api/admin/keys/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const keyId = String(req.params.id);
      const keyRow = await dbGet(
        "SELECT id, product_id, status, key_value FROM key_inventory WHERE id = ?",
        [keyId]
      );

      if (!keyRow) {
        res.status(404).json({ error: "Key not found." });
        return;
      }
      if (keyRow.status !== "AVAILABLE") {
        res.status(409).json({
          error: "Assigned or used keys cannot be deleted to preserve audit integrity.",
        });
        return;
      }

      await dbRun("DELETE FROM key_inventory WHERE id = ? AND status = 'AVAILABLE'", [keyId]);
      await logAdminAudit(admin, "AVAILABLE_KEY_DELETED", "key_inventory", keyId, {
        productId: keyRow.product_id,
      });
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/admin/products",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const productId = String(body.id ?? "").trim() || `prod_${crypto.randomUUID().slice(0, 8)}`;
      const name = String(body.name ?? "").trim();
      const shortDescription = String(body.shortDescription ?? "").trim();
      const description = String(body.description ?? "").trim();
      const plansInput = Array.isArray(body.plans) ? (body.plans as ProductPlan[]) : null;
      const fallbackPrice = Number(body.pricePaise ?? plansInput?.[0]?.pricePaise ?? 0);
      const plans =
        plansInput && plansInput.length > 0
          ? plansInput.map((pl) => ({
              days: Number(pl.days),
              label: String(pl.label || `${pl.days} Days`),
              pricePaise: Number(pl.pricePaise),
            }))
          : parsePlans("[]", fallbackPrice);

      const pricePaise = plans[0]?.pricePaise ?? fallbackPrice;
      const fileSize = String(body.fileSize ?? "18.0 MB").trim();
      const categoryId = String(body.categoryId ?? "").trim();
      const categoryName = String(body.categoryName ?? "").trim();
      const thumbnailUrlRaw = String(body.thumbnailUrl ?? "").trim();
      const mediafireUrlRaw = String(body.mediafireUrl ?? "").trim();
      const sortOrder = Number(body.sortOrder ?? 10);

      if (!name || !categoryId || !Number.isInteger(pricePaise) || pricePaise < 100) {
        res.status(400).json({ error: "Valid name, category, and pricing (>= ₹1) required." });
        return;
      }

      let safeThumb = "/assets/aistudio/drip-client_af2f9c8f.webp";
      if (thumbnailUrlRaw) {
        try {
          safeThumb = validateSafeAssetUrl(thumbnailUrlRaw);
        } catch (err) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
      }

      let safeMediafire: string | null = null;
      if (mediafireUrlRaw) {
        try {
          safeMediafire = validateMediafireUrl(mediafireUrlRaw);
        } catch (err) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
      }

      const now = Date.now();
      const existing = await dbGet("SELECT id FROM products WHERE id = ?", [productId]);
      const isInStock = body.isInStock !== false ? 1 : 0;

      if (existing) {
        await dbRun(
          `UPDATE products SET
            name = ?, short_description = ?, description = ?, thumbnail_url = ?,
            price_paise = ?, plans_json = ?, sort_order = ?, file_size = ?, category_id = ?, category_name = ?,
            is_active = ?, is_in_stock = ?, is_premium = ?, is_top_pick = ?, is_featured = ?, updated_at = ?
           WHERE id = ?`,
          [
            name,
            shortDescription || description.slice(0, 90),
            description || shortDescription,
            safeThumb,
            pricePaise,
            JSON.stringify(plans),
            sortOrder,
            fileSize,
            categoryId,
            categoryName,
            body.isActive !== false ? 1 : 0,
            isInStock,
            body.isPremium ? 1 : 0,
            body.isTopPick ? 1 : 0,
            body.isFeatured ? 1 : 0,
            now,
            productId,
          ]
        );
      } else {
        await dbRun(
          `INSERT INTO products (
            id, name, short_description, description, thumbnail_url, price_paise, plans_json, sort_order, file_size,
            category_id, category_name, is_active, is_in_stock, is_premium, is_top_pick, is_featured,
            sales_count, download_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
          [
            productId,
            name,
            shortDescription || description.slice(0, 90),
            description || shortDescription,
            safeThumb,
            pricePaise,
            JSON.stringify(plans),
            sortOrder,
            fileSize,
            categoryId,
            categoryName,
            body.isActive !== false ? 1 : 0,
            isInStock,
            body.isPremium ? 1 : 0,
            body.isTopPick ? 1 : 0,
            body.isFeatured ? 1 : 0,
            now,
            now,
          ]
        );
      }

      if (safeMediafire) {
        await dbRun(
          `INSERT INTO download_links (product_id, current_url, version, sync_existing_buyers, replace_old_file, replaced_history_json, updated_at)
           VALUES (?, ?, 1, 1, 0, '[]', ?)
           ON CONFLICT(product_id) DO UPDATE SET current_url = excluded.current_url, version = version + 1, updated_at = excluded.updated_at`,
          [productId, safeMediafire, now]
        );
      }

      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      await logAdminAudit(
        admin,
        existing ? "PRODUCT_UPDATED" : "PRODUCT_CREATED",
        "product",
        productId,
        { name }
      );
      res.json({ ok: true, productId });
    })
  );

  app.patch(
    "/api/admin/products/:id/stock",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const productId = String(req.params.id ?? "").trim();
      const isInStock = req.body?.isInStock ? 1 : 0;
      const existing = await dbGet<{ id: string; name: string }>(
        "SELECT id, name FROM products WHERE id = ?",
        [productId]
      );
      if (!existing) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      await dbRun("UPDATE products SET is_in_stock = ?, updated_at = ? WHERE id = ?", [
        isInStock,
        Date.now(),
        productId,
      ]);
      await logAdminAudit(admin, "STOCK_TOGGLED", "product", productId, {
        productName: existing.name,
        isInStock: Boolean(isInStock),
      });
      res.json({ ok: true, productId, isInStock: Boolean(isInStock) });
    })
  );

  app.delete(
    "/api/admin/products/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const productId = String(req.params.id);
      await dbRun("DELETE FROM products WHERE id = ?", [productId]);
      await logAdminAudit(admin, "PRODUCT_DELETED", "product", productId, {});
      res.json({ ok: true });
    })
  );

  app.get(
    "/api/admin/mediafire/:productId",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const row = await dbGet("SELECT * FROM download_links WHERE product_id = ?", [
        String(req.params.productId),
      ]);
      if (!row) {
        res.json({
          currentUrl: "",
          version: 0,
          freeDownloadEnabled: true,
          syncExistingBuyers: true,
          replaceOldFile: false,
          replacedHistory: [],
          updatedAt: null,
        });
        return;
      }
      res.json({
        currentUrl: String(row.current_url),
        version: Number(row.version),
        freeDownloadEnabled:
          row.free_download_enabled === undefined ? true : Boolean(row.free_download_enabled),
        syncExistingBuyers: Boolean(row.sync_existing_buyers),
        replaceOldFile: Boolean(row.replace_old_file),
        replacedHistory: JSON.parse(String(row.replaced_history_json || "[]")),
        updatedAt: row.updated_at ? Number(row.updated_at) : null,
      });
    })
  );

  app.put(
    "/api/admin/mediafire/:productId",
    requireAdmin,
    asyncHandler(async (req, res) => {
      let validatedUrl: string;
      try {
        validatedUrl = validateMediafireUrl(String(req.body?.mediafireUrl ?? ""));
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }

      const replaceOldFile = Boolean(req.body?.replaceOldFile);
      const syncExistingBuyers = req.body?.syncExistingBuyers !== false;
      const freeDownloadEnabled = req.body?.freeDownloadEnabled !== false;
      const now = Date.now();
      const productId = String(req.params.productId);

      const existing = await dbGet("SELECT * FROM download_links WHERE product_id = ?", [
        productId,
      ]);

      const prevHistory: Array<{ url: string; replacedAt: number; replacedOldFile: boolean }> =
        existing ? JSON.parse(String(existing.replaced_history_json || "[]")) : [];

      if (existing && String(existing.current_url) !== validatedUrl) {
        prevHistory.unshift({
          url: String(existing.current_url),
          replacedAt: now,
          replacedOldFile: replaceOldFile,
        });
      }

      await dbRun(
        `INSERT INTO download_links (
          product_id, current_url, free_download_enabled, version, sync_existing_buyers, replace_old_file, replaced_history_json, updated_at
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?)
        ON CONFLICT(product_id) DO UPDATE SET
          current_url = excluded.current_url,
          free_download_enabled = excluded.free_download_enabled,
          version = version + 1,
          sync_existing_buyers = excluded.sync_existing_buyers,
          replace_old_file = excluded.replace_old_file,
          replaced_history_json = excluded.replaced_history_json,
          updated_at = excluded.updated_at`,
        [
          productId,
          validatedUrl,
          freeDownloadEnabled ? 1 : 0,
          syncExistingBuyers ? 1 : 0,
          replaceOldFile ? 1 : 0,
          JSON.stringify(prevHistory.slice(0, 15)),
          now,
        ]
      );

      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      await logAdminAudit(admin, "MEDIAFIRE_LINK_UPDATED", "mediafire", productId, {
        freeDownloadEnabled,
        syncExistingBuyers,
        replaceOldFile,
      });
      res.json({ ok: true, currentUrl: validatedUrl, freeDownloadEnabled, updatedAt: now });
    })
  );

  app.post(
    "/api/admin/categories",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const id = String(req.body?.id ?? "").trim() || `cat_${crypto.randomUUID().slice(0, 8)}`;
      const name = String(req.body?.name ?? "").trim();
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      if (!name) {
        res.status(400).json({ error: "Category name required." });
        return;
      }
      await dbRun(
        `INSERT INTO categories (id, name, sort_order, is_active, updated_at)
         VALUES (?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort_order = excluded.sort_order, updated_at = excluded.updated_at`,
        [id, name, sortOrder, Date.now()]
      );
      await logAdminAudit(admin, "CATEGORY_SAVED", "category", id, { name });
      res.json({ ok: true, id });
    })
  );

  app.delete(
    "/api/admin/categories/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const catId = String(req.params.id);
      await dbRun("DELETE FROM categories WHERE id = ?", [catId]);
      await logAdminAudit(admin, "CATEGORY_DELETED", "category", catId, {});
      res.json({ ok: true });
    })
  );

  app.put(
    "/api/admin/customization",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = (req as express.Request & { user: AuthTokenPayload }).user;
      const now = Date.now();
      if (req.body?.banners) {
        await dbRun(
          "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('banners', ?, ?)",
          [JSON.stringify(req.body.banners), now]
        );
      }
      if (req.body?.promoConfig) {
        await dbRun(
          "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('promo_config', ?, ?)",
          [JSON.stringify(req.body.promoConfig), now]
        );
      }
      await logAdminAudit(
        admin,
        "STOREFRONT_CUSTOMIZATION_UPDATED",
        "customization",
        "banners_promo",
        {}
      );
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/admin/upload-image",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const dataUrl = String(req.body?.dataUrl ?? "");
      const label = String(req.body?.label ?? "Uploaded Asset").trim();
      const slot = String(req.body?.slot ?? "thumbnail").trim();

      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: "Provide a valid PNG, JPG, or WEBP image." });
        return;
      }

      const mimeType = `image/${match[1] === "jpg" ? "jpeg" : match[1]}`;
      const assetId = `${slot.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "asset"}_${Date.now()}_${crypto
        .randomBytes(4)
        .toString("hex")}`;
      const now = Date.now();
      const url = `/api/assets/${assetId}`;

      await dbTransaction(async (tx) => {
        await dbRun(
          "INSERT INTO uploaded_assets (id, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?)",
          [assetId, mimeType, match[2], now],
          tx
        );
        await dbRun(
          "INSERT INTO product_images (id, label, slot, url, created_at) VALUES (?, ?, ?, ?, ?)",
          [crypto.randomUUID(), label, slot, url, now],
          tx
        );
      });

      res.json({ url });
    })
  );

  app.post(
    "/api/admin/test/simulate-duplicate-payment",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const paymentId = String(req.body?.razorpayPaymentId ?? "").trim();
      if (!paymentId) {
        res.status(400).json({ error: "razorpayPaymentId is required." });
        return;
      }
      const order = await dbGet("SELECT * FROM orders WHERE razorpay_payment_id = ?", [paymentId]);
      if (!order) {
        res.status(404).json({ error: "No order found for that payment ID." });
        return;
      }

      const result = await fulfillVerifiedOrder({
        orderId: String(order.id),
        razorpayOrderId: String(order.razorpay_order_id),
        razorpayPaymentId: paymentId,
        paymentMethod: "webhook_replay",
        verifiedVia: "WEBHOOK",
      });

      res.json({
        duplicateBlocked: result.alreadyProcessed,
        assignedKeyValue: result.assignedKeyValue,
        message: result.alreadyProcessed
          ? "Duplicate payment blocked: existing key returned without consuming inventory."
          : "Order fulfilled.",
      });
    })
  );

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("API error:", err);
      const message = err instanceof Error ? err.message : "Internal server error";
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  );

  return app;
}

export async function getExpressApp(): Promise<express.Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = createExpressApp().catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}
