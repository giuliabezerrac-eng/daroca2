// POST /api/orders  -> salva o pedido, cria a preferência do Checkout Pro e devolve { checkoutUrl, ref }
// O preço NUNCA vem do navegador: o servidor usa o catálogo abaixo.
const { insertOrder, updateOrder, enabled: dbEnabled } = require("../lib/db"); // banco opcional
const CATALOG = {
  graos: { title: "Café Especial Da Roça 250 g (em grãos)", cents: 3500 },
  moido: { title: "Café Especial Da Roça 250 g (moído)", cents: 3500 },
};
const clean = (v, max = 120) => String(v ?? "").trim().slice(0, max);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });

  const token = process.env.MP_ACCESS_TOKEN;
  const faltam = ["MP_ACCESS_TOKEN", "SITE_URL"].filter((k) => !process.env[k]);
  if (faltam.length) {
    console.error("Variáveis de ambiente ausentes:", faltam.join(", "));
    return res.status(500).json({ error: "Pagamento indisponível: falta configurar o servidor.", code: "ENV-" + faltam.join("+") });
  }
  let site;
  try { // aceita "meusite.com.br" sem https:// e remove barra ou caminho no final
    const raw = process.env.SITE_URL.trim();
    site = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw).origin;
  } catch { return res.status(500).json({ error: "O endereço do site (SITE_URL) está inválido.", code: "ENV-SITE_URL" }); }

  let body;
  try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}; }
  catch { return res.status(400).json({ error: "Pedido inválido." }); }
  const items = Array.isArray(body.items) ? body.items : [];
  const c = body.customer || {};
  if (!items.length || items.length > 10) return res.status(400).json({ error: "Carrinho inválido." });

  const mpItems = [], dbItems = [];
  let subtotal = 0;
  for (const i of items) {
    const p = CATALOG[i && i.v];
    const q = Number(i && i.q);
    if (!p || !Number.isInteger(q) || q < 1 || q > 99) return res.status(400).json({ error: "Item inválido." });
    mpItems.push({ id: i.v, title: p.title, quantity: q, unit_price: p.cents / 100, currency_id: "BRL" });
    dbItems.push({ v: i.v, q, unit_cents: p.cents });
    subtotal += p.cents * q;
  }

  const email = clean(c.email, 160);
  const cep = clean(c.cep, 9).replace(/\D/g, "");
  if (clean(c.nome).length < 3 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || cep.length !== 8 ||
      !clean(c.endereco) || !clean(c.numero) || !clean(c.cidade) || !/^[A-Z]{2}$/.test(clean(c.uf, 2))) {
    return res.status(400).json({ error: "Confira os dados de entrega e tente novamente." });
  }

  const ref = "DR-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  // Banco opcional e "melhor esforço": se estiver configurado, salva o pedido; se falhar, a venda continua
  // (os dados do pedido sempre vão também para o Mercado Pago, onde você os vê no painel).
  let salvo = false;
  if (dbEnabled()) {
    try {
      await insertOrder({
        ref, status: "aguardando", items: dbItems, subtotal_cents: subtotal, shipping_cents: 0, total_cents: subtotal,
        customer: { nome: clean(c.nome), email, tel: clean(c.tel, 20) },
        address: { cep, endereco: clean(c.endereco), numero: clean(c.numero, 10), compl: clean(c.compl), cidade: clean(c.cidade), uf: clean(c.uf, 2) },
      });
      salvo = true;
    } catch (e) { console.error("Falha ao salvar o pedido no banco (a venda continua):", e.message); }
  }
  const tel = clean(c.tel, 20).replace(/\D/g, "");
  const entrega = `Entrega: ${clean(c.endereco)}, ${clean(c.numero, 10)}${clean(c.compl) ? " - " + clean(c.compl) : ""} - ${clean(c.cidade)}/${clean(c.uf, 2)} - CEP ${cep}. Tel: ${tel}`.slice(0, 250);
  mpItems[0].description = entrega; // aparece nos detalhes da venda no painel do Mercado Pago

  const preference = {
    items: mpItems,
    payer: { name: clean(c.nome), email, ...(tel.length >= 10 ? { phone: { area_code: tel.slice(0, 2), number: tel.slice(2) } } : {}) },
    external_reference: ref,
    ...(salvo ? { notification_url: `${site}/api/webhook` } : {}),
    back_urls: { success: `${site}/sucesso.html`, pending: `${site}/pendente.html`, failure: `${site}/erro.html` },
    auto_return: "approved",
    payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] }, // Pix, débito e crédito
    shipments: { receiver_address: { zip_code: cep, street_name: clean(c.endereco), street_number: clean(c.numero, 10) } },
    statement_descriptor: "DA ROCA CAFES",
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Idempotency-Key": ref },
      body: JSON.stringify(preference),
      signal: ctrl.signal,
    });
    const data = await r.json();
    if (!r.ok || !data.init_point) { const er = new Error(`MP ${r.status} ${JSON.stringify(data).slice(0, 400)}`); er.mp = r.status; throw er; }
    if (salvo) updateOrder(ref, { preference_id: String(data.id) }).catch((e) => console.error("preference_id:", e.message));
    return res.status(200).json({ checkoutUrl: data.init_point, ref });
  } catch (e) {
    console.error("Falha ao criar preferência:", e.message);
    if (salvo) updateOrder(ref, { status: "cancelado", updated_at: new Date().toISOString() }).catch(() => {});
    return res.status(502).json({ error: "Não foi possível iniciar o pagamento no Mercado Pago.", code: "MP-" + (e.mp || e.name) });
  } finally { clearTimeout(timer); }
};
