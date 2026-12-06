// Acesso ao Supabase (Postgres) pela API REST. Só roda no servidor.
// Aceita a URL com ou sem https://, com barra, ou com /rest/v1 no final: usa só o endereço base do projeto.
const url = () => {
  const raw = (process.env.SUPABASE_URL || "").trim();
  if (!raw) return "";
  try { return new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw).origin; } catch { return ""; }
};
async function rest(path, { method = "GET", body, prefer } = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url() || !key) throw new Error("SUPABASE_URL ou SUPABASE_SECRET_KEY não configurados");
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // chave antiga (JWT)
  if (prefer) headers.Prefer = prefer;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(`${url()}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body), signal: ctrl.signal });
    if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return method === "GET" ? r.json() : null;
  } finally { clearTimeout(t); }
}
const insertOrder = (o) => rest("orders", { method: "POST", body: o, prefer: "return=minimal" });
const updateOrder = (ref, patch) => rest(`orders?ref=eq.${encodeURIComponent(ref)}`, { method: "PATCH", body: patch, prefer: "return=minimal" });
const getOrder = async (ref, cols = "*") => (await rest(`orders?ref=eq.${encodeURIComponent(ref)}&select=${cols}&limit=1`))[0] || null;
const enabled = () => Boolean(url() && process.env.SUPABASE_SECRET_KEY); // banco é opcional
module.exports = { insertOrder, updateOrder, getOrder, enabled };
