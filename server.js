const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Serve static files
app.use(express.static('.'));

// Game state management
class GameManager {
  constructor() {
    this.games = new Map();
    this.players = new Map();
    this.gameTimers = new Map();
  }

  createGame() {
    const gameId = 'game_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    const game = {
      id: gameId,
      players: [],
      status: 'waiting', // waiting, countdown, playing, ended
      countdown: 0,
      startTime: null,
      lastActivity: Date.now()
    };
    this.games.set(gameId, game);
    return game;
  }

  joinGame(gameId, playerId, username, ws) {
    const game = this.games.get(gameId);
    if (!game) return false;

    // Check if player already joined
    if (this.players.has(playerId)) {
      return false;
    }

    const player = {
      id: playerId,
      username: username,
      ws: ws,
      joinedAt: Date.now()
    };

    game.players.push(player);
    this.players.set(playerId, { gameId, player });

    // Broadcast player joined
    this.broadcastToGame(gameId, {
      type: 'playerJoined',
      players: game.players.map(p => ({ id: p.id, username: p.username }))
    });

    // Start countdown if enough players and not already started
    if (game.players.length >= 2 && game.status === 'waiting') {
      this.startGameCountdown(gameId);
    }

    return true;
  }

  startGameCountdown(gameId) {
    const game = this.games.get(gameId);
    if (!game || game.status !== 'waiting') return;

    game.status = 'countdown';
    game.countdown = 30; // 30 seconds countdown

    const countdownInterval = setInterval(() => {
      game.countdown--;
      
      this.broadcastToGame(gameId, {
        type: 'gameStart',
        countdown: game.countdown,
        gameId: gameId,
        players: game.players.map(p => ({ id: p.id, username: p.username }))
      });

      if (game.countdown <= 0) {
        clearInterval(countdownInterval);
        this.startGame(gameId);
      }
    }, 1000);

    this.gameTimers.set(gameId, countdownInterval);
  }

  startGame(gameId) {
    const game = this.games.get(gameId);
    if (!game) return;

    game.status = 'playing';
    game.startTime = Date.now();

    // Start game loop
    this.startGameLoop(gameId);
  }

  startGameLoop(gameId) {
    const game = this.games.get(gameId);
    if (!game) return;

    const gameLoop = setInterval(() => {
      if (game.status !== 'playing') {
        clearInterval(gameLoop);
        return;
      }

      // Simulate game state updates
      const gameState = {
        players: game.players.map(p => ({
          id: p.id,
          username: p.username,
          x: Math.random() * 800,
          y: Math.random() * 600,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          hp: Math.max(0, 100 - Math.random() * 20),
          alive: true
        }))
      };

      this.broadcastToGame(gameId, {
        type: 'gameState',
        state: gameState
      });

      // Check for game end (simplified)
      const alivePlayers = gameState.players.filter(p => p.hp > 0);
      if (alivePlayers.length <= 1) {
        this.endGame(gameId, alivePlayers[0] || null);
      }
    }, 100); // 10 FPS game loop

    this.gameTimers.set(gameId + '_loop', gameLoop);
  }

  endGame(gameId, winner) {
    const game = this.games.get(gameId);
    if (!game) return;

    game.status = 'ended';

    this.broadcastToGame(gameId, {
      type: 'gameEnd',
      winner: winner
    });

    // Clean up timers
    const countdownTimer = this.gameTimers.get(gameId);
    const gameLoopTimer = this.gameTimers.get(gameId + '_loop');
    if (countdownTimer) clearInterval(countdownTimer);
    if (gameLoopTimer) clearInterval(gameLoopTimer);
    this.gameTimers.delete(gameId);
    this.gameTimers.delete(gameId + '_loop');

    // Clean up after 5 minutes
    setTimeout(() => {
      this.cleanupGame(gameId);
    }, 5 * 60 * 1000);
  }

  cleanupGame(gameId) {
    const game = this.games.get(gameId);
    if (game) {
      game.players.forEach(player => {
        this.players.delete(player.id);
      });
      this.games.delete(gameId);
    }
  }

  broadcastToGame(gameId, message) {
    const game = this.games.get(gameId);
    if (!game) return;

    const messageStr = JSON.stringify(message);
    game.players.forEach(player => {
      if (player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(messageStr);
      }
    });
  }

  getOrCreateActiveGame() {
    // Find a waiting game or create new one
    for (const [gameId, game] of this.games) {
      if (game.status === 'waiting' && game.players.length < 16) {
        return game;
      }
    }
    return this.createGame();
  }
}

const gameManager = new GameManager();

// WebSocket connection handling
wss.on('connection', (ws, req) => {
  console.log('New WebSocket connection');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      handleWebSocketMessage(ws, data);
    } catch (error) {
      console.error('Error parsing WebSocket message:', error);
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
    }
  });

  ws.on('close', () => {
    console.log('WebSocket connection closed');
    // Remove player from any game
    for (const [playerId, playerData] of gameManager.players) {
      if (playerData.player.ws === ws) {
        const game = gameManager.games.get(playerData.gameId);
        if (game) {
          game.players = game.players.filter(p => p.id !== playerId);
          gameManager.players.delete(playerId);
          
          // Broadcast player left
          gameManager.broadcastToGame(playerData.gameId, {
            type: 'playerLeft',
            players: game.players.map(p => ({ id: p.id, username: p.username }))
          });
        }
        break;
      }
    }
  });
});

function handleWebSocketMessage(ws, data) {
  switch (data.type) {
    case 'join':
      // Player wants to join a game
      const game = gameManager.getOrCreateActiveGame();
      const success = gameManager.joinGame(game.id, data.playerId, data.username, ws);
      
      if (!success) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          message: 'Failed to join game' 
        }));
      }
      break;

    case 'joinGame':
      // Player joining specific game (from arena)
      const gameId = data.gameId;
      const playerId = data.playerId;
      
      // Find player data
      const playerData = gameManager.players.get(playerId);
      if (playerData) {
        playerData.player.ws = ws;
        // Send current game state
        const game = gameManager.games.get(gameId);
        if (game) {
          ws.send(JSON.stringify({
            type: 'gameStart',
            countdown: game.countdown,
            gameId: gameId,
            players: game.players.map(p => ({ id: p.id, username: p.username }))
          }));
        }
      }
      break;

    default:
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: 'Unknown message type' 
      }));
  }
}

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
});
