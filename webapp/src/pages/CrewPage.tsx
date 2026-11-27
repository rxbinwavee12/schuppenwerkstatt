import React from 'react';
import { motion } from 'framer-motion';
import { Settings, Share2, Download, MessageSquare, Image, Shield } from 'lucide-react';
import { useAppContext } from '../context/AppContext';

export default function CrewPage() {
  const { theme, setTheme } = useAppContext();

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 space-y-6">
      <header className="flex justify-between items-center py-2">
        <h1 className="font-display text-2xl font-bold tracking-wider">CREW & SYSTEM</h1>
      </header>

      {/* Social Links */}
      <div className="grid grid-cols-2 gap-3">
        <button className="bg-[#25D366]/10 border border-[#25D366]/20 text-[#25D366] p-4 rounded-2xl flex flex-col items-center justify-center gap-2">
          <MessageSquare size={28} />
          <span className="font-bold text-sm">WhatsApp</span>
        </button>
        <button className="bg-[#FFFC00]/20 border border-[#FFFC00]/30 text-[#D4D100] dark:text-[#FFFC00] p-4 rounded-2xl flex flex-col items-center justify-center gap-2">
          <Image size={28} />
          <span className="font-bold text-sm">Snapchat</span>
        </button>
      </div>

      {/* Settings */}
      <div className="bg-surface rounded-2xl border border-border overflow-hidden">
        <div className="p-4 border-b border-border flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Settings className="text-text-secondary" size={20}/>
            <span className="font-bold">Erscheinungsbild</span>
          </div>
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as any)}
            className="bg-surface-elevated border border-border rounded-lg px-3 py-1 text-sm outline-none"
          >
            <option value="system">System</option>
            <option value="dark">Nachtschicht</option>
            <option value="light">Tageslicht</option>
          </select>
        </div>

        <div className="p-4 border-b border-border flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Shield className="text-text-secondary" size={20}/>
            <span className="font-bold">Schuppen-Regeln</span>
          </div>
          <button className="text-accent-primary text-sm font-bold">Ansehen</button>
        </div>

        <div className="p-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Download className="text-text-secondary" size={20}/>
            <span className="font-bold">Backup (JSON)</span>
          </div>
          <button className="bg-surface-elevated px-3 py-1 rounded-lg text-sm border border-border">Export</button>
        </div>
      </div>

      <div className="text-center text-text-secondary text-xs mt-8">
        Schuppenwerkstatt v1.0.0<br/>Made with 🔧 & 🍺
      </div>
    </motion.div>
  );
}
