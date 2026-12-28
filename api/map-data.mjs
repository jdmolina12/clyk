const provider = 'https://tiles.openfreemap.org';
const sourcePattern = /^\/planet\/[0-9]{8}_[0-9]{6}_[a-z0-9_-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/;
const tilePattern = /^\/planet\/[0-9]{8}_[0-9]{6}_[a-z0-9_-]+\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.pbf$/;
const fontPattern = /^\/fonts\/Noto Sans (Regular|Bold)\/(\d{1,5})-(\d{1,5})\.pbf$/;

function validResource(path) {
  const tile = tilePattern.exec(path);
  if (tile) {
    const [, zoom, x, y] = tile.map(Number);
    return zoom <= 14 && x < 2 ** zoom && y < 2 ** zoom;
  }
  const font = fontPattern.exec(path);
  if (!font) return false;
  const start = Number(font[2]);
  return start % 256 === 0 && Number(font[3]) === start + 255 && start < 65536;
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).end();
  }
  const path = request.query?.resource;
  if (typeof path !== 'string' || (path !== '/planet' && !validResource(path))) {
    return response.status(404).end();
  }
  try {
    const upstream = await fetch(provider + path, {
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (upstream.status === 404) return response.status(404).end();
    if (!upstream.ok) return response.status(503).end();
    if (path === '/planet') {
      const metadata = await upstream.json();
      const tiles = (metadata.tiles || []).filter(url =>
        typeof url === 'string' && url.startsWith(provider) && sourcePattern.test(url.slice(provider.length))
      ).map(url => '/api/map-data?resource=' + url.slice(provider.length));
      if (!tiles.length) return response.status(503).end();
      response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
      return response.json({...metadata, tiles});
    }
    const content = Buffer.from(await upstream.arrayBuffer());
    if (!content.length || content.length > 4 * 1024 * 1024) return response.status(503).end();
    response.setHeader('Content-Type', 'application/x-protobuf');
    response.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
    return response.status(200).send(content);
  } catch {
    return response.status(503).end();
  }
}
