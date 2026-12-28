// Exemplo de Vercel Function (Node.js) para trocar o "code" do OAuth do Strava
// por um access_token, SEM expor o Client Secret no navegador.
//
// Deploy: coloque este arquivo em /api/strava-proxy.js num projeto Vercel,
// configure a env var STRAVA_CLIENT_SECRET no painel da Vercel, e aponte
// o campo "URL do proxy" da tela de Configuração do app para a URL pública
// desta function (ex.: https://seu-projeto.vercel.app/api/strava-proxy).
//
// Equivalente em Cloudflare Workers: mesma lógica, trocando a assinatura
// do handler por `export default { async fetch(request, env) { ... } }`.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido' });
    return;
  }

  const { code, clientId } = req.body;
  if (!code || !clientId) {
    res.status(400).json({ error: 'code e clientId são obrigatórios' });
    return;
  }

  const resp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
    }),
  });

  if (!resp.ok) {
    res.status(resp.status).json({ error: 'Falha ao trocar código por token junto ao Strava.' });
    return;
  }

  const dados = await resp.json();
  res.status(200).json({
    access_token: dados.access_token,
    refresh_token: dados.refresh_token,
    expires_at: dados.expires_at,
  });
}
