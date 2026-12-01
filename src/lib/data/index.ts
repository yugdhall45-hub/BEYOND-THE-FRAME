import { isPostgresConfigured, isRemoteBackendConfigured, isSupabaseConfigured } from "@/lib/env";
import * as local from "./local-store";
import * as pg from "./pg-store";
import * as remote from "./remote-store";
import * as supa from "./supabase-store";
import type { PhotoCategory } from "@/lib/constants";
import type { Visibility } from "@/lib/types";

export const getBackendMode = (): "supabase" | "postgres" | "remote" | "local" => {
  if (isSupabaseConfigured()) return "supabase";
  if (isPostgresConfigured()) return "postgres";
  if (isRemoteBackendConfigured()) return "remote";
  return "local";
};

export const getCurrentUser = () => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetCurrentUser();
  if (mode === "postgres") return pg.pgGetCurrentUser();
  if (mode === "remote") return remote.remoteGetCurrentUser();
  return local.localGetCurrentUser();
};

export const registerUser = (input: {
  email: string;
  password: string;
  username: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
}) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaRegisterUser(input);
  if (mode === "postgres") return pg.pgRegisterUser(input);
  return local.localRegisterUser(input);
};

export const loginUser = (input: { email: string; password: string }) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaLoginUser(input);
  if (mode === "postgres") return pg.pgLoginUser(input);
  return local.localLoginUser(input);
};

export const logoutUser = () => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaLogoutUser();
  if (mode === "postgres") return pg.pgLogoutUser();
  return local.localLogoutUser();
};

export const requestPasswordReset = (email: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaRequestPasswordReset(email);
  if (mode === "postgres") return pg.pgRequestPasswordReset(email);
  return local.localRequestPasswordReset(email);
};

export const confirmPasswordReset = (input: { token: string; newPassword: string }) => {
  if (getBackendMode() === "postgres") return pg.pgConfirmPasswordReset(input);
  return local.localConfirmPasswordReset(input);
};

export const getProfileByUsername = (username: string, viewerId?: string | null) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetProfileByUsername(username, viewerId);
  if (mode === "postgres") return pg.pgGetProfileByUsername(username, viewerId);
  return local.localGetProfileByUsername(username, viewerId);
};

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
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaUpdateProfile(userId, updates);
  if (mode === "postgres") return pg.pgUpdateProfile(userId, updates);
  return local.localUpdateProfile(userId, updates);
};

export const listPhotographs = (opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  viewerId?: string | null;
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaListPhotographs(opts);
  if (mode === "postgres") return pg.pgListPhotographs(opts);
  if (mode === "remote") return remote.remoteListPhotographs(opts);
  return local.localListPhotographs(opts);
};

export const getPhotographById = (id: string, viewerId?: string | null) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetPhotographById(id, viewerId);
  if (mode === "postgres") return pg.pgGetPhotographById(id, viewerId);
  if (mode === "remote") return remote.remoteGetPhotographById(id).then((r) => r.photograph);
  return local.localGetPhotographById(id, viewerId);
};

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
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaCreatePhotograph(userId, input);
  if (mode === "postgres") return pg.pgCreatePhotograph(userId, input);
  return local.localCreatePhotograph(userId, input);
};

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
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaUpdatePhotograph(userId, photoId, updates);
  if (mode === "postgres") return pg.pgUpdatePhotograph(userId, photoId, updates);
  return local.localUpdatePhotograph(userId, photoId, updates);
};

export const deletePhotograph = (userId: string, photoId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaDeletePhotograph(userId, photoId);
  if (mode === "postgres") return pg.pgDeletePhotograph(userId, photoId);
  return local.localDeletePhotograph(userId, photoId);
};

export const listInterpretationsForPhoto = (photoId: string, viewerId?: string | null) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaListInterpretationsForPhoto(photoId);
  if (mode === "postgres") return pg.pgListInterpretationsForPhoto(photoId, viewerId);
  if (mode === "remote") return remote.remoteGetPhotographById(photoId).then((r) => r.interpretations);
  return local.localListInterpretationsForPhoto(photoId, viewerId);
};

export const listInterpretationsByUser = (userId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaListInterpretationsByUser(userId);
  if (mode === "postgres") return pg.pgListInterpretationsByUser(userId);
  return local.localListInterpretationsByUser(userId);
};

export const createInterpretation = (
  userId: string,
  input: { photograph_id: string; content: string; emotion: string }
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaCreateInterpretation(userId, input);
  if (mode === "postgres") return pg.pgCreateInterpretation(userId, input);
  return local.localCreateInterpretation(userId, input);
};

export const deleteInterpretation = (userId: string, interpretationId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaDeleteInterpretation(userId, interpretationId);
  if (mode === "postgres") return pg.pgDeleteInterpretation(userId, interpretationId);
  return local.localDeleteInterpretation(userId, interpretationId);
};

export const createComment = (
  userId: string,
  input: { photograph_id: string; interpretation_id?: string | null; content: string }
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaCreateComment(userId, input);
  if (mode === "postgres") return pg.pgCreateComment(userId, input);
  return local.localCreateComment(userId, input);
};

export const toggleLike = (userId: string, photographId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaToggleLike(userId, photographId);
  if (mode === "postgres") return pg.pgToggleLike(userId, photographId);
  return local.localToggleLike(userId, photographId);
};

export const toggleFollow = (followerId: string, followingId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaToggleFollow(followerId, followingId);
  if (mode === "postgres") return pg.pgToggleFollow(followerId, followingId);
  return local.localToggleFollow(followerId, followingId);
};

export const getUserCollections = (userId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetUserCollections(userId);
  if (mode === "postgres") return pg.pgGetUserCollections(userId);
  return local.localGetUserCollections(userId);
};

export const createCollection = (
  userId: string,
  input: { name: string; description?: string; is_private?: boolean }
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaCreateCollection(userId, input);
  if (mode === "postgres") return pg.pgCreateCollection(userId, input);
  return local.localCreateCollection(userId, input);
};

export const toggleSavePhotograph = (
  userId: string,
  photographId: string,
  collectionId?: string
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaToggleSavePhotograph(userId, photographId, collectionId);
  if (mode === "postgres") return pg.pgToggleSavePhotograph(userId, photographId, collectionId);
  return local.localToggleSavePhotograph(userId, photographId, collectionId);
};

export const getSavedPhotographs = (userId: string, viewerId?: string | null) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetSavedPhotographs(userId);
  if (mode === "postgres") return pg.pgGetSavedPhotographs(userId, viewerId);
  return local.localGetSavedPhotographs(userId, viewerId);
};

export const getFollowLists = (profileId: string, viewerId?: string | null) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetFollowLists(profileId);
  if (mode === "postgres") return pg.pgGetFollowLists(profileId, viewerId);
  return local.localGetFollowLists(profileId, viewerId);
};

export const getNotifications = (userId: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaGetNotifications(userId);
  if (mode === "postgres") return pg.pgGetNotifications(userId);
  return local.localGetNotifications(userId);
};

export const markNotificationsRead = (userId: string, notificationId?: string) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaMarkNotificationsRead(userId, notificationId);
  if (mode === "postgres") return pg.pgMarkNotificationsRead(userId, notificationId);
  return local.localMarkNotificationsRead(userId, notificationId);
};

export const createReport = (
  reporterId: string,
  input: {
    target_type: "photograph" | "interpretation" | "comment" | "profile";
    target_id: string;
    reason: string;
    details?: string;
  }
) => {
  const mode = getBackendMode();
  if (mode === "supabase") return supa.supaCreateReport(reporterId, input);
  if (mode === "postgres") return pg.pgCreateReport(reporterId, input);
  return local.localCreateReport(reporterId, input);
};
