const fs = require("fs");
const { google } = require("googleapis");
require("dotenv").config();

const scopes = ["https://www.googleapis.com/auth/spreadsheets"];
let sheetsClient;

function formatKey(key) {
  if (!key) return key;
  return key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
}

/**
 * Tries multiple authentication methods in order:
 * 1) OAuth tokens from ./oauth (if user completed /auth flow)
 * 2) GOOGLE_APPLICATION_CREDENTIALS (path to JSON key file)
 * 3) GOOGLE_SERVICE_ACCOUNT_JSON (JSON string in env)
 * 4) GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY
 */
async function getSheets() {
  if (sheetsClient) return sheetsClient;

  // 1) Try OAuth (user-consent) tokens saved by services/oauth.js
  try {
    const oauthService = require("./oauth");
    const auth = await oauthService.getAuthedClient();
    const sheets = google.sheets({ version: "v4", auth });
    sheetsClient = sheets;
    return sheets;
  } catch (e) {
    // If NOT_CONNECTED, fall through to service account methods.
    if (e && e.message !== "NOT_CONNECTED") {
      // Log other oauth errors but continue to try service account methods
      console.warn("oauth getAuthedClient failed (will try service account):", e.message);
    }
  }

  // 2+) Service account methods
  let authClient;
  try {
    // 2) key file path
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
      const auth = new google.auth.GoogleAuth({ keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS, scopes });
      authClient = await auth.getClient();

    // 3) whole JSON in env
    } else if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
      const json = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
      const auth = new google.auth.GoogleAuth({ credentials: json, scopes });
      authClient = await auth.getClient();

    // 4) individual env vars
    } else if (process.env.GOOGLE_CLIENT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) {
      const privateKey = formatKey(process.env.GOOGLE_PRIVATE_KEY);
      authClient = new google.auth.JWT(process.env.GOOGLE_CLIENT_EMAIL, undefined, privateKey, scopes);
      await authClient.authorize();

    } else {
      throw new Error("Missing Google credentials. Provide OAuth tokens via /auth flow or set GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_SERVICE_ACCOUNT_JSON, or GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY.");
    }

    const sheets = google.sheets({ version: "v4", auth: authClient });
    sheetsClient = sheets;
    return sheets;
  } catch (e) {
    const guidance = "\n\nTroubleshooting:\n" +
      "- Ensure the Google Sheets API is enabled for the project used by your credentials.\n" +
      "- If using a service account, share the spreadsheet with the service account email and give Editor access.\n" +
      "- Verify SPREADSHEET_ID is correct.\n" +
      "- For GOOGLE_PRIVATE_KEY in env, either set actual newlines or use escaped \\n sequences; using GOOGLE_SERVICE_ACCOUNT_JSON is easier for envs.";
    e.message = `${e.message}${guidance}`;
    throw e;
  }
}

async function appendRow(sheetName, values) {
  const sheets = await getSheets();
  return sheets.spreadsheets.values.append({
    spreadsheetId: process.env.SPREADSHEET_ID,
    // append starting from A2 so row 1 remains headers
    range: `${sheetName}!A2:Z`,
    valueInputOption: "RAW",
    requestBody: { values: [values] },
  });
}

async function getRows(sheetName) {
  const sheets = await getSheets();
  const resp = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.SPREADSHEET_ID,
    // read header from row 1 and data from row 2+
    range: `${sheetName}!A1:Z`,
  });
  const rows = resp.data.values || [];
  if (rows.length <= 1) return [];
  const [header, ...rest] = rows;
  return rest
    .filter(r => r[0])
    .map(r => {
      const obj = {};
      header.forEach((h, i) => (obj[h] = r[i] ?? ""));
      return obj;
    });
}

/**
 * Delete the first row that has the given id in column A.
 * Returns true if deleted, throws if not found or on error.
 */
async function deleteRowById(sheetName, id) {
  const sheets = await getSheets();
  const spreadsheetId = process.env.SPREADSHEET_ID;
  // get sheet id from metadata
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = (meta.data.sheets || []).find(s => s.properties && s.properties.title === sheetName);
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  const sheetId = sheet.properties.sheetId;

  // read column A to find the row index (A1 is header)
  const resp = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetName}!A:A` });
  const rows = resp.data.values || [];
  const rowIndex = rows.findIndex(r => r[0] === id);
  if (rowIndex === -1) throw new Error(`Row with id ${id} not found`);
  if (rowIndex === 0) throw new Error("Cannot delete header row");

  // batchUpdate to delete the row (rows are 0-indexed in grid)
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: sheetId,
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
