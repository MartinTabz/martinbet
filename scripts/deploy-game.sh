#!/usr/bin/env bash
# Pulls the latest main on the VPS and rebuilds the game server container.
set -euo pipefail
ssh agent@cloud 'cd /docker/martinbet && git pull --ff-only && docker compose -f deploy/docker-compose.yml up -d --build game && docker compose -f deploy/docker-compose.yml ps'
