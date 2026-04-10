import React, { useState, useEffect } from 'react';
import { Bell, Check, Trash2, MessageSquare, Heart, AtSign, Loader2 } from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType, serverTimestamp } from '../firebase';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, deleteDoc, writeBatch, getDocs } from 'firebase/firestore';
import { Notification } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'motion/react';

export const Notifications: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', auth.currentUser.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setNotifications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'notifications');
    }
  };

  const markAllAsRead = async () => {
    if (!auth.currentUser) return;
    const batch = writeBatch(db);
    notifications.filter(n => !n.read).forEach(n => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  };

  const deleteNotification = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'notifications');
    }
  };

  const clearAll = async () => {
    if (!auth.currentUser) return;
    const batch = writeBatch(db);
    notifications.forEach(n => {
      batch.delete(doc(db, 'notifications', n.id));
    });
    await batch.commit();
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'mention_post':
      case 'mention_comment':
        return <AtSign className="w-4 h-4 text-blue-500" />;
      case 'like':
        return <Heart className="w-4 h-4 text-red-500" />;
      case 'comment':
        return <MessageSquare className="w-4 h-4 text-lime-500" />;
      case 'comment_thread':
        return <MessageSquare className="w-4 h-4 text-blue-400" />;
      default:
        return <Bell className="w-4 h-4 text-zinc-400" />;
    }
  };

  const getMessage = (n: Notification) => {
    switch (n.type) {
      case 'mention_post':
        return 'mencionou você em uma postagem.';
      case 'mention_comment':
        return 'mencionou você em um comentário.';
      case 'like':
        return 'curtiu sua postagem.';
      case 'comment':
        return 'comentou na sua postagem.';
      case 'comment_thread':
        return 'também comentou em uma postagem que você participou.';
      default:
        return 'enviou uma notificação.';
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
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
          <Bell className="w-8 h-8 text-lime-500" />
          NOTIFICAÇÕES
        </h2>
        <div className="flex gap-2">
          <button 
            onClick={markAllAsRead}
            className="text-xs font-bold text-zinc-400 hover:text-white transition-colors flex items-center gap-1"
          >
            <Check className="w-3 h-3" />
            Lidas
          </button>
          <button 
            onClick={clearAll}
            className="text-xs font-bold text-zinc-400 hover:text-red-500 transition-colors flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Limpar
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <AnimatePresence mode="popLayout">
          {notifications.map((n) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`p-4 rounded-2xl border transition-all flex items-center gap-4 ${
                n.read 
                  ? 'bg-zinc-900/40 border-zinc-800/50 opacity-60' 
                  : 'bg-zinc-900 border-zinc-800 shadow-lg shadow-lime-500/5'
              }`}
              onClick={() => !n.read && markAsRead(n.id)}
            >
              <div className="relative">
                <img 
                  src={n.senderPhoto} 
                  alt="" 
                  className="w-10 h-10 rounded-xl border border-zinc-800"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute -bottom-1 -right-1 bg-zinc-950 p-1 rounded-full border border-zinc-800">
                  {getIcon(n.type)}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-zinc-300">
                  <span className="font-bold text-white">{n.senderName}</span> {getMessage(n)}
                </p>
                <p className="text-[10px] text-zinc-500 mt-1">
                  {formatDistanceToNow(n.createdAt.toDate(), { addSuffix: true, locale: ptBR })}
                </p>
              </div>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  deleteNotification(n.id);
                }}
                className="p-2 text-zinc-600 hover:text-red-500 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {notifications.length === 0 && (
          <div className="text-center py-20 bg-zinc-900/50 border border-dashed border-zinc-800 rounded-3xl">
            <Bell className="w-12 h-12 text-zinc-800 mx-auto mb-4" />
            <p className="text-zinc-500 font-medium">Tudo limpo por aqui!</p>
          </div>
        )}
      </div>
    </div>
  );
};
