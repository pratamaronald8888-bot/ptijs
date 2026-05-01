import { buildApiUrl } from "./api";

const POST_STORAGE_PREFIX = "ptijs:dhammapada-admin-post:";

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

const fetchJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(buildApiUrl(path), {
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  return parseApiResponse<T>(response);
};

export type AdminDhammapadaPostStatus = "draft" | "scheduled" | "published" | "archived";

export interface AdminDhammapadaLibraryItem {
  id: number;
  chapter_number: number;
  chapter_title: string;
  verse_number: number;
  verse_label: string | null;
  verse_text: string;
  story_title: string | null;
  story_status: "success" | "failed" | "resolved_by_fallback" | "redirected" | "skipped_no_story_url";
  story_url: string | null;
  story_source_url: string | null;
  story_has_fallback_link: boolean;
}

export interface AdminDhammapadaPost {
  id: number;
  verse_id: number;
  title_override: string | null;
  caption: string | null;
  status: AdminDhammapadaPostStatus;
  scheduled_for: string | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  chapter_number: number;
  chapter_title: string;
  chapter_slug?: string | null;
  chapter_url?: string | null;
  verse_number: number;
  canonical_verse_number?: number | null;
  verse_label: string | null;
  verse_text: string;
  story_title: string | null;
  story_status: AdminDhammapadaLibraryItem["story_status"];
  story_url: string | null;
  story_fallback_url?: string | null;
  story_source_url: string | null;
  story_source_name?: string | null;
  story_has_fallback_link: boolean;
}

export interface AdminModerationComment {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  status: "active" | "hidden" | "deleted";
  created_at: string;
  updated_at: string | null;
  moderated_at: string | null;
  author_name: string;
  author_role: string | null;
  chapter_number: number;
  chapter_title: string;
  verse_number: number;
  verse_label: string | null;
  post_title: string;
}

export interface AdminModerationReflection {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  is_public: boolean;
  is_anonymous: boolean;
  status: "active" | "hidden" | "deleted";
  created_at: string;
  updated_at: string | null;
  moderated_at: string | null;
  author_name: string;
  author_role: string | null;
  chapter_number: number;
  chapter_title: string;
  verse_number: number;
  verse_label: string | null;
  post_title: string;
}

type AdminLibraryResponse = {
  success: boolean;
  data: {
    total: number;
    items: AdminDhammapadaLibraryItem[];
  };
};

type AdminPostResponse = {
  success: boolean;
  message?: string;
  data: {
    post: AdminDhammapadaPost;
  };
};

type AdminModerationCommentsResponse = {
  success: boolean;
  data: {
    total: number;
    items: AdminModerationComment[];
  };
};

type AdminModerationReflectionsResponse = {
  success: boolean;
  data: {
    total: number;
    items: AdminModerationReflection[];
  };
};

export const getAdminDhammapadaLibrary = async (params?: {
  chapter_number?: number | string;
  story_status?: string;
  q?: string;
}) => {
  const searchParams = new URLSearchParams();

  if (params?.chapter_number) {
    searchParams.set("chapter_number", String(params.chapter_number));
  }

  if (params?.story_status) {
    searchParams.set("story_status", params.story_status);
  }

  if (params?.q) {
    searchParams.set("q", params.q);
  }

  const suffix = searchParams.toString();
  const payload = await fetchJson<AdminLibraryResponse>(
    `/api/admin/dhammapada/library${suffix ? `?${suffix}` : ""}`,
    { method: "GET" }
  );
  return payload.data;
};

export const createAdminDhammapadaPost = async (payload: {
  verse_id: number;
  title_override?: string | null;
  caption?: string | null;
  status?: AdminDhammapadaPostStatus;
  scheduled_for?: string | null;
  published_at?: string | null;
}) => {
  const response = await fetchJson<AdminPostResponse>("/api/admin/dhammapada/posts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  persistAdminDhammapadaPost(response.data.post);
  return response.data.post;
};

export const getDhammapadaAdminPostById = async (postId: number | string) => {
  const response = await fetchJson<AdminPostResponse>(`/api/admin/dhammapada/posts/${postId}`, {
    method: "GET",
  });
  persistAdminDhammapadaPost(response.data.post);
  return response.data.post;
};

export const updateAdminDhammapadaPost = async (
  postId: number | string,
  payload: {
    verse_id?: number;
    title_override?: string | null;
    caption?: string | null;
    status?: AdminDhammapadaPostStatus;
    scheduled_for?: string | null;
    published_at?: string | null;
  }
) => {
  const response = await fetchJson<AdminPostResponse>(`/api/admin/dhammapada/posts/${postId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  persistAdminDhammapadaPost(response.data.post);
  return response.data.post;
};

export const scheduleAdminDhammapadaPost = async (payload: {
  post_id: number;
  scheduled_for: string;
}) => {
  const response = await fetchJson<AdminPostResponse>("/api/admin/dhammapada/schedule", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  persistAdminDhammapadaPost(response.data.post);
  return response.data.post;
};

export const getAdminDhammapadaComments = async (params?: {
  post_id?: number | string;
  status?: string;
}) => {
  const searchParams = new URLSearchParams();

  if (params?.post_id) {
    searchParams.set("post_id", String(params.post_id));
  }

  if (params?.status) {
    searchParams.set("status", params.status);
  }

  const suffix = searchParams.toString();
  const response = await fetchJson<AdminModerationCommentsResponse>(
    `/api/admin/dhammapada/comments${suffix ? `?${suffix}` : ""}`,
    { method: "GET" }
  );

  return response.data;
};

export const getAdminDhammapadaReflections = async (params?: {
  post_id?: number | string;
  status?: string;
}) => {
  const searchParams = new URLSearchParams();

  if (params?.post_id) {
    searchParams.set("post_id", String(params.post_id));
  }

  if (params?.status) {
    searchParams.set("status", params.status);
  }

  const suffix = searchParams.toString();
  const response = await fetchJson<AdminModerationReflectionsResponse>(
    `/api/admin/dhammapada/reflections${suffix ? `?${suffix}` : ""}`,
    { method: "GET" }
  );

  return response.data;
};

export const moderateAdminDhammapadaComment = async (
  commentId: number | string,
  status: "active" | "hidden" | "deleted"
) => {
  return fetchJson(`/api/admin/dhammapada/comments/${commentId}/moderation`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
};

export const moderateAdminDhammapadaReflection = async (
  reflectionId: number | string,
  status: "active" | "hidden" | "deleted"
) => {
  return fetchJson(`/api/admin/dhammapada/reflections/${reflectionId}/moderation`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
};

export const persistAdminDhammapadaPost = (post: AdminDhammapadaPost) => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(`${POST_STORAGE_PREFIX}${post.id}`, JSON.stringify(post));
  } catch {
    // Ignore storage failures and keep admin flow functional.
  }
};

export const getPersistedAdminDhammapadaPost = (postId: number | string) => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawValue = window.sessionStorage.getItem(`${POST_STORAGE_PREFIX}${postId}`);
    return rawValue ? (JSON.parse(rawValue) as AdminDhammapadaPost) : null;
  } catch {
    return null;
  }
};
