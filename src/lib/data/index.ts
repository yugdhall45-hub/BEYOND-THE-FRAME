import { isSupabaseConfigured } from "@/lib/env";
import * as local from "./local-store";
import * as supa from "./supabase-store";
import type { PhotoCategory } from "@/lib/constants";
import type { Visibility } from "@/lib/types";

export const getBackendMode = (): "supabase" | "local" =>
  isSupabaseConfigured() ? "supabase" : "local";

export const getCurrentUser = () =>
  isSupabaseConfigured() ? supa.supaGetCurrentUser() : local.localGetCurrentUser();

export const registerUser = (input: {
  email: string;
  password: string;
  username: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
}) => (isSupabaseConfigured() ? supa.supaRegisterUser(input) : local.localRegisterUser(input));

export const loginUser = (input: { email: string; password: string }) =>
  isSupabaseConfigured() ? supa.supaLoginUser(input) : local.localLoginUser(input);

export const logoutUser = () =>
  isSupabaseConfigured() ? supa.supaLogoutUser() : local.localLogoutUser();

export const requestPasswordReset = (email: string) =>
  isSupabaseConfigured()
    ? supa.supaRequestPasswordReset(email)
    : local.localRequestPasswordReset(email);

export const confirmPasswordReset = (input: { token: string; newPassword: string }) =>
  local.localConfirmPasswordReset(input);

export const getProfileByUsername = (username: string, viewerId?: string | null) =>
  isSupabaseConfigured()
    ? supa.supaGetProfileByUsername(username, viewerId)
    : local.localGetProfileByUsername(username, viewerId);

export const updateProfile = (
  userId: string,
  updates: {
    display_name?: string;
    username?: string;
    bio?: string;
    location?: string;
    avatar_url?: string;
    is_private?: boolean;
  }
) =>
  isSupabaseConfigured()
    ? supa.supaUpdateProfile(userId, updates)
    : local.localUpdateProfile(userId, updates);

export const listPhotographs = (opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  viewerId?: string | null;
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}) =>
  isSupabaseConfigured() ? supa.supaListPhotographs(opts) : local.localListPhotographs(opts);

export const getPhotographById = (id: string, viewerId?: string | null) =>
  isSupabaseConfigured()
    ? supa.supaGetPhotographById(id, viewerId)
    : local.localGetPhotographById(id, viewerId);

export const createPhotograph = (
  userId: string,
  input: {
    title: string;
    description: string;
    image_url: string;
    aspect_ratio?: string;
    category: PhotoCategory;
    location?: string;
    date_captured?: string | null;
    capture_prompt: string;
    personal_meaning?: string;
    visibility?: Visibility;
  }
) =>
  isSupabaseConfigured()
    ? supa.supaCreatePhotograph(userId, input)
    : local.localCreatePhotograph(userId, input);

export const updatePhotograph = (
  userId: string,
  photoId: string,
  updates: {
    title?: string;
    description?: string;
    category?: PhotoCategory;
    location?: string;
    date_captured?: string | null;
    capture_prompt?: string;
    personal_meaning?: string;
    meaning_revealed?: boolean;
    visibility?: Visibility;
  }
) =>
  isSupabaseConfigured()
    ? supa.supaUpdatePhotograph(userId, photoId, updates)
    : local.localUpdatePhotograph(userId, photoId, updates);

export const deletePhotograph = (userId: string, photoId: string) =>
  isSupabaseConfigured()
    ? supa.supaDeletePhotograph(userId, photoId)
    : local.localDeletePhotograph(userId, photoId);

export const listInterpretationsForPhoto = (photoId: string, viewerId?: string | null) =>
  isSupabaseConfigured()
    ? supa.supaListInterpretationsForPhoto(photoId)
    : local.localListInterpretationsForPhoto(photoId, viewerId);

export const listInterpretationsByUser = (userId: string) =>
  isSupabaseConfigured()
    ? supa.supaListInterpretationsByUser(userId)
    : local.localListInterpretationsByUser(userId);

export const createInterpretation = (
  userId: string,
  input: { photograph_id: string; content: string; emotion: string }
) =>
  isSupabaseConfigured()
    ? supa.supaCreateInterpretation(userId, input)
    : local.localCreateInterpretation(userId, input);

export const deleteInterpretation = (userId: string, interpretationId: string) =>
  isSupabaseConfigured()
    ? supa.supaDeleteInterpretation(userId, interpretationId)
    : local.localDeleteInterpretation(userId, interpretationId);

export const createComment = (
  userId: string,
  input: { photograph_id: string; interpretation_id?: string | null; content: string }
) =>
  isSupabaseConfigured()
    ? supa.supaCreateComment(userId, input)
    : local.localCreateComment(userId, input);

export const toggleLike = (userId: string, photographId: string) =>
  isSupabaseConfigured()
    ? supa.supaToggleLike(userId, photographId)
    : local.localToggleLike(userId, photographId);

export const toggleFollow = (followerId: string, followingId: string) =>
  isSupabaseConfigured()
    ? supa.supaToggleFollow(followerId, followingId)
    : local.localToggleFollow(followerId, followingId);

export const getUserCollections = (userId: string) =>
  isSupabaseConfigured()
    ? supa.supaGetUserCollections(userId)
    : local.localGetUserCollections(userId);

export const createCollection = (
  userId: string,
  input: { name: string; description?: string; is_private?: boolean }
) =>
  isSupabaseConfigured()
    ? supa.supaCreateCollection(userId, input)
    : local.localCreateCollection(userId, input);

export const toggleSavePhotograph = (
  userId: string,
  photographId: string,
  collectionId?: string
) =>
  isSupabaseConfigured()
    ? supa.supaToggleSavePhotograph(userId, photographId, collectionId)
    : local.localToggleSavePhotograph(userId, photographId, collectionId);

export const getSavedPhotographs = (userId: string, viewerId?: string | null) =>
  isSupabaseConfigured()
    ? supa.supaGetSavedPhotographs(userId)
    : local.localGetSavedPhotographs(userId, viewerId);

export const getFollowLists = (profileId: string, viewerId?: string | null) =>
  isSupabaseConfigured()
    ? supa.supaGetFollowLists(profileId)
    : local.localGetFollowLists(profileId, viewerId);

export const getNotifications = (userId: string) =>
  isSupabaseConfigured() ? supa.supaGetNotifications(userId) : local.localGetNotifications(userId);

export const markNotificationsRead = (userId: string, notificationId?: string) =>
  isSupabaseConfigured()
    ? supa.supaMarkNotificationsRead(userId, notificationId)
    : local.localMarkNotificationsRead(userId, notificationId);

export const createReport = (
  reporterId: string,
  input: {
    target_type: "photograph" | "interpretation" | "comment" | "profile";
    target_id: string;
    reason: string;
    details?: string;
  }
) =>
  isSupabaseConfigured()
    ? supa.supaCreateReport(reporterId, input)
    : local.localCreateReport(reporterId, input);
