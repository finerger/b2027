'use strict';
// Obsah ve složce enc/ je zašifrovaný (AES-256-GCM, klíč z hesla přes PBKDF2). Bez hesla ho nelze přečíst.
{
const app = document.getElementById('app');
const STORE = 'autoskola-b-klic', ITER = 600000;
const get = async f => { const r = await fetch('enc/' + f, f === 'key.enc' ? {cache: 'no-cache'} : {}); if (!r.ok) throw new Error('net'); return new Uint8Array(await r.arrayBuffer()); };
const dec = (key, b) => crypto.subtle.decrypt({name: 'AES-GCM', iv: b.subarray(0, 12)}, key, b.subarray(12));
const importKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
const store = { // paměť prohlížeče může být vypnutá
  get() { try { return localStorage.getItem(STORE); } catch { return null; } },
  set(v) { try { v === null ? localStorage.removeItem(STORE) : localStorage.setItem(STORE, v); } catch { /* nic */ } },
};
async function derive(password, salt) {
  const p = new TextEncoder().encode(password.normalize('NFKC').trim().toLowerCase());
  const base = await crypto.subtle.importKey('raw', p, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER}, base, 256));
}
async function unlock(raw, {lock, file}) {
  const key = await importKey(await dec(await importKey(raw), lock.subarray(16))); // vyhodí chybu při špatném hesle
  const zip = await dec(key, file);
  const data = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  startApp(data, async name => URL.createObjectURL(new Blob([await dec(key, await get(name + '.enc'))], {type: name.endsWith('.mp4') ? 'video/mp4' : 'image/avif'})),
    () => { store.set(null); location.hash = ''; location.reload(); });
}
function login(file) {
  app.innerHTML = `<header class="hero" style="min-height:100vh"><div class="gantry"><div><h1>Autoškola B</h1><p>Aplikace je jen pro zvané. Zadejte heslo, které jste dostali.</p>
    <form class="login"><label for="pw">Heslo</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required>
    <label class="check"><input id="keep" type="checkbox" checked> Zapamatovat na tomto zařízení</label>
    <button class="btn main">Odemknout</button><p role="alert"></p></form></div></div></header>`;
  const form = app.querySelector('form'), pw = form.querySelector('#pw'), btn = form.querySelector('button'), msg = form.querySelector('[role=alert]');
  pw.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault(); btn.disabled = true; btn.textContent = 'Odemykám…'; msg.textContent = '';
    try {
      const raw = await derive(pw.value, file.lock.subarray(0, 16)), keep = form.querySelector('#keep').checked;
      await unlock(raw, file);
      if (keep) store.set(btoa(String.fromCharCode(...raw)));
    } catch (err) {
      msg.textContent = err.name === 'OperationError' ? 'Heslo nesouhlasí. Zkuste to znovu.' : 'Odemčení se nepovedlo. Aktualizujte prohlížeč a zkuste to znovu.';
      btn.disabled = false; btn.textContent = 'Odemknout'; pw.select();
    }
  });
}
(async () => {
  let file;
  try { const [lock, data] = await Promise.all([get('key.enc'), get('data.enc')]); file = {lock, file: data}; } catch { app.innerHTML = '<p class="wrap">Aplikaci se nepodařilo načíst. Zkontrolujte připojení a obnovte stránku.</p>'; return; }
  const saved = store.get();
  if (saved) try { return await unlock(Uint8Array.from(atob(saved), c => c.charCodeAt(0)), file); } catch { store.set(null); }
  login(file);
})();
}
