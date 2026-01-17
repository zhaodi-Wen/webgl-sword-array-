import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HandData } from './types';

export function useHandTracking() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [handData, setHandData] = useState<HandData>({
    x: 0.5,
    y: 0.5,
    z: 0,
    vx: 0,
    vy: 0,
    dirX: 0,
    dirY: 1,
    gesture: 'idle',
    isPresent: false,
  });
  const [isReady, setIsReady] = useState(false);
  
  // Refs for velocity calculation
  const lastPos = useRef({ x: 0.5, y: 0.5, time: 0 });

  useEffect(() => {
    let landmarker: HandLandmarker | null = null;
    let animationFrameId: number;

    const setup = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.6, // Increased confidence threshold
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6
        });

        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          let stream: MediaStream;
          try {
            stream = await navigator.mediaDevices.getUserMedia({ 
              video: { 
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 60 } // Try for 60fps
              } 
            });
          } catch (err) {
            console.warn("Preferred camera constraints failed, falling back to default video.", err);
            stream = await navigator.mediaDevices.getUserMedia({ video: true });
          }
          
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.onloadedmetadata = () => {
              videoRef.current!.play();
              setIsReady(true);
              predict();
            };
          }
        }
      } catch (e) {
        console.error("Error initializing hand tracking:", e);
      }
    };

    const predict = () => {
      if (videoRef.current && landmarker && videoRef.current.readyState >= 2) {
        const startTime = performance.now();
        const results = landmarker.detectForVideo(videoRef.current, startTime);
        
        if (results.landmarks && results.landmarks.length > 0) {
          const landmarks = results.landmarks[0];
          
          // --- Position Calculation ---
          const wrist = landmarks[0];
          const middleMCP = landmarks[9];

          // Center of palm approximation
          const centerX = (wrist.x + middleMCP.x) / 2;
          const centerY = (wrist.y + middleMCP.y) / 2;
          const centerZ = (wrist.z + middleMCP.z) / 2;
          
          const normX = 1 - centerX;
          const normY = centerY;

          // --- Velocity Calculation ---
          const currTime = performance.now();
          const dt = (currTime - lastPos.current.time) / 1000;
          let vx = 0;
          let vy = 0;

          if (dt > 0 && dt < 0.1) {
             vx = (normX - lastPos.current.x) / dt;
             vy = (normY - lastPos.current.y) / dt;
          }

          lastPos.current = { x: normX, y: normY, time: currTime };

          // --- Improved Gesture Logic ---
          // Helper: Distance squared is faster
          const distSq = (a: any, b: any) => (a.x - b.x)**2 + (a.y - b.y)**2;
          
          // Check if finger is folded: Tip is closer to wrist than PIP (Proximal Joint)
          const isFingerFolded = (tipIdx: number, pipIdx: number) => {
             return distSq(landmarks[tipIdx], wrist) < distSq(landmarks[pipIdx], wrist);
          };

          // Check if finger is extended: Tip is farther from wrist than PIP
          const isFingerExtended = (tipIdx: number, pipIdx: number) => {
             return !isFingerFolded(tipIdx, pipIdx);
          };

          const indexExt = isFingerExtended(8, 6);
          const middleExt = isFingerExtended(12, 10);
          const ringExt = isFingerExtended(16, 14);
          const pinkyExt = isFingerExtended(20, 18);

          // We also use Thumb tip vs Index MCP to see if thumb is tucked, but mainly focus on fingers
          
          let gesture: HandData['gesture'] = 'shield';

          // 1. Vortex: Fist (All 4 fingers folded)
          if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
            gesture = 'vortex';
          } 
          // 2. Dragon: Sword Finger (Index + Middle Extended, Ring + Pinky Folded)
          else if (indexExt && middleExt && !ringExt && !pinkyExt) {
            gesture = 'dragon';
          }
          // Fallback Dragon: Just Index extended (often happens when middle curls slightly)
          else if (indexExt && !middleExt && !ringExt && !pinkyExt) {
             gesture = 'dragon';
          }
          // 3. Rain: Rock Sign (Index + Pinky Extended, Middle + Ring Folded)
          else if (indexExt && pinkyExt && !middleExt && !ringExt) {
            gesture = 'rain';
          }
          // 4. Shield: Default open hand (at least 3 fingers extended)
          else {
             // If most fingers are open, it's a shield
             const openCount = (indexExt?1:0) + (middleExt?1:0) + (ringExt?1:0) + (pinkyExt?1:0);
             if (openCount >= 3) {
                 gesture = 'shield';
             } else {
                 // Ambiguous states default to previous or shield, but let's stick to shield for stability
                 gesture = 'shield';
             }
          }

          // --- Direction ---
          const indexTip = landmarks[8];
          let dx = indexTip.x - wrist.x;
          let dy = indexTip.y - wrist.y;
          const len = Math.hypot(dx, dy) || 1;

          setHandData({
            x: normX,
            y: normY,
            z: centerZ,
            vx, 
            vy, 
            dirX: -dx/len, 
            dirY: dy/len, 
            gesture,
            isPresent: true,
          });
        } else {
          setHandData(prev => ({ ...prev, isPresent: false }));
        }
      }
      animationFrameId = requestAnimationFrame(predict);
    };

    setup();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (landmarker) landmarker.close();
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach(track => track.stop());
      }
    };
  }, []);

  return { videoRef, handData, isReady };
}