const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

// Serve static files from the Svelte build directory
app.use(express.static(path.join(__dirname, '../client/dist')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

// ... rest of the socket logic ... (skip down to the bottom)

// Gemmer lobby-data: { roomId: { players: [], gameStarted: false, currentClock: { h, m }, timeLeft: 30 } }
const lobbies = {};

function generateRoomId() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

function generateNewClock() {
  const h = Math.floor(Math.random() * 12) + 1;
  const m = Math.floor(Math.random() * 12) * 5;
  return { h, m };
}

function formatClock(clock) {
  return `${clock.h}:${clock.m.toString().padStart(2, '0')}`;
}

function getAcceptedGuesses(clock) {
  const mm = clock.m.toString().padStart(2, '0');
  const h = clock.h.toString();
  const hh = h.padStart(2, '0');
  const accepted = new Set([`${h}${mm}`, `${hh}${mm}`]);

  if (clock.h === 12) {
    accepted.add(`0${mm}`);
    accepted.add(`00${mm}`);
  }

  return accepted;
}

io.on('connection', (socket) => {
  console.log('Bruger forbundet:', socket.id);

  // Opret lobby
  socket.on('create-lobby', (playerName) => {
    const roomId = generateRoomId();
    console.log(`Lobby oprettet: ${roomId} af ${playerName}`);
    socket.join(roomId);
    
    lobbies[roomId] = {
      players: [{ id: socket.id, name: playerName, score: 0, isHost: true }],
      gameStarted: false,
      timeLeft: 30,
      currentClock: null
    };

    socket.emit('lobby-created', { roomId, players: lobbies[roomId].players });
  });

  // Deltag i lobby
  socket.on('join-lobby', ({ roomId, playerName }) => {
    console.log(`Forsøg på at deltage i rum: ${roomId} af ${playerName}`);
    const lobby = lobbies[roomId];
    
    if (lobby && !lobby.gameStarted) {
      socket.join(roomId);
      lobby.players.push({ id: socket.id, name: playerName, score: 0, isHost: false });
      
      console.log(`Spiller ${playerName} tilføjet til ${roomId}`);
      io.to(roomId).emit('player-joined', lobby.players);
      socket.emit('joined-successfully', { roomId, players: lobby.players });
    } else {
      console.log(`Fejl: Rum ${roomId} findes ikke eller er startet.`);
      socket.emit('error', 'Lobbyen findes ikke eller spillet er allerede startet.');
    }
  });

  // Start spil (kun værten kan)
  socket.on('start-game', (roomId) => {
    const lobby = lobbies[roomId];
    if (lobby && lobby.players.find(p => p.id === socket.id && p.isHost)) {
      lobby.gameStarted = true;
      lobby.timeLeft = 30;
      lobby.currentClock = generateNewClock();
      console.log(`[Clock][${roomId}] Start round -> ${formatClock(lobby.currentClock)}`);
      
      io.to(roomId).emit('game-starting', { 
        clock: lobby.currentClock, 
        timeLeft: lobby.timeLeft 
      });

      // Start nedtælling
      const timer = setInterval(() => {
        if (!lobbies[roomId]) {
          clearInterval(timer);
          return;
        }
        
        lobbies[roomId].timeLeft--;
        io.to(roomId).emit('timer-update', lobbies[roomId].timeLeft);

        if (lobbies[roomId].timeLeft <= 0) {
          clearInterval(timer);
          io.to(roomId).emit('game-over', lobbies[roomId].players);
          lobbies[roomId].gameStarted = false;
        }
      }, 1000);
    }
  });

  // Gæt ur
  socket.on('submit-guess', ({ roomId, guess }) => {
    const lobby = lobbies[roomId];
    if (!lobby || !lobby.gameStarted) return;

    const player = lobby.players.find(p => p.id === socket.id);
    if (!player) return;

    const normalizedGuess = String(guess ?? '').trim().replace(/[:.\s]/g, '');
    const acceptedGuesses = getAcceptedGuesses(lobby.currentClock);

    if (acceptedGuesses.has(normalizedGuess)) {
      player.score++;
      console.log(`[Clock][${roomId}] ${player.name} guessed correctly (${normalizedGuess}). Previous clock: ${formatClock(lobby.currentClock)}`);
      lobby.currentClock = generateNewClock(); // Alle får et nyt ur når én gætter rigtigt
      console.log(`[Clock][${roomId}] New round -> ${formatClock(lobby.currentClock)}`);
      io.to(roomId).emit('new-round', { 
        clock: lobby.currentClock, 
        players: lobby.players 
      });
    } else {
      socket.emit('wrong-answer');
    }
  });

  socket.on('disconnect', () => {
    // Fjern spiller fra lobby ved disconnect
    for (const roomId in lobbies) {
      const lobby = lobbies[roomId];
      const playerIndex = lobby.players.findIndex(p => p.id === socket.id);
      if (playerIndex !== -1) {
        lobby.players.splice(playerIndex, 1);
        if (lobby.players.length === 0) {
          delete lobbies[roomId];
        } else {
          io.to(roomId).emit('player-left', lobby.players);
        }
      }
    }
  });
});

// Catch-all route to serve the Svelte app
app.get('*path', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server kører på port ${PORT}`);
});


