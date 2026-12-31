// A file of its own, because the security policy allows no scripts inside the page.
// The document is only for super admins: this signs in with the cookie of the website, like every page of it does.
const place = document.getElementById('docs');
function say(text, link, address) {
  const p = Object.assign(document.createElement('p'), { className: 'say', textContent: `${text} ` });
  if (link) p.append(Object.assign(document.createElement('a'), { href: address, textContent: link }));
  place.replaceChildren(p);
}
const read = async (address, options) => {
  const res = await fetch(address, options);
  if (!res.ok) throw Object.assign(new Error(address), { status: res.status });
  return res.json();
};

async function start() {
  say('Loading the documentation…');
  try {
    const { accessToken } = (await read('/api/auth/refresh', { method: 'POST' })).data;
    const spec = await read('/api/openapi.json', { headers: { Authorization: `Bearer ${accessToken}` } });
    place.replaceChildren();
    const ui = window.SwaggerUIBundle({
      spec,
      dom_id: '#docs',
      deepLinking: true,
      docExpansion: 'none',
      defaultModelsExpandDepth: -1,
      displayRequestDuration: true,
      filter: true,
      // Otherwise the page would ask a server of Swagger's to check the document.
      validatorUrl: null,
      onComplete: () => ui.preauthorizeApiKey('accessToken', accessToken),
    });
  } catch (error) {
    if (error.status === 401) say('The API documentation is only for the admin.', 'Sign in as admin', '/login?next=/api/docs');
    else if (error.status === 403) say('The API documentation is only for the admin. You are signed in with another account.', 'Back to the website', '/');
    else say('The documentation could not be loaded.', 'Try again', '/api/docs');
  }
}
start();
