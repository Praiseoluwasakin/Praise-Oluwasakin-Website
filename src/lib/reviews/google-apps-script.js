import { AppsScriptError } from "./api-errors";

export async function callAppsScript(
  payload,
  { admin = false, timeoutMs = 15000 } = {},
) {
  const endpoint = process.env.GOOGLE_APPS_SCRIPT_URL;
  const apiKey = process.env.GAS_API_SECRET;
  const adminKey = process.env.GAS_ADMIN_SECRET;

  if (!endpoint || !apiKey || (admin && !adminKey)) {
    throw new Error("Google Apps Script server configuration is incomplete.");
  }

  let endpointUrl;
  try {
    endpointUrl = new URL(endpoint);
  } catch {
    throw new Error("GOOGLE_APPS_SCRIPT_URL must be a valid HTTPS URL.");
  }

  if (endpointUrl.protocol !== "https:") {
    throw new Error("GOOGLE_APPS_SCRIPT_URL must use HTTPS.");
  }

  const request = {
    ...payload,
    api_key: apiKey,
    ...(admin ? { admin_key: adminKey } : {}),
  };

  const response = await fetch(endpointUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(request),
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  const responseText = await response.text();
  let result;
  try {
    result = JSON.parse(responseText);
  } catch {
    throw new Error(
      `Google Apps Script returned a non-JSON response (HTTP ${response.status}).`,
    );
  }

  if (!response.ok) {
    throw new Error(`Google Apps Script returned HTTP ${response.status}.`);
  }

  if (result?.ok !== true || !result.data) {
    const code = result?.error?.code;
    const message = result?.error?.message;
    if (typeof code !== "string" || typeof message !== "string") {
      throw new Error("Google Apps Script returned an invalid response envelope.");
    }
    throw new AppsScriptError(code, message);
  }

  return result.data;
}

export function publicSiteUrl(path) {
  let base;
  try {
    base = new URL(process.env.SITE_URL || "");
  } catch {
    throw new Error("SITE_URL must be configured as the canonical public URL.");
  }

  if (base.protocol !== "https:" && base.hostname !== "localhost") {
    throw new Error("SITE_URL must use HTTPS outside local development.");
  }

  return new URL(path, base).toString();
}
