// ExerciseDB (RapidAPI) -> Supabase 'exercises' tablosu.
//
// Supabase Dashboard'dan (Edge Functions > New Function) deploy edilir,
// lokalde hicbir sey calistirmana gerek yok.
//
// NOT: RapidAPI'nin ucretsiz ExerciseDB plani TUM kataloga (~1300 hareket)
// erisim vermiyor - "tumunu cek" denemesinde API sadece 10 ornek kayit
// dondurup "bu kadar" dedi. Bu yuzden fonksiyon artik TUM kataloğu cekmeye
// calismiyor; sadece asagidaki TARGET_NAMES listesindeki (Ece'nin programi +
// Berkay's Split + uygulamadaki yerel EXERCISE_DB listesinin tamami - toplam
// 72 benzersiz hareket) isimleri tek tek arayip Supabase'e yaziyor. Yeni bir
// split/kullanici icin yeni hareketler gerekirse bu listeye eklenip fonksiyon
// tekrar deploy edilebilir.
//
// Gerekli TEK secret: RAPIDAPI_KEY
//   Dashboard > Edge Functions > Secrets'tan ekle (isim TAM OLARAK boyle,
//   bosluksuz - "RAPID API" gibi bosluklu bir isim calismaz).
//   (SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY her Edge Function'a Supabase
//   tarafindan otomatik saglanir, ayrica eklemene gerek yok.)
//
// Calistirmadan once Supabase SQL Editor'de scripts/exercises-table.sql'i
// calistirmis olman gerekiyor ('exercises' ve 'exercise_import_progress'
// tablolari orada tanimli).
//
// Cagirma: Dashboard'daki "Test"/"Invoke" panelinden, rol olarak service_role
// secerek. Baska rolle ya da tarayici adresinden cagrilirsa 403 doner.
// 10 istek/gun RapidAPI
// limiti nedeniyle her cagri en fazla 9 isim arar, ilerlemeyi
// 'exercise_import_progress' tablosuna (hangi isme kadar geldigi) kaydeder -
// limit dolarsa ertesi gun ayni URL'i tekrar cagirinca kaldigi yerden devam
// eder. 72 hareket icin toplam ~8 gun/cagri yeterli (ilk 32'si zaten
// cekilmisse sadece kalan ~40 hareket icin ~5 gun).

import { createClient } from "jsr:@supabase/supabase-js@2";

// Ece'nin programi (Hip/Hinge/Squat Dominant) + Berkay's Split (GÜN A/B),
// tekrarlar cikarilmis, Turkce ek aciklamalar ("(yuksek ayak)" gibi)
// ExerciseDB'de aranamayacagi icin temel isme indirgenmis.
const TARGET_NAMES: string[] = [
  // Ece
  "Hip Thrust",
  "Hip Abduction",
  "Leg Press",
  "Lat Pulldown",
  "Seated Row",
  "Lateral Raise",
  "Barbell Curl",
  "Triceps Push Down",
  "Chest Press",
  "Romanian Deadlift",
  "Machine Kick Back",
  "Roman Chair Back Extension",
  "Seated Leg Curl",
  "Face Pull",
  "Bulgarian Split Squat",
  "Sumo Squat",
  "Walking Lunge",
  "Shoulder Press",
  "Overhead Triceps",
  // Berkay's Split (Ece'yle ortak olanlar haric)
  "Incline Barbell Press",
  "Weighted Pull Up",
  "Seated DB Shoulder Press",
  "Overhead Cable Triceps",
  "Rope Pushdown",
  "Incline DB Curl",
  "Hammer Curl",
  "Barbell Wrist Twist",
  "Weighted Dip",
  "Chest Supported Row",
  "DB Lateral Raise",
  "Bayesian Cable Curl",
  "Reverse Curl",
  // Uygulamadaki yerel EXERCISE_DB listesinin geri kalani (Ana Sayfa/Workouts
  // kutuphanesindeki tum hareketlerin GIF'i gorunsun diye eklendi, 11 Kasim
  // 2026) - MEVCUT 32 isim SIRASI DEGISTIRILMEDEN sonuna eklendi, boylece
  // exercise_import_progress.offset_val hala dogru yerden devam eder (sadece
  // done=false'a cekilmesi yeterli - bkz. dosyanin basindaki not).
  "Cable Kickback",
  "Step Up",
  "Smith Machine Lunge",
  "Roman Chair Back Ext",
  "Back Squat",
  "Front Squat",
  "Smith Machine Squat",
  "Leg Extension",
  "Hack Squat",
  "Lying Leg Curl",
  "Nordic Curl",
  "Good Morning",
  "Incline Bench Press",
  "Flat Bench Press",
  "Dumbbell Fly",
  "Cable Fly",
  "Dip",
  "Pec Deck",
  "Pull-Up",
  "Chin-Up",
  "Cable Row",
  "Barbell Row",
  "Straight Arm Pushdown",
  "Overhead Press",
  "Cable Lateral Raise",
  "Reverse Pec Deck",
  "Preacher Curl",
  "Cable Curl",
  "Overhead Triceps Extension",
  "Close Grip Bench",
  "JM Press",
  "Tricep Pushdown",
  "Wrist Curl",
  "Calf Raise",
  "Seated Calf Raise",
  "Plank",
  "Cable Crunch",
  "Hanging Leg Raise",
  "Ab Wheel Rollout",
  "Leg Curl",
];

const MAX_REQUESTS_PER_RUN = 9; // 10/gun limitinin altinda guvenli pay birak

// Yalniz yonetici ya da service_role anahtari ile cagrilabilir; yoksa herkes
// RapidAPI kotasini bitirebilirdi.
async function isAllowed(req: Request, url: string, serviceKey: string): Promise<boolean> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^bearer\s+/i, "").trim();
  if (!token) return false;
  if (token === serviceKey) return true;
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: user, error: userErr } = await caller.auth.getUser(token);
  if (userErr || !user?.user) return false;
  const { data, error } = await caller.rpc("is_admin");
  return !error && data === true;
}

Deno.serve(async (req: Request) => {
  const RAPIDAPI_KEY = Deno.env.get("RAPIDAPI_KEY");
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  if (!(await isAllowed(req, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY))) {
    return new Response(JSON.stringify({ error: "Bu islem icin yonetici yetkisi gerekiyor." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!RAPIDAPI_KEY) {
    return new Response(
      JSON.stringify({
        error: "RAPIDAPI_KEY secret eksik. Dashboard > Edge Functions > Secrets'tan ekle (isim tam olarak RAPIDAPI_KEY).",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // offset_val burada "TARGET_NAMES dizisinde hangi indekse kadar geldik" anlamina geliyor
  let { data: progress } = await sb
    .from("exercise_import_progress")
    .select("offset_val, done")
    .eq("id", 1)
    .maybeSingle();

  if (!progress) {
    await sb.from("exercise_import_progress").insert({ id: 1, offset_val: 0, done: false });
    progress = { offset_val: 0, done: false };
  }

  if (progress.done) {
    return new Response(
      JSON.stringify({
        message:
          "Zaten tamamlanmis. Yeniden cekmek icin exercise_import_progress tablosunda offset_val=0, done=false yap.",
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  }

  let index = progress.offset_val;
  let requestsUsed = 0;
  const log: string[] = [];
  const notFound: string[] = [];

  while (requestsUsed < MAX_REQUESTS_PER_RUN && index < TARGET_NAMES.length) {
    const name = TARGET_NAMES[index];
    log.push(`Araniyor (${index + 1}/${TARGET_NAMES.length}): "${name}"`);

    const res = await fetch(
      `https://exercisedb.p.rapidapi.com/exercises/name/${encodeURIComponent(name.toLowerCase())}`,
      {
        headers: {
          "X-RapidAPI-Key": RAPIDAPI_KEY,
          "X-RapidAPI-Host": "exercisedb.p.rapidapi.com",
        },
      },
    );
    requestsUsed++;

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return new Response(
        JSON.stringify({ error: `ExerciseDB istegi basarisiz ("${name}"): ${res.status} ${res.statusText}`, body, log }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }

    const matches = await res.json();

    if (Array.isArray(matches) && matches.length > 0) {
      // deno-lint-ignore no-explicit-any
      const rows = matches.map((e: any) => ({
        id: e.id,
        name: e.name,
        gif_url: e.gifUrl,
        body_part: e.bodyPart,
        target: e.target,
        equipment: e.equipment,
        secondary_muscles: e.secondaryMuscles ?? [],
        instructions: e.instructions ?? [],
        updated_at: new Date().toISOString(),
      }));
      const { error: upsertErr } = await sb.from("exercises").upsert(rows, { onConflict: "id" });
      if (upsertErr) {
        return new Response(
          JSON.stringify({ error: `Supabase yazma hatasi ("${name}"): ${upsertErr.message}`, log }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        );
      }
      log.push(`  -> ${rows.length} eslesme yazildi`);
    } else {
      notFound.push(name);
      log.push(`  -> eslesme bulunamadi`);
    }

    index++;
    await sb.from("exercise_import_progress")
      .update({ offset_val: index, done: index >= TARGET_NAMES.length, updated_at: new Date().toISOString() })
      .eq("id", 1);
  }

  if (index >= TARGET_NAMES.length) {
    log.push("Tum hedef hareketler tarandi.");
    return new Response(JSON.stringify({ message: "Tamamlandi", notFound, log }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  log.push(`Gunluk istek payi (${MAX_REQUESTS_PER_RUN}) doldu. index=${index}/${TARGET_NAMES.length} kaydedildi. Yarin ayni URL'i tekrar cagir.`);
  return new Response(JSON.stringify({ message: "Gunluk limit - yarin devam et", index, total: TARGET_NAMES.length, notFound, log }), {
    headers: { "Content-Type": "application/json" },
  });
});
