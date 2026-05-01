import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { createBookmark, deleteBookmark, getBookmarkState } from "../../../services/dhammapada";

type DhammapadaBookmarkButtonProps = {
  verseNumber: number | string | null | undefined;
  className?: string;
};

export default function DhammapadaBookmarkButton({ verseNumber, className }: DhammapadaBookmarkButtonProps) {
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!verseNumber) {
      setLoading(false);
      setIsBookmarked(false);
      return;
    }

    let isCancelled = false;

    const loadState = async () => {
      try {
        setLoading(true);
        const result = await getBookmarkState(verseNumber);
        if (!isCancelled) {
          setIsBookmarked(Boolean(result.is_bookmarked));
        }
      } catch {
        if (!isCancelled) {
          setIsBookmarked(false);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void loadState();

    return () => {
      isCancelled = true;
    };
  }, [verseNumber]);

  const handleToggle = async () => {
    if (!verseNumber || pending) {
      return;
    }

    try {
      setPending(true);
      if (isBookmarked) {
        await deleteBookmark(verseNumber);
        setIsBookmarked(false);
        toast.success("Ayat dihapus dari favorit.");
      } else {
        await createBookmark(verseNumber);
        setIsBookmarked(true);
        toast.success("Ayat disimpan ke favorit.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui bookmark.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Button
      type="button"
      onClick={handleToggle}
      disabled={loading || pending || !verseNumber}
      variant={isBookmarked ? "default" : "outline"}
      className={
        className ||
        (isBookmarked
          ? "rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]"
          : "rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]")
      }
    >
      {isBookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
      {pending ? (isBookmarked ? "Menghapus..." : "Menyimpan...") : isBookmarked ? "Tersimpan" : "Simpan Ayat"}
    </Button>
  );
}
