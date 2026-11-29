import {
  createClient,
  type Client,
  type InValue,
  type Transaction,
} from "@libsql/client";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const DATA_DIR = path.resolve(process.cwd(), ".data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

if (!process.env.VERCEL) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export type SqlExecutor = Pick<Client, "execute">;

let cachedClient: Client | null = null;
let initPromise: Promise<void> | null = null;

export function isRemoteTursoConfigured(): boolean {
  return Boolean(
    (process.env.TURSO_DATABASE_URL || process.env.LIBSQL_DATABASE_URL || "").trim()
  );
}

export function getDb(): Client {
  if (cachedClient) return cachedClient;

  const remoteUrl = (
    process.env.TURSO_DATABASE_URL ||
    process.env.LIBSQL_DATABASE_URL ||
    ""
  ).trim();
  const authToken = (
    process.env.TURSO_AUTH_TOKEN ||
    process.env.LIBSQL_AUTH_TOKEN ||
    ""
  ).trim();

  if (remoteUrl) {
    cachedClient = createClient({
      url: remoteUrl,
      authToken: authToken || undefined,
    });
    return cachedClient;
  }

  if (process.env.VERCEL) {
    throw new Error(
      "TURSO_DATABASE_URL is not configured. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Environment Variables."
    );
  }

  cachedClient = createClient({
    url: `file:${path.join(DATA_DIR, "store.db")}`,
  });
  return cachedClient;
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = [],
  executor: SqlExecutor = getDb()
): Promise<T[]> {
  const res = await executor.execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = [],
  executor: SqlExecutor = getDb()
): Promise<T | undefined> {
  const res = await executor.execute({ sql, args });
  return res.rows[0] as unknown as T | undefined;
}

export async function dbRun(
  sql: string,
  args: InValue[] = [],
  executor: SqlExecutor = getDb()
): Promise<{ rowsAffected: number }> {
  const res = await executor.execute({ sql, args });
  return { rowsAffected: res.rowsAffected ?? 0 };
}

export async function dbTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const tx = await getDb().transaction("write");
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // Ignore rollback errors if transaction already aborted
    }
    throw err;
  }
}

async function addColumnIfMissing(
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const cols = await dbAll<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await getDb().execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export async function ensureDbInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function initDatabase(): Promise<void> {
  const client = getDb();

  if (!isRemoteTursoConfigured()) {
    await client.execute("PRAGMA journal_mode = WAL");
  }
  await client.execute("PRAGMA foreign_keys = ON");

  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      recovery_code_hash TEXT DEFAULT '',
      recovery_hint TEXT DEFAULT '',
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_suspended INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      price_paise INTEGER NOT NULL,
      plans_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 10,
      file_size TEXT NOT NULL,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_in_stock INTEGER NOT NULL DEFAULT 1,
      is_premium INTEGER NOT NULL DEFAULT 1,
      is_top_pick INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS download_links (
      product_id TEXT PRIMARY KEY,
      current_url TEXT NOT NULL,
      free_download_enabled INTEGER NOT NULL DEFAULT 1,
      version INTEGER NOT NULL DEFAULT 1,
      sync_existing_buyers INTEGER NOT NULL DEFAULT 1,
      replace_old_file INTEGER NOT NULL DEFAULT 0,
      replaced_history_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      slot TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS key_inventory (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 0,
      key_value TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('AVAILABLE', 'ASSIGNED', 'USED')),
      assigned_user_id TEXT,
      assigned_user_email TEXT,
      assigned_order_id TEXT,
      razorpay_payment_id TEXT,
      created_at INTEGER NOT NULL,
      assigned_at INTEGER,
      used_at INTEGER,
      UNIQUE(product_id, key_value)
    );

    CREATE INDEX IF NOT EXISTS idx_key_inventory_alloc
      ON key_inventory (product_id, status, sequence_number);

    CREATE TABLE IF NOT EXISTS key_assignments (
      id TEXT PRIMARY KEY,
      key_id TEXT NOT NULL UNIQUE,
      key_value TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      batch_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 0,
      product_name TEXT NOT NULL,
      product_thumbnail_url TEXT NOT NULL,
      order_id TEXT NOT NULL,
      razorpay_payment_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('ASSIGNED', 'USED')),
      assigned_at INTEGER NOT NULL,
      used_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      product_thumbnail_url TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 30,
      validity_label TEXT NOT NULL DEFAULT '30 Days',
      expires_at INTEGER,
      currency TEXT NOT NULL DEFAULT 'INR',
      razorpay_order_id TEXT NOT NULL UNIQUE,
      razorpay_payment_id TEXT,
      payment_status TEXT NOT NULL CHECK(payment_status IN ('CREATED', 'PAID', 'FAILED')),
      delivery_status TEXT NOT NULL CHECK(delivery_status IN ('AWAITING_PAYMENT', 'DELIVERED', 'PENDING_DELIVERY')),
      assigned_key_id TEXT,
      assigned_key_value TEXT,
      issued_download_url TEXT,
      failure_reason TEXT,
      verified_via TEXT,
      created_at INTEGER NOT NULL,
      paid_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      product_thumbnail_url TEXT NOT NULL DEFAULT '',
      order_id TEXT NOT NULL,
      plan_days INTEGER NOT NULL,
      validity_label TEXT NOT NULL,
      starts_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
      granted_by TEXT NOT NULL DEFAULT 'PURCHASE',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS processed_payments (
      razorpay_payment_id TEXT PRIMARY KEY,
      razorpay_order_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      verified_via TEXT NOT NULL,
      processed_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      razorpay_payment_id TEXT NOT NULL UNIQUE,
      razorpay_order_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 30,
      validity_label TEXT NOT NULL DEFAULT '30 Days',
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL,
      status TEXT NOT NULL,
      verified_via TEXT NOT NULL,
      date_key TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_history (
      order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      product_thumbnail_url TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 30,
      validity_label TEXT NOT NULL DEFAULT '30 Days',
      expires_at INTEGER,
      razorpay_payment_id TEXT NOT NULL,
      assigned_key_value TEXT,
      delivery_status TEXT NOT NULL,
      purchased_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS download_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      download_url TEXT NOT NULL,
      downloaded_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_codes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'phone')),
      target TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      razorpay_payment_id TEXT NOT NULL,
      message TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      resolved_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_downloads (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL DEFAULT 'storefront',
      version TEXT NOT NULL DEFAULT '2.4.0',
      user_agent TEXT DEFAULT '',
      ip_hash TEXT DEFAULT '',
      referer TEXT DEFAULT '',
      date_key TEXT NOT NULL,
      downloaded_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_app_downloads_time
      ON app_downloads (downloaded_at DESC);

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_admin_audit_created
      ON admin_audit_logs (created_at DESC);

    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      product_id TEXT NOT NULL,
      plan_days INTEGER NOT NULL DEFAULT 30,
      offer_price_paise INTEGER NOT NULL,
      original_price_paise INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      starts_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 0,
      auto_notify_enabled INTEGER NOT NULL DEFAULT 1,
      notify_frequency_minutes INTEGER NOT NULL DEFAULT 120,
      last_notified_at INTEGER,
      status TEXT NOT NULL CHECK(status IN ('DRAFT', 'ACTIVE', 'EXPIRED', 'UNPUBLISHED')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_offers_active
      ON offers (is_published, status, expires_at);

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_id TEXT,
      device_type TEXT NOT NULL DEFAULT 'desktop',
      promo_opt_out INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_push_subs_active
      ON push_subscriptions (is_active, promo_opt_out);

    CREATE TABLE IF NOT EXISTS push_campaigns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      product_id TEXT,
      trigger_type TEXT NOT NULL CHECK(trigger_type IN ('MANUAL', 'SCHEDULED', 'AUTO_PROMO')),
      is_promotional INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK(status IN ('SCHEDULED', 'SENT', 'CANCELLED')),
      scheduled_for INTEGER,
      sent_at INTEGER,
      target_count INTEGER NOT NULL DEFAULT 0,
      delivered_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS install_events (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      source TEXT NOT NULL,
      user_agent TEXT DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);

  // Non-destructive column migrations for existing databases
  await addColumnIfMissing("users", "avatar_url", "TEXT DEFAULT ''");
  await addColumnIfMissing("users", "email_verified", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("users", "phone_verified", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("users", "recovery_code_hash", "TEXT DEFAULT ''");
  await addColumnIfMissing("users", "recovery_hint", "TEXT DEFAULT ''");
  await addColumnIfMissing("users", "is_admin", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("users", "is_suspended", "INTEGER NOT NULL DEFAULT 0");

  await addColumnIfMissing("products", "plans_json", "TEXT NOT NULL DEFAULT '[]'");
  await addColumnIfMissing("products", "sort_order", "INTEGER NOT NULL DEFAULT 10");
  await addColumnIfMissing("products", "is_in_stock", "INTEGER NOT NULL DEFAULT 1");

  await addColumnIfMissing("key_inventory", "plan_days", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("key_assignments", "plan_days", "INTEGER NOT NULL DEFAULT 0");
  await client.execute(
    "CREATE INDEX IF NOT EXISTS idx_key_inventory_plan ON key_inventory (product_id, plan_days, status, sequence_number)"
  );

  await addColumnIfMissing("orders", "plan_days", "INTEGER NOT NULL DEFAULT 30");
  await addColumnIfMissing("orders", "validity_label", "TEXT NOT NULL DEFAULT '30 Days'");
  await addColumnIfMissing("orders", "expires_at", "INTEGER");

  await addColumnIfMissing("payments", "plan_days", "INTEGER NOT NULL DEFAULT 30");
  await addColumnIfMissing("payments", "validity_label", "TEXT NOT NULL DEFAULT '30 Days'");

  await addColumnIfMissing("purchase_history", "plan_days", "INTEGER NOT NULL DEFAULT 30");
  await addColumnIfMissing("purchase_history", "validity_label", "TEXT NOT NULL DEFAULT '30 Days'");
  await addColumnIfMissing("purchase_history", "expires_at", "INTEGER");

  await addColumnIfMissing("download_links", "free_download_enabled", "INTEGER NOT NULL DEFAULT 1");

  await seedOrMigrate100KSoonCatalog();
  await applyCatalogV2StockAndThumbnails();
  await applyCatalogV3Summaries();
  await ensureApkReleaseConfig();
  await ensurePushAndOfferDefaults();
}

async function seedOrMigrate100KSoonCatalog(): Promise<void> {
  const hasDripClient = await dbGet("SELECT id FROM products WHERE id = 'prod_drip_client'");
  if (hasDripClient) {
    return;
  }

  const now = Date.now();
  const orderRow = await dbGet<{ c: number }>("SELECT COUNT(*) as c FROM orders");
  const orderCount = Number(orderRow?.c ?? 0);

  if (orderCount === 0) {
    await getDb().executeMultiple(`
      DELETE FROM key_inventory;
      DELETE FROM download_links;
      DELETE FROM products;
      DELETE FROM categories;
      DELETE FROM product_images;
    `);
  }

  const categories = [
    ["cat_flagship", "Featured Suite", 1],
    ["cat_tactical", "Tactical Modules", 2],
    ["cat_mobility", "Performance & Mobility", 3],
  ] as const;

  for (const [id, name, order] of categories) {
    await dbRun(
      "INSERT OR REPLACE INTO categories (id, name, sort_order, is_active, updated_at) VALUES (?, ?, ?, 1, ?)",
      [id, name, order, now]
    );
  }

  const heroBanner = "/src/assets/images/hero_drip_client_1795884888999.jpg";
  const armoryBanner = "/src/assets/images/banner_100ksoon_armory_1795884889302.jpg";
  const iconDrip = "/assets/aistudio/drip-client_af2f9c8f.webp";
  const iconDragnov = "/assets/aistudio/DRAGONOV_1d930161.png";
  const iconH4x = "/src/assets/images/icon_h4x_cheat_1795925654926.jpg";
  const iconShadow = "/src/assets/images/icon_shadow_mod_1795925655045.jpg";
  const iconMagic = "/assets/aistudio/MAGIC_f208c532.jpg";
  const iconWall = "/src/assets/images/icon_wall_hack_1795925655998.jpg";
  const iconSpeed = "/src/assets/images/icon_speed_hacks_1795925655369.jpg";

  const imagesToSeed: Array<[string, string, string, string]> = [
    ["img_100k_hero", "DRIP CLIENT Hero Banner", "banner", heroBanner],
    ["img_100k_armory", "100KSOON Armory Vault", "banner", armoryBanner],
    ["img_100k_drip", "DRIP CLIENT Emblem", "thumbnail", iconDrip],
    ["img_100k_dragnov", "DragNov Emblem", "thumbnail", iconDragnov],
    ["img_100k_h4x", "H4X Cheat Emblem", "thumbnail", iconH4x],
    ["img_100k_shadow", "Shadow Mod Emblem", "thumbnail", iconShadow],
    ["img_100k_magic", "Magic Bullet Emblem", "thumbnail", iconMagic],
    ["img_100k_wall", "Wall Hack Emblem", "thumbnail", iconWall],
    ["img_100k_speed", "Speed Hacks Emblem", "thumbnail", iconSpeed],
  ];

  for (const [id, label, slot, url] of imagesToSeed) {
    await dbRun(
      "INSERT OR REPLACE INTO product_images (id, label, slot, url, created_at) VALUES (?, ?, ?, ?, ?)",
      [id, label, slot, url, now]
    );
  }

  const dripPlans = [
    { days: 7, label: "7 Days", pricePaise: 29900 },
    { days: 12, label: "12 Days", pricePaise: 49900 },
    { days: 30, label: "30 Days", pricePaise: 69900 },
  ];

  const standardPlans = [
    { days: 7, label: "7 Days", pricePaise: 18900 },
    { days: 12, label: "12 Days", pricePaise: 29900 },
    { days: 30, label: "30 Days", pricePaise: 49900 },
  ];

  const catalog = [
    {
      id: "prod_drip_client",
      sortOrder: 1,
      name: "DRIP CLIENT",
      shortDesc:
        "Flagship competitive suite with verified digital access, priority updates & multi-tier validity.",
      desc: "DRIP CLIENT is the flagship release from 100KSOON. Designed as a premier digital catalog package featuring instant sequential license delivery, dedicated MediaFire release channel, and flexible 7, 12, or 30-day access tiers.",
      thumb: iconDrip,
      plans: dripPlans,
      fileSize: "42.0 MB",
      catId: "cat_flagship",
      catName: "Featured Suite",
      isInStock: 1,
      isPremium: 1,
      isTopPick: 1,
      isFeatured: 1,
      salesCount: 142,
      downloadCount: 196,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_drip_client_pkg/DRIP_CLIENT_100KSOON.zip/file",
      keyPrefix: "100K-DRIP",
    },
    {
      id: "prod_dragnov",
      sortOrder: 2,
      name: "DragNov",
      shortDesc: "Precision catalog edition with scoped loadout profiles and instant key delivery.",
      desc: "DragNov digital resource listing by 100KSOON. Includes full MediaFire archive delivery, sequential license key verification, and instant account subscription tracking.",
      thumb: iconDragnov,
      plans: standardPlans,
      fileSize: "18.5 MB",
      catId: "cat_tactical",
      catName: "Tactical Modules",
      isInStock: 1,
      isPremium: 1,
      isTopPick: 1,
      isFeatured: 0,
      salesCount: 84,
      downloadCount: 109,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_dragnov_pkg/DragNov_100KSOON.zip/file",
      keyPrefix: "100K-DRGN",
    },
    {
      id: "prod_h4x_cheat",
      sortOrder: 3,
      name: "H4X Cheat",
      shortDesc: "Standard catalog edition with automated license delivery and subscription validity.",
      desc: "H4X Cheat digital catalog package from 100KSOON. Verified Razorpay checkout assigns a sequential license key and tracks your 7, 12, or 30-day validity directly in your profile.",
      thumb: iconH4x,
      plans: standardPlans,
      fileSize: "21.0 MB",
      catId: "cat_tactical",
      catName: "Tactical Modules",
      isInStock: 1,
      isPremium: 1,
      isTopPick: 1,
      isFeatured: 0,
      salesCount: 71,
      downloadCount: 92,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_h4x_pkg/H4X_Package_100KSOON.zip/file",
      keyPrefix: "100K-H4XC",
    },
    {
      id: "prod_shadow_mod",
      sortOrder: 4,
      name: "Shadow Mod",
      shortDesc: "Stealth-themed digital vault package with instant key activation & receipt.",
      desc: "Shadow Mod catalog release by 100KSOON featuring automated Razorpay order confirmation, sequential license issuance, and live MediaFire mirror management.",
      thumb: iconShadow,
      plans: standardPlans,
      fileSize: "24.2 MB",
      catId: "cat_tactical",
      catName: "Tactical Modules",
      isInStock: 0,
      isPremium: 1,
      isTopPick: 0,
      isFeatured: 0,
      salesCount: 65,
      downloadCount: 81,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_shadow_mod_pkg/Shadow_Mod_100KSOON.zip/file",
      keyPrefix: "100K-SHDW",
    },
    {
      id: "prod_magic_bullet",
      sortOrder: 5,
      name: "Magic Bullet",
      shortDesc: "High-demand digital listing with multi-tier validity and instant key access.",
      desc: "Magic Bullet digital store release by 100KSOON. Includes automated subscription expiry tracking, MediaFire archive delivery, and full Razorpay receipt history.",
      thumb: iconMagic,
      plans: standardPlans,
      fileSize: "19.8 MB",
      catId: "cat_tactical",
      catName: "Tactical Modules",
      isInStock: 0,
      isPremium: 1,
      isTopPick: 0,
      isFeatured: 0,
      salesCount: 59,
      downloadCount: 76,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_magic_bullet_pkg/Magic_Bullet_100KSOON.zip/file",
      keyPrefix: "100K-MGBL",
    },
    {
      id: "prod_wall_hack",
      sortOrder: 6,
      name: "Wall Hack",
      shortDesc: "Catalog edition with verified license inventory and MediaFire mirror support.",
      desc: "Wall Hack catalog product listing by 100KSOON. Protected by server-side Razorpay signature verification and atomic sequential key allocation.",
      thumb: iconWall,
      plans: standardPlans,
      fileSize: "16.4 MB",
      catId: "cat_mobility",
      catName: "Performance & Mobility",
      isInStock: 0,
      isPremium: 0,
      isTopPick: 0,
      isFeatured: 0,
      salesCount: 48,
      downloadCount: 63,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_wall_hack_pkg/Wall_Hack_100KSOON.zip/file",
      keyPrefix: "100K-WLHK",
    },
    {
      id: "prod_speed_hacks",
      sortOrder: 7,
      name: "Speed Hacks",
      shortDesc: "Kinetic catalog package with flexible 7, 12, and 30-day access options.",
      desc: "Speed Hacks catalog release by 100KSOON. Delivers an instant activation key, verifiable order receipt, and live download access inside your user profile.",
      thumb: iconSpeed,
      plans: standardPlans,
      fileSize: "15.2 MB",
      catId: "cat_mobility",
      catName: "Performance & Mobility",
      isInStock: 0,
      isPremium: 0,
      isTopPick: 0,
      isFeatured: 0,
      salesCount: 44,
      downloadCount: 57,
      mediafireUrl:
        "https://www.mediafire.com/file/100ksoon_speed_hacks_pkg/Speed_Hacks_100KSOON.zip/file",
      keyPrefix: "100K-SPDH",
    },
  ];

  const counterRow = await dbGet<{ value_json: string }>(
    "SELECT value_json FROM admin_settings WHERE key = 'key_counter'"
  );
  let globalSeq = counterRow ? Number(JSON.parse(counterRow.value_json).nextSequence ?? 1) : 1;

  for (const p of catalog) {
    await dbRun(
      `INSERT OR REPLACE INTO products (
        id, name, short_description, description, thumbnail_url,
        price_paise, plans_json, sort_order, file_size, category_id, category_name,
        is_active, is_in_stock, is_premium, is_top_pick, is_featured,
        sales_count, download_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.name,
        p.shortDesc,
        p.desc,
        p.thumb,
        p.plans[0].pricePaise,
        JSON.stringify(p.plans),
        p.sortOrder,
        p.fileSize,
        p.catId,
        p.catName,
        p.isInStock,
        p.isPremium,
        p.isTopPick,
        p.isFeatured,
        p.salesCount,
        p.downloadCount,
        now - p.sortOrder * 1000 * 60 * 10,
        now,
      ]
    );

    await dbRun(
      `INSERT OR REPLACE INTO download_links (
        product_id, current_url, version, sync_existing_buyers, replace_old_file, replaced_history_json, updated_at
      ) VALUES (?, ?, 1, 1, 0, '[]', ?)`,
      [p.id, p.mediafireUrl, now]
    );

    for (let i = 1; i <= 10; i++) {
      const keyVal = `${p.keyPrefix}-${String(i).padStart(4, "0")}`;
      await dbRun(
        `INSERT OR IGNORE INTO key_inventory (
          id, product_id, key_value, batch_id, sequence_number, status, created_at
        ) VALUES (?, ?, ?, 'Initial_Batch_10', ?, 'AVAILABLE', ?)`,
        [crypto.randomUUID(), p.id, keyVal, globalSeq++, now]
      );
    }
  }

  await dbRun(
    "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
    [
      "banners",
      JSON.stringify({
        heroBannerUrl: heroBanner,
        premiumCollectionBannerUrl: armoryBanner,
        latestUploadsBannerUrl: armoryBanner,
        featuredProductsBannerUrl: heroBanner,
        gamingResourcesBannerUrl: armoryBanner,
        promoBannerUrl: heroBanner,
      }),
      now,
    ]
  );

  await dbRun(
    "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
    [
      "promo_config",
      JSON.stringify({
        heroTitle: "DRIP CLIENT",
        heroSubtitle:
          "Flagship 100KSOON digital edition. Verified Razorpay checkout, instant activation keys, and live subscription tracking.",
        promoBadge: "Featured Release",
        promoMessage: "7 Days ₹299 · 12 Days ₹499 · 30 Days ₹699",
      }),
      now,
    ]
  );

  await dbRun(
    "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
    ["key_counter", JSON.stringify({ nextSequence: globalSeq }), now]
  );
}

async function applyCatalogV2StockAndThumbnails(): Promise<void> {
  const done = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'migration_v2_stock_thumbs'"
  );
  if (done) return;

  const now = Date.now();
  const updates: Array<{ id: string; thumb: string; isInStock: number }> = [
    { id: "prod_drip_client", thumb: "/assets/aistudio/drip-client_af2f9c8f.webp", isInStock: 1 },
    { id: "prod_dragnov", thumb: "/assets/aistudio/DRAGONOV_1d930161.png", isInStock: 1 },
    { id: "prod_h4x_cheat", thumb: "/src/assets/images/icon_h4x_cheat_1795925654926.jpg", isInStock: 1 },
    { id: "prod_shadow_mod", thumb: "/src/assets/images/icon_shadow_mod_1795925655045.jpg", isInStock: 0 },
    { id: "prod_magic_bullet", thumb: "/assets/aistudio/MAGIC_f208c532.jpg", isInStock: 0 },
    { id: "prod_wall_hack", thumb: "/src/assets/images/icon_wall_hack_1795925655998.jpg", isInStock: 0 },
    { id: "prod_speed_hacks", thumb: "/src/assets/images/icon_speed_hacks_1795925655369.jpg", isInStock: 0 },
  ];

  await dbTransaction(async (tx) => {
    for (const u of updates) {
      await dbRun(
        "UPDATE products SET thumbnail_url = ?, is_in_stock = ?, updated_at = ? WHERE id = ?",
        [u.thumb, u.isInStock, now, u.id],
        tx
      );
    }

    await dbRun(
      "DELETE FROM product_images WHERE id IN ('img_100k_drip', 'img_100k_dragnov', 'img_100k_shadow', 'img_100k_kinetic')",
      [],
      tx
    );

    const emblems: Array<[string, string, string]> = [
      ["img_100k_drip", "DRIP CLIENT Emblem", "/assets/aistudio/drip-client_af2f9c8f.webp"],
      ["img_100k_dragnov", "DragNov Emblem", "/assets/aistudio/DRAGONOV_1d930161.png"],
      ["img_100k_h4x", "H4X Cheat Emblem", "/src/assets/images/icon_h4x_cheat_1795925654926.jpg"],
      ["img_100k_shadow", "Shadow Mod Emblem", "/src/assets/images/icon_shadow_mod_1795925655045.jpg"],
      ["img_100k_magic", "Magic Bullet Emblem", "/assets/aistudio/MAGIC_f208c532.jpg"],
      ["img_100k_wall", "Wall Hack Emblem", "/src/assets/images/icon_wall_hack_1795925655998.jpg"],
      ["img_100k_speed", "Speed Hacks Emblem", "/src/assets/images/icon_speed_hacks_1795925655369.jpg"],
    ];

    for (const [id, label, url] of emblems) {
      await dbRun(
        "INSERT OR REPLACE INTO product_images (id, label, slot, url, created_at) VALUES (?, ?, 'thumbnail', ?, ?)",
        [id, label, url, now],
        tx
      );
    }

    await dbRun(
      "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('migration_v2_stock_thumbs', ?, ?)",
      [JSON.stringify({ appliedAt: now }), now],
      tx
    );
  });
}

async function ensureApkReleaseConfig(): Promise<void> {
  const existing = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'apk_release_config'"
  );
  if (existing) return;

  await dbRun(
    "INSERT INTO admin_settings (key, value_json, updated_at) VALUES ('apk_release_config', ?, ?)",
    [
      JSON.stringify({
        version: "2.4.0",
        fileName: "100KSOON_Store_v2.4.0.apk",
        externalApkUrl: "",
        notes: "Official 100KSOON Android storefront package",
      }),
      Date.now(),
    ]
  );
}

async function applyCatalogV3Summaries(): Promise<void> {
  const done = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'migration_v3_summaries'"
  );
  if (done) return;

  const now = Date.now();
  const summaries: Array<{ id: string; shortDesc: string }> = [
    {
      id: "prod_drip_client",
      shortDesc:
        "A Free Fire-focused Android utility with customizable settings and gameplay-related options. Explore its available features and compatibility before downloading.",
    },
    {
      id: "prod_dragnov",
      shortDesc:
        "An Android gaming utility with its own set of customization options and configurable features.",
    },
    {
      id: "prod_h4x_cheat",
      shortDesc:
        "A gaming-related utility listing with product information, compatibility details and available configuration options.",
    },
    {
      id: "prod_shadow_mod",
      shortDesc:
        "An Android customization utility with a dedicated product interface and available settings.",
    },
    {
      id: "prod_magic_bullet",
      shortDesc:
        "A gaming utility listing with product details, supported features and compatibility information.",
    },
    {
      id: "prod_wall_hack",
      shortDesc:
        "A gaming-related utility listing with its own product information and availability details.",
    },
    {
      id: "prod_speed_hacks",
      shortDesc:
        "An Android gaming utility listing with information about supported settings and compatibility.",
    },
  ];

  await dbTransaction(async (tx) => {
    for (const s of summaries) {
      await dbRun(
        "UPDATE products SET short_description = ?, updated_at = ? WHERE id = ?",
        [s.shortDesc, now, s.id],
        tx
      );
    }

    const promoRow = await dbGet<{ value_json: string }>(
      "SELECT value_json FROM admin_settings WHERE key = 'promo_config'",
      [],
      tx
    );
    if (promoRow) {
      try {
        const promo = JSON.parse(promoRow.value_json) as Record<string, unknown>;
        promo.heroSubtitle = summaries[0].shortDesc;
        await dbRun(
          "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('promo_config', ?, ?)",
          [JSON.stringify(promo), now],
          tx
        );
      } catch {
        // Ignore invalid JSON
      }
    }

    await dbRun(
      "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('migration_v3_summaries', ?, ?)",
      [JSON.stringify({ appliedAt: now }), now],
      tx
    );
  });
}

async function ensurePushAndOfferDefaults(): Promise<void> {
  const now = Date.now();
  const hasPushCfg = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'push_global_config'"
  );
  if (!hasPushCfg) {
    await dbRun(
      "INSERT INTO admin_settings (key, value_json, updated_at) VALUES ('push_global_config', ?, ?)",
      [
        JSON.stringify({
          enabled: true,
          autoPromoEnabled: false,
          autoPromoFrequencyMinutes: 120,
          lastAutoPromoAt: 0,
        }),
        now,
      ]
    );
  }

  const offerSeeded = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'migration_v4_offers_seeded'"
  );
  if (!offerSeeded) {
    const durationMinutes = 1440;
    const expiresAt = now + durationMinutes * 60 * 1000;
    await dbRun(
      `INSERT OR IGNORE INTO offers (
        id, title, product_id, plan_days, offer_price_paise, original_price_paise,
        duration_minutes, starts_at, expires_at, is_published, auto_notify_enabled,
        notify_frequency_minutes, last_notified_at, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 120, NULL, 'ACTIVE', ?, ?)`,
      [
        "offer_launch_drip_30d",
        "SPECIAL LIMITED-TIME OFFER",
        "prod_drip_client",
        30,
        49900,
        69900,
        durationMinutes,
        now,
        expiresAt,
        now,
        now,
      ]
    );
    await dbRun(
      "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('migration_v4_offers_seeded', ?, ?)",
      [JSON.stringify({ appliedAt: now }), now]
    );
  }

  const dripMultiplan = await dbGet(
    "SELECT key FROM admin_settings WHERE key = 'migration_v5_drip_multiplan_keys'"
  );
  if (!dripMultiplan) {
    const existingRow = await dbGet<{ c: number }>(
      "SELECT COUNT(*) as c FROM key_inventory WHERE product_id = 'prod_drip_client' AND status = 'AVAILABLE' AND (plan_days = 30 OR plan_days = 0)"
    );
    const existing30 = Number(existingRow?.c ?? 0);

    if (existing30 === 0) {
      const counterRow = await dbGet<{ value_json: string }>(
        "SELECT value_json FROM admin_settings WHERE key = 'key_counter'"
      );
      let nextSeq = counterRow ? Number(JSON.parse(counterRow.value_json).nextSequence ?? 100) : 100;

      for (let i = 1; i <= 5; i++) {
        await dbRun(
          `INSERT OR IGNORE INTO key_inventory (
            id, product_id, plan_days, key_value, batch_id, sequence_number, status, created_at
          ) VALUES (?, 'prod_drip_client', ?, ?, ?, ?, 'AVAILABLE', ?)`,
          [
            crypto.randomUUID(),
            12,
            `100K-DRIP-12D-${String(i).padStart(4, "0")}`,
            "Batch_12D_Initial",
            nextSeq++,
            now,
          ]
        );
        await dbRun(
          `INSERT OR IGNORE INTO key_inventory (
            id, product_id, plan_days, key_value, batch_id, sequence_number, status, created_at
          ) VALUES (?, 'prod_drip_client', ?, ?, ?, ?, 'AVAILABLE', ?)`,
          [
            crypto.randomUUID(),
            30,
            `100K-DRIP-30D-${String(i).padStart(4, "0")}`,
            "Batch_30D_Initial",
            nextSeq++,
            now,
          ]
        );
      }

      await dbRun(
        "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('key_counter', ?, ?)",
        [JSON.stringify({ nextSequence: nextSeq }), now]
      );
    }

    await dbRun(
      "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('migration_v5_drip_multiplan_keys', ?, ?)",
      [JSON.stringify({ appliedAt: now }), now]
    );
  }
}
