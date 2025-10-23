/* Arena game: DOM-based movement, collisions, boosts, winner detection */
(function(){
  const arenaEl = document.getElementById('arena');
  const winnerOverlay = document.getElementById('winnerOverlay');
  const winnerImg = document.getElementById('winnerImg');
  const winnerName = document.getElementById('winnerName');
  const shareBtn = document.getElementById('shareBtn');
  const restartBtn = document.getElementById('restartBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const stateLabel = document.getElementById('stateLabel');
  const countLabel = document.getElementById('countLabel');
  const muteBtn = document.getElementById('muteBtn');

  const params = new URLSearchParams(window.location.search);
  const isOnline = params.get('online') === 'true';
  const gameId = params.get('gameId');
  const playerId = params.get('playerId');
  
  let usernames = [];
  if (isOnline) {
    // Online mode - usernames will be loaded from WebSocket
    usernames = [];
  } else {
    // Local mode
    usernames = (params.get('u') || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 16);
  }

  const ARENA_PADDING = 20;
  const PLAYER_RADIUS = 32; // avatar 64px
  const DAMAGE_ON_HIT = 6;
  const BASE_SPEED = 0.3; // px/ms (faster movement)
  const ENERGY_BOOST = 1.9;
  const ENERGY_TIME = 2000; // ms
  const ENERGY_BOOST_VISUAL = 1.1; // temporary avatar scale when energized
  const BOOST_INTERVAL = 1800; // ms
  const BOOST_RADIUS = 14; // 28px element
  const MAX_BOOSTS_BASE = 5;

  /** @type {Array<{username:string, img:string, hp:number, x:number, y:number, vx:number, vy:number, speed:number, alive:boolean, el:HTMLElement, hpFill:HTMLElement, energyUntil:number}>} */
  const players = [];
  /** @type {Array<{type:'health'|'poison'|'energy', x:number, y:number, el:HTMLElement}>} */
  const boosts = [];

  function avatarUrl(username){
    return `https://unavatar.io/twitter/${encodeURIComponent(username)}`;
  }

  function rand(min, max) { return Math.random() * (max - min) + min; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.hypot(dx, dy); }

  function createPlayer(username){
    const el = document.createElement('div');
    el.className = 'player';

    const img = document.createElement('img');
    img.className = 'avatar';
    img.alt = username;
    img.src = avatarUrl(username);

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = `@${username}`;

    const hpBar = document.createElement('div');
    hpBar.className = 'hp-bar';
    const hpFill = document.createElement('div');
    hpFill.className = 'hp-fill';
    hpBar.appendChild(hpFill);

    // Order: HP bar on top, then avatar, then name
    el.appendChild(hpBar);
    el.appendChild(img);
    el.appendChild(name);
    arenaEl.appendChild(el);

    const rect = arenaEl.getBoundingClientRect();
    const x = rand(ARENA_PADDING + PLAYER_RADIUS, rect.width - ARENA_PADDING - PLAYER_RADIUS);
    const y = rand(ARENA_PADDING + PLAYER_RADIUS, rect.height - ARENA_PADDING - PLAYER_RADIUS);
    const angle = rand(0, Math.PI * 2);
    const speed = BASE_SPEED * rand(0.8, 1.2);
    const vx = Math.cos(angle);
    const vy = Math.sin(angle);

    const p = { username, img: img.src, hp: 100, x, y, vx, vy, speed, alive: true, el, hpFill, energyUntil: 0 };
    players.push(p);
    return p;
  }

  function createBoost(){
    const types = ['health','poison','energy'];
    const type = types[Math.floor(Math.random() * types.length)];
    const rect = arenaEl.getBoundingClientRect();
    const x = rand(ARENA_PADDING + BOOST_RADIUS, rect.width - ARENA_PADDING - BOOST_RADIUS);
    const y = rand(ARENA_PADDING + BOOST_RADIUS, rect.height - ARENA_PADDING - BOOST_RADIUS);
    const el = document.createElement('div');
    el.className = `boost ${type}`;
    el.textContent = type === 'health' ? '💖' : type === 'poison' ? '☠️' : '⚡';
    arenaEl.appendChild(el);
    const driftAngle = Math.random() * Math.PI * 2;
    const driftSpeed = (Math.random() * 0.04) + 0.02; // px/ms
    const b = { type, x, y, el, driftAngle, driftSpeed };
    boosts.push(b);
    positionBoost(b);
  }

  function positionPlayer(p){
    const tx = p.x - PLAYER_RADIUS;
    const ty = p.y - PLAYER_RADIUS - 22; // visual centering with HP above
    const now = performance.now();
    const scale = now < p.energyUntil ? ENERGY_BOOST_VISUAL : 1;
    p.el.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }
  function positionBoost(b){
    b.el.style.transform = `translate(${b.x - BOOST_RADIUS}px, ${b.y - BOOST_RADIUS}px)`;
  }

  function updateHp(p){
    const width = clamp(p.hp, 0, 100);
    p.hpFill.style.transform = `scaleX(${width/100})`;
  }

  function tick(dt){
    const rect = arenaEl.getBoundingClientRect();
    const now = performance.now();

    // Move players
    for (const p of players) {
      if (!p.alive) continue;
      const speedMul = now < p.energyUntil ? ENERGY_BOOST : 1;
      p.x += p.vx * p.speed * speedMul * dt;
      p.y += p.vy * p.speed * speedMul * dt;

      // bounce on walls
      if (p.x < ARENA_PADDING + PLAYER_RADIUS) { p.x = ARENA_PADDING + PLAYER_RADIUS; p.vx *= -1; }
      if (p.x > rect.width - ARENA_PADDING - PLAYER_RADIUS) { p.x = rect.width - ARENA_PADDING - PLAYER_RADIUS; p.vx *= -1; }
      if (p.y < ARENA_PADDING + PLAYER_RADIUS) { p.y = ARENA_PADDING + PLAYER_RADIUS; p.vy *= -1; }
      if (p.y > rect.height - ARENA_PADDING - PLAYER_RADIUS) { p.y = rect.height - ARENA_PADDING - PLAYER_RADIUS; p.vy *= -1; }

      positionPlayer(p);
    }

    // drift boosts gently and bounce on bounds
    for (const b of boosts) {
      b.x += Math.cos(b.driftAngle) * b.driftSpeed * dt;
      b.y += Math.sin(b.driftAngle) * b.driftSpeed * dt;
      if (b.x < ARENA_PADDING + BOOST_RADIUS || b.x > rect.width - ARENA_PADDING - BOOST_RADIUS) b.driftAngle = Math.PI - b.driftAngle;
      if (b.y < ARENA_PADDING + BOOST_RADIUS || b.y > rect.height - ARENA_PADDING - BOOST_RADIUS) b.driftAngle = -b.driftAngle;
      b.x = clamp(b.x, ARENA_PADDING + BOOST_RADIUS, rect.width - ARENA_PADDING - BOOST_RADIUS);
      b.y = clamp(b.y, ARENA_PADDING + BOOST_RADIUS, rect.height - ARENA_PADDING - BOOST_RADIUS);
      positionBoost(b);
    }

    // player collisions
    for (let i = 0; i < players.length; i++){
      const a = players[i]; if (!a.alive) continue;
      for (let j = i+1; j < players.length; j++){
        const b = players[j]; if (!b.alive) continue;
        const d = dist(a.x, a.y, b.x, b.y);
        const sumR = PLAYER_RADIUS * 2;
        if (d < sumR * 0.95) {
          a.hp -= DAMAGE_ON_HIT;
          b.hp -= DAMAGE_ON_HIT;
          // Separate overlapped players proportionally
          const nx = (a.x - b.x) / (d || 1);
          const ny = (a.y - b.y) / (d || 1);
          const penetration = (sumR - d) * 0.5;
          a.x += nx * penetration; a.y += ny * penetration;
          b.x -= nx * penetration; b.y -= ny * penetration;
          // Elastic bounce for equal mass: reflect velocity along collision normal
          const rvx = a.vx - b.vx;
          const rvy = a.vy - b.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 0.9; // bouncy
            const impulse = -(1 + restitution) * velAlongNormal / 2; // equal mass split
            const ix = impulse * nx;
            const iy = impulse * ny;
            a.vx += ix; a.vy += iy;
            b.vx -= ix; b.vy -= iy;
          }
          // FX + audio
          impactFX((a.x + b.x)/2, (a.y + b.y)/2);
          hitClass(a); hitClass(b);
          playHit();
          updateHp(a); updateHp(b);
          if (a.hp <= 0 && a.alive) { a.alive = false; }
          if (b.hp <= 0 && b.alive) { b.alive = false; }
        }
      }
    }

    // boost collisions
    for (let bi = boosts.length - 1; bi >= 0; bi--) {
      const boost = boosts[bi];
      let consumedBy = null;
      for (const p of players) {
        if (!p.alive) continue;
        if (dist(p.x, p.y, boost.x, boost.y) < PLAYER_RADIUS + BOOST_RADIUS) {
          consumedBy = p; break;
        }
      }
      if (consumedBy) {
        if (boost.type === 'health') { consumedBy.hp = clamp(consumedBy.hp + 20, 0, 100); playHeal(); }
        else if (boost.type === 'poison') { consumedBy.hp = clamp(consumedBy.hp - 20, 0, 100); playPoison(); }
        else if (boost.type === 'energy') { consumedBy.energyUntil = performance.now() + ENERGY_TIME; playEnergy(); }
        updateHp(consumedBy);
        boost.el.remove();
        boosts.splice(bi, 1);
        if (consumedBy.hp <= 0 && consumedBy.alive) { consumedBy.alive = false; }
      }
    }

    // remove dead players from DOM and state
    for (let pi = players.length - 1; pi >= 0; pi--) {
      const p = players[pi];
      if (!p.alive) {
        p.el.remove();
        players.splice(pi, 1);
      }
    }
    updateCountLabel();

    // check winner
    if (players.length <= 1) {
      endGame(players[0] || null);
      return false;
    }
    return true;
  }

  let last = 0, rafId = 0, boostTimer = 0;
  function loop(ts){
    if (!last) last = ts;
    const dt = ts - last; // ms
    last = ts;
    boostTimer += dt;
    const cont = tick(dt);
    if (boostTimer > BOOST_INTERVAL) {
      boostTimer = 0;
      const desiredBoosts = Math.min(10, Math.floor(MAX_BOOSTS_BASE + Math.sqrt(players.length)));
      if (boosts.length < desiredBoosts) createBoost();
    }
    if (cont) rafId = requestAnimationFrame(loop);
  }

  function start(){
    stateLabel.textContent = 'running';
    // ensure audio is ready and resumed
    try { ensureAudio(); audioCtx?.resume?.(); } catch(e){}
    
    if (isOnline) {
      // Online mode - connect to WebSocket and wait for game data
      connectToOnlineGame();
    } else {
      // Local mode - create players immediately
      if (usernames.length < 2) {
        // fallback demo
        usernames.push('elonmusk','sama','naval','pmarca');
      }
      resizeArenaByPlayers(usernames.length);
      for (const u of usernames) createPlayer(u);
      // initial position paint
      players.forEach(p => { positionPlayer(p); updateHp(p); });
      updateCountLabel();
      last = 0; boostTimer = 0; rafId = requestAnimationFrame(loop);
    }
  }

  function connectToOnlineGame() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    const ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      console.log('Connected to online game');
      // Send join game request
      ws.send(JSON.stringify({
        type: 'joinGame',
        gameId: gameId,
        playerId: playerId
      }));
    };
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      handleOnlineGameMessage(data);
    };
    
    ws.onclose = () => {
      console.log('Disconnected from online game');
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }

  function handleOnlineGameMessage(data) {
    switch (data.type) {
      case 'gameStart':
        // Create players from server data
        usernames = data.players.map(p => p.username);
        resizeArenaByPlayers(usernames.length);
        for (const u of usernames) createPlayer(u);
        players.forEach(p => { positionPlayer(p); updateHp(p); });
        updateCountLabel();
        last = 0; boostTimer = 0; rafId = requestAnimationFrame(loop);
        break;
        
      case 'gameState':
        // Sync game state with server
        syncGameState(data.state);
        break;
        
      case 'gameEnd':
        endGame(data.winner);
        break;
    }
  }

  function syncGameState(state) {
    // Sync player positions and states with server
    for (let i = 0; i < players.length && i < state.players.length; i++) {
      const player = players[i];
      const serverPlayer = state.players[i];
      if (player && serverPlayer) {
        player.x = serverPlayer.x;
        player.y = serverPlayer.y;
        player.vx = serverPlayer.vx;
        player.vy = serverPlayer.vy;
        player.hp = serverPlayer.hp;
        player.alive = serverPlayer.alive;
        positionPlayer(player);
        updateHp(player);
      }
    }
  }

  function reset(){
    cancelAnimationFrame(rafId);
    for (const p of players) p.el.remove();
    for (const b of boosts) b.el.remove();
    players.length = 0; boosts.length = 0;
    winnerOverlay.classList.add('hidden');
    start();
  }

  function endGame(winner){
    cancelAnimationFrame(rafId);
    stateLabel.textContent = 'ended';
    if (winner) {
      winnerOverlay.classList.remove('hidden');
      winnerImg.src = avatarUrl(winner.username);
      winnerName.textContent = '@' + winner.username;
      const text = encodeURIComponent(`I won the ArenaBattle! 🏆 @${winner.username}`);
      const url = encodeURIComponent(location.href.split('?')[0]);
      shareBtn.href = `https://x.com/intent/tweet?text=${text}&url=${url}`;
      confettiBurst();
    }
  }

  restartBtn?.addEventListener('click', reset);
  playAgainBtn?.addEventListener('click', reset);
  muteBtn?.addEventListener('click', () => {
    muted = !muted;
    localStorage.setItem('ab_muted', muted ? '1' : '0');
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  // kickoff
  if (arenaEl) start();

  // --- Dynamic arena sizing by players ---
  function resizeArenaByPlayers(count){
    const baseVh = 60;
    const extra = Math.min(30, Math.floor(Math.sqrt(Math.max(0, count - 4)) * 8));
    const targetVh = baseVh + extra; // up to ~90vh
    arenaEl.style.height = targetVh + 'vh';
  }

  function updateCountLabel(){
    if (!countLabel) return;
    const n = players.length;
    countLabel.textContent = n + (n === 1 ? ' player' : ' players');
  }

  // --- VFX helpers ---
  function hitClass(p){
    p.el.classList.add('hit');
    setTimeout(() => p.el.classList.remove('hit'), 240);
  }
  function impactFX(cx, cy){
    // shake arena
    arenaEl.classList.add('shake');
    setTimeout(() => arenaEl.classList.remove('shake'), 220);
    // sparks
    for (let i = 0; i < 6; i++){
      const s = document.createElement('div');
      s.className = 'spark';
      const dx = (Math.random() * 2 - 1) * 36;
      const dy = (Math.random() * 2 - 1) * 36;
      s.style.setProperty('--dx', dx + 'px');
      s.style.setProperty('--dy', dy + 'px');
      s.style.transform = `translate(${cx - 5}px, ${cy - 5}px)`;
      arenaEl.appendChild(s);
      setTimeout(() => s.remove(), 450);
    }
    // shockwave
    const w = document.createElement('div');
    w.className = 'shockwave';
    w.style.left = cx + 'px';
    w.style.top = cy + 'px';
    arenaEl.appendChild(w);
    setTimeout(() => w.remove(), 560);
  }

  // --- Audio ---
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let audioCtx = null;
  // Force sound ON by default
  let muted = false;
  localStorage.setItem('ab_muted', '0');
  if (muteBtn) {
    muteBtn.setAttribute('aria-pressed', 'false');
    muteBtn.textContent = '🔊';
  }
  function ensureAudio(){ if (!audioCtx) audioCtx = new AudioCtx(); }
  function beep(freq, duration, type='sine', gain=0.06){
    try {
      if (muted) return;
      ensureAudio();
      const ctx = audioCtx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration/1000);
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + duration/1000);
    } catch(e){}
  }
  function sweep(start, end, dur, type='sawtooth', gain=0.05){
    try {
      if (muted) return;
      ensureAudio();
      const ctx = audioCtx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(start, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(end, ctx.currentTime + dur/1000);
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur/1000);
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur/1000);
    } catch(e){}
  }
  function playHit(){
    const base = 180 + Math.random()*80;
    beep(base, 80, 'square', 0.08);
    beep(base/1.6, 120, 'triangle', 0.05);
  }
  function playHeal(){ sweep(660, 1320, 160, 'sine', 0.05); }
  function playPoison(){ sweep(260, 140, 220, 'triangle', 0.05); }
  function playEnergy(){ sweep(440, 880, 180, 'sawtooth', 0.05); }

  // Confetti burst (simple DOM particles)
  function confettiBurst(){
    const rect = arenaEl.getBoundingClientRect();
    const cx = rect.width / 2, cy = rect.height / 2;
    for (let i = 0; i < 24; i++){
      const p = document.createElement('div');
      p.style.position = 'absolute';
      p.style.width = '8px';
      p.style.height = '8px';
      p.style.borderRadius = '2px';
      p.style.background = `hsl(${Math.random()*360}, 80%, 60%)`;
      p.style.transform = `translate(${cx}px, ${cy}px)`;
      p.style.transition = 'transform 700ms cubic-bezier(.2,.7,.2,1), opacity 700ms';
      p.style.opacity = '1';
      arenaEl.appendChild(p);
      const angle = Math.random() * Math.PI * 2;
      const distPx = 140 + Math.random()*120;
      requestAnimationFrame(() => {
        p.style.transform = `translate(${cx + Math.cos(angle)*distPx}px, ${cy + Math.sin(angle)*distPx}px) rotate(${Math.random()*360}deg)`;
        p.style.opacity = '0';
      });
      setTimeout(() => p.remove(), 800);
    }
    // small win sound
    beep(880, 120, 'sine', 0.05);
    beep(1320, 120, 'sine', 0.05);
  }
})();


