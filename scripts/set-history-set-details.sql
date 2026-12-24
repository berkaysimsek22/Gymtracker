-- Set geçmişine set sırası ve ısınma bilgisi ekler. Kas haritası ve güç
-- grafikleri ısınma setlerini bununla ayırır.
--
-- Mevcut satırlara dokunmaz: eski kayıtlarda set_index boş, is_warmup false olur.
-- Uygulama bu script çalıştırılmadan da çalışır, yalnız bu iki bilgi yazılmaz.
alter table public.set_history
  add column if not exists set_index int,
  add column if not exists is_warmup boolean not null default false;

-- ── GERİ ALMA (bu iki sütundaki bilgi silinir, kayıtların kendisi kalır) ──
-- alter table public.set_history drop column if exists set_index, drop column if exists is_warmup;
