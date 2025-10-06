const { google } = require("googleapis");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const TOKENS_PATH = path.join(__dirname, "..", "tokens.json"); // local fallback only

const scopes = [
  "https://www.googleapis.com/auth/spreadsheets",
  // "https://www.googleapis.com/auth/drive.file", // add if you need Drive file access
];

function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI
  );
}

// ---- read tokens from ENV (preferred) or file (dev fallback) ----
function readTokensFromEnv() {
  try {
    if (process.env.GOOGLE_TOKENS_BASE64) {
      const json = Buffer.from(process.env.GOOGLE_TOKENS_B64, "base64").toString("utf8");
      return JSON.parse(json);
    }
    if (process.env.GOOGLE_TOKENS) {
      return JSON.parse(process.env.GOOGLE_TOKENS);
    }
  } catch (e) {
    console.warn("Failed to parse GOOGLE_TOKENS(_B64):", e.message);
  }
  return null;
}
function readTokensFromFile() {
  try { return JSON.parse(fs.readFileSync(TOKENS_PATH, "utf8")); }
  catch { return null; }
}
function readTokens() {
  return readTokensFromEnv() || readTokensFromFile();
}

// In production you can't mutate env vars; so when tokens refresh,
// we print a base64 string you can copy into GOOGLE_TOKENS_B64.
// Locally we also keep tokens.json up-to-date for convenience.
function persistTokens(tokens) {
  const b64 = Buffer.from(JSON.stringify(tokens)).toString("base64");
  console.log("\n=== Google OAuth tokens updated ===");
  console.log("Set env GOOGLE_TOKENS_B64 to this value:");
  console.log(b64);
  console.log("===================================\n");
  try { fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2)); } catch {}
}

async function getAuthedClient() {
  const oauth2Client = getOAuthClient();
  const tokens = readTokens();
  if (!tokens) throw new Error("NOT_CONNECTED"); // run /auth/google once

  oauth2Client.setCredentials(tokens);

  // When Google gives us fresh tokens, let’s persist/log them
  oauth2Client.on("tokens", (newTokens) => {
    // newTokens may contain access_token and/or refresh_token
    const merged = { ...tokens, ...newTokens }; // keep old refresh_token if not sent
    persistTokens(merged);
  });

  return oauth2Client;
}

function getAuthUrl() {
  const oauth2Client = getOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: scopes,
  });
}

async function exchangeCodeForTokens(code) {
  const oauth2Client = getOAuthClient();
  const { tokens } = await oauth2Client.getToken(code);
  persistTokens(tokens);
  return tokens;
}

module.exports = {
  getAuthUrl,
  exchangeCodeForTokens,
  getAuthedClient,
};
