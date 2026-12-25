export function echo(request: Request): Response {
  const { socket, response } = Deno.upgradeWebSocket(request);
  socket.addEventListener('message', event => socket.send(event.data));
  return response;
}
