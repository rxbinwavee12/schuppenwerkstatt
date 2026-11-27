import React from 'react';
import { motion } from 'framer-motion';
import { Home, Wrench, Refrigerator, Music, Users } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';

interface NavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const TABS = [
  { id: 'dashboard', icon: Home, label: 'Schuppen' },
  { id: 'garage', icon: Wrench, label: 'Fuhrpark' },
  { id: 'fridge', icon: Refrigerator, label: 'Kasse' },
  { id: 'sound', icon: Music, label: 'Sound' },
  { id: 'crew', icon: Users, label: 'Crew' },
];

export const Navigation: React.FC<NavProps> = ({ activeTab, setActiveTab }) => {
  return (
    <div className="absolute bottom-0 left-0 right-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/90 to-transparent pointer-events-none z-50">
      <div className="pointer-events-auto flex items-center justify-between bg-surface/80 backdrop-blur-xl border border-border p-2 rounded-2xl shadow-xl">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <motion.button
              key={tab.id}
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                if(!isActive) triggerHaptic('light');
                setActiveTab(tab.id);
              }}
              className="relative flex-1 py-3 flex flex-col items-center justify-center rounded-xl overflow-hidden"
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-accent-primary/10 rounded-xl"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
              <Icon
                size={24}
                className={`relative z-10 transition-colors duration-300 ${isActive ? 'text-accent-primary' : 'text-text-secondary'}`}
              />
              <span className={`text-[10px] mt-1 font-medium relative z-10 transition-colors duration-300 ${isActive ? 'text-accent-primary' : 'text-text-secondary'}`}>
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
