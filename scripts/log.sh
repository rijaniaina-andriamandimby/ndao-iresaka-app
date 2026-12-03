#!/usr/bin/env bash
# Usage: ./scripts/log.sh MODULE "message"   ex: ./scripts/log.sh M1 "Ajout table profiles"
MODULE="${1:?module manquant}"; shift
mkdir -p "$(dirname "$0")/../logs"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$MODULE] $*" >> "$(dirname "$0")/../logs/dev.log"
