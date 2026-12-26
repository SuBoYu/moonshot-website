const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = value => value.replaceAll('-', '.');
const duration = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const external = 'target="_blank" rel="noopener noreferrer"';
export function validateContent(podcast, youtube) {
  if (!Array.isArray(podcast.episodes) || !podcast.episodes.length) throw Error('Missing podcast episodes');
  for (const e of podcast.episodes) {
    const url = new URL(e.url);
    if (!e.title || url.protocol !== 'https:' || url.hostname !== 'player.soundon.fm' || !/^\d{4}-\d{2}-\d{2}$/.test(e.publishedAt) || !Number.isInteger(e.durationMinutes) || e.durationMinutes < 1) throw Error('Invalid podcast metadata');
  }
  const seen = new Set();
  for (const key of ['videos', 'shorts', 'upcoming']) {
    if (!Array.isArray(youtube[key]) || (key !== 'upcoming' && !youtube[key].length)) throw Error('Missing YouTube group: ' + key);
    for (const v of youtube[key]) {
      const expected = 'https://www.youtube.com/' + (key === 'shorts' ? 'shorts/' : 'watch?v=') + v.id;
      if (!/^[\w-]{11}$/.test(v.id) || !v.title || v.url !== expected || seen.has(v.id)) throw Error('Invalid or duplicate YouTube metadata');
      seen.add(v.id);
      if (key === 'upcoming' ? v.status !== 'upcoming' : v.status !== 'published' || !/^\d{4}-\d{2}-\d{2}$/.test(v.publishedAt) || !Number.isInteger(v.durationSeconds) || v.durationSeconds < 1) throw Error('Invalid YouTube publication status');
    }
  }
  for (const group of [podcast.episodes, youtube.videos, youtube.shorts]) {
    if (group.some((e, i) => i && e.publishedAt > group[i - 1].publishedAt)) throw Error('Content must be newest first');
  }
}
export function matchPodcastVideo(episode, videos) {
  const exact = videos.filter(v => v.title === episode.title);
  if (exact.length === 1) return exact[0];
  const key = title => {
    const season = title.match(/\bS(\d+)\s*EP\s*0*(\d+)/i);
    if (season) return `${Number(season[1])}:${Number(season[2])}`;
    const first = title.match(/\bEP\s*0*(\d+)/i);
    return first ? `1:${Number(first[1])}` : null;
  };
  const id = key(episode.title);
  const matches = id ? videos.filter(v => key(v.title) === id) : [];
  return matches.length === 1 ? matches[0] : undefined;
}
export function renderContent(podcast, youtube) {
  validateContent(podcast, youtube);
  const featured = youtube.videos[0];
  const image = (v, short = false) => `<img src="https://i.ytimg.com/vi/${v.id}/${short ? 'frame0.jpg' : 'hqdefault.jpg'}" alt="" width="480" height="360" loading="lazy" decoding="async">`;
  const videoLink = (v, short = false) => `href="${escape(v.url)}" data-video-key="${v.id}" data-video-kind="${short ? 'short' : 'long'}"`;
  const podcastLink = i => `href="#listen" data-podcast-index="${i}" aria-haspopup="dialog"`;
  const card = (v, short = false) => `<a class="media-card${short ? ' media-short' : ''}" ${videoLink(v, short)} aria-haspopup="dialog"><div class="media-image">${image(v, short)}<span class="media-play" aria-hidden="true">▶</span><span class="media-duration">${duration(v.durationSeconds)}</span></div><div class="media-card-copy"><p class="media-meta"><time datetime="${v.publishedAt}">${date(v.publishedAt)}</time> · ${short ? 'Shorts' : 'YouTube'}</p><h4>${escape(v.title)}</h4><span class="media-action">${short ? '站內看短片' : '站內觀看'}</span></div></a>`;
  const audio = (e, i) => `<a class="podcast-item" ${podcastLink(i)}><span class="podcast-format" aria-hidden="true">◉</span><div><p class="media-meta"><time datetime="${e.publishedAt}">${date(e.publishedAt)}</time> · ${e.durationMinutes} 分鐘</p><h4>${escape(e.title)}</h4></div><span class="media-action">選擇平台</span></a>`;
  const more = (group, label, render) => group.length > 3 ? `<details class="media-more"><summary>查看更多${label}（${group.length - 3}）</summary>${render(group.slice(3))}</details>` : '';
  const data = JSON.stringify({ episodes: podcast.episodes, episodeVideos: podcast.episodes.map(e => matchPodcastVideo(e, youtube.videos)?.id ?? null), videos: youtube.videos, shorts: youtube.shorts }).replace(/</g, '\\u003c');
  return `<section class="episodes wrap media-hub" id="episodes" aria-labelledby="episodes-heading">
    <div class="section-head"><div><div class="kicker">LATEST / KEEP EXPLORING</div><h2 id="episodes-heading">最近，我們在探索什麼？</h2></div><p>先看一段，再聊深一點。<br>用你喜歡的方式，加入這次探索。</p></div>
    <nav class="media-jumps" aria-label="內容分類"><a href="#videos">看完整影片</a><a href="#shorts">快速看 Shorts</a><a href="#podcasts">聽 Podcast</a></nav>
    <article class="content-feature"><a class="content-feature-art" ${videoLink(featured)} aria-label="站內播放：${escape(featured.title)}" aria-haspopup="dialog">${image(featured)}<span class="media-play" aria-hidden="true">▶</span></a><div class="content-feature-copy"><p class="media-meta">最新影片 · <time datetime="${featured.publishedAt}">${date(featured.publishedAt)}</time></p><h3>${escape(featured.title)}</h3><p>在這裡觀看完整影片，跟著 Moonshot 一起走進現場、打開新視角。</p><div class="media-ctas"><a class="media-primary" ${videoLink(featured)} aria-haspopup="dialog">立即播放</a><a class="media-secondary" href="https://www.youtube.com/@moonshot_official" ${external}>到 YouTube 訂閱</a></div></div></article>
    <section class="media-group" id="videos" aria-labelledby="videos-heading"><div class="media-group-head"><h3 id="videos-heading">把探索，帶到畫面裡。</h3><a href="${youtube.sources.videos}" ${external}>所有 YouTube 影片</a></div><div class="media-grid">${youtube.videos.slice(0, 3).map(v => card(v)).join('')}</div>${more(youtube.videos, '長影片', list => `<div class="media-grid">${list.map(v => card(v)).join('')}</div>`)}${youtube.upcoming.map(v => `<aside class="premiere-note"><span class="media-meta">YouTube 首播預告</span><a href="${escape(v.url)}" ${external}>${escape(v.title)}</a><p>目前由 YouTube 標示為待首播；時間與播放狀態請以影片頁面為準。</p></aside>`).join('')}</section>
    <section class="media-group" id="shorts" aria-labelledby="shorts-heading"><div class="media-group-head"><div><h3 id="shorts-heading">一點時間，也能打開新視角。</h3><p class="media-group-note">點開即看，喜歡這個話題再繼續探索。</p></div><a href="${youtube.sources.shorts}" ${external}>所有 Shorts</a></div><div class="shorts-grid">${youtube.shorts.map(v => card(v, true)).join('')}</div></section>
    <section class="media-group" id="podcasts" aria-labelledby="podcasts-heading"><div class="media-group-head"><div><h3 id="podcasts-heading">戴上耳機，聽一場好對話。</h3><p class="media-group-note">選擇你習慣的收聽平台，讓探索繼續。</p></div><a href="#listen" data-podcast-index="all" aria-haspopup="dialog">選擇收聽平台</a></div><div class="podcast-list">${podcast.episodes.slice(0, 3).map(audio).join('')}</div>${more(podcast.episodes, 'Podcast', list => `<div class="podcast-list">${list.map((e, i) => audio(e, i + 3)).join('')}</div>`)}</section>
    <p class="media-source">內容依官方 <a href="${escape(podcast.source)}" ${external}>Podcast RSS</a> 與 <a href="${youtube.sources.videos}" ${external}>YouTube 頻道</a> 整理。各平台發布時間與內容可能不同。</p>
    <script type="application/json" id="media-content-data">${data}</script>
    <dialog class="media-dialog" id="media-dialog" aria-labelledby="media-dialog-title"><div class="media-dialog-head"><h2 id="media-dialog-title"></h2><button type="button" class="media-dialog-close" aria-label="關閉播放與收聽視窗" autofocus>×</button></div><div id="media-dialog-body"></div></dialog>
  </section>`;
}
