export async function countVisit(kv: Deno.Kv): Promise<number> {
  const visits = ((await kv.get<number>(['visits'])).value ?? 0) + 1;
  await kv.set(['visits'], visits);
  return visits;
}

export async function resetVisits(kv: Deno.Kv): Promise<void> {
  await kv.delete(['visits']);
}
