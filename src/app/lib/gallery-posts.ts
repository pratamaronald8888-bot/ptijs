export interface GalleryMediaItem {
  id: number;
  title: string;
  description?: string | null;
  file_url?: string | null;
  uploaded_by_name?: string | null;
  created_at?: string | null;
  category?: string | null;
  status: "draft" | "published" | "archived";
  post_key?: string | null;
  display_order?: number | null;
  post_order?: number | null;
  file_size?: number | null;
  mime_type?: string | null;
}

export interface GalleryPost {
  id: number;
  group_key: string;
  title: string;
  description?: string | null;
  category?: string | null;
  status: "draft" | "published" | "archived";
  uploaded_by_name?: string | null;
  created_at?: string | null;
  post_order?: number | null;
  images: GalleryMediaItem[];
  cover_image?: GalleryMediaItem;
}

const getSortValue = (item: GalleryMediaItem) =>
  typeof item.display_order === "number" ? item.display_order : Number.MAX_SAFE_INTEGER;

export const groupGalleryItemsByPost = (items: GalleryMediaItem[]): GalleryPost[] => {
  const grouped = new Map<string, GalleryPost>();

  for (const item of items) {
    const groupKey = item.post_key || `single-${item.id}`;
    const existing = grouped.get(groupKey);

    if (existing) {
      existing.images.push(item);
      continue;
    }

    grouped.set(groupKey, {
      id: item.id,
      group_key: groupKey,
      title: item.title,
      description: item.description,
      category: item.category,
      status: item.status,
      uploaded_by_name: item.uploaded_by_name,
      created_at: item.created_at,
      post_order: item.post_order,
      images: [item],
      cover_image: item,
    });
  }

  return Array.from(grouped.values())
    .map((post) => {
      const images = [...post.images].sort((a, b) => {
        const orderDiff = getSortValue(a) - getSortValue(b);
        if (orderDiff !== 0) {
          return orderDiff;
        }

        return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      });

      return {
        ...post,
        images,
        cover_image: images[0],
      };
    })
    .sort((a, b) => {
      const orderDiff = Number(b.post_order || 0) - Number(a.post_order || 0);
      if (orderDiff !== 0) {
        return orderDiff;
      }

      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
};
