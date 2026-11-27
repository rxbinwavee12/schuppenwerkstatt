import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wrench, Plus, ChevronRight } from 'lucide-react';
import { Vehicle } from '../types';
import { triggerHaptic } from '../utils/haptics';

const DEMO_VEHICLES: Vehicle[] = [
  { id: '1', type: 'Moped', ownerId: '1', name: 'Simson S51', mileage: 12450, year: 1986, status: 'Läuft' },
  { id: '2', type: 'Auto', ownerId: '2', name: 'Golf 4 GTI', mileage: 215000, year: 2001, status: 'Baustelle' },
];

export default function GaragePage() {
  const [vehicles] = useState<Vehicle[]>(DEMO_VEHICLES);
  const [showMixCalc, setShowMixCalc] = useState(false);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 space-y-6">
      <header className="flex justify-between items-center py-2">
        <h1 className="font-display text-2xl font-bold tracking-wider">FUHRPARK</h1>
        <button className="w-10 h-10 rounded-full bg-surface-elevated flex items-center justify-center border border-border">
          <Plus size={24} className="text-accent-primary" />
        </button>
      </header>

      {/* Tools Section */}
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => { triggerHaptic('light'); setShowMixCalc(true); }}
          className="bg-accent-primary/10 border border-accent-primary/20 rounded-2xl p-4 flex flex-col items-center justify-center gap-2"
        >
          <div className="w-12 h-12 bg-accent-primary rounded-full flex items-center justify-center text-white">
            <span className="font-display font-bold">1:50</span>
          </div>
          <span className="font-bold text-accent-primary text-sm">Gemischrechner</span>
        </button>
        <button className="bg-surface border border-border rounded-2xl p-4 flex flex-col items-center justify-center gap-2">
          <div className="w-12 h-12 bg-surface-elevated rounded-full flex items-center justify-center text-text-primary">
            <Wrench size={24} />
          </div>
          <span className="font-bold text-text-primary text-sm">Übersetzung</span>
        </button>
      </div>

      {/* Vehicles List */}
      <div className="space-y-4">
        {vehicles.map((v) => (
          <div key={v.id} className="bg-surface rounded-2xl p-4 border border-border flex items-center gap-4">
            <div className="w-16 h-16 bg-surface-elevated rounded-xl flex items-center justify-center font-display font-bold text-xl">
              {v.type === 'Moped' ? '🏍️' : '🚗'}
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-lg">{v.name}</h3>
              <p className="text-sm text-text-secondary">{v.mileage.toLocaleString()} km • Bj. {v.year}</p>
              <div className="mt-2 inline-flex px-2 py-1 rounded text-xs font-bold bg-surface-elevated border border-border">
                {v.status}
              </div>
            </div>
            <ChevronRight className="text-text-secondary" />
          </div>
        ))}
      </div>

      {/* Demo Bottom Sheet for Calc */}
      <AnimatePresence>
        {showMixCalc && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
              onClick={() => setShowMixCalc(false)}
            />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 bg-surface rounded-t-3xl p-6 z-50 max-w-md mx-auto h-[70vh] shadow-2xl border-t border-border"
            >
              <div className="w-12 h-1.5 bg-border rounded-full mx-auto mb-6" />
              <h2 className="font-display text-2xl font-bold text-center mb-8">GEMISCH-RECHNER</h2>

              <div className="space-y-6">
                <div>
                  <label className="text-sm text-text-secondary mb-2 block">Benzin (Liter)</label>
                  <input type="number" defaultValue="5" className="w-full bg-surface-elevated text-2xl font-display p-4 rounded-xl text-center outline-none border border-border focus:border-accent-primary" />
                </div>
                <div className="flex justify-center gap-4">
                  {['1:25', '1:33', '1:40', '1:50'].map(r => (
                    <button key={r} className={`px-4 py-2 rounded-lg font-bold ${r === '1:50' ? 'bg-accent-primary text-white' : 'bg-surface-elevated text-text-primary border border-border'}`}>
                      {r}
                    </button>
                  ))}
                </div>
                <div className="mt-8 text-center">
                  <span className="text-sm text-text-secondary block">Benötigtes Öl</span>
                  <span className="font-display text-6xl font-bold text-accent-primary">100<span className="text-2xl text-text-primary ml-1">ml</span></span>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
