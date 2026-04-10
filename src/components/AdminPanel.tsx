import React, { useState, useEffect } from 'react';
import { Users, Youtube, Search, ExternalLink, Shield, TrendingUp, BarChart2, Save, Key, Loader2, LogIn, AlertCircle } from 'lucide-react';
import axios from 'axios';
import { db, handleFirestoreError, OperationType, serverTimestamp, auth, googleProvider, signInWithPopup } from '../firebase';
import { GoogleAuthProvider } from 'firebase/auth';
import { collection, getDocs, query, orderBy, limit, doc, setDoc, getDoc } from 'firebase/firestore';
import { UserProfile } from '../types';
import { loadYouTubeConfig, getApiKey, getChannelId, resetYouTubeConfig, getChannelStats, checkQuotaStatus, clearYouTubeCache, getSubscribers } from '../services/youtubeService';

export const AdminPanel: React.FC = () => {
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [myChannel, setMyChannel] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [stats, setStats] = useState({
    totalSubscribers: 0,
    totalCommunityMembers: 0,
    channelViews: 0,
    videoCount: 0
  });

  // YouTube Config State
  const [ytApiKey, setYtApiKey] = useState('');
  const [ytChannelId, setYtChannelId] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    const fetchAdminData = async () => {
      setIsQuotaExceeded(checkQuotaStatus());
      // Load current config from Firestore first
      await loadYouTubeConfig();
      
      try {
        const configDoc = await getDoc(doc(db, 'config', 'youtube'));
        if (configDoc.exists()) {
          const data = configDoc.data();
          setYtApiKey(data.apiKey || '');
          setYtChannelId(data.channelId || '');
        }
      } catch (e) {
        setYtApiKey(getApiKey() || '');
        setYtChannelId(getChannelId() || '');
      }

      const currentApiKey = getApiKey();
      const currentChannelId = getChannelId();

      if (!currentApiKey || currentApiKey === 'undefined' || currentApiKey.length < 10) {
        console.error('YouTube API Key não configurada ou inválida.');
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        // 1. Fetch Channel Stats
        const statsData = await getChannelStats();
        
        if (statsData) {
          setStats(s => ({
            ...s,
            totalSubscribers: parseInt(statsData.subscriberCount || '0'),
            channelViews: parseInt(statsData.viewCount || '0'),
            videoCount: parseInt(statsData.videoCount || '0')
          }));
        }

        // 2. Fetch Community Members Count
        const membersSnap = await getDocs(collection(db, 'users'));
        setStats(s => ({ ...s, totalCommunityMembers: membersSnap.size }));

        // 3. Fetch Subscribers (requires OAuth token)
        const accessToken = localStorage.getItem('youtube_access_token');
        if (accessToken) {
          try {
            const subsData = await getSubscribers(accessToken);
            setSubscribers(subsData.items || []);
            setMyChannel(subsData.myChannel);
          } catch (subError: any) {
            if (subError.response?.status === 403) {
              console.warn('Permissão negada para listar inscritos. Verifique se o canal permite acesso público aos inscritos ou se o escopo OAuth está correto.');
            } else if (subError.response?.status === 401) {
              console.warn('Sessão do YouTube expirada no Admin Panel.');
              localStorage.removeItem('youtube_access_token');
              setError('Sua sessão do YouTube expirou. Por favor, faça login novamente para ver os inscritos.');
            } else {
              console.warn('Error fetching subscribers:', subError);
            }
          }
        }
      } catch (error: any) {
        if (error.response?.status === 403) {
          setError(`Erro 403: Acesso negado à API do YouTube. Motivo: ${error.response.data?.error?.message || 'Permissões insuficientes'}. Verifique se a API Key está correta e se a "YouTube Data API v3" está habilitada no Google Cloud Console.`);
        } else if (error.response?.status === 401) {
          localStorage.removeItem('youtube_access_token');
          setError('Sua sessão do YouTube expirou. Por favor, faça login novamente.');
        } else if (error.response?.status === 400) {
          setError(`Erro 400: Requisição inválida. Motivo: ${error.response.data?.error?.message || 'Verifique os parâmetros'}.`);
        } else {
          setError(`Ocorreu um erro ao buscar dados do YouTube: ${error.message}`);
          console.warn('Error fetching admin data:', error);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, []);

  const handleYouTubeLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('youtube_access_token', credential.accessToken);
        window.location.reload(); // Reload to fetch data with new token
      }
    } catch (error) {
      console.error('Login error:', error);
      setError('Falha ao autenticar com o YouTube.');
    }
  };

  const saveYouTubeConfig = async () => {
    const trimmedKey = ytApiKey.trim();
    let trimmedChannel = ytChannelId.trim();

    // Auto-extract ID from URL if provided
    if (trimmedChannel.includes('youtube.com/') || trimmedChannel.includes('youtu.be/')) {
      const channelMatch = trimmedChannel.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
      const handleMatch = trimmedChannel.match(/\/(@[a-zA-Z0-9._-]+)/);
      const userMatch = trimmedChannel.match(/\/user\/([a-zA-Z0-9_-]+)/);
      const cMatch = trimmedChannel.match(/\/c\/([a-zA-Z0-9_-]+)/);

      if (channelMatch) {
        trimmedChannel = channelMatch[1];
      } else if (handleMatch) {
        trimmedChannel = handleMatch[1];
      } else if (userMatch) {
        trimmedChannel = userMatch[1];
      } else if (cMatch) {
        trimmedChannel = cMatch[1];
      } else if (trimmedChannel.includes('/@')) {
        trimmedChannel = '@' + trimmedChannel.split('/@')[1].split('/')[0].split('?')[0];
      }
    }

    if (!trimmedKey || !trimmedChannel) {
      alert('Por favor, preencha a API Key e o Channel ID.');
      return;
    }

    if (trimmedKey.startsWith('UC') && trimmedChannel.startsWith('AIzaSy')) {
      alert('Parece que você inverteu a API Key e o Channel ID! Por favor, verifique os campos.');
      return;
    }

    if (trimmedKey.startsWith('UC')) {
      alert('A API Key parece ser um Channel ID (começa com UC). Verifique se você não inverteu os campos.');
      return;
    }

    if (trimmedChannel.startsWith('AIzaSy')) {
      alert('O Channel ID parece ser uma API Key (começa com AIzaSy). Verifique se você não inverteu os campos.');
      return;
    }

    if (!trimmedChannel.startsWith('UC') && !trimmedChannel.startsWith('@') && !trimmedChannel.includes('youtube.com')) {
      alert('O Channel ID do YouTube geralmente começa com "UC". Se estiver usando um handle (@nome) ou URL, o sistema tentará resolver, mas verifique se o valor está correto.');
    }

    setIsSavingConfig(true);
    try {
      await setDoc(doc(db, 'config', 'youtube'), {
        apiKey: trimmedKey,
        channelId: trimmedChannel,
        updatedAt: serverTimestamp()
      });
      // Force reload in service
      resetYouTubeConfig();
      await loadYouTubeConfig();
      alert('Configuração do YouTube salva com sucesso!');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'config/youtube');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const resetDatabaseConfig = async () => {
    if (!confirm('Tem certeza que deseja LIMPAR as configurações do banco de dados? Você precisará inserir a API Key e o Channel ID novamente.')) {
      return;
    }

    setIsResetting(true);
    try {
      await setDoc(doc(db, 'config', 'youtube'), {
        apiKey: '',
        channelId: '',
        updatedAt: serverTimestamp()
      });
      setYtApiKey('');
      setYtChannelId('');
      resetYouTubeConfig();
      alert('Configurações limpas com sucesso! Por favor, insira os novos dados.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'config/youtube');
    } finally {
      setIsResetting(false);
    }
  };

  const swapFields = () => {
    const temp = ytApiKey;
    setYtApiKey(ytChannelId);
    setYtChannelId(temp);
  };

  const isSwapped = ytApiKey.trim().startsWith('UC') || ytChannelId.trim().startsWith('AIzaSy');

  return (
    <div className="space-y-8">
      {isQuotaExceeded && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4 text-amber-500">
          <div className="flex items-center gap-4">
            <AlertCircle className="w-6 h-6 flex-shrink-0" />
            <div>
              <p className="font-black uppercase tracking-tight">Cota do YouTube Excedida</p>
              <p className="text-xs font-medium opacity-80">A cota diária da sua API Key foi atingida. O sistema está usando dados em cache para manter o site funcionando. A cota geralmente reseta à meia-noite (Horário do Pacífico).</p>
            </div>
          </div>
          <div className="flex gap-2">
            <a 
              href="https://console.cloud.google.com/apis/dashboard" 
              target="_blank" 
              rel="noopener noreferrer"
              className="px-4 py-2 bg-amber-500/20 text-amber-500 border border-amber-500/30 font-bold rounded-xl text-xs hover:bg-amber-500/30 transition-all flex items-center gap-2"
            >
              <ExternalLink className="w-3 h-3" />
              VER CONSOLE GOOGLE
            </a>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 flex items-center gap-4 text-red-500">
          <Shield className="w-6 h-6 flex-shrink-0" />
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}

      {isSwapped && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-6 flex items-center justify-between gap-4 text-amber-500">
          <div className="flex items-center gap-4">
            <Shield className="w-6 h-6 flex-shrink-0" />
            <div>
              <p className="text-sm font-bold uppercase tracking-tight">Campos possivelmente invertidos!</p>
              <p className="text-xs opacity-80">Detectamos que a API Key e o Channel ID podem estar nos campos errados.</p>
            </div>
          </div>
          <button 
            onClick={swapFields}
            className="px-4 py-2 bg-amber-500 text-black font-black text-[10px] rounded-lg hover:bg-amber-400 transition-all uppercase tracking-widest"
          >
            Inverter Campos
          </button>
        </div>
      )}

      {/* YouTube Configuration */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center border border-red-500/20">
            <Key className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight">Configuração Permanente do YouTube</h3>
            <div className="flex items-center gap-2">
              <p className="text-zinc-500 text-sm font-medium">Salve sua chave de API para que persista no banco de dados</p>
              <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest ${getApiKey() ? 'bg-lime-500/10 text-lime-500 border border-lime-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                {getApiKey() ? '● ATIVO' : '○ PENDENTE'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">YouTube API Key</label>
            <input 
              type="password" 
              value={ytApiKey}
              onChange={(e) => setYtApiKey(e.target.value)}
              placeholder="Sua YouTube Data API v3 Key"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-all font-mono text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Channel ID</label>
            <input 
              type="text" 
              value={ytChannelId}
              onChange={(e) => setYtChannelId(e.target.value)}
              placeholder="ID (UC...), Handle (@...) ou URL do Canal"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-lime-500 transition-all font-mono text-sm"
            />
            <p className="text-[9px] text-zinc-600 mt-1 ml-1">Ex: @GameslandiaX ou youtube.com/@GameslandiaX</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-4 pt-2">
          <button 
            onClick={resetDatabaseConfig}
            disabled={isResetting}
            className="px-6 py-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-black rounded-xl transition-all text-xs uppercase tracking-widest flex items-center gap-2"
          >
            {isResetting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Shield className="w-3 h-3" />}
            LIMPAR BANCO
          </button>
          <button 
            onClick={() => {
              setIsClearingCache(true);
              clearYouTubeCache();
              setTimeout(() => {
                setIsClearingCache(false);
                window.location.reload();
              }, 1000);
            }}
            disabled={isClearingCache}
            className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white font-black rounded-xl transition-all text-xs uppercase tracking-widest flex items-center gap-2"
          >
            {isClearingCache ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
            LIMPAR CACHE
          </button>
          <button 
            onClick={saveYouTubeConfig}
            disabled={isSavingConfig || !ytApiKey || !ytChannelId}
            className="flex items-center gap-2 px-8 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-black rounded-xl transition-all shadow-lg shadow-red-600/20"
          >
            {isSavingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            SALVAR CONFIGURAÇÃO
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-red-500/10 rounded-2xl flex items-center justify-center border border-red-500/20">
              <Youtube className="w-6 h-6 text-red-500" />
            </div>
            <div>
              <p className="text-xs font-black text-zinc-500 uppercase tracking-widest">Inscritos no Canal</p>
              <p className="text-2xl font-black text-white">{stats.totalSubscribers.toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-500">
            <TrendingUp className="w-4 h-4 text-lime-500" />
            <span>Crescimento orgânico</span>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-lime-500/10 rounded-2xl flex items-center justify-center border border-lime-500/20">
              <Users className="w-6 h-6 text-lime-500" />
            </div>
            <div>
              <p className="text-xs font-black text-zinc-500 uppercase tracking-widest">Membros App</p>
              <p className="text-2xl font-black text-white">{stats.totalCommunityMembers.toLocaleString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-500">
            <BarChart2 className="w-4 h-4 text-blue-500" />
            <span>{((stats.totalCommunityMembers / stats.totalSubscribers) * 100).toFixed(1)}% de conversão</span>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center border border-blue-500/20">
              <TrendingUp className="w-6 h-6 text-blue-500" />
            </div>
            <div>
              <p className="text-xs font-black text-zinc-500 uppercase tracking-widest">Visualizações</p>
              <p className="text-2xl font-black text-white">{stats.channelViews.toLocaleString()}</p>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center border border-purple-500/20">
              <BarChart2 className="w-6 h-6 text-purple-500" />
            </div>
            <div>
              <p className="text-xs font-black text-zinc-500 uppercase tracking-widest">Vídeos</p>
              <p className="text-2xl font-black text-white">{stats.videoCount.toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Subscribers List */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
        <div className="p-8 border-b border-zinc-800 bg-zinc-950 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-black text-white flex items-center gap-3">
              <Youtube className="w-6 h-6 text-red-500" />
              INSCRITOS DO CANAL
            </h3>
            <p className="text-zinc-500 text-sm mt-1">Lista de pessoas inscritas no Gameslandia X</p>
          </div>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input 
              type="text" 
              placeholder="Buscar inscrito..."
              className="bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-lime-500 transition-all w-full md:w-64"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-12 h-12 border-4 border-lime-500/20 border-t-lime-500 rounded-full animate-spin" />
          </div>
        ) : !localStorage.getItem('youtube_access_token') ? (
          <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
            <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20">
              <Youtube className="w-10 h-10 text-red-500" />
            </div>
            <div className="space-y-2">
              <h4 className="text-white font-bold">Sessão do YouTube Necessária</h4>
              <p className="text-zinc-500 text-sm max-w-xs mx-auto">
                Para visualizar a lista de inscritos em tempo real, você precisa estar autenticado com sua conta do YouTube.
              </p>
            </div>
            <button 
              onClick={handleYouTubeLogin}
              className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-all flex items-center gap-2 shadow-lg shadow-red-600/20"
            >
              <LogIn className="w-4 h-4" />
              CONECTAR COM YOUTUBE
            </button>
          </div>
        ) : subscribers.length > 0 ? (
          <div className="overflow-x-auto">
            {myChannel && (
              <div className="px-8 py-4 bg-zinc-950/50 border-b border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={myChannel.photo} alt={myChannel.title} className="w-6 h-6 rounded-full border border-zinc-800" />
                  <p className="text-xs text-zinc-400">
                    Logado como: <span className="text-white font-bold">{myChannel.title}</span>
                  </p>
                </div>
                <p className="text-[10px] text-zinc-500 italic">
                  * Apenas inscritos com perfil público são visíveis.
                </p>
              </div>
            )}
            <table className="w-full text-left">
              <thead>
                <tr className="bg-zinc-950 border-b border-zinc-800">
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Inscrito</th>
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest">Data da Inscrição</th>
                  <th className="px-8 py-4 text-xs font-black text-zinc-500 uppercase tracking-widest text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {subscribers.map((sub, index) => (
                  <tr key={index} className="hover:bg-zinc-800/50 transition-colors group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <img 
                          src={sub.snippet.thumbnails.default.url} 
                          alt={sub.snippet.title} 
                          className="w-10 h-10 rounded-xl border border-zinc-800"
                          referrerPolicy="no-referrer"
                        />
                        <span className="text-white font-bold">{sub.snippet.title}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className="text-sm text-zinc-500">
                        {new Date(sub.snippet.publishedAt).toLocaleDateString('pt-BR')}
                      </span>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <a 
                        href={`https://www.youtube.com/channel/${sub.snippet.resourceId.channelId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:border-lime-500 transition-all"
                      >
                        Ver Canal
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-20 text-center space-y-4">
            <div className="w-16 h-16 bg-zinc-950 border border-zinc-800 rounded-2xl flex items-center justify-center mx-auto">
              <Youtube className="w-8 h-8 text-zinc-800" />
            </div>
            <div className="space-y-2">
              <p className="text-white font-bold">Nenhum inscrito visível</p>
              <div className="text-zinc-500 text-sm max-w-xs mx-auto space-y-2">
                <p>Para ver a lista de inscritos, você precisa estar logado com a conta dona do canal.</p>
                {myChannel && (
                  <p className="text-xs bg-zinc-950 p-2 rounded-lg border border-zinc-800">
                    Você está logado como: <span className="text-white">{myChannel.title}</span>
                  </p>
                )}
                <p className="text-[10px] italic">
                  Nota: O YouTube só permite listar inscritos que configuraram seus perfis como "Públicos".
                </p>
              </div>
            </div>
            <button 
              onClick={handleYouTubeLogin}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-lg transition-all"
            >
              TROCAR CONTA
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
