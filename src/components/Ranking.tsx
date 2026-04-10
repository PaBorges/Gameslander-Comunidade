import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Crown, MessageSquare, Users, Loader2, AlertCircle } from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, where, getDocs } from 'firebase/firestore';
import { UserProfile, getLevel } from '../types';
import { getTopCommenters } from '../services/youtubeService';

export const Ranking: React.FC = () => {
  const [rankings, setRankings] = useState<UserProfile[]>([]);
  const [commenters, setCommenters] = useState<any[]>([]);
  const [rankingType, setRankingType] = useState<'xp' | 'comments'>('xp');
  const [timeframe, setTimeframe] = useState<'geral' | 'mensal' | 'semanal'>('geral');
  const [loading, setLoading] = useState(true);
  const [rankingError, setRankingError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    setLoading(true);
    setRankingError(null);
    if (rankingType === 'xp') {
      if (timeframe === 'geral') {
        const q = query(
          collection(db, 'users'), 
          where('role', '!=', 'admin'),
          orderBy('role'),
          orderBy('xp', 'desc'), 
          limit(20)
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const rankingsData = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          })) as unknown as UserProfile[];
          setRankings(rankingsData);
          setLoading(false);
        }, (error) => {
          handleFirestoreError(error, OperationType.LIST, 'users');
          setLoading(false);
        });
        return () => unsubscribe();
      } else {
        // Weekly or Monthly ranking based on xp_logs
        const now = new Date();
        const startDate = new Date();
        if (timeframe === 'semanal') {
          startDate.setDate(now.getDate() - 7);
        } else {
          startDate.setMonth(now.getMonth() - 1);
        }

        const q = query(
          collection(db, 'xp_logs'),
          where('timestamp', '>=', startDate),
          orderBy('timestamp', 'desc')
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
          const xpMap: Record<string, number> = {};
          snapshot.docs.forEach(doc => {
            const data = doc.data();
            xpMap[data.uid] = (xpMap[data.uid] || 0) + data.amount;
          });

          const sortedUids = Object.entries(xpMap)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 20);

          if (sortedUids.length === 0) {
            setRankings([]);
            setLoading(false);
            return;
          }

          const userProfiles: UserProfile[] = [];
          for (const [uid, xp] of sortedUids) {
            const userDoc = await getDocs(query(collection(db, 'users'), where('uid', '==', uid), limit(1)));
            if (!userDoc.empty) {
              const userData = userDoc.docs[0].data() as UserProfile;
              if (userData.role !== 'admin') {
                userProfiles.push({ ...userData, xp }); // Override total XP with timeframe XP
              }
            }
          }
          setRankings(userProfiles);
          setLoading(false);
        }, (error) => {
          handleFirestoreError(error, OperationType.LIST, 'xp_logs');
          setLoading(false);
        });
        return () => unsubscribe();
      }
    } else {
      const maxVideos = timeframe === 'semanal' ? 5 : timeframe === 'mensal' ? 20 : 50;
      getTopCommenters(maxVideos).then(data => {
        setCommenters(data);
        setLoading(false);
      }).catch(err => {
        if (err.response?.status === 403) {
          const reason = err.response?.data?.error?.errors?.[0]?.reason;
          if (reason === 'quotaExceeded') {
            setRankingError('LIMITE DE COTA: A cota da API do YouTube foi excedida. Tente novamente mais tarde.');
          }
        }
        console.warn('Error fetching top commenters for ranking:', err);
        setLoading(false);
      });
    }
  }, [rankingType, timeframe, auth.currentUser]);

  const getYTLevelLabel = (index: number) => {
    if (index === 0) return 'Elite Gameslander';
    if (index < 5) return 'Lenda do Canal';
    if (index < 15) return 'Gamer Hardcore';
    return 'Recruta Gamer';
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Trophy className="w-8 h-8 text-lime-500" />
            HALL DA FAMA
          </h2>
          <p className="text-zinc-500 font-medium">Os maiores gamers da comunidade</p>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex bg-zinc-900 p-1 rounded-2xl border border-zinc-800">
            <button
              onClick={() => setRankingType('xp')}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all uppercase tracking-widest flex items-center gap-2 ${
                rankingType === 'xp'
                  ? 'bg-lime-500 text-black shadow-lg shadow-lime-500/20'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Trophy className="w-4 h-4" />
              XP
            </button>
            <button
              onClick={() => setRankingType('comments')}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all uppercase tracking-widest flex items-center gap-2 ${
                rankingType === 'comments'
                  ? 'bg-lime-500 text-black shadow-lg shadow-lime-500/20'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              Comentários
            </button>
          </div>

          <div className="flex bg-zinc-900/50 p-1 rounded-xl border border-zinc-800/50">
            {(['geral', 'mensal', 'semanal'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTimeframe(t)}
                className={`flex-1 px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                  timeframe === t
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-600 hover:text-zinc-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-12 h-12 border-4 border-lime-500/20 border-t-lime-500 rounded-full animate-spin" />
        </div>
      ) : rankingType === 'xp' ? (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-12 pb-8">
            {rankings.slice(0, 3).map((user, index) => {
              const level = getLevel(user.xp, user.role);
              const isFirst = index === 0;
              const isSecond = index === 1;
              const isThird = index === 2;
              
              const order = isFirst ? 'order-1 md:order-2' : isSecond ? 'order-2 md:order-1' : 'order-3';
              const height = isFirst ? 'h-64' : isSecond ? 'h-52' : 'h-44';
              const iconColor = isFirst ? 'text-lime-500' : isSecond ? 'text-zinc-400' : 'text-amber-700';

              return (
                <div key={user.uid} className={`flex flex-col items-center gap-4 ${order}`}>
                  <div className="relative">
                    <img 
                      src={user.photoURL || ''} 
                      alt={user.displayName} 
                      className={`rounded-2xl border-4 ${isFirst ? 'w-24 h-24 border-lime-500' : 'w-20 h-20 border-zinc-800'} shadow-2xl`}
                      referrerPolicy="no-referrer"
                    />
                    <div className={`absolute -top-4 -right-4 w-10 h-10 rounded-xl flex items-center justify-center border-2 border-zinc-950 shadow-xl ${isFirst ? 'bg-lime-500' : isSecond ? 'bg-zinc-400' : 'bg-amber-700'}`}>
                      <span className={`font-black text-lg ${isFirst ? 'text-black' : 'text-white'}`}>{index + 1}</span>
                    </div>
                  </div>
                  <div className={`w-full bg-zinc-900 border border-zinc-800 rounded-t-3xl p-6 flex flex-col items-center justify-center text-center shadow-2xl ${height}`}>
                    <h3 className="text-white font-bold truncate w-full px-2">{user.displayName}</h3>
                    <p className={`text-xs font-black uppercase tracking-widest mb-2 ${level.color}`}>{level.name}</p>
                    <div className="bg-zinc-950 px-4 py-1 rounded-full border border-zinc-800">
                      <span className="text-sm font-black text-white">{user.xp} XP</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Leaderboard List */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-zinc-950 border-b border-zinc-800">
                    <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Posição</th>
                    <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Gamer</th>
                    <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Nível</th>
                    <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest text-right">XP Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {rankings.slice(3).map((user, index) => {
                    const level = getLevel(user.xp, user.role);
                    return (
                      <tr key={user.uid} className="hover:bg-zinc-800/50 transition-colors group">
                        <td className="px-8 py-6">
                          <span className="text-lg font-black text-zinc-600 group-hover:text-white transition-colors">#{index + 4}</span>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-4">
                            <img 
                              src={user.photoURL || ''} 
                              alt={user.displayName} 
                              className="w-10 h-10 rounded-xl border border-zinc-800"
                              referrerPolicy="no-referrer"
                            />
                            <span className="text-white font-bold">{user.displayName}</span>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <span className={`text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full ${level.bg} ${level.color}`}>
                            {level.name}
                          </span>
                        </td>
                        <td className="px-8 py-6 text-right">
                          <span className="text-lg font-black text-white">{user.xp}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
          <div className="p-8 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black text-white flex items-center gap-3">
                <MessageSquare className="w-6 h-6 text-lime-500" />
                TOP COMENTADORES DO CANAL
              </h3>
              <p className="text-zinc-500 text-sm mt-1">Inscritos que mais participam nos vídeos recentes</p>
            </div>
            {rankingError && (
              <div className="px-4 py-2 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <span className="text-xs text-amber-500 font-bold">{rankingError}</span>
              </div>
            )}
            <button 
              onClick={async () => {
                setLoading(true);
                const maxVideos = timeframe === 'semanal' ? 5 : timeframe === 'mensal' ? 20 : 50;
                try {
                  const data = await getTopCommenters(maxVideos, true);
                  setCommenters(data);
                } catch (err) {
                  console.warn('Error refreshing top commenters:', err);
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-lime-500 hover:border-lime-500/50 transition-all disabled:opacity-50"
              title="Atualizar Ranking"
            >
              <Loader2 className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-zinc-950 border-b border-zinc-800">
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Rank</th>
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Inscrito</th>
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest text-right">Comentários</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {commenters.map((commenter, index) => (
                  <tr key={index} className="hover:bg-zinc-800/50 transition-colors group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        {index === 0 ? <Crown className="w-5 h-5 text-lime-500" /> : 
                         index === 1 ? <Medal className="w-5 h-5 text-zinc-400" /> :
                         index === 2 ? <Medal className="w-5 h-5 text-amber-700" /> :
                         <span className="text-lg font-black text-zinc-600 group-hover:text-white transition-colors">#{index + 1}</span>}
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <img 
                          src={commenter.photo} 
                          alt={commenter.name} 
                          className="w-10 h-10 rounded-xl border border-zinc-800"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <p className="text-white font-bold">{commenter.name}</p>
                          <p className="text-[10px] font-black text-lime-500 uppercase tracking-widest">{getYTLevelLabel(index)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="inline-flex items-center gap-2 px-4 py-1 bg-lime-500/10 border border-lime-500/20 rounded-full">
                        <span className="text-lg font-black text-lime-500">{commenter.count}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
