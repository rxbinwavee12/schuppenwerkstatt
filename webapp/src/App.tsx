import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import { Navigation } from './components/Navigation';
import { SplashScreen } from './components/SplashScreen';

// Pages
import DashboardPage from './pages/DashboardPage';
import GaragePage from './pages/GaragePage';
import FridgePage from './pages/FridgePage';
import SoundPage from './pages/SoundPage';
import CrewPage from './pages/CrewPage';
import { triggerHaptic } from './utils/haptics';

function AppContent() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    // Hide splash screen after Capacitor initialization
    import('@capacitor/splash-screen').then(({ SplashScreen: CapSplash }) => {
      CapSplash.hide().catch(() => {});
    });
  }, []);

  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  return (
    <div className="flex flex-col h-full bg-background text-text-primary overflow-hidden relative">
      <div className="flex-1 overflow-y-auto no-scrollbar pt-[env(safe-area-inset-top)] pb-24">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {activeTab === 'dashboard' && <DashboardPage />}
            {activeTab === 'garage' && <GaragePage />}
            {activeTab === 'fridge' && <FridgePage />}
            {activeTab === 'sound' && <SoundPage />}
            {activeTab === 'crew' && <CrewPage />}
          </motion.div>
        </AnimatePresence>
      </div>
      <Navigation activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
