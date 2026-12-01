#!/usr/bin/env bash
# Fail closed before a Practera 2.5 job mutates AWS.
# Sandbox workflows do not set TARGET_ACCOUNT_ID, so this script returns immediately for them.
set -euo pipefail

TARGET="${TARGET_ACCOUNT_ID:-}"
if [ -z "$TARGET" ]; then
  echo "p2.5 preflight not requested"
  exit 0
fi

case "$TARGET" in
  177982947444|197432416230|898108681351|180165227591|640571660357) ;;
  *)
    echo "ERROR: target account ${TARGET} is not one of the five Practera 2.5 accounts" >&2
    exit 1
    ;;
esac

if [ "${PREFLIGHT_SYNTHETIC:-}" = "1" ]; then
  ACCOUNT="${CALLER_ACCOUNT:-}"
  ARN="${CALLER_ARN:-}"
else
  ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
  ARN="$(aws sts get-caller-identity --query Arn --output text)"
fi

if [ -z "$ACCOUNT" ] || [ "$ACCOUNT" = "None" ]; then
  echo "ERROR: caller account is missing" >&2
  exit 1
fi
if [ "$ACCOUNT" != "$TARGET" ]; then
  echo "ERROR: caller ${ACCOUNT} != target ${TARGET}" >&2
  exit 1
fi
case "$ACCOUNT" in
  977349090554|836884247349|350544449840)
    echo "ERROR: protected account ${ACCOUNT}" >&2
    exit 1
    ;;
esac

ROLE_NAME="${EXPECTED_ROLE_NAME:-}"
if [ -z "$ROLE_NAME" ]; then
  echo "ERROR: expected role name is missing" >&2
  exit 1
fi
case "$ARN" in
  *"assumed-role/${ROLE_NAME}/"*) ;;
  *)
    echo "ERROR: caller is not role ${ROLE_NAME}" >&2
    exit 1
    ;;
esac

EXPECTED_REGION="${EXPECTED_REGION:-}"
ACTUAL_REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-}}"
if [ -z "$EXPECTED_REGION" ] || [ "$ACTUAL_REGION" != "$EXPECTED_REGION" ]; then
  echo "ERROR: region ${ACTUAL_REGION:-missing} != ${EXPECTED_REGION:-missing}" >&2
  exit 1
fi

EXPECTED_REF="${EXPECTED_REF:-}"
if [ -n "$EXPECTED_REF" ] && [ "${GITHUB_REF:-}" != "$EXPECTED_REF" ]; then
  echo "ERROR: ref ${GITHUB_REF:-missing} != ${EXPECTED_REF}" >&2
  exit 1
fi

echo "preflight ok account=${ACCOUNT} role=${ROLE_NAME} region=${ACTUAL_REGION}"
