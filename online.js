/* Online game logic: WebSocket connection, player management, game state sync */
(function(){
  const playerNameEl = document.getElementById('playerName');
  const joinOnlineBtn = document.getElementById('joinOnlineBtn');
  const onlineCountEl = document.getElementById('onlineCount');
  const gameStatusEl = document.getElementById('gameStatus');
  const countdownEl = document.getElementById('countdown');

  let ws = null;
  let playerId = null;
  let gameState = {
    status: 'waiting', // waiting, countdown, playing, ended
    players: [],
    countdown: 0,
    gameId: null
  };

  // WebSocket connection
  function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      updateGameStatus('Bağlandı', 'status-waiting');
    };
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      handleWebSocketMessage(data);
    };
    
    ws.onclose = () => {
      console.log('WebSocket disconnected');
      updateGameStatus('Bağlantı kesildi', 'status-ended');
      // Try to reconnect after 3 seconds
      setTimeout(connectWebSocket, 3000);
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      updateGameStatus('Bağlantı hatası', 'status-ended');
    };
  }

  function handleWebSocketMessage(data) {
    switch (data.type) {
      case 'playerJoined':
        gameState.players = data.players;
        updateOnlineCount();
        break;
        
      case 'playerLeft':
        gameState.players = data.players;
        updateOnlineCount();
        break;
        
      case 'gameStart':
        gameState.status = 'countdown';
        gameState.countdown = data.countdown;
        gameState.gameId = data.gameId;
        updateGameStatus('Oyun başlıyor...', 'status-countdown');
        startCountdown();
        break;
        
      case 'gameState':
        gameState = { ...gameState, ...data.state };
        updateGameStatus('Oyun devam ediyor', 'status-playing');
        break;
        
      case 'gameEnd':
        gameState.status = 'ended';
        updateGameStatus('Oyun bitti', 'status-ended');
        if (data.winner) {
          showWinner(data.winner);
        }
        break;
        
      case 'error':
        alert(data.message);
        break;
    }
  }

  function updateOnlineCount() {
    onlineCountEl.textContent = gameState.players.length;
  }

  function updateGameStatus(status, className = '') {
    gameStatusEl.textContent = status;
    gameStatusEl.className = `value ${className}`;
  }

  function startCountdown() {
    const updateCountdown = () => {
      if (gameState.countdown > 0) {
        countdownEl.textContent = `${gameState.countdown}s`;
        gameState.countdown--;
        setTimeout(updateCountdown, 1000);
      } else {
        countdownEl.textContent = 'Başladı!';
        // Redirect to arena
        window.location.href = `arena.html?online=true&gameId=${gameState.gameId}&playerId=${playerId}`;
      }
    };
    updateCountdown();
  }

  function showWinner(winner) {
    // Show winner notification
    const notification = document.createElement('div');
    notification.className = 'winner-notification';
    notification.innerHTML = `
      <div class="winner-content">
        <h3>🏆 Kazanan: @${winner.username}</h3>
        <p>Oyun bitti!</p>
      </div>
    `;
    document.body.appendChild(notification);
    
    setTimeout(() => {
      notification.remove();
    }, 5000);
  }

  function joinOnlineGame() {
    const playerName = playerNameEl.value.trim();
    if (!playerName) {
      alert('Lütfen kullanıcı adınızı girin');
      return;
    }
    
    if (playerName.length < 2) {
      alert('Kullanıcı adı en az 2 karakter olmalı');
      return;
    }
    
    // Check if already joined
    if (playerId) {
      alert('Zaten oyuna katıldınız!');
      return;
    }
    
    // Generate unique player ID
    playerId = 'player_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    // Send join request
    ws.send(JSON.stringify({
      type: 'join',
      playerId: playerId,
      username: playerName
    }));
    
    joinOnlineBtn.textContent = 'Katıldı';
    joinOnlineBtn.disabled = true;
    playerNameEl.disabled = true;
  }

  // Event listeners
  joinOnlineBtn?.addEventListener('click', joinOnlineGame);
  
  playerNameEl?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      joinOnlineGame();
    }
  });

  // Initialize
  connectWebSocket();
})();
