import { Outlet, Link, useLocation } from "react-router";
import { Menu, X, Phone, Mail, MapPin, Instagram, Youtube, MessageCircle, Music2, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import ptiLogo from "../../assets/ptijaksel-logo.png";

const ORGANIZATION_NAME = "Pemuda Tridharma Indonesia Jakarta Selatan";
const MAPS_URL = "https://share.google/XTsSXkITOfwfOil7e";
const EMAIL = "ptijaksel@gmail.com";

const socialLinks = [
  { href: "https://chat.whatsapp.com/ImocJ2SjSoS2KoDIjUIiPx", label: "Grup WhatsApp", icon: MessageCircle },
  { href: "https://www.instagram.com/ptijaksel/", label: "Instagram", icon: Instagram },
  { href: "https://www.tiktok.com/@ptijaksel78", label: "TikTok", icon: Music2 },
  { href: "https://www.youtube.com/@PTIJS-", label: "YouTube", icon: Youtube },
];

export default function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const navLinks = [
    { path: "/", label: "Home" },
    { path: "/dhammapada", label: "Dhammapada" },
    { path: "/gallery", label: "Gallery" },
    { path: "/events", label: "Events" },
    { path: "/donation", label: "Donation" },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F6F4EC]">
      <header className="fixed left-0 right-0 top-0 z-50 border-b border-[#8B0000]/8 bg-white/92 shadow-md backdrop-blur-md">
        <div className="container relative mx-auto max-w-7xl px-3 sm:px-4">
          <div className="flex min-h-16 items-center justify-between gap-3 py-2 sm:min-h-20 sm:py-3">
            <Link to="/" className="min-w-0 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-transparent sm:h-14 sm:w-14">
                <img src={ptiLogo} alt="Logo Petrisia Jakarta Selatan" className="h-full w-full object-contain" decoding="async" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-[#8B0000] sm:text-lg md:text-xl">Petrisia Jakarta Selatan</h1>
                <p className="line-clamp-1 text-[10px] text-gray-600 sm:line-clamp-2 sm:text-xs">{ORGANIZATION_NAME}</p>
              </div>
            </Link>

            <nav className="hidden items-center gap-3 md:flex lg:gap-6">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`rounded-md px-2 py-2 text-sm transition-colors lg:text-base ${
                    isActive(link.path) ? "text-[#8B0000]" : "text-gray-700 hover:text-[#F4A024]"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              <Link to="/login">
                <Button className="rounded-md bg-[#F4A024] text-white hover:bg-[#d88e1f]">
                  Admin Login
                </Button>
              </Link>
            </nav>

            <button className="shrink-0 rounded-xl p-2 text-gray-700 transition hover:bg-amber-50 md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Buka menu">
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

          {mobileMenuOpen && (
            <nav className="absolute left-0 right-0 top-full space-y-3 border-t border-gray-200 bg-white px-4 py-4 shadow-lg md:hidden">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`block rounded-xl px-3 py-3 text-base transition-colors ${isActive(link.path) ? "bg-amber-50 text-[#8B0000]" : "text-gray-700"}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full rounded-md bg-[#F4A024] text-white hover:bg-[#d88e1f]">
                  Admin Login
                </Button>
              </Link>
            </nav>
          )}
        </div>
      </header>

      <main className="responsive-page flex-1 overflow-x-hidden pt-[72px] sm:pt-[92px]">
        <Outlet />
      </main>

      <footer className="mt-16 bg-[#8B0000] text-white">
        <div className="container mx-auto max-w-7xl px-4 py-10 sm:py-12">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="mb-4 text-xl">Petrisia Jakarta Selatan</h3>
              <p className="text-sm leading-relaxed text-gray-300">
                Wadah kebersamaan Pemuda Tridharma Indonesia Jakarta Selatan untuk bertumbuh,
                berkegiatan, dan melayani bersama.
              </p>
            </div>

            <div>
              <h3 className="mb-4 text-xl">Kontak & Lokasi</h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-start space-x-2">
                  <MapPin size={16} className="mt-1 flex-shrink-0" />
                  <a href={MAPS_URL} target="_blank" rel="noreferrer" className="text-gray-300 transition hover:text-white">
                    Lihat lokasi kegiatan di Google Maps
                  </a>
                </div>
                <div className="flex items-center space-x-2">
                  <Phone size={16} className="flex-shrink-0" />
                  <span className="text-gray-300">Info kegiatan lewat grup WhatsApp komunitas</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Mail size={16} className="flex-shrink-0" />
                  <a href={`mailto:${EMAIL}`} className="text-gray-300 transition hover:text-white">
                    {EMAIL}
                  </a>
                </div>
                <a
                  href={MAPS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-white transition hover:bg-white/20"
                >
                  <ExternalLink size={14} />
                  Buka Google Maps
                </a>
              </div>
            </div>

            <div>
              <h3 className="mb-4 text-xl">Sosial Media</h3>
              <div className="flex flex-wrap gap-3">
                {socialLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={item.label}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition-all hover:-translate-y-1 hover:bg-white/20"
                    >
                      <Icon size={20} />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-white/20 pt-8 text-center text-sm text-gray-300">
            <p>&copy; 2026 {ORGANIZATION_NAME}. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
