-- "Workouts > Split" ekranındaki "💾 Split Olarak Kaydet" özelliği için -
-- kullanıcının kendi (uygulanmış) programını bir split olarak kaydedip
-- sonra Split listesinden POPULAR_SPLITS gibi DOĞRUDAN seçip
-- önizleyebilmesi/uygulayabilmesi. schedule jsonb, normal bir split.schedule
-- ile AYNI şekli taşır (7 günlük dizi, her gün {day,type,name,exercises,...}).
-- Bu tablo YOKKEN uygulama kırılmaz - loadSavedSplits/saveCurrentProgramAsSplit
-- herhangi bir Supabase hatasında sessizce localStorage'daki 'savedSplits'
-- dizisine düşer (diğer tüm Supabase çağrıları gibi try/catch korumalı).
create table if not exists public.saved_splits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  schedule jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists saved_splits_user_created_idx on public.saved_splits (user_id, created_at desc);

alter table public.saved_splits enable row level security;

-- NOT: is_admin() bu projede daha once tanimlanmis SECURITY DEFINER fonksiyon -
-- diger tablolarla ayni admin-bypass deseni burada da kullanildi. Fonksiyon
-- projende yoksa "or is_admin()" kisimlarini silip sadece "user_id = auth.uid()" birak.
create policy "kendi_saved_splits_okur"
on public.saved_splits for select
to authenticated
using (user_id = auth.uid() or is_admin());

create policy "kendi_saved_splits_ekler"
on public.saved_splits for insert
to authenticated
with check (user_id = auth.uid() or is_admin());

create policy "kendi_saved_splits_siler"
on public.saved_splits for delete
to authenticated
using (user_id = auth.uid() or is_admin());
