export default {
  fetch(request, env) {
    if (new URL(request.url).pathname === '/api/health') {
      return Response.json({ ok:true, game:'all-ways-luck' });
    }
    return env.ASSETS.fetch(request);
  },
};
