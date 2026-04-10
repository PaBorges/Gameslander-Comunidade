import React from 'react';
import { Layout, Trophy, Gamepad2, User as UserIcon, Bell, Crown, Menu } from 'lucide-react';

interface MobileNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  unreadCount: number;
}

export const MobileNav: React.FC<MobileNavProps> = ({ activeTab, setActiveTab, unreadCount }) => {
  const navItems = [
    { id: 'feed', icon: Layout, label: 'Feed' },
    { id: 'ranking', icon: Trophy, label: 'Ranking' },
    { id: 'quizzes', icon: Gamepad2, label: 'Quizzes' },
    { id: 'notifications', icon: Bell, label: 'Alertas', badge: unreadCount },
    { id: 'profile', icon: UserIcon, label: 'Perfil' },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800 lg:hidden z-[60] px-2 pb-safe">
      <div className="flex items-center justify-around h-16">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center gap-1 flex-1 h-full transition-all relative ${
              activeTab === item.id ? 'text-lime-500' : 'text-zinc-500'
            }`}
          >
            <div className="relative">
              <item.icon className={`w-5 h-5 ${activeTab === item.id ? 'fill-lime-500/10' : ''}`} />
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white text-[8px] font-black rounded-full flex items-center justify-center border-2 border-zinc-950">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-black uppercase tracking-tighter">{item.label}</span>
            {activeTab === item.id && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 bg-lime-500 rounded-full" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
