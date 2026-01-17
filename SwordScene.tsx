import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HandData } from './types';

const COUNT = 1200;
const DUMMY = new THREE.Object3D();
const TEMP_POS = new THREE.Vector3();

// Define the Spirit Beast Configurations
export const SPIRITS = [
  {
    name: "Green Wood (Dragon)", 
    color: "#4ade80", 
    emissive: "#166534",
    geometry: new THREE.ConeGeometry(0.04, 0.8, 4), 
    scale: [1, 1, 1] as [number, number, number],
  },
  {
    name: "Golden Sword (Tiger)",
    color: "#fcd34d", 
    emissive: "#b45309",
    geometry: new THREE.BoxGeometry(0.05, 0.7, 0.05),
    scale: [1.2, 1.2, 1.2] as [number, number, number],
  },
];

interface SwordSceneProps {
  handData: HandData;
  spiritIndex: number;
}

export function SwordScene({ handData, spiritIndex }: SwordSceneProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  
  // Track movement history for the "Dragon Trail"
  const pathHistory = useRef<THREE.Vector3[]>([]);
  const MAX_HISTORY = 60; // Slightly shorter tail for faster updates

  // Track the "Flying Shield" projectile state
  const flyState = useRef({
    active: false,
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
  });

  const spirit = SPIRITS[spiritIndex % SPIRITS.length];

  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(spirit.color),
      emissive: new THREE.Color(spirit.emissive),
      emissiveIntensity: 3,
      metalness: 0.8,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
  }, [spirit]);

  // Static attributes for different formations
  const particles = useMemo(() => {
    return new Array(COUNT).fill(0).map((_, i) => {
        // Fibonacci Sphere coordinates for Shield
        const phi = Math.acos( -1 + ( 2 * i ) / COUNT );
        const theta = Math.sqrt( COUNT * Math.PI ) * phi;
        const sx = Math.sin(phi) * Math.cos(theta);
        const sy = Math.sin(phi) * Math.sin(theta);
        const sz = Math.cos(phi);

        return {
          pos: new THREE.Vector3((Math.random()-0.5)*30, (Math.random()-0.5)*30, -10),
          vel: new THREE.Vector3(),
          phase: Math.random() * Math.PI * 2,
          // Shield data
          spherePos: new THREE.Vector3(sx, sy, sz), 
          // Rain data (Grid)
          rainX: (Math.random() - 0.5) * 50,
          rainY: Math.random() * 20 + 5,
          rainSpeed: 0.3 + Math.random() * 0.4, // Faster rain
        };
    });
  }, []);

  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.getElapsedTime();

    // 1. Calculate Hand Position (Increased sensitivity multiplier)
    const tx = (handData.x - 0.5) * 28; 
    const ty = -(handData.y - 0.5) * 20; 
    const tz = -handData.z * 15; 
    const handPos = new THREE.Vector3(tx, ty, tz);

    // 2. Projectile Logic (Swipe)
    const SWIPE_THRESHOLD = 2.5; // Lower threshold = easier to trigger
    const PROJECTILE_SPEED = 45.0; // Much faster projectile

    if (flyState.current.active) {
       flyState.current.pos.addScaledVector(flyState.current.vel, 0.04);
       if (flyState.current.pos.length() > 80 || (handData.isPresent && handData.gesture !== 'shield')) {
         flyState.current.active = false;
       }
    } else if (handData.isPresent && handData.gesture === 'shield') {
       const speed = Math.hypot(handData.vx, handData.vy);
       if (speed > SWIPE_THRESHOLD) {
           flyState.current.active = true;
           flyState.current.pos.copy(handPos);
           const dir = new THREE.Vector3(handData.vx, -handData.vy, -0.2).normalize();
           flyState.current.vel.copy(dir).multiplyScalar(PROJECTILE_SPEED);
       }
    }

    // 3. Update Path History (Dragon)
    if (handData.isPresent) {
      pathHistory.current.unshift(handPos.clone());
    } else {
      if (pathHistory.current.length > 0) {
        const last = pathHistory.current[0].clone();
        last.y += Math.sin(time) * 0.1; 
        pathHistory.current.unshift(last);
      }
    }
    if (pathHistory.current.length > MAX_HISTORY) pathHistory.current.length = MAX_HISTORY;
    if (pathHistory.current.length === 0) pathHistory.current.push(new THREE.Vector3(0,0,-10));

    // 4. MAIN PARTICLE LOOP
    particles.forEach((p, i) => {
      let dest = TEMP_POS.set(0,0,0);
      let activeLerp = 0.15; // Increased base responsiveness
      let targetLookAt: THREE.Vector3 | null = null;
      let targetScale = 1.0;
      
      const gesture = handData.isPresent ? handData.gesture : 'idle';
      const isProjectile = flyState.current.active;

      // --- A. DRAGON (Sword Finger) ---
      if (gesture === 'dragon' && !isProjectile) {
         const trailLength = pathHistory.current.length;
         const flowIndex = (i + time * 800) % COUNT; // Faster flow
         const normalizedPos = flowIndex / COUNT;
         
         const pathIdx = normalizedPos * (trailLength - 1);
         const i1 = Math.floor(pathIdx);
         const i2 = Math.min(i1 + 1, trailLength - 1);
         const ratio = pathIdx - i1;

         if (pathHistory.current[i1] && pathHistory.current[i2]) {
             dest.lerpVectors(pathHistory.current[i1], pathHistory.current[i2], ratio);
             
             const radius = 0.4 + Math.sin(normalizedPos * Math.PI) * 1.5;
             const angle = normalizedPos * 30 + time * 12; // Faster spin
             
             const tan = new THREE.Vector3().subVectors(pathHistory.current[i1], pathHistory.current[i2]).normalize();
             const up = new THREE.Vector3(0,1,0);
             let right = new THREE.Vector3().crossVectors(tan, up).normalize();
             if (right.lengthSq() < 0.001) right.set(1,0,0);
             const realUp = new THREE.Vector3().crossVectors(right, tan);

             dest.addScaledVector(right, Math.cos(angle) * radius);
             dest.addScaledVector(realUp, Math.sin(angle) * radius);
             
             targetLookAt = dest.clone().add(tan);
         }
         activeLerp = 0.6; // High responsiveness for Dragon
      }

      // --- B. SHIELD (Open Hand / Projectile) ---
      else if (gesture === 'shield' || isProjectile) {
          const center = isProjectile ? flyState.current.pos : handPos;
          const r = 5.0; 
          const rotSpeed = isProjectile ? 15.0 : 2.0;
          const theta = time * rotSpeed;
          
          const sx = p.spherePos.x * Math.cos(theta) - p.spherePos.z * Math.sin(theta);
          const sz = p.spherePos.x * Math.sin(theta) + p.spherePos.z * Math.cos(theta);
          const sy = p.spherePos.y;

          dest.set(sx * r, sy * r, sz * r).add(center);

          const normal = new THREE.Vector3(sx, sy, sz).normalize();
          targetLookAt = dest.clone().add(normal);

          activeLerp = isProjectile ? 0.3 : 0.2; // Snappier shield
      }

      // --- C. VORTEX (Fist) ---
      else if (gesture === 'vortex') {
          const radius = 2.0 + (i % 50) * 0.1;
          const angle = time * (4 + (i%5)*0.5) + p.phase; // Faster spin
          
          dest.set(
              Math.cos(angle) * radius,
              Math.sin(angle) * radius,
              (Math.random()-0.5) * 2
          ).add(handPos);

          const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
          const radial = new THREE.Vector3(-Math.cos(angle), -Math.sin(angle), 0);
          targetLookAt = dest.clone().add(tangent.multiplyScalar(3).add(radial));
          
          activeLerp = 0.08;
      }

      // --- D. RAIN (Rock Sign) ---
      else if (gesture === 'rain') {
          const domainY = 30;
          const yOffset = (time * 15 * p.rainSpeed + p.phase * 5) % domainY; // Faster rain
          const y = 15 - yOffset; 
          
          dest.set(p.rainX, y, -5 + (i%5));
          targetLookAt = dest.clone().add(new THREE.Vector3(0, -1, 0));
          activeLerp = 0.2;
      }

      // --- E. IDLE ---
      else {
        dest.set(
          Math.sin(time * 0.2 + p.phase) * 12,
          Math.cos(time * 0.3 + p.phase) * 8,
          -15 + Math.sin(time * 0.5 + i) * 2
        );
        activeLerp = 0.05;
        targetLookAt = dest.clone().add(new THREE.Vector3(Math.cos(time), Math.sin(time), 0));
      }

      // INTEGRATION - increased physics speed
      p.vel.lerp(new THREE.Vector3().subVectors(dest, p.pos), activeLerp);
      p.pos.add(p.vel.multiplyScalar(0.65)); // Increased velocity scalar (was 0.4)

      DUMMY.position.copy(p.pos);
      if (targetLookAt) DUMMY.lookAt(targetLookAt);
      DUMMY.rotateX(Math.PI / 2);
      DUMMY.scale.setScalar(targetScale * (spirit.scale[0]));
      DUMMY.updateMatrix();
      meshRef.current.setMatrixAt(i, DUMMY.matrix);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[spirit.geometry, material, COUNT]} />
  );
}