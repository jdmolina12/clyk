import {validProof} from '../lib/antibot.mjs';
import {allowAction,clientIp} from '../lib/account-security.mjs';
import { cleanSubmission, surveyVersion } from '../public/encuesta/schema.js';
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
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json' || !request.body ||
      typeof request.body !== 'object' || Array.isArray(request.body)) {
    return response.status(400).json({ error: 'Formato inválido.' });
  }
  if (Number(request.headers['content-length']) > 12000 || Buffer.byteLength(JSON.stringify(request.body)) > 12000) {
    return response.status(413).json({ error: 'La respuesta es demasiado extensa.' });
  }

  if(!allowAction('survey',clientIp(request)).ok)return response.status(429).json({error:'Intenta más tarde.'});
  if(!await validProof(request.body.proof,'survey',clientIp(request)))return response.status(400).json({error:'Verifica el formulario.'});
  const { id, answers, version, source, companyWebsite } = request.body;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
      version !== surveyVersion || companyWebsite || !answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return response.status(400).json({ error: 'Formato inválido.' });
  }
  let body;
  try {
    body = JSON.stringify({
      id, version, answers: cleanSubmission(answers, version),
      source: ['campo', 'whatsapp'].includes(source) ? source : 'directo'
    });
  } catch {
    return response.status(400).json({ error: 'Revisa las respuestas e inténtalo de nuevo.' });
  }

  try {
    const target = new URL(storageOrigin);
    if (target.protocol !== 'https:' || target.origin !== storageOrigin) {
      return response.status(503).json({ error: 'Servicio no disponible.' });
    }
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
