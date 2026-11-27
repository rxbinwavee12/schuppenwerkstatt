import React from 'react';
import { motion } from 'framer-motion';
import { Play, SkipForward, Volume2 } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';

const SOUNDS = [
  { id: 'horn', label: 'Hupe', color: 'bg-status-error' },
  { id: 'impact', label: 'Schlagschrauber', color: 'bg-surface-elevated' },
  { id: 'alarm', label: 'Bier-Alarm', color: 'bg-status-warn' },
  { id: 'rev', label: 'Begrenzer', color: 'bg-accent-primary' },
  { id: 'bass', label: 'Bass Drop', color: 'bg-surface-elevated' },
  { id: 'win', label: 'Erfolg', color: 'bg-status-ok' },
];

export default function SoundPage() {
  const playSound = (id: string) => {
    triggerHaptic('heavy');
    // Minimal Web Audio Synth Placeholder
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if(id === 'horn') { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(400, ctx.currentTime); }
    if(id === 'rev') { osc.type = 'square'; osc.frequency.setValueAtTime(100, ctx.currentTime); }

    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5);
    osc.stop(ctx.currentTime + 0.5);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 space-y-6">
      <header className="flex justify-between items-center py-2">
        <h1 className="font-display text-2xl font-bold tracking-wider">SOUND & VIBES</h1>
      </header>

      {/* Jukebox */}
      <div className="bg-surface rounded-3xl p-4 border border-border">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-16 h-16 bg-gradient-to-br from-accent-primary to-accent-secondary rounded-xl flex items-center justify-center text-white">
            <Volume2 size={32} />
          </div>
          <div>
            <span className="text-xs text-text-secondary font-bold tracking-wider">JETZT LÄUFT</span>
            <h3 className="font-bold text-lg leading-tight mt-1">Schuppen Abriss Mix</h3>
            <span className="text-sm text-accent-primary">Spotify Playlist</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="flex-1 bg-surface-elevated py-3 rounded-xl flex justify-center"><Play size={20}/></button>
          <button className="flex-1 bg-surface-elevated py-3 rounded-xl flex justify-center"><SkipForward size={20}/></button>
        </div>
      </div>

      {/* Soundboard */}
      <div>
        <h2 className="font-display text-xl font-bold mb-4">SOUNDBOARD</h2>
        <div className="grid grid-cols-2 gap-3">
          {SOUNDS.map(s => (
            <motion.button
              key={s.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => playSound(s.id)}
              className={`${s.color} h-24 rounded-2xl flex flex-col items-center justify-center border border-border shadow-sm`}
            >
              <span className={`font-display font-bold text-lg tracking-wider ${s.color.includes('surface') ? 'text-text-primary' : 'text-white'}`}>
                {s.label}
              </span>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
