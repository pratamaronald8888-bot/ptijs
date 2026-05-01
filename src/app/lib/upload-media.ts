const KB = 1024;
const MB = 1024 * KB;

export const DONATION_PROOF_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const STANDARD_MEDIA_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const STANDARD_MEDIA_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;

export interface PreparedUploadFile {
  file: File;
  kind: "image" | "video";
  originalSize: number;
  finalSize: number;
  originalSizeLabel: string;
  finalSizeLabel: string;
  wasCompressed: boolean;
  note: string;
}

const loadImageElement = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca gambar. Coba pilih file lain."));
    };

    image.src = objectUrl;
  });

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Gagal membuat hasil kompresi gambar."));
        return;
      }
      resolve(blob);
    }, type, quality);
  });

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes >= MB) {
    return `${(bytes / MB).toFixed(bytes >= 10 * MB ? 1 : 2)} MB`;
  }

  return `${Math.max(bytes / KB, 0.1).toFixed(bytes >= 10 * KB ? 1 : 2)} KB`;
};

const validateMimeType = (file: File, allowedTypes: readonly string[], invalidMessage: string) => {
  if (!Array.from(allowedTypes).includes(file.type)) {
    throw new Error(invalidMessage);
  }
};

const validateMaxSize = (file: File, maxBytes: number, message: string) => {
  if (file.size > maxBytes) {
    throw new Error(message);
  }
};

const compressImageFile = async (
  file: File,
  options: {
    maxDimension?: number;
    targetBytes?: number;
    maxUploadBytes?: number;
    initialQuality?: number;
    minimumQuality?: number;
    outputType?: "image/webp" | "image/jpeg";
    skipCompressionBelowBytes?: number;
  } = {}
) => {
  const {
    maxDimension = 1600,
    targetBytes = 1 * MB,
    maxUploadBytes = 2 * MB,
    initialQuality = 0.8,
    minimumQuality = 0.62,
    outputType = "image/webp",
    skipCompressionBelowBytes = 850 * KB,
  } = options;

  const image = await loadImageElement(file);
  const largestSide = Math.max(image.width, image.height);
  const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
  const targetWidth = Math.max(1, Math.round(image.width * scale));
  const targetHeight = Math.max(1, Math.round(image.height * scale));
  const shouldResize = scale < 1;
  const shouldCompress = shouldResize || file.size > skipCompressionBelowBytes;

  if (!shouldCompress && file.size <= maxUploadBytes) {
    return file;
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Browser tidak mendukung kompresi gambar di canvas.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, targetWidth, targetHeight);
  context.drawImage(image, 0, 0, targetWidth, targetHeight);

  let bestBlob: Blob | null = null;
  let currentQuality = initialQuality;

  while (currentQuality >= minimumQuality) {
    const candidate = await canvasToBlob(canvas, outputType, currentQuality);
    if (!bestBlob || candidate.size < bestBlob.size) {
      bestBlob = candidate;
    }
    if (candidate.size <= targetBytes) {
      bestBlob = candidate;
      break;
    }
    currentQuality -= 0.06;
  }

  if (!bestBlob) {
    throw new Error("Kompresi gambar gagal diproses.");
  }

  if (bestBlob.size >= file.size && file.size <= maxUploadBytes) {
    return file;
  }

  const nextName = file.name.replace(/\.(png|jpg|jpeg|webp)$/i, ".webp");
  return new File([bestBlob], nextName, {
    type: bestBlob.type || outputType,
    lastModified: Date.now(),
  });
};

export const prepareDonationProofImage = async (file: File): Promise<PreparedUploadFile> => {
  validateMimeType(
    file,
    DONATION_PROOF_IMAGE_TYPES,
    "Bukti donasi hanya menerima JPG, PNG, atau WEBP."
  );
  validateMaxSize(file, 10 * MB, "Ukuran gambar asli maksimal 10 MB.");

  const compressedFile = await compressImageFile(file, {
    maxDimension: 1600,
    targetBytes: 1 * MB,
    maxUploadBytes: 2 * MB,
    initialQuality: 0.82,
    minimumQuality: 0.66,
  });

  if (compressedFile.size > 2 * MB) {
    throw new Error("Ukuran gambar setelah kompresi masih di atas 2 MB. Coba crop atau pilih gambar yang lebih jelas.");
  }

  return {
    file: compressedFile,
    kind: "image",
    originalSize: file.size,
    finalSize: compressedFile.size,
    originalSizeLabel: formatFileSize(file.size),
    finalSizeLabel: formatFileSize(compressedFile.size),
    wasCompressed: compressedFile !== file || compressedFile.size !== file.size,
    note:
      compressedFile.size < file.size
        ? "Gambar akan dikompresi otomatis agar upload lebih cepat."
        : "Gambar siap diupload.",
  };
};

export const prepareStandardMediaUpload = async (file: File): Promise<PreparedUploadFile> => {
  if (Array.from(STANDARD_MEDIA_VIDEO_TYPES).includes(file.type)) {
    validateMaxSize(file, 25 * MB, "Ukuran video maksimal 25 MB.");
    return {
      file,
      kind: "video",
      originalSize: file.size,
      finalSize: file.size,
      originalSizeLabel: formatFileSize(file.size),
      finalSizeLabel: formatFileSize(file.size),
      wasCompressed: false,
      note: "Video diupload langsung tanpa kompresi browser.",
    };
  }

  validateMimeType(
    file,
    STANDARD_MEDIA_IMAGE_TYPES,
    "File harus berupa JPG, PNG, WEBP, MP4, atau WEBM."
  );
  validateMaxSize(file, 10 * MB, "Ukuran gambar asli maksimal 10 MB.");

  const compressedFile = await compressImageFile(file, {
    maxDimension: 1600,
    targetBytes: 1 * MB,
    maxUploadBytes: 2 * MB,
    initialQuality: 0.8,
    minimumQuality: 0.62,
  });

  if (compressedFile.size > 2 * MB) {
    throw new Error("Ukuran gambar setelah kompresi masih di atas 2 MB.");
  }

  return {
    file: compressedFile,
    kind: "image",
    originalSize: file.size,
    finalSize: compressedFile.size,
    originalSizeLabel: formatFileSize(file.size),
    finalSizeLabel: formatFileSize(compressedFile.size),
    wasCompressed: compressedFile !== file || compressedFile.size !== file.size,
    note:
      compressedFile.size < file.size
        ? "Gambar akan dikompresi otomatis sebelum upload."
        : "Gambar siap diupload.",
  };
};
