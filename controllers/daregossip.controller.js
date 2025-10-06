const { nanoid } = require("nanoid");
const { getRows, appendRow, deleteRowById } = require("../services/sheets");
require("dotenv").config();

const SHEET_DG = process.env.SHEET_DG || "DareGossip";

async function listDareGossip(_req, res) {
  try {
    const items = await getRows(SHEET_DG);
    res.json({ ok: true, items });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}

async function createDareGossip(req, res) {
  const { type, text } = req.body || {};
  if (!type || !text) {
    return res.status(400).json({ ok: false, error: "type and text are required" });
  }
  if (!["Dare", "Gossip"].includes(type)) {
    return res.status(400).json({ ok: false, error: "type must be 'Dare' or 'Gossip'" });
  }


  try {
    const id = nanoid();
    const createdAt = new Date().toISOString();
    await appendRow(SHEET_DG, [id, createdAt ,type, text]);
    res.json({ ok: true, id });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}

module.exports = { listDareGossip, createDareGossip, deleteDareGossip };

async function deleteDareGossip(req, res) {
  const id = req.params.id;
  try {
    await deleteRowById(process.env.SHEET_DG || "DareGossip", id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}
