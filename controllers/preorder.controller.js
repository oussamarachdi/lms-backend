const { nanoid } = require("nanoid");
const { appendRow } = require("../services/sheets");
require("dotenv").config();

const SHEET_PRE = process.env.SHEET_PRE || "Preorders";

// Expected header row in the Google Sheet (A1:H1):
// A: createdAt | B: id | C: name | D: productId | E: productTitle | F: price | G: quantity | H: phone

async function createPreorder(req, res) {
  const { productId, productTitle, price, name, phone, nb } = req.body || {};
  console.log("[/api/preorder] body =", req.body);

  const quantity = nb != null ? Number(nb) : 1;

  const missing = [];
  if (!productId) missing.push("productId");
  if (!productTitle) missing.push("productTitle");
  if (price == null) missing.push("price");
  if (!name) missing.push("name");
  if (!phone) missing.push("phone");
  if (missing.length) {
    return res.status(400).json({ ok: false, error: `Missing fields: ${missing.join(", ")}`, missing });
  }

  try {
    const id = nanoid();
    const createdAt = new Date().toISOString();

    await appendRow(SHEET_PRE, [
      createdAt,
      id,
      name,
      String(productId),
      String(productTitle),
      Number(price),
      Number.isFinite(quantity) ? quantity : 1,
      String(phone),
    ]);

    return res.json({ ok: true, id });
  } catch (e) {
    console.error("[/api/preorder] Sheets append failed:", e?.response?.data || e);
    return res.status(500).json({ ok: false, error: e.message || "Sheets error" });
  }
}

module.exports = { createPreorder };
