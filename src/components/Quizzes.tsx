import React, { useState, useEffect } from 'react';
import { Gamepad2, Play, CheckCircle2, XCircle, Trophy, Clock, ChevronRight, ArrowLeft, Sparkles, Loader2, Youtube } from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType, serverTimestamp } from '../firebase';
import { collection, query, orderBy, onSnapshot, addDoc, doc, updateDoc, increment, getDocs, where, limit } from 'firebase/firestore';
import { Quiz, Question, QuizAttempt, UserProfile } from '../types';
import { getLatestVideos } from '../services/youtubeService';
import { GoogleGenAI, Type } from "@google/genai";

interface QuizzesProps {
  userProfile: UserProfile | null;
}

export const Quizzes: React.FC<QuizzesProps> = ({ userProfile }) => {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [userAttempts, setUserAttempts] = useState<Record<string, QuizAttempt>>({});
  const [isGenerating, setIsGenerating] = useState(false);

  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

  useEffect(() => {
    const q = query(collection(db, 'quizzes'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const quizzesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Quiz[];
      setQuizzes(quizzesData);
      
      // If no quizzes or very few, try to generate some if admin
      if (quizzesData.length < 5 && userProfile?.role === 'admin' && !isGenerating) {
        generateNewQuizzes();
      }
    });

    if (auth.currentUser) {
      const attemptsQ = query(collection(db, 'quiz_attempts'), where('uid', '==', auth.currentUser.uid));
      const unsubscribeAttempts = onSnapshot(attemptsQ, (snapshot) => {
        const attempts: Record<string, QuizAttempt> = {};
        snapshot.docs.forEach(doc => {
          const data = doc.data() as QuizAttempt;
          attempts[data.quizId] = data;
        });
        setUserAttempts(attempts);
      });
      return () => {
        unsubscribe();
        unsubscribeAttempts();
      };
    }

    return () => unsubscribe();
  }, [userProfile?.role]);

  const generateNewQuizzes = async () => {
    if (!GEMINI_API_KEY || isGenerating) return;
    setIsGenerating(true);

    try {
      const videos = await getLatestVideos(5);
      if (videos.length === 0) return;

      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const prompt = `Crie 3 quizzes de múltipla escolha baseados nos seguintes vídeos do canal Gameslandia X:
      ${videos.map(v => `- ID: ${v.id} | Título: ${v.title} | Descrição: ${v.description}`).join('\n')}
      
      Cada quiz deve ser associado a UM dos vídeos acima.
      Cada quiz deve ter:
      - videoId: O ID do vídeo correspondente.
      - Título chamativo relacionado ao vídeo (ex: "Desafio: ${videos[0].title}").
      - Descrição breve.
      - 3 a 5 perguntas com 4 opções cada.
      - xpReward de 100 a 200.
      
      IMPORTANTE: Você pode criar vários quizzes para o mesmo vídeo, mas as perguntas DEVEM ser diferentes e o título deve variar ligeiramente (ex: Parte 1, Parte 2, ou focos diferentes).
      
      Retorne um array JSON de objetos Quiz (sem o campo id e createdAt).`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                videoId: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                xpReward: { type: Type.NUMBER },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctOptionIndex: { type: Type.NUMBER }
                    },
                    required: ["text", "options", "correctOptionIndex"]
                  }
                }
              },
              required: ["videoId", "title", "description", "xpReward", "questions"]
            }
          }
        }
      });

      const newQuizzes = JSON.parse(response.text);
      for (const quiz of newQuizzes) {
        const video = videos.find(v => v.id === quiz.videoId);
        await addDoc(collection(db, 'quizzes'), {
          ...quiz,
          videoThumbnail: video?.thumbnail || '',
          createdAt: serverTimestamp()
        });
      }
    } catch (error) {
      console.error('Error generating quizzes:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const startQuiz = (quiz: Quiz) => {
    setActiveQuiz(quiz);
    setCurrentQuestionIndex(0);
    setScore(0);
    setShowResults(false);
  };

  const handleAnswer = (optionIndex: number) => {
    if (!activeQuiz) return;

    if (optionIndex === activeQuiz.questions[currentQuestionIndex].correctOptionIndex) {
      setScore(s => s + 1);
    }

    if (currentQuestionIndex + 1 < activeQuiz.questions.length) {
      setCurrentQuestionIndex(c => c + 1);
    } else {
      finishQuiz();
    }
  };

  const finishQuiz = async () => {
    if (!activeQuiz || !auth.currentUser) return;

    const finalScore = score;
    const totalQuestions = activeQuiz.questions.length;
    const isPassed = finalScore / totalQuestions >= 0.6; // Lowered to 60% for better UX
    const xpEarned = isPassed ? activeQuiz.xpReward : 0;

    try {
      // Save attempt first
      await addDoc(collection(db, 'quiz_attempts'), {
        uid: auth.currentUser.uid,
        quizId: activeQuiz.id,
        score: finalScore,
        xpEarned,
        timestamp: serverTimestamp()
      });

      // Add XP if passed
      if (xpEarned > 0) {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        // We don't rely on userProfile prop here to be safe
        await updateDoc(userRef, {
          xp: increment(xpEarned)
        });
        
        await addDoc(collection(db, 'xp_logs'), {
          uid: auth.currentUser.uid,
          amount: xpEarned,
          reason: `Conclusão do quiz: ${activeQuiz.title}`,
          timestamp: serverTimestamp()
        });

        // Also add a notification for the user
        await addDoc(collection(db, 'notifications'), {
          recipientUid: auth.currentUser.uid,
          senderUid: 'system',
          senderName: 'Gameslander',
          type: 'comment', // Using comment icon for XP gain
          postId: 'system',
          read: false,
          createdAt: serverTimestamp(),
          content: `Você ganhou ${xpEarned} XP ao completar o quiz: ${activeQuiz.title}!`
        });
      }
      
      setShowResults(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'quiz_attempts');
    }
  };

  const doneQuizzes = quizzes.filter(q => userAttempts[q.id]);
  const availableQuizzes = quizzes.filter(q => !userAttempts[q.id]);

  if (activeQuiz && !showResults) {
    const question = activeQuiz.questions[currentQuestionIndex];
    return (
      <div className="max-w-2xl mx-auto">
        <button 
          onClick={() => setActiveQuiz(null)}
          className="flex items-center gap-2 text-zinc-500 hover:text-white mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para Quizzes
        </button>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center justify-between mb-8">
            <span className="text-xs font-black text-lime-500 uppercase tracking-widest">Questão {currentQuestionIndex + 1} de {activeQuiz.questions.length}</span>
            <div className="w-32 h-2 bg-zinc-950 rounded-full overflow-hidden">
              <div 
                className="h-full bg-lime-500 transition-all duration-500" 
                style={{ width: `${((currentQuestionIndex + 1) / activeQuiz.questions.length) * 100}%` }}
              />
            </div>
          </div>

          <h3 className="text-2xl font-bold text-white mb-8 leading-tight">{question.text}</h3>

          <div className="grid grid-cols-1 gap-4">
            {question.options.map((option, idx) => (
              <button
                key={idx}
                onClick={() => handleAnswer(idx)}
                className="w-full text-left px-6 py-4 bg-zinc-950 border border-zinc-800 hover:border-lime-500 hover:bg-zinc-900 rounded-2xl text-zinc-300 font-medium transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span>{option}</span>
                  <ChevronRight className="w-4 h-4 text-zinc-700 group-hover:text-lime-500 transition-colors" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (showResults) {
    const isPassed = score / (activeQuiz?.questions.length || 1) >= 0.6;
    return (
      <div className="max-w-md mx-auto text-center">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-12 shadow-2xl">
          <div className={`inline-flex items-center justify-center w-24 h-24 rounded-full mb-8 ${isPassed ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
            {isPassed ? <Trophy className="w-12 h-12 text-green-500" /> : <XCircle className="w-12 h-12 text-red-500" />}
          </div>
          <h2 className="text-3xl font-black text-white mb-2">{isPassed ? 'PARABÉNS!' : 'NÃO FOI DESSA VEZ'}</h2>
          <p className="text-zinc-500 mb-8">Você acertou {score} de {activeQuiz?.questions.length} questões.</p>
          
          {isPassed && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 mb-8">
              <p className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-1">XP GANHO</p>
              <p className="text-4xl font-black text-yellow-500">+{activeQuiz?.xpReward}</p>
            </div>
          )}

          <button
            onClick={() => {
              setActiveQuiz(null);
              setShowResults(false);
            }}
            className="w-full py-4 bg-lime-500 hover:bg-lime-600 text-black font-black rounded-2xl transition-all shadow-lg shadow-lime-500/20"
          >
            VOLTAR AO INÍCIO
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Gamepad2 className="w-8 h-8 text-lime-500" />
            DESAFIOS GAMER
          </h2>
          <p className="text-zinc-500 font-medium">Teste seus conhecimentos e suba de nível</p>
        </div>
        {userProfile?.role === 'admin' && (
          <button 
            onClick={generateNewQuizzes}
            disabled={isGenerating}
            className="flex items-center gap-2 px-6 py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-bold rounded-xl border border-zinc-800 transition-all disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-lime-500" />}
            GERAR NOVOS
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Done Quizzes */}
        <div className="space-y-6">
          <h3 className="text-lg font-black text-white flex items-center gap-2 px-2">
            <CheckCircle2 className="w-5 h-5 text-green-500" />
            JÁ REALIZADOS
          </h3>
          <div className="space-y-4">
            {doneQuizzes.map((quiz) => {
              const attempt = userAttempts[quiz.id];
              return (
                <div key={quiz.id} className="bg-zinc-900/40 border border-zinc-800/50 rounded-2xl p-4 flex items-center gap-4 opacity-70">
                  <div className="w-12 h-12 bg-zinc-950 rounded-xl flex items-center justify-center border border-zinc-800 shrink-0 overflow-hidden">
                    {quiz.videoId ? (
                      <img 
                        src={quiz.videoThumbnail || `https://img.youtube.com/vi/${quiz.videoId}/mqdefault.jpg`} 
                        alt="" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Trophy className="w-5 h-5 text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{quiz.title}</h4>
                    <p className="text-[10px] font-black text-green-500 uppercase tracking-widest">Score: {attempt.score}/{quiz.questions.length}</p>
                  </div>
                </div>
              );
            })}
            {doneQuizzes.length === 0 && (
              <div className="p-8 text-center bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl">
                <p className="text-xs text-zinc-600 font-bold">Nenhum quiz concluído.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Available Quizzes */}
        <div className="lg:col-span-2 space-y-6">
          <h3 className="text-lg font-black text-white flex items-center gap-2 px-2">
            <Sparkles className="w-5 h-5 text-lime-500" />
            DESAFIOS DISPONÍVEIS
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {availableQuizzes.map((quiz) => (
              <div key={quiz.id} className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl hover:border-lime-500/30 transition-all group flex flex-col">
                <div className="p-6 space-y-4 flex-1">
                  <div className="flex items-center justify-between">
                    <div className="bg-lime-500/10 px-3 py-1 rounded-full border border-lime-500/20">
                      <span className="text-[10px] font-black text-lime-500 uppercase tracking-widest">{quiz.xpReward} XP</span>
                    </div>
                    <div className="flex items-center gap-2 text-zinc-500">
                      <Clock className="w-3 h-3" />
                      <span className="text-[10px] font-bold">5 min</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-black text-white mb-1 group-hover:text-lime-500 transition-colors line-clamp-1">{quiz.title}</h3>
                    <p className="text-zinc-400 text-xs leading-relaxed line-clamp-2">{quiz.description}</p>
                  </div>

                  <button
                    onClick={() => startQuiz(quiz)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-white text-black hover:bg-lime-500 rounded-xl font-black transition-all text-sm"
                  >
                    INICIAR
                    <Play className="w-3 h-3 fill-current" />
                  </button>
                </div>

                {quiz.videoId && (
                  <div className="px-6 py-4 bg-zinc-950 border-t border-zinc-800 flex items-center gap-3">
                    <div className="relative w-20 h-12 rounded-lg overflow-hidden border border-zinc-800 shrink-0">
                      <img 
                        src={quiz.videoThumbnail || `https://img.youtube.com/vi/${quiz.videoId}/mqdefault.jpg`} 
                        alt="Video thumbnail"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Youtube className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-0.5">VÍDEO RELACIONADO</p>
                      <a 
                        href={`https://youtube.com/watch?v=${quiz.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold text-zinc-400 hover:text-lime-500 truncate block transition-colors"
                      >
                        Assistir no YouTube
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {availableQuizzes.length === 0 && !isGenerating && (
              <div className="col-span-full p-12 text-center bg-zinc-900/50 border border-dashed border-zinc-800 rounded-3xl">
                <p className="text-zinc-500 font-bold">Todos os quizzes foram concluídos! Aguarde novos desafios.</p>
              </div>
            )}
            {isGenerating && (
              <div className="col-span-full p-12 text-center bg-zinc-900/50 border border-dashed border-zinc-800 rounded-3xl space-y-4">
                <Loader2 className="w-8 h-8 text-lime-500 animate-spin mx-auto" />
                <p className="text-zinc-500 font-bold animate-pulse">GERANDO NOVOS DESAFIOS BASEADOS NO CANAL...</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
