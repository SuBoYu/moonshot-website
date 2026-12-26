import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderContent, validateContent, matchPodcastVideo } from './content.mjs';
const podcast = JSON.parse(await readFile(new URL('../src/data/episodes.json', import.meta.url)));
const youtube = JSON.parse(await readFile(new URL('../src/data/youtube.json', import.meta.url)));
test('published content and premiere previews render in separate groups', () => {
  const html = renderContent(podcast, youtube);
  for (const item of [...podcast.episodes, ...youtube.videos, ...youtube.shorts]) assert.ok(html.includes(item.url.replaceAll('&', '&amp;')));
  const publishedSection = html.split('id="videos"')[1].split('premiere-note')[0];
  for (const item of youtube.upcoming) assert.ok(!publishedSection.includes(item.url));
  assert.ok(!html.includes('籌備中')); assert.ok(!html.includes('即將推出'));
});
test('invalid playback status and foreign or duplicate URLs fail the build', () => {
  for (const mutate of [y => y.videos[0].status = 'upcoming', y => y.videos[0].url = 'https://example.com/watch', y => y.shorts[0] = y.videos[0]]) {
    const bad = structuredClone(youtube); mutate(bad); assert.throws(() => validateContent(podcast, bad));
  }
});
test('latest published video is featured, and players load only after a user action', () => {
  const html = renderContent(podcast, youtube);
  const feature = html.split('content-feature-copy')[1].split('</article>')[0];
  assert.ok(feature.includes(`data-video-key="${youtube.videos[0].id}"`));
  assert.ok(!html.includes('<iframe'));
  assert.ok(html.includes('data-podcast-index="0"'));
  assert.ok(html.includes('href="#listen" data-podcast-index="0"'));
});
test('titles are safely escaped in HTML and embedded data', () => {
  const p = structuredClone(podcast), y = structuredClone(youtube);
  p.episodes[0].title = '<test & "title">'; y.videos[0].title = '</script><img src=x>';
  const html = renderContent(p, y);
  assert.ok(html.includes('&lt;test &amp; &quot;title&quot;&gt;')); assert.ok(!html.includes('<test'));
  const data = html.match(/<script type="application\/json" id="media-content-data">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(data).videos[0].title, y.videos[0].title); assert.ok(!data.includes('</script>'));
});

test('Podcast video matching handles renamed season episodes and rejects ambiguous matches', () => {
  const episode = { title: 'S2 EP01｜Moonshot 第二季回歸' };
  const video = { title: '飛到德州看 Starship｜Moonshot S2 EP01', id: 'example0001' };
  assert.equal(matchPodcastVideo(episode, [video]), video);
  assert.equal(matchPodcastVideo(episode, [{ title: 'EP01 第一季' }]), undefined);
  assert.equal(matchPodcastVideo(episode, [video, { ...video, id: 'example0002' }]), undefined);
  const html = renderContent(podcast, youtube);
  const payload = JSON.parse(html.match(/<script type="application\/json" id="media-content-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(payload.episodeVideos[0], 'ZCk2k-eANJA');
  assert.equal(payload.episodeVideos[2], 'Ya40FICfDpk');
});
