// Carrega a API oficial de player (IFrame) só quando o primeiro vídeo é tocado.
const API_URL = 'https://www.youtube.com/iframe_api';
const TIMEOUT_MS = 15000;

let loading = null;

function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = null; // permite tentar de novo
      script.remove();
      reject(new Error('youtube-api'));
    };
    const timer = setTimeout(fail, TIMEOUT_MS);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(window.YT);
    };
    script.onerror = () => { clearTimeout(timer); fail(); };
    script.src = API_URL;
    document.head.append(script);
  });
  return loading;
}

let creating = null;

/** Devolve sempre o mesmo player, montado dentro de #yt-player. */
export function getYouTubePlayer({ onState, onError }) {
  creating ??= loadApi().then(YT => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      player.destroy();
      reject(new Error('youtube-player'));
    }, TIMEOUT_MS);
    const player = new YT.Player('yt-player', {
      width: '100%',
      height: '100%',
      playerVars: {
        playsinline: 1,
        rel: 0,
        origin: window.location.origin,
        // Identifica o app para o YouTube (ID do app em formato HTTPS).
        widget_referrer: 'https://com.exodus.music'
      },
      events: {
        onReady: () => { clearTimeout(timer); resolve(player); },
        onStateChange: event => onState(event.data),
        onError: event => onError(event.data)
      }
    });
  })).catch(error => {
    creating = null;
    throw error;
  });
  return creating;
}
