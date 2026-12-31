#!/bin/sh
set -eu
npm audit --audit-level=high
python -m pip_audit -r requirements.txt
python -m pip_audit -r requirements-ops.txt
