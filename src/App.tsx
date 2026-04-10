import React, { useState, useEffect } from 'react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db, handleFirestoreError, OperationType, serverTimestamp, googleProvider } from './firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, collection, addDoc, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { UserProfile, getLevel } from './types';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { Feed } from './components/Feed';
import { Ranking } from './components/Ranking';
import { Quizzes } from './components/Quizzes';
import { Profile } from './components/Profile';
import { Memorial } from './components/Memorial';
import { Settings } from './components/Settings';
import { AdminPanel } from './components/AdminPanel';
import { Blog } from './components/Blog';
import { Notifications } from './components/Notifications';
import ErrorBoundary from './components/ErrorBoundary';
import { Gamepad2, Loader2, Plus, Youtube, ExternalLink, Users } from 'lucide-react';
import { checkSubscription, getChannelId } from './services/youtubeService';

export default function App() {
  const [user, loading] = useAuthState(auth);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState('feed');
  const [targetUserId, setTargetUserId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
  const [newMembers, setNewMembers] = useState<UserProfile[]>([]);
  const [ytConfigError, setYtConfigError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const isAdminEmail = user?.email === 'paul.dievan01@gmail.com';

  useEffect(() => {
    if (loading) return;

    if (!user) {
      setUserProfile(null);
      setIsInitializing(false);
      setIsSubscribed(null);
      localStorage.removeItem('youtube_access_token');
      return;
    }

    // Check subscription
    const accessToken = localStorage.getItem('youtube_access_token');
    if (accessToken) {
      checkSubscription(accessToken).then(subscribed => {
        setIsSubscribed(subscribed);
      }).catch(err => {
        // Handle 401 (Unauthorized/Expired Token)
        if (err.response?.status === 401 || err.message?.includes('401')) {
          console.warn('YouTube session expired. Clearing token.');
          localStorage.removeItem('youtube_access_token');
          setIsSubscribed(isAdminEmail); // Admins stay subscribed (bypass)
          return;
        }

        console.warn('Error checking subscription:', err);
        // If it's a config error, we don't want to block the admin
        if (err.message?.includes('API Key') || err.message?.includes('configurada')) {
          setYtConfigError(err.message);
        }
        if (isAdminEmail) setIsSubscribed(true);
      });
    } else {
      // If no token, we might need to re-auth or assume not subscribed for safety
      // Admins bypass this anyway
      if (isAdminEmail) setIsSubscribed(true);
      else setIsSubscribed(false);
    }

    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, async (snapshot) => {
      const isAdminEmail = user.email === 'paul.dievan01@gmail.com';
      
      if (snapshot.exists()) {
        const data = snapshot.data();
        // Enforce admin role if email matches
        if (isAdminEmail && data.role !== 'admin') {
          await setDoc(userRef, { role: 'admin' }, { merge: true });
        }
        setUserProfile({ id: snapshot.id, ...data } as unknown as UserProfile);
        setIsInitializing(false);
      } else {
        const highResPhotoURL = user.photoURL ? user.photoURL.replace(/=s\d+-c/, '=s512-c') : '';
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || 'Gamer Anônimo',
          photoURL: highResPhotoURL,
          xp: isAdminEmail ? 0 : 100,
          level: isAdminEmail ? 'Lenda' : 'Recruta',
          role: isAdminEmail ? 'admin' : 'user',
          createdAt: serverTimestamp() as any
        };
        
        try {
          await setDoc(userRef, newProfile);
          if (!isAdminEmail) {
            await addDoc(collection(db, 'xp_logs'), {
              uid: user.uid,
              amount: 100,
              reason: 'Bônus de boas-vindas',
              timestamp: serverTimestamp()
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'users');
        }
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'users');
    });

    return () => unsubscribe();
  }, [user, loading]);

  // Fetch new members
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(5));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const members = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as unknown as UserProfile[];
      setNewMembers(members);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });
    return () => unsubscribe();
  }, [user]);

  // Fetch unread notifications count
  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', user.uid),
      where('read', '==', false)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUnreadCount(snapshot.size);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    });
    return () => unsubscribe();
  }, [user]);

  const seedQuizzes = async () => {
    if (userProfile?.role !== 'admin') return;
    
    const quizzesRef = collection(db, 'quizzes');
    const existing = await getDocs(quizzesRef);
    if (existing.size > 0) {
      alert('Quizzes já existem!');
      return;
    }

    const sampleQuizzes = [
      {
        title: "História dos Consoles",
        description: "Você conhece a evolução dos videogames?",
        xpReward: 150,
        createdAt: serverTimestamp(),
        questions: [
          { text: "Qual foi o primeiro console doméstico?", options: ["Atari 2600", "Magnavox Odyssey", "NES", "Pong"], correctOptionIndex: 1 },
          { text: "Em que ano o PlayStation 1 foi lançado no Japão?", options: ["1992", "1993", "1994", "1995"], correctOptionIndex: 2 },
          { text: "Qual console é conhecido como 'Project Scorpio'?", options: ["Xbox One X", "PS4 Pro", "Nintendo Switch", "Sega Dreamcast"], correctOptionIndex: 0 }
        ]
      },
      {
        title: "Mundo Nintendo",
        description: "Desafio para os fãs do encanador mais famoso do mundo.",
        xpReward: 100,
        createdAt: serverTimestamp(),
        questions: [
          { text: "Qual o nome original do Mario?", options: ["Jumpman", "Plumber Boy", "Red Cap", "Luigi"], correctOptionIndex: 0 },
          { text: "Qual desses personagens NÃO é da franquia Zelda?", options: ["Link", "Ganon", "Epona", "Kirby"], correctOptionIndex: 3 }
        ]
      }
    ];

    for (const quiz of sampleQuizzes) {
      await addDoc(quizzesRef, quiz);
    }
    alert('Quizzes semeados com sucesso!');
  };

  const handleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken;
      if (token) {
        localStorage.setItem('youtube_access_token', token);
        window.location.reload();
      }
    } catch (error) {
      console.error('Login error:', error);
    }
  };

  if (loading || isInitializing) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-6">
        <div className="relative">
          <div className="w-24 h-24 border-4 border-lime-500/20 rounded-3xl animate-pulse" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Gamepad2 className="w-12 h-12 text-lime-500 animate-bounce" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-2xl font-black text-white tracking-tighter uppercase">GAMESLANDER</h1>
          <div className="flex items-center gap-2 text-zinc-500 font-bold text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>CARREGANDO UNIVERSO...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-black text-zinc-300 font-sans selection:bg-lime-500 selection:text-black pb-20 lg:pb-0">
        <Navbar 
          userProfile={userProfile} 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          setTargetUserId={setTargetUserId} 
          unreadCount={unreadCount}
        />
        
        {user && (
          <MobileNav 
            activeTab={activeTab} 
            setActiveTab={(tab) => {
              setActiveTab(tab);
              setTargetUserId(null);
            }} 
            unreadCount={unreadCount}
          />
        )}
        
        {isAdminEmail && ytConfigError && (
          <div className="fixed top-20 left-4 right-4 lg:left-68 z-40 bg-red-600 text-white px-6 py-3 rounded-2xl flex items-center justify-between shadow-2xl animate-bounce">
            <div className="flex items-center gap-3">
              <Youtube className="w-5 h-5" />
              <p className="text-sm font-black uppercase tracking-tight">Aviso Admin: {ytConfigError}</p>
            </div>
            <button 
              onClick={() => setActiveTab('admin')}
              className="px-4 py-1.5 bg-white text-red-600 text-xs font-black rounded-lg hover:bg-zinc-100 transition-all uppercase"
            >
              Configurar Agora
            </button>
          </div>
        )}

        <div className="pt-16 lg:pl-64 min-h-screen">
          <Sidebar 
            activeTab={activeTab} 
            setActiveTab={(tab) => {
              setActiveTab(tab);
              setTargetUserId(null);
            }} 
            role={userProfile?.role} 
          />
          
          <main className="p-4 md:p-8 lg:p-12 max-w-7xl mx-auto">
            {!user ? (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-8">
                <div className="w-32 h-32 bg-lime-500/10 rounded-full flex items-center justify-center border border-lime-500/20 shadow-2xl shadow-lime-500/10">
                  <Gamepad2 className="w-16 h-16 text-lime-500" />
                </div>
                <div className="space-y-4">
                  <h2 className="text-5xl font-black text-white tracking-tighter leading-none">BEM-VINDO AO<br />GAMESLANDER</h2>
                  <p className="text-xl text-zinc-500 max-w-lg mx-auto font-medium">
                    Junte-se à maior comunidade gamer, ganhe XP, suba no ranking e prove que você é uma lenda.
                  </p>
                </div>
                <button 
                  onClick={handleLogin}
                  className="px-12 py-5 bg-lime-500 hover:bg-lime-600 text-black text-xl font-black rounded-2xl transition-all shadow-2xl shadow-lime-500/30 hover:scale-105 active:scale-95"
                >
                  COMEÇAR AGORA
                </button>
              </div>
            ) : (isSubscribed === false && !isAdminEmail && userProfile?.role !== 'admin') ? (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-8">
                <div className="w-32 h-32 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20 shadow-2xl shadow-red-500/10">
                  <Youtube className="w-16 h-16 text-red-500" />
                </div>
                <div className="space-y-4">
                  <h2 className="text-4xl font-black text-white tracking-tighter leading-none uppercase">ACESSO RESTRITO</h2>
                  <p className="text-xl text-zinc-500 max-w-lg mx-auto font-medium">
                    Para fazer parte da nossa comunidade, você precisa estar inscrito no canal <span className="text-white font-bold">Gameslandia X</span> no YouTube.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <a 
                    href={`https://www.youtube.com/channel/${getChannelId()}?sub_confirmation=1`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="px-8 py-4 bg-red-600 hover:bg-red-700 text-white font-black rounded-2xl transition-all flex items-center gap-2 shadow-xl shadow-red-600/20"
                  >
                    INSCREVER-SE AGORA
                    <ExternalLink className="w-5 h-5" />
                  </a>
                  <button 
                    onClick={() => window.location.reload()}
                    className="px-8 py-4 bg-zinc-900 hover:bg-zinc-800 text-white font-black rounded-2xl transition-all border border-zinc-800"
                  >
                    JÁ ME INSCREVI
                  </button>
                  {!localStorage.getItem('youtube_access_token') && (
                    <button 
                      onClick={handleLogin}
                      className="px-8 py-4 bg-lime-500 hover:bg-lime-600 text-black font-black rounded-2xl transition-all shadow-xl shadow-lime-500/20"
                    >
                      CONECTAR YOUTUBE
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
                <div className="xl:col-span-3">
                  {activeTab === 'feed' && <Feed userProfile={userProfile} />}
                  {activeTab === 'ranking' && <Ranking />}
                  {activeTab === 'memorial' && <Memorial />}
                  {activeTab === 'quizzes' && <Quizzes userProfile={userProfile} />}
                  {activeTab === 'profile' && <Profile userProfile={userProfile} targetUserId={targetUserId} />}
                  {activeTab === 'settings' && <Settings userProfile={userProfile} />}
                  {activeTab === 'admin' && userProfile?.role === 'admin' && <AdminPanel />}
                  {activeTab === 'blog' && <Blog userProfile={userProfile} />}
                  {activeTab === 'notifications' && <Notifications />}
                </div>

                {/* Sidebar Content: New Members */}
                <div className="hidden xl:block space-y-8">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl">
                    <h3 className="text-lg font-black text-white mb-6 flex items-center gap-2">
                      <Users className="w-5 h-5 text-lime-500" />
                      NOVOS MEMBROS
                    </h3>
                    <div className="space-y-4">
                      {newMembers.map((member) => (
                        <div key={member.uid} className="flex items-center gap-3 p-2 hover:bg-zinc-800/50 rounded-xl transition-colors">
                          <img 
                            src={member.photoURL || ''} 
                            alt={member.displayName} 
                            className="w-10 h-10 rounded-xl border border-zinc-800"
                            referrerPolicy="no-referrer"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-white truncate">{member.displayName}</p>
                            <p className="text-[10px] font-black text-lime-500 uppercase tracking-widest">{getLevel(member.xp, member.role).name}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-lime-500 to-lime-700 rounded-3xl p-6 shadow-2xl text-black">
                    <h4 className="font-black text-xl mb-2 leading-tight">QUER MAIS XP?</h4>
                    <p className="text-sm font-bold opacity-80 mb-4">Complete os desafios diários e suba no ranking!</p>
                    <button 
                      onClick={() => setActiveTab('quizzes')}
                      className="w-full py-3 bg-black text-white font-black rounded-xl hover:scale-105 transition-transform"
                    >
                      IR PARA QUIZZES
                    </button>
                  </div>
                </div>

                {userProfile?.role === 'admin' && (
                  <div className="fixed bottom-8 right-8 flex flex-col gap-4">
                    <button 
                      onClick={seedQuizzes}
                      className="p-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white rounded-2xl shadow-2xl transition-all flex items-center gap-2"
                      title="Semear Quizzes (Admin)"
                    >
                      <Plus className="w-5 h-5" />
                      <span className="text-xs font-bold uppercase tracking-widest hidden md:block">Semear Quizzes</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
