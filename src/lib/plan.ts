/**
 * Sınav planı: "bugün hangi soruları çözmeliyim?" (veritabanı tarafı: supabase/schema.sql göç 20).
 *
 * 1. Konu ağırlığı kitaptaki sınav etiketlerinden: son 10 yılda (20 sınav) o konudan kaç soru çıkmış.
 *    kazanç = 1,25 × sınavda beklenen soru × (1 − ustalık). Yanlışı doğruya çevirmek 1,25 net getirir.
 * 2. Günün planı üç parçadır; paylar sınava kalan güne göre değişir (FAZLAR):
 *    tekrar  — vadesi gelen hatalar (başlamış tekrarlar önce, sonra çok sorulan konu)
 *    hafıza  — bir kez doğru yapılıp haftalardır görülmeyen sorular (unutma yoklaması)
 *    yeni    — kazancı en yüksek 1-5 konu; son 10 yılın soruları bitmeden eskiye geçilmez
 *    Tekrar birikirse payı büyür (tekrarPayi). 96 günlük simülasyonda bu iki kural olmadan tekrarlar 600'e
 *    yığılıyor, son 10 yılın ancak yarısı bitiyordu.
 *    Bir parça payını doldurmazsa kalan yer diğerlerine geçer. Yapılmayan gün borç olarak birikmez.
 * 3. Son 2 yılın soruları süreli provaya ayrılır, sınava 45 gün kala plana da açılır.
 */

export type Aday = { tur: "tekrar" | "hafiza" | "yeni"; soru_id: string; ders: string; konu: string; sira: number; puan: number };
export type PlanAyari = { sinavTarihi: string; gunlukHedef: number; varsayilan: boolean };
export type YeniKonu = { ders: string; konu: string; adet: number };
export type GunPlani = {
  soruIdleri: string[];
  tekrar: number;
  hafiza: number;
  yeni: number;
  yeniKonular: YeniKonu[];
  /** Vadesi gelmiş ama bugüne sığmayan tekrar */
  bekleyenTekrar: number;
};

/** ÖSYM takvimindeki 2027 TUS tarihleri. Geçmişte kalan listede gösterilmez. */
export const SINAVLAR = [
  { ad: "2027 TUS 1. dönem", tarih: "2027-03-27" },
  { ad: "2027 TUS 2. dönem", tarih: "2027-08-22" },
];
export const VARSAYILAN_HEDEF = 40;
/** TUS: 100 soru, 135 dakika */
export const SORU_BASI_SN = 81;
export const PROVA_ADET = 40;

export const FAZLAR = [
  { anahtar: "ogrenme", ad: "Öğrenme", enAz: 46, tekrar: 0.4, hafiza: 0.1, ozet: "Her gün yeni konu; biriken hatalar parça parça eritilir." },
  { anahtar: "pekistirme", ad: "Pekiştirme", enAz: 15, tekrar: 0.45, hafiza: 0.2, ozet: "Yeni konu azalır, son 2 yılın soruları açılır, haftada bir süreli prova." },
  { anahtar: "son_tur", ad: "Son tur", enAz: 0, tekrar: 0.55, hafiza: 0.3, ozet: "Hatalar 3 günde bir döner, yeni konu en aza iner." },
] as const;

/** Türkiye saatiyle bugünün tarihi (YYYY-MM-DD). */
export function bugunTR(simdi = new Date()): string {
  return new Date(simdi.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}
/** Türkiye'de bugünün başladığı an (ISO). */
export function gunBasiTR(simdi = new Date()): string {
  return new Date(`${bugunTR(simdi)}T00:00:00+03:00`).toISOString();
}
export function kalanGun(tarih: string, bugun = bugunTR()): number {
  return Math.round((Date.parse(`${tarih}T00:00:00Z`) - Date.parse(`${bugun}T00:00:00Z`)) / 86400000);
}
/** Sınav geçmişse öğrenme fazı (yeni tarih seçilene kadar). */
export function fazBul(kalan: number) {
  if (kalan < 0) return FAZLAR[0];
  return FAZLAR.find((f) => kalan >= f.enAz) ?? FAZLAR[0];
}
export function varsayilanSinav(bugun = bugunTR()): string {
  return (SINAVLAR.find((s) => s.tarih >= bugun) ?? SINAVLAR[SINAVLAR.length - 1]).tarih;
}
export function ayarOku(satir: { sinav_tarihi?: unknown; gunluk_hedef?: unknown } | null | undefined): PlanAyari {
  return satir?.sinav_tarihi
    ? { sinavTarihi: String(satir.sinav_tarihi), gunlukHedef: Number(satir.gunluk_hedef) || VARSAYILAN_HEDEF, varsayilan: false }
    : { sinavTarihi: varsayilanSinav(), gunlukHedef: VARSAYILAN_HEDEF, varsayilan: true };
}
/** plan_adaylari() parametreleri */
export function adayParametreleri(kalan: number) {
  const faz = fazBul(kalan);
  return { son_tur: faz.anahtar === "son_tur", saklanan_acik: faz.anahtar !== "ogrenme" };
}
export function adaySatirlari(veri: unknown): Aday[] {
  return ((veri as Record<string, unknown>[] | null) ?? []).map((x) => ({
    tur: x.tur as Aday["tur"],
    soru_id: String(x.soru_id),
    ders: String(x.ders ?? ""),
    konu: String(x.konu ?? ""),
    sira: Number(x.sira) || 0,
    puan: Number(x.puan) || 0,
  }));
}

/**
 * Adaylardan günün planını kurar. Aynı girdi hep aynı planı verir: paneldeki önizleme ile açılan
 * deneme aynıdır.
 */
export function planKur(adaylar: Aday[], adet: number, kalan: number): GunPlani {
  const faz = fazBul(kalan);
  const sirali = (tur: Aday["tur"]) => adaylar.filter((a) => a.tur === tur).sort((a, b) => a.sira - b.sira);
  const tekrarH = sirali("tekrar");
  const hafizaH = sirali("hafiza");
  const yeniH = adaylar.filter((a) => a.tur === "yeni");

  let nTekrar = Math.min(tekrarH.length, Math.round(adet * tekrarPayi(faz.tekrar, tekrarH.length, adet)));
  let nHafiza = Math.min(hafizaH.length, Math.round(adet * faz.hafiza));
  const { secilen: yeniler, konular } = yeniSec(yeniH, adet - nTekrar - nHafiza);
  // Yeni soru yetmediyse yer önce tekrara, sonra hafızaya
  let bos = adet - nTekrar - nHafiza - yeniler.length;
  const ekT = Math.min(bos, tekrarH.length - nTekrar);
  nTekrar += ekT;
  bos -= ekT;
  nHafiza += Math.min(bos, hafizaH.length - nHafiza);

  const tekrarlar = [...tekrarH.slice(0, nTekrar), ...hafizaH.slice(0, nHafiza)].map((a) => a.soru_id);
  return {
    soruIdleri: serpistir(yeniler.map((a) => a.soru_id), tekrarlar),
    tekrar: nTekrar,
    hafiza: nHafiza,
    yeni: yeniler.length,
    yeniKonular: konular,
    bekleyenTekrar: tekrarH.length - nTekrar,
  };
}

/** Birikmiş tekrar bir günlük plandan fazlaysa payı büyür (en çok +0,2; toplam en fazla %60). */
export const TEKRAR_EK = 0.2;
export const TEKRAR_TAVAN = 0.6;
function tekrarPayi(taban: number, bekleyen: number, adet: number) {
  const yigilma = Math.min(1, Math.max(0, bekleyen / Math.max(adet, 1) - 0.5));
  return Math.min(TEKRAR_TAVAN, taban + TEKRAR_EK * yigilma);
}

/** Kazancı en yüksek konulardan, konu başına en az ~4 soru olacak kadar az konu; tek ders planı doldurmasın. */
function yeniSec(adaylar: Aday[], adet: number): { secilen: Aday[]; konular: YeniKonu[] } {
  if (adet <= 0 || adaylar.length === 0) return { secilen: [], konular: [] };
  const gruplar = new Map<string, Aday[]>();
  for (const a of adaylar) {
    const k = `${a.ders}\u0000${a.konu}`;
    gruplar.set(k, [...(gruplar.get(k) ?? []), a]);
  }
  const sirali = [...gruplar.values()]
    .map((g) => g.sort((a, b) => a.sira - b.sira))
    .sort((a, b) => b[0].puan - a[0].puan || a[0].konu.localeCompare(b[0].konu, "tr"));
  const konuSayisi = Math.max(1, Math.min(5, Math.round(adet / 6)));
  const dersSayisi = new Set(sirali.map((g) => g[0].ders)).size;
  const dersTavani = dersSayisi > 1 ? Math.ceil((konuSayisi * 2) / 3) : konuSayisi;
  const secilen: Aday[][] = [];
  const dersten = new Map<string, number>();
  for (const g of sirali) {
    if (secilen.length >= konuSayisi) break;
    const n = dersten.get(g[0].ders) ?? 0;
    if (n >= dersTavani) continue;
    dersten.set(g[0].ders, n + 1);
    secilen.push(g);
  }
  // Konular sırayla birer soru alır; ağırlıklı pay: puanla orantılı, havuzu biten konu atlanır
  const pay = secilen.map(() => 0);
  let doldurulan = 0;
  while (doldurulan < adet) {
    let en = -1;
    let enDeger = -1;
    secilen.forEach((g, i) => {
      if (pay[i] >= g.length) return;
      const deger = Math.max(g[0].puan, 0.001) / (pay[i] + 1);
      if (deger > enDeger) {
        enDeger = deger;
        en = i;
      }
    });
    if (en < 0) break;
    pay[en]++;
    doldurulan++;
  }
  // Havuz küçükse (seçilen konularda soru bitti) sıradaki konulardan tamamla
  const kullanilan = new Set(secilen);
  for (const g of sirali) {
    if (doldurulan >= adet) break;
    if (kullanilan.has(g)) continue;
    const al = Math.min(g.length, adet - doldurulan);
    secilen.push(g);
    pay.push(al);
    doldurulan += al;
  }
  return {
    secilen: secilen.flatMap((g, i) => g.slice(0, pay[i])),
    konular: secilen.map((g, i) => ({ ders: g[0].ders, konu: g[0].konu, adet: pay[i] })).filter((k) => k.adet > 0),
  };
}

/** Kısa listeyi uzunun arasına eşit aralıkla dağıtır (yeni ve tekrar iç içe gelsin). */
function serpistir(a: string[], b: string[]): string[] {
  const n = a.length + b.length;
  const sonuc: string[] = [];
  let i = 0;
  let j = 0;
  while (sonuc.length < n) {
    if (j >= b.length || (i < a.length && (i + 1) * (b.length + 1) <= (j + 1) * (a.length + 1))) sonuc.push(a[i++]);
    else sonuc.push(b[j++]);
  }
  return sonuc;
}

export function tarihMetni(iso: string, yil = false) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    ...(yil ? { year: "numeric" } : {}),
    timeZone: "Europe/Istanbul",
  });
}
