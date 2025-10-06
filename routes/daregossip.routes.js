const express = require("express");
const router = express.Router();
const { listDareGossip, createDareGossip, deleteDareGossip } = require("../controllers/daregossip.controller");

// GET /api/dare-gossip
router.get("/", listDareGossip);

// POST /api/dare-gossip
router.post("/", createDareGossip);

// DELETE /api/dare-gossip/:id
router.delete("/:id", deleteDareGossip);

module.exports = router;
