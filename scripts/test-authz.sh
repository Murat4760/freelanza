#!/usr/bin/env bash
# Live authorization regression test — hits the real Supabase REST API with
# two real accounts and asserts that user B genuinely cannot read/write user
# A's data. This checks actual API responses, not just RLS policy text.
#
# Usage:
#   ./scripts/test-authz.sh
#
# Requires two existing, email-confirmed test accounts (see BIZ_EMAIL /
# FREE_EMAIL below) — one with role 'business', one with role 'freelancer'.
# Uses EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY from .env.
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"
[ -f "$ENV_FILE" ] && source "$ENV_FILE"

SUPABASE_URL="${EXPO_PUBLIC_SUPABASE_URL:-}"
ANON_KEY="${EXPO_PUBLIC_SUPABASE_ANON_KEY:-}"

if [ -z "$SUPABASE_URL" ] || [ -z "$ANON_KEY" ]; then
  echo "Error: EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY not set (check .env)." >&2
  exit 1
fi

BIZ_EMAIL="${BIZ_EMAIL:-freelanza.biz1@gmail.com}"
BIZ_PASSWORD="${BIZ_PASSWORD:-TestPass123}"
FREE_EMAIL="${FREE_EMAIL:-freelanza.free1@gmail.com}"
FREE_PASSWORD="${FREE_PASSWORD:-TestPass123}"

PASS=0
FAIL=0

json_get() {
  # json_get '<json>' 'path.to.field' — dot-path getter, "" if missing/null.
  node -e '
    const data = process.argv[1];
    const path = process.argv[2];
    let val;
    try { val = JSON.parse(data); } catch { process.stdout.write(""); process.exit(0); }
    for (const key of path.split(".")) {
      if (val == null) break;
      val = val[key];
    }
    process.stdout.write(val === undefined || val === null ? "" : String(val));
  ' "$1" "$2"
}

json_array_len() {
  node -e '
    let val;
    try { val = JSON.parse(process.argv[1]); } catch { process.stdout.write("-1"); process.exit(0); }
    process.stdout.write(Array.isArray(val) ? String(val.length) : "-1");
  ' "$1"
}

jwt_sub() {
  # Decode the `sub` claim (user id) out of an access token, no signature check needed here.
  node -e '
    const token = process.argv[1];
    const payload = token.split(".")[1];
    const json = Buffer.from(payload, "base64").toString("utf8");
    process.stdout.write(JSON.parse(json).sub);
  ' "$1"
}

login() {
  local email="$1" password="$2"
  curl -s --max-time 15 "$SUPABASE_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $ANON_KEY" -H "Content-Type: application/json" \
    -d "$(node -e 'process.stdout.write(JSON.stringify({email:process.argv[1],password:process.argv[2]}))' "$email" "$password")"
}

check() {
  # check "<label>" "<condition: pass|fail>" "<detail on failure>"
  local label="$1" ok="$2" detail="$3"
  if [ "$ok" = "pass" ]; then
    echo "  PASS  $label"
    PASS=$((PASS+1))
  else
    echo "  FAIL  $label -- $detail"
    FAIL=$((FAIL+1))
  fi
}

echo "== Logging in test accounts =="
BIZ_LOGIN=$(login "$BIZ_EMAIL" "$BIZ_PASSWORD")
BIZ_TOKEN=$(json_get "$BIZ_LOGIN" "access_token")
FREE_LOGIN=$(login "$FREE_EMAIL" "$FREE_PASSWORD")
FREE_TOKEN=$(json_get "$FREE_LOGIN" "access_token")

if [ -z "$BIZ_TOKEN" ] || [ -z "$FREE_TOKEN" ]; then
  echo "Error: could not log in one or both test accounts." >&2
  echo "  business login response: $BIZ_LOGIN" >&2
  echo "  freelancer login response: $FREE_LOGIN" >&2
  exit 1
fi

BIZ_ID=$(jwt_sub "$BIZ_TOKEN")
FREE_ID=$(jwt_sub "$FREE_TOKEN")
echo "  business  user id: $BIZ_ID  ($BIZ_EMAIL)"
echo "  freelancer user id: $FREE_ID  ($FREE_EMAIL)"

biz_call()  { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $BIZ_TOKEN" -H "Content-Type: application/json" "$@"; }
free_call() { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $FREE_TOKEN" -H "Content-Type: application/json" "$@"; }
anon_call() { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" -H "Content-Type: application/json" "$@"; }

echo
echo "== Setting up a fresh open test gig owned by the business account =="
CREATE_BODY=$(node -e 'process.stdout.write(JSON.stringify({business_id:process.argv[1],title:"[authz-test] gig",description:"created by scripts/test-authz.sh",category:"other",budget_note:null}))' "$BIZ_ID")
CREATE_RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/gigs" -H "Prefer: return=representation" -d "$CREATE_BODY")
GIG_ID=$(json_get "$CREATE_RES" "0.id")
if [ -z "$GIG_ID" ]; then
  echo "Error: setup failed, could not create test gig." >&2
  echo "  response: $CREATE_RES" >&2
  exit 1
fi
echo "  test gig id: $GIG_ID"

echo
echo "== Attack tests (expect every attack to be blocked) =="

# 1. Freelancer B tries to close/edit A's gig directly.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"status":"closed"}')
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "freelancer cannot close/update another user's gig" "$OK" "response: $RES"

# 2. Freelancer B tries to insert a gig impersonating business A.
IMPERSONATE_BODY=$(node -e 'process.stdout.write(JSON.stringify({business_id:process.argv[1],title:"impersonated gig",description:"x",category:"other"}))' "$BIZ_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/gigs" -H "Prefer: return=representation" -d "$IMPERSONATE_BODY")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "freelancer cannot insert a gig impersonating a business" "$OK" "response: $RES"

# 3. Business A (wrong role) tries to register interest on a gig.
INTEREST_BODY=$(node -e 'process.stdout.write(JSON.stringify({gig_id:process.argv[1],freelancer_id:process.argv[2]}))' "$GIG_ID" "$BIZ_ID")
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/interests" -H "Prefer: return=representation" -d "$INTEREST_BODY")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "business account cannot register interest (freelancer-only action)" "$OK" "response: $RES"

# 4. Freelancer B tries to escalate their own role to 'business'.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"role":"business"}')
CODE=$(json_get "$RES" "code")
LEN=$(json_array_len "$RES")
[ -n "$CODE" ] || [ "$LEN" = "0" ] && OK=pass || OK=fail
check "freelancer cannot self-escalate role via profile update" "$OK" "response: $RES"

# 5. Freelancer B tries to overwrite business A's profile name.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$BIZ_ID" -H "Prefer: return=representation" -d '{"full_name":"HACKED"}')
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "freelancer cannot edit another user's profile" "$OK" "response: $RES"

# 6. Owner tries to delete their own gig (no DELETE policy exists at all — V1 has no deletion).
RES=$(biz_call -X DELETE "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "gig deletion is blocked entirely (no delete policy, even for the owner)" "$OK" "response: $RES"

# 7. Fully anonymous request (no user session) tries to read gigs.
# Blocked either by RLS filtering to zero rows, or (since the defense-in-depth
# anon table-grant revoke) by an explicit grant-level 42501 permission denial
# — both mean the same thing: anon gets nothing. Accept either form.
RES=$(anon_call "$SUPABASE_URL/rest/v1/gigs?select=id")
LEN=$(json_array_len "$RES")
CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ "$CODE" = "42501" ] && OK=pass || OK=fail
check "anonymous (unauthenticated) requests cannot read gigs" "$OK" "response: $RES"

echo
echo "== Cleanup: closing the test gig =="
biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -d '{"status":"closed"}' > /dev/null

echo
echo "== Summary: $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ]
