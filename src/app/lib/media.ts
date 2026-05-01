export const isVideoUrl = (value?: string | null) => {
  if (!value) {
    return false;
  }

  const normalized = value.toLowerCase().split("?")[0].split("#")[0];
  return [".mp4", ".webm", ".mov", ".m4v", ".ogg"].some((extension) => normalized.endsWith(extension));
};
