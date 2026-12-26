"""Refresh six episodes from the official RSS, preserving the video snapshot."""
import datetime as dt
import importlib.util
from pathlib import Path
import json

spec = importlib.util.spec_from_file_location('content_update', Path(__file__).with_name('update-content.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
snapshot = module.podcast_snapshot(module.fetch(module.FEED), dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'))
module.ROOT.joinpath('src/data/episodes.json').write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + '\n')
print('Updated six Podcast episodes. Use npm run content:update to also refresh YouTube and Shorts.')
