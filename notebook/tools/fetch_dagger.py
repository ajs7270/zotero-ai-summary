"""Fetch the exact PMLR edition used for the DAgger example."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

PAPER = Path(__file__).resolve().parents[1] / 'examples' / 'dagger' / 'paper.pdf'
URL = 'https://proceedings.mlr.press/v15/ross11a/ross11a.pdf'


def verify(path):
    expected = json.loads(PAPER.with_name('anchors.json').read_text())['edition']
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise SystemExit('Unexpected PDF edition. No existing file was replaced.')


def main():
    if PAPER.exists():
        verify(PAPER)
        print('DAgger PDF already present and verified.')
        return
    with tempfile.TemporaryDirectory(dir=PAPER.parent) as directory:
        download = Path(directory) / PAPER.name
        subprocess.run(['curl', '-fsSL', '--proto', '=https', '--proto-redir', '=https',
                        '--max-time', '60', '--output', str(download), URL], check=True)
        verify(download)
        os.link(download, PAPER)
    print('Downloaded the DAgger PDF and verified its SHA-256.')


if __name__ == '__main__':
    main()
