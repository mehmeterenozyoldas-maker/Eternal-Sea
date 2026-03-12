import React from 'react';
import { StringCharacter } from './components/StringCharacter';
import { useEntanglement } from './hooks/useEntanglement';
import { ExternalLink, Maximize2, Minimize2 } from 'lucide-react';

export default function App() {
  const { myId, windows, isEntangled, toggleEntangled } = useEntanglement();

  const openTwin = () => {
    window.open(window.location.href, '_blank', 'width=800,height=600');
  };

  const windowCount = Object.keys(windows).length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      <StringCharacter myId={myId} windows={windows} isEntangled={isEntangled} />
      
      {/* UI Overlay */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-4 pointer-events-none">
        <div className="text-xs text-zinc-400 bg-zinc-900/50 px-4 py-2 rounded-full backdrop-blur-sm border border-zinc-800/50">
          Click and hold to attract strings. Open twin windows to see them interact.
        </div>
        
        <div className="flex items-center gap-4 bg-zinc-900/80 backdrop-blur-md border border-zinc-800 p-4 rounded-2xl shadow-2xl pointer-events-auto">
          <div className="flex flex-col items-center px-4">
            <span className="text-2xl font-mono text-emerald-400">{windowCount}</span>
            <span className="text-[10px] text-zinc-500 uppercase tracking-wider mt-1">Windows</span>
          </div>
          
          <div className="w-px h-12 bg-zinc-800"></div>
          
          <button
            onClick={openTwin}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-100 text-zinc-900 rounded-xl font-medium hover:bg-white transition-colors text-sm"
          >
            <ExternalLink size={16} />
            Open Twin
          </button>

          <div className="w-px h-12 bg-zinc-800"></div>

          <button
            onClick={toggleEntangled}
            className={`flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-medium transition-all duration-300 text-sm ${
              isEntangled 
                ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/20' 
                : 'bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
            }`}
          >
            {isEntangled ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {isEntangled ? 'Order' : 'Chaos'}
          </button>
        </div>
      </div>
    </div>
  );
}
