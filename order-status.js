// GET /api/order-status?ref=DR-XXXX -> { status }  (só o status, nenhum dado pessoal)
const { getOrder, enabled } = require("../lib/db");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!enabled()) return res.status(200).json({ status: "sem-banco" });
  const ref = String((req.query && req.query.ref) || "");
  if (!/^DR-[A-Z0-9]{6,20}$/.test(ref)) return res.status(400).json({ error: "Pedido inválido." });
  try {
    const o = await getOrder(ref, "status");
    return res.status(200).json({ status: o ? o.status : "desconhecido" });
  } catch (e) { console.error("order-status:", e.message); return res.status(500).json({ error: "Erro ao consultar." }); }
};
