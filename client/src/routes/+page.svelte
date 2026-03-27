<script>
    import { onMount } from 'svelte';
    import { io } from 'socket.io-client';

    // Spil-tilstande (Runes i Svelte 5)
    let socket = $state(null);
    let playerName = $state("");
    let roomIdInput = $state("");
    let currentRoomId = $state(null);
    let players = $state([]);
    let gameState = $state("LOBBY_SELECT"); // LOBBY_SELECT, IN_LOBBY, PLAYING, GAME_OVER
    let timeLeft = $state(30);
    let currentClock = $state({ h: 10, m: 10 });
    let score = $derived(players.find(p => p.id === socket?.id)?.score || 0);
    let guessInput = $state("");
    let feedbackColor = $state("transparent");
    let isHost = $derived(players.find(p => p.id === socket?.id)?.isHost || false);
    let leaderboard = $derived([...players].sort((a, b) => b.score - a.score));

    let canvas;
    let ctx;

    onMount(() => {
        // Forbind til serveren (automatisk samme domæne i produktion)
        socket = io();

        socket.on('lobby-created', (data) => {
            currentRoomId = data.roomId;
            players = data.players;
            gameState = "IN_LOBBY";
            // Opdater URL så man kan kopiere linket (simuleret her)
            window.history.pushState({}, '', `?room=${data.roomId}`);
        });

        socket.on('player-joined', (updatedPlayers) => {
            players = updatedPlayers;
        });

        socket.on('joined-successfully', (data) => {
            currentRoomId = data.roomId;
            players = data.players;
            gameState = "IN_LOBBY";
        });

        socket.on('game-starting', (data) => {
            currentClock = data.clock;
            timeLeft = data.timeLeft;
            gameState = "PLAYING";
            drawClock();
        });

        socket.on('timer-update', (t) => {
            timeLeft = t;
        });

        socket.on('new-round', (data) => {
            currentClock = data.clock;
            players = data.players;
            flashScreen("#004400");
            drawClock();
        });

        socket.on('wrong-answer', () => {
            flashScreen("#440000");
        });

        socket.on('game-over', (finalPlayers) => {
            players = finalPlayers;
            gameState = "GAME_OVER";
        });

        socket.on('player-left', (updatedPlayers) => {
            players = updatedPlayers;
        });

        socket.on('error', (msg) => {
            alert(msg);
        });

        // Tjek om der er et roomId i URL'en
        const urlParams = new URLSearchParams(window.location.search);
        const roomFromUrl = urlParams.get('room');
        if (roomFromUrl) {
            roomIdInput = roomFromUrl;
        }
    });

    function createLobby() {
        if (!playerName) return alert("Indtast dit navn!");
        socket.emit('create-lobby', playerName);
    }

    function joinLobby() {
        if (!playerName || !roomIdInput) return alert("Indtast navn og rum-ID!");
        socket.emit('join-lobby', { roomId: roomIdInput, playerName });
    }

    function startGame() {
        socket.emit('start-game', currentRoomId);
    }

    function submitGuess(e) {
        if (e.key === 'Enter') {
            socket.emit('submit-guess', { roomId: currentRoomId, guess: guessInput.trim().replace(/[:.]/g, "") });
            guessInput = "";
        }
    }

    function flashScreen(color) {
        feedbackColor = color;
        setTimeout(() => feedbackColor = "transparent", 200);
    }

    // Ur-tegning (genbrugt fra din original)
    function drawClock() {
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        const { h, m } = currentClock;
        const radius = canvas.width / 2;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(radius, radius);
        
        // Urskive
        ctx.beginPath();
        ctx.arc(0, 0, radius - 10, 0, 2 * Math.PI);
        ctx.fillStyle = 'white';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'black';
        ctx.stroke();

        // Tal
        ctx.font = "bold 20px Arial";
        ctx.fillStyle = "black";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let num = 1; num <= 12; num++) {
            let ang = num * Math.PI / 6;
            ctx.rotate(ang);
            ctx.translate(0, -radius + 40);
            ctx.rotate(-ang);
            ctx.fillText(num.toString(), 0, 0);
            ctx.rotate(ang);
            ctx.translate(0, radius - 40);
            ctx.rotate(-ang);
        }

        // Minutviser
        drawHand((m * Math.PI / 30), radius * 0.7, 4);
        // Timeviser
        drawHand((h * Math.PI / 6) + (m * Math.PI / (6 * 60)), radius * 0.5, 8);

        // Midterpunkt
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, 2 * Math.PI);
        ctx.fillStyle = 'black';
        ctx.fill();
        ctx.restore();
    }

    function drawHand(pos, length, width) {
        ctx.beginPath();
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.moveTo(0, 0);
        ctx.rotate(pos);
        ctx.lineTo(0, -length);
        ctx.stroke();
        ctx.rotate(-pos);
    }

    // Tegn uret når vi skifter til PLAYING eller når currentClock ændrer sig
    $effect(() => {
        if (gameState === "PLAYING" || gameState === "LOBBY_SELECT") {
            setTimeout(drawClock, 10);
        }
    });
</script>

<div class="app-container" style="background-color: {feedbackColor}">
    <div id="game-container">
        
        {#if gameState === "LOBBY_SELECT"}
            <div id="overlay">
                <h1>CLOCK CHALLENGE</h1>
                <p>Opret eller deltag i en lobby for at dyste!</p>
                <input type="text" bind:value={playerName} placeholder="Dit navn" class="main-input" />
                <div class="actions">
                    <button onclick={createLobby}>OPRET LOBBY</button>
                    <div class="divider">ELLER</div>
                    <input type="text" bind:value={roomIdInput} placeholder="Rum ID" class="id-input" />
                    <button onclick={joinLobby}>DELTAG</button>
                </div>
                <canvas bind:this={canvas} width="200" height="200" style="margin-top: 20px;"></canvas>
            </div>

        {:else if gameState === "IN_LOBBY"}
            <div id="overlay">
                <h1>LOBBY: {currentRoomId}</h1>
                <p>Send linket eller koden til dine venner!</p>
                
                <div class="player-list">
                    <h3>Spillere ({players.length}):</h3>
                    <ul>
                        {#each players as player}
                            <li>{player.name} {player.isHost ? "⭐" : ""}</li>
                        {/each}
                    </ul>
                </div>

                {#if isHost}
                    <button onclick={startGame} disabled={players.length < 1}>START SPIL FOR ALLE</button>
                {:else}
                    <p>Venter på at værten starter...</p>
                {/if}
            </div>

        {:else if gameState === "PLAYING"}
            <div id="timer">TID: {timeLeft}s</div>
            <div id="score">DINE POINT: {score}</div>
            
            <canvas bind:this={canvas} width="300" height="300"></canvas>
            
            <div>
                <input 
                    type="text" 
                    bind:value={guessInput} 
                    onkeypress={submitGuess}
                    placeholder="00:00" 
                    class="game-input"
                    autofocus
                />
            </div>

            <div class="live-leaderboard">
                <h3>STILLING:</h3>
                {#each leaderboard as player}
                    <div class="lb-row">
                        <span>{player.name}:</span>
                        <span>{player.score}</span>
                    </div>
                {/each}
            </div>

        {:else if gameState === "GAME_OVER"}
            <div id="overlay">
                <h1>TIDEN ER GÅET!</h1>
                <div class="final-results">
                    <h3>RESULTATER:</h3>
                    {#each leaderboard as player, i}
                        <div class="result-row {i === 0 ? 'winner' : ''}">
                            #{i+1} {player.name} - {player.score} point
                        </div>
                    {/each}
                </div>
                {#if isHost}
                    <button onclick={startGame}>SPIL IGEN</button>
                {/if}
                <button onclick={() => location.reload()}>HOVEDMENU</button>
            </div>
        {/if}

    </div>
</div>

<style>
    :global(body) {
        margin: 0;
        padding: 0;
        background: #000;
        color: #fff;
        font-family: 'Courier New', Courier, monospace;
    }

    .app-container {
        width: 100vw;
        height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        transition: background-color 0.2s;
    }

    #game-container {
        text-align: center;
        width: 450px;
        padding: 30px;
        border: 2px solid #fff;
        position: relative;
        background: rgba(0,0,0,0.8);
    }

    canvas {
        background: #fff;
        border-radius: 50%;
        margin-bottom: 20px;
    }

    #timer { font-size: 24px; margin-bottom: 10px; }
    #score { font-size: 18px; margin-bottom: 20px; }

    input {
        background: transparent;
        border: 2px solid #fff;
        color: #fff;
        font-family: inherit;
        padding: 10px;
        text-align: center;
        outline: none;
    }

    .main-input { width: 80%; font-size: 20px; margin-bottom: 20px; }
    .id-input { width: 100px; font-size: 16px; margin-right: 10px; }
    .game-input { width: 150px; font-size: 32px; }

    button {
        background: transparent;
        color: #fff;
        border: 2px solid #fff;
        padding: 10px 20px;
        font-family: inherit;
        font-size: 18px;
        cursor: pointer;
        margin-top: 10px;
    }

    button:hover { background: #fff; color: #000; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }

    .actions { margin-top: 20px; }
    .divider { margin: 15px 0; font-size: 12px; opacity: 0.6; }

    .player-list ul { list-style: none; padding: 0; }
    .player-list li { font-size: 18px; margin: 5px 0; }

    .live-leaderboard {
        margin-top: 30px;
        border-top: 1px solid #444;
        padding-top: 10px;
    }
    .lb-row {
        display: flex;
        justify-content: space-between;
        font-size: 14px;
        margin: 2px 0;
    }

    .final-results { margin-bottom: 20px; width: 100%; }
    .result-row { padding: 10px; border-bottom: 1px solid #333; }
    .winner { color: #0f0; font-weight: bold; font-size: 24px; border: 1px solid #0f0; }
</style>
