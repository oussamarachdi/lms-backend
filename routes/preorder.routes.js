const express = require("express");
const router = express.Router();
const { createPreorder } = require("../controllers/preorder.controller");

// POST /api/preorder
router.post("/", createPreorder);

module.exports = router;
