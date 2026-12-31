"""Store entry point. Discover read-only status fields using the local unit catalog."""
import os, sys, subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
if __name__ == '__main__':
    sys.exit(subprocess.call([sys.executable, str(ROOT/'kit/tools/build.py')] + (sys.argv[1:] or ['signal_diag']), cwd=str(ROOT)))
