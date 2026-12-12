import { config } from "./config.js";

export const slots = Array.from({ length: 100 }, (_, index) => index + 1);
export const slotCode = (slot) => "MIL-" + String(slot).padStart(3, "0");
export const demo = !config.supabaseUrl || !config.supabasePublishableKey;
export const storeKey = "casa-milano.demo.v1";
const sessionKey = "casa-milano.editor.v1";
let session = demo ? null : getStored(sessionStorage, sessionKey, null);

function getStored(storage, key, fallback) {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveSession(value) {
  session = value;
  if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
  else sessionStorage.removeItem(sessionKey);
}

async function request(path, { token, headers, ...options } = {}) {
  const response = await fetch(config.supabaseUrl.replace(/\/$/, "") + path, {
    ...options,
    headers: {
      apikey: config.supabasePublishableKey,
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  });
  if (!response.ok) {
    const error = new Error("Falha ao acessar o catálogo.");
    error.status = response.status;
    error.code = (await response.json().catch(() => ({}))).code;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function storeAuth(response) {
  saveSession({
    access: response.access_token,
    refresh: response.refresh_token,
    expires: Date.now() + response.expires_in * 1000,
  });
}

export const signedIn = () => demo || Boolean(session);

export async function signIn(email, password) {
  const response = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  storeAuth(response);
}

export function signOut() {
  saveSession(null);
}

let refreshRequest;
async function accessToken() {
  if (!session) throw new Error("Entre no painel para continuar.");
  if (session.expires > Date.now() + 30_000) return session.access;
  refreshRequest ??= request("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.refresh }),
  }).then(storeAuth).catch((error) => {
    if (error.status === 400 || error.status === 401) signOut();
    throw error;
  }).finally(() => { refreshRequest = undefined; });
  await refreshRequest;
  return session.access;
}

const demoRows = () => getStored(localStorage, storeKey, []);

export async function listFurniture() {
  if (demo) return demoRows();
  return request("/rest/v1/furniture?select=slot,name,factory,model,category,updated_at&order=slot", {
    token: await accessToken(),
  });
}

export async function getFurniture(slot) {
  if (demo) return demoRows().find((row) => row.slot === slot);
  const rows = await request("/rest/v1/rpc/milano_furniture_by_slot", {
    method: "POST",
    body: JSON.stringify({ requested_slot: slot }),
  });
  return rows[0];
}

export async function saveFurniture(entry, updatedAt) {
  if (demo) {
    const rows = demoRows();
    const current = rows.find((row) => row.slot === entry.slot);
    if (current?.updated_at !== updatedAt) {
      throw new Error("Essa ficha mudou. Feche e abra o cadastro novamente.");
    }
    try {
      localStorage.setItem(storeKey, JSON.stringify([
        ...rows.filter((row) => row.slot !== entry.slot),
        { ...entry, updated_at: new Date().toISOString() },
      ].sort((first, second) => first.slot - second.slot)));
    } catch {
      throw new Error("O navegador ficou sem espaço para fotos. Use imagens menores no teste.");
    }
    return;
  }
  const path = updatedAt
    ? "/rest/v1/furniture?slot=eq." + entry.slot + "&updated_at=eq." + encodeURIComponent(updatedAt)
    : "/rest/v1/furniture";
  const payload = { ...entry, updated_at: new Date().toISOString() };
  const rows = await request(path + (updatedAt ? "&" : "?") + "select=slot", {
    method: updatedAt ? "PATCH" : "POST",
    token: await accessToken(),
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(payload),
  }).catch((error) => {
    if (error.code === "23505") throw new Error("Essa etiqueta acabou de ser usada. Escolha outra.");
    if (error.status === 403 || error.code === "42501") throw new Error("Seu acesso não tem permissão para editar fichas.");
    throw error;
  });
  if (!rows.length) throw new Error("Essa ficha mudou. Feche e abra o cadastro novamente.");
}
