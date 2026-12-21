import Link from "next/link";
import DenemeBaslat from "@/components/DenemeBaslat";
import PlanAyarlari from "@/components/PlanAyarlari";
import PlanKarti from "@/components/PlanKarti";
import TazeTut from "@/components/TazeTut";
import { MUFREDAT } from "@/lib/mufredat";
import { ONCELIK_ALANLARI, oncelikSatiri } from "@/lib/oncelik";
import { bugunTR, FAZLAR, PROVA_ADET, SINAVLAR, SORU_BASI_SN, tarihMetni } from "@/lib/plan";
import { planDurumu } from "@/lib/planVeri";
import { oturumKullanicisi, sunucuIstemcisi } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const s1 = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
const SON_GUN = 14;

type Prova = {
  id: string;
  ad: string;
  bitti_at: string;
  soru_sayisi: number;
  sure_siniri_sn: number;
  dogru: number;
  yanlis: number;
  gecen_sn: number;
};

export default async function PlanSayfasi() {
  const user = await oturumKullanicisi();
  if (!user) return null;
  const supabase = await sunucuIstemcisi();
  const bas = new Date(Date.parse(`${bugunTR()}T00:00:00Z`) - (SON_GUN - 1) * 86400000).toISOString().slice(0, 10);

  const [durum, konuQ, provaQ, gunQ] = await Promise.all([
    planDurumu(supabase),
    supabase.from("v_konu_oncelik").select(ONCELIK_ALANLARI).order("kazanc", { ascending: false }).limit(1000),
    supabase.from("v_prova").select("*").order("bitti_at", { ascending: false }).limit(10),
    supabase.rpc("perf_gun", { bas }),
  ]);
  const konular = (konuQ.data ?? []).map((x) => oncelikSatiri(x as Record<string, unknown>));
  const provalar = (provaQ.data ?? []) as Prova[];
  const gunler = (gunQ.data ?? []) as { toplam: number }[];
  const son14 = gunler.reduce((a, g) => a + Number(g.toplam), 0);

  // Ders özeti: sınavda beklenen soru, ölçülen (çözülmüş konuların) payı ve o kısımdaki tahmini net
  const dersler = MUFREDAT.map((m) => {
    const k = konular.filter((x) => x.ders === m.ders);
    const olculen = k.filter((x) => x.deneme > 0);
    const top = (l: typeof k, f: (x: (typeof k)[number]) => number) => l.reduce((a, x) => a + f(x), 0);
    return {
      ders: m.ders,
      var: k.length > 0,
      beklenen: top(k, (x) => x.beklenen),
      olculen: top(olculen, (x) => x.beklenen),
      net: top(olculen, (x) => x.beklenen * (1.25 * x.ustalik - 0.25)),
      cekirdek: top(k, (x) => x.cekirdek),
      kalan: top(k, (x) => x.cekirdek_kalan),
    };
  });
  const olan = dersler.filter((d) => d.var);
  const olmayan = dersler.filter((d) => !d.var);
  const cekirdekKalan = olan.reduce((a, d) => a + d.kalan, 0);
  const gunlukGereken = durum.kalan > 0 ? Math.ceil(cekirdekKalan / durum.kalan) : null;

  return (
    <div className="space-y-6">
      <TazeTut damga={crypto.randomUUID()} />
      <div>
        <Link href="/" className="ince hover:text-metin">
          &larr; Panel
        </Link>
        <h1 className="mt-2 text-xl font-bold sm:text-2xl">Sınav planı</h1>
        <p className="ince mt-1">Bugün ne çözmelisin, sınava kadar neresi eksik?</p>
      </div>

      <PlanKarti durum={durum} />

      <section className="kart">
        <h2 className="mb-1 font-semibold">Tempo</h2>
        <ul className="space-y-1.5 text-sm">
          <li>
            Son {SON_GUN} günde <b className="tabular-nums">{gunler.length} gün</b> çalıştın, toplam{" "}
            <b className="tabular-nums">{son14} soru</b>.
          </li>
          <li>
            Son 10 yılda sorulmuş sorulardan <b className="tabular-nums">{cekirdekKalan}</b> tanesini henüz çözmedin.
            {gunlukGereken !== null && (
              <>
                {" "}
                Sınava kadar bitmesi için günde en az <b className="tabular-nums">{gunlukGereken}</b> yeni soru gerekir;
                çalışılmayan her gün bu sayıyı artırır.
              </>
            )}
          </li>
        </ul>
      </section>

      <section className="kart">
        <h2 className="mb-1 font-semibold">Dersler</h2>
        <p className="mb-3 text-xs text-silik">
          &quot;Sınavda&quot;: kitaptaki son 10 yıl etiketlerinden sınav başına ortalama soru. Net yalnızca çözdüğün
          konular için tahmin edilir; hiç çözülmemiş konu için tahmin yapılmaz.
        </p>
        <ul className="divide-y divide-cizgi">
          {olan.map((d) => (
            <li key={d.ders} className="py-3 first:pt-0">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/ders/${encodeURIComponent(d.ders)}`} className="font-medium hover:text-vurgu">
                  {d.ders}
                </Link>
                <span className="shrink-0 text-sm tabular-nums">sınavda ~{Math.round(d.beklenen)} soru</span>
              </div>
              <p className="mt-0.5 text-xs text-silik tabular-nums">
                {d.olculen > 0
                  ? `Çözdüğün konulardan sınavda ~${s1(d.olculen)} soru gelir, bu kısımda tahmini ${s1(Math.max(0, d.net))} net`
                  : "Henüz hiç çözülmedi"}
                {" · "}son 10 yıldan {d.cekirdek - d.kalan}/{d.cekirdek} soru çözüldü
              </p>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[4px] bg-kart2">
                <div
                  className="h-full rounded-[4px] bg-seri"
                  style={{ width: `${d.cekirdek ? ((d.cekirdek - d.kalan) / d.cekirdek) * 100 : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        {olmayan.length > 0 && (
          <p className="mt-3 rounded-xl border border-orta/40 bg-orta/10 px-3 py-2 text-sm text-orta">
            Sorusu olmayan dersler: {olmayan.map((d) => d.ders).join(", ")}. Plan bunları göremez; bu dersleri ayrıca
            çalışmayı unutma. Kitap eklendikçe plana kendiliğinden girer.
          </p>
        )}
      </section>

      <section className="kart">
        <h2 className="mb-1 font-semibold">En çok net kazandıracak konular</h2>
        <p className="mb-3 text-xs text-silik">
          Sınavda beklenen soru × eksik ustalık. Hiç çözülmemiş konuda ustalık %50 varsayılır.
        </p>
        <ol className="divide-y divide-cizgi">
          {konular.slice(0, 10).map((k) => (
            <li key={`${k.ders}/${k.konu}`} className="flex items-center gap-3 py-2.5 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{k.konu}</p>
                <p className="text-xs text-silik tabular-nums">
                  {k.ders} · sınavda ~{s1(k.beklenen)} soru ·{" "}
                  {k.deneme > 0 ? `ustalık %${Math.round(k.ustalik * 100)}` : "hiç çözülmedi"}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-vurgu tabular-nums">+{s1(k.kazanc)} net</span>
              <DenemeBaslat mod="konu" ders={k.ders} konu={k.konu} adet={20} etiket="Çöz" ikincil kucuk />
            </li>
          ))}
        </ol>
      </section>

      <section className="kart">
        <h2 className="mb-1 font-semibold">Süreli prova</h2>
        <p className="mb-3 text-xs text-silik">
          {PROVA_ADET} soru, {Math.round((PROVA_ADET * SORU_BASI_SN) / 60)} dakika: TUS temposu (100 soru, 135 dakika).
          Sorular sınavdaki dağılımla, önce çözmediğin son iki yıldan gelir. Süre başlayınca durmaz; sonuçlar bitirince
          açılır, 4 yanlış 1 doğruyu götürür.
        </p>
        <DenemeBaslat mod="prova" adet={PROVA_ADET} etiket="Provayı başlat" ikincil />
        {provalar.length > 0 && (
          <ul className="mt-3 divide-y divide-cizgi">
            {provalar.map((p) => {
              const net = Number(p.dogru) - Number(p.yanlis) / 4;
              return (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1 text-sm">
                    <p>{tarihMetni(p.bitti_at.slice(0, 10))}</p>
                    <p className={`text-xs ${p.gecen_sn > p.sure_siniri_sn ? "text-orta" : "text-silik"}`}>
                      {Math.round(p.gecen_sn / 60)} / {Math.round(p.sure_siniri_sn / 60)} dk
                    </p>
                  </div>
                  <span className="text-sm tabular-nums">
                    <b>{net.toLocaleString("tr-TR")}</b> / {p.soru_sayisi} net
                  </span>
                  <Link href={`/sonuc/${p.id}`} className="btn-ikincil px-3 py-1.5 text-xs">
                    Sonuç
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="kart">
        <h2 className="mb-3 font-semibold">Tarih ve hedef</h2>
        <PlanAyarlari
          key={`${durum.ayar.sinavTarihi}-${durum.ayar.gunlukHedef}`}
          sinavTarihi={durum.ayar.sinavTarihi}
          gunlukHedef={durum.ayar.gunlukHedef}
          sinavlar={SINAVLAR.filter((s) => s.tarih >= durum.bugun)}
        />
      </section>

      <section className="kart">
        <h2 className="mb-3 font-semibold">Sınava kadar yol</h2>
        <ol className="space-y-3">
          {FAZLAR.map((f, i) => {
            const simdi = durum.kalan >= 0 && f.anahtar === durum.faz.anahtar;
            const ust = i === 0 ? null : FAZLAR[i - 1].enAz - 1;
            return (
              <li
                key={f.anahtar}
                className={`rounded-xl border px-3 py-2.5 ${simdi ? "border-vurgu/60 bg-vurgu/10" : "border-cizgi bg-kart2"}`}
              >
                <p className="text-sm font-medium">
                  {f.ad}
                  <span className="font-normal text-silik">
                    {" · "}
                    {ust === null ? `sınava ${f.enAz - 1} günden fazla varken` : `son ${ust} gün`}
                  </span>
                  {simdi && <span className="text-vurgu"> · şu an</span>}
                </p>
                <p className="mt-0.5 text-xs text-silik">{f.ozet}</p>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-silik">
          Yanlış yaptığın soru 2, 7 ve 21 gün arayla döner. Bir kez doğru yaptığın soru da 3 hafta sonra yoklanır.
          Tekrarlar birikirse payları büyür (en çok %60). Çalışmadığın gün ertesi güne borç yazılmaz; plan her gün
          yeniden kurulur.
        </p>
      </section>
    </div>
  );
}
