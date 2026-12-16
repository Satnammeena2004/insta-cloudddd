export type Post = {
  id: string;
  imageUrl: string | null;
  thumbUrl: string | null;
  caption: string;
  hashtags: string[];
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  createdAt: string;
  author: { id: string; username: string; avatarUrl: string | null };
};

export type Comment = { id: string; text: string; createdAt: string; username: string };

export type AppNotification = {
  id: string;
  type: "like" | "comment" | "follow";
  fromUsername: string;
  postId?: string;
  createdAt: string;
};
