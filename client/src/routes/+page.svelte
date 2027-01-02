<script>
    import { onMount } from 'svelte';
    import { io } from 'socket.io-client';
    import confetti from 'canvas-confetti';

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
    let isHost = $derived(players.find(p => p.id === socket?.id)?.isHost || false);
    let leaderboard = $derived([...players].sort((a, b) => b.score - a.score));

    let isLightView = $derived(gameState === "LOBBY_SELECT" || gameState === "IN_LOBBY");

    // Smeltende ure i baggrunden: placering, bredde og hældning
    const meltingClocks = [
        { shape: 'melt-a', style: 'top: 4%; left: -6%; width: 34vmin; rotate: -14deg' },
        { shape: 'melt-b', style: 'top: 9%; right: 7%; width: 17vmin; rotate: 11deg' },
        { shape: 'melt-b', style: 'top: 74%; left: 40%; width: 11vmin; rotate: 7deg' },
        { shape: 'melt-a', style: 'top: 52%; right: -5%; width: 27vmin; rotate: 16deg' },
        { shape: 'melt-b', style: 'bottom: 2%; left: 3%; width: 22vmin; rotate: -9deg' },
        { shape: 'melt-a', style: 'bottom: 5%; right: 26%; width: 13vmin; rotate: -5deg' }
    ];

    // UI Effekter
    let isShaking = $state(false);
    let canvas;
    let ctx;

    // Mobil/touch: eget taltastatur i stedet for telefonens, så uret altid er synligt
    const mobileQuery = '(max-width: 900px), (pointer: coarse)';
    let isMobile = $state(window.matchMedia(mobileQuery).matches);
    let guessDisplay = $derived(
        guessInput.length > 2 ? `${guessInput.slice(0, -2)}:${guessInput.slice(-2)}` : guessInput
    );

    onMount(() => {
        const mq = window.matchMedia(mobileQuery);
        mq.addEventListener('change', (e) => isMobile = e.matches);

        socket = io();

        socket.on('connect', () => {
            console.log('Forbundet til serveren!', socket.id);
        });

        socket.on('disconnect', () => {
            console.log('Forbindelse mistet!');
        });

        socket.on('lobby-created', (data) => {
            console.log('Lobby oprettet:', data);
            currentRoomId = data.roomId;
            players = data.players;
            gameState = "IN_LOBBY";
        });

        socket.on('player-joined', (updatedPlayers) => {
            players = updatedPlayers;
        });

        socket.on('joined-successfully', (data) => {
            console.log('Joinede succesfuldt:', data);
            currentRoomId = data.roomId;
            players = data.players;
            gameState = "IN_LOBBY";
        });

        socket.on('game-starting', (data) => {
            currentClock = data.clock;
            timeLeft = data.timeLeft;
            gameState = "PLAYING";
            setTimeout(drawClock, 10);
        });

        socket.on('timer-update', (t) => {
            timeLeft = t;
        });

        socket.on('new-round', (data) => {
            currentClock = data.clock;
            players = data.players;

            // Konfetti ved rigtigt gæt (hvis vi selv er den spiller der gættede det, eller bare for at fejre!)
            confetti({
                particleCount: 100,
                spread: 70,
                origin: { y: 0.6 },
                colors: ['#00ffcc', '#ff00ff', '#ffffff']
            });

            drawClock();
        });

        socket.on('wrong-answer', () => {
            triggerShake();
        });

        socket.on('game-over', (finalPlayers) => {
            players = finalPlayers;
            gameState = "GAME_OVER";
        });

        socket.on('player-left', (updatedPlayers) => {
            players = updatedPlayers;
        });

        socket.on('error', (msg) => alert(msg));
    });

    function createLobby() {
        if (!playerName) return;
        socket.emit('create-lobby', playerName);
    }

    function joinLobby() {
        if (!playerName || !roomIdInput) return;
        socket.emit('join-lobby', { roomId: roomIdInput.toUpperCase(), playerName });
    }

    function startGame() {
        socket.emit('start-game', currentRoomId);
    }

    function submitGuess(e) {
        if (e.key === 'Enter') sendGuess();
    }

    function sendGuess() {
        if (!guessInput) return;
        socket.emit('submit-guess', { roomId: currentRoomId, guess: guessInput.trim().replace(/[:.]/g, "") });
        guessInput = "";
    }

    function pressDigit(d) {
        if (guessInput.length < 4) guessInput += d;
    }

    function erase() {
        guessInput = guessInput.slice(0, -1);
    }

    // Fysisk tastatur virker stadig, når taltastaturet vises (fx smalt vindue på computer)
    function handleKeydown(e) {
        if (!isMobile || gameState !== "PLAYING") return;
        if (/^[0-9]$/.test(e.key)) pressDigit(e.key);
        else if (e.key === 'Backspace') erase();
        else if (e.key === 'Enter') { e.preventDefault(); sendGuess(); }
    }

    function triggerShake() {
        isShaking = true;
        setTimeout(() => isShaking = false, 500);
    }

    function drawClock() {
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        const { h, m } = currentClock;
        const radius = canvas.width / 2;
        const clockRadius = radius * 0.9;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(radius, radius);
        
        // 1. Urskive (Ydre ring)
        ctx.beginPath();
        ctx.arc(0, 0, clockRadius, 0, 2 * Math.PI);
        ctx.fillStyle = '#1a1a2e';
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#4ecca3'; // Neon Mint
        ctx.stroke();

        // Indre skygge/glød
        ctx.beginPath();
        ctx.arc(0, 0, clockRadius - 5, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(78, 204, 163, 0.2)';
        ctx.lineWidth = 15;
        ctx.stroke();

        // 2. Markeringer (Minutter og timer)
        for (let i = 0; i < 60; i++) {
            const angle = (i * Math.PI) / 30;
            const isHour = i % 5 === 0;
            
            ctx.beginPath();
            ctx.rotate(angle);
            
            if (isHour) {
                ctx.moveTo(0, -clockRadius + 15);
                ctx.lineTo(0, -clockRadius + 45);
                ctx.lineWidth = 6;
                ctx.strokeStyle = '#ffffff';
            } else {
                ctx.moveTo(0, -clockRadius + 15);
                ctx.lineTo(0, -clockRadius + 25);
                ctx.lineWidth = 2;
                ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            }
            
            ctx.stroke();
            ctx.rotate(-angle);
        }

        // 3. Tal
        ctx.font = "bold 32px 'Outfit', sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let num = 1; num <= 12; num++) {
            let ang = num * Math.PI / 6;
            let dist = clockRadius - 80;
            ctx.fillText(num.toString(), Math.sin(ang) * dist, -Math.cos(ang) * dist);
        }

        // 4. Visere
        // Minutviser
        drawHand((m * Math.PI / 30), clockRadius * 0.75, 8, '#4ecca3');
        // Timeviser
        drawHand((h * Math.PI / 6) + (m * Math.PI / (6 * 60)), clockRadius * 0.5, 14, '#ffffff');

        // 5. Midterpunkt (Center cap)
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, 2 * Math.PI);
        ctx.fillStyle = '#4ecca3';
        ctx.fill();
        ctx.strokeStyle = '#1a1a2e';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.restore();
    }

    function drawHand(pos, length, width, color) {
        ctx.save();
        ctx.beginPath();
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.strokeStyle = color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = color;
        ctx.moveTo(0, 0);
        ctx.rotate(pos);
        ctx.lineTo(0, -length);
        ctx.stroke();
        ctx.restore();
    }

    $effect(() => {
        if (gameState === "PLAYING") {
            setTimeout(drawClock, 10);
        }
    });
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="app-container {isShaking ? 'shake' : ''}" class:light={isLightView}>
    
    {#if isLightView}
        <div class="clock-bg" aria-hidden="true">
            <svg width="0" height="0">
                <symbol id="melt-a" viewBox="0 0 200 260">
                    <g fill="none" stroke="#1f3a5f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
                    <path fill="#fff" d="M100 10C155 8 192 45 188 95C185 130 160 138 156 165C153 190 162 232 143 236C125 240 130 185 112 172C95 160 80 182 62 172C30 156 10 135 12 95C14 45 48 12 100 10Z"/>
                    <path d="M100 22v14M174 92h-14M27 94h14M152 40l-9 10M47 42l10 10M158 132l-11-6M42 136l11-8"/>
                    <path d="M100 95Q96 70 100 48M100 95Q125 112 132 140Q136 158 140 166"/>
                    </g>
                </symbol>
                <symbol id="melt-b" viewBox="0 0 200 260">
                    <g fill="none" stroke="#1f3a5f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
                    <path fill="#fff" d="M22 70C40 25 100 12 145 28C188 45 196 90 170 112C150 130 120 118 104 138C90 156 100 238 76 240C52 242 70 165 52 140C36 122 8 104 22 70Z"/>
                    <path d="M97 34l2 13M172 74l-14 2M34 80l14 2M144 44l-8 10M52 46l9 10M139 108l-9-9"/>
                    <path d="M98 76Q120 66 138 52M98 76Q80 100 82 132Q86 165 76 196"/>
                    </g>
                </symbol>
            </svg>
            {#each meltingClocks as clock}
                <svg class="melting" style={clock.style} viewBox="0 0 200 260"><use href="#{clock.shape}" /></svg>
            {/each}
        </div>
    {/if}

    {#if gameState === "LOBBY_SELECT"}
        <main class="start">
            <h1>Clockwise</h1>

            <input type="text" bind:value={playerName} placeholder="Dit navn" aria-label="Dit navn" />
            <button class="start-primary" onclick={createLobby}>Opret rum</button>

            <hr />

            <div class="start-join">
                <input type="text" bind:value={roomIdInput} placeholder="Rumkode" aria-label="Rumkode" autocomplete="off" />
                <button onclick={joinLobby}>Deltag</button>
            </div>
        </main>

    {:else if gameState === "IN_LOBBY"}
        <main class="start">
            <h1>Venteværelse</h1>

            <p class="room-code">Rumkode <strong>{currentRoomId}</strong></p>

            <ul class="player-list">
                {#each players as player}
                    <li>
                        <span>{player.name}</span>
                        {#if player.isHost}<small>Vært</small>{/if}
                    </li>
                {/each}
            </ul>

            {#if isHost}
                <button class="start-primary" onclick={startGame}>Start spillet</button>
            {:else}
                <p class="waiting">Venter på værten …</p>
            {/if}
        </main>

    {:else if gameState === "PLAYING"}
        <div class="game-layout">
            <div class="top-bar glass">
                <div class="stat"><span class="label">TID:</span> <span class="val {timeLeft < 10 ? 'danger' : ''}">{timeLeft}s</span></div>
                <div class="stat"><span class="label">POINT:</span> <span class="val highlight">{score}</span></div>
                <div class="stat"><span class="label">RUM:</span> <span class="val">{currentRoomId}</span></div>
            </div>
            
            <div class="clock-display">
                <canvas bind:this={canvas} width="450" height="450"></canvas>
            </div>
            
            <div class="input-area">
                {#if isMobile}
                    <div class="guess-display" aria-live="polite">
                        {#if guessInput}{guessDisplay}{:else}<span class="placeholder">HH:MM</span>{/if}
                    </div>
                    <div class="keypad">
                        {#each ['1','2','3','4','5','6','7','8','9'] as d}
                            <button type="button" class="key" onclick={() => pressDigit(d)}>{d}</button>
                        {/each}
                        <button type="button" class="key" aria-label="Slet" onclick={erase}>⌫</button>
                        <button type="button" class="key" onclick={() => pressDigit('0')}>0</button>
                        <button type="button" class="key key-ok" onclick={sendGuess}>OK</button>
                    </div>
                {:else}
                    <input 
                        type="text" 
                        bind:value={guessInput} 
                        onkeypress={submitGuess}
                        placeholder="HH:MM" 
                        class="huge-input"
                        autofocus
                    />
                {/if}
            </div>

            <div class="sidebar glass">
                <h3>STILLING</h3>
                {#each leaderboard as player}
                    <div class="leader-row">
                        <span class="ln">{player.name}</span>
                        <span class="lp">{player.score}</span>
                    </div>
                {/each}
            </div>
        </div>

    {:else if gameState === "GAME_OVER"}
        <div class="card glass result-card">
            <h1 class="neon-text">FINAL SCORE</h1>
            
            <div class="podium">
                {#each leaderboard.slice(0, 3) as player, i}
                    <div class="podium-place place-{i+1}">
                        <div class="p-avatar">{player.name[0]}</div>
                        <div class="p-score">{player.score}</div>
                        <div class="p-name">{player.name}</div>
                    </div>
                {/each}
            </div>

            <div class="actions">
                {#if isHost}
                    <button class="btn-primary" onclick={startGame}>SPIL IGEN</button>
                {/if}
                <button class="btn-secondary" onclick={() => location.reload()}>HOVEDMENU</button>
            </div>
        </div>
    {/if}
</div>

<style>
    @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;700&display=swap');

    :global(body) {
        margin: 0;
        padding: 0;
        background: #0d0d15;
        color: #fff;
        font-family: 'Outfit', sans-serif;
        overflow: hidden;
    }

    :global(*, *::before, *::after) {
        box-sizing: border-box;
    }

    .app-container {
        width: 100%;
        height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        background: radial-gradient(circle at center, #1a1a2e 0%, #0d0d15 100%);
    }

    /* Startside */
    .app-container.light {
        background: #f5f5f3;
        color: #1f2328;
    }

    .clock-bg {
        position: fixed;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
    }

    .melting {
        position: absolute;
        aspect-ratio: 200 / 260;
    }

    .clock-bg .melting {
        opacity: 0.22;
    }

    .room-code {
        margin: 0;
        text-align: center;
    }

    .room-code strong {
        display: block;
        font-size: 2rem;
        letter-spacing: 0.2em;
        color: #1f3a5f;
    }

    .player-list {
        list-style: none;
        margin: 0;
        padding: 0;
        background: #fff;
        border: 1px solid #c9ccd1;
        border-radius: 6px;
        max-height: 40vh;
        overflow-y: auto;
    }

    .player-list li {
        display: flex;
        justify-content: space-between;
        padding: 12px 14px;
        border-bottom: 1px solid #dcdee1;
    }

    .player-list li:last-child { border-bottom: 0; }

    .waiting {
        margin: 0;
        text-align: center;
    }

    .start {
        position: relative;
        width: 100%;
        max-width: 320px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .start h1 {
        margin: 0 0 20px;
        font-size: 1.6rem;
        text-align: center;
    }

    .start input, .start button {
        height: 48px;
        border-radius: 6px;
        font: inherit;
        font-size: 1rem;
    }

    .start input {
        width: 100%;
        padding: 0 14px;
        border: 1px solid #c9ccd1;
        background: #fff;
        color: #1f2328;
    }

    .start button {
        padding: 0 20px;
        border: 1px solid #1f3a5f;
        background: transparent;
        color: #1f3a5f;
        font-weight: 700;
        cursor: pointer;
    }

    .start .start-primary {
        background: #1f3a5f;
        color: #fff;
    }

    .start input:focus-visible, .start button:focus-visible {
        outline: 2px solid #1f3a5f;
        outline-offset: 2px;
    }

    .start hr {
        width: 100%;
        border: 0;
        border-top: 1px solid #dcdee1;
        margin: 8px 0;
    }

    .start-join {
        display: flex;
        gap: 8px;
    }

    .start-join input {
        flex: 1;
        min-width: 0;
    }

    .glass {
        background: rgba(255, 255, 255, 0.05);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 24px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    }

    .card {
        width: 100%;
        max-width: 500px;
        padding: 40px;
        text-align: center;
    }

    .neon-text {
        font-size: 3rem;
        font-weight: 700;
        margin-bottom: 10px;
        color: #fff;
        text-shadow: 0 0 10px rgba(78, 204, 163, 0.5), 0 0 20px rgba(78, 204, 163, 0.3);
        letter-spacing: 2px;
    }

    .btn-primary {
        background: #4ecca3;
        color: #1a1a2e;
        border: none;
        padding: 16px 32px;
        border-radius: 12px;
        font-weight: 700;
        font-size: 1.1rem;
        cursor: pointer;
        transition: all 0.2s;
        width: 100%;
        margin-bottom: 15px;
    }

    .btn-primary:hover {
        transform: translateY(-2px);
        box-shadow: 0 5px 15px rgba(78, 204, 163, 0.4);
        background: #45b691;
    }

    .btn-secondary {
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 14px 24px;
        border-radius: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
    }

    .btn-secondary:hover {
        background: rgba(255, 255, 255, 0.2);
    }

    .huge-input {
        background: rgba(0,0,0,0.3);
        border: 2px solid rgba(255,255,255,0.1);
        color: #fff;
        padding: 15px;
        border-radius: 12px;
        font-family: inherit;
        font-size: 1.2rem;
        text-align: center;
        width: 100%;
        box-sizing: border-box;
        margin-bottom: 20px;
        transition: border-color 0.2s;
    }

    .huge-input:focus {
        border-color: #4ecca3;
        outline: none;
    }

    /* Game Layout */
    .game-layout {
        display: grid;
        grid-template-columns: 1fr 450px 1fr;
        grid-template-rows: auto 1fr auto;
        gap: 20px;
        width: 95vw;
        height: 90vh;
        align-items: center;
    }

    .top-bar {
        grid-column: 1 / 4;
        display: flex;
        justify-content: space-around;
        padding: 15px;
    }

    .stat {
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    .stat .label { font-size: 0.8rem; opacity: 0.6; }
    .stat .val { font-size: 1.8rem; font-weight: 700; }
    .stat .highlight { color: #4ecca3; }
    .stat .danger { color: #ff5f5f; }

    .clock-display {
        grid-column: 2;
        display: flex;
        justify-content: center;
    }

    .sidebar {
        grid-column: 3;
        padding: 20px;
        height: 400px;
        overflow-y: auto;
    }

    .huge-input {
        grid-column: 2;
        font-size: 4rem;
        padding: 20px;
        border-radius: 20px;
        background: rgba(78, 204, 163, 0.05);
        border: 3px solid rgba(78, 204, 163, 0.2);
    }

    .leader-row {
        display: flex;
        justify-content: space-between;
        padding: 10px;
        border-bottom: 1px solid rgba(255,255,255,0.1);
    }

    /* Podium */
    .podium {
        display: flex;
        justify-content: center;
        align-items: flex-end;
        gap: 20px;
        margin: 40px 0;
    }

    .podium-place {
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    .place-1 .p-avatar { width: 80px; height: 80px; border: 4px solid #gold; background: gold; color: #000; font-size: 2rem; }
    .p-avatar {
        width: 60px; height: 60px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #4ecca3;
        color: #1a1a2e;
        font-weight: 700;
        margin-bottom: 10px;
    }

    /* Animations */
    .shake {
        animation: shake-anim 0.5s cubic-bezier(.36,.07,.19,.97) both;
    }

    @keyframes shake-anim {
        10%, 90% { transform: translate3d(-1px, 0, 0); }
        20%, 80% { transform: translate3d(2px, 0, 0); }
        30%, 50%, 70% { transform: translate3d(-4px, 0, 0); }
        40%, 60% { transform: translate3d(4px, 0, 0); }
    }

    .shake::after {
        content: '';
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        background: rgba(255, 95, 95, 0.1);
        pointer-events: none;
        z-index: 1000;
    }


    /* Mobil */
    @media (max-width: 900px), (pointer: coarse) {
        :global(body) { overflow: hidden auto; }

        .app-container {
            height: auto;
            min-height: 100vh;
            min-height: 100dvh;
            padding: 8px;
        }

        .card { padding: 24px 18px; }
        .neon-text { font-size: 2rem; }
        .podium { gap: 12px; margin: 24px 0; }

        .game-layout {
            display: flex;
            flex-direction: column;
            gap: 10px;
            width: 100%;
            max-width: 420px;
            height: auto;
            align-items: stretch;
        }

        .top-bar { padding: 6px; border-radius: 16px; }
        .stat .val { font-size: 1.3rem; }

        .clock-display canvas {
            width: min(100%, 36vh);
            height: auto;
            aspect-ratio: 1;
        }

        .guess-display {
            font-size: 2.2rem;
            font-weight: 700;
            text-align: center;
            padding: 4px;
            margin-bottom: 8px;
            border-radius: 14px;
            background: rgba(78, 204, 163, 0.05);
            border: 2px solid rgba(78, 204, 163, 0.3);
        }
        .guess-display .placeholder { opacity: 0.3; }

        .keypad {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
        }

        .key {
            min-height: clamp(44px, 7.5vh, 60px);
            font: 700 1.5rem 'Outfit', sans-serif;
            color: #fff;
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 12px;
            touch-action: manipulation;
            user-select: none;
            -webkit-user-select: none;
        }
        .key:active { background: rgba(78, 204, 163, 0.35); }
        .key-ok { background: #4ecca3; color: #1a1a2e; }

        .sidebar { height: auto; padding: 8px 12px; border-radius: 16px; }
        .sidebar h3 { display: none; }
        .leader-row { padding: 4px 0; }
    }
</style>


