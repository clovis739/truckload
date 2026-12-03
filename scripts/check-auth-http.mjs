import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:3107';
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname), 'This check only targets local previews');
for (const path of ['/login', '/forgot-password', `/reset-password/${'a'.repeat(64)}`, '/dashboard', '/dashboard/orders/export']) {
  // Simulate the trusted local TLS proxy; production correctly redirects plain HTTP to HTTPS.
  const response = await fetch(new URL(path, base), { headers: { 'x-forwarded-proto': 'https' }, redirect: 'manual', signal: AbortSignal.timeout(45000) });
  const html = await response.text();
  assert.equal(response.status, path.startsWith('/dashboard') ? 404 : 200, path);
  if (path.startsWith('/dashboard')) {
    const cache = response.headers.get('cache-control') || '';
    assert.ok(cache.includes('private') && cache.includes('no-store'), 'Admin responses remain private and uncached');
  }
  else assert.ok(html.includes('<form'), `${path} renders its form`);
  console.log(`${path}: ${response.status}; ${html.length} bytes`);
}
console.log('Built app HTTP checks passed: auth forms render, anonymous admin pages and exports are hidden. No forms were submitted.');
