#!/bin/bash
# Sprawdza baza/schemat.sql na prawdziwym PostgreSQL w tymczasowym kontenerze: czy jeden użytkownik nie sięgnie do danych drugiego.
set -euo pipefail; cd "$(dirname "$0")/.."
N=arvidi-proba-$$; docker run -d --rm --name $N --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null; trap 'docker stop $N >/dev/null' EXIT
for i in $(seq 1 60); do docker exec $N psql -qU postgres -h 127.0.0.1 -c 'select 1' >/dev/null 2>&1 && break; sleep 1; done
q() { docker exec -i $N psql -qAtU postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 "$@"; }
q <<'SQL'
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage; grant usage on schema auth, storage, public to anon, authenticated;
create table auth.users (id uuid primary key); 
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('arvidi.kto', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial, bucket_id text, name text); alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated; grant all on all sequences in schema storage to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
insert into auth.users values ('aaaaaaaa-0000-4000-8000-000000000000'), ('bbbbbbbb-0000-4000-8000-000000000000');
SQL
q < baza/schemat.sql; q < baza/schemat.sql 2>/dev/null # drugi raz nie może się wywrócić
A=aaaaaaaa-0000-4000-8000-000000000000 B=bbbbbbbb-0000-4000-8000-000000000000 X=11111111-0000-4000-8000-000000000000
jako() { local k=$1; shift; q -c "set role authenticated" -c "set arvidi.kto='$k'" -c "$1" 2>&1 || true; }
sprawdz() { if [[ "$2" == $3 ]]; then echo "ok   $1"; else echo "BŁĄD $1: »$2«"; exit 1; fi; }
sprawdz "własny pomiar"            "$(jako $A "insert into pomiary (id, dane) values ('$X', '{\"a\":1}') returning wersja")" 1
sprawdz "zmiana podnosi wersję"    "$(jako $A "update pomiary set dane='{\"a\":2}' where id='$X' and wersja=1 returning wersja")" 2
sprawdz "stara wersja nie nadpisze" "$(jako $A "update pomiary set dane='{}' where id='$X' and wersja=1 returning wersja")" ""
sprawdz "obcy nie widzi"           "$(jako $B "select count(*) from pomiary")" 0
sprawdz "obcy nie zmieni"          "$(jako $B "update pomiary set dane='{}' returning id")" ""
sprawdz "obcy nie zajmie numeru"   "$(jako $B "insert into pomiary (id) values ('$X')")" "*duplicate key*"
sprawdz "nie da się podszyć"       "$(jako $B "insert into pomiary (id, user_id) values (gen_random_uuid(), '$A') returning user_id")" $B
sprawdz "nie da się oddać pomiaru" "$(jako $A "update pomiary set user_id='$B' returning user_id")" $A
sprawdz "bez logowania"            "$(q -c 'set role anon' -c 'select * from pomiary' 2>&1 || true)" "*permission denied*"
sprawdz "bez logowania: usuń konto" "$(q -c 'set role anon' -c 'select usun_konto()' 2>&1 || true)" "*permission denied*"
sprawdz "zdjęcie we własnym folderze" "$(jako $A "insert into storage.objects (bucket_id, name) values ('zdjecia', '$A/$X/f1.jpg') returning 1")" 1
sprawdz "zdjęcie w cudzym folderze" "$(jako $B "insert into storage.objects (bucket_id, name) values ('zdjecia', '$A/$X/f2.jpg')")" "*row-level security*"
sprawdz "obcy nie widzi zdjęć"     "$(jako $B "select count(*) from storage.objects")" 0
sprawdz "obcy nie usunie zdjęć"    "$(jako $B "delete from storage.objects returning 1")" ""
sprawdz "usunięcie czyści treść"   "$(jako $A "update pomiary set usuniety=true where id='$X' returning dane")" "{}"
sprawdz "usunięcie własnego konta" "$(jako $B "select usun_konto()"; q -c 'select count(*) from auth.users')" "*1"
