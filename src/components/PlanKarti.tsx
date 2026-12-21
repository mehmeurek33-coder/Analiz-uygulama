import Link from "next/link";
import DenemeBaslat from "@/components/DenemeBaslat";
import { SORU_BASI_SN, tarihMetni } from "@/lib/plan";
import type { PlanDurumu } from "@/lib/planVeri";

/** Bugünün planı: sınava kalan gün, günlük hedef, planın içeriği ve tek düğme. */
export default function PlanKarti({ durum, detayBagi = false }: { durum: PlanDurumu; detayBagi?: boolean }) {
  const { ayar, kalan, faz, bugunCozulen, hedefTamam, acik, plan } = durum;
  const yuzde = Math.min(100, Math.round((bugunCozulen / ayar.gunlukHedef) * 100));
  const dakika = Math.round((plan.soruIdleri.length * SORU_BASI_SN) / 60);
  const bos = plan.soruIdleri.length === 0;

  return (
    <section className="kart border-vurgu/40">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Bugünün planı</h2>
        {detayBagi && (
          <Link href="/plan" className="shrink-0 text-sm text-vurgu hover:underline">
            Sınav planı
          </Link>
        )}
      </div>
      <p className="mt-0.5 text-xs text-silik">
        {kalan > 0 ? (
          <>
            Sınava <span className="font-semibold text-metin tabular-nums">{kalan} gün</span> (
            {tarihMetni(ayar.sinavTarihi)}) · {faz.ad} dönemi
          </>
        ) : kalan === 0 ? (
          "Sınav bugün. Başarılar!"
        ) : (
          <>Sınav tarihi geçti. Sınav planı sayfasından yeni tarihi seç.</>
        )}
      </p>

      <div className="mt-3 flex items-baseline gap-2 text-sm tabular-nums">
        <span>
          <span className="text-2xl font-bold">{bugunCozulen}</span>
          <span className="text-silik"> / {ayar.gunlukHedef} soru bugün</span>
        </span>
        {hedefTamam && <span className="font-semibold text-iyi">✓ hedef tamam</span>}
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[4px] bg-kart2">
        <div className="h-full rounded-[4px] bg-vurgu" style={{ width: `${yuzde}%` }} />
      </div>

      {!acik && !bos && (
        <div className="mt-3 text-sm">
          <p className="tabular-nums">
            {[
              plan.tekrar > 0 && `${plan.tekrar} tekrar`,
              plan.hafiza > 0 && `${plan.hafiza} hafıza yoklaması`,
              plan.yeni > 0 && `${plan.yeni} yeni soru`,
            ]
              .filter(Boolean)
              .join(" + ")}
            <span className="text-silik"> · yaklaşık {dakika} dk</span>
          </p>
          {plan.yeniKonular.length > 0 && (
            <p className="mt-1 text-xs text-silik">
              Yeni konular (önce notundan kısaca oku):{" "}
              <span className="text-metin">{plan.yeniKonular.map((k) => `${k.konu} (${k.adet})`).join(", ")}</span>
            </p>
          )}
          {plan.bekleyenTekrar > 0 && (
            <p className="mt-1 text-xs text-silik">
              Bugüne sığmayan {plan.bekleyenTekrar} tekrar sonraki günlere bölündü.
            </p>
          )}
        </div>
      )}

      <div className="mt-3">
        {bos && !acik ? (
          <p className="ince">Bugün için uygun soru kalmadı.</p>
        ) : (
          <DenemeBaslat
            mod="plan"
            etiket={
              acik
                ? "Plana devam et"
                : hedefTamam
                  ? `Ek ${plan.soruIdleri.length} soru çöz`
                  : bugunCozulen > 0
                    ? `Kalan ${plan.soruIdleri.length} soruyu çöz`
                    : "Bugünün planını başlat"
            }
            ikincil={hedefTamam && !acik}
          />
        )}
      </div>
    </section>
  );
}
