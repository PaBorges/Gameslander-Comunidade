import React, { useState, useEffect } from 'react';
import { Youtube, Play, ExternalLink, Loader2, AlertCircle, ChevronLeft, ChevronRight, Share2, Check, Shield, MessageSquare, Heart, Star, Quote } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  getLatestVideos, 
  getPopularVideos, 
  getPlaylists, 
  getMostCommentedVideos, 
  getMostLikedVideos, 
  getBestMonthlyComments,
  resetYouTubeConfig, 
  loadYouTubeConfig, 
  getApiKey, 
  getChannelId 
} from '../services/youtubeService';
import { db } from '../firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { UserProfile } from '../types';

interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  channelTitle: string;
  publishedAt?: string;
}

interface YouTubePlaylist {
  id: string;
  title: string;
  thumbnail: string;
}

interface YouTubeComment {
  id: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  videoId: string;
}

interface YouTubeFeedProps {
  userProfile: UserProfile | null;
}

export const YouTubeFeed: React.FC<YouTubeFeedProps> = ({ userProfile }) => {
  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [popularVideos, setPopularVideos] = useState<YouTubeVideo[]>([]);
  const [mostCommentedVideos, setMostCommentedVideos] = useState<any[]>([]);
  const [mostLikedVideos, setMostLikedVideos] = useState<any[]>([]);
  const [bestComments, setBestComments] = useState<YouTubeComment[]>([]);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleShare = async (e: React.MouseEvent, title: string, videoId: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: title,
          text: `Confira este vídeo do Gameslandia X: ${title}`,
          url: url,
        });
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.error('Error sharing:', err);
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        setCopiedId(videoId);
        setTimeout(() => setCopiedId(null), 2000);
      } catch (err) {
        console.error('Error copying to clipboard:', err);
      }
    }
  };

  const nextSlide = () => {
    if (videos.length === 0) return;
    setDirection(1);
    setCurrentIndex((prev) => (prev + 1) % videos.length);
  };

  const prevSlide = () => {
    if (videos.length === 0) return;
    setDirection(-1);
    setCurrentIndex((prev) => (prev - 1 + videos.length) % videos.length);
  };

  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 500 : -500,
      opacity: 0,
      scale: 0.9,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      scale: 1,
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? 500 : -500,
      opacity: 0,
      scale: 0.9,
    }),
  };

  const fetchYouTubeData = async (silent = false, forceRefresh = false) => {
    if (!silent) setLoading(true);
    try {
      const [latest, popular, lists, commented, liked, bestComms] = await Promise.all([
        getLatestVideos(6, forceRefresh),
        getPopularVideos(5, forceRefresh),
        getPlaylists(10, forceRefresh), // Fetch more to shuffle
        getMostCommentedVideos(5, forceRefresh),
        getMostLikedVideos(5, forceRefresh),
        getBestMonthlyComments(5, forceRefresh)
      ]);

      if (latest.length === 0 && popular.length === 0 && lists.length === 0) {
        throw new Error('Falha ao buscar dados do YouTube. Verifique sua API Key.');
      }

      setVideos(latest);
      setPopularVideos(popular);
      setMostCommentedVideos(commented);
      setMostLikedVideos(liked);
      setBestComments(bestComms);
      
      // Shuffle playlists
      const shuffledPlaylists = [...lists].sort(() => Math.random() - 0.5).slice(0, 3);
      setPlaylists(shuffledPlaylists);
      
      setError(null);
    } catch (err: any) {
      if (err.response?.status === 403) {
        const reason = err.response?.data?.error?.errors?.[0]?.reason;
        if (reason === 'quotaExceeded') {
          setError('LIMITE DE COTA ATINGIDO: A cota diária da API do YouTube foi excedida. O conteúdo será atualizado automaticamente quando a cota resetar (geralmente à meia-noite).');
        } else {
          setError('ERRO 403: Acesso negado à API do YouTube. Verifique se a "YouTube Data API v3" está ATIVADA no Google Cloud Console e se a API Key é válida.');
        }
      } else {
        setError(err.message || 'Erro ao carregar conteúdo do YouTube.');
      }
      console.warn(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchYouTubeData();
  }, []);

  if (loading) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 flex flex-col items-center justify-center gap-4">
        <Loader2 className="w-8 h-8 text-lime-500 animate-spin" />
        <p className="text-zinc-500 font-bold text-sm uppercase tracking-widest">Buscando Vídeos do Canal...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-zinc-900 border border-lime-500/20 rounded-3xl p-8 flex flex-col items-center justify-center gap-4 text-center">
        <AlertCircle className="w-8 h-8 text-lime-500" />
        <p className="text-zinc-400 font-medium max-w-md">{error}</p>
        <div className="flex flex-wrap justify-center gap-4">
          <button 
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-zinc-800 text-white font-black rounded-xl text-xs hover:bg-zinc-700 transition-all"
          >
            TENTAR NOVAMENTE
          </button>
          {userProfile?.role === 'admin' && (
            <button 
              onClick={() => window.location.hash = '#admin'}
              className="px-6 py-2 bg-lime-500 text-black font-black rounded-xl text-xs hover:bg-lime-600 transition-all"
            >
              PAINEL ADMIN
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Latest Videos Carousel */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <Youtube className="w-6 h-6 text-red-500" />
            ÚLTIMOS VÍDEOS
          </h3>
          <div className="flex gap-2">
            <button 
              onClick={() => fetchYouTubeData(false, true)}
              disabled={loading}
              className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-lime-500 hover:border-lime-500/50 transition-all disabled:opacity-50"
              title="Atualizar Feed"
            >
              <Loader2 className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {videos.length > 1 && (
              <>
                <button 
                  onClick={prevSlide}
                  className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-lime-500 hover:border-lime-500/50 transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button 
                  onClick={nextSlide}
                  className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-lime-500 hover:border-lime-500/50 transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>

        <div className="relative overflow-hidden min-h-[300px] md:min-h-[400px]">
          <AnimatePresence initial={false} custom={direction}>
            {videos.length > 0 && (
              <motion.div
                key={currentIndex}
                custom={direction}
                variants={variants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  x: { type: "spring", stiffness: 300, damping: 30 },
                  opacity: { duration: 0.2 },
                  scale: { duration: 0.3 }
                }}
                className="absolute inset-0 w-full"
              >
                <a 
                  href={`https://www.youtube.com/watch?v=${videos[currentIndex].id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden group hover:border-lime-500/50 transition-all shadow-2xl flex flex-col md:flex-row h-full"
                >
                  <div className="relative aspect-video md:aspect-auto md:w-2/3 overflow-hidden">
                    <img 
                      src={videos[currentIndex].thumbnail} 
                      alt={videos[currentIndex].title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-zinc-900/90" />
                  </div>
                  <div className="p-6 md:p-10 md:w-1/3 flex flex-col justify-center space-y-4 md:space-y-6">
                    <div className="space-y-2">
                      <span className="px-3 py-1 bg-lime-500/10 text-lime-500 text-[10px] font-black uppercase tracking-widest rounded-full border border-lime-500/20">
                        Novo Vídeo
                      </span>
                      <h4 className="text-xl md:text-2xl font-black text-white leading-tight group-hover:text-lime-500 transition-colors line-clamp-3">
                        {videos[currentIndex].title}
                      </h4>
                    </div>
                    <p className="text-sm text-zinc-400 line-clamp-3 font-medium">
                      {videos[currentIndex].description}
                    </p>
                    <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
                      <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">
                        {videos[currentIndex].channelTitle}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={(e) => handleShare(e, videos[currentIndex].title, videos[currentIndex].id)}
                          className="p-2 hover:bg-zinc-800 rounded-lg transition-colors group/share relative"
                          title="Compartilhar"
                        >
                          {copiedId === videos[currentIndex].id ? (
                            <Check className="w-4 h-4 text-lime-500" />
                          ) : (
                            <Share2 className="w-4 h-4 text-zinc-500 group-hover/share:text-lime-500" />
                          )}
                          {copiedId === videos[currentIndex].id && (
                            <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-lime-500 text-black text-[10px] font-black px-2 py-1 rounded shadow-lg whitespace-nowrap">
                              COPIADO!
                            </span>
                          )}
                        </button>
                        <ExternalLink className="w-4 h-4 text-zinc-500" />
                      </div>
                    </div>
                  </div>
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex justify-center gap-2">
          {videos.map((_, idx) => (
            <button
              key={idx}
              onClick={() => {
                setDirection(idx > currentIndex ? 1 : -1);
                setCurrentIndex(idx);
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === currentIndex ? 'w-8 bg-lime-500' : 'w-2 bg-zinc-800 hover:bg-zinc-700'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Most Watched Videos */}
        <div className="space-y-6">
          <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
            <Play className="w-5 h-5 text-lime-500" />
            VÍDEOS MAIS ASSISTIDOS
          </h3>
          <div className="space-y-4">
            {popularVideos.map((video, idx) => (
              <a 
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex gap-4 group p-2 rounded-2xl hover:bg-zinc-900/50 transition-colors"
              >
                <div className="relative w-24 h-16 rounded-lg overflow-hidden flex-shrink-0">
                  <img src={video.thumbnail} alt="" className="w-full h-full object-cover" />
                  <div className="absolute top-0 left-0 bg-lime-500 text-black text-[10px] font-black px-1.5 py-0.5">
                    #{idx + 1}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-white line-clamp-2 group-hover:text-lime-500 transition-colors">
                      {video.title}
                    </h4>
                    <button
                      onClick={(e) => handleShare(e, video.title, video.id)}
                      className="p-1.5 hover:bg-zinc-800 rounded-lg transition-colors flex-shrink-0 relative"
                    >
                      {copiedId === video.id ? (
                        <Check className="w-3.5 h-3.5 text-lime-500" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-zinc-500 hover:text-lime-500" />
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-1">
                    {video.channelTitle}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Most Commented Videos */}
        <div className="space-y-6">
          <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-500" />
            VÍDEOS MAIS COMENTADOS
          </h3>
          <div className="space-y-4">
            {mostCommentedVideos.map((video, idx) => (
              <a 
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex gap-4 group p-2 rounded-2xl hover:bg-zinc-900/50 transition-colors"
              >
                <div className="relative w-24 h-16 rounded-lg overflow-hidden flex-shrink-0">
                  <img src={video.thumbnail} alt="" className="w-full h-full object-cover" />
                  <div className="absolute top-0 left-0 bg-blue-500 text-white text-[10px] font-black px-1.5 py-0.5">
                    #{idx + 1}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-white line-clamp-2 group-hover:text-blue-500 transition-colors">
                      {video.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <MessageSquare className="w-3 h-3 text-zinc-500" />
                    <span className="text-[10px] font-black text-blue-500">{video.commentCount} Comentários</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Most Liked Videos */}
        <div className="space-y-6">
          <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-500" />
            VÍDEOS MAIS CURTIDOS
          </h3>
          <div className="space-y-4">
            {mostLikedVideos.map((video, idx) => (
              <a 
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex gap-4 group p-2 rounded-2xl hover:bg-zinc-900/50 transition-colors"
              >
                <div className="relative w-24 h-16 rounded-lg overflow-hidden flex-shrink-0">
                  <img src={video.thumbnail} alt="" className="w-full h-full object-cover" />
                  <div className="absolute top-0 left-0 bg-red-500 text-white text-[10px] font-black px-1.5 py-0.5">
                    #{idx + 1}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-white line-clamp-2 group-hover:text-red-500 transition-colors">
                      {video.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <Heart className="w-3 h-3 text-zinc-500" />
                    <span className="text-[10px] font-black text-red-500">{video.likeCount} Curtidas</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Top Playlists */}
        <div className="space-y-6">
          <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
            <ExternalLink className="w-5 h-5 text-lime-500" />
            PLAYLISTS EM DESTAQUE
          </h3>
          <div className="grid grid-cols-1 gap-4">
            {playlists.map((playlist) => (
              <a 
                key={playlist.id}
                href={`https://www.youtube.com/playlist?list=${playlist.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="relative group rounded-2xl overflow-hidden aspect-[21/9]"
              >
                <img src={playlist.thumbnail} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-4 flex flex-col justify-end">
                  <h4 className="text-sm font-black text-white group-hover:text-lime-500 transition-colors">
                    {playlist.title}
                  </h4>
                  <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">
                    Ver Playlist Completa
                  </p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Best Monthly Comments Section */}
      <div className="space-y-8 pt-8">
        <div className="flex items-center gap-4">
          <div className="h-px flex-1 bg-zinc-800" />
          <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-3">
            <Star className="w-6 h-6 text-lime-500 fill-current" />
            MELHORES COMENTÁRIOS DO MÊS
          </h3>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {bestComments.map((comment, idx) => (
            <motion.div
              key={comment.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 relative group hover:border-lime-500/30 transition-all"
            >
              <Quote className="absolute top-4 right-4 w-8 h-8 text-lime-500/10 group-hover:text-lime-500/20 transition-colors" />
              
              <div className="flex items-center gap-3 mb-4">
                <img 
                  src={comment.authorPhoto} 
                  alt={comment.authorName} 
                  className="w-10 h-10 rounded-xl border border-zinc-800"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h4 className="text-sm font-bold text-white">{comment.authorName}</h4>
                  <div className="flex items-center gap-2">
                    <Heart className="w-3 h-3 text-red-500 fill-current" />
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{comment.likeCount} Curtidas</span>
                  </div>
                </div>
              </div>

              <div className="relative">
                <p className="text-sm text-zinc-300 line-clamp-4 italic">
                  "{comment.text.replace(/<[^>]*>?/gm, '')}"
                </p>
              </div>

              <div className="mt-4 pt-4 border-t border-zinc-800 flex justify-between items-center">
                <a 
                  href={`https://www.youtube.com/watch?v=${comment.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-black text-lime-500 hover:text-lime-400 uppercase tracking-widest flex items-center gap-1"
                >
                  Ver Vídeo <ExternalLink className="w-2.5 h-2.5" />
                </a>
                <span className="text-[10px] font-black text-zinc-600 uppercase tracking-widest">
                  {new Date(comment.publishedAt).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
};
