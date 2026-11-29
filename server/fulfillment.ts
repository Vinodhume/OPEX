import crypto from "crypto";
import { dbAll, dbGet, dbRun, dbTransaction } from "./db.ts";

export interface FulfillmentResult {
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

export function verifyHmacSha256Hex(
  payload: string | Buffer,
  receivedSig: string,
  secret: string
): boolean {
  if (!receivedSig || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(receivedSig, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Atomic, idempotent order fulfillment transaction (Turso / libSQL write transaction):
 * 1. Prevents duplicate key issuance via processed_payments primary key & order status check
 * 2. Assigns strictly the lowest sequence_number AVAILABLE key (never reuses keys)
 * 3. Creates an active subscription with exact validity window (7, 12, or 30 days)
 * 4. Creates PENDING_DELIVERY order + admin_notifications alert if inventory hits 0
 */
export async function fulfillVerifiedOrder(input: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paymentMethod: string;
  verifiedVia: "SIGNATURE" | "WEBHOOK" | "TEST_GATEWAY";
}): Promise<FulfillmentResult> {
  return dbTransaction(async (tx) => {
    const order = await dbGet(
      "SELECT * FROM orders WHERE id = ?",
      [input.orderId],
      tx
    );

    if (!order) {
      throw new Error("Order not found");
    }

    const processed = await dbGet(
      "SELECT * FROM processed_payments WHERE razorpay_payment_id = ?",
      [input.razorpayPaymentId],
      tx
    );

    if (processed || order.payment_status === "PAID") {
      return {
        alreadyProcessed: true,
        orderId: String(order.id),
        paymentStatus: "PAID",
        deliveryStatus: (order.delivery_status as "DELIVERED" | "PENDING_DELIVERY") ?? "DELIVERED",
        assignedKeyValue: (order.assigned_key_value as string | null) ?? null,
        downloadUrl: (order.issued_download_url as string | null) ?? null,
        productName: String(order.product_name ?? ""),
        productThumbnailUrl: String(order.product_thumbnail_url ?? ""),
        razorpayPaymentId: String(order.razorpay_payment_id ?? input.razorpayPaymentId),
        amountPaise: Number(order.amount_paise ?? 0),
        planDays: Number(order.plan_days ?? 30),
        validityLabel: String(order.validity_label ?? "30 Days"),
        expiresAt: order.expires_at ? Number(order.expires_at) : null,
      };
    }

    if (order.razorpay_order_id !== input.razorpayOrderId) {
      throw new Error("Order ID mismatch during verification");
    }

    const now = Date.now();
    const todayKey = new Date(now).toISOString().slice(0, 10);
    const productId = String(order.product_id);
    const planDays = Number(order.plan_days ?? 30);
    const validityLabel = String(order.validity_label ?? `${planDays} Days`);
    const expiresAt = now + planDays * 24 * 60 * 60 * 1000;

    const linkRow = await dbGet<{ current_url: string }>(
      "SELECT current_url FROM download_links WHERE product_id = ?",
      [productId],
      tx
    );
    const liveDownloadUrl = linkRow?.current_url ?? null;

    await dbRun(
      `INSERT INTO processed_payments (
        razorpay_payment_id, razorpay_order_id, order_id, user_id, verified_via, processed_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.razorpayPaymentId,
        input.razorpayOrderId,
        input.orderId,
        String(order.user_id),
        input.verifiedVia,
        now,
      ],
      tx
    );

    await dbRun(
      `INSERT INTO payments (
        id, razorpay_payment_id, razorpay_order_id, order_id, user_id, user_email,
        product_id, product_name, amount_paise, plan_days, validity_label, currency, method, status, verified_via, date_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'CAPTURED', ?, ?, ?)`,
      [
        crypto.randomUUID(),
        input.razorpayPaymentId,
        input.razorpayOrderId,
        input.orderId,
        String(order.user_id),
        String(order.user_email),
        productId,
        String(order.product_name),
        Number(order.amount_paise),
        planDays,
        validityLabel,
        input.paymentMethod || "razorpay",
        input.verifiedVia,
        todayKey,
        now,
      ],
      tx
    );

    await dbRun(
      `INSERT INTO subscriptions (
        id, user_id, user_email, product_id, product_name, product_thumbnail_url,
        order_id, plan_days, validity_label, starts_at, expires_at, status, granted_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'PURCHASE', ?, ?)`,
      [
        crypto.randomUUID(),
        String(order.user_id),
        String(order.user_email),
        productId,
        String(order.product_name),
        String(order.product_thumbnail_url),
        input.orderId,
        planDays,
        validityLabel,
        now,
        expiresAt,
        now,
        now,
      ],
      tx
    );

    const nextKey =
      (await dbGet(
        `SELECT * FROM key_inventory
         WHERE product_id = ? AND plan_days = ? AND status = 'AVAILABLE'
         ORDER BY sequence_number ASC
         LIMIT 1`,
        [productId, planDays],
        tx
      )) ??
      (await dbGet(
        `SELECT * FROM key_inventory
         WHERE product_id = ? AND plan_days = 0 AND status = 'AVAILABLE'
         ORDER BY sequence_number ASC
         LIMIT 1`,
        [productId],
        tx
      ));

    if (nextKey) {
      const keyId = String(nextKey.id);
      const keyValue = String(nextKey.key_value);
      const assignedPlanDays = Number(nextKey.plan_days ?? 0) || planDays;

      const updateRes = await dbRun(
        `UPDATE key_inventory
         SET status = 'ASSIGNED',
             assigned_user_id = ?,
             assigned_user_email = ?,
             assigned_order_id = ?,
             razorpay_payment_id = ?,
             assigned_at = ?
         WHERE id = ? AND status = 'AVAILABLE'`,
        [
          String(order.user_id),
          String(order.user_email),
          input.orderId,
          input.razorpayPaymentId,
          now,
          keyId,
        ],
        tx
      );

      if (updateRes.rowsAffected !== 1) {
        throw new Error("Key allocation conflict detected; transaction rolled back.");
      }

      await dbRun(
        `INSERT INTO key_assignments (
          id, key_id, key_value, sequence_number, batch_id, user_id, user_email,
          product_id, plan_days, product_name, product_thumbnail_url, order_id, razorpay_payment_id, status, assigned_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSIGNED', ?)`,
        [
          crypto.randomUUID(),
          keyId,
          keyValue,
          Number(nextKey.sequence_number),
          String(nextKey.batch_id),
          String(order.user_id),
          String(order.user_email),
          productId,
          assignedPlanDays,
          String(order.product_name),
          String(order.product_thumbnail_url),
          input.orderId,
          input.razorpayPaymentId,
          now,
        ],
        tx
      );

      await dbRun(
        `UPDATE orders
         SET payment_status = 'PAID',
             delivery_status = 'DELIVERED',
             razorpay_payment_id = ?,
             assigned_key_id = ?,
             assigned_key_value = ?,
             issued_download_url = ?,
             verified_via = ?,
             expires_at = ?,
             paid_at = ?
         WHERE id = ?`,
        [
          input.razorpayPaymentId,
          keyId,
          keyValue,
          liveDownloadUrl,
          input.verifiedVia,
          expiresAt,
          now,
          input.orderId,
        ],
        tx
      );

      await dbRun(
        `INSERT INTO purchase_history (
          order_id, user_id, product_id, product_name, product_thumbnail_url,
          amount_paise, plan_days, validity_label, expires_at, razorpay_payment_id, assigned_key_value, delivery_status, purchased_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DELIVERED', ?)`,
        [
          input.orderId,
          String(order.user_id),
          productId,
          String(order.product_name),
          String(order.product_thumbnail_url),
          Number(order.amount_paise),
          planDays,
          validityLabel,
          expiresAt,
          input.razorpayPaymentId,
          keyValue,
          now,
        ],
        tx
      );

      await dbRun(
        "UPDATE products SET sales_count = sales_count + 1, updated_at = ? WHERE id = ?",
        [now, productId],
        tx
      );

      return {
        alreadyProcessed: false,
        orderId: input.orderId,
        paymentStatus: "PAID",
        deliveryStatus: "DELIVERED",
        assignedKeyValue: keyValue,
        downloadUrl: liveDownloadUrl,
        productName: String(order.product_name),
        productThumbnailUrl: String(order.product_thumbnail_url),
        razorpayPaymentId: input.razorpayPaymentId,
        amountPaise: Number(order.amount_paise),
        planDays,
        validityLabel,
        expiresAt,
      };
    }

    // Empty inventory fallback: mark PENDING_DELIVERY & notify admin
    await dbRun(
      `UPDATE orders
       SET payment_status = 'PAID',
           delivery_status = 'PENDING_DELIVERY',
           razorpay_payment_id = ?,
           issued_download_url = ?,
           verified_via = ?,
           expires_at = ?,
           paid_at = ?
       WHERE id = ?`,
      [input.razorpayPaymentId, liveDownloadUrl, input.verifiedVia, expiresAt, now, input.orderId],
      tx
    );

    await dbRun(
      `INSERT INTO purchase_history (
        order_id, user_id, product_id, product_name, product_thumbnail_url,
        amount_paise, plan_days, validity_label, expires_at, razorpay_payment_id, assigned_key_value, delivery_status, purchased_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'PENDING_DELIVERY', ?)`,
      [
        input.orderId,
        String(order.user_id),
        productId,
        String(order.product_name),
        String(order.product_thumbnail_url),
        Number(order.amount_paise),
        planDays,
        validityLabel,
        expiresAt,
        input.razorpayPaymentId,
        now,
      ],
      tx
    );

    await dbRun(
      "UPDATE products SET sales_count = sales_count + 1, updated_at = ? WHERE id = ?",
      [now, productId],
      tx
    );

    await dbRun(
      `INSERT INTO admin_notifications (
        id, type, order_id, product_id, product_name, user_id, user_email, razorpay_payment_id, message, resolved, created_at
      ) VALUES (?, 'EMPTY_INVENTORY_PENDING_ORDER', ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        crypto.randomUUID(),
        input.orderId,
        productId,
        String(order.product_name),
        String(order.user_id),
        String(order.user_email),
        input.razorpayPaymentId,
        `Paid order ${input.orderId} requires an activation key for ${String(order.product_name)}.`,
        now,
      ],
      tx
    );

    return {
      alreadyProcessed: false,
      orderId: input.orderId,
      paymentStatus: "PAID",
      deliveryStatus: "PENDING_DELIVERY",
      assignedKeyValue: null,
      downloadUrl: liveDownloadUrl,
      productName: String(order.product_name),
      productThumbnailUrl: String(order.product_thumbnail_url),
      razorpayPaymentId: input.razorpayPaymentId,
      amountPaise: Number(order.amount_paise),
      planDays,
      validityLabel,
      expiresAt,
    };
  });
}

export async function addKeyBatchAtomic(input: {
  productId: string;
  planDays?: number;
  batchName: string;
  keys: string[];
}): Promise<{
  addedTotal: number;
  skippedDuplicates: number;
  fulfilledPendingCount: number;
}> {
  return dbTransaction(async (tx) => {
    const product = await dbGet(
      "SELECT * FROM products WHERE id = ?",
      [input.productId],
      tx
    );
    if (!product) {
      throw new Error("Product not found");
    }

    const rawPlan = Number(input.planDays ?? 0);
    const planDays = rawPlan === 7 || rawPlan === 12 || rawPlan === 30 ? rawPlan : 0;

    const existingRows = await dbAll<{ key_value: string }>(
      "SELECT key_value FROM key_inventory WHERE product_id = ?",
      [input.productId],
      tx
    );
    const existingSet = new Set(existingRows.map((r) => String(r.key_value)));

    const uniqueNew = Array.from(
      new Set(input.keys.map((k) => k.trim()).filter((k) => k.length > 0))
    ).filter((k) => !existingSet.has(k));

    if (uniqueNew.length === 0) {
      return {
        addedTotal: 0,
        skippedDuplicates: input.keys.length,
        fulfilledPendingCount: 0,
      };
    }

    const counterRow = await dbGet<{ value_json: string }>(
      "SELECT value_json FROM admin_settings WHERE key = 'key_counter'",
      [],
      tx
    );
    let nextSeq = counterRow ? Number(JSON.parse(counterRow.value_json).nextSequence ?? 1) : 1;

    const pendingOrders =
      planDays === 0
        ? await dbAll(
            `SELECT * FROM orders
             WHERE product_id = ? AND delivery_status = 'PENDING_DELIVERY'
             ORDER BY paid_at ASC`,
            [input.productId],
            tx
          )
        : await dbAll(
            `SELECT * FROM orders
             WHERE product_id = ? AND plan_days = ? AND delivery_status = 'PENDING_DELIVERY'
             ORDER BY paid_at ASC`,
            [input.productId, planDays],
            tx
          );

    const linkRow = await dbGet<{ current_url: string }>(
      "SELECT current_url FROM download_links WHERE product_id = ?",
      [input.productId],
      tx
    );
    const liveUrl = linkRow?.current_url ?? null;

    const now = Date.now();
    let fulfilledPendingCount = 0;

    for (const keyVal of uniqueNew) {
      const keyId = crypto.randomUUID();
      const seq = nextSeq++;

      if (fulfilledPendingCount < pendingOrders.length) {
        const order = pendingOrders[fulfilledPendingCount++];
        const orderId = String(order.id);
        const orderPlanDays = planDays || Number(order.plan_days ?? 30);

        await dbRun(
          `INSERT INTO key_inventory (
            id, product_id, plan_days, key_value, batch_id, sequence_number, status,
            assigned_user_id, assigned_user_email, assigned_order_id, razorpay_payment_id, created_at, assigned_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'ASSIGNED', ?, ?, ?, ?, ?, ?)`,
          [
            keyId,
            input.productId,
            planDays,
            keyVal,
            input.batchName,
            seq,
            String(order.user_id),
            String(order.user_email),
            orderId,
            String(order.razorpay_payment_id ?? ""),
            now,
            now,
          ],
          tx
        );

        await dbRun(
          `INSERT INTO key_assignments (
            id, key_id, key_value, sequence_number, batch_id, user_id, user_email,
            product_id, plan_days, product_name, product_thumbnail_url, order_id, razorpay_payment_id, status, assigned_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSIGNED', ?)`,
          [
            crypto.randomUUID(),
            keyId,
            keyVal,
            seq,
            input.batchName,
            String(order.user_id),
            String(order.user_email),
            input.productId,
            orderPlanDays,
            String(order.product_name),
            String(order.product_thumbnail_url),
            orderId,
            String(order.razorpay_payment_id ?? ""),
            now,
          ],
          tx
        );

        await dbRun(
          `UPDATE orders
           SET delivery_status = 'DELIVERED',
               assigned_key_id = ?,
               assigned_key_value = ?,
               issued_download_url = COALESCE(?, issued_download_url)
           WHERE id = ?`,
          [keyId, keyVal, liveUrl, orderId],
          tx
        );

        await dbRun(
          "UPDATE purchase_history SET assigned_key_value = ?, delivery_status = 'DELIVERED' WHERE order_id = ?",
          [keyVal, orderId],
          tx
        );

        await dbRun(
          "UPDATE admin_notifications SET resolved = 1, resolved_at = ? WHERE order_id = ? AND resolved = 0",
          [now, orderId],
          tx
        );
      } else {
        await dbRun(
          `INSERT INTO key_inventory (
            id, product_id, plan_days, key_value, batch_id, sequence_number, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'AVAILABLE', ?)`,
          [keyId, input.productId, planDays, keyVal, input.batchName, seq, now],
          tx
        );
      }
    }

    await dbRun(
      "INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('key_counter', ?, ?)",
      [JSON.stringify({ nextSequence: nextSeq }), now],
      tx
    );

    return {
      addedTotal: uniqueNew.length,
      skippedDuplicates: input.keys.length - uniqueNew.length,
      fulfilledPendingCount,
    };
  });
}
