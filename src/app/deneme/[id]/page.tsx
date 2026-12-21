import { redirect } from "next/navigation";
import CozumYukleyici from "@/components/CozumYukleyici";
import TazeTut from "@/components/TazeTut";
import { oturumKullanicisi, sunucuIstemcisi } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DenemePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await oturumKullanicisi();
  if (!user) return null;

  const supabase = await sunucuIstemcisi();

  const { data: deneme } = await supabase
    .from("denemeler")
    .select("id, ad, soru_sayisi, basladi_at, bitti_at, anlik, sure_siniri_sn")
    .eq("id", id)
    .single();

  if (!deneme) {
    return <p className="kart">Deneme bulunamadı.</p>;
  }
  if (deneme.bitti_at) redirect(`/sonuc/${id}`);

  // Geri tuşuyla bitmiş bölüme dönülürse tazelenir: sunucu sonuç sayfasına yönlendirir
  return (
    <>
      <TazeTut damga={crypto.randomUUID()} />
      <CozumYukleyici
        denemeId={id}
        ad={deneme.ad}
        anlik={Boolean(deneme.anlik)}
        sureBitis={
          deneme.sure_siniri_sn ? Date.parse(deneme.basladi_at) + Number(deneme.sure_siniri_sn) * 1000 : null
        }
      />
    </>
  );
}
