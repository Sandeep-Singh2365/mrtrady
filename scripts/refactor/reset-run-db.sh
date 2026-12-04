#!/bin/sh
# Recreates the local database "mt_run" from the frozen snapshot "mt_base" (restored test data),
# so every before/after capture starts from identical data.  Usage: sh scripts/refactor/reset-run-db.sh
set -e
sudo -u postgres psql -q -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='mt_run'" >/dev/null
sudo -u postgres psql -q -c "drop database if exists mt_run" -c "create database mt_run template mt_base owner mt_owner"
echo "mt_run reset from mt_base"
