import { Timestamp } from './firebase';

export type UserRole = 'admin' | 'user';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  xp: number;
  level: string;
  role: UserRole;
  createdAt: Timestamp;
}

export interface XPLog {
  id: string;
  uid: string;
  amount: number;
  reason: string;
  timestamp: Timestamp;
}

export interface Post {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhoto?: string;
  content: string;
  imageUrl?: string;
  createdAt: Timestamp;
  likesCount?: number;
  commentsCount?: number;
}

export interface Comment {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorPhoto?: string;
  content: string;
  createdAt: Timestamp;
}

export interface Question {
  id: string;
  text: string;
  options: string[];
  correctOptionIndex: number;
}

export interface Quiz {
  id: string;
  title: string;
  description?: string;
  questions: Question[];
  xpReward: number;
  createdAt: Timestamp;
  videoId?: string;
  videoThumbnail?: string;
}

export interface QuizAttempt {
  id: string;
  uid: string;
  quizId: string;
  score: number;
  xpEarned: number;
  timestamp: Timestamp;
}

export interface Notification {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  type: 'mention_post' | 'mention_comment' | 'like' | 'comment' | 'comment_thread';
  postId: string;
  read: boolean;
  createdAt: Timestamp;
}

export interface BlogPost {
  id: string;
  title: string;
  content: string;
  authorName: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  tags: string[];
  createdAt: Timestamp;
}

export const LEVELS = [
  { name: 'Recruta', minXP: 0, color: 'text-gray-400', bg: 'bg-gray-400/10' },
  { name: 'Hardcore', minXP: 300, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  { name: 'Lenda', minXP: 700, color: 'text-purple-400', bg: 'bg-purple-400/10' },
  { name: 'Elite', minXP: 1500, color: 'text-yellow-400', bg: 'bg-yellow-400/10' },
];

export function getLevel(xp: number, role?: string) {
  if (role === 'admin') {
    return { name: 'Admin', minXP: 0, color: 'text-lime-500', bg: 'bg-lime-500/10' };
  }
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].minXP) {
      return LEVELS[i];
    }
  }
  return LEVELS[0];
}
