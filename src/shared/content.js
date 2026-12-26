(() => {
  const source = document.getElementById('media-content-data');
  const dialog = document.getElementById('media-dialog');
  if (!source || !dialog || typeof dialog.showModal !== 'function') return;
  let data;
  try { data = JSON.parse(source.textContent); } catch { return; }
  const title = document.getElementById('media-dialog-title');
  const body = document.getElementById('media-dialog-body');
  const close = dialog.querySelector('.media-dialog-close');
  const videos = new Map([...data.videos, ...data.shorts].map(v => [v.id, v]));
  let opener;
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  function link(text, url, className) {
    const a = node('a', className, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function reset() { body.replaceChildren(); dialog.classList.remove('is-short'); }
  function open(trigger, heading) {
    if (!dialog.open) opener = trigger;
    reset(); title.textContent = heading;
  }
  function show() { if (!dialog.open) dialog.showModal(); document.documentElement.classList.add('media-modal-open'); close.focus(); }
  function podcast(trigger) {
    const index = trigger.dataset.podcastIndex;
    const episode = index === 'all' ? null : data.episodes[Number(index)];
    if (index !== 'all' && !episode) return false;
    open(trigger, '選擇收聽平台');
    body.append(node('p', 'podcast-selected-title', episode ? episode.title : 'Moonshot 射月計畫'));
    const youtube = episode ? videos.get(data.episodeVideos[Number(index)]) : null;
    body.append(node('p', 'media-dialog-note', episode ? (youtube ? 'YouTube 可在本站觀看本集影像版；Spotify、Apple Podcasts 等平台會開啟節目頁。' : '選擇慣用的平台。YouTube 會開啟頻道頁；SoundOn 可直接開啟本集。') : '選擇你習慣的平台，前往 Moonshot 節目或頻道頁。'));
    const platforms = [
      ['Spotify', 'https://open.spotify.com/show/4ytjr50iW6kEt5bLUNmVwe', '節目頁'],
      ['Apple Podcasts', 'https://podcasts.apple.com/podcast/1682741765', '節目頁'],
      ['YouTube', youtube ? youtube.url : 'https://www.youtube.com/@moonshot_official', youtube ? '站內觀看本集' : '頻道頁'],
      ['KKBOX', 'https://podcast.kkbox.com/tw/channel/-mO7bOBnQApXOhbmie', '節目頁'],
      ['SoundOn', episode ? episode.url : 'https://sndn.link/moonshot', episode ? '直接收聽本集' : '節目頁']
    ];
    let saved;
    try { saved = localStorage.getItem('moonshot.podcastPlatform'); } catch {}
    const list = node('div', 'podcast-platform-options');
    for (const [name, url, destination] of platforms) {
      const a = link('', url, 'podcast-platform-option');
      a.append(node('strong', '', name), node('span', '', destination + (saved === name ? ' · 上次使用' : '')));
      a.addEventListener('click', event => {
        try { localStorage.setItem('moonshot.podcastPlatform', name); } catch {}
        if (name === 'YouTube' && youtube && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          video({ dataset: { videoKey: youtube.id, videoKind: 'long' } });
        }
      });
      list.append(a);
    }
    body.append(list); show(); return true;
  }
  function video(trigger) {
    const v = videos.get(trigger.dataset.videoKey);
    if (!v || !/^[\w-]{11}$/.test(v.id)) return false;
    const short = trigger.dataset.videoKind === 'short';
    open(trigger, v.title);
    dialog.classList.toggle('is-short', short);
    const frame = node('div', 'video-frame');
    const iframe = node('iframe');
    iframe.title = v.title;
    iframe.src = `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.append(iframe); body.append(frame);
    const actions = node('div', 'video-dialog-actions');
    actions.append(link('在 YouTube 觀看', v.url, 'media-secondary'), link('訂閱 Moonshot', 'https://www.youtube.com/@moonshot_official', 'media-primary'));
    // Reviewed links between existing Shorts and their full episode; new unmatched clips browse the library.
    const related = { Vjii61TxPSg: 'nB1SwRzIs_E', VrlmfdVVTdU: 'ZCk2k-eANJA', FrMKIfPjPKg: 'x0s2J8Ravv4', pgqNf7EctnY: 'x0s2J8Ravv4', HiPhQ9Kjs40: 'Ya40FICfDpk', pmgc78twQaA: 'Ya40FICfDpk' };
    const relatedId = short && related[v.id];
    const relatedTrigger = relatedId && document.querySelector(`a[data-video-key="${relatedId}"]`);
    const explore = node('button', 'media-explore', short ? (relatedTrigger ? '看這集完整版' : '繼續看完整影片') : '選一集 Podcast 來聽');
    explore.type = 'button';
    explore.addEventListener('click', () => {
      if (relatedTrigger) { video(relatedTrigger); return; }
      dialog.close(); const target = document.getElementById(short ? 'videos' : 'podcasts'); target.scrollIntoView({ behavior: 'auto', block: 'start' });
      target.querySelector('a')?.focus({ preventScroll: true });
    });
    actions.append(explore); body.append(actions, node('p', 'media-dialog-note', '若影片無法在此播放，可選擇「在 YouTube 觀看」。'));
    show(); return true;
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('a[data-podcast-index], a[data-video-key]');
    if (!trigger || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const handled = trigger.hasAttribute('data-podcast-index') ? podcast(trigger) : video(trigger);
    if (handled) event.preventDefault();
  });
  close.addEventListener('click', () => dialog.close());
  // Native dialog traps focus and handles Escape. Remove iframe on every close to stop playback.
  dialog.addEventListener('close', () => {
    reset(); document.documentElement.classList.remove('media-modal-open');
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) {
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  }});
})();
