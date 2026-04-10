import axios from 'axios';
import { db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

const cleanId = (id: string) => {
  if (!id) return id;
  let trimmedId = id.trim();
  if (trimmedId.includes('youtube.com/') || trimmedId.includes('youtu.be/')) {
    const channelMatch = trimmedId.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
    const handleMatch = trimmedId.match(/\/(@[a-zA-Z0-9._-]+)/);
    const userMatch = trimmedId.match(/\/user\/([a-zA-Z0-9_-]+)/);
    const cMatch = trimmedId.match(/\/c\/([a-zA-Z0-9_-]+)/);
    if (channelMatch) return channelMatch[1];
    if (handleMatch) return handleMatch[1];
    if (userMatch) return userMatch[1];
    if (cMatch) return cMatch[1];
    if (trimmedId.includes('/@')) return '@' + trimmedId.split('/@')[1].split('/')[0].split('?')[0];
  }
  return trimmedId;
};

let API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || '';
let CHANNEL_ID = cleanId(import.meta.env.VITE_YOUTUBE_CHANNEL_ID || '');
let configLoaded = false;
let loadingConfigPromise: Promise<void> | null = null;

export const resetYouTubeConfig = () => {
  configLoaded = false;
  loadingConfigPromise = null;
  API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY || '';
  CHANNEL_ID = cleanId(import.meta.env.VITE_YOUTUBE_CHANNEL_ID || '');
};

export const loadYouTubeConfig = async () => {
  if (configLoaded) return;
  if (loadingConfigPromise) return loadingConfigPromise;
  
  loadingConfigPromise = (async () => {
    try {
      const configDoc = await getDoc(doc(db, 'config', 'youtube'));
      if (configDoc.exists()) {
        const data = configDoc.data();
        const key = (data.apiKey || '').trim();
        const channel = (data.channelId || '').trim();

        if (key) API_KEY = key;
        if (channel) CHANNEL_ID = cleanId(channel);
        configLoaded = true;
      }
    } catch (error) {
      console.error('Error loading YouTube config from Firestore:', error);
    } finally {
      loadingConfigPromise = null;
    }
  })();

  return loadingConfigPromise;
};

const resolveChannelId = async (id: string) => {
  if (!id) return id;
  let trimmedId = id.trim();
  
  // Handle full URLs with more robust regex
  if (trimmedId.includes('youtube.com/') || trimmedId.includes('youtu.be/')) {
    const channelMatch = trimmedId.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
    const handleMatch = trimmedId.match(/\/(@[a-zA-Z0-9._-]+)/);
    const userMatch = trimmedId.match(/\/user\/([a-zA-Z0-9_-]+)/);
    const cMatch = trimmedId.match(/\/c\/([a-zA-Z0-9_-]+)/);

    if (channelMatch) {
      trimmedId = channelMatch[1];
    } else if (handleMatch) {
      trimmedId = handleMatch[1];
    } else if (userMatch) {
      trimmedId = userMatch[1];
    } else if (cMatch) {
      trimmedId = cMatch[1];
    } else if (trimmedId.includes('/@')) {
      // Fallback for handle if regex missed it
      trimmedId = '@' + trimmedId.split('/@')[1].split('/')[0].split('?')[0];
    }
  }

  // If it's already a channel ID (starts with UC), return it
  if (trimmedId.startsWith('UC') && trimmedId.length >= 24) return trimmedId;
  
  // Check cache for resolved ID
  const cacheKey = `resolved_channel_${trimmedId}`;
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  // Detect if user swapped API Key and Channel ID
  if (trimmedId.startsWith('AIzaSy')) {
    throw new Error(`ERRO DE CONFIGURAÇÃO: O identificador "${trimmedId}" parece ser uma API Key, não um ID de canal. Você provavelmente inverteu os campos no Painel Admin.`);
  }

  console.log(`Resolving YouTube identifier: "${trimmedId}" (original: "${id}")`);

  // If it's a handle (starts with @) or just a name, try to find the ID
  try {
    // First try searching by handle/query
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&part=snippet&q=${encodeURIComponent(trimmedId)}&type=channel&maxResults=1`;
    const response = await axios.get(searchUrl);
    const channelId = response.data.items?.[0]?.id?.channelId;
    
    if (channelId) {
      console.log(`Successfully resolved ${trimmedId} to channel ID: ${channelId}`);
      setCachedData(cacheKey, channelId, 7 * 24 * 3600 * 1000); // Cache for 7 days
      return channelId;
    }

    // If search didn't work, maybe it's a username (old style)
    const userUrl = `https://www.googleapis.com/youtube/v3/channels?key=${API_KEY}&part=id&forUsername=${encodeURIComponent(trimmedId.replace('@', ''))}`;
    const userResponse = await axios.get(userUrl);
    const userChannelId = userResponse.data.items?.[0]?.id;
    
    if (userChannelId) {
      console.log(`Successfully resolved username ${trimmedId} to channel ID: ${userChannelId}`);
      setCachedData(cacheKey, userChannelId, 7 * 24 * 3600 * 1000); // Cache for 7 days
      return userChannelId;
    }
  } catch (error: any) {
    if (error.response?.status === 403) {
      const reason = error.response?.data?.error?.errors?.[0]?.reason;
      if (reason === 'quotaExceeded') {
        console.warn('Cota da API do YouTube excedida ao resolver ID. Usando identificador original como fallback.');
      } else {
        console.warn('Erro 403 ao resolver ID: A cota da API pode ter acabado ou a "YouTube Data API v3" não está ativada no Google Cloud Console.');
      }
    } else {
      console.warn(`Error resolving channel ID for ${trimmedId}:`, error.response?.data || error.message);
    }
  }
  
  return trimmedId;
};

const checkApiKey = async () => {
  if (!configLoaded) {
    await loadYouTubeConfig();
  }
  
  // AGGRESSIVE AUTO-FIX: If they are swapped (from Env or Firestore), swap them now
  if ((API_KEY && API_KEY.startsWith('UC')) || (CHANNEL_ID && CHANNEL_ID.startsWith('AIzaSy'))) {
    if (API_KEY.startsWith('UC') && CHANNEL_ID.startsWith('AIzaSy')) {
      console.warn('YouTube API Key and Channel ID are swapped. Swapping them back automatically.');
      const temp = API_KEY;
      API_KEY = CHANNEL_ID;
      CHANNEL_ID = temp;
    } else if (API_KEY.startsWith('UC') && !CHANNEL_ID.startsWith('UC')) {
      console.warn('API Key is a Channel ID. Swapping with Channel ID.');
      const temp = API_KEY;
      API_KEY = CHANNEL_ID;
      CHANNEL_ID = temp;
    } else if (CHANNEL_ID.startsWith('AIzaSy') && !API_KEY.startsWith('AIzaSy')) {
      console.warn('Channel ID is an API Key. Swapping with API Key.');
      const temp = API_KEY;
      API_KEY = CHANNEL_ID;
      CHANNEL_ID = temp;
    }
  }

  if (!API_KEY || API_KEY === 'undefined' || API_KEY.length < 10) {
    throw new Error('YouTube API Key não configurada ou inválida. Adicione VITE_YOUTUBE_API_KEY nos segredos (Settings > Secrets) ou no Painel Admin.');
  }

  if (API_KEY.startsWith('UC')) {
    throw new Error('A API Key configurada parece ser um Channel ID (começa com UC). Verifique se você não inverteu os campos no Painel Admin.');
  }
};

export const getApiKey = () => API_KEY;
export const getChannelId = () => CHANNEL_ID;

export const checkSubscription = async (accessToken: string) => {
  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    // VALIDATION: forChannelId MUST be a valid channel ID (starts with UC)
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`ERRO DE CONFIGURAÇÃO: O identificador "${resolvedId}" não pôde ser resolvido para um ID de canal válido do YouTube (que deve começar com "UC"). Verifique o Channel ID no Painel Admin.`);
    }

    // Cache subscription check for 1 hour per user
    const cacheKey = `sub_check_${resolvedId}_${accessToken.substring(0, 10)}`;
    
    if (checkQuotaStatus()) {
      const cached = getCachedData(cacheKey);
      if (cached !== null) return cached;
      return true; // Fallback to true during quota issues to not block users
    }

    const cached = getCachedData(cacheKey);
    if (cached !== null) return cached;

    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&forChannelId=${resolvedId}&mine=true&key=${API_KEY}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    const isSubscribed = response.data.items.length > 0;
    setCachedData(cacheKey, isSubscribed, 3600 * 1000); // Cache for 1 hour
    return isSubscribed;
  } catch (error: any) {
    // If it's a configuration error (swapped fields), a 403 (API disabled/Scope missing), a 400 (Bad Request), or a 401 (Unauthorized)
    // throw it so App.tsx can handle the admin bypass or re-auth via .catch()
    if (error.message?.includes('ERRO DE CONFIGURAÇÃO') || error.message?.includes('API Key') || 
        error.response?.status === 403 || error.response?.status === 400 || error.response?.status === 401) {
      
      if (error.response?.status === 403) {
        error.message = 'Erro 403 ao verificar inscrição: Verifique se o escopo youtube.readonly foi concedido e se a YouTube Data API v3 está habilitada no Google Cloud Console.';
      } else if (error.response?.status === 400) {
        const resolvedId = await resolveChannelId(CHANNEL_ID).catch(() => 'unknown');
        error.message = `Erro 400 ao verificar inscrição: Requisição inválida. Verifique se o Channel ID "${CHANNEL_ID}" (resolvido para "${resolvedId}") está correto no Painel Admin.`;
      } else if (error.response?.status === 401) {
        error.message = 'Erro 401: Sua sessão do YouTube expirou. Por favor, faça login novamente.';
      }
      throw error;
    }

    console.warn('Error checking subscription:', error);
    return false;
  }
};

const CACHE_PREFIX = 'yt_cache_';
const DEFAULT_TTL = 12 * 3600 * 1000; // 12 hours by default to save quota
let quotaExceededGlobal = false;
let quotaExceededTime = 0;

const getCachedData = (key: string) => {
  const cached = localStorage.getItem(CACHE_PREFIX + key);
  if (!cached) return null;
  
  try {
    const { data, expiry } = JSON.parse(cached);
    // If quota is exceeded, we return expired data as a fallback instead of failing
    // We also return expired data if it's within a "stale" period (e.g., 24 hours)
    const isStale = Date.now() > expiry;
    const isVeryOld = Date.now() > expiry + (24 * 3600 * 1000); // 24 hours past expiry

    if (isStale && !quotaExceededGlobal && isVeryOld) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return data;
  } catch (e) {
    return null;
  }
};

const setCachedData = (key: string, data: any, ttl = DEFAULT_TTL) => {
  const expiry = Date.now() + ttl;
  localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, expiry }));
};

const handleQuotaError = (error: any) => {
  if (error.response?.status === 403) {
    const reason = error.response?.data?.error?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded') {
      quotaExceededGlobal = true;
      quotaExceededTime = Date.now();
      console.warn('YouTube API Quota Exceeded. Switching to cache-only mode to keep the app functional.');
      return true;
    }
  }
  return false;
};

export const checkQuotaStatus = () => {
  if (quotaExceededGlobal) {
    // Reset quota status after 4 hours to try again (YouTube quota resets daily at midnight PT)
    if (Date.now() - quotaExceededTime > 4 * 3600 * 1000) {
      quotaExceededGlobal = false;
      return false;
    }
    return true;
  }
  return false;
};

export const clearYouTubeCache = () => {
  const keys = Object.keys(localStorage);
  keys.forEach(key => {
    if (key.startsWith(CACHE_PREFIX)) {
      localStorage.removeItem(key);
    }
  });
  quotaExceededGlobal = false;
};

export const getTopCommenters = async (maxVideos = 10, forceRefresh = false) => {
  const cacheKey = `top_commenters_v3_${maxVideos}_${CHANNEL_ID}`;
  
  // If quota exceeded, ALWAYS return cached data even if expired
  if (checkQuotaStatus()) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    return []; // Return empty if no cache
  }

  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`Não foi possível resolver o identificador "${CHANNEL_ID}" para um ID de canal válido.`);
    }

    // Reduced default maxVideos to save quota
    const videosToFetch = Math.min(maxVideos, 10);

    const videosResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=snippet,id&order=date&maxResults=${videosToFetch}&type=video`
    );
    
    const videoIds = videosResponse.data.items.map((item: any) => item.id.videoId);
    const commenterCounts: Record<string, { name: string; photo: string; count: number }> = {};

    for (const videoId of videoIds) {
      try {
        const commentsResponse = await axios.get(
          `https://www.googleapis.com/youtube/v3/commentThreads?key=${API_KEY}&videoId=${videoId}&part=snippet&maxResults=50`
        );
        
        commentsResponse.data.items.forEach((item: any) => {
          const author = item.snippet.topLevelComment.snippet;
          if (author.authorChannelId) {
            const authorId = author.authorChannelId.value;
            const authorName = author.authorDisplayName || '';
            const authorUrl = author.authorChannelUrl || '';
            
            // Filter out the channel owner and common admin names
            const isAdmin = 
              authorId === resolvedId || 
              authorName.toLowerCase().includes('gameslandia') || 
              authorName.toLowerCase().includes('admin') ||
              authorName.toLowerCase().includes('moderador') ||
              authorName.toLowerCase().includes('mod') ||
              authorName.toLowerCase().includes('suporte') ||
              authorName.toLowerCase().includes('equipe') ||
              authorUrl.includes(resolvedId);

            if (isAdmin) return;
            
            if (commenterCounts[authorId]) {
              commenterCounts[authorId].count++;
            } else {
              commenterCounts[authorId] = {
                name: author.authorDisplayName,
                photo: author.authorProfileImageUrl ? author.authorProfileImageUrl.replace(/=s\d+-c/, '=s512-c') : '',
                count: 1,
              };
            }
          }
        });
      } catch (commentError: any) {
        if (handleQuotaError(commentError)) break; // Stop if quota exceeded
        if (commentError.response?.status === 403) {
          console.warn(`Comentários desativados ou acesso negado para o vídeo ${videoId}.`);
        } else {
          console.error(`Erro ao buscar comentários para o vídeo ${videoId}:`, commentError);
        }
      }
    }

    const result = Object.values(commenterCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    
    // If we have results, cache them for a long time (24 hours for rankings)
    if (result.length > 0) {
      setCachedData(cacheKey, result, 24 * 3600 * 1000);
    }
    return result;
  } catch (error: any) {
    handleQuotaError(error);
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    throw error;
  }
};

export const getLatestVideos = async (maxResults = 5, forceRefresh = false) => {
  const cacheKey = `latest_videos_${maxResults}_${CHANNEL_ID}`;
  
  if (checkQuotaStatus()) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    return [];
  }

  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`Não foi possível resolver o identificador "${CHANNEL_ID}" para um ID de canal válido do YouTube (UC...).`);
    }

    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=snippet&order=date&maxResults=${maxResults}&type=video`
    );
    const result = response.data.items.map((item: any) => ({
      id: item.id.videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnail: item.snippet.thumbnails.high.url,
      channelTitle: item.snippet.channelTitle,
      publishedAt: item.snippet.publishedAt,
    }));

    setCachedData(cacheKey, result);
    return result;
  } catch (error: any) {
    handleQuotaError(error);
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    
    if (error.response?.status === 400) {
      console.error('Erro 400 ao buscar vídeos: Verifique se o Channel ID está correto (deve começar com UC).');
      throw new Error('ID do Canal inválido ou erro na requisição (400). Verifique as configurações no Painel Admin.');
    }
    console.error('Error fetching latest videos:', error.response?.data || error);
    throw error;
  }
};

export const getPopularVideos = async (maxResults = 5, forceRefresh = false) => {
  const cacheKey = `popular_videos_${maxResults}_${CHANNEL_ID}`;
  
  if (checkQuotaStatus()) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    return [];
  }

  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`Não foi possível resolver o identificador "${CHANNEL_ID}" para um ID de canal válido.`);
    }

    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=snippet&order=viewCount&maxResults=${maxResults}&type=video`
    );
    const result = response.data.items.map((item: any) => ({
      id: item.id.videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnail: item.snippet.thumbnails.high.url,
      channelTitle: item.snippet.channelTitle,
    }));

    setCachedData(cacheKey, result);
    return result;
  } catch (error: any) {
    handleQuotaError(error);
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    
    if (error.response?.status === 400) {
      console.error('Erro 400 ao buscar vídeos populares: Verifique se o Channel ID está correto.');
      throw new Error('ID do Canal inválido ou erro na requisição (400).');
    }
    console.error('Error fetching popular videos:', error.response?.data || error);
    throw error;
  }
};

export const getPlaylists = async (maxResults = 3, forceRefresh = false) => {
  const cacheKey = `playlists_${maxResults}_${CHANNEL_ID}`;
  
  if (checkQuotaStatus()) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    return [];
  }

  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`Não foi possível resolver o identificador "${CHANNEL_ID}" para um ID de canal válido.`);
    }

    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/playlists?key=${API_KEY}&channelId=${resolvedId}&part=snippet&maxResults=50`
    );
    const result = response.data.items.map((item: any) => ({
      id: item.id,
      title: item.snippet.title,
      thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.medium?.url || item.snippet.thumbnails.default?.url,
    }));

    setCachedData(cacheKey, result);
    return result;
  } catch (error: any) {
    handleQuotaError(error);
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    
    if (error.response?.status === 404) {
      console.error('Erro 404 ao buscar playlists: Canal não encontrado ou ID incorreto.');
      throw new Error('Canal não encontrado (404). Verifique o Channel ID no Painel Admin.');
    }
    console.error('Error fetching playlists:', error.response?.data || error);
    throw error;
  }
};

export const getMostCommentedVideos = async (maxResults = 5, forceRefresh = false) => {
  const cacheKey = `most_commented_videos_${maxResults}_${CHANNEL_ID}`;
  if (checkQuotaStatus()) return getCachedData(cacheKey) || [];
  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    const searchResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=id&order=date&maxResults=20&type=video`
    );
    const videoIds = searchResponse.data.items.map((item: any) => item.id.videoId).join(',');
    const statsResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/videos?key=${API_KEY}&id=${videoIds}&part=snippet,statistics`
    );

    const result = statsResponse.data.items
      .map((item: any) => ({
        id: item.id,
        title: item.snippet.title,
        description: item.snippet.description,
        thumbnail: item.snippet.thumbnails.high?.url,
        channelTitle: item.snippet.channelTitle,
        commentCount: parseInt(item.statistics.commentCount || '0'),
      }))
      .sort((a: any, b: any) => b.commentCount - a.commentCount)
      .slice(0, maxResults);

    setCachedData(cacheKey, result);
    return result;
  } catch (error) {
    console.error('Error fetching most commented videos:', error);
    return getCachedData(cacheKey) || [];
  }
};

export const getMostLikedVideos = async (maxResults = 5, forceRefresh = false) => {
  const cacheKey = `most_liked_videos_${maxResults}_${CHANNEL_ID}`;
  if (checkQuotaStatus()) return getCachedData(cacheKey) || [];
  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    const searchResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=id&order=date&maxResults=20&type=video`
    );
    const videoIds = searchResponse.data.items.map((item: any) => item.id.videoId).join(',');
    const statsResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/videos?key=${API_KEY}&id=${videoIds}&part=snippet,statistics`
    );

    const result = statsResponse.data.items
      .map((item: any) => ({
        id: item.id,
        title: item.snippet.title,
        description: item.snippet.description,
        thumbnail: item.snippet.thumbnails.high?.url,
        channelTitle: item.snippet.channelTitle,
        likeCount: parseInt(item.statistics.likeCount || '0'),
      }))
      .sort((a: any, b: any) => b.likeCount - a.likeCount)
      .slice(0, maxResults);

    setCachedData(cacheKey, result);
    return result;
  } catch (error) {
    console.error('Error fetching most liked videos:', error);
    return getCachedData(cacheKey) || [];
  }
};

export const getBestMonthlyComments = async (maxResults = 5, forceRefresh = false) => {
  const cacheKey = `best_monthly_comments_${maxResults}_${CHANNEL_ID}`;
  if (checkQuotaStatus()) return getCachedData(cacheKey) || [];
  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    const searchResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${resolvedId}&part=id&order=date&maxResults=5&type=video`
    );
    
    const allComments: any[] = [];
    for (const item of searchResponse.data.items) {
      const videoId = item.id.videoId;
      try {
        const commentsResponse = await axios.get(
          `https://www.googleapis.com/youtube/v3/commentThreads?key=${API_KEY}&videoId=${videoId}&part=snippet&maxResults=20&order=relevance`
        );
        
        commentsResponse.data.items.forEach((c: any) => {
          const comment = c.snippet.topLevelComment.snippet;
          const authorName = comment.authorDisplayName || '';
          const authorId = comment.authorChannelId?.value || '';
          
          // Basic admin filter
          const isAdmin = 
            authorId === resolvedId || 
            authorName.toLowerCase().includes('gameslandia') || 
            authorName.toLowerCase().includes('admin') ||
            authorName.toLowerCase().includes('moderador');

          if (!isAdmin) {
            allComments.push({
              id: c.id,
              authorName: comment.authorDisplayName,
              authorPhoto: comment.authorProfileImageUrl,
              text: comment.textDisplay,
              likeCount: comment.likeCount,
              publishedAt: comment.publishedAt,
              videoId: videoId
            });
          }
        });
      } catch (e) {
        console.warn(`Could not fetch comments for video ${videoId}`);
      }
    }

    const result = allComments
      .sort((a, b) => b.likeCount - a.likeCount)
      .slice(0, maxResults);

    setCachedData(cacheKey, result, 12 * 3600 * 1000); // 12h cache
    return result;
  } catch (error) {
    console.error('Error fetching best monthly comments:', error);
    return getCachedData(cacheKey) || [];
  }
};

export const getChannelStats = async (forceRefresh = false) => {
  const cacheKey = `channel_stats_${CHANNEL_ID}`;
  
  if (checkQuotaStatus()) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    return { subscriberCount: '0', viewCount: '0', videoCount: '0', hiddenSubscriberCount: false };
  }

  if (!forceRefresh) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  try {
    await checkApiKey();
    const resolvedId = await resolveChannelId(CHANNEL_ID);
    
    if (!resolvedId || !resolvedId.startsWith('UC')) {
      throw new Error(`Não foi possível resolver o identificador "${CHANNEL_ID}" para um ID de canal válido.`);
    }

    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${resolvedId}&key=${API_KEY}`
    );
    
    if (response.data.items?.[0]) {
      const result = response.data.items[0].statistics;
      setCachedData(cacheKey, result);
      return result;
    }
    return { subscriberCount: '0', viewCount: '0', videoCount: '0', hiddenSubscriberCount: false };
  } catch (error: any) {
    handleQuotaError(error);
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    
    // If it's a quota error, return default instead of throwing
    const reason = error.response?.data?.error?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded') {
      return { subscriberCount: '0', viewCount: '0', videoCount: '0', hiddenSubscriberCount: false };
    }
    
    console.error('Error fetching channel stats:', error.response?.data || error);
    throw error;
  }
};

export const getVideoDetails = async (videoId: string) => {
  try {
    await checkApiKey();
    const response = await axios.get(
      `https://www.googleapis.com/youtube/v3/videos?key=${API_KEY}&part=snippet&id=${videoId}`
    );
    return response.data.items?.[0]?.snippet || null;
  } catch (error) {
    console.error('Error fetching video details:', error);
    throw error;
  }
};

export const getSubscribers = async (accessToken: string) => {
  try {
    // 1. Get the authenticated user's channel info to verify ownership
    const channelResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );
    
    const myChannel = channelResponse.data.items?.[0];
    if (!myChannel) {
      throw new Error('Não foi possível encontrar um canal do YouTube para esta conta.');
    }

    // 2. Fetch subscribers
    // Note: This only returns subscribers who have made their subscriptions public.
    const subsResponse = await axios.get(
      `https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mySubscribers=true&maxResults=50`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );
    
    return {
      items: subsResponse.data.items || [],
      myChannel: {
        id: myChannel.id,
        title: myChannel.snippet.title,
        photo: myChannel.snippet.thumbnails.default.url
      }
    };
  } catch (error: any) {
    console.error('Error in getSubscribers:', error.response?.data || error.message);
    throw error;
  }
};
