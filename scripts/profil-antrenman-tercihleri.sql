-- Başlangıç akışının sorduğu dört bilgi: haftalık gün, ekipman, sakatlık, sağlık durumu.
-- Yalnız sütun ekler; mevcut hiçbir satır değişmez. Birden fazla çalıştırılabilir.
-- Sağlık bilgisi profiles tablosundaki mevcut okuma kuralına tabidir: yalnız kişinin kendisi ve koç görür.
alter table public.profiles add column if not exists training_days int;
alter table public.profiles add column if not exists equipment jsonb;
alter table public.profiles add column if not exists injuries jsonb;
alter table public.profiles add column if not exists health_flags jsonb;
alter table public.profiles add column if not exists "mainGoal" text;
notify pgrst, 'reload schema';

-- GERİ ALMA (bu bilgiler silinir; "mainGoal" daha önceden varsa ona dokunma):
-- alter table public.profiles drop column if exists training_days, drop column if exists equipment,
--   drop column if exists injuries, drop column if exists health_flags;
-- notify pgrst, 'reload schema';
