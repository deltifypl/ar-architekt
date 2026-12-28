-- Arvidi: pomiary użytkowników w Supabase. Wkleić w całości w SQL Editor nowego projektu; można uruchomić ponownie.
-- Każdy widzi i zmienia wyłącznie swoje pomiary i zdjęcia. Pilnuje tego baza, nie strona.

create table if not exists public.pomiary (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dane jsonb not null default '{}',
  wersja bigint not null default 1,
  usuniety boolean not null default false, -- znacznik dla innych urządzeń; treść jest już wtedy skasowana
  zmieniono timestamptz not null default now(),
  constraint pomiary_rozmiar check (octet_length(dane::text) < 500000)
);
create index if not exists pomiary_user on public.pomiary (user_id);

-- Numer wersji i właściciela ustala baza. Po wersji strona poznaje, że pomiar zmienił się na innym urządzeniu.
create or replace function public.pomiary_przed_zapisem() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.wersja := 1; new.user_id := auth.uid();
  else new.id := old.id; new.user_id := old.user_id; new.wersja := old.wersja + 1; end if;
  if new.usuniety then new.dane := '{}'; end if;
  new.zmieniono := now();
  return new;
end $$;
drop trigger if exists pomiary_przed_zapisem on public.pomiary;
create trigger pomiary_przed_zapisem before insert or update on public.pomiary for each row execute function public.pomiary_przed_zapisem();

alter table public.pomiary enable row level security;
revoke all on public.pomiary from anon, authenticated;
grant select, insert, update on public.pomiary to authenticated;
drop policy if exists "swoje: odczyt" on public.pomiary;
drop policy if exists "swoje: nowy" on public.pomiary;
drop policy if exists "swoje: zmiana" on public.pomiary;
create policy "swoje: odczyt" on public.pomiary for select to authenticated using (user_id = (select auth.uid()));
create policy "swoje: nowy" on public.pomiary for insert to authenticated with check (user_id = (select auth.uid()));
create policy "swoje: zmiana" on public.pomiary for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Zdjęcia: prywatny magazyn, ścieżka <użytkownik>/<pomiar>/<zdjęcie>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('zdjecia', 'zdjecia', false, 5242880, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "zdjecia: odczyt" on storage.objects;
drop policy if exists "zdjecia: nowe" on storage.objects;
drop policy if exists "zdjecia: zmiana" on storage.objects;
drop policy if exists "zdjecia: usuwanie" on storage.objects;
create policy "zdjecia: odczyt" on storage.objects for select to authenticated using (bucket_id = 'zdjecia' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "zdjecia: nowe" on storage.objects for insert to authenticated with check (bucket_id = 'zdjecia' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "zdjecia: zmiana" on storage.objects for update to authenticated using (bucket_id = 'zdjecia' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'zdjecia' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "zdjecia: usuwanie" on storage.objects for delete to authenticated using (bucket_id = 'zdjecia' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Usunięcie własnego konta razem z pomiarami (zdjęcia strona kasuje wcześniej przez Storage).
create or replace function public.usun_konto() returns void language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid() $$;
revoke all on function public.usun_konto() from public, anon;
grant execute on function public.usun_konto() to authenticated;
