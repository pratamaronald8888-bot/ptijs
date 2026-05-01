import { buildApiUrl } from "./api";

const parseApiResponse = async <T>(response: Response): Promise<T> => {
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof payload?.message === "string"
        ? payload.message
        : `Request gagal dengan status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
};

const fetchJson = async <T>(path: string): Promise<T> => {
  const response = await fetch(buildApiUrl(path), {
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  return parseApiResponse<T>(response);
};

export type DhammapadaStoryStatus =
  | "success"
  | "failed"
  | "resolved_by_fallback"
  | "redirected"
  | "skipped_no_story_url";

export interface DhammapadaChapterSummary {
  id: number;
  chapter_number: number;
  chapter_slug: string;
  chapter_title: string;
  chapter_url: string;
  total_verses: number;
  total_story_success: number;
  total_story_failed: number;
}

export interface DhammapadaVerse {
  id: number;
  chapter_number: number;
  chapter_title: string;
  chapter_slug: string;
  chapter_url: string;
  verse_number: number;
  canonical_verse_number: number | null;
  verse_label: string | null;
  verse_text: string;
  story_title: string | null;
  story_slug: string | null;
  story_url: string | null;
  story_text: string | null;
  story_status: DhammapadaStoryStatus;
  story_error_message: string | null;
  story_source_url: string | null;
  story_source_name: string | null;
  story_fetch_method: string | null;
  story_last_checked_at: string | null;
  source_name: string | null;
  source_url: string | null;
  story_has_fallback_link: boolean;
  story_fallback_url: string | null;
}

export interface DhammapadaBookmarkItem {
  id: number;
  created_at: string;
  verse_id: number;
  chapter_number: number;
  chapter_title: string;
  chapter_slug: string;
  verse_number: number;
  canonical_verse_number: number | null;
  verse_label: string | null;
  verse_text: string;
  story_title: string | null;
  story_status: DhammapadaStoryStatus;
  story_has_fallback_link: boolean;
  story_fallback_url: string | null;
}

export interface DhammapadaSearchItem {
  verse_id: number;
  chapter_number: number;
  chapter_title: string;
  verse_number: number;
  canonical_verse_number: number | null;
  verse_label: string | null;
  verse_text: string;
  verse_preview: string;
  story_title: string | null;
  score?: number;
}

export interface DhammapadaDailyPayload {
  source: "scheduled_post" | "rotation_fallback";
  daily: {
    post_id?: number;
    title: string;
    caption: string | null;
    status: string;
    scheduled_for: string | null;
    published_at: string | null;
    verse: DhammapadaVerse;
  };
}

export interface DhammapadaComment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  updated_at?: string | null;
  status: "active" | "hidden" | "deleted";
  author_name: string;
  author_role: string | null;
}

export interface DhammapadaReflection {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  is_public: boolean;
  is_anonymous: boolean;
  created_at: string;
  updated_at?: string | null;
  status: "active" | "hidden" | "deleted";
  author_name: string | null;
  author_role: string | null;
}

export interface DhammapadaMyReflectionItem {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  is_public: boolean;
  is_anonymous: boolean;
  status: "active" | "hidden" | "deleted";
  created_at: string;
  updated_at?: string | null;
  moderated_at?: string | null;
  post_title: string;
  chapter_number: number;
  chapter_title: string;
  chapter_slug?: string | null;
  verse_number: number;
  canonical_verse_number: number | null;
  verse_label: string | null;
}

export interface DhammapadaBadge {
  id?: number;
  code: string;
  name: string;
  description: string;
  icon?: string | null;
  category: string;
  awarded_at: string;
  context_value?: string | null;
}

export interface DhammapadaUserStats {
  current_reading_streak: number;
  longest_reading_streak: number;
  current_reflection_streak: number;
  longest_reflection_streak: number;
  total_comments: number;
  total_reflections: number;
  total_active_days: number;
  last_read_at: string | null;
  last_comment_at: string | null;
  last_reflection_at: string | null;
  last_activity_at: string | null;
  recent_badges: DhammapadaBadge[];
  all_badges: DhammapadaBadge[];
}

type ChaptersResponse = {
  success: boolean;
  data: {
    total_chapters: number;
    chapters: DhammapadaChapterSummary[];
  };
};

type ChapterVersesResponse = {
  success: boolean;
  data: {
    chapter: Pick<DhammapadaChapterSummary, "chapter_number" | "chapter_title" | "chapter_slug" | "chapter_url">;
    total_verses: number;
    verses: DhammapadaVerse[];
  };
};

type VerseDetailResponse = {
  success: boolean;
  data: {
    verse: DhammapadaVerse;
  };
};

type DailyResponse = {
  success: boolean;
  data: DhammapadaDailyPayload;
};

type CommentsResponse = {
  success: boolean;
  data: {
    total: number;
    items: DhammapadaComment[];
  };
};

type CommentCreateResponse = {
  success: boolean;
  message?: string;
  data: {
    comment: DhammapadaComment;
  };
};

type ReflectionsResponse = {
  success: boolean;
  data: {
    total: number;
    items: DhammapadaReflection[];
  };
};

type MyReflectionsResponse = {
  success: boolean;
  data: {
    total: number;
    items: DhammapadaMyReflectionItem[];
  };
};

type ReflectionCreateResponse = {
  success: boolean;
  message?: string;
  data: {
    reflection: DhammapadaReflection;
  };
};

type StatsResponse = {
  success: boolean;
  data: DhammapadaUserStats;
};

type BookmarkListResponse = {
  success: boolean;
  data: {
    total: number;
    items: DhammapadaBookmarkItem[];
  };
};

type BookmarkMutationResponse = {
  success: boolean;
  message?: string;
  data: {
    is_bookmarked: boolean;
    verse_id?: number;
    bookmark: DhammapadaBookmarkItem | null;
  };
};

type TrackReadResponse = {
  success: boolean;
  message?: string;
  data: {
    stats: DhammapadaUserStats;
    newly_awarded_badges: DhammapadaBadge[];
  };
};

type BookmarkStateResponse = {
  success: boolean;
  data: {
    is_bookmarked: boolean;
    bookmark: DhammapadaBookmarkItem | null;
  };
};

type SearchResponse = {
  success: boolean;
  data: {
    query: string;
    chapter_filter: number | null;
    expanded_terms: string[];
    suggested_topics: string[];
    total: number;
    limit: number;
    items: DhammapadaSearchItem[];
  };
};

export const getChapters = async () => {
  const payload = await fetchJson<ChaptersResponse>("/api/dhammapada/chapters");
  return payload.data;
};

export const getDailyDhammapada = async () => {
  const payload = await fetchJson<DailyResponse>("/api/dhammapada/daily");
  return payload.data;
};

export const getChapterVerses = async (chapterNumber: number | string) => {
  const payload = await fetchJson<ChapterVersesResponse>(`/api/dhammapada/chapters/${chapterNumber}/verses`);
  return payload.data;
};

export const getVerseDetail = async (verseNumber: number | string) => {
  const payload = await fetchJson<VerseDetailResponse>(`/api/dhammapada/verses/${verseNumber}`);
  return payload.data;
};

export const searchDhammapada = async (params: {
  q: string;
  chapter?: number | string | null;
  limit?: number | string | null;
}) => {
  const searchParams = new URLSearchParams();
  searchParams.set("q", params.q.trim());

  if (params.chapter) {
    searchParams.set("chapter", String(params.chapter));
  }

  if (params.limit) {
    searchParams.set("limit", String(params.limit));
  }

  const payload = await fetchJson<SearchResponse>(`/api/dhammapada/search?${searchParams.toString()}`);
  return payload.data;
};

export const getDhammapadaComments = async (postId: number | string) => {
  const payload = await fetchJson<CommentsResponse>(`/api/dhammapada/posts/${postId}/comments`);
  return payload.data;
};

export const createDhammapadaComment = async (
  postId: number | string,
  payload: { content: string }
) => {
  const response = await fetch(buildApiUrl(`/api/dhammapada/posts/${postId}/comments`), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse<CommentCreateResponse>(response);
  return parsed.data.comment;
};

export const getPublicDhammapadaReflections = async (postId: number | string) => {
  const payload = await fetchJson<ReflectionsResponse>(`/api/dhammapada/posts/${postId}/reflections`);
  return payload.data;
};

export const getMyDhammapadaReflections = async (postId: number | string) => {
  const payload = await fetchJson<ReflectionsResponse>(`/api/dhammapada/posts/${postId}/reflections/me`);
  return payload.data;
};

export const createDhammapadaReflection = async (
  postId: number | string,
  payload: { content: string; is_public: boolean; is_anonymous: boolean }
) => {
  const response = await fetch(buildApiUrl(`/api/dhammapada/posts/${postId}/reflections`), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse<ReflectionCreateResponse>(response);
  return parsed.data.reflection;
};

export const getMyBookmarks = async () => {
  const payload = await fetchJson<BookmarkListResponse>("/api/dhammapada/my-bookmarks");
  return payload.data;
};

export const getBookmarkState = async (verseNumber: number | string) => {
  const payload = await fetchJson<BookmarkStateResponse>(`/api/dhammapada/verses/${verseNumber}/bookmark`);
  return payload.data;
};

export const createBookmark = async (verseNumber: number | string) => {
  const response = await fetch(buildApiUrl(`/api/dhammapada/verses/${verseNumber}/bookmark`), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  const parsed = await parseApiResponse<BookmarkMutationResponse>(response);
  return parsed.data;
};

export const deleteBookmark = async (verseNumber: number | string) => {
  const response = await fetch(buildApiUrl(`/api/dhammapada/verses/${verseNumber}/bookmark`), {
    method: "DELETE",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  const parsed = await parseApiResponse<BookmarkMutationResponse>(response);
  return parsed.data;
};

export const getMyReflectionJournal = async () => {
  const payload = await fetchJson<MyReflectionsResponse>("/api/dhammapada/my-reflections");
  return payload.data;
};

export const getMyDhammapadaStats = async () => {
  const payload = await fetchJson<StatsResponse>("/api/dhammapada/me/gamification");
  return payload.data;
};

export const trackDhammapadaRead = async (postId: number | string) => {
  const response = await fetch(buildApiUrl(`/api/dhammapada/posts/${postId}/read`), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  const parsed = await parseApiResponse<TrackReadResponse>(response);
  return parsed.data;
};
