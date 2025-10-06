const { nanoid } = require("nanoid");
const { appendRow } = require("../services/sheets");

const SHEET_PRE = process.env.SHEET_PRE || "Preorders";

async function createPreorder(req, res) {
  const { productId, productTitle, price, name, phone, nb } = req.body || {};

  // Log incoming body for debugging
  console.log("[createPreorder] incoming body:", JSON.stringify(req.body));

  // Make nb optional (default to 1) since the frontend does not collect it
  const quantity = nb != null ? nb : 1;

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
  await appendRow(SHEET_PRE, [createdAt, id, name, productId, productTitle, Number(price), quantity, phone]);
    res.json({ ok: true, id });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}

module.exports = { createPreorder };
