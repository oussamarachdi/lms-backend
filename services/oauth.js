const { google } = require("googleapis");
const fs = require("fs");
const path = require("path");
require("dotenv").config();
const TOKENS_PATH = path.join(__dirname, "..", "tokens.json"); // demo storage

const scopes = [
  "https://www.googleapis.com/auth/spreadsheets",
  // If you need to create/list files: "https://www.googleapis.com/auth/drive.file",
];

function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI
  );
}

// store one user's tokens (for multi-user, store per user in DB)
function readTokens() {
  // Prefer tokens provided via environment variable (e.g. set GOOGLE_TOKENS in .env)
  if (process.env.GOOGLE_TOKENS) {
    try {
      return JSON.parse(process.env.GOOGLE_TOKENS);
    } catch (err) {
      console.warn("GOOGLE_TOKENS is present but not valid JSON");
    }
  }
  try { return JSON.parse(fs.readFileSync(TOKENS_PATH, "utf8")); }
  catch { return null; }
}
function writeTokens(tokens) {
  // For demo purposes we persist to tokens.json so local flows still work.
  // In production it's recommended to store tokens in a secrets manager or environment variables
  try {
    fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2));
    console.log("[oauth] tokens written to tokens.json (for demo). Consider storing tokens in environment variables or a secure secrets manager instead.");
  } catch (err) {
    console.warn("[oauth] failed to write tokens.json:", err && err.message);
  }
}

async function getAuthedClient() {
  const oauth2Client = getOAuthClient();
  const tokens = readTokens();
  if (!tokens) throw new Error("NOT_CONNECTED"); // no user has authorized yet
  oauth2Client.setCredentials(tokens);
  return oauth2Client;
}

function getAuthUrl() {
  const oauth2Client = getOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",     // gets refresh_token on first consent
    prompt: "consent",          // ensure refresh_token is returned at least once
    scope: scopes,
  });
}

async function exchangeCodeForTokens(code) {
  const oauth2Client = getOAuthClient();
  const { tokens } = await oauth2Client.getToken(code);
  writeTokens(tokens);          // persist (for demo; use DB in prod)
  return tokens;
}

module.exports = {
  getAuthUrl,
  exchangeCodeForTokens,
  getAuthedClient,
};
