/* Home page logic: parse usernames, handle file upload, navigate to arena */
(function(){
  const usernamesEl = document.getElementById('usernames');
  const fileInput = document.getElementById('fileInput');
  const startBtn = document.getElementById('startBtn');
  const demoBtn = document.getElementById('demoBtn');

  function parseUsernames(text) {
    return Array.from(new Set(
      text
        .split(/[\n,]/g)
        .map(s => s.trim().replace(/^@+/, ''))
        .filter(Boolean)
    ));
  }

  function toQuery(names) {
    const params = new URLSearchParams();
    params.set('u', names.join(','));
    return 'arena.html?' + params.toString();
  }

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const names = parseUsernames(text);
    usernamesEl.value = names.join(', ');
  });

  startBtn?.addEventListener('click', () => {
    const names = parseUsernames(usernamesEl.value);
    if (names.length < 2) {
      alert('En az 2 kullanıcı adı giriniz.');
      return;
    }
    window.location.href = toQuery(names.slice(0, 16));
  });

  demoBtn?.addEventListener('click', () => {
    const demo = ['elonmusk','sama','naval','pmarca','levelsio','a16z','notch','mrbeast'];
    usernamesEl.value = demo.join(', ');
  });
})();



