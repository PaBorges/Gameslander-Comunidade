import React from 'react';
import { Layout, Trophy, Gamepad2, User as UserIcon, MessageSquare, BookOpen, Settings, Shield, Bell, Crown } from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  role?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, role }) => {
  const menuItems = [
    { id: 'feed', icon: Layout, label: 'Feed Social' },
    { id: 'ranking', icon: Trophy, label: 'Ranking' },
    { id: 'memorial', icon: Crown, label: 'Memorial' },
    { id: 'quizzes', icon: Gamepad2, label: 'Quizzes' },
    { id: 'blog', icon: BookOpen, label: 'Blog' },
    { id: 'notifications', icon: Bell, label: 'Notificações' },
    { id: 'profile', icon: UserIcon, label: 'Perfil' },
  ];

  if (role === 'admin') {
    menuItems.push({ id: 'admin', icon: Shield, label: 'Admin' });
  }

  return (
    <aside className="fixed left-0 top-16 bottom-0 w-64 bg-zinc-950 border-r border-zinc-800 hidden lg:flex flex-col p-6 z-40">
      <div className="flex-1 space-y-2">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl font-bold transition-all ${
              activeTab === item.id
                ? 'bg-lime-500 text-black shadow-lg shadow-lime-500/20'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            <item.icon className="w-5 h-5" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="pt-6 border-t border-zinc-800 space-y-2">
        <button 
          onClick={() => setActiveTab('settings')}
          className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl font-bold transition-all ${
            activeTab === 'settings'
              ? 'bg-lime-500 text-black shadow-lg shadow-lime-500/20'
              : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span>Configurações</span>
        </button>
      </div>
    </aside>
  );
};
