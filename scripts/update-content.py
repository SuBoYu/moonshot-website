"""Refresh public metadata only; never download or play audio/video."""
import concurrent.futures
import datetime as dt
import email.utils
import json
import os
from pathlib import Path
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
FEED = 'https://feeds.soundon.fm/podcasts/8529b16e-4bf3-4470-87e4-c8ec8ddd5c76.xml'
CHANNEL = 'https://www.youtube.com/@moonshot_official'
CHANNEL_ID = 'UCiNEkd8toUd14Welk7HLt5g'

class MetadataUnavailable(ValueError):
    """A temporary/incomplete upstream response, not proof of a different owner."""


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.read().decode('utf-8')
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(0.5 * (attempt + 1))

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
    try:
        text = fetch('https://www.youtube.com/watch?v=' + video_id)
    except urllib.error.HTTPError as error:
        # urllib raises a 30x HTTPError after exhausting redirect handling.
        # This is a failed metadata request, not evidence that a video was removed.
        if error.code in (301, 302, 303, 307, 308, 429) or error.code >= 500:
            raise MetadataUnavailable('Temporary YouTube HTTP response for ' + video_id) from error
        raise ValueError('YouTube rejected video ' + video_id) from error
    except (urllib.error.URLError, TimeoutError):
        raise MetadataUnavailable('YouTube connection unavailable for ' + video_id)
    try:
        data = initial(text, 'ytInitialPlayerResponse')
    except ValueError as error:
        raise MetadataUnavailable('Incomplete YouTube page for ' + video_id) from error
    details = data.get('videoDetails', {})
    micro = data.get('microformat', {}).get('playerMicroformatRenderer', {})
    upcoming = details.get('isUpcoming', False)
    owner = details.get('channelId')
    status = data.get('playabilityStatus', {}).get('status')
    if owner and owner != CHANNEL_ID:
        raise ValueError('Unexpected owner for ' + video_id)
    if status in ('ERROR', 'UNPLAYABLE'):
        raise ValueError('Video is not publicly available: ' + video_id)
    if not owner or not details.get('title'):
        raise MetadataUnavailable('Missing YouTube metadata for ' + video_id)
    if not upcoming and status != 'OK':
        raise MetadataUnavailable('YouTube playback metadata unavailable for ' + video_id)
    record = {'id': video_id, 'title': details['title'], 'url': 'https://www.youtube.com/' + ('shorts/' if short else 'watch?v=') + video_id, 'status': 'upcoming' if upcoming else 'published'}
    if upcoming:
        scheduled = micro.get('liveBroadcastDetails', {}).get('startTimestamp')
        if scheduled:
            record['scheduledAt'] = scheduled
    else:
        try:
            published = dt.datetime.fromisoformat(micro['publishDate'].replace('Z', '+00:00')).astimezone(dt.timezone.utc)
            duration = int(details['lengthSeconds'])
            if duration < 1: raise ValueError('Missing duration')
        except (KeyError, ValueError) as error:
            raise MetadataUnavailable('Missing publication details for ' + video_id) from error
        record.update(publishedAt=published.date().isoformat(), durationSeconds=duration)
    return record

def youtube_snapshot(videos_text, shorts_text, checked):
    videos_data = initial(videos_text, 'ytInitialData')
    shorts_data = initial(shorts_text, 'ytInitialData')
    for data in [videos_data, shorts_data]:
        if data.get('metadata', {}).get('channelMetadataRenderer', {}).get('externalId') != CHANNEL_ID:
            raise ValueError('Unexpected YouTube channel')
    video_ids, listing_titles, listed_published = [], {}, set()
    for node in walk(videos_data.get('contents', {}), 'lockupViewModel'):
        video_id = node.get('contentId')
        if node.get('contentType') != 'LOCKUP_CONTENT_TYPE_VIDEO' or video_id in video_ids:
            continue
        video_ids.append(video_id)
        listing_titles[video_id] = node.get('metadata', {}).get('lockupMetadataViewModel', {}).get('title', {}).get('content')
        badges = [badge.get('text', '') for badge in walk(node.get('contentImage', {}), 'thumbnailBadgeViewModel')]
        if any(re.fullmatch(r'\d+(?::\d{2}){1,2}', text) for text in badges) and not any(re.search(r'upcoming|scheduled|即將|首播預告', text, re.I) for text in badges):
            listed_published.add(video_id)
    if not video_ids:
        for node in walk(videos_data.get('contents', {}), 'videoRenderer'):
            video_id = node['videoId']; video_ids.append(video_id)
            title = node.get('title', {})
            listing_titles[video_id] = title.get('simpleText') or ''.join(r.get('text', '') for r in title.get('runs', []))
            length = node.get('lengthText', {}).get('simpleText', '')
            if re.fullmatch(r'\d+(?::\d{2}){1,2}', length) and not node.get('upcomingEventData'): listed_published.add(video_id)
    short_ids = []
    for node in walk(shorts_data.get('contents', {}), 'shortsLockupViewModel'):
        video_id = node['onTap']['innertubeCommand']['reelWatchEndpoint']['videoId']
        if video_id not in short_ids: short_ids.append(video_id)
        listing_titles[video_id] = node.get('overlayMetadata', {}).get('primaryText', {}).get('content')
        listed_published.add(video_id)
    if len(video_ids) < 3 or not short_ids:
        raise ValueError('Incomplete YouTube listing; existing snapshots preserved')
    previous = {}
    cached_path = ROOT / 'src/data/youtube.json'
    if cached_path.exists():
        cached = json.loads(cached_path.read_text())
        if cached.get('channelId') == CHANNEL_ID:
            for key in ['videos', 'shorts']:
                for record in cached.get(key, []): previous[(record['id'], key == 'shorts')] = record
    reused = []
    def verified_metadata(job):
        video_id, short = job
        try:
            return video_metadata(video_id, short)
        except MetadataUnavailable as error:
            cached = previous.get(job)
            url = 'https://www.youtube.com/' + ('shorts/' if short else 'watch?v=') + video_id
            # Reuse only a previously verified published record that still appears with the
            # same title on the current official channel, with no upcoming badge.
            if not (cached and cached.get('status') == 'published' and cached.get('url') == url
                    and cached.get('title') == listing_titles.get(video_id) and video_id in listed_published
                    and re.fullmatch(r'\d{4}-\d{2}-\d{2}', cached.get('publishedAt', ''))
                    and isinstance(cached.get('durationSeconds'), int) and cached['durationSeconds'] > 0):
                raise ValueError('Cannot verify new or changed video ' + video_id + '; existing snapshots preserved') from error
            print('WARNING: Reusing previously verified metadata for ' + video_id + ' (current official listing matched)', file=sys.stderr)
            reused.append(video_id)
            return dict(cached)
    # Avoid querying an unnecessary seventh archive video when six published items are already available.
    jobs = [(id, False) for id in video_ids[:6]] + [(id, True) for id in short_ids[:6]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        records = list(pool.map(verified_metadata, jobs))
    videos = [r for r, job in zip(records, jobs) if not job[1] and r['status'] == 'published']
    shorts = [r for r, job in zip(records, jobs) if job[1] and r['status'] == 'published']
    upcoming = [r for r, job in zip(records, jobs) if not job[1] and r['status'] == 'upcoming']
    for video_id in video_ids[6:10]:
        if len(videos) >= 6: break
        record = verified_metadata((video_id, False))
        (upcoming if record['status'] == 'upcoming' else videos).append(record)
    if not videos or not shorts:
        raise ValueError('No published videos or Shorts; existing snapshots preserved')
    for group in [videos, shorts]:
        group.sort(key=lambda r: r['publishedAt'], reverse=True)
    result = {'channelId': CHANNEL_ID, 'sources': {'videos': CHANNEL + '/videos', 'shorts': CHANNEL + '/shorts'}, 'checkedAt': checked, 'videos': videos, 'shorts': shorts, 'upcoming': upcoming}
    if reused: result['reusedMetadataIds'] = sorted(reused)
    return result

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
