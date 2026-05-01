import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Flame, HeartPulse, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { streaksAPI } from '../../../services/api';

const steps = [
  {
    title: 'Tepat waktu menambah streak',
    description:
      'Setiap datang tepat waktu di sesi yang valid, current streak bertambah 1. Kalau sebelumnya streak sudah putus, streak mulai lagi dari 1.',
  },
  {
    title: 'Miss langsung reset ke 0',
    description:
      'Begitu satu sesi terlewat saat sesi ditutup, current streak langsung menjadi 0 di database. Karena itu leaderboard hanya menampilkan streak yang masih aktif.',
  },
  {
    title: 'Longest streak tetap aman',
    description:
      'Walaupun current streak reset, rekor terbaikmu tetap tersimpan di longest streak sebagai pencapaian historis.',
  },
  {
    title: 'Tier memberi hadiah Life Point sekali saja',
    description:
      'Saat pertama kali mencapai Sprout (10), Tree (20), dan Bodhi (30), kamu dapat masing-masing 1 Life Point. Reward ini tidak bisa didapat berulang.',
  },
];

const getLateModeCopy = (mode: 'stuck' | 'lose_point' | 'reset_to_zero') => {
  if (mode === 'lose_point') {
    return 'Datang terlambat: streak berkurang 1 poin, tetapi tidak langsung putus kecuali turun ke 0.';
  }

  if (mode === 'reset_to_zero') {
    return 'Datang terlambat: streak langsung putus dan current streak menjadi 0.';
  }

  return 'Datang terlambat: streak tetap aman, tapi tidak bertambah.';
};

export default function SadhuStreakGuidePage() {
  const [lateStreakMode, setLateStreakMode] = useState<'stuck' | 'lose_point' | 'reset_to_zero'>('stuck');

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await streaksAPI.getLifePointSettings();
        setLateStreakMode(
          settings?.late_streak_mode === 'lose_point'
            ? 'lose_point'
            : settings?.late_streak_mode === 'reset_to_zero'
              ? 'reset_to_zero'
              : 'stuck'
        );
      } catch {
        setLateStreakMode('stuck');
      }
    };

    void loadSettings();
  }, []);

  const lifePointRules = [
    'Life Point hanya bisa dipakai untuk miss sesi terakhir yang masih valid.',
    'Life Point tidak bisa dipakai untuk status late.',
    'Keputusan hanya berlaku sampai sesi berikutnya selesai.',
    'Kalau Life Point dipakai lalu kamu hadir tepat waktu di sesi berikutnya, streak akan lanjut lagi.',
    'Kalau Life Point dipakai tetapi sesi berikutnya tidak on-time, Life Point hangus dan streak tetap 0.',
    'Kalau kamu memilih tidak memakai Life Point saat ada miss, semua balance Life Point langsung hangus.',
  ];

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#8B0000] sm:text-3xl">Cara Kerja Sadhu Streak</h1>
          <p className="mt-1 text-sm text-gray-600 sm:text-base">
            Penjelasan singkat supaya sistemnya terasa jujur, jelas, dan mudah dipahami.
          </p>
        </div>
        <Link to="/member/streaks">
          <Button variant="outline" className="rounded-xl border-[#F4A024]/30 text-[#8B0000] hover:bg-amber-50">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Streak
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="border-orange-200 bg-orange-50 p-5">
          <div className="flex items-center gap-3">
            <Flame className="h-5 w-5 text-orange-600" />
            <div>
              <p className="font-semibold text-orange-900">Seed</p>
              <p className="text-sm text-orange-800">1-9 event</p>
            </div>
          </div>
        </Card>
        <Card className="border-green-200 bg-green-50 p-5">
          <div className="flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-green-600" />
            <div>
              <p className="font-semibold text-green-900">Sprout</p>
              <p className="text-sm text-green-800">10-19 event, hadiah 1 Life Point pertama</p>
            </div>
          </div>
        </Card>
        <Card className="border-blue-200 bg-blue-50 p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <div>
              <p className="font-semibold text-blue-900">Tree</p>
              <p className="text-sm text-blue-800">20-29 event, hadiah 1 Life Point pertama</p>
            </div>
          </div>
        </Card>
        <Card className="border-amber-200 bg-amber-50 p-5">
          <div className="flex items-center gap-3">
            <HeartPulse className="h-5 w-5 text-amber-600" />
            <div>
              <p className="font-semibold text-amber-900">Bodhi</p>
              <p className="text-sm text-amber-800">30+ event, hadiah 1 Life Point pertama</p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-[#8B0000]">Dasar Sistem</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {steps.map((step) => (
            <div key={step.title} className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="font-semibold text-gray-900">{step.title}</p>
              <p className="mt-2 text-sm leading-6 text-gray-600">{step.description}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="font-semibold text-gray-900">Status late mengikuti setting admin</p>
            <p className="mt-2 text-sm leading-6 text-gray-600">{getLateModeCopy(lateStreakMode)}</p>
          </div>
        </div>
      </Card>

      <Card className="border-blue-200 bg-blue-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-blue-900">Cara Pakai Life Point</h2>
        <ul className="mt-4 space-y-3 text-sm leading-6 text-blue-900">
          {lifePointRules.map((rule) => (
            <li key={rule} className="rounded-2xl bg-white/70 px-4 py-3">
              {rule}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="border-red-200 bg-red-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-red-900">Contoh Singkat</h2>
        <p className="mt-3 text-sm leading-6 text-red-900">
          Misalnya kamu punya streak 12 lalu miss di sesi 13. Begitu sesi 13 ditutup, current streak langsung 0.
          Kalau kamu memakai 1 Life Point sebelum sesi 14 selesai dan kamu hadir tepat waktu di sesi 14, streak akan lanjut menjadi 13.
          Kalau kamu menolak memakai Life Point saat itu, semua Life Point kamu langsung hangus.
        </p>
      </Card>
    </div>
  );
}
