"""Shared settings for the e2e suite. BASE_URL points at the running app (default: the npm run test:e2e server)."""
import os
import sys

BASE_URL = os.environ.get('BASE_URL', 'http://127.0.0.1:4173/')
SHOTS_DIR = os.environ.get('SHOTS_DIR', os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'screenshots'))


def finish(fails):
    """Print the summary line and exit non-zero when any check failed."""
    print('FAILS', len(fails), fails)
    sys.exit(1 if fails else 0)
