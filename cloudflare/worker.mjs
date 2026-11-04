export default {
  async fetch(request, env){
    const url = new URL(request.url);
    // Static assets have no index.html; the asset layer serves quiz.html at /quiz.
    if (url.pathname === "/"){
      return Response.redirect(new URL("/quiz" + url.search, url).toString(), 302);
    }
    return env.ASSETS.fetch(request);
  }
};
