import React, { useState } from 'react';
import { Settings as SettingsIcon, Bell, Shield, Eye, Database, Save, AlertCircle } from 'lucide-react';
import { UserProfile } from '../types';

interface SettingsProps {
  userProfile: UserProfile | null;
}

export const Settings: React.FC<SettingsProps> = ({ userProfile }) => {
  const [notifications, setNotifications] = useState(true);
  const [privacy, setPrivacy] = useState('public');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }, 1000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
          <SettingsIcon className="w-8 h-8 text-lime-500" />
          CONFIGURAÇÕES
        </h2>
        <p className="text-zinc-500 font-medium">Personalize sua experiência no Gameslander</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Notifications */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-xl space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center border border-blue-500/20">
                <Bell className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Notificações</h3>
                <p className="text-zinc-500 text-sm">Gerencie como você recebe alertas</p>
              </div>
            </div>

            <div className="space-y-4 pt-4">
              <label className="flex items-center justify-between p-4 bg-zinc-950 border border-zinc-800 rounded-2xl cursor-pointer hover:border-zinc-700 transition-all">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">Alertas de Novos Vídeos</p>
                  <p className="text-xs text-zinc-500">Receba avisos quando o canal postar</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={notifications} 
                  onChange={(e) => setNotifications(e.target.checked)}
                  className="w-6 h-6 rounded-lg bg-zinc-900 border-zinc-800 text-lime-500 focus:ring-lime-500 focus:ring-offset-zinc-950"
                />
              </label>

              <label className="flex items-center justify-between p-4 bg-zinc-950 border border-zinc-800 rounded-2xl cursor-pointer hover:border-zinc-700 transition-all">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">Ranking e XP</p>
                  <p className="text-xs text-zinc-500">Notificações sobre sua posição no ranking</p>
                </div>
                <input 
                  type="checkbox" 
                  defaultChecked
                  className="w-6 h-6 rounded-lg bg-zinc-900 border-zinc-800 text-lime-500 focus:ring-lime-500 focus:ring-offset-zinc-950"
                />
              </label>
            </div>
          </div>

          {/* Privacy */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-xl space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center border border-purple-500/20">
                <Eye className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Privacidade</h3>
                <p className="text-zinc-500 text-sm">Controle quem vê suas informações</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              <button 
                onClick={() => setPrivacy('public')}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  privacy === 'public' 
                    ? 'bg-lime-500/10 border-lime-500 text-lime-500' 
                    : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                }`}
              >
                <p className="font-bold mb-1">Perfil Público</p>
                <p className="text-[10px] uppercase tracking-widest font-black opacity-60">Todos podem ver seu XP</p>
              </button>
              <button 
                onClick={() => setPrivacy('private')}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  privacy === 'private' 
                    ? 'bg-lime-500/10 border-lime-500 text-lime-500' 
                    : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                }`}
              >
                <p className="font-bold mb-1">Perfil Privado</p>
                <p className="text-[10px] uppercase tracking-widest font-black opacity-60">Apenas você vê seu progresso</p>
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 px-8 py-4 bg-lime-500 hover:bg-lime-600 disabled:opacity-50 text-black font-black rounded-2xl transition-all shadow-xl shadow-lime-500/20"
            >
              {isSaving ? 'SALVANDO...' : saved ? 'SALVO COM SUCESSO!' : 'SALVAR ALTERAÇÕES'}
              {!isSaving && !saved && <Save className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div className="space-y-8">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2 mb-6">
              <Shield className="w-5 h-5 text-lime-500" />
              CONTA
            </h3>
            <div className="space-y-4">
              <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-1">E-MAIL CONECTADO</p>
                <p className="text-sm font-bold text-white truncate">{userProfile?.displayName || 'Conectado via Google'}</p>
              </div>
              <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-1">TIPO DE CONTA</p>
                <p className="text-sm font-bold text-white uppercase tracking-widest">{userProfile?.role === 'admin' ? 'Administrador' : 'Membro'}</p>
              </div>
            </div>
          </div>

          <div className="bg-red-500/10 border border-red-500/20 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-red-500">
              <AlertCircle className="w-5 h-5" />
              <h4 className="font-black text-sm uppercase tracking-widest">ZONA DE PERIGO</h4>
            </div>
            <p className="text-xs text-zinc-500 font-medium">A exclusão da conta é permanente e removerá todo seu XP e conquistas.</p>
            <button className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl transition-all text-xs">
              EXCLUIR MINHA CONTA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
