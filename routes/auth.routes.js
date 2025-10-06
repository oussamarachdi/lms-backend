const express = require("express");
const router = express.Router();
const { getAuthUrl, exchangeCodeForTokens } = require("../services/oauth");

// Kick off Google login
router.get("/google", (_req, res) => {
  const url = getAuthUrl();
  res.redirect(url);
});

// OAuth redirect
router.get("/google/callback", async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.status(400).send("Missing code");
    await exchangeCodeForTokens(code);
    res.send("Google connected ✅ You can close this tab and use the API now.");
  } catch (e) {
    console.error(e);
    res.status(500).send("Auth failed");
  }
});

module.exports = router;
