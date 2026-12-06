-- "Koç Check-in" özelliği icin weekly_checkins tablosuna eklenen kolonlar.
-- Mevcut weekly_checkins (bkz. scripts/weekly-checkins-table.sql) her
-- kullanicinin kendi haftalik check-in'ini tuttugu tabloydu - bu script
-- AYNI tabloyu, ogrencinin check-in'i "koca gonderilen bir talep" haline
-- getirecek sekilde genisletiyor. Yeni bir tablo/sistem YOK - tek admin
-- (ADMIN_EMAIL) zaten her kullaniciyi gorebildigi icin "koc" admin'in
-- kendisi; bu yuzden ayri bir coach_id/coach_student_links tablosuna da
-- gerek yok.
--
-- RLS: YENI bir politika gerekmiyor - mevcut 4 politika zaten
-- "user_id = auth.uid() or is_admin()" seklinde, admin'in HER satiri
-- okuyup guncelleyebilmesini zaten kapsiyor.

alter table public.weekly_checkins
  add column if not exists status text not null default 'completed'
    check (status in ('pending','in_review','responded','completed')),
  add column if not exists requested_at timestamptz,
  add column if not exists responded_at timestamptz,
  add column if not exists coach_note text,
  add column if not exists coach_target text,
  add column if not exists feedback jsonb not null default '{}'::jsonb;

-- Eski satirlar (bu ozellikten once kaydedilmis kisisel check-in'ler) icin
-- status zaten DEFAULT 'completed' ile dolduruluyor (ALTER ... ADD COLUMN
-- DEFAULT, var olan satirlari da doldurur) - "koca gonderilmemis, zaten
-- tamamlanmis" anlaminda dogru baslangic degeri.

create index if not exists weekly_checkins_status_idx on public.weekly_checkins (status);
