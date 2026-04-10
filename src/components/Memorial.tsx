import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Crown, Star, Users, Loader2, Sparkles, Youtube, MessageSquare } from 'lucide-react';
import { getTopCommenters } from '../services/youtubeService';
import { motion, AnimatePresence } from 'motion/react';

export const Memorial: React.FC = () => {
  const [topCommenters, setTopCommenters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMemorial = async () => {
      try {
        const data = await getTopCommenters(50); // Fetch more for a "memorial"
        setTopCommenters(data);
      } catch (error) {
        console.error('Error fetching memorial data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchMemorial();
  }, []);

  const getLevelLabel = (index: number) => {
    if (index === 0) return 'Elite Gameslander';
    if (index < 5) return 'Lenda do Canal';
    if (index < 15) return 'Gamer Hardcore';
    return 'Recruta Gamer';
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <Loader2 className="w-12 h-12 text-lime-500 animate-spin" />
        <p className="text-zinc-500 font-black uppercase tracking-widest animate-pulse">Eternizando Lendas...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-12 pb-20 px-4 md:px-0">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-[32px] md:rounded-[40px] bg-zinc-900 border border-zinc-800 p-6 md:p-12 text-center space-y-6 shadow-2xl">
        <div className="absolute inset-0 bg-gradient-to-b from-lime-500/10 to-transparent opacity-50" />
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-lime-500/20 rounded-full blur-[100px]" />
        <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-lime-500/20 rounded-full blur-[100px]" />
        
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative inline-block"
        >
          <div className="absolute inset-0 bg-lime-500 blur-2xl opacity-20 animate-pulse" />
          <Trophy className="w-12 h-12 md:w-20 md:h-20 text-lime-500 mx-auto relative" />
        </motion.div>

        <div className="relative space-y-2">
          <h1 className="text-3xl md:text-7xl font-black text-white tracking-tighter leading-none uppercase">
            MEMORIAL DOS<br />
            <span className="text-lime-500">INSCRITOS</span>
          </h1>
          <p className="text-zinc-500 text-sm md:text-xl font-medium max-w-2xl mx-auto">
            Uma homenagem eterna aos membros que mais fortalecem o canal <span className="text-white font-bold">Gameslandia X</span> com sua presença e interação.
          </p>
        </div>

        <div className="relative flex items-center justify-center gap-4 md:gap-8 pt-4">
          <div className="flex flex-col items-center">
            <span className="text-xl md:text-3xl font-black text-white">{topCommenters.length}</span>
            <span className="text-[8px] md:text-[10px] font-black text-zinc-500 uppercase tracking-widest">Lendas Eternizadas</span>
          </div>
          <div className="w-px h-8 md:h-12 bg-zinc-800" />
          <div className="flex flex-col items-center">
            <span className="text-xl md:text-3xl font-black text-lime-500">
              {topCommenters.reduce((acc, curr) => acc + curr.count, 0)}
            </span>
            <span className="text-[8px] md:text-[10px] font-black text-zinc-500 uppercase tracking-widest">Interações Totais</span>
          </div>
        </div>
      </div>

      {/* The Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-end pt-8">
        {topCommenters.slice(0, 3).map((commenter, index) => {
          const isFirst = index === 0;
          const isSecond = index === 1;
          const isThird = index === 2;
          const order = isFirst ? 'order-1 md:order-2' : isSecond ? 'order-2 md:order-1' : 'order-3';
          const scale = isFirst ? 'scale-110 z-10' : 'scale-100';
          
          return (
            <motion.div
              key={index}
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: index * 0.2 }}
              className={`flex flex-col items-center gap-6 ${order} ${scale}`}
            >
              <div className="relative">
                <div className={`absolute inset-0 rounded-full blur-2xl opacity-30 ${isFirst ? 'bg-lime-500' : isSecond ? 'bg-zinc-400' : 'bg-amber-700'}`} />
                <img 
                  src={commenter.photo} 
                  alt={commenter.name} 
                  className={`w-32 h-32 rounded-[32px] border-4 relative ${isFirst ? 'border-lime-500' : isSecond ? 'border-zinc-400' : 'border-amber-700'} shadow-2xl`}
                  referrerPolicy="no-referrer"
                />
                <div className={`absolute -bottom-4 -right-4 w-12 h-12 rounded-2xl flex items-center justify-center border-4 border-zinc-950 shadow-2xl ${isFirst ? 'bg-lime-500' : isSecond ? 'bg-zinc-400' : 'bg-amber-700'}`}>
                  {isFirst ? <Crown className="w-6 h-6 text-black" /> : <Medal className="w-6 h-6 text-white" />}
                </div>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-[32px] p-8 w-full text-center space-y-2 shadow-2xl relative overflow-hidden">
                {isFirst && <div className="absolute top-0 left-0 right-0 h-1 bg-lime-500" />}
                <h3 className="text-xl font-black text-white truncate">{commenter.name}</h3>
                <div className="flex items-center justify-center gap-2">
                  <MessageSquare className="w-4 h-4 text-lime-500" />
                  <span className="text-2xl font-black text-white">{commenter.count}</span>
                  <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Comentários</span>
                </div>
                <div className="pt-4">
                  <span className={`px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${isFirst ? 'bg-lime-500 text-black' : 'bg-zinc-800 text-zinc-400'}`}>
                    {getLevelLabel(index)}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* The Wall of Honor */}
      <div className="space-y-8">
        <div className="flex items-center gap-4">
          <div className="h-px flex-1 bg-zinc-800" />
          <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
            <Star className="w-6 h-6 text-lime-500 fill-current" />
            MURAL DE HONRA
          </h2>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {topCommenters.slice(3).map((commenter, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              whileHover={{ y: -5, scale: 1.05 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-center space-y-4 hover:border-lime-500/30 transition-all group shadow-xl"
            >
              <div className="relative inline-block">
                <img 
                  src={commenter.photo} 
                  alt={commenter.name} 
                  className="w-16 h-16 rounded-2xl border-2 border-zinc-800 group-hover:border-lime-500/50 transition-colors mx-auto"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute -top-2 -right-2 w-6 h-6 bg-zinc-800 rounded-lg flex items-center justify-center border border-zinc-700">
                  <span className="text-[10px] font-black text-zinc-400">#{index + 4}</span>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-white truncate">{commenter.name}</p>
                <p className="text-[8px] font-black text-lime-500 uppercase tracking-widest">{getLevelLabel(index + 3)}</p>
                <div className="flex items-center justify-center gap-1">
                  <MessageSquare className="w-3 h-3 text-zinc-500" />
                  <span className="text-xs font-black text-lime-500">{commenter.count}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Call to Action */}
      <div className="bg-gradient-to-r from-zinc-900 to-zinc-950 border border-zinc-800 rounded-[40px] p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <Sparkles className="w-32 h-32 text-lime-500" />
        </div>
        <h3 className="text-3xl font-black text-white tracking-tight">QUER SEU NOME AQUI?</h3>
        <p className="text-zinc-500 font-medium max-w-xl mx-auto">
          Continue interagindo nos vídeos do canal <span className="text-white font-bold">Gameslandia X</span>. Comente, curta e participe para subir no ranking e ser eternizado em nosso memorial!
        </p>
        <div className="flex justify-center">
          <a 
            href="https://www.youtube.com/@GameslandiaX" 
            target="_blank" 
            rel="noopener noreferrer"
            className="px-10 py-4 bg-lime-500 hover:bg-lime-600 text-black font-black rounded-2xl transition-all flex items-center gap-3 shadow-xl shadow-lime-500/20 group"
          >
            <Youtube className="w-6 h-6" />
            IR PARA O CANAL
            <Star className="w-5 h-5 group-hover:rotate-180 transition-transform" />
          </a>
        </div>
      </div>
    </div>
  );
};
