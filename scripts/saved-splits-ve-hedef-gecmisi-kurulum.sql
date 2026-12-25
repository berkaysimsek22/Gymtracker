-- Kayıtlı split'ler ve kalori hedefi geçmişi sunucuda da saklansın diye iki
-- tabloyu kurar. Uygulamanın yeni sürümü yayına alındıktan SONRA çalıştır:
-- eski sürüm, tablo boşken telefondaki kayıtlı split listesini siliyordu.
-- Tekrar çalıştırmak zararsızdır. Geri alma en altta.
create table if not exists public.saved_splits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  schedule jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists saved_splits_user_created_idx on public.saved_splits (user_id, created_at desc);
alter table public.saved_splits enable row level security;
drop policy if exists "kendi_saved_splits" on public.saved_splits;
create policy "kendi_saved_splits" on public.saved_splits for all to authenticated
using (user_id = auth.uid() or public.is_admin())
with check (user_id = auth.uid() or public.is_admin());

create table if not exists public.target_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists target_history_user_created_idx on public.target_history (user_id, created_at desc);
alter table public.target_history enable row level security;
drop policy if exists "kendi_target_history" on public.target_history;
create policy "kendi_target_history" on public.target_history for all to authenticated
using (user_id = auth.uid() or public.is_admin())
with check (user_id = auth.uid() or public.is_admin());

-- ── GERİ ALMA (iki tablodaki kayıtlar da silinir) ──
-- drop table if exists public.saved_splits;
-- drop table if exists public.target_history;
