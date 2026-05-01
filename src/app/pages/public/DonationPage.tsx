import { Heart, ShieldCheck, QrCode, Sparkles } from "lucide-react";
import { Card } from "../../components/ui/card";
import { motion } from "motion/react";
import donationQr from "../../../assets/donation-qr.png";

export default function DonationPage() {
  const donationCategories = [
    {
      title: "Donasi Umum",
      description: "Dukungan untuk operasional kegiatan, perlengkapan, dan kebutuhan umum komunitas.",
      icon: Heart,
      color: "from-[#F4A024] to-[#d88e1f]",
    },
    {
      title: "Program Komunitas",
      description: "Dukungan untuk kegiatan pelayanan, event pemuda, dan program sosial komunitas.",
      icon: ShieldCheck,
      color: "from-[#F4A024] to-[#d88e1f]",
    },
    {
      title: "Event & Operasional",
      description: "Membantu kelancaran acara, publikasi, perlengkapan, dan kebutuhan teknis lainnya.",
      icon: Sparkles,
      color: "from-[#8B0000] to-[#660000]",
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden py-10 sm:py-12">
      <div className="container mx-auto max-w-5xl px-4">
        <div className="mb-10 text-center sm:mb-12">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <Heart className="mx-auto text-[#F4A024] mb-4" size={64} />
            <h1 className="mb-4 text-3xl text-[#8B0000] sm:text-4xl md:text-5xl">Donasi Petrisia Jakarta Selatan</h1>
            <p className="mx-auto max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg">
              Dukungan kamu membantu kegiatan pembinaan, pelayanan, dan program kreatif pemuda terus berjalan dengan lebih baik.
            </p>
          </motion.div>
        </div>

        <section className="mb-12">
          <h2 className="mb-6 text-center text-xl text-[#8B0000] sm:text-2xl">Cara Berdonasi</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {donationCategories.map((category, index) => {
              const Icon = category.icon;
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  viewport={{ once: true }}
                >
                  <Card className="rounded-2xl bg-white p-5 shadow-lg sm:p-6">
                    <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-gradient-to-br ${category.color}`}>
                      <Icon size={28} className="text-white" />
                    </div>
                    <h3 className="text-lg text-[#8B0000] mb-2">{category.title}</h3>
                    <p className="text-gray-600 text-sm leading-relaxed">{category.description}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        <section className="mb-12">
          <Card className="rounded-2xl bg-white p-5 shadow-xl sm:p-8">
            <h2 className="mb-6 text-center text-xl text-[#8B0000] sm:text-2xl">Scan QR Donasi</h2>
            <div className="mx-auto max-w-md rounded-[30px] border border-amber-100 bg-[#FCFAF3] p-6 text-center">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm text-[#8B2500]">
                <QrCode size={16} className="text-[#F4A024]" />
                <span>Gunakan QR ini untuk berdonasi</span>
              </div>
              <div className="overflow-hidden rounded-[28px] border border-amber-100 bg-white p-4 shadow-sm">
                <img src={donationQr} alt="QR Donasi Petrisia Jakarta Selatan" className="mx-auto w-full max-w-[320px] object-contain" loading="lazy" decoding="async" />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-gray-600">
                Scan QR menggunakan aplikasi pembayaran yang kamu pakai, lalu simpan bukti transfer jika diperlukan untuk konfirmasi internal.
              </p>
            </div>
          </Card>
        </section>

        <section className="mb-12">
          <Card className="rounded-2xl bg-white p-5 shadow-xl sm:p-8">
            <h2 className="mb-6 text-center text-xl text-[#8B0000] sm:text-2xl">Catatan Penting</h2>
            <div className="max-w-3xl mx-auto space-y-4 text-gray-600 leading-relaxed">
              <p>
                Setelah berdonasi, kamu bisa menghubungi pengurus atau menyertakan bukti transfer agar pencatatan internal lebih mudah dilakukan.
              </p>
              <p>
                Donasi akan dipakai untuk mendukung kegiatan komunitas, program pemuda, serta kebutuhan operasional yang relevan.
              </p>
            </div>
          </Card>
        </section>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
          className="mt-12 p-6 text-center sm:p-8"
        >
          <p className="mb-4 text-xl text-[#8B0000] sm:text-2xl">Terima kasih atas dukungan kamu</p>
          <p className="text-gray-600 max-w-2xl mx-auto leading-relaxed">
            Kontribusi kamu membantu keberlangsungan kegiatan Petrisia Jakarta Selatan dan pelayanan untuk komunitas.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
