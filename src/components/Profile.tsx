import React, { useState, useEffect } from 'react';
import { User as UserIcon, Trophy, Gamepad2, MessageSquare, Clock, Calendar, Shield, Edit2, LogOut, Loader2 } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, signOut } from '../firebase';
import { collection, query, where, orderBy, limit, onSnapshot, getDocs, doc, getDoc } from 'firebase/firestore';
import { UserProfile, XPLog, Post, getLevel, LEVELS } from '../types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface ProfileProps {
  userProfile: UserProfile | null;
  targetUserId?: string | null;
}

export const Profile: React.FC<ProfileProps> = ({ userProfile: currentUserProfile, targetUserId }) => {
  const [targetProfile, setTargetProfile] = useState<UserProfile | null>(null);
  const [xpLogs, setXpLogs] = useState<XPLog[]>([]);
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    postsCount: 0,
    quizzesCount: 0,
    commentsCount: 0
  });

  const effectiveUid = targetUserId || auth.currentUser?.uid;

  useEffect(() => {
    if (!effectiveUid) return;
    setLoading(true);

    // Fetch target profile if it's not the current user
    const fetchProfile = async () => {
      if (targetUserId && targetUserId !== auth.currentUser?.uid) {
        const docRef = doc(db, 'users', targetUserId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          setTargetProfile({ id: snap.id, ...snap.data() } as unknown as UserProfile);
        }
      } else {
        setTargetProfile(currentUserProfile);
      }
    };
    fetchProfile();

    const logsQ = query(
      collection(db, 'xp_logs'),
      where('uid', '==', effectiveUid),
      orderBy('timestamp', 'desc'),
      limit(10)
    );
    const unsubscribeLogs = onSnapshot(logsQ, (snapshot) => {
      const logsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as XPLog[];
      setXpLogs(logsData);
    });

    const postsQ = query(
      collection(db, 'posts'),
      where('authorUid', '==', effectiveUid),
      orderBy('createdAt', 'desc'),
      limit(5)
    );
    const unsubscribePosts = onSnapshot(postsQ, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Post[];
      setUserPosts(postsData);
      setStats(s => ({ ...s, postsCount: snapshot.size }));
      setLoading(false);
    });

    // Fetch total stats
    const fetchStats = async () => {
      const quizzesQ = query(collection(db, 'quiz_attempts'), where('uid', '==', effectiveUid));
      const quizzesSnap = await getDocs(quizzesQ);
      setStats(s => ({ ...s, quizzesCount: quizzesSnap.size }));
    };
    fetchStats();

    return () => {
      unsubscribeLogs();
      unsubscribePosts();
    };
  }, [effectiveUid, currentUserProfile]);

  const profileToDisplay = targetProfile || currentUserProfile;
  const highResPhoto = profileToDisplay?.photoURL ? profileToDisplay.photoURL.replace(/=s\d+-c/, '=s512-c') : '';

  if (loading && !profileToDisplay) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-lime-500 animate-spin" />
      </div>
    );
  }

  if (!profileToDisplay || !auth.currentUser) return null;

  const currentLevel = getLevel(profileToDisplay.xp, profileToDisplay.role);
  const nextLevel = LEVELS[LEVELS.indexOf(currentLevel) + 1] || null;
  const progress = nextLevel 
    ? ((profileToDisplay.xp - currentLevel.minXP) / (nextLevel.minXP - currentLevel.minXP)) * 100 
    : 100;

  const isOwnProfile = profileToDisplay.uid === auth.currentUser.uid;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl relative">
        <div className="h-48 bg-gradient-to-r from-lime-500 to-lime-900 relative">
          <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" />
        </div>
        
        <div className="px-4 md:px-8 pb-8 relative">
          <div className="flex flex-col md:flex-row items-center md:items-end gap-6 -mt-16 mb-8">
            <div className="relative group">
              <img 
                src={highResPhoto || ''} 
                alt={profileToDisplay.displayName} 
                className="w-32 h-32 rounded-3xl border-4 border-zinc-900 shadow-2xl"
                referrerPolicy="no-referrer"
              />
              {isOwnProfile && (
                <button className="absolute bottom-2 right-2 p-2 bg-lime-500 text-black rounded-xl shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                  <Edit2 className="w-4 h-4" />
                </button>
              )}
            </div>
            
            <div className="flex-1 space-y-1 text-center md:text-left">
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <h2 className="text-3xl font-black text-white tracking-tight">{profileToDisplay.displayName}</h2>
                {profileToDisplay.role === 'admin' && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-lime-500/10 border border-lime-500/20 rounded-full text-[10px] font-black text-lime-500 uppercase tracking-widest">
                    <Shield className="w-3 h-3" />
                    ADMIN
                  </span>
                )}
              </div>
              <p className="text-zinc-500 font-medium flex items-center justify-center md:justify-start gap-2">
                <Calendar className="w-4 h-4" />
                Membro desde {profileToDisplay.createdAt ? format(profileToDisplay.createdAt.toDate(), "MMMM 'de' yyyy", { locale: ptBR }) : ''}
              </p>
            </div>

            {isOwnProfile && (
              <button 
                onClick={() => signOut(auth)}
                className="px-6 py-3 bg-zinc-950 hover:bg-lime-500/10 border border-zinc-800 hover:border-lime-500/50 text-zinc-400 hover:text-lime-500 font-bold rounded-2xl transition-all flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sair da Conta
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <Trophy className={`w-6 h-6 ${currentLevel.color}`} />
                <span className={`text-[10px] font-black uppercase tracking-widest ${currentLevel.color}`}>{currentLevel.name}</span>
              </div>
              <p className="text-2xl font-black text-white mb-1">{profileToDisplay.xp} XP</p>
              <div className="space-y-2">
                <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-1000 ${currentLevel.color.replace('text', 'bg')}`} 
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {nextLevel && (
                  <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest text-right">
                    Faltam {nextLevel.minXP - profileToDisplay.xp} XP para {nextLevel.name}
                  </p>
                )}
              </div>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-center items-center text-center">
              <MessageSquare className="w-6 h-6 text-blue-500 mb-2" />
              <p className="text-2xl font-black text-white">{stats.postsCount}</p>
              <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Postagens</p>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-center items-center text-center">
              <Gamepad2 className="w-6 h-6 text-purple-500 mb-2" />
              <p className="text-2xl font-black text-white">{stats.quizzesCount}</p>
              <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Quizzes Concluídos</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Activity Log */}
        <div className="lg:col-span-1 space-y-6">
          <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <Clock className="w-5 h-5 text-lime-500" />
            {isOwnProfile ? 'ATIVIDADE RECENTE' : `ATIVIDADE DE ${profileToDisplay.displayName.split(' ')[0].toUpperCase()}`}
          </h3>
          <div className="space-y-4">
            {xpLogs.map((log) => (
              <div key={log.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-zinc-950 flex items-center justify-center border border-zinc-800">
                  <span className="text-xs font-black text-lime-500">+{log.amount}</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-white leading-tight">{log.reason}</p>
                  <p className="text-[10px] text-zinc-500 font-medium">
                    {log.timestamp ? format(log.timestamp.toDate(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : ''}
                  </p>
                </div>
              </div>
            ))}
            {xpLogs.length === 0 && (
              <p className="text-xs text-zinc-500 italic text-center py-4">Nenhuma atividade registrada.</p>
            )}
          </div>
        </div>

        {/* User Posts */}
        <div className="lg:col-span-2 space-y-6">
          <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-lime-500" />
            {isOwnProfile ? 'MINHAS POSTAGENS' : `POSTAGENS DE ${profileToDisplay.displayName.split(' ')[0].toUpperCase()}`}
          </h3>
          <div className="space-y-4">
            {userPosts.map((post) => (
              <div key={post.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                <p className="text-zinc-300 text-sm leading-relaxed">{post.content}</p>
                <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
                  <span className="text-[10px] text-zinc-500 font-medium">
                    Postado em {post.createdAt ? format(post.createdAt.toDate(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : ''}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1 text-[10px] font-black text-zinc-400 uppercase tracking-widest">
                      <Shield className="w-3 h-3" /> {post.likesCount || 0} Likes
                    </span>
                    <span className="flex items-center gap-1 text-[10px] font-black text-zinc-400 uppercase tracking-widest">
                      <MessageSquare className="w-3 h-3" /> {post.commentsCount || 0} Comentários
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {userPosts.length === 0 && (
              <div className="bg-zinc-900 border border-dashed border-zinc-800 rounded-3xl p-12 text-center">
                <p className="text-zinc-500 font-bold">Nenhuma postagem encontrada.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
