import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Calendar, Heart, BookOpen, Users, ArrowRight, MapPin, Clock, Image as ImageIcon, Sparkles, ExternalLink, MessageCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { motion } from "motion/react";
import { eventsAPI, galleryAPI, getAssetUrl } from "../../../services/api";
import pelataranImage from "../../../assets/pelataran.webp";
import GalleryPostSlideshow from "../../components/gallery/GalleryPostSlideshow";
import { logClientError } from "../../lib/client-logger";
import { groupGalleryItemsByPost, type GalleryMediaItem } from "../../lib/gallery-posts";
import { subscribeEventsUpdates, subscribeGalleryUpdates } from "../../lib/content-sync";
import { isVideoUrl } from "../../lib/media";

const MAPS_URL = "https://share.google/XTsSXkITOfwfOil7e";
const WHATSAPP_GROUP_URL = "https://chat.whatsapp.com/ImocJ2SjSoS2KoDIjUIiPx";

interface EventItem {
  id: number;
  title: string;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  cover_image?: string | null;
}

const dharmaActivities = [
  {
    icon: BookOpen,
    title: "Pembinaan Tridharma",
    description: "Ruang belajar, bertumbuh, dan memperdalam nilai Tridharma bersama pemuda.",
    color: "from-[#F4A024] to-[#d88e1f]",
  },
  {
    icon: Users,
    title: "Kebaktian & Kebersamaan",
    description: "Kegiatan ibadah, latihan, dan momen kebersamaan lintas generasi pemuda.",
    color: "from-[#8B0000] to-[#660000]",
  },
  {
    icon: Calendar,
    title: "Event & Pelayanan",
    description: "Agenda rutin, perayaan, dan keterlibatan aktif dalam kegiatan organisasi.",
    color: "from-[#F4A024] to-[#d88e1f]",
  },
  {
    icon: Heart,
    title: "Karya & Aksi Sosial",
    description: "Kolaborasi kreatif dan pelayanan nyata untuk komunitas yang lebih hangat.",
    color: "from-[#8B0000] to-[#660000]",
  },
];

const formatDate = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(parsed);
};

const formatTimeRange = (start?: string | null, end?: string | null) => {
  const normalize = (value?: string | null) => (value ? String(value).slice(0, 5) : "-");
  if (!start && !end) {
    return "-";
  }
  return `${normalize(start)}${end ? ` - ${normalize(end)}` : ""}`;
};

export default function Homepage() {
  const [upcomingEvents, setUpcomingEvents] = useState<EventItem[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryMediaItem[]>([]);

  const loadPublicData = async () => {
    try {
      const [events, gallery] = await Promise.all([
        eventsAPI.getPublishedEvents(),
        galleryAPI.getGalleryImages({ limit: 4, status: "published" }),
      ]);

      setUpcomingEvents(Array.isArray(events) ? events.slice(0, 3) : []);
      const galleryList = Array.isArray(gallery?.data) ? gallery.data : Array.isArray(gallery) ? gallery : [];
      setGalleryImages(galleryList.filter((item) => item.status === "published").slice(0, 8));
    } catch (error) {
      logClientError("Gagal memuat data publik beranda:", error);
      setUpcomingEvents([]);
      setGalleryImages([]);
    }
  };

  useEffect(() => {
    void loadPublicData();
  }, []);

  useEffect(() => {
    const reloadHomepage = () => {
      void loadPublicData();
    };

    const unsubscribeGallery = subscribeGalleryUpdates(reloadHomepage);
    const unsubscribeEvents = subscribeEventsUpdates(reloadHomepage);
    const handleFocus = () => reloadHomepage();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reloadHomepage();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribeGallery();
      unsubscribeEvents();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const heroImage = pelataranImage;
  const galleryPosts = groupGalleryItemsByPost(galleryImages);
  const featuredGallery = galleryPosts[0];
  const secondaryGallery = galleryPosts.slice(1, 4);

  return (
    <div className="overflow-x-hidden">
      <section className="relative min-h-[560px] overflow-hidden sm:min-h-[640px]">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url('${heroImage}')` }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 to-black/40" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,160,36,0.18),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.10),transparent_25%)]" />
        </div>
        <div className="relative container mx-auto flex min-h-[560px] items-center px-4 py-16 sm:min-h-[640px] sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl text-white"
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm backdrop-blur-md">
              <Sparkles size={16} className="text-[#F4A024]" />
              <span>Pemuda Tridharma Indonesia Jakarta Selatan</span>
            </div>
            <h1 className="mb-6 text-4xl text-white sm:text-5xl md:text-6xl">
              Ruang Berkumpul, Berkarya, dan Bertumbuh Bersama Petrisia Jaksel
            </h1>
            <p className="mb-8 text-lg leading-relaxed text-gray-200 sm:text-xl">
              Temukan kegiatan, dokumentasi, dan info komunitas Pemuda Tridharma Indonesia Jakarta Selatan dalam satu tempat yang hangat dan dinamis.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
              <Link to="/events">
                <Button className="w-full rounded-xl bg-[#F4A024] px-6 py-5 text-base text-white hover:bg-[#d88e1f] sm:w-auto sm:px-8 sm:py-6 sm:text-lg">
                  Lihat Kegiatan
                  <ArrowRight className="ml-2" size={20} />
                </Button>
              </Link>
              <a href={MAPS_URL} target="_blank" rel="noreferrer">
                <Button className="w-full rounded-xl border border-white/30 bg-white/20 px-6 py-5 text-base text-white backdrop-blur-sm hover:bg-white/30 sm:w-auto sm:px-8 sm:py-6 sm:text-lg">
                  Buka Lokasi
                </Button>
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-4">
        <div className="gold-divider my-12" />
      </div>

      <section className="container mx-auto px-4 py-16">
        <div className="text-center mb-12">
          <h2 className="mb-4 text-3xl text-[#8B0000] sm:text-4xl">Event Mendatang</h2>
          <p className="text-lg text-gray-600">Preview event yang sudah dipublikasikan dari database aktif</p>
        </div>

        {upcomingEvents.length > 0 ? (
          <div className="mb-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {upcomingEvents.map((event, index) => (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                viewport={{ once: true }}
                whileHover={{ y: -8 }}
              >
                <Card className="overflow-hidden rounded-2xl bg-white shadow-lg transition-shadow hover:shadow-[0_24px_60px_rgba(96,52,14,0.18)]">
                  <div className="h-48 overflow-hidden bg-[#F6F4EC]">
                    {event.cover_image ? (
                      isVideoUrl(getAssetUrl(event.cover_image)) ? (
                        <video
                          src={getAssetUrl(event.cover_image)}
                          className="w-full h-full object-cover"
                          autoPlay
                          muted
                          loop
                          playsInline
                        />
                      ) : (
                        <img
                          src={getAssetUrl(event.cover_image)}
                          alt={event.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      )
                    ) : (
                      <div className="flex h-full items-center justify-center text-gray-400">
                        <Calendar size={40} />
                      </div>
                    )}
                  </div>
                  <div className="p-6">
                    <h3 className="text-xl text-[#8B0000] mb-3">{event.title}</h3>
                    <div className="space-y-2 text-sm text-gray-600">
                      <div className="flex items-center">
                        <Calendar size={16} className="mr-2 text-[#F4A024]" />
                        {formatDate(event.date)}
                      </div>
                      <div className="flex items-center">
                        <Clock size={16} className="mr-2 text-[#F4A024]" />
                        {formatTimeRange(event.start_time, event.end_time)}
                      </div>
                      <div className="flex items-center">
                        <MapPin size={16} className="mr-2 text-[#F4A024]" />
                        {event.location || "Lokasi belum tersedia"}
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        ) : (
          <Card className="mb-8 rounded-2xl border-amber-100 p-8 text-center shadow-sm bg-white">
            <p className="text-gray-600">Belum ada event yang dipublikasikan dan bisa ditampilkan dari database aktif.</p>
          </Card>
        )}

        <div className="text-center">
          <Link to="/events">
            <Button className="bg-[#8B0000] hover:bg-[#660000] text-white px-8 py-6 rounded-xl">
              Lihat Semua Event
              <ArrowRight className="ml-2" size={20} />
            </Button>
          </Link>
        </div>
      </section>

      <section className="container mx-auto px-4 py-4">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          viewport={{ once: true }}
          className="grid gap-4 rounded-[30px] border border-amber-100 bg-white p-5 shadow-[0_18px_50px_rgba(96,52,14,0.09)] sm:p-6 md:grid-cols-[1.2fr_0.8fr]"
        >
          <div>
            <p className="mb-2 text-sm uppercase tracking-[0.22em] text-[#8B2500]/70">Lokasi Komunitas</p>
            <h2 className="text-2xl text-[#8B0000] sm:text-3xl">Datang langsung ke titik kegiatan Petrisia Jaksel</h2>
            <p className="mt-3 max-w-2xl text-gray-600">
              Kami tambahkan akses lokasi yang lebih praktis. Tinggal buka Google Maps untuk langsung menuju tempat kegiatan.
            </p>
          </div>
          <div className="flex flex-col justify-center gap-3 md:items-end">
            <a href={MAPS_URL} target="_blank" rel="noreferrer">
              <Button className="w-full rounded-xl bg-[#F4A024] px-6 py-5 text-white hover:bg-[#d88e1f] md:w-auto">
                <MapPin className="mr-2" size={18} />
                Buka Google Maps
              </Button>
            </a>
            <a href={WHATSAPP_GROUP_URL} target="_blank" rel="noreferrer">
              <Button className="w-full rounded-xl border border-[#8B0000]/15 bg-white px-6 py-5 text-[#8B0000] hover:bg-[#FFF6ED] md:w-auto">
                <MessageCircle className="mr-2" size={18} />
                Join Grup WhatsApp
              </Button>
            </a>
          </div>
        </motion.div>
      </section>

      <section className="spiritual-gradient py-16">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="mb-4 text-3xl text-[#8B0000] sm:text-4xl">Dharma Activities</h2>
            <p className="text-gray-600 text-lg">Program inti yang saat ini menjadi fokus kegiatan Petrisia Jakarta Selatan</p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {dharmaActivities.map((activity, index) => {
              const Icon = activity.icon;
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  viewport={{ once: true }}
                  whileHover={{ y: -8, scale: 1.02 }}
                >
                  <Card className="p-6 rounded-2xl shadow-lg bg-white">
                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${activity.color} flex items-center justify-center mb-4`}>
                      <Icon size={32} className="text-white" />
                    </div>
                    <h3 className="text-xl text-[#8B0000] mb-2">{activity.title}</h3>
                    <p className="text-gray-600 text-sm leading-relaxed">{activity.description}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4 py-16">
        <div className="relative lotus-bg">
          <Card className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="grid md:grid-cols-2">
              <div className="flex flex-col justify-center p-6 sm:p-8 md:p-12">
                <Heart className="text-[#F4A024] mb-4" size={48} />
                <h2 className="text-3xl text-[#8B0000] mb-4">Dukung Kegiatan Petrisia Jaksel</h2>
                <p className="text-gray-600 leading-relaxed mb-6">
                  Dukungan kamu membantu kegiatan pembinaan, pelayanan, dan program kreatif pemuda terus berjalan.
                </p>
                <Link to="/donation">
                  <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-8 py-4 rounded-xl w-full md:w-auto">
                    Lihat Donasi
                    <Heart className="ml-2" size={20} />
                  </Button>
                </Link>
              </div>
              <div className="flex h-64 items-center justify-center bg-[#F6F4EC] md:h-auto">
                {galleryPosts[1]?.cover_image?.file_url ? (
                  <img
                    src={getAssetUrl(galleryPosts[1].cover_image?.file_url)}
                    alt={galleryPosts[1].title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Heart className="text-[#F4A024]" size={80} />
                )}
              </div>
            </div>
          </Card>
        </div>
      </section>

      <section className="relative overflow-hidden py-16">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(244,160,36,0.10),transparent_24%),radial-gradient(circle_at_bottom_right,rgba(139,0,0,0.08),transparent_22%)]" />
        <div className="container relative mx-auto px-4">
          <div className="mb-12 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm text-[#8B2500]">
                <ImageIcon size={16} className="text-[#F4A024]" />
                <span>Live Gallery Preview</span>
              </div>
              <h2 className="mb-4 text-3xl text-[#8B0000] sm:text-4xl">Gallery</h2>
            </div>

            <Link to="/gallery">
              <Button className="w-full rounded-xl bg-[#8B0000] px-6 py-5 text-white hover:bg-[#660000] sm:w-auto sm:px-8 sm:py-6">
                Explore Full Gallery
                <ArrowRight className="ml-2" size={20} />
              </Button>
            </Link>
          </div>

          {galleryImages.length > 0 ? (
            <div className="grid gap-5 lg:grid-cols-[1.35fr_0.95fr]">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                viewport={{ once: true }}
                className="group relative min-h-[320px] overflow-hidden rounded-[32px] bg-white shadow-[0_24px_70px_rgba(96,52,14,0.14)] sm:min-h-[440px]"
                whileHover={{ y: -6 }}
              >
                <GalleryPostSlideshow
                  images={featuredGallery?.images || []}
                  title={featuredGallery?.title || "Gallery Highlight"}
                  className="h-full min-h-[320px] bg-[#F6F4EC] sm:min-h-[440px]"
                  imageClassName="transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-8 text-white">
                  <p className="mb-3 text-sm uppercase tracking-[0.25em] text-white/70">Featured Moment</p>
                  <h3 className="max-w-xl text-2xl leading-tight sm:text-3xl">{featuredGallery?.title || "Gallery Highlight"}</h3>
                  <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm backdrop-blur-sm">
                    <Sparkles size={14} className="text-[#F4A024]" />
                    <span>Dipublikasikan dan tersinkron dari database</span>
                  </div>
                </div>
              </motion.div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                {secondaryGallery.map((image, index) => (
                  <motion.div
                    key={image.group_key}
                    initial={{ opacity: 0, x: 18 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.45, delay: index * 0.08 }}
                    viewport={{ once: true }}
                    className="group relative overflow-hidden rounded-[28px] bg-white shadow-[0_20px_60px_rgba(96,52,14,0.12)]"
                    whileHover={{ y: -6 }}
                  >
                    <div className="relative h-[220px] overflow-hidden">
                      <GalleryPostSlideshow
                        images={image.images}
                        title={image.title}
                        className="h-full bg-[#F6F4EC]"
                        imageClassName="transition-transform duration-500 group-hover:scale-110"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                        <p className="text-sm text-white/70">Gallery Post</p>
                        <h3 className="mt-1 text-lg leading-snug">{image.title}</h3>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          ) : (
            <Card className="rounded-[28px] border-amber-100 p-8 text-center shadow-sm bg-white">
              <p className="text-gray-600">Belum ada galeri yang dipublikasikan dan bisa dipreview dari database aktif.</p>
            </Card>
          )}
        </div>
      </section>
    </div>
  );
}
