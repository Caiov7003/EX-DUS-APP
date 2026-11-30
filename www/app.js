:root {
  --bg: #0D0D0D;
  --surface: #181818;
  --surface-2: #242424;
  --accent: #FF6B00;
  --text: #FFFFFF;
  --muted: #A7A7A7;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
}

[hidden] { display: none !important; }

body {
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, Roboto, sans-serif;
  user-select: none;
}

button, input, textarea { font: inherit; color: inherit; }
button { background: none; border: 0; cursor: pointer; }

.topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--bg);
  padding: calc(env(safe-area-inset-top) + 12px) 16px 10px;
}

.brand {
  color: var(--accent);
  font-size: 1.6rem;
  margin-bottom: 10px;
}

.row-form {
  display: flex;
  gap: 8px;
}

input[type="search"], input[type="text"] {
  flex: 1;
  min-width: 0;
  background: var(--surface-2);
  border: 2px solid transparent;
  border-radius: 24px;
  padding: 10px 16px;
  outline: none;
  user-select: text;
}

input[type="search"]:focus, input[type="text"]:focus, textarea:focus {
  border-color: var(--accent);
}

main { padding: 4px 16px 260px; }
h2 { font-size: 1.1rem; margin: 8px 0 12px; }
.list { list-style: none; }

.item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
}

.item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
}

.cover {
  width: 80px;
  height: 45px;
  flex-shrink: 0;
  border-radius: 6px;
  object-fit: cover;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--accent), #3A1800);
}

.info { min-width: 0; }

.info strong {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.92rem;
}

.info span, .now strong, .now span {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.info span, .now span { color: var(--muted); font-size: 0.82rem; }
.item.playing strong { color: var(--accent); }

.icon-btn {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  font-size: 1.5rem;
  color: var(--accent);
}

.empty {
  color: var(--muted);
  text-align: center;
  padding: 24px 0;
}

.btn {
  background: var(--accent);
  color: #0D0D0D;
  font-weight: 700;
  border-radius: 24px;
  padding: 10px 18px;
}

.btn-outline {
  background: none;
  color: var(--accent);
  border: 2px solid var(--accent);
  margin-top: 16px;
  width: 100%;
}

.link { color: var(--accent); padding: 8px 0; }

.bottom {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  background: var(--surface);
  padding-bottom: env(safe-area-inset-bottom);
}

/* Com o teclado aberto, o player não cobre os campos de texto */
body.typing .bottom { position: static; }
body.typing main { padding-bottom: 16px !important; }

.lyrics-panel {
  max-height: 0;
  overflow: hidden;
  visibility: hidden;
  padding: 0 16px;
  background: var(--surface-2);
  text-align: center;
  transition: max-height 0.3s ease, visibility 0.3s;
}

.lyrics-panel.open {
  max-height: 30vh;
  visibility: visible;
}

.lyrics-panel h3 {
  color: var(--accent);
  font-size: 0.95rem;
  margin: 10px 0 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lyrics-panel textarea {
  width: 100%;
  height: 20vh;
  resize: none;
  background: var(--bg);
  border: 2px solid transparent;
  border-radius: 12px;
  padding: 10px;
  line-height: 1.6;
  text-align: center;
  outline: none;
  user-select: text;
}

.player {
  border-top: 2px solid var(--accent);
  padding: 2px 16px 6px;
}

.lyrics-toggle {
  display: block;
  margin: 0 auto;
  padding: 4px 16px;
  color: var(--accent);
  font-size: 0.8rem;
}

/* O player do YouTube precisa ter pelo menos 200x200 px */
.video-box {
  width: 100%;
  max-width: 356px;
  height: 200px;
  margin: 0 auto 6px;
  background: #000;
  border: 1px solid var(--accent);
}

.video-box iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.now { text-align: center; }

.progress {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  color: var(--muted);
  margin-top: 2px;
}

#seek {
  --progress: 0%;
  flex: 1;
  height: 24px;
  appearance: none;
  background: transparent;
}

#seek::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(to right, var(--accent) var(--progress), #444 var(--progress));
}

#seek::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 50%;
  background: var(--accent);
}

.controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 28px;
}

.controls button {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
}

.controls svg { width: 28px; height: 28px; fill: currentColor; }

.controls .play {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--accent);
  color: #0D0D0D;
}

.tabs {
  display: flex;
  border-top: 1px solid var(--surface-2);
}

.tab {
  flex: 1;
  padding: 10px;
  color: var(--muted);
}

.tab.active { color: var(--accent); font-weight: 700; }

.modal {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: flex-end;
  background: rgba(0, 0, 0, 0.7);
}

.sheet {
  width: 100%;
  max-height: 70vh;
  overflow-y: auto;
  background: var(--surface);
  border-radius: 16px 16px 0 0;
  padding: 20px 16px calc(env(safe-area-inset-bottom) + 20px);
}

.toast {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  width: max-content;
  max-width: 90%;
  background: var(--accent);
  color: #0D0D0D;
  font-weight: 600;
  border-radius: 24px;
  padding: 10px 18px;
}
