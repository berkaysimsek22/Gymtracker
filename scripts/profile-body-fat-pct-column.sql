-- Profil sekmesindeki "Vücut Yağ Oranı (%)" alanı için. Onboarding'deki
-- body_fat_range (kaba "13-17" gibi aralık seçimi) ile KARIŞTIRILMASIN -
-- bu, kullanıcının istediği zaman girip güncelleyebileceği, hassas tek bir
-- sayı (ör. 18.5), yağsız kütle hesaplaması için kullanılıyor.
-- Nullable - bu script çalıştırılmadan uygulama eskisi gibi çalışır (alan
-- boş görünür, updateProfileSafe sayesinde profil kaydının geri kalanı
-- bozulmaz).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS body_fat_pct float;
