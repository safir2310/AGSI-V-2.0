/**
 * PROBE QR NATIVE DOKU (server-side, tanpa browser):
 *   1) Buat invoice checkout kanal ["QRIS"] via api.doku.com (HMAC legacy)
 *   2) GET  checkout.doku.com/checkout/v1/payment/<token>/show  -> data checkout
 *      (request_id, client_id) + header "refreshed-token"
 *   3) POST checkout.doku.com/checkout/v1/payment/<token>/generate-qris
 *      body {token_id} + header Request-Id/Client-Id -> cari qr_code (EMVCo)
 * Jalankan: npx tsx scripts/probe-doku-generate-qris.ts
 * Checkout uji Rp1.000 — hangus sendiri, tanpa dana berpindah. Rahasia tak dicetak.
 */
import { createHash, createHmac } from "node:crypto";
import { DOKU_CLIENT_ID, DOKU_CLIENT_SECRET } from "../src/lib/qris-config";

const API_BASE = "https://api.doku.com";
const CHECKOUT_BASE = "https://checkout.doku.com";

function legacyHeaders(target: string, bodyRaw: string | null): Record<string, string> {
  const requestId = `${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;
  const ts = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const parts = [
    `Client-Id:${DOKU_CLIENT_ID}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${ts}`,
    `Request-Target:${target}`,
  ];
  if (bodyRaw !== null) {
    parts.push(`Digest:${createHash("sha256").update(bodyRaw).digest("base64")}`);
  }
  return {
    "Client-Id": DOKU_CLIENT_ID,
    "Request-Id": requestId,
    "Request-Timestamp": ts,
    "Request-Target": target,
    Signature: `HMACSHA256=${createHmac("sha256", DOKU_CLIENT_SECRET)
      .update(parts.join("\n"))
      .digest("base64")}`,
    ...(bodyRaw !== null ? { "Content-Type": "application/json" } : {}),
  };
}

async function postSigned(path: string, body: Record<string, unknown>) {
  const raw = JSON.stringify(body);
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: legacyHeaders(path, raw),
    body: raw,
    cache: "no-store",
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

function findPaymentUrl(v: unknown, depth = 0): string | null {
  if (depth > 6 || v == null) return null;
  if (typeof v === "string") return v.startsWith("http") && v.includes("checkout") ? v : null;
  if (Array.isArray(v)) {
    for (const item of v) {
      const hit = findPaymentUrl(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof v === "object") {
    for (const val of Object.values(v as Record<string, unknown>)) {
      const hit = findPaymentUrl(val, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

const ts = Date.now();
const invoice = `DOKU-QRPROBE2-${ts}`;

(async () => {
  // ==== 1) Buat invoice QRIS-only ====
  const body = {
    order: {
      amount: 1000,
      invoice_number: invoice,
      callback_url: "https://agsi-v-3-0.vercel.app/api/webhooks/qris",
      line_items: [{ name: "Uji QR Native", quantity: 1, price: 1000 }],
    },
    payment: { payment_due_date: 5, payment_method_types: ["QRIS"] },
    customer: { name: "Probe Uji", email: "pos@agsi.co.id" },
  };
  const created = await postSigned("/checkout/v1/payment", body);
  console.log("[1] create QRIS invoice:", created.status);
  const paymentUrl = findPaymentUrl(created.json);
  console.log("    paymentUrl:", paymentUrl ?? "(tidak ada)");
  console.log("    respons keys:", Object.keys(created.json).join(", "));
  const paymentObj = (created.json.payment ?? {}) as Record<string, unknown>;
  console.log("    payment keys:", Object.keys(paymentObj).join(", "));
  if (!paymentUrl) process.exit(1);

  const token = paymentUrl.split("/").pop() ?? "";
  console.log("    tokenCheckout:", token);

  // ==== 2) /show -> data checkout + refreshed-token ====
  const showRes = await fetch(`${CHECKOUT_BASE}/checkout/v1/payment/${token}/show`, {
    method: "GET",
    headers: { "Client-Id": DOKU_CLIENT_ID, Accept: "application/json" },
    cache: "no-store",
  });
  console.log("\n[2] /show:", showRes.status);
  const refreshedToken = showRes.headers.get("refreshed-token") ?? "";
  console.log("    refreshed-token:", refreshedToken ? `ADA (${refreshedToken.length} ch)` : "tidak ada");
  const showJson = (await showRes.json().catch(() => ({}))) as Record<string, unknown>;
  console.log("    show keys:", Object.keys(showJson).join(", "));
  const requestId = String((showJson as Record<string, unknown>).request_id ?? "");
  const clientId = String((showJson as Record<string, unknown>).client_id ?? DOKU_CLIENT_ID);
  console.log("    request_id:", requestId ? `${requestId.slice(0, 8)}…` : "(kosong)");
  console.log("    client_id:", clientId ? `${clientId.slice(0, 10)}…` : "(kosong)");

  // ==== 3) generate-qris -> qr_code? ====
  const headers: Record<string, string> = {
    "Client-Id": clientId || DOKU_CLIENT_ID,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (requestId) headers["Request-Id"] = requestId;
  if (refreshedToken) headers["Token-Authority"] = refreshedToken;
  const qrRes = await fetch(`${CHECKOUT_BASE}/checkout/v1/payment/${token}/generate-qris`, {
    method: "POST",
    headers,
    body: JSON.stringify({ token_id: token }),
    cache: "no-store",
  });
  console.log("\n[3] generate-qris:", qrRes.status);
  const qrRaw = await qrRes.text();
  let qrJson: Record<string, unknown> = {};
  try {
    qrJson = JSON.parse(qrRaw) as Record<string, unknown>;
  } catch {
    console.log("    (respons bukan JSON)", qrRaw.slice(0, 300));
  }
  console.log("    keys:", Object.keys(qrJson).join(", "));
  const qrCode = (qrJson as Record<string, unknown>).qr_code ?? (qrJson as Record<string, unknown>).qrCode;
  console.log("    qr_code:", typeof qrCode === "string" ? `ADA (${(qrCode as string).length} ch, awal ${(qrCode as string).slice(0, 16)}…)` : "TIDAK ADA");
  console.log("    nmid:", (qrJson as Record<string, unknown>).nmid ?? "-");
  if (!qrCode) {
    console.log("    respons mentah (dipotong):", qrRaw.slice(0, 600));
  } else {
    console.log("\n>>> QRIS EMVCo DAPAT DIAMBIL SERVER-SIDE — tampilan QR native MUNGKIN!");
  }
})();
