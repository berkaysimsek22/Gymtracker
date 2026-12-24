// Google Gemini API icin sunucu-taraflii proxy. Amac: GEMINI_API_KEY
// tarayiciya hic gitmesin (gym_tracker.html gibi client-side kodda
// bulunmamali) - istemci sadece bu fonksiyonu cagirir, asil anahtar
// burada (Supabase Secrets'ta) kalir.
//
// GUVENLIK: Bu fonksiyon anonim/herkese acikti - Authorization header'i
// kontrol edilmiyordu, bu da GEMINI_API_KEY'in kotasini (ve dolayisiyla
// faturasini) baskasinin tuketebilecegi anlamina geliyordu. Artik istek,
// gecerli bir Supabase JWT (giris yapmis kullanicinin access_token'i)
// icermiyorsa 401 ile reddediliyor.
//
// Gerekli secret: GEMINI_API_KEY (zaten Dashboard > Edge Functions >
// Secrets'ta tanimli).
// SUPABASE_URL ve SUPABASE_ANON_KEY her Edge Function'a otomatik saglanir.
//
// Istemci tarafi (gym_tracker.html) artik Authorization: Bearer <access_token>
// header'ini gonderiyor (oturum acmis kullanicinin kendi token'i).

import { createClient } from "jsr:@supabase/supabase-js@2";

const GEMINI_MODEL = "gemini-3.8-flash";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BODY_BYTES = 6 * 1024 * 1024; // istemci fotografi kuculttugu icin fazlasiyla yeterli
const MAX_OUTPUT_TOKENS = 2048;
const MAX_REQUESTS_PER_MINUTE = 15;
const MAX_REQUESTS_PER_DAY = 200;

// Kullanici basina istek sayaci bellekte tutulur: fonksiyon yeniden baslayinca
// sifirlanir ve paralel kopyalar birbirini gormez. Tek hesabin art arda istekle
// faturayi buyutmesini frenler; kesin kota icin Google tarafinda limit koy.
const hits = new Map<string, number[]>();
function overLimit(userId: string, now: number): boolean {
  const dayAgo = now - 86_400_000;
  const list = (hits.get(userId) ?? []).filter((t) => t > dayAgo);
  const lastMinute = list.filter((t) => t > now - 60_000).length;
  if (lastMinute >= MAX_REQUESTS_PER_MINUTE || list.length >= MAX_REQUESTS_PER_DAY) {
    hits.set(userId, list);
    return true;
  }
  list.push(now);
  hits.set(userId, list);
  return false;
}

function reject(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return new Response(
      JSON.stringify({ error: { message: "Giris yapmis olman gerekiyor (Authorization header eksik)." } }),
      { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
    );
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
  const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");

  if (!GEMINI_API_KEY) {
    return new Response(
      JSON.stringify({ error: { message: "GEMINI_API_KEY secret eksik." } }),
      { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
    );
  }

  // Gelen JWT'yi Supabase'e dogrulat - gecersiz/suresi dolmus token da burada reddedilir.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await sb.auth.getUser();
  if (userErr || !userData?.user) {
    return new Response(
      JSON.stringify({ error: { message: "Gecersiz ya da suresi dolmus oturum." } }),
      { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
    );
  }

  if (overLimit(userData.user.id, Date.now())) {
    return reject(429, "Cok fazla istek gonderdin, biraz sonra tekrar dene.");
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return reject(413, "Fotograf cok buyuk.");
  let input: { contents?: unknown; generationConfig?: Record<string, unknown> };
  try {
    input = JSON.parse(raw);
  } catch {
    return reject(400, "Istek govdesi gecerli JSON degil.");
  }
  if (!Array.isArray(input?.contents)) return reject(400, "Istek govdesinde contents yok.");
  // Yalniz uygulamanin kullandigi alanlar iletilir.
  const config = input.generationConfig ?? {};
  const body = {
    contents: input.contents,
    generationConfig: {
      ...config,
      maxOutputTokens: Math.min(Number(config.maxOutputTokens) || MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS),
      candidateCount: 1,
    },
  };

  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  const geminiBody = await geminiRes.text();
  return new Response(geminiBody, {
    status: geminiRes.status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
});
