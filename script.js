/* ===========================
   XOXO Series - Final corrected script
   - fixes: Start Game, theme application, hint visibility
   - adds: sounds (WebAudio) and confetti on match win
   =========================== */

(() => {
  /* ---------- State ---------- */
  let themeKey = 'modern';
  let mode = 'ai';
  let difficulty = 'easy';
  let bestOf = 3;
  let roundsNeeded = Math.ceil(bestOf / 2);

  let seriesWins = { X: 0, O: 0 };
  let board = Array(9).fill('');
  let gameOver = false;
  let currentPlayer = 'X';
  let starter = 'X';
  const THEME_DEFAULTS = {
    modern: { X: '#1e88e5', O: '#e53935' },
    fire: { X: '#ff6b3d', O: '#ffd54a' },
    toxic: { X: '#4aff8b', O: '#b7ffb7' },
    spacewave: { X: '#9b6bff', O: '#4df0d6' },
    neon: { X: '#6be0ff', O: '#c86bff' }
  };

  /* ---------- DOM refs (will be set on DOMContentLoaded) ---------- */
  let themeSelect, modeSelect, difficultySelect, bestOfSelect;
  let xColorMode, oColorMode, xColorPicker, oColorPicker, colorNotice;
  let seriesInfoEl, turnInfoEl, roundNoticeEl;
  let coinModal, coinVisual, coinStatus, matchModal, matchWinnerText;
  let introScreen, gameScreen, startBtn, nextRoundBtn, homeBtn, restartSeriesBtn, homeSeriesBtn;
  let boardCells;

  /* ---------- Audio (Web Audio API simple beeps) ---------- */
  const AudioCtx = (window.AudioContext || window.webkitAudioContext);
  let audioCtx = null;
  function createAudioCtx() { if (!audioCtx) audioCtx = new AudioCtx(); }

  function playBeep(freq = 440, time = 0.08, type = 'sine', gain = 0.12) {
    try {
      createAudioCtx();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.value = gain;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + time);
      setTimeout(() => o.stop(), time * 1000 + 30);
    } catch (e) { /* safari or blocked autoplay -> ignore */ }
  }

  function playFlipSound() { playBeep(880, 0.06, 'square', 0.12); }
  function playClick() { playBeep(520, 0.04, 'sine', 0.08); }
  function playWin() { playBeep(660, 0.22, 'triangle', 0.16); playBeep(880, 0.22, 'triangle', 0.12); }
  function playHover() {
    playBeep(320, 0.02, 'sine', 0.05);
  }

  function playDraw() {
    playBeep(240, 0.15, 'sawtooth', 0.1);
  }


  /* ---------- Confetti generator (simple divs) ---------- */
  function confettiBurst(count = 60) {
    const colors = ['#ff5f6d', '#ffc371', '#6be0ff', '#c86bff', '#4df0d6', '#ffb3d6'];
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'confetti-piece';
      el.style.background = colors[Math.floor(Math.random() * colors.length)];
      el.style.left = (Math.random() * 100) + 'vw';
      el.style.top = (-10 - Math.random() * 20) + 'vh';
      el.style.transform = `rotate(${Math.random() * 360}deg)`;
      el.style.width = (8 + Math.random() * 10) + 'px';
      el.style.height = (10 + Math.random() * 12) + 'px';
      document.body.appendChild(el);
      // remove after animation
      setTimeout(() => el.remove(), 1400 + Math.random() * 400);
    }
  }

  /* ---------- Helpers ---------- */
  function applyThemeClass(key) {
    document.body.classList.remove('theme-modern', 'theme-fire', 'theme-toxic', 'theme-spacewave', 'theme-neon');
    document.body.classList.add('theme-' + key);
    themeKey = key;
    // Ensure hint text follows theme (CSS variable cover)
    const hint = document.querySelector('.hint');
    if (hint) hint.style.color = getComputedStyle(document.body).getPropertyValue('--card-text') || '';
  }

  function randomHex() { return '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0'); }

  function ensureDifferentColors(colors) {
    if (!colors.X || !colors.O) return;
    if (colors.X.toLowerCase() === colors.O.toLowerCase()) {
      // lighten O
      const c = colors.O.replace('#', '');
      const r = Math.min(255, parseInt(c.slice(0, 2), 16) + 38);
      const g = Math.min(255, parseInt(c.slice(2, 4), 16) + 38);
      const b = Math.min(255, parseInt(c.slice(4, 6), 16) + 38);
      colors.O = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
      colorNotice.innerText = 'X and O matched — O color adjusted.';
      colorNotice.style.display = 'block';
      setTimeout(() => colorNotice.style.display = 'none', 2200);
    }
  }

  /* ---------- UI wiring after DOM ready ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    // DOM refs
    themeSelect = document.getElementById('themeSelect');
    modeSelect = document.getElementById('modeSelect');
    difficultySelect = document.getElementById('difficultySelect');
    bestOfSelect = document.getElementById('bestOfSelect');

    xColorMode = document.getElementById('xColorMode');
    oColorMode = document.getElementById('oColorMode');
    xColorPicker = document.getElementById('xColorPicker');
    oColorPicker = document.getElementById('oColorPicker');
    colorNotice = document.getElementById('colorNotice');

    seriesInfoEl = document.getElementById('seriesInfo');
    turnInfoEl = document.getElementById('turnInfo');
    roundNoticeEl = document.getElementById('roundNotice');

    coinModal = document.getElementById('coinModal');
    coinVisual = document.getElementById('coin');
    coinStatus = document.getElementById('coinStatus');

    matchModal = document.getElementById('matchModal');
    matchWinnerText = document.getElementById('matchWinnerText');

    introScreen = document.getElementById('introScreen');
    gameScreen = document.getElementById('gameScreen');

    startBtn = document.getElementById('startBtn');
    nextRoundBtn = document.getElementById('nextRoundBtn');
    homeBtn = document.getElementById('homeBtn');
    restartSeriesBtn = document.getElementById('restartSeriesBtn');
    homeSeriesBtn = document.getElementById('homeSeriesBtn');

    boardCells = Array.from(document.querySelectorAll('.cell'));

    // attach cell handlers
    boardCells.forEach((c, idx) => {
      c.addEventListener('mouseenter', playHover);
      c.addEventListener('click', () => handleCell(idx));
    });

    // attach buttons
    startBtn.addEventListener('click', () => { playClick(); showCoinModal(); });
    nextRoundBtn.addEventListener('click', () => { playClick(); forceNextRound(); });
    homeBtn.addEventListener('click', () => { playClick(); goHome(); });
    restartSeriesBtn && restartSeriesBtn.addEventListener('click', () => { playClick(); restartSeries(); });
    homeSeriesBtn && homeSeriesBtn.addEventListener('click', () => { playClick(); goHome(); });

    document.getElementById('headsBtn').addEventListener('click', () => { playFlipSound(); startCoinFlip('Heads'); });
    document.getElementById('tailsBtn').addEventListener('click', () => { playFlipSound(); startCoinFlip('Tails'); });

    // dropdown behaviors
    themeSelect.addEventListener('change', () => applyThemeClass(themeSelect.value));
    xColorMode.addEventListener('change', () => xColorPicker.style.display = (xColorMode.value === 'custom') ? 'inline-block' : 'none');
    oColorMode.addEventListener('change', () => oColorPicker.style.display = (oColorMode.value === 'custom') ? 'inline-block' : 'none');

    // set defaults
    modeSelect.value = 'ai';
    difficultySelect.value = 'easy';
    bestOfSelect.value = '3';
    applyThemeClass(themeKey);
    updateSeriesUI();
    clearBoardUI();
  });

  /* ---------- Resolve colors prior to starting series or round ---------- */
  function resolveColors() {
    const themeDefaults = THEME_DEFAULTS[themeKey] || THEME_DEFAULTS.modern;
    const colors = {};
    // X
    const xm = xColorMode.value;
    if (xm === 'custom') colors.X = xColorPicker.value;
    else if (xm === 'random') colors.X = randomHex();
    else colors.X = themeDefaults.X;
    // O
    const om = oColorMode.value;
    if (om === 'custom') colors.O = oColorPicker.value;
    else if (om === 'random') colors.O = randomHex();
    else colors.O = themeDefaults.O;

    ensureDifferentColors(colors);
    return colors;
  }

  /* ---------- UI helpers ---------- */
  function updateSeriesUI() {
    roundsNeeded = Math.ceil(bestOf / 2);
    seriesInfoEl && (seriesInfoEl.innerText = `Series: X ${seriesWins.X} - ${seriesWins.O} O (Best of ${bestOf})`);
  }
  function updateTurnUI() {
    turnInfoEl && (turnInfoEl.innerText = `Player ${currentPlayer}'s Turn`);
    updateSeriesUI();
  }
  function clearBoardUI() {
    board = Array(9).fill('');
    gameOver = false;
    boardCells.forEach(c => { c.innerText = ''; c.style.color = ''; c.classList.remove('win-glow'); });
  }

  /* ---------- Show coin modal (start series) ---------- */
  function showCoinModal() {
    // read selections
    mode = modeSelect.value || 'ai';
    difficulty = difficultySelect.value || 'easy';
    bestOf = parseInt(bestOfSelect.value || 3, 10);
    roundsNeeded = Math.ceil(bestOf / 2);
    // reset series counts
    seriesWins = { X: 0, O: 0 };
    updateSeriesUI();
    clearBoardUI();

    // apply theme preview
    applyThemeClass(themeSelect.value || themeKey);

    coinStatus && (coinStatus.innerText = '');
    coinModal && (coinModal.style.display = 'flex');
  }

  /* ---------- Coin flip: playerChoice = 'Heads'|'Tails' ---------- */
  /* ---------- Coin flip: playerChoice = 'Heads'|'Tails' ---------- */
  function startCoinFlip(playerChoice) {
    if (coinStatus.innerText === 'Flipping...') return; // prevent double click

    // generate random result
    const coinOutcome = Math.random() < 0.5 ? 'Heads' : 'Tails';
    const playerWon = (playerChoice === coinOutcome);

    // show loading
    coinStatus.innerText = 'Flipping...';
    // reset classes to trigger re-flow if needed (though usually fresh modal)
    coinVisual.classList.remove('flip-heads', 'flip-tails');

    // trigger animation via class
    // Force reflow to ensure animation restarts if we flip again in same session
    void coinVisual.offsetWidth;

    if (coinOutcome === 'Heads') coinVisual.classList.add('flip-heads');
    else coinVisual.classList.add('flip-tails');

    // delay for suspense (1.5s as requested)
    setTimeout(() => {
      starter = playerWon ? 'X' : 'O';
      currentPlayer = starter;

      coinStatus.innerText = playerWon
        ? `Won — you play first (${coinOutcome})`
        : `Lost — AI plays first (${coinOutcome})`;

      playWin(); // win / lose sound

      const resolvedColors = resolveColors();

      // move to game after short result reading time
      setTimeout(() => {
        coinModal.style.display = 'none';
        introScreen.classList.remove('active');
        gameScreen.classList.add('active');
        // clean up coin state for next time
        coinVisual.classList.remove('flip-heads', 'flip-tails');

        startRound(resolvedColors);
      }, 1500);

    }, 1500); // 1.5s animation wait
  }





  /* ---------- Start a round (resolvedColors optional) ---------- */
  function startRound(resolvedColors) {
    applyThemeClass(themeSelect.value || themeKey);
    // resolvedColors may be passed by coin flip; otherwise use resolveColors to compute (for manual next round)
    const colors = resolvedColors || resolveColors();
    // set resolved colors to global (so AI/human use them)
    window._XOXO_colors = colors; // expose for debugging if needed

    clearBoardUI();
    currentPlayer = starter || 'X';
    updateTurnUI();

    // if AI should start
    if (mode === 'ai' && currentPlayer === 'O') {
      setTimeout(() => aiMove(), 350);
    }
  }

  /* ---------- click handler for cells ---------- */
  function handleCell(i) {
    // ignore clicks if game over or occupied
    if (gameOver) return;
    if (board[i] !== '') return;
    if (mode === 'ai' && currentPlayer === 'O') return; // block human clicking during AI turn

    const colors = window._XOXO_colors || resolveColors();
    // place
    board[i] = currentPlayer;
    const cell = boardCells[i];
    cell.innerText = currentPlayer;
    cell.style.color = (currentPlayer === 'X') ? colors.X : colors.O;
    playClick();

    // check win/draw
    if (checkWinnerFor(currentPlayer)) {
      onRoundWin(currentPlayer, colors);
      return;
    }
    if (!board.includes('')) {
      onRoundDraw();
      return;
    }
    // switch
    currentPlayer = (currentPlayer === 'X') ? 'O' : 'X';
    updateTurnUI();
    if (mode === 'ai' && currentPlayer === 'O') setTimeout(() => aiMove(), 350);
  }

  /* ---------- Check winner for player ---------- */
  const WIN_PATTERNS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function checkWinnerFor(player) {
    return WIN_PATTERNS.some(pattern => pattern.every(i => board[i] === player));
  }
  function findWinningPattern(player) {
    for (const p of WIN_PATTERNS) if (p.every(i => board[i] === player)) return p;
    return null;
  }

  /* ---------- Round end handlers ---------- */
  function highlightPattern(pattern) {
    if (!pattern) return;
    pattern.forEach(i => boardCells[i].classList.add('win-glow'));
  }

  function onRoundWin(player, colors) {
    gameOver = true;
    const pattern = findWinningPattern(player);
    highlightPattern(pattern);
    seriesWins[player] = (seriesWins[player] || 0) + 1;
    updateSeriesUI();
    playWin();
    // short notice then continue / finish
    showRoundNotice(`Round winner: ${player}`, 1400, () => {
      if (seriesWins.X >= roundsNeeded || seriesWins.O >= roundsNeeded) {
        setTimeout(() => showMatchModal(), 300);
      } else {
        // winner starts next round
        starter = player;
        // continue next round
        setTimeout(() => {
          // ensure colors resolved from previous series selection
          startRound(window._XOXO_colors || resolveColors());
        }, 700);
      }
    });
  }

  function onRoundDraw() {
    gameOver = true;
    playDraw();
    showRoundNotice('Round was a draw', 1200, () => {
      starter = (starter === 'X') ? 'O' : 'X';
      setTimeout(() => startRound(window._XOXO_colors || resolveColors()), 700);
    });
  }


  function showRoundNotice(text, ms = 1200, cb) {
    roundNoticeEl.innerText = `${text} — Series: X ${seriesWins.X} - ${seriesWins.O} O (Best of ${bestOf})`;
    roundNoticeEl.style.display = 'block';
    setTimeout(() => { roundNoticeEl.style.display = 'none'; if (cb) cb(); }, ms);
  }

  /* ---------- AI logic ---------- */
  function aiMove() {
    if (gameOver) return;
    const empty = board.map((v, i) => v === '' ? i : null).filter(v => v !== null);
    if (empty.length === 0) return;
    let move;
    if (difficulty === 'easy') move = empty[Math.floor(Math.random() * empty.length)];
    else if (difficulty === 'medium') move = findImmediate('O') || findImmediate('X') || empty[Math.floor(Math.random() * empty.length)];
    else {
      const mm = minimax(board.slice(), 'O');
      move = (mm && typeof mm.index === 'number') ? mm.index : empty[Math.floor(Math.random() * empty.length)];
    }
    if (move === undefined || board[move] !== '') move = empty[Math.floor(Math.random() * empty.length)];
    // place
    const colors = window._XOXO_colors || resolveColors();
    board[move] = 'O';
    boardCells[move].innerText = 'O';
    boardCells[move].style.color = colors.O;
    playClick();

    if (checkWinnerFor('O')) {
      onRoundWin('O', colors);
      return;
    }
    if (!board.includes('')) { onRoundDraw(); return; }

    currentPlayer = 'X';
    updateTurnUI();
  }

  function findImmediate(player) {
    for (const p of WIN_PATTERNS) {
      const line = p.map(i => board[i]);
      if (line.filter(v => v === player).length === 2 && line.includes('')) return p[line.indexOf('')];
    }
    return null;
  }

  /* minimax for hard */
  function minimax(newBoard, player) {
    const avail = newBoard.map((v, i) => v === '' ? i : null).filter(v => v !== null);
    if (checkBoardWinner(newBoard, 'X')) return { score: -10 };
    if (checkBoardWinner(newBoard, 'O')) return { score: 10 };
    if (avail.length === 0) return { score: 0 };
    const moves = [];
    for (const i of avail) {
      const move = { index: i };
      newBoard[i] = player;
      const result = minimax(newBoard, player === 'O' ? 'X' : 'O');
      move.score = result.score;
      newBoard[i] = '';
      moves.push(move);
    }
    if (player === 'O') {
      let best = moves[0];
      for (const m of moves) if (m.score > best.score) best = m;
      return best;
    } else {
      let best = moves[0];
      for (const m of moves) if (m.score < best.score) best = m;
      return best;
    }
  }
  function checkBoardWinner(bd, p) { return WIN_PATTERNS.some(pattern => pattern.every(i => bd[i] === p)); }

  /* ---------- Series end UI ---------- */
  function showMatchModal() {
    const winner = (seriesWins.X > seriesWins.O) ? 'X' : 'O';
    matchWinnerText.innerText = `Match Winner: ${winner} (Series ${seriesWins.X} - ${seriesWins.O})`;
    matchModal.style.display = 'flex';
    // confetti + sound
    confettiBurst(80);
    playWin();
  }

  function restartSeries() {
    seriesWins = { X: 0, O: 0 };
    updateSeriesUI();
    matchModal.style.display = 'none';
    showCoinModal();
  }

  function forceNextRound() {
    // manual continue -> start next round with current starter
    if (seriesWins.X >= roundsNeeded || seriesWins.O >= roundsNeeded) return;
    startRound(window._XOXO_colors || resolveColors());
  }

  function goHome() {
    // hide modals
    coinModal.style.display = 'none';
    matchModal.style.display = 'none';
    // apply theme class back to chosen (so intro visible)
    applyThemeClass(themeSelect.value || themeKey);
    // show intro screen
    gameScreen.classList.remove('active');
    introScreen.classList.add('active');
    // reset
    seriesWins = { X: 0, O: 0 };
    clearBoardUI();
    updateSeriesUI();
    currentPlayer = 'X';
    starter = 'X';
    updateTurnUI();
  }

  /* expose a few functions globally for inline event compatibility (if needed) */
  window.showCoinModal = showCoinModal;
  window.startCoinFlip = startCoinFlip;
  window.handleCell = handleCell;
  window.restartSeries = restartSeries;
  window.forceNextRound = forceNextRound;
  window.goHome = goHome;
})();
