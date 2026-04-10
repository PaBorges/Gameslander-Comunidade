import React, { useState, useEffect } from 'react';
import { LogIn, LogOut, User as UserIcon, Trophy, Layout, Gamepad2, Bell, Search, Loader2, MessageSquare } from 'lucide-react';
import { auth, googleProvider, signInWithPopup, signOut, db, handleFirestoreError, OperationType } from '../firebase';
import { GoogleAuthProvider } from 'firebase/auth';
import { useAuthState } from 'react-firebase-hooks/auth';
import { UserProfile, getLevel, LEVELS } from '../types';
import { collection, query, where, onSnapshot, getDocs, limit } from 'firebase/firestore';

interface NavbarProps {
  userProfile: UserProfile | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  setTargetUserId: (uid: string | null) => void;
}

const getHighResPhoto = (url: string | undefined | null) => {
  if (!url) return '';
  return url.replace(/=s\d+-c/, '=s512-c');
};

export const Navbar: React.FC<NavbarProps> = ({ userProfile, activeTab, setActiveTab, setTargetUserId }) => {
  const [user] = useAuthState(auth);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ users: any[], posts: any[] }>({ users: [], posts: [] });
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchQuery.length < 2) {
      setSearchResults({ users: [], posts: [] });
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setIsSearching(true);
      try {
        // Search Users by displayName (prefix match)
        const usersQ = query(
          collection(db, 'users'),
          where('displayName', '>=', searchQuery),
          where('displayName', '<=', searchQuery + '\uf8ff'),
          limit(5)
        );
        const usersSnap = await getDocs(usersQ);
        const users = usersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Search Posts by content (prefix match - limited but better than nothing)
        const postsQ = query(
          collection(db, 'posts'),
          where('content', '>=', searchQuery),
          where('content', '<=', searchQuery + '\uf8ff'),
          limit(5)
        );
        const postsSnap = await getDocs(postsQ);
        const posts = postsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        setSearchResults({ users, posts });
      } catch (error) {
        console.error('Search error:', error);
      } finally {
        setIsSearching(false);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  useEffect(() => {
    if (!user) return;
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

  const handleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('youtube_access_token', credential.accessToken);
        window.location.reload();
      }
    } catch (error) {
      console.error('Login error:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const currentLevel = userProfile ? getLevel(userProfile.xp, userProfile.role) : null;
  const nextLevelIndex = userProfile?.role !== 'admin' ? LEVELS.findIndex(l => l.name === currentLevel?.name) + 1 : -1;
  const nextLevel = nextLevelIndex > 0 && nextLevelIndex < LEVELS.length ? LEVELS[nextLevelIndex] : null;
  const xpToNext = nextLevel ? nextLevel.minXP - (userProfile?.xp || 0) : 0;

  return (
    <nav className="fixed top-0 left-0 right-0 h-16 bg-zinc-950 border-b border-zinc-800 z-50 px-4 md:px-8 flex items-center justify-between">
      <div className="flex items-center gap-2 cursor-pointer" onClick={() => { setActiveTab('feed'); setTargetUserId(null); }}>
        <div className="w-12 h-12 bg-lime-500 rounded-xl flex items-center justify-center shadow-lg shadow-lime-500/20 overflow-hidden">
          <img 
            src="/logo.png" 
            alt="Logo" 
            className="w-full h-full object-cover" 
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.src = "https://cdn-icons-png.flaticon.com/512/686/686589.png";
              target.style.filter = "invert(1)"; // Make it black to contrast with lime-500
            }}
          />
        </div>
        <span className="text-xl font-black tracking-tighter text-white hidden sm:block">
          GAMESLANDER
        </span>
      </div>

      {/* Search Bar */}
      <div className="flex-1 max-w-md mx-4 relative hidden md:block" ref={searchRef}>
        <div className="relative group">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${showResults ? 'text-lime-500' : 'text-zinc-500 group-focus-within:text-lime-500'}`} />
          <input 
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowResults(true);
            }}
            onFocus={() => setShowResults(true)}
            placeholder="Pesquisar posts ou usuários..."
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-lime-500 transition-all"
          />
          {isSearching && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <Loader2 className="w-4 h-4 text-lime-500 animate-spin" />
            </div>
          )}
        </div>

        {/* Search Results Dropdown */}
        {showResults && searchQuery.length >= 2 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-[70] animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="max-h-[400px] overflow-y-auto">
              {/* Users Results */}
              {searchResults.users.length > 0 && (
                <div className="p-2">
                  <h4 className="px-3 py-2 text-[10px] font-black text-zinc-500 uppercase tracking-widest">Usuários</h4>
                  {searchResults.users.map(user => (
                    <button
                      key={user.id}
                      onClick={() => {
                        setTargetUserId(user.uid);
                        setActiveTab('profile');
                        setShowResults(false);
                        setSearchQuery('');
                      }}
                      className="w-full flex items-center gap-3 p-2 hover:bg-zinc-800 rounded-xl transition-colors text-left"
                    >
                      <img src={getHighResPhoto(user.photoURL)} alt="" className="w-8 h-8 rounded-lg border border-zinc-800" />
                      <div>
                        <p className="text-sm font-bold text-white">{user.displayName}</p>
                        <p className="text-[10px] font-black text-lime-500 uppercase tracking-widest">{getLevel(user.xp, user.role).name}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Posts Results */}
              {searchResults.posts.length > 0 && (
                <div className="p-2 border-t border-zinc-800">
                  <h4 className="px-3 py-2 text-[10px] font-black text-zinc-500 uppercase tracking-widest">Postagens</h4>
                  {searchResults.posts.map(post => (
                    <button
                      key={post.id}
                      onClick={() => {
                        setActiveTab('feed');
                        setShowResults(false);
                        setSearchQuery('');
                        // Optional: scroll to post logic could go here
                      }}
                      className="w-full p-3 hover:bg-zinc-800 rounded-xl transition-colors text-left space-y-1"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <MessageSquare className="w-3 h-3 text-lime-500" />
                        <span className="text-[10px] font-bold text-zinc-500 uppercase">{post.authorName}</span>
                      </div>
                      <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">{post.content}</p>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.users.length === 0 && searchResults.posts.length === 0 && !isSearching && (
                <div className="p-8 text-center">
                  <p className="text-sm text-zinc-500 font-medium">Nenhum resultado encontrado para "{searchQuery}"</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 md:gap-8">
        {user ? (
          <>
            <button 
              onClick={() => setActiveTab('notifications')}
              className={`relative p-2 transition-colors ${activeTab === 'notifications' ? 'text-lime-500' : 'text-zinc-400 hover:text-white'}`}
            >
              <Bell className="w-6 h-6" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-lime-500 text-black text-[10px] font-black rounded-full flex items-center justify-center border-2 border-zinc-950 animate-bounce">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <div className="hidden md:flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm font-bold text-white">{userProfile?.displayName}</p>
                <div className="relative group/level">
                  <p className={`text-xs font-black uppercase tracking-widest ${currentLevel?.color} cursor-help`}>
                    {currentLevel?.name} • {userProfile?.xp} XP
                  </p>
                  {nextLevel && (
                    <div className="absolute top-full right-0 mt-2 px-3 py-2 bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400 rounded-lg whitespace-nowrap opacity-0 group-hover/level:opacity-100 transition-opacity pointer-events-none z-[60] shadow-2xl">
                      Próximo nível: <span className="text-white font-bold">{nextLevel.name}</span> em <span className="text-lime-500 font-bold">{xpToNext} XP</span>
                    </div>
                  )}
                  {userProfile?.role === 'admin' && (
                    <div className="absolute top-full right-0 mt-2 px-3 py-2 bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400 rounded-lg whitespace-nowrap opacity-0 group-hover/level:opacity-100 transition-opacity pointer-events-none z-[60] shadow-2xl">
                      Você é um <span className="text-lime-500 font-bold">Administrador</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="relative group">
                <img 
                  src={getHighResPhoto(userProfile?.photoURL || user.photoURL)} 
                  alt="Profile" 
                  className="w-10 h-10 rounded-xl border-2 border-zinc-800 group-hover:border-lime-500 transition-colors cursor-pointer"
                  onClick={() => { setActiveTab('profile'); setTargetUserId(null); }}
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 text-zinc-400 hover:text-white transition-colors"
              title="Sair"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </>
        ) : (
          <button 
            onClick={handleLogin}
            className="flex items-center gap-2 px-4 py-2 bg-lime-500 hover:bg-lime-600 text-black font-bold rounded-xl transition-all shadow-lg shadow-lime-500/20 active:scale-95"
          >
            <LogIn className="w-4 h-4" />
            <span>ENTRAR</span>
          </button>
        )}
      </div>
    </nav>
  );
};
