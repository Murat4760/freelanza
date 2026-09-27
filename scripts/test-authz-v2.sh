#!/usr/bin/env bash
# Live authorization regression test for V2 (messaging + ratings/reviews) —
# hits the real Supabase REST/RPC API with three real accounts and asserts
# that an uninvolved third party genuinely cannot read/write a conversation
# they're not part of. Same standard as scripts/test-authz.sh for V1: real
# API responses, not policy-text inspection.
#
# Usage: ./scripts/test-authz-v2.sh
# Uses the seeded demo accounts (scripts/seed-demo-data.sql), all sharing
# password DemoPass123!, and EXPO_PUBLIC_SUPABASE_URL / ...ANON_KEY from .env.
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

# Business "Murad Guluzade (demo)" and freelancer "Kerem Doğan (demo)" already
# have a real `interests` row (Kerem -> Murad's SaaS-site gig) from the seed
# data, so their conversation is a real match, not a fixture. "Sevinc
# Məmmədova (demo)" is the uninvolved third party attacking the conversation.
BIZ_EMAIL="murad.demo@freelanza.demo"
FREE_EMAIL="kerem.demo@freelanza.demo"
ATTACKER_EMAIL="sevinc.demo@freelanza.demo"
DEMO_PASSWORD="DemoPass123!"
GIG_ID="07d313e5-00d2-480f-ae19-31c61199a8e5"

PASS=0
FAIL=0

json_get() {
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
BIZ_LOGIN=$(login "$BIZ_EMAIL" "$DEMO_PASSWORD")
BIZ_TOKEN=$(json_get "$BIZ_LOGIN" "access_token")
FREE_LOGIN=$(login "$FREE_EMAIL" "$DEMO_PASSWORD")
FREE_TOKEN=$(json_get "$FREE_LOGIN" "access_token")
ATTACKER_LOGIN=$(login "$ATTACKER_EMAIL" "$DEMO_PASSWORD")
ATTACKER_TOKEN=$(json_get "$ATTACKER_LOGIN" "access_token")

if [ -z "$BIZ_TOKEN" ] || [ -z "$FREE_TOKEN" ] || [ -z "$ATTACKER_TOKEN" ]; then
  echo "Error: could not log in one or more test accounts." >&2
  echo "  business: $BIZ_LOGIN" >&2
  echo "  freelancer: $FREE_LOGIN" >&2
  echo "  attacker: $ATTACKER_LOGIN" >&2
  exit 1
fi

BIZ_ID=$(jwt_sub "$BIZ_TOKEN")
FREE_ID=$(jwt_sub "$FREE_TOKEN")
ATTACKER_ID=$(jwt_sub "$ATTACKER_TOKEN")
echo "  business (Murad):    $BIZ_ID"
echo "  freelancer (Kerem):   $FREE_ID"
echo "  attacker (Sevinc):    $ATTACKER_ID"

biz_call()      { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $BIZ_TOKEN" -H "Content-Type: application/json" "$@"; }
free_call()     { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $FREE_TOKEN" -H "Content-Type: application/json" "$@"; }
attacker_call() { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ATTACKER_TOKEN" -H "Content-Type: application/json" "$@"; }
anon_call()     { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" -H "Content-Type: application/json" "$@"; }

echo
echo "== Setup: find the conversation the interests trigger opened for the real match =="
# Since T07 the conversation is created by the AFTER INSERT trigger on
# interests (and backfilled for older matches) — the client never inserts it.
CONV_RES=$(free_call "$SUPABASE_URL/rest/v1/conversations?gig_id=eq.$GIG_ID&freelancer_id=eq.$FREE_ID&select=id")
CONV_ID=$(json_get "$CONV_RES" "0.id")
if [ -z "$CONV_ID" ]; then
  echo "Error: setup failed, no conversation for the seeded match (is migration 20260925130000 applied?)." >&2
  echo "  response: $CONV_RES" >&2
  exit 1
fi
echo "  conversation id: $CONV_ID"

echo
echo "== Attack tests: conversations =="

# 1. Attacker tries to create a conversation for a gig they never expressed interest in.
FAKE_CONV_BODY=$(node -e 'process.stdout.write(JSON.stringify({gig_id:process.argv[1],business_id:process.argv[2],freelancer_id:process.argv[3]}))' "$GIG_ID" "$BIZ_ID" "$ATTACKER_ID")
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/conversations" -H "Prefer: return=representation" -d "$FAKE_CONV_BODY")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "uninvolved user cannot create a conversation without a matching interest" "$OK" "response: $RES"

# 2. Attacker tries to read the Murad/Kerem conversation directly by id.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/conversations?id=eq.$CONV_ID&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "uninvolved user cannot read another pair's conversation" "$OK" "response: $RES"

echo
echo "== Attack tests: messages =="

# 3. Kerem sends a real message (should succeed — sanity check the happy path).
MSG_BODY=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],sender_id:process.argv[2],content:"Merhaba, gig hakkında konuşalım."}))' "$CONV_ID" "$FREE_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$MSG_BODY")
MSG_ID=$(json_get "$RES" "0.id")
[ -n "$MSG_ID" ] && OK=pass || OK=fail
check "participant can send a real message (happy path)" "$OK" "response: $RES"

# 4. Business (the other real participant) can read it.
RES=$(biz_call "$SUPABASE_URL/rest/v1/messages?conversation_id=eq.$CONV_ID&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" -ge 1 ] 2>/dev/null && OK=pass || OK=fail
check "the other real participant can read the message (happy path)" "$OK" "response: $RES"

# 5. Attacker tries to read messages in a conversation they're not part of.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/messages?conversation_id=eq.$CONV_ID&select=id,content")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "uninvolved user cannot read another pair's messages" "$OK" "response: $RES"

# 6. Attacker tries to send a message into someone else's conversation.
ATTACK_MSG=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],sender_id:process.argv[2],content:"injected"}))' "$CONV_ID" "$ATTACKER_ID")
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$ATTACK_MSG")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "uninvolved user cannot insert a message into another pair's conversation" "$OK" "response: $RES"

# 7. Kerem tries to send a message with a forged sender_id (impersonating Murad).
FORGED_MSG=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],sender_id:process.argv[2],content:"forged"}))' "$CONV_ID" "$BIZ_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$FORGED_MSG")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "participant cannot forge sender_id as the other participant" "$OK" "response: $RES"

# 8. Anonymous (no session) tries to read messages.
# Blocked either by RLS filtering to zero rows, or (since the defense-in-depth
# anon table-grant revoke) by an explicit grant-level 42501 permission denial.
RES=$(anon_call "$SUPABASE_URL/rest/v1/messages?conversation_id=eq.$CONV_ID&select=id")
LEN=$(json_array_len "$RES")
CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ "$CODE" = "42501" ] && OK=pass || OK=fail
check "anonymous (unauthenticated) requests cannot read messages" "$OK" "response: $RES"

# 9. Someone (even a real participant) tries a raw UPDATE on a message (no UPDATE grant at all).
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/messages?id=eq.$MSG_ID" -H "Prefer: return=representation" -d '{"content":"edited"}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "no client, not even the sender, can UPDATE a message directly" "$OK" "response: $RES"

echo
echo "== Attack tests: mark_conversation_read / job completion RPCs =="

# 10. Attacker calls mark_conversation_read on someone else's conversation.
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/rpc/mark_conversation_read" -d "$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")")
MSG=$(json_get "$RES" "message")
[ -n "$MSG" ] && OK=pass || OK=fail
check "uninvolved user cannot mark another pair's messages read" "$OK" "response: $RES"

# 11. Attacker calls confirm_job_complete on someone else's conversation.
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/rpc/confirm_job_complete" -d "$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")")
MSG=$(json_get "$RES" "message")
[ -n "$MSG" ] && OK=pass || OK=fail
check "uninvolved user cannot confirm job-complete on another pair's conversation" "$OK" "response: $RES"

# 12. Anonymous tries to call confirm_job_complete at all (no EXECUTE grant to anon).
RES=$(anon_call -X POST "$SUPABASE_URL/rest/v1/rpc/confirm_job_complete" -d "$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "anonymous cannot call confirm_job_complete at all (no EXECUTE grant)" "$OK" "response: $RES"

# 13. Attacker tries to read the job_completions row for someone else's conversation.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/job_completions?conversation_id=eq.$CONV_ID&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "uninvolved user cannot read another pair's job_completions row" "$OK" "response: $RES"

# 14. Anyone (even a real participant) tries a raw INSERT into job_completions (must go through the RPC only).
RAW_JC=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],gig_id:process.argv[2],business_id:process.argv[3],freelancer_id:process.argv[4],business_confirmed:true,freelancer_confirmed:true}))' "$CONV_ID" "$GIG_ID" "$BIZ_ID" "$FREE_ID")
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/job_completions" -H "Prefer: return=representation" -d "$RAW_JC")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "no client can raw-INSERT job_completions (must go through the RPC)" "$OK" "response: $RES"

echo
echo "== Happy path + attack tests: reviews =="

# 15. Kerem tries to review Murad BEFORE both sides have confirmed completion.
EARLY_REVIEW=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],gig_id:process.argv[2],reviewer_id:process.argv[3],reviewee_id:process.argv[4],rating:5}))' "$CONV_ID" "$GIG_ID" "$FREE_ID" "$BIZ_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$EARLY_REVIEW")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "review is blocked before both sides confirm completion" "$OK" "response: $RES"

# 16. Business confirms their side (real RPC call).
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/rpc/confirm_job_complete" -d "$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")")
BIZ_CONFIRMED=$(json_get "$RES" "business_confirmed")
[ "$BIZ_CONFIRMED" = "true" ] && OK=pass || OK=fail
check "business can confirm their own side via the RPC (happy path)" "$OK" "response: $RES"

# 17. Kerem reviews Murad while only ONE side has confirmed — still blocked.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$EARLY_REVIEW")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "review is still blocked with only one side confirmed" "$OK" "response: $RES"

# 18. Freelancer confirms their side too (real RPC call) — both sides now true.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/rpc/confirm_job_complete" -d "$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")")
FREE_CONFIRMED=$(json_get "$RES" "freelancer_confirmed")
COMPLETED_AT=$(json_get "$RES" "completed_at")
[ "$FREE_CONFIRMED" = "true" ] && [ -n "$COMPLETED_AT" ] && OK=pass || OK=fail
check "freelancer confirms their side, completed_at gets set once both are true" "$OK" "response: $RES"

# 19. Kerem now reviews Murad — should succeed (happy path, both confirmed).
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$EARLY_REVIEW")
REVIEW_ID=$(json_get "$RES" "0.id")
[ -n "$REVIEW_ID" ] && OK=pass || OK=fail
check "review succeeds once both sides have confirmed completion (happy path)" "$OK" "response: $RES"

# 20. Kerem tries to leave a SECOND review on the same job (unique constraint).
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$EARLY_REVIEW")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "cannot leave a second review for the same completed job" "$OK" "response: $RES"

# 21. Kerem tries to review HIMSELF (reviewee = self).
SELF_REVIEW=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],gig_id:process.argv[2],reviewer_id:process.argv[3],reviewee_id:process.argv[3],rating:5}))' "$CONV_ID" "$GIG_ID" "$FREE_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$SELF_REVIEW")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "cannot review yourself" "$OK" "response: $RES"

# 22. Attacker (uninvolved) tries to insert a review claiming to be a participant.
ATTACKER_REVIEW=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],gig_id:process.argv[2],reviewer_id:process.argv[3],reviewee_id:process.argv[4],rating:1,comment:"fake"}))' "$CONV_ID" "$GIG_ID" "$ATTACKER_ID" "$BIZ_ID")
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/reviews" -H "Prefer: return=representation" -d "$ATTACKER_REVIEW")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "uninvolved user cannot post a review on a job they weren't part of" "$OK" "response: $RES"

# 23. Reviews are readable by anyone signed in, including the uninvolved attacker (public trust signal).
RES=$(attacker_call "$SUPABASE_URL/rest/v1/reviews?id=eq.$REVIEW_ID&select=id,rating")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "reviews are publicly readable to any signed-in user (happy path)" "$OK" "response: $RES"

# 24. Nobody can UPDATE or DELETE a review (immutable, no grant).
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/reviews?id=eq.$REVIEW_ID" -H "Prefer: return=representation" -d '{"rating":1}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "reviews are immutable — even the author cannot edit their own review" "$OK" "response: $RES"

echo
echo "== Conversation trigger (T07) =="

# 25. The business sees the trigger-created conversation for its gig.
RES=$(biz_call "$SUPABASE_URL/rest/v1/conversations?id=eq.$CONV_ID&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "trigger-created conversation is visible to the business (happy path)" "$OK" "response: $RES"

# 26. Even the matched freelancer can no longer insert a conversation directly.
DIRECT_CONV_BODY=$(node -e 'process.stdout.write(JSON.stringify({gig_id:process.argv[1],business_id:process.argv[2],freelancer_id:process.argv[3]}))' "$GIG_ID" "$BIZ_ID" "$FREE_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/conversations" -H "Prefer: return=representation" -d "$DIRECT_CONV_BODY")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "clients cannot insert conversations directly (trigger only)" "$OK" "response: $RES"

# 27. No client can call the trigger function as an RPC.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/rpc/create_conversation_for_interest" -d '{}')
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "trigger function is not callable as an RPC" "$OK" "response: $RES"

echo
echo "== Happy path + attack tests: profile fields (T08) =="

# Remember Kerem's editable fields so the run leaves his profile as it found it.
ORIG_PROFILE=$(free_call "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID&select=district,bio,instagram,skills")
RESTORE_BODY=$(node -e 'let a; try { a = JSON.parse(process.argv[1]); } catch { a = []; } process.stdout.write(JSON.stringify(Array.isArray(a) && a[0] ? a[0] : {}))' "$ORIG_PROFILE")

# 28. Kerem updates his own bio + district (happy path).
PROFILE_BODY=$(node -e 'process.stdout.write(JSON.stringify({bio:"Ürün fotoğrafı ve Reels çekiyorum.",district:"Kadıköy"}))')
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d "$PROFILE_BODY")
[ "$(json_get "$RES" "0.district")" = "Kadıköy" ] && [ "$(json_get "$RES" "0.bio")" = "Ürün fotoğrafı ve Reels çekiyorum." ] && OK=pass || OK=fail
check "user can update their own bio and district (happy path)" "$OK" "response: $RES"

# 29. Kerem tries to flip his own role (no UPDATE grant on role).
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"role":"business"}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot update their own role" "$OK" "response: $RES"

# 30. Kerem tries to set his own deleted_at (only the delete-account function may).
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"deleted_at":"2026-01-01T00:00:00Z"}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot update their own deleted_at" "$OK" "response: $RES"

# 31. deleted_at can't sneak in through INSERT either (INSERT is granted on
# id/role/full_name/district only, so this is 42501 before any duplicate-key check).
INSERT_BODY=$(node -e 'process.stdout.write(JSON.stringify({id:process.argv[1],role:"freelancer",full_name:"x",deleted_at:"2026-01-01T00:00:00Z"}))' "$FREE_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/profiles" -H "Prefer: return=representation" -d "$INSERT_BODY")
CODE=$(json_get "$RES" "code")
[ "$CODE" = "42501" ] && OK=pass || OK=fail
check "user cannot insert a profile row with deleted_at set" "$OK" "response: $RES"

# 32. An invalid Instagram handle is rejected by the CHECK constraint.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"instagram":"bad handle!"}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "an invalid Instagram handle is rejected" "$OK" "response: $RES"

# 33. A district outside the allowed list is rejected by the CHECK constraint.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"district":"Atlantis"}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "a district outside the allowed list is rejected" "$OK" "response: $RES"

# 34. Attacker tries to edit Kerem's bio.
RES=$(attacker_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d '{"bio":"hacked"}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot edit someone else's bio" "$OK" "response: $RES"

# Put Kerem's fields back.
RES=$(free_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$FREE_ID" -H "Prefer: return=representation" -d "$RESTORE_BODY")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "restore the freelancer's original profile fields" "$OK" "response: $RES"

echo
echo "== Push tokens (T14) =="

# A fake but well-formed Expo token, unique per run. URL-encoded for filters
# (curl would otherwise treat the [ ] as a glob).
PUSH_TOKEN="ExponentPushToken[authz-test-$(date +%s)]"
PUSH_TOKEN_Q=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$PUSH_TOKEN")
PUSH_BODY=$(node -e 'process.stdout.write(JSON.stringify({p_token:process.argv[1],p_platform:"android"}))' "$PUSH_TOKEN")

# 35. Kerem registers his device token through the RPC (happy path).
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/rpc/register_push_token" -d "$PUSH_BODY")
CODE=$(json_get "$RES" "code")
[ -z "$CODE" ] && OK=pass || OK=fail
check "user can register their own push token via register_push_token (happy path)" "$OK" "response: $RES"

# 36. Kerem can read his own token row.
RES=$(free_call "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q&select=user_id")
OWNER=$(json_get "$RES" "0.user_id")
[ "$OWNER" = "$FREE_ID" ] && OK=pass || OK=fail
check "user can read their own push token row" "$OK" "response: $RES"

# 37. Another user can't read it, by token or by user id.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q&select=token")
LEN=$(json_array_len "$RES")
RES2=$(attacker_call "$SUPABASE_URL/rest/v1/push_tokens?user_id=eq.$FREE_ID&select=token")
LEN2=$(json_array_len "$RES2")
[ "$LEN" = "0" ] && [ "$LEN2" = "0" ] && OK=pass || OK=fail
check "another user cannot read someone else's push token" "$OK" "by token: $RES, by user: $RES2"

# 38. Another user can't delete it (RLS filters the DELETE to zero rows) ...
RES=$(attacker_call -X DELETE "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q" -H "Prefer: return=representation")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
STILL=$(json_array_len "$(free_call "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q&select=id")")
{ [ "$LEN" = "0" ] || [ -n "$CODE" ]; } && [ "$STILL" = "1" ] && OK=pass || OK=fail
check "another user cannot delete someone else's push token" "$OK" "response: $RES, owner still sees $STILL row(s)"

# 39. ... nor insert a token row in someone else's name.
FORGED_TOKEN_BODY=$(node -e 'process.stdout.write(JSON.stringify({user_id:process.argv[1],token:"ExponentPushToken[authz-forged-"+Date.now()+"]",platform:"android"}))' "$FREE_ID")
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/push_tokens" -H "Prefer: return=representation" -d "$FORGED_TOKEN_BODY")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "a user cannot insert a push token row for someone else" "$OK" "response: $RES"

# 40. Anonymous can't register a token or read the table.
RES=$(anon_call -X POST "$SUPABASE_URL/rest/v1/rpc/register_push_token" -d "$PUSH_BODY")
CODE=$(json_get "$RES" "code")
RES2=$(anon_call "$SUPABASE_URL/rest/v1/push_tokens?select=token")
LEN2=$(json_array_len "$RES2"); CODE2=$(json_get "$RES2" "code")
[ -n "$CODE" ] && { [ "$LEN2" = "0" ] || [ -n "$CODE2" ]; } && OK=pass || OK=fail
check "anonymous cannot register or read push tokens" "$OK" "rpc: $RES, select: $RES2"

# 41. Same phone, next account: when a second account (Sevinc) signs in on the
# device that holds this token, register_push_token hands the row over to her,
# so Kerem stops getting pushes on a phone he's no longer signed in on.
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/rpc/register_push_token" -d "$PUSH_BODY")
CODE=$(json_get "$RES" "code")
KEREM_LEN=$(json_array_len "$(free_call "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q&select=id")")
NEW_OWNER=$(json_get "$(attacker_call "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q&select=user_id")" "0.user_id")
[ -z "$CODE" ] && [ "$KEREM_LEN" = "0" ] && [ "$NEW_OWNER" = "$ATTACKER_ID" ] && OK=pass || OK=fail
check "a token moves to the account now signed in on that phone" "$OK" "rpc: $RES, previous owner sees $KEREM_LEN row(s), new owner: $NEW_OWNER"

# 42. Sign-out path + cleanup: the owner deletes their own token row.
RES=$(attacker_call -X DELETE "$SUPABASE_URL/rest/v1/push_tokens?token=eq.$PUSH_TOKEN_Q" -H "Prefer: return=representation")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "owner can delete their own push token (sign-out path)" "$OK" "response: $RES"

echo
echo "== Happy path + attack tests: gig fields (T10) =="

# Remember the seeded gig's T10 fields so the run leaves it as it found it.
ORIG_GIG=$(biz_call "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID&select=district,is_onsite,price_try")
GIG_RESTORE_BODY=$(node -e 'let a; try { a = JSON.parse(process.argv[1]); } catch { a = []; } process.stdout.write(JSON.stringify(Array.isArray(a) && a[0] ? a[0] : {}))' "$ORIG_GIG")

# 43. The business sets district, on-site and price on its own gig (happy path).
GIG_FIELDS_BODY=$(node -e 'process.stdout.write(JSON.stringify({district:"Beylikdüzü",is_onsite:false,price_try:3500}))')
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d "$GIG_FIELDS_BODY")
[ "$(json_get "$RES" "0.district")" = "Beylikdüzü" ] && [ "$(json_get "$RES" "0.price_try")" = "3500" ] && [ "$(json_get "$RES" "0.is_onsite")" = "false" ] && OK=pass || OK=fail
check "business can set district, on-site and price on its own gig (happy path)" "$OK" "response: $RES"

# 44. A price above 1,000,000 is rejected by the CHECK constraint.
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"price_try":1000001}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "a gig price above 1,000,000 is rejected" "$OK" "response: $RES"

# 45. A negative price is rejected.
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"price_try":-1}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "a negative gig price is rejected" "$OK" "response: $RES"

# 46. A category outside the launch list is rejected.
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"category":"crypto_trading"}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "a gig category outside the allowed list is rejected" "$OK" "response: $RES"

# 47. A gig district outside the allowed list is rejected.
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"district":"Atlantis"}')
CODE=$(json_get "$RES" "code")
[ "$CODE" = "23514" ] && OK=pass || OK=fail
check "a gig district outside the allowed list is rejected" "$OK" "response: $RES"

# 48. A freelancer cannot change the price of someone else's gig.
RES=$(attacker_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d '{"price_try":1}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot change the price of someone else's gig" "$OK" "response: $RES"

# Put the gig's T10 fields back.
RES=$(biz_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$GIG_ID" -H "Prefer: return=representation" -d "$GIG_RESTORE_BODY")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "restore the seeded gig's original T10 fields" "$OK" "response: $RES"

echo
echo "== My applications: closed gigs visible only to their applicants (T11) =="
# Seed data: Sevinc (the "attacker" account) applied to Kahve Durağı's winter
# UGC gig, which is closed; Elvin (not a test account) applied to the closed
# Butik reels gig. Kerem applied to neither.
CLOSED_APPLIED_GIG="bdc89ad9-989b-4e92-ba12-8493ed9101f0"
CLOSED_OTHER_GIG="e0824694-2146-4ea1-a874-b1a3f274e03f"

# 49. A freelancer can read a closed gig they applied to (happy path).
RES=$(attacker_call "$SUPABASE_URL/rest/v1/gigs?id=eq.$CLOSED_APPLIED_GIG&select=id,status")
[ "$(json_get "$RES" "0.status")" = "closed" ] && OK=pass || OK=fail
check "freelancer can read a closed gig they applied to (happy path)" "$OK" "response: $RES"

# 50. The same closed gig stays hidden from a freelancer who didn't apply.
RES=$(free_call "$SUPABASE_URL/rest/v1/gigs?id=eq.$CLOSED_APPLIED_GIG&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "freelancer cannot read a closed gig they did not apply to" "$OK" "response: $RES"

# 51. Applying to one closed gig doesn't open up other closed gigs.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/gigs?id=eq.$CLOSED_OTHER_GIG&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "an applicant cannot read other closed gigs they did not apply to" "$OK" "response: $RES"

# 52. The applications query (interests -> gigs embed) returns the closed gig.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/interests?freelancer_id=eq.$ATTACKER_ID&gig_id=eq.$CLOSED_APPLIED_GIG&select=id,gigs(id,status)")
[ "$(json_get "$RES" "0.gigs.status")" = "closed" ] && OK=pass || OK=fail
check "my-applications query embeds the closed gig (happy path)" "$OK" "response: $RES"

# 53. The new path exposes no other freelancer's interests: Kerem sees no interests on the closed gig.
RES=$(free_call "$SUPABASE_URL/rest/v1/interests?gig_id=eq.$CLOSED_APPLIED_GIG&select=id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "other freelancers' interests stay hidden" "$OK" "response: $RES"

# 54. The helper only answers for the caller: Kerem asking about Sevinc's gig gets false.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/rpc/has_applied_to_gig" -d "$(node -e 'process.stdout.write(JSON.stringify({p_gig_id:process.argv[1]}))' "$CLOSED_APPLIED_GIG")")
[ "$RES" = "false" ] && OK=pass || OK=fail
check "has_applied_to_gig reveals nothing about other freelancers" "$OK" "response: $RES"

# 55. Anonymous cannot call the helper at all.
RES=$(anon_call -X POST "$SUPABASE_URL/rest/v1/rpc/has_applied_to_gig" -d "$(node -e 'process.stdout.write(JSON.stringify({p_gig_id:process.argv[1]}))' "$CLOSED_APPLIED_GIG")")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "anonymous cannot call has_applied_to_gig" "$OK" "response: $RES"

# 56. Reading a closed gig doesn't let the applicant reopen it.
RES=$(attacker_call -X PATCH "$SUPABASE_URL/rest/v1/gigs?id=eq.$CLOSED_APPLIED_GIG" -H "Prefer: return=representation" -d '{"status":"open"}')
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "an applicant cannot update a closed gig they can read" "$OK" "response: $RES"

echo
echo "== Happy path + attack tests: report + block (T12) =="

BLOCK_BODY=$(node -e 'process.stdout.write(JSON.stringify({blocker_id:process.argv[1],blocked_id:process.argv[2]}))' "$FREE_ID" "$BIZ_ID")

# 57. Kerem blocks Murad (happy path) and can read his own block row back.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/blocks" -H "Prefer: return=representation" -d "$BLOCK_BODY")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "user can block someone (happy path)" "$OK" "response: $RES"

# 58. Murad (the blocked side) cannot read Kerem's block row.
RES=$(biz_call "$SUPABASE_URL/rest/v1/blocks?blocker_id=eq.$FREE_ID&select=blocker_id")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "the blocked user cannot read the blocker's block row" "$OK" "response: $RES"

# 59. Murad cannot message Kerem while blocked.
BIZ_MSG=$(node -e 'process.stdout.write(JSON.stringify({conversation_id:process.argv[1],sender_id:process.argv[2],content:"blocked?"}))' "$CONV_ID" "$BIZ_ID")
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$BIZ_MSG")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "the blocked user cannot send a message to the blocker" "$OK" "response: $RES"

# 60. Kerem (the blocker) cannot message Murad either.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$MSG_BODY")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "the blocker cannot send a message to the blocked user" "$OK" "response: $RES"

# 61. Both sides see the block through is_blocked_with (Murad can't read the row, but the RPC answers for pairs that include him).
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/rpc/is_blocked_with" -d "$(node -e 'process.stdout.write(JSON.stringify({p_other:process.argv[1]}))' "$FREE_ID")")
[ "$RES" = "true" ] && OK=pass || OK=fail
check "is_blocked_with reports the block to the blocked side" "$OK" "response: $RES"

# 62. The attacker cannot delete Kerem's block.
RES=$(attacker_call -X DELETE "$SUPABASE_URL/rest/v1/blocks?blocker_id=eq.$FREE_ID&blocked_id=eq.$BIZ_ID" -H "Prefer: return=representation")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot remove someone else's block" "$OK" "response: $RES"

# 63. Anonymous cannot call is_blocked_with at all.
RES=$(anon_call -X POST "$SUPABASE_URL/rest/v1/rpc/is_blocked_with" -d "$(node -e 'process.stdout.write(JSON.stringify({p_other:process.argv[1]}))' "$FREE_ID")")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "anonymous cannot call is_blocked_with" "$OK" "response: $RES"

# 64. Kerem unblocks Murad (happy path) ...
RES=$(free_call -X DELETE "$SUPABASE_URL/rest/v1/blocks?blocker_id=eq.$FREE_ID&blocked_id=eq.$BIZ_ID" -H "Prefer: return=representation")
LEN=$(json_array_len "$RES")
[ "$LEN" = "1" ] && OK=pass || OK=fail
check "user can unblock (happy path)" "$OK" "response: $RES"

# 65. ... and Murad can message him again.
RES=$(biz_call -X POST "$SUPABASE_URL/rest/v1/messages" -H "Prefer: return=representation" -d "$BIZ_MSG")
[ -n "$(json_get "$RES" "0.id")" ] && OK=pass || OK=fail
check "messaging works again after unblocking" "$OK" "response: $RES"

# 66. Kerem reports Murad (happy path; write-only, so no row comes back).
REPORT_BODY=$(node -e 'process.stdout.write(JSON.stringify({reporter_id:process.argv[1],reported_user_id:process.argv[2],category:"spam",reason:"authz test, ignore"}))' "$FREE_ID" "$BIZ_ID")
STATUS=$(free_call -o /dev/null -w '%{http_code}' -X POST "$SUPABASE_URL/rest/v1/reports" -H "Prefer: return=minimal" -d "$REPORT_BODY")
[ "$STATUS" = "201" ] && OK=pass || OK=fail
check "user can file a report (happy path)" "$OK" "HTTP status: $STATUS"

# 67. Not even the reporter can read reports back.
RES=$(free_call "$SUPABASE_URL/rest/v1/reports?select=id")
LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
[ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
check "reports are unreadable by clients, including the reporter" "$OK" "response: $RES"

# 68. A report can't be filed in someone else's name.
FORGED_REPORT=$(node -e 'process.stdout.write(JSON.stringify({reporter_id:process.argv[1],reported_user_id:process.argv[2],category:"spam"}))' "$BIZ_ID" "$ATTACKER_ID")
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/reports" -H "Prefer: return=minimal" -d "$FORGED_REPORT")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot file a report as someone else" "$OK" "response: $RES"

# 69. The attacker can't attach a message from a conversation they can't see.
ATTACH_REPORT=$(node -e 'process.stdout.write(JSON.stringify({reporter_id:process.argv[1],reported_user_id:process.argv[2],message_id:process.argv[3],category:"spam"}))' "$ATTACKER_ID" "$FREE_ID" "$MSG_ID")
RES=$(attacker_call -X POST "$SUPABASE_URL/rest/v1/reports" -H "Prefer: return=minimal" -d "$ATTACH_REPORT")
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "user cannot attach a message from someone else's conversation to a report" "$OK" "response: $RES"

echo
echo "== Recent-jobs ticker: recent completed jobs, no people (T27) =="

# 70. A signed-in user can call the ticker RPC (happy path): an array comes back.
RES=$(free_call -X POST "$SUPABASE_URL/rest/v1/rpc/recent_completed_jobs" -d '{}')
LEN=$(json_array_len "$RES")
[ "$LEN" -ge 0 ] && OK=pass || OK=fail
check "signed-in user can read the recent-jobs ticker (happy path)" "$OK" "response: $RES"

# 71. Rows carry exactly title, category, district, completed_at: no names or ids.
KEYS=$(node -e '
  let rows; try { rows = JSON.parse(process.argv[1]); } catch { process.stdout.write("bad"); process.exit(0); }
  if (!Array.isArray(rows)) { process.stdout.write("bad"); process.exit(0); }
  const allowed = "category,completed_at,district,title";
  process.stdout.write(rows.every((r) => Object.keys(r).sort().join(",") === allowed) ? "ok" : "leak");
' "$RES")
[ "$KEYS" = "ok" ] && OK=pass || OK=fail
check "recent-jobs rows expose only title/category/district/completed_at" "$OK" "response: $RES"

# 72. Anonymous cannot call the ticker RPC.
RES=$(anon_call -X POST "$SUPABASE_URL/rest/v1/rpc/recent_completed_jobs" -d '{}')
CODE=$(json_get "$RES" "code")
[ -n "$CODE" ] && OK=pass || OK=fail
check "anonymous cannot call recent_completed_jobs" "$OK" "response: $RES"

# 73. The ticker opens no path to the underlying rows: an outsider still reads no one else's job_completions.
RES=$(attacker_call "$SUPABASE_URL/rest/v1/job_completions?select=id&business_id=neq.$ATTACKER_ID&freelancer_id=neq.$ATTACKER_ID")
LEN=$(json_array_len "$RES")
[ "$LEN" = "0" ] && OK=pass || OK=fail
check "other users' job_completions stay hidden despite the ticker" "$OK" "response: $RES"

echo
echo "== Deleted accounts: a still-valid token can't read or write (T30) =="

# Seeded by scripts/seed-demo-data.sql: a freelancer whose profile has
# deleted_at set but whose login is NOT banned, i.e. exactly the state of a
# real deleted account's access token during its last <= 1 h of validity.
DELETED_EMAIL="silinmis.demo@freelanza.demo"
DELETED_LOGIN=$(login "$DELETED_EMAIL" "$DEMO_PASSWORD")
DELETED_TOKEN=$(json_get "$DELETED_LOGIN" "access_token")
deleted_call() { curl -s --max-time 15 -H "apikey: $ANON_KEY" -H "Authorization: Bearer $DELETED_TOKEN" -H "Content-Type: application/json" "$@"; }

if [ -z "$DELETED_TOKEN" ]; then
  check "deleted demo account can log in (re-run scripts/seed-demo-data.sql)" fail "response: $DELETED_LOGIN"
else
  DELETED_ID=$(jwt_sub "$DELETED_TOKEN")

  # 1. Reads return nothing: profiles (incl. its own row), the open feed, chats, the ticker.
  for path in "profiles?select=id&limit=1" "profiles?id=eq.$DELETED_ID&select=id" "gigs?select=id&limit=1" \
              "conversation_summaries?select=conversation_id&limit=1" "reviews?select=id&limit=1"; do
    RES=$(deleted_call "$SUPABASE_URL/rest/v1/$path")
    [ "$(json_array_len "$RES")" = "0" ] && OK=pass || OK=fail
    check "deleted user reads nothing: $path" "$OK" "response: $RES"
  done
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/rpc/recent_completed_jobs" -d '{}')
  [ "$(json_array_len "$RES")" = "0" ] && OK=pass || OK=fail
  check "deleted user gets an empty recent-jobs ticker" "$OK" "response: $RES"

  # 2. Can't restore its blanked profile.
  RES=$(deleted_call -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$DELETED_ID" -H "Prefer: return=representation" -d '{"full_name":"Geri geldim","bio":"x"}')
  LEN=$(json_array_len "$RES"); CODE=$(json_get "$RES" "code")
  [ "$LEN" = "0" ] || [ -n "$CODE" ] && OK=pass || OK=fail
  check "deleted user cannot edit its own profile back" "$OK" "response: $RES"

  # 3. Can't apply to a gig, report someone, or block someone.
  BODY=$(node -e 'process.stdout.write(JSON.stringify({gig_id:process.argv[1],freelancer_id:process.argv[2]}))' "$GIG_ID" "$DELETED_ID")
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/interests" -H "Prefer: return=representation" -d "$BODY")
  [ -n "$(json_get "$RES" "code")" ] && OK=pass || OK=fail
  check "deleted user cannot apply to a gig" "$OK" "response: $RES"
  BODY=$(node -e 'process.stdout.write(JSON.stringify({reporter_id:process.argv[1],reported_user_id:process.argv[2],reason:"x"}))' "$DELETED_ID" "$BIZ_ID")
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/reports" -d "$BODY")
  [ -n "$(json_get "$RES" "code")" ] && OK=pass || OK=fail
  check "deleted user cannot file a report" "$OK" "response: $RES"
  BODY=$(node -e 'process.stdout.write(JSON.stringify({blocker_id:process.argv[1],blocked_id:process.argv[2]}))' "$DELETED_ID" "$BIZ_ID")
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/blocks" -d "$BODY")
  [ -n "$(json_get "$RES" "code")" ] && OK=pass || OK=fail
  check "deleted user cannot block someone" "$OK" "response: $RES"

  # 4. SECURITY DEFINER writers refuse it (they bypass RLS, so they check themselves).
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/rpc/register_push_token" -d '{"p_token":"ExponentPushToken[t30-deleted]","p_platform":"android"}')
  [ "$(json_get "$RES" "code")" = "42501" ] && OK=pass || OK=fail
  check "deleted user cannot register a push token (42501)" "$OK" "response: $RES"
  BODY=$(node -e 'process.stdout.write(JSON.stringify({p_conversation_id:process.argv[1]}))' "$CONV_ID")
  RES=$(deleted_call -X POST "$SUPABASE_URL/rest/v1/rpc/mark_conversation_read" -d "$BODY")
  [ "$(json_get "$RES" "code")" = "42501" ] && OK=pass || OK=fail
  check "deleted user cannot call mark_conversation_read (42501)" "$OK" "response: $RES"

  # 5. Control: an active user is unaffected by the new restrictive policies.
  RES=$(attacker_call "$SUPABASE_URL/rest/v1/profiles?id=eq.$DELETED_ID&select=full_name")
  [ "$(json_array_len "$RES")" = "1" ] && OK=pass || OK=fail
  check "active users still see the deleted user's anonymized profile (happy path)" "$OK" "response: $RES"
fi

echo
echo "== Summary: $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ]
