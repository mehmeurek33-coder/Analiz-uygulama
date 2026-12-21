import { adayParametreleri, adaySatirlari, ayarOku, bugunTR, fazBul, gunBasiTR, kalanGun, planKur } from "@/lib/plan";
import type { sunucuIstemcisi } from "@/lib/supabase/server";

type Istemci = Awaited<ReturnType<typeof sunucuIstemcisi>>;

/** Hedef dolduktan sonra istenirse açılan ek turun boyu */
export const EK_TUR = 15;

/** Bugünün planı: panel önizlemesi ve /api/deneme (mod: plan) aynı veriden kurulur. */
export async function planDurumu(supabase: Istemci) {
  const bugun = bugunTR();
  const { data: ayarSatiri } = await supabase.from("calisma_plani").select("sinav_tarihi, gunluk_hedef").maybeSingle();
  const ayar = ayarOku(ayarSatiri);
  const kalan = kalanGun(ayar.sinavTarihi, bugun);

  const [bugunQ, acikQ, adayQ] = await Promise.all([
    supabase
      .from("cevaplar")
      .select("id", { count: "exact", head: true })
      .gte("cevaplandi_at", gunBasiTR())
      .or("isaretlenen.not.is.null,aciklama_bakildi.is.true"),
    supabase
      .from("denemeler")
      .select("id, soru_sayisi")
      .eq("plan_gun", bugun)
      .is("bitti_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("plan_adaylari", adayParametreleri(kalan)),
  ]);

  const bugunCozulen = bugunQ.count ?? 0;
  const hedefTamam = bugunCozulen >= ayar.gunlukHedef;
  const adet = hedefTamam ? EK_TUR : Math.max(10, ayar.gunlukHedef - bugunCozulen);
  return {
    ayar,
    kalan,
    faz: fazBul(kalan),
    bugun,
    bugunCozulen,
    hedefTamam,
    acik: acikQ.data as { id: string; soru_sayisi: number } | null,
    plan: planKur(adaySatirlari(adayQ.data), adet, kalan),
    hata: adayQ.error?.message ?? null,
  };
}
export type PlanDurumu = Awaited<ReturnType<typeof planDurumu>>;
