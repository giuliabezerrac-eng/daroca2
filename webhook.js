// POST /api/webhook  <- notificações do Mercado Pago
// 1) valida a assinatura (x-signature); 2) NÃO confia no corpo: consulta o pagamento direto na API do
// Mercado Pago; 3) confere o valor pago com o valor do pedido; 4) só então atualiza o status.
const crypto = require("crypto");
const { getOrder, updateOrder, enabled } = require("../lib/db");
const STATUS = { approved: "aprovado", authorized: "pendente", in_process: "pendente", pending: "pendente", in_mediation: "pendente",
  rejected: "recusado", cancelled: "cancelado", refunded: "reembolsado", charged_back: "reembolsado" };

function assinaturaValida(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return false;
  const parts = {};
  String(req.headers["x-signature"] || "").split(",").forEach((p) => { const [k, v] = p.split("="); if (k && v) parts[k.trim()] = v.trim(); });
  if (!parts.ts || !parts.v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifest = `id:${id};request-id:${req.headers["x-request-id"] || ""};ts:${parts.ts};`;
  const esperado = Buffer.from(crypto.createHmac("sha256", secret).update(manifest).digest("hex"));
  const recebido = Buffer.from(parts.v1);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  if (!enabled()) return res.status(200).json({ semBanco: true }); // sem banco, nada a atualizar
  const dataId = String((req.query && req.query["data.id"]) || "");
  if (!dataId || !assinaturaValida(req, dataId)) return res.status(401).json({ error: "Assinatura inválida." });

  const tipo = String((req.query && (req.query.type || req.query.topic)) || (req.body && req.body.type) || "");
  if (tipo !== "payment") return res.status(200).json({ ignorado: true });

  try {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
    });
    if (r.status === 404) return res.status(200).json({ ignorado: true }); // ex.: notificação de teste do painel
    if (!r.ok) throw new Error(`Mercado Pago ${r.status}`);
    const pay = await r.json();

    const ref = pay.external_reference;
    const pedido = ref && (await getOrder(ref));
    if (!pedido) { console.error("Pagamento sem pedido correspondente:", dataId); return res.status(200).json({ ignorado: true }); }

    // Já aprovado por um pagamento: notificação atrasada de outra tentativa não pode mudar isso.
    if (pedido.status === "aprovado" && String(pedido.payment_id) !== String(pay.id)) return res.status(200).json({ ignorado: true });

    let status = STATUS[pay.status] || "pendente";
    if (status === "aprovado" && (pay.currency_id !== "BRL" || Math.round(Number(pay.transaction_amount) * 100) !== pedido.total_cents)) {
      console.error("Valor divergente no pedido", ref, pay.transaction_amount, pedido.total_cents);
      status = "divergente";
    }
    await updateOrder(ref, { status, payment_id: String(pay.id), payment_type: pay.payment_type_id || null, mp_status: pay.status, updated_at: new Date().toISOString() });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("Erro no webhook:", e.message);
    return res.status(500).json({ error: "Falha ao processar." }); // o Mercado Pago tenta de novo
  }
};
