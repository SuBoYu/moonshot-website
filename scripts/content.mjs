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
export function renderContent(podcast, youtube) {
  validateContent(podcast, youtube);
  const latest = podcast.episodes[0];
  const companion = youtube.videos.find(v => v.title === latest.title);
  const image = (v, short = false) => `<img src="https://i.ytimg.com/vi/${v.id}/${short ? 'frame0.jpg' : 'hqdefault.jpg'}" alt="" width="480" height="360" loading="lazy" decoding="async">`;
  const card = (v, short = false) => `<a class="media-card${short ? ' media-short' : ''}" href="${escape(v.url)}" ${external}><div class="media-image">${image(v, short)}<span class="media-duration">${duration(v.durationSeconds)}</span></div><div class="media-card-copy"><p class="media-meta"><time datetime="${v.publishedAt}">${date(v.publishedAt)}</time> · ${short ? 'Shorts' : 'YouTube'}</p><h4>${escape(v.title)}</h4><span class="media-action">${short ? '觀看短影片' : '觀看完整影片'}</span></div></a>`;
  return `<section class="episodes wrap media-hub" id="episodes" aria-labelledby="episodes-heading">
    <div class="section-head"><div><div class="kicker">LATEST / KEEP EXPLORING</div><h2 id="episodes-heading">最近，我們在探索什麼？</h2></div><p>用一段對話、一支影片，<br>找到下一個讓你好奇的問題。</p></div>
    <nav class="media-jumps" aria-label="內容分類"><a href="#podcasts">Podcast</a><a href="#videos">YouTube 長影片</a><a href="#shorts">短影片 Shorts</a></nav>
    <article class="content-feature"><div class="content-feature-art">${companion ? image(companion) : '<img src="/brand/logo-ivory.svg" alt="" width="1400" height="350">'}</div><div class="content-feature-copy"><p class="media-meta">最新 Podcast · <time datetime="${latest.publishedAt}">${date(latest.publishedAt)}</time></p><h3>${escape(latest.title)}</h3><p>${latest.durationMinutes} 分鐘的完整對談。${companion ? '也可以前往 YouTube 觀看影像版。' : '選擇你習慣的方式，加入這次探索。'}</p><div class="media-ctas"><a class="media-primary" href="${escape(latest.url)}" ${external}>收聽 Podcast</a>${companion ? `<a class="media-secondary" href="${escape(companion.url)}" ${external}>觀看 YouTube</a>` : ''}</div></div></article>
    <section class="media-group" id="podcasts" aria-labelledby="podcasts-heading"><div class="media-group-head"><h3 id="podcasts-heading">戴上耳機，聽一場好對話。</h3><a href="https://sndn.link/moonshot" ${external}>所有 Podcast</a></div><div class="podcast-list">${podcast.episodes.map(e => `<a class="podcast-item" href="${escape(e.url)}" ${external}><span class="podcast-format" aria-hidden="true">◉</span><div><p class="media-meta"><time datetime="${e.publishedAt}">${date(e.publishedAt)}</time> · ${e.durationMinutes} 分鐘</p><h4>${escape(e.title)}</h4></div><span class="media-action">收聽</span></a>`).join('')}</div></section>
    <section class="media-group" id="videos" aria-labelledby="videos-heading"><div class="media-group-head"><h3 id="videos-heading">把探索，帶到畫面裡。</h3><a href="${youtube.sources.videos}" ${external}>所有 YouTube 影片</a></div><div class="media-grid">${youtube.videos.map(v => card(v)).join('')}</div>${youtube.upcoming.map(v => `<aside class="premiere-note"><span class="media-meta">YouTube 首播預告</span><a href="${escape(v.url)}" ${external}>${escape(v.title)}</a><p>目前由 YouTube 標示為待首播；時間與播放狀態請以影片頁面為準。</p></aside>`).join('')}</section>
    <section class="media-group" id="shorts" aria-labelledby="shorts-heading"><div class="media-group-head"><h3 id="shorts-heading">一點時間，也能打開新視角。</h3><a href="${youtube.sources.shorts}" ${external}>所有 Shorts</a></div><div class="shorts-grid">${youtube.shorts.map(v => card(v, true)).join('')}</div></section>
    <p class="media-source">內容依官方 <a href="${escape(podcast.source)}" ${external}>Podcast RSS</a> 與 <a href="${youtube.sources.videos}" ${external}>YouTube 頻道</a> 整理。各平台發布時間與內容可能不同。</p>
  </section>`;
}
