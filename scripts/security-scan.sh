#!/usr/bin/env bash
set -euo pipefail
# Official release pinned by SHA-256. Never print findings, even if redaction fails.
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
url='https://github.com/gitleaks/gitleaks/releases/download/v8.28.0/gitleaks_8.28.0_linux_x64.tar.gz'
curl --fail --silent --show-error --location --retry 2 --max-time 90 "$url" -o "$work/gitleaks.tar.gz"
echo 'a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb  '"$work/gitleaks.tar.gz" | sha256sum --check --status
tar -xzf "$work/gitleaks.tar.gz" -C "$work" gitleaks
# Force default detector configuration from outside the repository; avoid repository-controlled ignore files.
printf '[extend]\nuseDefault = true\n' > "$work/config.toml"
scan() {
  local kind="$1" target="$2"; shift 2
  # No reports, source text, or secret values enter public logs or artifacts.
  if "$work/gitleaks" "$kind" "$target" --config "$work/config.toml" --gitleaks-ignore-path "$work/no-ignores" --ignore-gitleaks-allow --redact=100 --no-banner --exit-code 1 "$@" >"$work/scan.log" 2>&1; then
    echo "Credential scan passed: $kind"
  else
    echo "::error::Credential scan failed or scanner error ($kind). Investigate privately; never upload scan output."
    return 1
  fi
}
touch "$work/no-ignores"
case "${1:-}" in
 history) scan git . --log-opts='--all HEAD' ;;
 build) scan dir dist; node scripts/verify-public-build.mjs ;;
 *) echo 'Expected history or build' >&2; exit 2 ;;
esac
