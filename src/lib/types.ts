import type { PhotoCategory } from "./constants";

export type Visibility = "public" | "followers" | "private";
export type ModerationStatus = "approved" | "flagged" | "hidden";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  email?: string;
  bio: string;
  avatar_url: string;
  location: string;
  is_private: boolean;
  created_at: string;
  updated_at?: string;
  followers_count?: number;
  following_count?: number;
  photographs_count?: number;
  interpretations_count?: number;
  is_following?: boolean;
}

export interface Photograph {
  id: string;
  user_id: string;
  title: string;
  description: string;
  image_url: string;
  aspect_ratio: string;
  category: PhotoCategory;
  location: string;
  date_captured: string | null;
  capture_prompt: string;
  personal_meaning: string;
  meaning_revealed: boolean;
  visibility: Visibility;
  is_featured: boolean;
  moderation_status: ModerationStatus;
  likes_count: number;
  interpretations_count: number;
  saves_count: number;
  created_at: string;
  updated_at: string;
  author?: Profile;
  viewer_has_liked?: boolean;
  viewer_has_saved?: boolean;
  viewer_saved_collection_ids?: string[];
  viewer_has_interpreted?: boolean;
}

export interface Interpretation {
  id: string;
  photograph_id: string;
  user_id: string;
  content: string;
  emotion: string;
  moderation_status: ModerationStatus;
  created_at: string;
  updated_at: string;
  author?: Profile;
  photograph?: {
    id: string;
    title: string;
    image_url: string;
    category: PhotoCategory;
    author_username?: string;
  };
  comments?: CommentItem[];
}

export interface CommentItem {
  id: string;
  photograph_id: string;
  interpretation_id: string | null;
  user_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface Collection {
  id: string;
  user_id: string;
  name: string;
  description: string;
  is_private: boolean;
  created_at: string;
  items_count?: number;
  photographs?: Photograph[];
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: "interpretation" | "like" | "comment" | "follow" | "save" | "meaning_revealed";
  photograph_id: string | null;
  interpretation_id: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  actor?: Profile;
  photograph?: {
    id: string;
    title: string;
    image_url: string;
  } | null;
}

export interface AuthSession {
  user: Profile | null;
  mode: "supabase" | "local";
}
