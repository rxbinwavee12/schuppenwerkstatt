import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Power, MessageCircle, CheckCircle2, Circle } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';
import { useAppContext } from '../context/AppContext';

export default function DashboardPage() {
  const { isSchuppenOpen, setSchuppenOpen } = useAppContext();
  const [activity, setActivity] = useState('Vergaser abstimmen & Spezi vernichten');
  const [todos, setTodos] = useState([
    { id: 1, text: 'Bremsenreiniger kaufen', done: false },
    { id: 2, text: 'Altöl wegbringen', done: true },
  ]);

  const toggleSchuppen = () => {
    triggerHaptic(isSchuppenOpen ? 'warning' : 'success');
    setSchuppenOpen(!isSchuppenOpen);
  };

  const shareToWhatsApp = () => {
    const text = encodeURIComponent(`🚨 Schuppen ist ${isSchuppenOpen ? 'OFFEN' : 'ZU'}!\nAktion: ${activity}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="p-4 space-y-6"
    >
      <header className="flex justify-between items-center py-2">
        <h1 className="font-display text-2xl font-bold tracking-wider">DASHBOARD</h1>
        <div className="w-10 h-10 rounded-full bg-accent-primary flex items-center justify-center text-white font-bold">
          ME
        </div>
      </header>

      {/* Hero Card */}
      <div className="bg-surface rounded-3xl p-6 border border-border shadow-sm relative overflow-hidden">
        {isSchuppenOpen && (
          <motion.div
            animate={{ opacity: [0.1, 0.3, 0.1] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="absolute -top-20 -right-20 w-64 h-64 bg-status-ok rounded-full blur-[100px]"
          />
        )}
        <div className="relative z-10 flex flex-col items-center">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={toggleSchuppen}
            className={`w-32 h-32 rounded-full flex items-center justify-center shadow-lg transition-colors duration-500 ${isSchuppenOpen ? 'bg-status-ok' : 'bg-surface-elevated'}`}
          >
            <Power size={48} className={isSchuppenOpen ? 'text-white' : 'text-text-secondary'} />
          </motion.button>

          <h2 className={`mt-6 font-display text-3xl font-bold tracking-widest ${isSchuppenOpen ? 'text-status-ok' : 'text-text-secondary'}`}>
            {isSchuppenOpen ? 'SCHUPPEN OFFEN' : 'SCHUPPEN ZU'}
          </h2>

          <input
            type="text"
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            className="mt-2 bg-transparent text-center text-text-secondary border-b border-border border-dashed focus:outline-none focus:border-accent-primary"
            placeholder="Was geht heute?"
          />

          <button
            onClick={shareToWhatsApp}
            className="mt-6 flex items-center gap-2 px-6 py-3 bg-[#25D366]/10 text-[#25D366] rounded-full font-bold w-full justify-center"
          >
            <MessageCircle size={20} />
            In WhatsApp posten
          </button>
        </div>
      </div>

      {/* Pinnwand */}
      <div className="bg-surface rounded-2xl p-5 border border-border">
        <h3 className="font-display text-xl font-bold mb-4">TO-DOS & BESORGUNGEN</h3>
        <div className="space-y-3">
          {todos.map(todo => (
            <div
              key={todo.id}
              onClick={() => {
                triggerHaptic('light');
                setTodos(todos.map(t => t.id === todo.id ? {...t, done: !t.done} : t));
              }}
              className="flex items-center gap-3 p-3 bg-surface-elevated rounded-xl cursor-pointer"
            >
              {todo.done ? <CheckCircle2 className="text-status-ok" /> : <Circle className="text-text-secondary" />}
              <span className={`flex-1 ${todo.done ? 'line-through text-text-secondary' : 'text-text-primary'}`}>
                {todo.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
