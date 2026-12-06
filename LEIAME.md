# Da Roça: loja com Mercado Pago (versão simples, sem banco de dados)

## Como funciona
1. O cliente monta o carrinho e preenche os dados da entrega.
2. `POST /api/orders` confere tudo, usa o preço do servidor (R$ 35,00 por pacote) e cria o pagamento no Mercado Pago.
3. O cliente paga na página do Mercado Pago (Pix, débito ou crédito) e volta para `sucesso.html`, `pendente.html` ou `erro.html`.
4. **Onde ver os pedidos:** no Mercado Pago, em Seu negócio > Detalhe das vendas. O endereço de entrega e o telefone aparecem na descrição do produto, e o número do pedido (`DR-...`) aparece como referência externa. O Mercado Pago também manda e-mail de cada venda.

## Colocar no ar na Vercel
1. Descompacte o ZIP e envie **os arquivos de dentro** para a raiz de um repositório no GitHub. Na raiz devem aparecer direto `api`, `public`, `lib`, `vercel.json` e `package.json`. Importe o repositório na Vercel (não precisa mexer em build).
2. Em Settings > Environment Variables, crie só estas duas, marcadas para **Production**:
   - `MP_ACCESS_TOKEN`: Access Token de produção do Mercado Pago (mercadopago.com.br/developers > Suas integrações > Credenciais de produção)
   - `SITE_URL`: endereço do site, por exemplo `https://da-roca-loja-8.vercel.app` (ou seu domínio próprio)
3. **Se você criou `SUPABASE_URL` e `SUPABASE_SECRET_KEY` antes, pode apagar as duas.** O site funciona sem elas.
4. Deployments > Redeploy. Variáveis novas só valem depois de um novo deploy.
5. Domínio próprio: Settings > Domains. Depois atualize `SITE_URL`.

## Teste antes de vender
Faça um pedido, pague um valor real pequeno ou use as contas de teste do Mercado Pago, e confira em Detalhe das vendas se a venda aparece com o endereço.

## Se aparecer erro ao ir para o pagamento
A mensagem traz um código:
- `ENV-...`: falta a variável citada na Vercel (ou ela não está em Production). Crie e faça Redeploy.
- `MP-401`: Access Token inválido ou revogado. Gere um novo no Mercado Pago e atualize na Vercel.
- `MP-400`: o Mercado Pago recusou os dados. Veja o motivo em Deployments > Logs.
- `HTTP-404`: a rota `/api/orders` não existe no deploy (arquivos fora da raiz do repositório).

## Banco de dados e webhook (opcional, para mais tarde)
Com `SUPABASE_URL` e `SUPABASE_SECRET_KEY` (veja `supabase/schema.sql`) e `MP_WEBHOOK_SECRET`, a loja guarda os pedidos e confirma o status do pagamento automaticamente pelo webhook. A `SUPABASE_URL` deve ser só `https://seuprojeto.supabase.co`. Sem essas variáveis, nada disso é usado.

## O que ainda falta
Painel administrativo, frete pelo Melhor Envio (por enquanto o site não cobra frete), WhatsApp (`CONFIG.whatsapp` em `public/index.html`), revisão das políticas e Meta Pixel.
