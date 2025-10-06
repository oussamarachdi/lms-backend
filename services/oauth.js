const { google } = require("googleapis");
require("dotenv").config();

function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI // not used at runtime but required by constructor
  );
}

/**
 * Returns a google OAuth2 client that will auto-refresh access tokens
 * using the refresh token from env.
 */
async function getAuthedClient() {
  const oauth2 = getOAuthClient();

  // 1) Prefer full tokens JSON (raw or base64) in env
  const rawTokens = process.env.GOOGLE_TOKENS;
  const base64Tokens = process.env.GOOGLE_TOKENS_BASE64;
  let tokens = null;

  if (rawTokens) {
    try {
      tokens = typeof rawTokens === "string" ? JSON.parse(rawTokens) : rawTokens;
    } catch (e) {
      throw new Error("Failed to parse GOOGLE_TOKENS JSON: " + e.message);
    }
  } else if (base64Tokens) {
    try {
      const decoded = Buffer.from(base64Tokens, "base64").toString("utf8");
      tokens = JSON.parse(decoded);
    } catch (e) {
      throw new Error("Failed to parse GOOGLE_TOKENS_BASE64: " + e.message);
    }
  }

  if (tokens) {
    oauth2.setCredentials(tokens);
    // Validate by forcing a token fetch/refresh if possible
    await oauth2.getAccessToken();
    return oauth2;
  }

  // 2) Fallback: single refresh token in env
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (refreshToken) {
    oauth2.setCredentials({ refresh_token: refreshToken });
    await oauth2.getAccessToken();
    return oauth2;
  }

  throw new Error("Missing Google OAuth credentials: set GOOGLE_TOKENS (or GOOGLE_TOKENS_BASE64) or GOOGLE_REFRESH_TOKEN in env");
}

/**
 * If you only need the raw access token string (for custom fetch calls).
 * Returns a short-lived access token minted from the refresh token.
 */
async function getAccessTokenFromRefresh() {
  const oauth2 = getOAuthClient();
  oauth2.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });

  const { token } = await oauth2.getAccessToken(); // { token: 'ya29...' }
  if (!token) throw new Error("Failed to obtain access token from refresh token");
  return token;
}

/** Convenience: ready-to-use Sheets client */
async function getSheets() {
  const auth = await getAuthedClient();
  return google.sheets({ version: "v4", auth });
}

module.exports = { getAuthedClient, getAccessTokenFromRefresh, getSheets };
