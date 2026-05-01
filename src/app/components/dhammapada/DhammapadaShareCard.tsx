import { forwardRef } from "react";

type DhammapadaShareCardProps = {
  chapterTitle: string;
  verseLabel?: string | null;
  verseNumber?: number | null;
  verseText: string;
  reflectionText?: string | null;
};

const DhammapadaShareCard = forwardRef<HTMLDivElement, DhammapadaShareCardProps>(
  ({ chapterTitle, verseLabel, verseNumber, verseText, reflectionText }, ref) => {
    return (
      <div
        ref={ref}
        className="w-[1080px] overflow-hidden rounded-[48px] border border-[#E8D9BE] bg-[linear-gradient(180deg,#FFF8EE_0%,#F9F1E2_52%,#F5EADB_100%)] p-16 text-[#4A2A16] shadow-[0_40px_120px_rgba(82,48,16,0.16)]"
      >
        <div className="rounded-[36px] border border-white/70 bg-white/78 p-14 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] backdrop-blur">
          <div className="flex items-center justify-between gap-6">
            <div className="rounded-full bg-[#8B2500] px-6 py-3 text-[24px] font-medium tracking-[0.14em] text-white">
              DHAMMAPADA
            </div>
            <div className="rounded-full bg-[#F7E5C9] px-5 py-3 text-[24px] text-[#8B2500]">
              {verseLabel || (verseNumber ? `Ayat ${verseNumber}` : "Ayat")}
            </div>
          </div>

          <div className="mt-14">
            <p className="text-[28px] uppercase tracking-[0.28em] text-[#A66C2C]">{chapterTitle}</p>
            <div className="mt-10 rounded-[32px] bg-[#FFFDF9] p-12 shadow-[0_24px_60px_rgba(139,37,0,0.08)]">
              <p className="whitespace-pre-line text-[42px] font-medium leading-[1.55] text-[#592D12]">{verseText}</p>
            </div>
          </div>

          {reflectionText ? (
            <div className="mt-10 rounded-[32px] border border-[#EAD8BC] bg-[#FFF6E8] p-10">
              <p className="text-[22px] uppercase tracking-[0.24em] text-[#A66C2C]">Refleksi Singkat</p>
              <p className="mt-5 whitespace-pre-line text-[28px] leading-[1.7] text-[#6A3A1A]">{reflectionText}</p>
            </div>
          ) : null}

          <div className="mt-12 flex items-center justify-between border-t border-[#E9DCC8] pt-8 text-[22px] text-[#8A6A4B]">
            <span>PTIJS</span>
            <span>ptijs.local</span>
          </div>
        </div>
      </div>
    );
  }
);

DhammapadaShareCard.displayName = "DhammapadaShareCard";

export default DhammapadaShareCard;
