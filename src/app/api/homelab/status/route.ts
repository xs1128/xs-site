import { dashboardLogos, parseHomelabSnapshot } from '@/lib/homelab-status';

// Shape only: parseHomelabSnapshot validates the values.
interface UptimeFeed {
  machine: { stale: boolean; bootedAt: string };
  services: {
    name: string;
    stale: boolean;
    uptime24h: number;
    responseTimeMs: number;
  }[];
}

export async function GET() {
  try {
    const options = {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    } as const;
    const [response, html, uptime] = await Promise.all([
      fetch('https://homelab.xsooi.com/services.json', options),
      fetch('https://homelab.xsooi.com/', options)
        .then((response) => (response.ok ? response.text() : ''))
        .catch(() => ''),
      fetch('https://homelab.xsooi.com/api/uptime', {
        ...options,
        signal: AbortSignal.timeout(3000),
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((feed: UptimeFeed) => ({
          bootedAt: feed.machine.stale ? undefined : feed.machine.bootedAt,
          services: new Map(
            feed.services
              .filter((service) => !service.stale)
              .map(({ name, uptime24h, responseTimeMs }) => [
                name,
                { uptime24h, responseTimeMs },
              ]),
          ),
        }))
        .catch(() => null),
    ]);
    if (!response.ok)
      throw new Error(`Status feed returned ${response.status}`);
    const feed = await response.json();
    const snapshot = parseHomelabSnapshot({
      ...feed,
      bootedAt: uptime?.bootedAt,
      services: feed.services?.map((service: { name: string }) => ({
        ...service,
        ...uptime?.services.get(service.name),
      })),
    });
    const logos = dashboardLogos(html);
    snapshot.services = snapshot.services.map((service) => ({
      ...service,
      logo: logos.get(service.url) ?? service.logo,
    }));
    return Response.json(snapshot, {
      // Shared at the edge, so many open tabs cost the Mac mini one check.
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' },
    });
  } catch (error) {
    console.error('Homelab status failed:', error);
    return Response.json(
      { error: 'The homelab status could not be refreshed.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
