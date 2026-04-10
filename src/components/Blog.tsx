import React, { useState, useEffect } from 'react';
import { BookOpen, Youtube, Newspaper, Zap, Loader2, Plus, Send, Trash2, ExternalLink, Search, Sparkles } from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType, serverTimestamp } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, addDoc, doc, deleteDoc, getDocs } from 'firebase/firestore';
import { BlogPost, UserProfile } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import Markdown from 'react-markdown';
import { getVideoDetails } from '../services/youtubeService';

interface RSSItem {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  thumbnail?: string;
}

export const Blog: React.FC<{ userProfile: UserProfile | null }> = ({ userProfile }) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [rssNews, setRssNews] = useState<RSSItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRss, setLoadingRss] = useState(true);
  const [rssError, setRssError] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  
  // Editor state
  const [videoUrl, setVideoUrl] = useState('');
  const [generatedTitle, setGeneratedTitle] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [tags, setTags] = useState('');

  const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY;
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

  useEffect(() => {
    const q = query(collection(db, 'blog_posts'), orderBy('createdAt', 'desc'), limit(20));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPosts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BlogPost)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'blog_posts');
      setLoading(false);
    });

    fetchRSS();
    return () => unsubscribe();
  }, []);

  const fetchRSS = async () => {
    setLoadingRss(true);
    setRssError(false);
    const feeds = [
      'https://news.xbox.com/en-us/feed/',
      'https://www.gamespot.com/feeds/news/',
      'https://www.ign.com/rss/articles/feed'
    ];

    for (const feedUrl of feeds) {
      try {
        const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`);
        const data = await response.json();
        if (data.status === 'ok' && data.items && data.items.length > 0) {
          setRssNews(data.items.slice(0, 5));
          setLoadingRss(false);
          return; // Success, stop trying other feeds
        }
      } catch (err) {
        console.error(`Error fetching RSS from ${feedUrl}:`, err);
      }
    }
    
    setLoadingRss(false);
    setRssError(true);
  };

  const generateArticle = async () => {
    if (!videoUrl || !GEMINI_API_KEY) return;
    setIsGenerating(true);
    
    try {
      const videoId = videoUrl.split('v=')[1]?.split('&')[0] || videoUrl.split('/').pop();
      if (!videoId) throw new Error('URL do vídeo inválida');
      
      const videoSnippet = await getVideoDetails(videoId);

      if (!videoSnippet) throw new Error('Vídeo não encontrado ou erro na API do YouTube');

      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: `Crie um artigo de blog profissional e otimizado para SEO (Google) baseado no seguinte vídeo do YouTube:
        Título: ${videoSnippet.title}
        Descrição: ${videoSnippet.description}
        
        Requisitos:
        - Tamanho: Entre 600 e 1000 palavras.
        - Tom: Profissional, entusiasta de games, informativo.
        - Estrutura: Título chamativo, Introdução, Subtítulos (H2, H3), Conclusão.
        - Conteúdo: Expanda os temas do vídeo, adicione contexto sobre a indústria (Xbox, Game Pass, tendências), mencione fontes relevantes.
        - Formato: Markdown.
        - Idioma: Português do Brasil.
        
        Retorne o resultado em formato JSON com os campos "title" e "content".`,
        config: {
          responseMimeType: "application/json"
        }
      });

      const result = JSON.parse(response.text);
      setGeneratedTitle(result.title);
      setGeneratedContent(result.content);
      setTags('Xbox, Games, Novidades, ' + (videoSnippet.tags?.slice(0, 3).join(', ') || 'Indústria'));
      
    } catch (err) {
      console.error('Error generating article:', err);
      alert('Erro ao gerar artigo. Verifique a URL do vídeo.');
    } finally {
      setIsGenerating(false);
    }
  };

  const savePost = async () => {
    if (!generatedTitle || !generatedContent) return;
    
    try {
      await addDoc(collection(db, 'blog_posts'), {
        title: generatedTitle,
        content: generatedContent,
        authorName: userProfile?.displayName || 'Admin',
        videoUrl: videoUrl,
        tags: tags.split(',').map(t => t.trim()),
        createdAt: serverTimestamp()
      });
      setShowEditor(false);
      setVideoUrl('');
      setGeneratedTitle('');
      setGeneratedContent('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'blog_posts');
    }
  };

  const deletePost = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este post?')) return;
    try {
      await deleteDoc(doc(db, 'blog_posts', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'blog_posts');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-lime-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-12 pb-20 px-4">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
          <BookOpen className="w-10 h-10 text-lime-500" />
          BLOG GAMESLANDIA X
        </h2>
        {userProfile?.role === 'admin' && (
          <button 
            onClick={() => setShowEditor(!showEditor)}
            className="flex items-center gap-2 px-6 py-2 bg-lime-500 hover:bg-lime-600 text-black font-bold rounded-xl transition-all shadow-lg shadow-lime-500/20"
          >
            <Plus className="w-4 h-4" />
            NOVO ARTIGO
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-2 space-y-12">
          {showEditor && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6 shadow-2xl"
            >
              <div className="space-y-4">
                <label className="text-xs font-black text-zinc-500 uppercase tracking-widest">URL DO VÍDEO YOUTUBE</label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-colors"
                  />
                  <button 
                    onClick={generateArticle}
                    disabled={isGenerating || !videoUrl}
                    className="flex items-center gap-2 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white font-bold rounded-xl transition-all"
                  >
                    {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-lime-500" />}
                    GERAR COM IA
                  </button>
                </div>
              </div>

              {generatedTitle && (
                <div className="space-y-6 animate-in fade-in slide-in-from-top-4 duration-500">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-zinc-500 uppercase tracking-widest">TÍTULO DO ARTIGO</label>
                    <input 
                      type="text" 
                      value={generatedTitle}
                      onChange={(e) => setGeneratedTitle(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-colors font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-zinc-500 uppercase tracking-widest">CONTEÚDO (MARKDOWN)</label>
                    <textarea 
                      value={generatedContent}
                      onChange={(e) => setGeneratedContent(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-colors h-96 resize-none font-mono text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-zinc-500 uppercase tracking-widest">TAGS (SEPARADAS POR VÍRGULA)</label>
                    <input 
                      type="text" 
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-colors"
                    />
                  </div>
                  <div className="flex justify-end gap-3 pt-4">
                    <button 
                      onClick={() => setShowEditor(false)}
                      className="px-6 py-2 text-zinc-400 font-bold hover:text-white transition-colors"
                    >
                      CANCELAR
                    </button>
                    <button 
                      onClick={savePost}
                      className="px-8 py-2 bg-lime-500 hover:bg-lime-600 text-black font-bold rounded-xl transition-all shadow-lg shadow-lime-500/20"
                    >
                      PUBLICAR ARTIGO
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          <div className="space-y-12">
            {posts.map((post) => (
              <motion.article 
                key={post.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl group"
              >
                <div className="p-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-2">
                      {post.tags.map(tag => (
                        <span key={tag} className="px-3 py-1 bg-zinc-950 border border-zinc-800 text-[10px] font-black text-zinc-500 uppercase tracking-widest rounded-full">
                          {tag}
                        </span>
                      ))}
                    </div>
                    {userProfile?.role === 'admin' && (
                      <button onClick={() => deletePost(post.id)} className="p-2 text-zinc-600 hover:text-red-500 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <h3 className="text-2xl md:text-3xl font-black text-white leading-tight group-hover:text-lime-500 transition-colors">
                    {post.title}
                  </h3>

                  <div className="flex items-center gap-4 text-xs text-zinc-500 font-bold uppercase tracking-wider">
                    <span>POR {post.authorName}</span>
                    <span className="w-1 h-1 bg-zinc-800 rounded-full" />
                    <span>{formatDistanceToNow(post.createdAt.toDate(), { addSuffix: true, locale: ptBR })}</span>
                  </div>

                  <div className="prose prose-invert prose-lime max-w-none line-clamp-6 text-zinc-400 leading-relaxed">
                    <Markdown>{post.content}</Markdown>
                  </div>

                  <div className="pt-6 border-t border-zinc-800 flex items-center justify-between">
                    <button className="text-lime-500 font-black text-sm uppercase tracking-widest hover:translate-x-2 transition-transform flex items-center gap-2">
                      Ler Artigo Completo
                      <Zap className="w-4 h-4" />
                    </button>
                    {post.videoUrl && (
                      <a 
                        href={post.videoUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors text-xs font-bold"
                      >
                        <Youtube className="w-4 h-4" />
                        VÍDEO ORIGINAL
                      </a>
                    )}
                  </div>
                </div>
              </motion.article>
            ))}

            {posts.length === 0 && !loading && (
              <div className="text-center py-20 bg-zinc-900/50 border border-dashed border-zinc-800 rounded-3xl">
                <Newspaper className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
                <p className="text-zinc-500 font-medium">Nenhum artigo publicado ainda.</p>
              </div>
            )}
          </div>
        </div>

        {/* RSS Sidebar */}
        <div className="space-y-8">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl sticky top-8">
            <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2 mb-6">
              <Zap className="w-5 h-5 text-lime-500" />
              ÚLTIMAS DO XBOX WIRE
            </h3>
            <div className="space-y-6">
              {rssNews.map((item, idx) => (
                <a 
                  key={idx} 
                  href={item.link} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="block group space-y-2"
                >
                  <h4 className="text-sm font-bold text-zinc-300 group-hover:text-white transition-colors leading-snug line-clamp-2">
                    {item.title}
                  </h4>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest">
                      {new Date(item.pubDate).toLocaleDateString('pt-BR')}
                    </span>
                    <ExternalLink className="w-3 h-3 text-zinc-700 group-hover:text-lime-500 transition-colors" />
                  </div>
                </a>
              ))}
              {loadingRss && (
                <div className="flex flex-col items-center justify-center py-8 space-y-3">
                  <Loader2 className="w-6 h-6 text-lime-500 animate-spin" />
                  <p className="text-xs text-zinc-500">Buscando notícias...</p>
                </div>
              )}
              
              {!loadingRss && rssError && (
                <div className="text-center py-8 space-y-3">
                  <p className="text-xs text-red-500/70">Não foi possível carregar as notícias externas.</p>
                  <button 
                    onClick={fetchRSS}
                    className="text-[10px] font-black text-lime-500 uppercase tracking-widest hover:text-lime-400"
                  >
                    Tentar Novamente
                  </button>
                </div>
              )}

              {!loadingRss && !rssError && rssNews.length === 0 && (
                <p className="text-xs text-zinc-500 text-center py-4">Nenhuma notícia encontrada.</p>
              )}
            </div>
            
            <div className="mt-8 pt-6 border-t border-zinc-800">
              <h4 className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-4">TENDÊNCIAS DA INDÚSTRIA</h4>
              <div className="flex flex-wrap gap-2">
                {['Xbox Game Pass', 'Starfield', 'Activision Blizzard', 'Next-Gen', 'Indie Games'].map(tag => (
                  <span key={tag} className="px-3 py-1 bg-zinc-950 border border-zinc-800 text-[10px] font-bold text-zinc-400 rounded-lg">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
