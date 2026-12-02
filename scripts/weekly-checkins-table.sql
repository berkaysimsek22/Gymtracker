-- Profil ekranindaki "📋 Haftalık Check-in" karti icin - kullanicinin her
-- hafta kaydettigi antrenman/beslenme/kilo ozeti (weekly_checkins.data,
-- JSONB olarak: {week, workoutDays, targetDays, avgKcal, targetKcal,
-- avgProtein, weightChange, note, timestamp}). week_start = o haftanin
-- Pazartesi'si (YYYY-MM-DD) - ayni kullanici+hafta icin ikinci bir
-- check-in yapilinca (saveCheckinRecord'daki "bul/guncelle/ekle" deseni,
-- diger tablolarla AYNI sebepten upsert/onConflict yerine elle kontrol
-- ediyor) bu satir GUNCELLENIR, yeni satir eklenmez - unique kisiti bu
-- yuzden var (veri butunlugu icin, kod zaten upsert'e guvenmiyor).
-- Bu tablo YOKKEN uygulama kirilmiyor - saveCheckinRecord/loadCheckinHistory
-- herhangi bir Supabase hatasinda sessizce localStorage'daki 'weeklyCheckins'
-- dizisine duser.
create table if not exists public.weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  data jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index if not exists weekly_checkins_user_week_idx on public.weekly_checkins (user_id, week_start desc);

alter table public.weekly_checkins enable row level security;

-- NOT: is_admin() bu projede daha once tanimlanmis SECURITY DEFINER fonksiyon -
-- diger tablolarla ayni admin-bypass deseni burada da kullanildi. Fonksiyon
-- projende yoksa "or is_admin()" kisimlarini silip sadece "user_id = auth.uid()" birak.
create policy "kendi_weekly_checkins_okur"
on public.weekly_checkins for select
to authenticated
using (user_id = auth.uid() or is_admin());

create policy "kendi_weekly_checkins_ekler"
on public.weekly_checkins for insert
to authenticated
with check (user_id = auth.uid() or is_admin());

create policy "kendi_weekly_checkins_gunceller"
on public.weekly_checkins for update
to authenticated
using (user_id = auth.uid() or is_admin())
with check (user_id = auth.uid() or is_admin());

create policy "kendi_weekly_checkins_siler"
on public.weekly_checkins for delete
to authenticated
using (user_id = auth.uid() or is_admin());
