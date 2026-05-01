import { useState } from "react";
import { Copy, CheckCircle2, Send, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { motion } from "motion/react";

export default function BroadcastGenerator() {
  const [copied, setCopied] = useState(false);
  const [formData, setFormData] = useState({
    eventName: "",
    date: "",
    time: "",
    dresscode: "",
    notes: "",
  });

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const generateAnnouncement = () => {
    const { eventName, date, time, dresscode, notes } = formData;

    if (!eventName || !date || !time) return "";

    const formattedDate = new Date(date).toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    let announcement = `🙏 PENGUMUMAN KEGIATAN VIHARA 🙏\n\n`;
    announcement += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
    announcement += `📌 *${eventName}*\n\n`;
    announcement += `📅 Hari/Tanggal: ${formattedDate}\n`;
    announcement += `🕐 Waktu: ${time} WIB\n`;
    announcement += `📍 Lokasi: Pemuda Tridharma Indonesia Jakarta Selatan\n\n`;

    if (dresscode) {
      announcement += `👔 Dresscode: ${dresscode}\n\n`;
    }

    if (notes) {
      announcement += `📝 Catatan:\n${notes}\n\n`;
    }

    announcement += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
    announcement += `Kami mengundang seluruh umat untuk berpartisipasi dalam kegiatan ini.\n\n`;
    announcement += `🙏 Sadhu Sadhu Sadhu 🙏\n\n`;
    announcement += `Panitia Pemuda Tridharma Indonesia Jakarta Selatan\n`;
    announcement += `☎️ +62 812-3456-7890\n`;
    announcement += `📧 info@dharmaprabha.org`;

    return announcement;
  };

  const announcement = generateAnnouncement();

  const copyToClipboard = () => {
    if (announcement) {
      navigator.clipboard.writeText(announcement);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const templateExamples = [
    {
      name: "Sunday Dharma",
      event: "Kelas Dharma Minggu",
      date: "2026-02-22",
      time: "09:00",
      dresscode: "Pakaian sopan (putih diutamakan)",
      notes: "Mohon datang tepat waktu. Bawa buku catatan.",
    },
    {
      name: "Meditation",
      event: "Meditasi & Mindfulness",
      date: "2026-02-25",
      time: "19:00",
      dresscode: "Pakaian nyaman untuk meditasi",
      notes: "Harap membawa alas duduk sendiri.",
    },
    {
      name: "Puja Ceremony",
      event: "Upacara Puja Pagi",
      date: "2026-03-01",
      time: "06:30",
      dresscode: "Pakaian putih formal",
      notes: "Upacara akan dimulai tepat waktu. Mohon tidak terlambat.",
    },
  ];

  const loadTemplate = (template: typeof templateExamples[0]) => {
    setFormData({
      eventName: template.event,
      date: template.date,
      time: template.time,
      dresscode: template.dresscode,
      notes: template.notes,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl text-[#8B0000] mb-2">Broadcast Generator</h1>
        <p className="text-gray-600">
          Create formatted announcements for WhatsApp, Telegram, and social media
        </p>
      </div>

      {/* Quick Templates */}
      <Card className="p-6 rounded-2xl shadow-lg bg-gradient-to-br from-[#F4A024]/10 to-[#8B0000]/10">
        <div className="flex items-center mb-4">
          <Sparkles className="text-[#F4A024] mr-2" size={24} />
          <h2 className="text-lg text-[#8B0000]">Quick Templates</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          {templateExamples.map((template) => (
            <Button
              key={template.name}
              onClick={() => loadTemplate(template)}
              className="bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 rounded-xl text-left h-auto py-3 px-4"
            >
              <div>
                <p className="text-sm">{template.event}</p>
                <p className="text-xs text-gray-600 mt-1">
                  {new Date(template.date).toLocaleDateString()}
                </p>
              </div>
            </Button>
          ))}
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Input Form */}
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <h2 className="text-xl text-[#8B0000] mb-6">Event Information</h2>
          <div className="space-y-4">
            <div>
              <Label htmlFor="eventName">Event Name *</Label>
              <Input
                id="eventName"
                name="eventName"
                value={formData.eventName}
                onChange={handleInputChange}
                placeholder="e.g., Kelas Dharma Minggu"
                className="rounded-xl"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="date">Date *</Label>
                <Input
                  id="date"
                  name="date"
                  type="date"
                  value={formData.date}
                  onChange={handleInputChange}
                  className="rounded-xl"
                />
              </div>
              <div>
                <Label htmlFor="time">Time *</Label>
                <Input
                  id="time"
                  name="time"
                  type="time"
                  value={formData.time}
                  onChange={handleInputChange}
                  className="rounded-xl"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="dresscode">Dresscode (Optional)</Label>
              <Input
                id="dresscode"
                name="dresscode"
                value={formData.dresscode}
                onChange={handleInputChange}
                placeholder="e.g., Pakaian putih formal"
                className="rounded-xl"
              />
            </div>

            <div>
              <Label htmlFor="notes">Additional Notes (Optional)</Label>
              <Textarea
                id="notes"
                name="notes"
                value={formData.notes}
                onChange={handleInputChange}
                placeholder="e.g., Mohon membawa buku catatan"
                rows={4}
                className="rounded-xl"
              />
            </div>

            <div className="pt-4">
              <Button
                className="w-full bg-[#F4A024] hover:bg-[#d88e1f] text-white py-6 rounded-xl"
                disabled={!formData.eventName || !formData.date || !formData.time}
              >
                <Sparkles size={20} className="mr-2" />
                Generate Announcement
              </Button>
            </div>
          </div>
        </Card>

        {/* Preview */}
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl text-[#8B0000]">Preview</h2>
            <Button
              onClick={copyToClipboard}
              disabled={!announcement}
              className={`transition-all rounded-xl ${
                copied
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-[#8B0000] hover:bg-[#660000]"
              } text-white`}
            >
              {copied ? (
                <>
                  <CheckCircle2 size={20} className="mr-2" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy size={20} className="mr-2" />
                  Copy
                </>
              )}
            </Button>
          </div>

          <div className="bg-[#F6F4EC] rounded-2xl p-6 min-h-[400px] font-mono text-sm">
            {announcement ? (
              <motion.pre
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="whitespace-pre-wrap text-gray-800 leading-relaxed"
              >
                {announcement}
              </motion.pre>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400">
                <div className="text-center">
                  <Send size={48} className="mx-auto mb-4 opacity-30" />
                  <p>Fill in the form to generate announcement</p>
                </div>
              </div>
            )}
          </div>

          {announcement && (
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <p className="text-xs text-blue-800">
                💡 Tip: Copy this message and paste it directly into WhatsApp,
                Telegram, or any messaging platform. The formatting will be preserved.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Usage Guide */}
      <Card className="p-6 rounded-2xl shadow-lg bg-white">
        <h2 className="text-xl text-[#8B0000] mb-4">How to Use</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-[#F4A024] text-white flex items-center justify-center flex-shrink-0">
              1
            </div>
            <div>
              <h3 className="text-gray-800 mb-1">Fill Event Details</h3>
              <p className="text-sm text-gray-600">
                Enter the event name, date, time, and any additional information
              </p>
            </div>
          </div>
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-[#F4A024] text-white flex items-center justify-center flex-shrink-0">
              2
            </div>
            <div>
              <h3 className="text-gray-800 mb-1">Preview & Customize</h3>
              <p className="text-sm text-gray-600">
                Review the generated announcement and make sure everything is correct
              </p>
            </div>
          </div>
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-[#F4A024] text-white flex items-center justify-center flex-shrink-0">
              3
            </div>
            <div>
              <h3 className="text-gray-800 mb-1">Copy & Share</h3>
              <p className="text-sm text-gray-600">
                Click the Copy button and paste the announcement to your broadcast list
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
