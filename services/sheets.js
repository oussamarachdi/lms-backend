const fs = require("fs");
const { google } = require("googleapis");
require("dotenv").config();

const scopes = ["https://www.googleapis.com/auth/spreadsheets"];
let sheetsClient;

/** Normalize private key when coming from env (escaped newlines) */
function formatKey(key) {
  if (!key) return key;
  return key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
}

function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI // not used at runtime, but required by ctor
  );
}

/** Try OAuth with REFRESH TOKEN from env (no tokens.json) */
async function tryOAuthViaRefreshToken() {
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!refreshToken) return null;

  const oauth2 = getOAuthClient();
  oauth2.setCredentials({ refresh_token: refreshToken });

  // Optional: force refresh now to validate
  await oauth2.getAccessToken(); // throws if invalid

  return google.sheets({ version: "v4", auth: oauth2 });
}

/** Try service account via different env modes */
async function tryServiceAccount() {
  // 1) GOOGLE_APPLICATION_CREDENTIALS points to a JSON file
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    const auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
      scopes,
    });
    const authClient = await auth.getClient();
    return google.sheets({ version: "v4", auth: authClient });
  }

  // 2) Whole JSON in env
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const json = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new google.auth.GoogleAuth({
      credentials: json,
      scopes,
    });
    const authClient = await auth.getClient();
    return google.sheets({ version: "v4", auth: authClient });
  }

  // 2b) base64-encoded service account JSON
  if (process.env.GOOGLE_SERVICE_ACCOUNT_BASE64) {
    try {
      const decoded = Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8");
      const json = JSON.parse(decoded);
      const auth = new google.auth.GoogleAuth({
        credentials: json,
        scopes,
      });
      const authClient = await auth.getClient();
      return google.sheets({ version: "v4", auth: authClient });
    } catch (e) {
      console.warn("Failed to parse GOOGLE_SERVICE_ACCOUNT_BASE64:", e.message);
    }
  }

  // 3) Individual vars
  if (process.env.GOOGLE_CLIENT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) {
    const privateKey = formatKey(process.env.GOOGLE_PRIVATE_KEY);
    const jwt = new google.auth.JWT(
      process.env.GOOGLE_CLIENT_EMAIL,
      undefined,
      privateKey,
      scopes
    );
    await jwt.authorize();
    return google.sheets({ version: "v4", auth: jwt });
  }

  // 4) Try OAuth tokens (raw or base64) in env for cases where you stored tokens directly
  if (process.env.GOOGLE_TOKENS || process.env.GOOGLE_TOKENS_BASE64) {
    try {
      const raw = process.env.GOOGLE_TOKENS || Buffer.from(process.env.GOOGLE_TOKENS_BASE64, "base64").toString("utf8");
      const tokens = JSON.parse(raw);
      const oauth2 = getOAuthClient();
      oauth2.setCredentials(tokens);
      await oauth2.getAccessToken();
      return google.sheets({ version: "v4", auth: oauth2 });
    } catch (e) {
      console.warn("Failed to use GOOGLE_TOKENS / GOOGLE_TOKENS_BASE64:", e.message);
    }
  }

  return null;
}

async function getSheets() {
  if (sheetsClient) return sheetsClient;

  // 1) Preferred: OAuth refresh token (no local files)
  try {
    const s = await tryOAuthViaRefreshToken();
    if (s) {
      sheetsClient = s;
      return s;
    }
  } catch (e) {
    console.warn("OAuth (refresh token) failed; will try service account:", e.message);
  }

  // 2) Fallback: Service account credentials
  try {
    const s = await tryServiceAccount();
    if (s) {
      sheetsClient = s;
      return s;
    }
  } catch (e) {
    // fall through to error below
    const guidance =
      "\n\nTroubleshooting:\n" +
      "- Ensure Google Sheets API is enabled for this project.\n" +
      "- If using a service account, share the spreadsheet with the SA email (Editor).\n" +
      "- Verify SPREADSHEET_ID is correct.\n" +
      "- For GOOGLE_PRIVATE_KEY in env, keep real newlines or escaped \\n.";
    e.message += guidance;
    throw e;
  }

  throw new Error(
    "Missing Google credentials. Provide GOOGLE_REFRESH_TOKEN (OAuth) " +
      "or one of: GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_SERVICE_ACCOUNT_JSON, " +
      "or GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY."
  );
}

async function appendRow(sheetName, values) {
  const sheets = await getSheets();
  return sheets.spreadsheets.values.append({
    spreadsheetId: process.env.SPREADSHEET_ID,
    range: `${sheetName}!A2:Z`, // keep row 1 for headers
    valueInputOption: "RAW",
    requestBody: { values: [values] },
  });
}

async function getRows(sheetName) {
  const sheets = await getSheets();
  const resp = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.SPREADSHEET_ID,
    range: `${sheetName}!A1:Z`,
  });
  const rows = resp.data.values || [];
  if (rows.length <= 1) return [];
  const [header, ...rest] = rows;
  return rest
    .filter((r) => r[0])
    .map((r) => {
      const obj = {};
      header.forEach((h, i) => (obj[h] = r[i] ?? ""));
      return obj;
    });
}

/** Delete the first row with id in column A (A1 = header) */
async function deleteRowById(sheetName, id) {
  const sheets = await getSheets();
  const spreadsheetId = process.env.SPREADSHEET_ID;

  // get sheet metadata to find sheetId
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = (meta.data.sheets || []).find(
    (s) => s.properties && s.properties.title === sheetName
  );
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  const sheetId = sheet.properties.sheetId;

  // read column A to find row index
  const resp = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!A:A`,
  });
  const rows = resp.data.values || [];
  const rowIndex = rows.findIndex((r) => r[0] === id);
  if (rowIndex === -1) throw new Error(`Row with id ${id} not found`);
  if (rowIndex === 0) throw new Error("Cannot delete header row");

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: rowIndex,
              endIndex: rowIndex + 1,
            },
          },
        },
      ],
    },
  });

  return true;
}

module.exports = { getSheets, appendRow, getRows, deleteRowById };
