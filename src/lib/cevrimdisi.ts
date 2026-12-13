"use client";

/**
 * İnternetsiz çalışma (tablet). Üç parça:
 * 1. Kayıt kuyruğu: cevap / "emin değilim" / "açıklamaya bakıldı" kaydı ağ yokken localStorage'da bekler,
 *    bağlantı gelince sırayla gönderilir (sıra korunur: aynı soruya sonraki işlem öncekini ezer).
 * 2. Yerel iz: bir bölümde yapılan her işlem (soru → son durum). Bölüm internetsiz açılınca ya da kuyrukta
 *    gönderilmemiş iş varken, sunucudan gelen eski veri bu izle tamamlanır.
 * 3. Bölüm verisi: çözüm ekranının sorular listesi Cache API'de (`veri-v1`, public/sw.js ile ortak); internet
 *    yokken bölüm buradan açılır. Görseller servis çalışanının önbelleğinde (public/sw.js).
 */

import type { CozumSorusu } from "@/components/CozumEkrani";

type Is = { url: string; govde: { denemeId?: string; [k: string]: unknown } };
const KUYRUK = "sa-kuyruk";
const OLAY = "sa-kuyruk";

function kuyrukOku(): Is[] {
  try {
    return JSON.parse(localStorage.getItem(KUYRUK) || "[]") as Is[];
  } catch {
    return [];
  }
}
function kuyrukYaz(l: Is[]) {
  try {
    localStorage.setItem(KUYRUK, JSON.stringify(l));
  } catch {
    /* depolama dolu/kapalı */
  }
  window.dispatchEvent(new Event(OLAY));
}

export function bekleyenSayisi(denemeId?: string) {
  const l = kuyrukOku();
  return denemeId ? l.filter((i) => i.govde.denemeId === denemeId).length : l.length;
}

/** Kuyruk değişince (ekleme/gönderme) çağrılır; kaldırma fonksiyonu döner. */
export function kuyrukDinle(f: () => void) {
  window.addEventListener(OLAY, f);
  window.addEventListener("storage", f);
  return () => {
    window.removeEventListener(OLAY, f);
    window.removeEventListener("storage", f);
  };
}

let bosaltma: Promise<boolean> | null = null;
const HATA = "sa-kuyruk-hata";

/** Kuyruk neden gönderilemedi: "ag" (internet yok), "oturum" (401, yeniden giriş gerekir), "sunucu" (5xx). */
export function kuyrukHatasi(): string | null {
  try {
    return localStorage.getItem(HATA);
  } catch {
    return null;
  }
}
function hataYaz(h: string | null) {
  try {
    if (h) localStorage.setItem(HATA, h);
    else localStorage.removeItem(HATA);
  } catch {
    /* */
  }
}

/** Kuyruktakileri sırayla gönderir. Hepsi gittiyse true; ağ yoksa ya da sunucu hata verdiyse false (iş kalır). */
export function kuyruguBosalt(): Promise<boolean> {
  if (bosaltma) return bosaltma;
  bosaltma = (async () => {
    try {
      for (;;) {
        const l = kuyrukOku();
        if (l.length === 0) {
          hataYaz(null);
          return true;
        }
        const is = l[0];
        let durum: number;
        try {
          const c = await fetch(is.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(is.govde),
            credentials: "same-origin",
          });
          // Oturum düşünce ara katman giriş sayfasına yönlendirir (200 HTML): kaydedildi sanıp atma
          durum = c.redirected ? 401 : c.status;
        } catch {
          hataYaz("ag");
          window.dispatchEvent(new Event(OLAY));
          return false; // ağ yok
        }
        // 401: oturum düşmüş, 5xx: sunucu geçici; iş kalır. Diğer 4xx (ör. bitmiş deneme): gönderilemez, atılır.
        if (durum === 401 || durum >= 500) {
          hataYaz(durum === 401 ? "oturum" : "sunucu");
          window.dispatchEvent(new Event(OLAY));
          return false;
        }
        const simdi = kuyrukOku();
        if (simdi.length && simdi[0].url === is.url && JSON.stringify(simdi[0].govde) === JSON.stringify(is.govde)) simdi.shift();
        kuyrukYaz(simdi);
      }
    } finally {
      bosaltma = null;
    }
  })();
  return bosaltma;
}

/** Ağ hatası mı (ya da Worker'ın Vercel'e ulaşamadığı geçici hata)? Bu durumda iş kuyruğa alınır. */
export function gecici(e: unknown, durum?: number) {
  return e instanceof TypeError || durum === 502 || durum === 503 || durum === 504;
}

/**
 * Kaydı gönderir; ağ yoksa (ya da kuyrukta sırası gelmemiş iş varsa) kuyruğa alır.
 * Dönen değer: sunucu yanıtı (ağdan gittiyse) ya da "kuyrukta".
 */
export async function kaydet(url: string, govde: Is["govde"]): Promise<Response | "kuyrukta"> {
  // Bekleyen iş varsa önce onlar gitsin (sıra korunur); gidemezse bu da arkalarına girer
  if (kuyrukOku().length > 0 && !(await kuyruguBosalt())) {
    kuyrukYaz([...kuyrukOku(), { url, govde }]);
    return "kuyrukta";
  }
  try {
    const c = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(govde),
      credentials: "same-origin",
    });
    if (gecici(null, c.status)) {
      kuyrukYaz([...kuyrukOku(), { url, govde }]);
      return "kuyrukta";
    }
    // Oturum düşmüş (giriş sayfasına yönlendirildi): kaybolmasın, tablette beklesin; uyarı yeniden giriş ister
    if (c.redirected || c.status === 401) {
      hataYaz("oturum");
      kuyrukYaz([...kuyrukOku(), { url, govde }]);
      return "kuyrukta";
    }
    return c;
  } catch (e) {
    if (!gecici(e)) throw e;
    kuyrukYaz([...kuyrukOku(), { url, govde }]);
    return "kuyrukta";
  }
}

// ---------------------------------------------------------------- yerel iz
type Iz = { i?: string | null; b?: boolean; e?: boolean };
const izAnahtari = (denemeId: string) => `sa-iz:${denemeId}`;

function izOku(denemeId: string): Record<string, Iz> {
  try {
    return JSON.parse(localStorage.getItem(izAnahtari(denemeId)) || "{}") as Record<string, Iz>;
  } catch {
    return {};
  }
}

export function izYaz(denemeId: string, soruId: string, deg: Iz) {
  try {
    const iz = izOku(denemeId);
    iz[soruId] = { ...iz[soruId], ...deg };
    localStorage.setItem(izAnahtari(denemeId), JSON.stringify(iz));
  } catch {
    /* depolama yok */
  }
}

export function izSil(denemeId: string) {
  try {
    localStorage.removeItem(izAnahtari(denemeId));
  } catch {
    /* */
  }
}

/** Yüklenen (eski olabilecek) veriyi yerel izle tamamlar: cevaplanmamış görünen ama tablette cevaplanmış sorular. */
export function izUygula(denemeId: string, sorular: CozumSorusu[], anlik: boolean): CozumSorusu[] {
  const iz = izOku(denemeId);
  return sorular.map((s) => {
    const z = iz[s.soruId];
    if (!z) return s;
    const k = { ...s };
    if (z.i !== undefined && (!anlik || !k.isaretlenen)) k.isaretlenen = z.i;
    if (z.b && !k.aciklamaBakildi && !k.isaretlenen) k.aciklamaBakildi = true;
    if (z.e !== undefined) k.eminDegil = z.e;
    if (anlik && k.anahtar && !k.sonuc && (k.isaretlenen || k.aciklamaBakildi)) {
      const a = k.anahtar;
      k.sonuc = {
        dogru: k.isaretlenen && a.dogruCevap ? k.isaretlenen === a.dogruCevap : null,
        dogruCevap: a.dogruCevap,
        aciklama: a.aciklama,
        aciklamaGorsel: a.aciklamaGorsel,
        aciklamaBloklar: a.aciklamaBloklar,
        aciklamaKitap: a.aciklamaKitap,
      };
    }
    return k;
  });
}

// ---------------------------------------------------------------- bölüm verisi (Cache API)
const VERI = "veri-v1";
const veriAnahtari = (denemeId: string) => `/yerel/deneme/${denemeId}`;

export async function bolumSakla(denemeId: string, sorular: CozumSorusu[]) {
  try {
    const c = await caches.open(VERI);
    await c.put(veriAnahtari(denemeId), new Response(JSON.stringify(sorular), { headers: { "Content-Type": "application/json" } }));
  } catch {
    /* Cache API yok (özel pencere vb.) */
  }
}

export async function bolumOku(denemeId: string): Promise<CozumSorusu[] | null> {
  try {
    const c = await caches.open(VERI);
    const y = await c.match(veriAnahtari(denemeId));
    return y ? ((await y.json()) as CozumSorusu[]) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- görseller (public/sw.js ile aynı önbellek ve anahtar)
const GORSEL = "gorsel-v1";
/** Önbellek anahtarı: bağlantıdaki geçici jeton (?Authorization=) atılır, yol kalır (sw.js ile aynı). */
const gorselAnahtari = (url: string) => {
  const u = new URL(url, window.location.origin);
  return u.origin + u.pathname;
};

/** Tablette kayıtlı görsellerin anahtarları. */
export async function tablettekiGorseller(): Promise<Set<string>> {
  try {
    const c = await caches.open(GORSEL);
    return new Set((await c.keys()).map((r) => gorselAnahtari(r.url)));
  } catch {
    return new Set();
  }
}

export function tablettemi(url: string, kayitli: Set<string>) {
  return kayitli.has(gorselAnahtari(url));
}

// ---------------------------------------------------------------- günlük indirme payı
// Backblaze ücretsiz planı: günde 2.500 indirme (Class B), gece 00:00 UTC (03:00 TR) sıfırlanır. Toplu/otomatik indirme
// bu cihazdan günde en çok GUNLUK_PAY görüntü indirir; kalanı soru çözerken görüntülerin açılması için kalır.
export const GUNLUK_PAY = 1500;
const PAY = "sa-gunluk-pay";
const gun = () => new Date().toISOString().slice(0, 10); // UTC günü (B2 sıfırlaması)

export function kalanPay(): number {
  try {
    const p = JSON.parse(localStorage.getItem(PAY) || "{}") as { gun?: string; harcanan?: number };
    return p.gun === gun() ? Math.max(0, GUNLUK_PAY - (p.harcanan ?? 0)) : GUNLUK_PAY;
  } catch {
    return GUNLUK_PAY;
  }
}
/** n görüntülük payı harcar (n = Infinity: bugünlük bitir, ör. Backblaze sınırı doldu). */
export function payHarca(n: number) {
  try {
    const harcanan = Math.min(GUNLUK_PAY, GUNLUK_PAY - kalanPay() + n);
    localStorage.setItem(PAY, JSON.stringify({ gun: gun(), harcanan }));
  } catch {
    /* */
  }
}

/**
 * Görselleri indirip doğrudan önbelleğe yazar (servis çalışanı etkin olmasa da olur); tablette olanlar atlanır.
 * `iptal.dur = true` yapılınca durur. Ekran kapanmasın diye mümkünse ekran kilidi alınır.
 */
export async function gorselleriIndir(
  urller: string[],
  ilerleme: (biten: number, toplam: number, bayt: number) => void,
  iptal: { dur: boolean } = { dur: false },
  eszamanli = 6,
  /** Toplu/otomatik indirmede günlük paya uyulur; bölüm indirmesi (kullanıcı o an istiyor) paya sayılır ama kesilmez */
  payli = false,
) {
  const kayitli = await tablettekiGorseller();
  const eksik = [...new Set(urller)].filter((u) => !kayitli.has(gorselAnahtari(u)));
  const liste = payli ? eksik.slice(0, kalanPay()) : eksik;
  const kalanYarina = eksik.length - liste.length;
  const toplam = liste.length;
  let biten = 0;
  let hatali = 0;
  let bayt = 0;
  // Backblaze günlük ücretsiz sınırı (403 download/transaction cap) ya da istek sınırı (429): art arda gelirse dur
  let sinirArt = 0;
  let sinir = false;
  ilerleme(0, toplam, 0);
  let kilit: { release: () => Promise<void> } | null = null;
  try {
    kilit = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
  } catch {
    /* desteklenmiyor */
  }
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* */
  }
  const c = await caches.open(GORSEL);
  const isci = async () => {
    for (;;) {
      if (iptal.dur) return;
      const u = liste.pop();
      if (!u) return;
      try {
        const y = await fetch(u, { credentials: "same-origin", cache: "no-store" });
        if (y.status === 403 || y.status === 429) {
          if (++sinirArt >= 5) {
            sinir = true;
            iptal.dur = true;
            payHarca(Infinity);
          }
          throw new Error(String(y.status));
        }
        payHarca(1);
        if (y.status !== 200) throw new Error(String(y.status));
        sinirArt = 0;
        const govde = await y.blob();
        bayt += govde.size;
        await c.put(
          gorselAnahtari(u),
          new Response(govde, {
            headers: { "Content-Type": y.headers.get("Content-Type") || "image/webp", "x-sa-zaman": String(Date.now()) },
          }),
        );
      } catch {
        hatali++;
      }
      ilerleme(++biten, toplam, bayt);
    }
  };
  await Promise.all(Array.from({ length: eszamanli }, isci));
  try {
    await kilit?.release();
  } catch {
    /* */
  }
  return { toplam, biten, hatali, bayt, durdu: iptal.dur, sinir, kalanYarina };
}

/** Bir bölümün görsel bağlantıları (soru + kitaptaki açıklama; kitap hâli yoksa blok şekilleri). */
export function bolumGorselleri(sorular: CozumSorusu[]) {
  const urller: string[] = [];
  for (const s of sorular) {
    if (s.kitapGorsel) urller.push(s.kitapGorsel);
    if (s.soruGorsel) urller.push(s.soruGorsel);
    const a = s.anahtar ?? s.sonuc;
    if (!a) continue;
    if (a.aciklamaKitap?.length) {
      for (const k of a.aciklamaKitap) if (k.url) urller.push(k.url);
    } else {
      for (const b of a.aciklamaBloklar ?? []) if (b.t === "g" && b.url) urller.push(b.url);
    }
  }
  return urller;
}

const SON = "sa-son-deneme";

/** "Devam et" internetsiz basılınca açılacak deneme: istek gövdesi → deneme id. */
export function sonDenemeYaz(anahtar: string, id: string) {
  try {
    const h = JSON.parse(localStorage.getItem(SON) || "{}") as Record<string, string>;
    h[anahtar] = id;
    localStorage.setItem(SON, JSON.stringify(h));
  } catch {
    /* */
  }
}
export function sonDenemeOku(anahtar: string): string | null {
  try {
    return (JSON.parse(localStorage.getItem(SON) || "{}") as Record<string, string>)[anahtar] ?? null;
  } catch {
    return null;
  }
}
export function sonDenemeSil(id: string) {
  try {
    const h = JSON.parse(localStorage.getItem(SON) || "{}") as Record<string, string>;
    for (const k of Object.keys(h)) if (h[k] === id) delete h[k];
    localStorage.setItem(SON, JSON.stringify(h));
  } catch {
    /* */
  }
}

/**
 * Çıkışta tabletteki kişisel veriyi sil (görseller kalır, kitap görüntüleri kişisel değil). Gönderilmemiş
 * cevaplar (kuyruk) silinmez: tekrar girişte gönderilir.
 */
export async function yerelVeriyiSil() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("sa-") && k !== KUYRUK && k !== "sa-oto-indir") localStorage.removeItem(k);
    await caches.delete(VERI);
    await caches.delete("sayfa-v1");
  } catch {
    /* */
  }
}
