import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('updater', Path(__file__).with_name('update-content.py'))
u = importlib.util.module_from_spec(spec)
spec.loader.exec_module(u)
IDS = ['nB1SwRzIs_E', 'ZCk2k-eANJA', 'IGQue8bkJ3o']
SHORT = 'Vjii61TxPSg'
def listing(ids, short=False, owner=u.CHANNEL_ID):
    nodes = [{'shortsLockupViewModel': {'onTap': {'innertubeCommand': {'reelWatchEndpoint': {'videoId': id}}}, 'overlayMetadata': {'primaryText': {'content': id}}}} if short else {'lockupViewModel': {'contentType': 'LOCKUP_CONTENT_TYPE_VIDEO', 'contentId': id, 'metadata': {'lockupMetadataViewModel': {'title': {'content': id}}}, 'contentImage': {'thumbnailViewModel': {'overlays': [{'thumbnailBottomOverlayViewModel': {'badges': [{'thumbnailBadgeViewModel': {'text': '1:00'}}]}}]}}}} for id in ids]
    return 'var ytInitialData = ' + json.dumps({'metadata': {'channelMetadataRenderer': {'externalId': owner}}, 'contents': nodes}) + ';'
def player(id, owner=u.CHANNEL_ID):
    return 'var ytInitialPlayerResponse = ' + json.dumps({'videoDetails': {'channelId': owner, 'title': id, 'lengthSeconds': '60'}, 'microformat': {'playerMicroformatRenderer': {'publishDate': '2026-12-01T00:00:00+00:00'}}, 'playabilityStatus': {'status': 'OK'}}) + ';'

class RefreshTests(unittest.TestCase):
    def test_known_listed_video_missing_details_keeps_verified_record_and_refreshes_others(self):
        cached = {'id': IDS[2], 'title': IDS[2], 'url': 'https://www.youtube.com/watch?v=' + IDS[2], 'status': 'published', 'publishedAt': '2026-03-30', 'durationSeconds': 2104}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory);(root / 'src/data').mkdir(parents=True)
            (root / 'src/data/youtube.json').write_text(json.dumps({'channelId': u.CHANNEL_ID, 'videos': [cached], 'shorts': [], 'upcoming': []}))
            def response(url):
                id = url.split('v=')[1]
                return 'var ytInitialPlayerResponse = {"playabilityStatus":{"status":"LOGIN_REQUIRED"}};' if id == IDS[2] else player(id)
            with patch.object(u, 'ROOT', root), patch.object(u, 'fetch', side_effect=response):
                result = u.youtube_snapshot(listing(IDS), listing([SHORT], True), 'checked')
            self.assertIn(cached, result['videos'])
            self.assertEqual(len(result['videos']), 3)
            self.assertEqual(result['shorts'][0]['id'], SHORT)

    def run_listing(self, response, ids=IDS, cached_title=None, video_listing=None):
        cached = {'id': IDS[2], 'title': cached_title or IDS[2], 'url': 'https://www.youtube.com/watch?v=' + IDS[2], 'status': 'published', 'publishedAt': '2026-03-30', 'durationSeconds': 2104}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'src/data').mkdir(parents=True)
            (root / 'src/data/youtube.json').write_text(json.dumps({'channelId': u.CHANNEL_ID, 'videos': [cached], 'shorts': [], 'upcoming': []}))
            with patch.object(u, 'ROOT', root), patch.object(u, 'fetch', side_effect=response):
                return u.youtube_snapshot(video_listing or listing(ids), listing([SHORT], True), 'checked')

    def test_redirect_loop_for_known_listed_video_reuses_verified_cache(self):
        def response(url):
            id = url.split('v=')[1]
            if id == IDS[2]:
                raise urllib.error.HTTPError(url, 302, 'redirect loop', {}, None)
            return player(id)
        result = self.run_listing(response)
        self.assertIn(IDS[2], [record['id'] for record in result['videos']])

    def test_http_not_found_never_reuses_cache(self):
        with self.assertRaisesRegex(ValueError, 'YouTube rejected video'):
            self.run_listing(lambda url: (_ for _ in ()).throw(urllib.error.HTTPError(url, 404, 'Not Found', {}, None)))

    def test_real_owner_mismatch_never_reuses_cache(self):
        with self.assertRaisesRegex(ValueError, 'Unexpected owner'):
            self.run_listing(lambda url: player(url.split('v=')[1], owner='different-channel'))

    def test_unknown_video_missing_metadata_still_fails(self):
        def response(url):
            id = url.split('v=')[1]
            return 'var ytInitialPlayerResponse = {};' if id == IDS[0] else player(id)
        with self.assertRaisesRegex(ValueError, 'Cannot verify new or changed'):
            self.run_listing(response)

    def test_changed_title_does_not_reuse_old_cache(self):
        def response(url):
            id = url.split('v=')[1]
            return 'var ytInitialPlayerResponse = {};' if id == IDS[2] else player(id)
        with self.assertRaisesRegex(ValueError, 'Cannot verify new or changed'):
            self.run_listing(response, cached_title='outdated title')

    def test_explicitly_unavailable_video_does_not_reuse_cache(self):
        def response(url):
            id = url.split('v=')[1]
            return 'var ytInitialPlayerResponse = {"playabilityStatus":{"status":"ERROR"}};' if id == IDS[2] else player(id)
        with self.assertRaisesRegex(ValueError, 'not publicly available'):
            self.run_listing(response)

    def test_seventh_archive_video_is_not_requested_when_six_are_published(self):
        ids = IDS + ['x0s2J8Ravv4', 'yWZ2L6K4LQ4', 'Ya40FICfDpk', 'tZ48SE4s3f8']
        requested = []
        def response(url):
            id = url.split('v=')[1]; requested.append(id)
            if id == ids[6]: raise AssertionError('Unneeded archive request')
            return player(id)
        result = self.run_listing(response, ids=ids)
        self.assertEqual(len(result['videos']), 6)
        self.assertNotIn(ids[6], requested)

    def test_cached_published_record_is_not_used_for_upcoming_listing(self):
        def response(url):
            id = url.split('v=')[1]
            return 'var ytInitialPlayerResponse = {};' if id == IDS[2] else player(id)
        with self.assertRaisesRegex(ValueError, 'Cannot verify new or changed'):
            self.run_listing(response, video_listing=listing(IDS).replace('1:00', 'UPCOMING'))

    def test_unverified_channel_listing_fails_even_with_cached_record(self):
        with self.assertRaisesRegex(ValueError, 'Unexpected YouTube channel'):
            self.run_listing(lambda url: player(url.split('v=')[1]), video_listing=listing(IDS, owner='other-channel'))

if __name__ == '__main__': unittest.main()
