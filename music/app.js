const projectUrl = 'https://brlotgsxnvohksynnhiw.supabase.co';
const publishableKey = 'sb_publishable_UH4IuZYctNBCZKvowWbMTg_w8v_0v3O';
const bucketName = 'song-thumbnails';
const audioBucket = 'song-audio';
const byId = (id) => document.getElementById(id);
const authForm = byId('auth-form');
const songForm = byId('song-form');
const audio = byId('audio');
const widget = document.querySelector('.widget');
const cardStage = byId('card-stage');
const songList = byId('songs');
const thumbnailTypes = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
};
const db = window.supabase?.createClient(projectUrl, publishableKey);

let user = null;
let songs = [];
let currentId = null;
let listOpen = false;
let editingList = false;
let busy = false;
let refreshNumber = 0;
let editSong = null;
let mediaRequest = 0;
let mediaExpires = 0;
let preparingAudio = false;
let backFace = false;
let shuffled = false;
let repeatTrack = false;
let flipAnimation;

const marqueeObserver = new ResizeObserver((entries) => {
  const titles = new Set(entries.map(({ target }) => target.closest('.marquee')));
  for (const title of titles) {
    const track = title.firstElementChild;
    const distance = title.clientWidth ? track.offsetWidth - title.clientWidth : 0;
    title.toggleAttribute('data-overflow', distance > 1);
    if (distance > 1) {
      title.style.setProperty('--scroll-distance', `${-distance}px`);
      title.style.setProperty('--scroll-time', `${Math.max(3.5, 2 + distance / 36)}s`);
    }
  }
});

let statusTimer;
function status(message = '', { autoDismiss = false } = {}) {
  clearTimeout(statusTimer);
  const notice = byId('status');
  notice.classList.remove('fading');
  notice.textContent = message;
  notice.hidden = !message;
  if (!message || !autoDismiss) return;

  statusTimer = setTimeout(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      status();
      return;
    }
    notice.classList.add('fading');
    statusTimer = setTimeout(() => status(), 350);
  }, 2000);
}

function imageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function directAudioUrl(value) {
  const href = imageUrl(value);
  if (!href) return '';
  const host = new URL(href).hostname.replace(/\.$/, '');
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com)$/.test(host)) return '';
  return href;
}

function currentSong() {
  return songs.find((song) => song.id === currentId);
}

function videoId(song = currentSong()) {
  return song?.audio_path || directAudioUrl(song?.audio_url) ? '' : youtubeId(song?.youtube_url);
}

function button(label, accessibleName, action, disabled = false) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.setAttribute('aria-label', accessibleName);
  element.title = accessibleName;
  element.disabled = disabled;
  if (action) element.addEventListener('click', action);
  return element;
}

function setImage(img, value) {
  const url = imageUrl(value);
  img.hidden = !url;
  if (url) img.src = url;
  else img.removeAttribute('src');
  img.onerror = () => { img.hidden = true; };
}

function render() {
  const selected = currentSong();
  byId('account').textContent = user ? '로그아웃' : '로그인';
  byId('account').disabled = busy || !db;
  const video = videoId(selected);
  byId('now').hidden = listOpen || backFace;
  byId('library').hidden = !listOpen || backFace;
  byId('youtube').hidden = !backFace;
  cardStage.dataset.view = backFace ? 'youtube' : listOpen ? 'library' : 'now';
  byId('youtube-empty').hidden = Boolean(video);
  byId('playlist').setAttribute('aria-expanded', String(listOpen && !backFace));
  byId('title-text').textContent = selected?.title || '선택된 곡 없음';
  const hasAudio = Boolean(video || selected?.audio_path || directAudioUrl(selected?.audio_url));
  byId('artist').textContent = selected
    ? [selected.artist, hasAudio ? '' : '오디오 등록 필요'].filter(Boolean).join(' · ')
    : (user ? '목록에서 곡을 추가하세요' : '목록에서 로그인하세요');
  setImage(byId('cover'), selected?.thumbnail_url);
  byId('play').disabled = !hasAudio || preparingAudio;
  byId('add').disabled = !user || busy;
  const editList = byId('edit-list');
  editList.disabled = !user || busy || (!songs.length && !editingList);
  editList.textContent = editingList ? '완료' : '편집';
  editList.setAttribute('aria-pressed', String(editingList));
  byId('empty').hidden = songs.length > 0;
  byId('empty').textContent = user ? '저장된 곡이 없습니다.' : '로그인하면 저장한 곡이 표시됩니다.';
  songList.replaceChildren(...songs.map((song, i) => {
    const row = document.createElement('li');
    const video = videoId(song);
    const hasSource = Boolean(video || song.audio_path || directAudioUrl(song.audio_url));
    const select = button('', `${song.title} · ${song.artist} ${hasSource ? '재생' : '선택'}`, () => {
      selectSong(song.id);
      byId('play').focus();
      const playing = video ? youtubePlayback.playing() : !audio.paused;
      if (hasSource && !playing) togglePlayback();
    }, editingList);
    select.className = 'song';
    if (song.id === currentId) select.setAttribute('aria-current', 'true');
    const artwork = document.createElement('span');
    artwork.className = 'song-cover';
    artwork.setAttribute('aria-hidden', 'true');
    const symbol = document.createElement('span');
    symbol.textContent = '♫';
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    setImage(img, song.thumbnail_url);
    const details = document.createElement('span');
    details.className = 'song-info';
    const name = document.createElement('span');
    const nameText = document.createElement('span');
    const artist = document.createElement('span');
    name.className = 'song-name marquee';
    nameText.className = 'marquee-track';
    artist.className = 'song-artist';
    nameText.textContent = song.title;
    name.append(nameText);
    artist.textContent = videoId(song) ? `${song.artist} · YouTube` : song.artist;
    details.append(name, artist);
    artwork.append(symbol, img);
    select.append(artwork, details);
    row.append(select);
    if (editingList) {
      const handle = button('⠿', `${song.title} 순서 이동. 위아래 화살표 키 사용 가능`, null, busy || songs.length < 2);
      handle.className = 'song-grab';
      handle.addEventListener('pointerdown', (event) => dragSong(event, row, song));
      handle.addEventListener('keydown', (event) => {
        if (!['ArrowUp', 'ArrowDown'].includes(event.key) || busy) return;
        event.preventDefault();
        const down = event.key === 'ArrowDown';
        const anchor = songs[i + (down ? 1 : -1)];
        if (anchor) moveSong(song, anchor, down);
      });
      const edit = button('✎', `${song.title} 수정`, () => openEditor(song), busy);
      const remove = button('×', `${song.title} 삭제`, () => deleteSong(song), busy);
      edit.className = 'song-edit';
      remove.className = 'song-remove';
      row.prepend(handle);
      row.append(edit, remove);
    }
    return row;
  }));
  marqueeObserver.disconnect();
  widget.querySelectorAll('.marquee').forEach((title) => {
    marqueeObserver.observe(title);
    marqueeObserver.observe(title.firstElementChild);
  });
  updateTransport();
}

function selectSong(id) {
  flipAnimation?.cancel();
  if (id !== currentId) resetPlayback();
  currentId = id;
  backFace = false;
  listOpen = false;
  editingList = false;
  status();
  render();
}

function setPlayState(playing) {
  const control = byId('play');
  const label = playing ? '일시정지' : '재생';
  control.setAttribute('aria-label', label);
  control.title = label;
  byId('play-icon').toggleAttribute('hidden', playing);
  byId('pause-icon').toggleAttribute('hidden', !playing);
}

function resetAudio() {
  mediaRequest++;
  mediaExpires = 0;
  preparingAudio = false;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  setPlayState(false);
}

function resetPlayback() {
  flipAnimation?.cancel();
  resetAudio();
  youtubePlayback.close();
  backFace = false;
}

async function flip() {
  if (flipAnimation) return;
  const id = videoId();
  if (!backFace && id && widget.clientWidth < 220) {
    status('YouTube 재생에는 최소 200×200px의 플레이어 공간이 필요합니다.');
    return;
  }
  const direction = backFace ? -1 : 1;
  const face = (degrees) => `perspective(850px) rotateY(${degrees}deg)`;
  const switchFace = () => {
    backFace = !backFace;
    status();
    render();
    if (backFace && id) youtubePlayback.open(id);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !cardStage.animate) {
    switchFace();
    return;
  }
  try {
    flipAnimation = cardStage.animate(
      [{ transform: face(0) }, { transform: face(direction * 90) }],
      { duration: 185, easing: 'ease-in', fill: 'forwards' },
    );
    await flipAnimation.finished;
    switchFace();
    flipAnimation.cancel();
    flipAnimation = cardStage.animate(
      [{ transform: face(direction * -90) }, { transform: face(0) }],
      { duration: 245, easing: 'ease-out' },
    );
    await flipAnimation.finished;
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
  } finally {
    flipAnimation = undefined;
  }
}

function timeLabel(seconds) {
  const time = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;
}

function updateTransport() {
  const video = videoId();
  const playing = video ? youtubePlayback.playing() : !audio.paused && !audio.ended;
  setPlayState(playing);
  const current = video ? youtubePlayback.currentTime() : audio.currentTime;
  const duration = video ? youtubePlayback.duration() : audio.duration;
  const seek = byId('seek');
  const seekable = Number.isFinite(duration) && duration > 0;
  seek.disabled = !seekable;
  if (!seek.matches(':active')) {
    seek.max = seekable ? duration : 1;
    seek.value = seekable ? current : 0;
  }
  byId('elapsed').textContent = timeLabel(current);
  byId('duration').textContent = timeLabel(duration);
}

function finishTrack() {
  if (repeatTrack) {
    if (videoId()) {
      youtubePlayback.seek(0);
      youtubePlayback.play(videoId());
    } else {
      audio.currentTime = 0;
      togglePlayback();
    }
  } else if (shuffled) {
    const candidates = songs.filter(({ id }) => id !== currentId);
    const song = candidates[Math.floor(Math.random() * candidates.length)];
    if (song) selectSong(song.id);
  }
}

async function togglePlayback() {
  const video = videoId();
  if (video) {
    if (youtubePlayback.playing()) youtubePlayback.pause();
    else youtubePlayback.play(video);
    return;
  }
  if (!audio.paused) {
    audio.pause();
    return;
  }
  const song = currentSong();
  if (!song || preparingAudio) return;
  const request = ++mediaRequest;
  status();
  try {
    if (!audio.getAttribute('src') || audio.error || (mediaExpires && Date.now() >= mediaExpires)) {
      let url = directAudioUrl(song.audio_url);
      if (song.audio_path) {
        preparingAudio = true;
        byId('play').disabled = true;
        const { data, error } = await db.storage.from(audioBucket).createSignedUrl(song.audio_path, 3600);
        if (request !== mediaRequest) return;
        if (error) throw error;
        url = data.signedUrl;
        mediaExpires = Date.now() + 59 * 60_000;
      }
      if (!url) return;
      audio.src = url;
    }
    await audio.play();
  } catch (error) {
    if (request !== mediaRequest) return;
    status(error.name === 'NotAllowedError'
      ? '재생 버튼을 한 번 더 눌러 주세요. 계속 막히면 브라우저에서 위젯 주소를 직접 열어 주세요.'
      : '오디오를 재생할 수 없습니다. 파일, 직접 주소 또는 네트워크를 확인해 주세요.');
  } finally {
    if (request === mediaRequest) {
      preparingAudio = false;
      render();
    }
  }
}

for (const event of ['play', 'pause', 'ended', 'timeupdate', 'durationchange']) {
  audio.addEventListener(event, updateTransport);
}
audio.addEventListener('ended', () => { if (!videoId() && audio.getAttribute('src')) finishTrack(); });
audio.addEventListener('error', () => {
  if (audio.getAttribute('src') && audio.error) status('오디오를 불러오지 못했습니다. 파일 또는 직접 주소를 확인해 주세요.');
});

async function refresh() {
  if (!user) return;
  const owner = user.id;
  const sequence = ++refreshNumber;
  const loaded = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await db.from('songs').select('*').eq('user_id', owner)
      .order('position').order('created_at').order('id').range(offset, offset + size - 1);
    if (sequence !== refreshNumber || user?.id !== owner) return;
    if (error) throw error;
    loaded.push(...data);
    if (data.length < size) break;
  }
  const before = currentSong();
  songs = loaded;
  if (!currentSong()) currentId = songs[0]?.id ?? null;
  const selected = currentSong();
  if (before?.id !== selected?.id || before?.audio_path !== selected?.audio_path
    || before?.audio_url !== selected?.audio_url || before?.youtube_url !== selected?.youtube_url) resetPlayback();
  render();
}

async function change(task, errorElement) {
  if (busy) return;
  busy = true;
  byId('save').disabled = true;
  render();
  try {
    await task();
  } catch (error) {
    const message = error.message || '작업을 완료하지 못했습니다.';
    if (errorElement?.closest('dialog')?.open) errorElement.textContent = message;
    else status(message);
  } finally {
    busy = false;
    byId('save').disabled = false;
    render();
  }
}

function openEditor(song = null) {
  flipAnimation?.cancel();
  youtubePlayback.close();
  backFace = false;
  render();
  status();
  editSong = song;
  songForm.reset();
  songForm.elements.title.value = song?.title || '';
  songForm.elements.artist.value = song?.artist || '';
  songForm.elements.source.value = videoId(song ?? {}) ? 'youtube' : 'audio';
  songForm.elements.youtubeUrl.value = song?.youtube_url || '';
  songForm.elements.audioUrl.value = song?.audio_url || '';
  byId('audio-note').textContent = song?.audio_path
    ? '업로드한 파일을 사용 중입니다. 새 파일이나 주소를 입력하면 교체됩니다.'
    : '직접 재생 가능한 HTTPS 주소 또는 20MB 이하 MP3·M4A 파일을 입력하세요.';
  songForm.elements.thumbnail.value = song?.thumbnail_url || '';
  byId('editor-title').textContent = song ? '곡 수정' : '곡 추가';
  byId('editor-status').textContent = '';
  renderSourceFields();
  byId('editor').showModal();
}

function renderSourceFields() {
  const fields = songForm.elements;
  const youtube = fields.source.value === 'youtube';
  byId('youtube-field').hidden = !youtube;
  byId('audio-fields').hidden = youtube;
  fields.youtubeUrl.disabled = !youtube;
  fields.youtubeUrl.required = youtube;
  fields.audioUrl.disabled = youtube;
  fields.audioFile.disabled = youtube;
}
songForm.elements.source.addEventListener('change', renderSourceFields);

function uploadedPath(url, owner) {
  const prefix = `${projectUrl}/storage/v1/object/public/${bucketName}/${owner}/`;
  if (!url?.startsWith(prefix)) return null;
  const name = url.slice(prefix.length);
  return /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(name) ? `${owner}/${name}` : null;
}

async function releaseThumbnail(url, owner) {
  const path = uploadedPath(url, owner);
  if (!path) return false;
  const { data, error } = await db.from('songs').select('id').eq('user_id', owner)
    .eq('thumbnail_url', url).limit(1);
  if (error) return true;
  if (data.length) return false;
  return Boolean((await db.storage.from(bucketName).remove([path])).error);
}

async function releaseAudio(path, owner) {
  if (!path || !path.startsWith(`${owner}/`)) return false;
  const { data, error } = await db.from('songs').select('id').eq('user_id', owner)
    .eq('audio_path', path).limit(1);
  if (error) return true;
  if (data.length) return false;
  return Boolean((await db.storage.from(audioBucket).remove([path])).error);
}

songForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!user) return;
  const fields = songForm.elements;
  const owner = user.id;
  const previous = editSong;
  byId('editor-status').textContent = '';
  change(async () => {
    const title = fields.title.value.trim();
    const artist = fields.artist.value.trim();
    const useYoutube = fields.source.value === 'youtube';
    const id = useYoutube ? youtubeId(fields.youtubeUrl.value.trim()) : '';
    const direct = useYoutube ? '' : fields.audioUrl.value.trim();
    const mediaFile = useYoutube ? null : fields.audioFile.files[0];
    const image = fields.thumbnail.value.trim();
    const file = fields.file.files[0];
    if (!title || !artist) throw new Error('제목과 가수를 입력해 주세요.');
    if (mediaFile && direct && direct !== previous?.audio_url) throw new Error('오디오 파일과 주소 중 하나를 선택해 주세요.');
    if (!mediaFile && direct && !directAudioUrl(direct)) throw new Error('직접 재생 가능한 HTTPS 오디오 주소를 입력해 주세요.');
    const audioUrl = mediaFile ? null : directAudioUrl(direct) || null;
    let audioPath = useYoutube || mediaFile || audioUrl ? null : previous?.audio_path ?? null;
    if (useYoutube && !id) throw new Error('YouTube 동영상 주소를 입력해 주세요.');
    if (!useYoutube && !mediaFile && !audioUrl && !audioPath) throw new Error('오디오 파일 또는 직접 재생 주소를 입력해 주세요.');
    if (!file && image && !imageUrl(image)) throw new Error('썸네일 주소는 HTTPS 링크여야 합니다.');
    let thumbnail = imageUrl(image) || null;
    const extension = mediaFile?.name.split('.').pop().toLowerCase();
    const mime = extension === 'mp3' ? 'audio/mpeg' : extension === 'm4a' ? 'audio/mp4' : null;
    if (mediaFile && (!mime || !mediaFile.size || mediaFile.size > 20 * 1024 * 1024)) {
      throw new Error('20MB 이하의 MP3 또는 M4A 파일을 선택해 주세요.');
    }
    if (file) {
      const extension = thumbnailTypes[file.type];
      if (!extension || !file.size || file.size > 5 * 1024 * 1024) {
        throw new Error('5MB 이하의 JPG, PNG, WEBP 또는 GIF 이미지를 선택해 주세요.');
      }
      const path = `${owner}/${crypto.randomUUID()}.${extension}`;
      const storage = db.storage.from(bucketName);
      const { error } = await storage.upload(path, file, { contentType: file.type });
      if (error) throw error;
      thumbnail = storage.getPublicUrl(path).data.publicUrl;
    }
    try {
      if (mediaFile) {
        audioPath = `${owner}/${crypto.randomUUID()}.${extension}`;
        const { error } = await db.storage.from(audioBucket).upload(audioPath, mediaFile, { contentType: mime });
        if (error) throw error;
      }
      const values = {
        title, artist, audio_url: audioUrl, audio_path: audioPath, thumbnail_url: thumbnail,
        youtube_url: id ? `https://www.youtube.com/watch?v=${id}` : null,
      };
      const request = previous
        ? db.from('songs').update(values).eq('id', previous.id).eq('user_id', owner)
        : db.from('songs').insert({ ...values, user_id: owner });
      const { error } = await request.select('id').single();
      if (error) throw error;
    } catch (error) {
      await Promise.allSettled([
        file ? releaseThumbnail(thumbnail, owner) : undefined,
        mediaFile ? releaseAudio(audioPath, owner) : undefined,
      ]);
      throw error;
    }
    byId('editor').close();
    const cleanup = await Promise.all([
      previous?.thumbnail_url !== thumbnail && releaseThumbnail(previous?.thumbnail_url, owner),
      previous?.audio_path !== audioPath && releaseAudio(previous?.audio_path, owner),
    ]);
    if (cleanup.some(Boolean)) status('곡을 저장했습니다. 이전 파일 정리를 확인해 주세요.');
    else status('곡을 저장했습니다.', { autoDismiss: true });
    await refresh();
  }, byId('editor-status'));
});

function deleteSong(song) {
  if (busy || !user) return;
  flipAnimation?.cancel();
  if (!byId('youtube').hidden) {
    youtubePlayback.close();
    backFace = false;
    render();
  }
  if (!confirm(`“${song.title}” 곡을 삭제할까요?`)) return;
  const owner = user.id;
  change(async () => {
    const { error } = await db.from('songs').delete().eq('id', song.id).eq('user_id', owner).select('id').single();
    if (error) throw error;
    if (song.id === currentId) resetPlayback();
    const cleanup = await Promise.all([releaseThumbnail(song.thumbnail_url, owner), releaseAudio(song.audio_path, owner)]);
    status(cleanup.some(Boolean) ? '곡을 삭제했습니다. 저장 파일 정리를 확인해 주세요.' : '곡을 삭제했습니다.');
    await refresh();
  });
}

function moveSong(song, anchor, after) {
  change(async () => {
    const { error } = await db.rpc('notionary_reorder_song', {
      song_id: String(song.id),
      anchor_id: String(anchor.id),
      move_after: after,
    });
    if (error) throw error;
    await refresh();
  }).then(() => {
    const row = songs.findIndex(({ id }) => id === song.id);
    if (listOpen && editingList) songList.children[row]?.querySelector('.song-grab')?.focus();
  });
}

function dragSong(event, row, song) {
  if (busy || event.button !== 0) return;
  event.preventDefault();
  const handle = event.currentTarget;
  const pointer = event.pointerId;
  const rows = [...songList.children];
  const listeners = new AbortController();
  const originalY = event.clientY;
  let y = originalY;
  let frame;
  let target;
  let after = false;
  let moving = false;

  function markTarget() {
    const hit = rows.find((item) => item.getBoundingClientRect().bottom > y) || rows.at(-1);
    if (target) target.classList.remove('drop-before', 'drop-after');
    target = hit === row ? undefined : hit;
    if (target) {
      const rect = target.getBoundingClientRect();
      after = y > rect.top + rect.height / 2;
      target.classList.add(after ? 'drop-after' : 'drop-before');
    }
  }

  function update() {
    if (!row.isConnected) {
      listeners.abort();
      return;
    }
    const list = songList.getBoundingClientRect();
    if (y < list.top + 24) songList.scrollTop -= 7;
    else if (y > list.bottom - 24) songList.scrollTop += 7;
    markTarget();
    frame = requestAnimationFrame(update);
  }

  function move(next) {
    if (next.pointerId !== pointer) return;
    y = next.clientY;
    if (moving || Math.abs(y - originalY) < 5) return;
    moving = true;
    row.classList.add('dragging');
    update();
  }

  function finish(next) {
    if (next.pointerId !== pointer) return;
    if (moving && next.type === 'pointerup' && row.isConnected) {
      y = next.clientY;
      markTarget();
    }
    cancelAnimationFrame(frame);
    listeners.abort();
    row.classList.remove('dragging');
    target?.classList.remove('drop-before', 'drop-after');
    if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
    const anchor = songs[rows.indexOf(target)];
    if (next.type === 'pointerup' && anchor && row.isConnected) moveSong(song, anchor, after);
  }

  handle.focus({ preventScroll: true });
  handle.setPointerCapture(pointer);
  document.addEventListener('pointermove', move, { signal: listeners.signal });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, finish, { signal: listeners.signal });
  window.addEventListener('blur', () => finish({ pointerId: pointer, type: 'pointercancel' }), { signal: listeners.signal });
}

function applySession(session) {
  const next = session?.user ?? null;
  if (user?.id === next?.id) return;
  user = next;
  refreshNumber++;
  resetPlayback();
  songs = [];
  editingList = false;
  currentId = null;
  if (!user && byId('editor').open) byId('editor').close();
  if (user && byId('auth').open) byId('auth').close();
  status();
  render();
  if (user) refresh().catch((error) => status(error.message));
}

async function handleAuth() {
  const submit = byId('auth-submit');
  if (submit.disabled) return;
  const feedback = byId('auth-status');
  const username = authForm.elements.username.value.trim();
  const password = authForm.elements.password.value;
  if (!username) {
    feedback.textContent = '아이디를 입력해 주세요.';
    return;
  }
  feedback.textContent = '';
  submit.disabled = true;
  try {
    const response = await fetch(`${projectUrl}/functions/v1/notionary-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishableKey },
      body: JSON.stringify({ username, password }),
      cache: 'no-store',
    });
    if (!response.ok) {
      feedback.textContent = response.status === 401 ? '아이디 또는 비밀번호를 확인해 주세요.'
        : response.status === 429 ? '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.'
          : '로그인 서비스에 연결할 수 없습니다. 배포 설정을 확인해 주세요.';
      return;
    }
    const { access_token, refresh_token } = await response.json();
    const { data, error } = await db.auth.setSession({ access_token, refresh_token });
    if (error || !data.session) throw error || new Error('Missing login session');
    authForm.reset();
    applySession(data.session);
  } catch {
    feedback.textContent = '로그인 연결을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  } finally {
    submit.disabled = false;
  }
}

byId('account').addEventListener('click', () => {
  if (user) {
    change(async () => {
      const { error } = await db.auth.signOut({ scope: 'local' });
      if (error) throw error;
      applySession(null);
    });
    return;
  }
  resetAudio();
  authForm.reset();
  byId('auth-status').textContent = '';
  byId('auth').showModal();
});
authForm.addEventListener('submit', (event) => {
  event.preventDefault();
  handleAuth();
});
byId('password-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = byId('password-status');
  const submit = byId('password-submit');
  if (submit.disabled) return;
  if (form.elements.password.value !== form.elements.confirmPassword.value) {
    feedback.textContent = '두 비밀번호가 일치하지 않습니다.';
    return;
  }
  submit.disabled = true;
  try {
    const { error } = await db.auth.updateUser({ password: form.elements.password.value });
    if (error) throw error;
    form.reset();
    byId('password-setup').close();
    status('비밀번호를 저장했습니다.');
  } catch (error) {
    feedback.textContent = error.message || '비밀번호를 저장하지 못했습니다.';
  } finally {
    submit.disabled = false;
  }
});
byId('add').addEventListener('click', () => openEditor());
byId('edit-list').addEventListener('click', () => {
  editingList = !editingList;
  render();
});
byId('playlist').addEventListener('click', () => {
  flipAnimation?.cancel();
  listOpen = backFace || !listOpen;
  if (!listOpen) editingList = false;
  backFace = false;
  render();
});
let touchPress;
let suppressTouchUntil = 0;
function cancelTouchPress() {
  clearTimeout(touchPress?.timer);
  touchPress = undefined;
}
widget.addEventListener('contextmenu', (event) => {
  if (event.target.closest('dialog')) return;
  event.preventDefault();
  cancelTouchPress();
  if (Date.now() < suppressTouchUntil) return;
  if (event.pointerType === 'touch') suppressTouchUntil = Date.now() + 800;
  flip();
});
widget.addEventListener('keydown', (event) => {
  if (event.target.closest('dialog') || event.repeat) return;
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    flip();
    widget.focus({ preventScroll: true });
  }
});
widget.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || event.target.closest('dialog, input, select, .song-grab')) return;
  cancelTouchPress();
  touchPress = { x: event.clientX, y: event.clientY, timer: setTimeout(() => {
    suppressTouchUntil = Date.now() + 800;
    flip();
  }, 550) };
});
widget.addEventListener('pointermove', (event) => {
  if (touchPress && Math.hypot(event.clientX - touchPress.x, event.clientY - touchPress.y) > 10) cancelTouchPress();
});
for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
  widget.addEventListener(event, cancelTouchPress);
}
widget.addEventListener('click', (event) => {
  if (event.pointerType !== 'touch' || Date.now() >= suppressTouchUntil) return;
  event.preventDefault();
  event.stopPropagation();
}, true);
byId('volume-toggle').addEventListener('click', (event) => {
  const panel = byId('volume-panel');
  panel.hidden = !panel.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) byId('volume').focus();
});
byId('shuffle').addEventListener('click', (event) => {
  shuffled = !shuffled;
  event.currentTarget.setAttribute('aria-pressed', String(shuffled));
});
byId('repeat').addEventListener('click', (event) => {
  repeatTrack = !repeatTrack;
  event.currentTarget.setAttribute('aria-pressed', String(repeatTrack));
});
byId('volume').addEventListener('input', (event) => {
  const value = Number(event.currentTarget.value);
  audio.volume = value / 100;
  youtubePlayback.volume(value);
});
byId('seek').addEventListener('change', (event) => {
  const seconds = Number(event.currentTarget.value);
  if (videoId()) youtubePlayback.seek(seconds);
  else audio.currentTime = seconds;
});
byId('play').addEventListener('click', togglePlayback);
document.querySelectorAll('[data-close]').forEach((control) => {
  control.addEventListener('click', () => {
    if (!busy && !byId('auth-submit').disabled && !byId('password-submit').disabled) control.closest('dialog').close();
  });
});
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('cancel', (event) => {
    if (busy || byId('auth-submit').disabled || byId('password-submit').disabled) event.preventDefault();
  });
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && user && !busy) refresh().catch((error) => status(error.message));
});
setInterval(() => { if (videoId()) updateTransport(); }, 350);
render();
if (db) db.auth.onAuthStateChange((event, session) => setTimeout(() => {
  applySession(session);
  if (event === 'PASSWORD_RECOVERY' && session) {
    byId('password-form').reset();
    byId('password-status').textContent = '';
    if (!byId('password-setup').open) byId('password-setup').showModal();
  }
}, 0));
else status('Supabase에 연결하지 못했습니다. 네트워크를 확인한 후 페이지를 새로고침해 주세요.');
