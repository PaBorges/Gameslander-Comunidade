import React, { useState, useEffect } from 'react';
import { MessageSquare, Heart, Send, Plus, Image as ImageIcon, MoreHorizontal, Trophy, Zap, Users, X, Loader2, Sparkles } from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType, serverTimestamp, Timestamp } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, addDoc, doc, updateDoc, increment, where, setDoc, deleteDoc, getDoc, getDocs, startAfter } from 'firebase/firestore';
import { Post, Comment, UserProfile } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { YouTubeFeed } from './YouTubeFeed';

import { motion, AnimatePresence } from 'motion/react';

interface FeedProps {
  userProfile: UserProfile | null;
}

const FloatingXP: React.FC<{ amount: number; onComplete: () => void }> = ({ amount, onComplete }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 0, scale: 0.5 }}
      animate={{ 
        opacity: [0, 1, 1, 0], 
        y: [0, -40, -60, -80],
        scale: [0.5, 1.2, 1.2, 1]
      }}
      transition={{ duration: 1.5, times: [0, 0.2, 0.8, 1] }}
      onAnimationComplete={onComplete}
      className="absolute pointer-events-none z-50 flex items-center gap-1 text-lime-400 font-black italic text-sm drop-shadow-[0_0_10px_rgba(163,230,53,0.6)]"
    >
      <Sparkles className="w-3 h-3 fill-current" />
      +{amount} XP
    </motion.div>
  );
};

const getHighResPhoto = (url: string | undefined) => {
  if (!url) return '';
  return url.replace(/=s\d+-c/, '=s512-c');
};

export const Feed: React.FC<FeedProps> = ({ userProfile }) => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [newPostsAvailable, setNewPostsAvailable] = useState(false);
  const [newPostContent, setNewPostContent] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [topUsersXP, setTopUsersXP] = useState<UserProfile[]>([]);
  const [topUsersInteraction, setTopUsersInteraction] = useState<any[]>([]);
  const [xpAnimations, setXpAnimations] = useState<{ id: number; amount: number }[]>([]);
  const nextAnimId = React.useRef(0);

  const triggerXpAnim = (amount: number) => {
    const id = nextAnimId.current++;
    setXpAnimations(prev => [...prev, { id, amount }]);
  };

  useEffect(() => {
    if (!auth.currentUser) return;

    // XP Ranking
    const xpQuery = query(
      collection(db, 'users'), 
      where('role', '!=', 'admin'),
      orderBy('role'), // Required for inequality filter
      orderBy('xp', 'desc'), 
      limit(5)
    );
    const unsubscribeXP = onSnapshot(xpQuery, (snapshot) => {
      setTopUsersXP(snapshot.docs.map(doc => doc.data() as UserProfile));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    // Interaction Ranking (Proxy using XP logs for posts/comments)
    const interactionQuery = query(
      collection(db, 'xp_logs'), 
      where('reason', 'in', ['Postagem no feed', 'Comentário em post']),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    const unsubscribeInteraction = onSnapshot(interactionQuery, async (snapshot) => {
      const counts: Record<string, { count: number, uid: string }> = {};
      snapshot.docs.forEach(doc => {
        const data = doc.data();
        if (!counts[data.uid]) counts[data.uid] = { count: 0, uid: data.uid };
        counts[data.uid].count++;
      });
      
      const sorted = Object.values(counts)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      
      setTopUsersInteraction(sorted);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'xp_logs');
    });

    return () => {
      unsubscribeXP();
      unsubscribeInteraction();
    };
  }, [auth.currentUser]);

  const fetchPosts = async (isInitial = false) => {
    if (isLoading || (!isInitial && !hasMore)) return;
    setIsLoading(true);
    
    try {
      let q = query(
        collection(db, 'posts'),
        orderBy('createdAt', 'desc'),
        limit(10)
      );

      if (!isInitial && lastVisible) {
        q = query(
          collection(db, 'posts'),
          orderBy('createdAt', 'desc'),
          startAfter(lastVisible),
          limit(10)
        );
      }

      const snapshot = await getDocs(q);
      const newPosts = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Post[];

      if (isInitial) {
        setPosts(newPosts);
        setNewPostsAvailable(false);
      } else {
        // Filter out duplicates just in case
        setPosts(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const uniqueNewPosts = newPosts.filter(p => !existingIds.has(p.id));
          return [...prev, ...uniqueNewPosts];
        });
      }

      setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
      setHasMore(snapshot.docs.length === 10);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!auth.currentUser) return;
    fetchPosts(true);
  }, [auth.currentUser]);

  // Listener for new posts
  useEffect(() => {
    if (!auth.currentUser || posts.length === 0) return;

    const q = query(
      collection(db, 'posts'),
      orderBy('createdAt', 'desc'),
      limit(1)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const latestPost = snapshot.docs[0];
        if (latestPost.id !== posts[0].id) {
          // Check if it's not our own post that we just added
          const data = latestPost.data();
          if (data.authorUid !== auth.currentUser?.uid) {
            setNewPostsAvailable(true);
          }
        }
      }
    });

    return () => unsubscribe();
  }, [auth.currentUser, posts[0]?.id]);

  const handleLoadMore = () => {
    fetchPosts(false);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) { // 800KB limit for base64 in Firestore
      alert('A imagem é muito grande. Escolha uma imagem menor que 800KB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || (!newPostContent.trim() && !selectedImage) || isPosting) return;

    setIsPosting(true);
    try {
      const postRef = await addDoc(collection(db, 'posts'), {
        authorUid: auth.currentUser.uid,
        authorName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
        authorPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
        content: newPostContent,
        imageUrl: selectedImage,
        createdAt: serverTimestamp(),
        likesCount: 0,
        commentsCount: 0
      });

      // Handle mentions
      const mentions = newPostContent.match(/@[\w\d]+/g);
      if (mentions) {
        for (const mention of mentions) {
          const username = mention.substring(1);
          const userQuery = query(collection(db, 'users'), where('displayName', '==', username), limit(1));
          const userSnapshot = await getDocs(userQuery);
          if (!userSnapshot.empty) {
            const recipient = userSnapshot.docs[0].data();
            if (recipient.uid !== auth.currentUser.uid) {
              await addDoc(collection(db, 'notifications'), {
                recipientUid: recipient.uid,
                senderUid: auth.currentUser.uid,
                senderName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
                senderPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
                type: 'mention_post',
                postId: postRef.id,
                read: false,
                createdAt: serverTimestamp()
              });
            }
          }
        }
      }

      setNewPostContent('');
      setSelectedImage(null);
      setIsPosting(false);
      
      // Add new post to local state immediately for better UX
      const newPost: Post = {
        id: postRef.id,
        authorUid: auth.currentUser.uid,
        authorName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
        authorPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
        content: newPostContent,
        imageUrl: selectedImage,
        createdAt: Timestamp.now(),
        likesCount: 0,
        commentsCount: 0
      };
      setPosts(prev => [newPost, ...prev]);
      
      // Reward XP for posting
      if (userProfile && userProfile.role !== 'admin') {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        await updateDoc(userRef, {
          xp: increment(20)
        });
        await addDoc(collection(db, 'xp_logs'), {
          uid: auth.currentUser.uid,
          amount: 20,
          reason: 'Postagem no feed',
          timestamp: serverTimestamp()
        });
        triggerXpAnim(20);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'posts');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20 px-4">
      {/* YouTube Trending Section */}
      <YouTubeFeed userProfile={userProfile} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-12">
          {/* Create Post */}
          {auth.currentUser && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl relative"
            >
              <AnimatePresence>
                {xpAnimations.map(anim => (
                  <div key={anim.id} className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                    <FloatingXP 
                      amount={anim.amount} 
                      onComplete={() => setXpAnimations(prev => prev.filter(a => a.id !== anim.id))} 
                    />
                  </div>
                ))}
              </AnimatePresence>
              <form onSubmit={handleCreatePost} className="space-y-4">
                <div className="flex gap-4">
                  <img 
                    src={userProfile?.photoURL || auth.currentUser.photoURL || ''} 
                    alt="Me" 
                    className="w-12 h-12 rounded-xl border-2 border-zinc-800"
                    referrerPolicy="no-referrer"
                  />
                  <textarea
                    value={newPostContent}
                    onChange={(e) => setNewPostContent(e.target.value)}
                    placeholder="O que está rolando no mundo gamer?"
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-white placeholder-zinc-500 focus:outline-none focus:border-lime-500 transition-colors resize-none h-24"
                  />
                </div>

                {selectedImage && (
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-zinc-800">
                    <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
                    <button 
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      className="absolute top-2 right-2 p-1 bg-black/50 hover:bg-black/80 text-white rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <div className="flex gap-2">
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={handleImageSelect}
                    />
                    <button 
                      type="button" 
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2 text-zinc-400 hover:text-lime-500 transition-colors"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={(!newPostContent.trim() && !selectedImage) || isPosting}
                    className="flex items-center gap-2 px-6 py-2 bg-lime-500 hover:bg-lime-600 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-xl transition-all shadow-lg shadow-lime-500/20"
                  >
                    {isPosting ? 'Postando...' : 'POSTAR'}
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* Feed Posts */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                <MessageSquare className="w-6 h-6 text-lime-500" />
                MINHAS POSTAGENS
              </h3>
              
              {newPostsAvailable && (
                <motion.button
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => fetchPosts(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-lime-500 text-black text-xs font-black rounded-full shadow-lg hover:bg-lime-400 transition-all animate-bounce"
                >
                  <Sparkles className="w-3 h-3 fill-current" />
                  NOVAS POSTAGENS DISPONÍVEIS
                </motion.button>
              )}
            </div>

            <div className="space-y-6">
              <AnimatePresence mode="popLayout">
                {posts.map((post, index) => (
                  <motion.div
                    key={post.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <PostCard post={post} userProfile={userProfile} />
                  </motion.div>
                ))}
              </AnimatePresence>

              {hasMore && posts.length > 0 && (
                <div className="flex justify-center pt-4">
                  <button
                    onClick={handleLoadMore}
                    disabled={isLoading}
                    className="flex items-center gap-2 px-8 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white font-bold rounded-xl border border-zinc-800 transition-all group"
                  >
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-lime-500" />
                    ) : (
                      <>
                        <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform" />
                        CARREGAR MAIS POSTAGENS
                      </>
                    )}
                  </button>
                </div>
              )}

              {posts.length === 0 && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-12 bg-zinc-900/50 border border-dashed border-zinc-800 rounded-2xl"
                >
                  <p className="text-zinc-500 font-medium">Você ainda não fez nenhuma postagem.</p>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Rankings */}
        <div className="hidden lg:block space-y-8">
          {/* XP Ranking */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2 mb-6">
              <Trophy className="w-5 h-5 text-lime-500" />
              RANKING XP
            </h3>
            <div className="space-y-4">
              {topUsersXP.map((user, idx) => (
                <div key={user.uid} className="flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black ${
                      idx === 0 ? 'bg-lime-500 text-black' : 'bg-zinc-800 text-zinc-400'
                    }`}>
                      {idx + 1}
                    </div>
                    <img src={user.photoURL} alt="" className="w-8 h-8 rounded-lg border border-zinc-800" />
                    <span className="text-sm font-bold text-zinc-300 group-hover:text-white transition-colors truncate max-w-[100px]">
                      {user.displayName}
                    </span>
                  </div>
                  <span className="text-xs font-black text-lime-500">{user.xp} XP</span>
                </div>
              ))}
            </div>
          </div>

          {/* Interaction Ranking */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2 mb-6">
              <Zap className="w-5 h-5 text-lime-500" />
              MAIS ATIVOS
            </h3>
            <div className="space-y-4">
              {topUsersInteraction.length > 0 ? topUsersInteraction.map((item, idx) => (
                <div key={item.uid} className="flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-lg bg-zinc-800 flex items-center justify-center text-[10px] font-black text-zinc-400">
                      {idx + 1}
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center">
                      <Users className="w-4 h-4 text-zinc-600" />
                    </div>
                    <span className="text-sm font-bold text-zinc-300 truncate max-w-[100px]">
                      Membro #{item.uid.slice(0, 4)}
                    </span>
                  </div>
                  <span className="text-xs font-black text-blue-500">{item.count} Ações</span>
                </div>
              )) : (
                <p className="text-xs text-zinc-500 text-center py-4">Calculando interações...</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const PostCard: React.FC<{ post: Post; userProfile: UserProfile | null }> = ({ post, userProfile }) => {
  const [currentPost, setCurrentPost] = useState<Post>(post);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentLimit, setCommentLimit] = useState(5);
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [hasLiked, setHasLiked] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [xpAnimations, setXpAnimations] = useState<{ id: number; amount: number }[]>([]);
  const nextAnimId = React.useRef(0);

  const triggerXpAnim = (amount: number) => {
    const id = nextAnimId.current++;
    setXpAnimations(prev => [...prev, { id, amount }]);
  };

  const CHARACTER_LIMIT = 300;
  const isLongPost = currentPost.content.length > CHARACTER_LIMIT;
  const displayContent = isLongPost && !isExpanded 
    ? currentPost.content.slice(0, CHARACTER_LIMIT) 
    : currentPost.content;

  useEffect(() => {
    const postRef = doc(db, 'posts', post.id);
    const unsubscribe = onSnapshot(postRef, (doc) => {
      if (doc.exists()) {
        setCurrentPost({ id: doc.id, ...doc.data() } as Post);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `posts/${post.id}`);
    });
    return () => unsubscribe();
  }, [post.id]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const likeRef = doc(db, `posts/${post.id}/likes`, auth.currentUser.uid);
    const unsubscribe = onSnapshot(likeRef, (doc) => {
      setHasLiked(doc.exists());
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `posts/${post.id}/likes/${auth.currentUser?.uid}`);
    });
    return () => unsubscribe();
  }, [post.id]);

  useEffect(() => {
    if (!showComments) return;
    const q = query(collection(db, `posts/${post.id}/comments`), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const commentsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Comment[];
      setComments(commentsData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `posts/${post.id}/comments`);
    });
    return () => unsubscribe();
  }, [post.id, showComments]);

  const handleLike = async () => {
    if (!auth.currentUser || isLiking) return;
    setIsLiking(true);
    try {
      const likeRef = doc(db, `posts/${post.id}/likes`, auth.currentUser.uid);
      const postRef = doc(db, 'posts', post.id);
      
      if (hasLiked) {
        await deleteDoc(likeRef);
        await updateDoc(postRef, { likesCount: increment(-1) });
      } else {
        await setDoc(likeRef, { uid: auth.currentUser.uid, timestamp: serverTimestamp() });
        await updateDoc(postRef, { likesCount: increment(1) });

        // Notify post owner about the like
        if (currentPost.authorUid !== auth.currentUser.uid) {
          await addDoc(collection(db, 'notifications'), {
            recipientUid: currentPost.authorUid,
            senderUid: auth.currentUser.uid,
            senderName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
            senderPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
            type: 'like',
            postId: post.id,
            read: false,
            createdAt: serverTimestamp()
          });
        }

        // Reward XP for liking
        if (userProfile && userProfile.role !== 'admin') {
          const userRef = doc(db, 'users', auth.currentUser.uid);
          await updateDoc(userRef, {
            xp: increment(5)
          });
          await addDoc(collection(db, 'xp_logs'), {
            uid: auth.currentUser.uid,
            amount: 5,
            reason: 'Curtiu uma postagem',
            timestamp: serverTimestamp()
          });
          triggerXpAnim(5);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${post.id}/likes`);
    } finally {
      setIsLiking(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !newComment.trim()) return;

    try {
      const commentRef = await addDoc(collection(db, `posts/${post.id}/comments`), {
        postId: post.id,
        authorUid: auth.currentUser.uid,
        authorName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
        authorPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
        content: newComment,
        createdAt: serverTimestamp()
      });

      // Increment commentsCount on the post document
      const postRef = doc(db, 'posts', post.id);
      await updateDoc(postRef, {
        commentsCount: increment(1)
      });

      // Handle mentions in comments
      const mentions = newComment.match(/@[\w\d]+/g);
      if (mentions) {
        for (const mention of mentions) {
          const username = mention.substring(1);
          const userQuery = query(collection(db, 'users'), where('displayName', '==', username), limit(1));
          const userSnapshot = await getDocs(userQuery);
          if (!userSnapshot.empty) {
            const recipient = userSnapshot.docs[0].data();
            if (recipient.uid !== auth.currentUser.uid) {
              await addDoc(collection(db, 'notifications'), {
                recipientUid: recipient.uid,
                senderUid: auth.currentUser.uid,
                senderName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
                senderPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
                type: 'mention_comment',
                postId: post.id,
                read: false,
                createdAt: serverTimestamp()
              });
            }
          }
        }
      }

      // Also notify post owner about the comment
      if (currentPost.authorUid !== auth.currentUser.uid) {
        await addDoc(collection(db, 'notifications'), {
          recipientUid: currentPost.authorUid,
          senderUid: auth.currentUser.uid,
          senderName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
          senderPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
          type: 'comment',
          postId: post.id,
          read: false,
          createdAt: serverTimestamp()
        });
      }

      // Notify other commenters (comment_thread)
      const commentsSnapshot = await getDocs(collection(db, `posts/${post.id}/comments`));
      const otherCommenters = new Set<string>();
      commentsSnapshot.docs.forEach(doc => {
        const commentData = doc.data();
        if (commentData.authorUid !== auth.currentUser?.uid && commentData.authorUid !== currentPost.authorUid) {
          otherCommenters.add(commentData.authorUid);
        }
      });

      for (const recipientUid of otherCommenters) {
        await addDoc(collection(db, 'notifications'), {
          recipientUid,
          senderUid: auth.currentUser.uid,
          senderName: userProfile?.displayName || auth.currentUser.displayName || 'Anônimo',
          senderPhoto: userProfile?.photoURL || auth.currentUser.photoURL || '',
          type: 'comment_thread',
          postId: post.id,
          read: false,
          createdAt: serverTimestamp()
        });
      }

      setNewComment('');
      
      // Reward XP for commenting
      if (userProfile && userProfile.role !== 'admin') {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        await updateDoc(userRef, {
          xp: increment(10)
        });
        await addDoc(collection(db, 'xp_logs'), {
          uid: auth.currentUser.uid,
          amount: 10,
          reason: 'Comentou em uma postagem',
          timestamp: serverTimestamp()
        });
        triggerXpAnim(10);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `posts/${post.id}/comments`);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl relative">
      <AnimatePresence>
        {xpAnimations.map(anim => (
          <div key={anim.id} className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
            <FloatingXP 
              amount={anim.amount} 
              onComplete={() => setXpAnimations(prev => prev.filter(a => a.id !== anim.id))} 
            />
          </div>
        ))}
      </AnimatePresence>
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src={getHighResPhoto(currentPost.authorPhoto)} 
              alt={currentPost.authorName} 
              className="w-10 h-10 rounded-xl border border-zinc-800"
              referrerPolicy="no-referrer"
            />
            <div>
              <h4 className="text-sm font-bold text-white">{currentPost.authorName}</h4>
              <p className="text-xs text-zinc-500">
                {currentPost.createdAt ? formatDistanceToNow(currentPost.createdAt.toDate(), { addSuffix: true, locale: ptBR }) : 'Agora mesmo'}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-zinc-200 leading-relaxed whitespace-pre-wrap">
            {displayContent}
            {isLongPost && !isExpanded && '...'}
          </p>
          {isLongPost && (
            <button 
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-[10px] font-black text-lime-500 hover:text-lime-400 transition-colors uppercase tracking-widest"
            >
              {isExpanded ? 'Ver menos' : 'Ver mais'}
            </button>
          )}
        </div>

        {currentPost.imageUrl && (
          <>
            <div 
              className="rounded-xl overflow-y-auto max-h-[400px] border border-zinc-800 cursor-zoom-in group/img"
              onClick={() => setIsFullscreen(true)}
            >
              <img 
                src={currentPost.imageUrl} 
                alt="Post content" 
                className="w-full h-auto transition-transform duration-500 group-hover/img:scale-[1.01]" 
                referrerPolicy="no-referrer" 
              />
            </div>

            <AnimatePresence>
              {isFullscreen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 md:p-10 backdrop-blur-sm"
                  onClick={() => setIsFullscreen(false)}
                >
                  <motion.button
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="absolute top-6 right-6 p-3 bg-zinc-900/80 hover:bg-zinc-800 rounded-xl text-white transition-colors z-[110] border border-zinc-700"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFullscreen(false);
                    }}
                  >
                    <X className="w-6 h-6" />
                  </motion.button>
                  
                  <motion.img
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", damping: 25, stiffness: 300 }}
                    src={currentPost.imageUrl}
                    alt="Fullscreen content"
                    className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl border border-zinc-800"
                    referrerPolicy="no-referrer"
                    onClick={(e) => e.stopPropagation()}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        <div className="flex items-center gap-6 pt-4 border-t border-zinc-800">
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleLike}
            disabled={isLiking}
            className={`flex items-center gap-2 transition-colors ${hasLiked ? 'text-lime-500' : 'text-zinc-400 hover:text-lime-500'}`}
          >
            <Heart className={`w-5 h-5 ${hasLiked ? 'fill-current' : ''}`} />
            <span className="text-sm font-bold">{currentPost.likesCount || 0}</span>
          </motion.button>
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowComments(!showComments)}
            className={`flex items-center gap-2 transition-colors ${showComments ? 'text-blue-500' : 'text-zinc-400 hover:text-blue-500'}`}
          >
            <MessageSquare className={`w-5 h-5 ${showComments ? 'fill-current' : ''}`} />
            <span className="text-sm font-bold">{currentPost.commentsCount || 0}</span>
          </motion.button>
        </div>
      </div>

      {showComments && (
        <div className="bg-zinc-950/50 border-t border-zinc-800 p-6 space-y-6">
          <div className="space-y-4">
            {comments.slice(0, commentLimit).map((comment) => (
              <div key={comment.id} className="flex gap-3">
                <img 
                  src={getHighResPhoto(comment.authorPhoto)} 
                  alt={comment.authorName} 
                  className="w-8 h-8 rounded-lg border border-zinc-800"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white">{comment.authorName}</span>
                    <span className="text-[10px] text-zinc-500">
                      {comment.createdAt ? formatDistanceToNow(comment.createdAt.toDate(), { addSuffix: true, locale: ptBR }) : ''}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-300">{comment.content}</p>
                </div>
              </div>
            ))}

            {comments.length > commentLimit && (
              <button
                onClick={() => setCommentLimit(prev => prev + 10)}
                className="w-full py-2 text-xs font-black text-lime-500 hover:text-lime-400 transition-colors uppercase tracking-widest bg-zinc-900/50 border border-zinc-800/50 rounded-xl"
              >
                Carregar mais comentários ({comments.length - commentLimit} restantes)
              </button>
            )}
          </div>

          {auth.currentUser && (
            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Escreva um comentário..."
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-lime-500 transition-colors"
              />
              <button
                type="submit"
                disabled={!newComment.trim()}
                className="p-2 bg-lime-500 hover:bg-lime-600 disabled:opacity-50 text-black rounded-xl transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
