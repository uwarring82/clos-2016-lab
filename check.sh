#!/bin/sh
# No installation, downloads, or network access. Run from any directory.
set -u
cd "$(dirname "$0")" || exit 1
export PYTHONDONTWRITEBYTECODE=1 RELEASE_CHECK=1
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
PYTHON=${PYTHON:-python3}
status=0
"$PYTHON" tools/verify_files.py || status=1
node --test || status=1
"$PYTHON" -m unittest discover -s numerics -p 'test_*.py' -v || status=1
"$PYTHON" -m unittest discover -s tests -p 'test_*.py' -v || status=1
"$PYTHON" tests/page/acceptance.test.py || status=1
"$PYTHON" tools/build_page.py --check || status=1
printf '%s\n' 'Browser checks NOT RUN: file:// loading, request recording, visual usability, browser responsiveness/Stop timing.'
exit "$status"
