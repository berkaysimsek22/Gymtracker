-- Adaptif Kalori Hedefi (Profil sekmesindeki "📈 Adaptif Kalori" kartı +
-- Haftalık Check-in) için - her hedef güncellemesinin (uygulansın ya da
-- "Şimdi Değil" ile reddedilsin) kaydını tutar: data jsonb olarak
-- {date, oldKcal, newKcal, formulaTDEE, measuredTDEE, adaptiveTDEE,
-- confidence, applied, trendMismatch}. Kartın sparkline'ı ve "trend
-- hedefin ters yönüne gidiyor" uyarısı (2+ üst üste güncelleme) bu geçmişe
-- bakar. appendTargetHistory ÖNCE localStorage'daki 'targetHistory'
-- dizisine yazar, Supabase'e yazım best-effort'tur - bu tablo YOKKEN de
-- uygulama kırılmaz, sadece geçmiş cihaza özel kalır (başka cihaza senkron
-- olmaz).
create table if not exists public.target_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists target_history_user_created_idx on public.target_history (user_id, created_at desc);

alter table public.target_history enable row level security;

-- NOT: is_admin() bu projede daha once tanimlanmis SECURITY DEFINER fonksiyon -
-- diger tablolarla ayni admin-bypass deseni burada da kullanildi. Fonksiyon
-- projende yoksa "or is_admin()" kisimlarini silip sadece "user_id = auth.uid()" birak.
create policy "kendi_target_history_okur"
on public.target_history for select
to authenticated
using (user_id = auth.uid() or is_admin());

create policy "kendi_target_history_ekler"
on public.target_history for insert
to authenticated
with check (user_id = auth.uid() or is_admin());

create policy "kendi_target_history_siler"
on public.target_history for delete
to authenticated
using (user_id = auth.uid() or is_admin());
