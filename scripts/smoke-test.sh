#!/usr/bin/env sh
# Post-deploy smoke test. Exits non-zero if any core path is unhealthy.
#   ./scripts/smoke-test.sh https://wisely.example.com
set -eu
BASE="${1:-http://localhost:3200}"

check() {
  name="$1"
  url="$2"
  expected="${3:-200}"
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url")"
  if [ "$code" = "$expected" ]; then
    echo "ok   $name ($code)"
  else
    echo "FAIL $name: expected $expected, got $code ($url)" >&2
    exit 1
  fi
}

check "web liveness" "$BASE/healthz"
check "api readiness" "$BASE/api/v1/health/ready"
check "landing page" "$BASE/"
check "deep link falls back to SPA" "$BASE/dashboard"
check "auth required" "$BASE/api/v1/users/me" 401
check "transactions require auth" "$BASE/api/v1/transactions" 401
check "metrics hidden" "$BASE/metrics" 404
check "robots.txt" "$BASE/robots.txt"
echo "Smoke test passed for $BASE"
