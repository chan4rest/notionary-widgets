function youtubeId(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return '';
    const host = url.hostname.replace(/\.$/, '');
    const [, route, segment] = url.pathname.split('/');
    let id;
    if (host === 'youtu.be') id = route;
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (route === 'watch') id = url.searchParams.get('v');
      if (['shorts', 'live', 'embed'].includes(route)) id = segment;
    }
    return /^[\w-]{11}$/.test(id || '') ? id : '';
  } catch {
    return '';
  }
}

const youtubePlayback = (() => {
  let api;
  let player;
  let generation = 0;
  let ready = false;
  let mounted = false;
  let playWhenReady = false;

  function load() {
    if (window.YT?.Player) return Promise.resolve();
    api ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(fail, 12000);
      function fail() {
        clearTimeout(timeout);
        script.remove();
        api = undefined;
        reject(new Error('YouTube 플레이어를 불러오지 못했습니다.'));
      }
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        resolve();
      };
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = fail;
      document.head.append(script);
    });
    return api;
  }

  function close() {
    generation++;
    ready = false;
    mounted = false;
    playWhenReady = false;
    player?.destroy();
    player = undefined;
    byId('youtube-slot').replaceChildren();
    byId('youtube-links').hidden = true;
  }

  function playing() {
    return ready && player.getPlayerState() === YT.PlayerState.PLAYING;
  }

  function pause() {
    playWhenReady = false;
    if (ready) player.pauseVideo();
  }

  function play(id) {
    status();
    if (!ready) {
      playWhenReady = true;
      open(id);
      return;
    }
    player.playVideo();
  }

  async function open(id) {
    if (mounted) return;
    mounted = true;
    const token = ++generation;
    const mount = document.createElement('div');
    const section = byId('youtube');
    byId('youtube-slot').replaceChildren(mount);
    byId('youtube-external').href = `https://www.youtube.com/watch?v=${id}`;
    byId('youtube-links').hidden = false;
    if (!section.hidden) section.scrollIntoView({ block: 'nearest' });
    try {
      await load();
      if (token !== generation) return;
      player = new YT.Player(mount, {
        width: '300',
        height: '200',
        videoId: id,
        playerVars: { origin: location.origin, playsinline: 1, controls: 1 },
        events: {
          onReady(event) {
            if (token !== generation) return;
            ready = true;
            event.target.getIframe().title = 'YouTube 동영상 플레이어';
            event.target.setVolume(Number(byId('volume').value));
            if (playWhenReady) {
              playWhenReady = false;
              event.target.playVideo();
            }
            updateTransport();
          },
          onStateChange(event) {
            if (token !== generation || !ready) return;
            if (event.data === YT.PlayerState.PLAYING) status();
            updateTransport();
            if (event.data === YT.PlayerState.ENDED) finishTrack();
          },
          onAutoplayBlocked() {
            if (token === generation) status('브라우저가 재생을 차단했습니다. ▶를 다시 누르거나 YouTube 뒷면에서 재생해 주세요.');
          },
          onError(event) {
            if (token !== generation) return;
            status(event.data === 153
              ? 'YouTube가 임베드 출처를 확인하지 못했습니다. GitHub Pages에서 직접 열어 보세요.'
              : '이 동영상은 여기서 재생할 수 없습니다. YouTube에서 열기를 이용해 주세요.');
            updateTransport();
          },
        },
      });
    } catch (error) {
      if (token !== generation) return;
      close();
      backFace = false;
      render();
      status(error.message);
    }
  }

  return {
    open, close, play, pause, playing,
    currentTime: () => ready ? player.getCurrentTime() : 0,
    duration: () => ready ? player.getDuration() : 0,
    seek: (seconds) => { if (ready) player.seekTo(seconds, true); },
    volume: (value) => {
      if (!ready) return;
      player.setVolume(value);
      if (value > 0 && player.isMuted()) player.unMute();
    },
  };
})();
