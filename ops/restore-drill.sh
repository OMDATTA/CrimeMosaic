#!/bin/sh
set -eu
db="restore_test_$$"
run_db() { docker compose -f ops/compose.yaml exec -T database "$@"; }
run_db createdb -U atlas "$db"
trap 'run_db dropdb -U atlas "$db"' EXIT
run_db pg_restore --exit-on-error --no-owner -U atlas -d "$db" < "$1"
run_db psql -U atlas -d "$db" -v ON_ERROR_STOP=1 -c 'SELECT city, count(*) FROM cells JOIN active USING(city,version) GROUP BY city;'
