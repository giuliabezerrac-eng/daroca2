// O número do pedido vem na URL, mas o STATUS vem do nosso servidor (que o recebe do Mercado Pago pelo webhook).
const q = new URLSearchParams(location.search);
const ref = (q.get("external_reference") || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 30);
const T = { aprovado: "Pagamento confirmado. Vamos preparar o seu pedido.", aguardando: "Aguardando a confirmação do pagamento…",
  pendente: "Pagamento em análise. Avisaremos quando for confirmado.", recusado: "O pagamento foi recusado. Você pode tentar de novo.",
  cancelado: "O pagamento foi cancelado.", reembolsado: "O pagamento foi reembolsado.", divergente: "Encontramos uma diferença no valor. Fale com a gente pelo WhatsApp.",
  desconhecido: "Não conseguimos consultar o status agora. O Mercado Pago envia a confirmação do pagamento por e-mail.",
  "sem-banco": "O Mercado Pago envia a confirmação do pagamento para o seu e-mail. Em caso de dúvida, fale com a gente pelo WhatsApp." };
if (document.body.dataset.limpar) { try { localStorage.removeItem("daroca-cart"); } catch (e) {} }
if (ref) {
  document.getElementById("ref").hidden = false; document.getElementById("refn").textContent = ref;
  let n = 0;
  const check = async () => {
    try {
      const r = await fetch("/api/order-status?ref=" + encodeURIComponent(ref)); const j = await r.json();
      document.getElementById("st").textContent = T[j.status] || "";
      if ((j.status === "aguardando" || j.status === "pendente") && ++n < 15) setTimeout(check, 4000);
    } catch (e) { document.getElementById("st").textContent = "Não foi possível consultar o status agora."; }
  };
  check();
}
