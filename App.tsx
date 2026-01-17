import React, { Suspense, useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Stars } from '@react-three/drei';
import { useHandTracking } from './useHandTracking';
import { SwordScene, SPIRITS } from './SwordScene';

export default function App() {
  const { videoRef, handData, isReady } = useHandTracking();
  const [spiritIndex, setSpiritIndex] = useState(0);
  const wasPresentRef = useRef(false);

  useEffect(() => {
    // Cycle spirit on hand re-entry
    if (handData.isPresent && !wasPresentRef.current) {
      setSpiritIndex(prev => (prev + 1) % SPIRITS.length);
    }
    wasPresentRef.current = handData.isPresent;
  }, [handData.isPresent]);

  const currentSpirit = SPIRITS[spiritIndex % SPIRITS.length];

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden font-mono">
      {/* 
        Hidden Video Element for Tracking Logic.
        We keep it in the DOM so MediaPipe can read the stream, 
        but use opacity-0 and z-index -1 to hide it from the user.
      */}
      <video 
        ref={videoRef} 
        className="absolute top-0 left-0 opacity-0 pointer-events-none -z-50" 
        playsInline 
        muted
        style={{ width: '1px', height: '1px' }} 
      />

      <div className="absolute inset-0 z-10">
        <Canvas camera={{ position: [0, 0, 20], fov: 50 }}>
          <color attach="background" args={['#020202']} />
          <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
          <ambientLight intensity={0.5} />
          <pointLight position={[10, 10, 10]} intensity={1.5} color={currentSpirit.color} />
          <pointLight position={[-10, -10, -10]} intensity={0.5} color="white" />
          <Suspense fallback={null}>
            <SwordScene handData={handData} spiritIndex={spiritIndex} />
            <Environment preset="city" />
          </Suspense>
        </Canvas>
      </div>

      {!isReady && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black text-white/50 text-xs tracking-widest">
          CALIBRATING SPIRIT ARRAY...
        </div>
      )}

      <div className="absolute bottom-10 left-0 right-0 z-20 flex flex-col items-center pointer-events-none">
        <div className="mb-6 text-center">
             <h2 className="text-xs uppercase tracking-[0.3em] text-white/40 mb-2">Formation Active</h2>
             <h1 className="text-5xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-br from-white via-gray-200 to-gray-500 drop-shadow-2xl"
                 style={{ 
                   filter: `drop-shadow(0 0 10px ${currentSpirit.color})`
                 }}>
               {currentSpirit.name}
             </h1>
        </div>
        
        <div className="flex gap-4 bg-black/40 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-2xl">
           {!handData.isPresent ? (
             <p className="text-white/60 animate-pulse px-4 py-2">Connect your spiritual sense (Raise Hand)</p>
           ) : (
             <>
               <ModeIcon active={handData.gesture === 'shield'} icon="✋" label="Shield" color={currentSpirit.color} />
               <ModeIcon active={handData.gesture === 'dragon'} icon="✌️" label="Dragon" color={currentSpirit.color} />
               <ModeIcon active={handData.gesture === 'rain'} icon="🤘" label="Rain" color={currentSpirit.color} />
               <ModeIcon active={handData.gesture === 'vortex'} icon="✊" label="Vortex" color={currentSpirit.color} />
             </>
           )}
        </div>
      </div>
    </div>
  );
}

function ModeIcon({ active, icon, label, color }: { active: boolean, icon: string, label: string, color: string }) {
  return (
    <div className={`flex flex-col items-center p-3 rounded-lg transition-all duration-300 ${active ? 'bg-white/10 scale-110 shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'opacity-30 scale-90'}`}>
      <span className="text-3xl mb-1 filter drop-shadow-lg">{icon}</span>
      <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: active ? color : 'white' }}>{label}</span>
    </div>
  );
}