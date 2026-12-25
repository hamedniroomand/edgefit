import { echo } from '@/echo.ts';
import { countVisit, resetVisits } from '@/visits.ts';

const kv = await Deno.openKv();

Deno.cron('reset visits', '0 3 * * *', () => resetVisits(kv));

Deno.serve(async request => {
  if (request.headers.get('upgrade') === 'websocket') {
    return echo(request);
  }
  const greeting = Deno.env.get('GREETING') ?? 'Hello';
  const page = await Deno.readTextFile('./page.html');
  const visits = await countVisit(kv);
  return new Response(`${page}<p>${greeting}, visitor ${visits}</p>`, {
    headers: { 'content-type': 'text/html' },
  });
});
