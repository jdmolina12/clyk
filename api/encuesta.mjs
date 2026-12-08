const storageOrigin = process.env.CLYK_SURVEY_STORAGE_ORIGIN || 'https://clyk-encuesta-panama.super-venus-6304.chatgpt.site';
const officialOrigin = process.env.CLYK_PUBLIC_ORIGIN || 'https://clyk-sigma.vercel.app';

export default async function submitSurvey(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Método no disponible.' });
  }
  if (request.headers.origin !== officialOrigin) {
    return response.status(403).json({ error: 'Abre la encuesta desde la web oficial de Clyk.' });
  }
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json') || !request.body ||
      typeof request.body !== 'object' || Array.isArray(request.body)) {
    return response.status(400).json({ error: 'Formato inválido.' });
  }
  const body = JSON.stringify(request.body);
  if (Buffer.byteLength(body) > 12000) {
    return response.status(413).json({ error: 'La respuesta es demasiado extensa.' });
  }

  try {
    const upstream = await fetch(storageOrigin + '/api/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: storageOrigin },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    const result = await upstream.json();
    if (upstream.ok && result.ok === true) return response.status(200).json({ ok: true });
    if (upstream.status === 400 && typeof result.error === 'string') {
      return response.status(400).json({ error: 'Revisa las respuestas e inténtalo de nuevo.' });
    }
  } catch {
    return response.status(503).json({ error: 'No pudimos conectar con el registro de Clyk. Inténtalo de nuevo.' });
  }
  return response.status(503).json({ error: 'El registro de Clyk no está disponible por el momento.' });
}
