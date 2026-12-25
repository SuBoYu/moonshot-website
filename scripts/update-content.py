"""Refresh public metadata only; never download or play audio/video."""
import concurrent.futures
import datetime as dt
import email.utils
import json
import os
from pathlib import Path
import re
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
FEED = 'https://feeds.soundon.fm/podcasts/8529b16e-4bf3-4470-87e4-c8ec8ddd5c76.xml'
CHANNEL = 'https://www.youtube.com/@moonshot_official'
CHANNEL_ID = 'UCiNEkd8toUd14Welk7HLt5g'

def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode('utf-8')

def walk(node, key):
    if isinstance(node, dict):
        for name, value in node.items():
            if name == key:
                yield value
            else:
                yield from walk(value, key)
    elif isinstance(node, list):
        for value in node:
            yield from walk(value, key)

def initial(text, variable):
    match = re.search(r'(?:var )?' + variable + r'\s*=\s*', text)
    if not match:
        raise ValueError('YouTube page no longer exposes ' + variable + '; existing snapshots preserved')
    return json.JSONDecoder().raw_decode(text[match.end():])[0]

def seconds(value):
    parts = [int(part) for part in value.split(':')]
    total = 0
    for part in parts:
        total = total * 60 + part
    return total

def podcast_snapshot(text, checked):
    root = ET.fromstring(text)
    items = sorted(root.findall('./channel/item'), key=lambda item: email.utils.parsedate_to_datetime(item.findtext('pubDate')), reverse=True)
    episodes = []
    for item in items[:6]:
        duration = seconds(item.findtext('{http://www.itunes.com/dtds/podcast-1.0.dtd}duration'))
        published = email.utils.parsedate_to_datetime(item.findtext('pubDate')).astimezone(dt.timezone.utc)
        episodes.append({'title': item.findtext('title'), 'url': item.findtext('link'), 'publishedAt': published.date().isoformat(), 'durationMinutes': max(1, round(duration / 60))})
    if len(episodes) < 3 or any(not e['title'] or not e['url'].startswith('https://player.soundon.fm/') for e in episodes):
        raise ValueError('Invalid RSS; existing snapshots preserved')
    return {'source': FEED, 'checkedAt': checked, 'episodes': episodes}

def video_metadata(video_id, short=False):
    if not re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id):
        raise ValueError('Invalid video ID')
    data = initial(fetch('https://www.youtube.com/watch?v=' + video_id), 'ytInitialPlayerResponse')
    details = data.get('videoDetails', {})
    micro = data.get('microformat', {}).get('playerMicroformatRenderer', {})
    upcoming = details.get('isUpcoming', False)
    if details.get('channelId') != CHANNEL_ID or not details.get('title'):
        raise ValueError('Unexpected owner or missing metadata for ' + video_id)
    status = data.get('playabilityStatus', {}).get('status')
    if not upcoming and status != 'OK':
        raise ValueError('Video is not publicly playable: ' + video_id)
    record = {'id': video_id, 'title': details['title'], 'url': 'https://www.youtube.com/' + ('shorts/' if short else 'watch?v=') + video_id, 'status': 'upcoming' if upcoming else 'published'}
    if upcoming:
        scheduled = micro.get('liveBroadcastDetails', {}).get('startTimestamp')
        if scheduled:
            record['scheduledAt'] = scheduled
    else:
        published = dt.datetime.fromisoformat(micro['publishDate'].replace('Z', '+00:00')).astimezone(dt.timezone.utc)
        record.update(publishedAt=published.date().isoformat(), durationSeconds=int(details['lengthSeconds']))
    return record

def youtube_snapshot(videos_text, shorts_text, checked):
    videos_data = initial(videos_text, 'ytInitialData')
    shorts_data = initial(shorts_text, 'ytInitialData')
    for data in [videos_data, shorts_data]:
        if data.get('metadata', {}).get('channelMetadataRenderer', {}).get('externalId') != CHANNEL_ID:
            raise ValueError('Unexpected YouTube channel')
    video_ids = []
    for node in walk(videos_data.get('contents', {}), 'lockupViewModel'):
        if node.get('contentType') == 'LOCKUP_CONTENT_TYPE_VIDEO' and node.get('contentId') not in video_ids:
            video_ids.append(node['contentId'])
    # Support the older public channel renderer as well.
    if not video_ids:
        video_ids = [n['videoId'] for n in walk(videos_data.get('contents', {}), 'videoRenderer')]
    short_ids = [n['onTap']['innertubeCommand']['reelWatchEndpoint']['videoId'] for n in walk(shorts_data.get('contents', {}), 'shortsLockupViewModel')]
    if len(video_ids) < 3 or not short_ids:
        raise ValueError('Incomplete YouTube listing; existing snapshots preserved')
    jobs = [(id, False) for id in video_ids[:7]] + [(id, True) for id in list(dict.fromkeys(short_ids))[:6]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(lambda job: video_metadata(*job), jobs))
    videos = [r for r, job in zip(records, jobs) if not job[1] and r['status'] == 'published'][:6]
    shorts = [r for r, job in zip(records, jobs) if job[1] and r['status'] == 'published']
    upcoming = [r for r, job in zip(records, jobs) if not job[1] and r['status'] == 'upcoming']
    if not videos or not shorts:
        raise ValueError('No published videos or Shorts; existing snapshots preserved')
    for group in [videos, shorts]:
        group.sort(key=lambda r: r['publishedAt'], reverse=True)
    return {'channelId': CHANNEL_ID, 'sources': {'videos': CHANNEL + '/videos', 'shorts': CHANNEL + '/shorts'}, 'checkedAt': checked, 'videos': videos, 'shorts': shorts, 'upcoming': upcoming}

def main():
    checked = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        rss, videos, shorts = list(pool.map(fetch, [FEED, CHANNEL + '/videos', CHANNEL + '/shorts']))
    snapshots = {'episodes.json': podcast_snapshot(rss, checked), 'youtube.json': youtube_snapshot(videos, shorts, checked)}
    # Fetch and validate both sources before touching either checked-in snapshot.
    for name, data in snapshots.items():
        path = ROOT / 'src/data' / name
        temp = path.with_suffix('.json.tmp')
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
        os.replace(temp, path)
    print('Updated Podcast, YouTube and Shorts metadata. Review snapshots, then build.')

if __name__ == '__main__':
    main()
