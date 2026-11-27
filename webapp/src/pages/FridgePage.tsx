import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Minus, CreditCard, History } from 'lucide-react';
import { Drink } from '../types';
import { triggerHaptic } from '../utils/haptics';

const DEMO_DRINKS: Drink[] = [
  { id: '1', name: 'Paulaner Spezi', stock: 8, minStock: 4, price: 1.5 },
  { id: '2', name: 'Sternburg', stock: 12, minStock: 6, price: 1.0 },
  { id: '3', name: 'Monster', stock: 2, minStock: 3, price: 2.0 },
];

export default function FridgePage() {
  const [drinks, setDrinks] = useState<Drink[]>(DEMO_DRINKS);
  const [balance, setBalance] = useState(-4.50);

  const updateStock = (id: string, delta: number) => {
    triggerHaptic(delta > 0 ? 'light' : 'medium');
    setDrinks(drinks.map(d => {
      if (d.id === id) {
        if (delta < 0 && d.stock > 0) setBalance(b => b - d.price);
        return { ...d, stock: Math.max(0, d.stock + delta) };
      }
      return d;
    }));
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 space-y-6">
      <header className="flex justify-between items-center py-2">
        <h1 className="font-display text-2xl font-bold tracking-wider">KÜHLSCHRANK & KASSE</h1>
      </header>

      {/* User Balance */}
      <div className="bg-gradient-to-br from-surface to-surface-elevated rounded-3xl p-6 border border-border shadow-sm flex items-center justify-between">
        <div>
          <span className="text-text-secondary text-sm font-bold">DEIN DECKEL</span>
          <div className={`font-display text-5xl font-bold mt-1 ${balance < 0 ? 'text-status-error' : 'text-status-ok'}`}>
            {balance.toFixed(2).replace('.', ',')} €
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button className="bg-surface text-text-primary p-3 rounded-xl border border-border shadow-sm flex justify-center"><CreditCard size={20} /></button>
          <button className="bg-surface text-text-primary p-3 rounded-xl border border-border shadow-sm flex justify-center"><History size={20} /></button>
        </div>
      </div>

      {/* Fridge Grid */}
      <div className="grid grid-cols-2 gap-4">
        {drinks.map(drink => (
          <div key={drink.id} className="bg-surface border border-border rounded-2xl p-4 flex flex-col items-center relative overflow-hidden">
            {drink.stock <= drink.minStock && (
              <div className="absolute top-0 right-0 bg-status-warn text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg">
                LEER!
              </div>
            )}
            <div className="w-16 h-24 bg-surface-elevated rounded-lg mb-4 flex items-end justify-center relative overflow-hidden">
              <motion.div
                className="absolute bottom-0 w-full bg-accent-primary/20"
                animate={{ height: `${(drink.stock / 20) * 100}%` }}
              />
              <span className="font-display font-bold text-2xl mb-2 relative z-10">{drink.stock}</span>
            </div>
            <h3 className="font-bold text-center mb-1">{drink.name}</h3>
            <span className="text-sm text-text-secondary mb-4">{drink.price.toFixed(2)} €</span>

            <div className="flex gap-2 w-full">
              <button
                onClick={() => updateStock(drink.id, -1)}
                className="flex-1 bg-surface-elevated py-2 rounded-lg flex justify-center items-center active:bg-border"
              >
                <Minus size={20} />
              </button>
              <button
                onClick={() => updateStock(drink.id, 1)}
                className="flex-1 bg-accent-primary/10 text-accent-primary py-2 rounded-lg flex justify-center items-center active:bg-accent-primary/30"
              >
                <Plus size={20} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
