import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createNoise3D } from 'simplex-noise';
import { WindowState } from '../hooks/useEntanglement';

interface CanvasProps {
  myId: string;
  windows: Record<string, WindowState>;
  isEntangled: boolean;
}

export const Canvas: React.FC<CanvasProps> = ({ myId, windows, isEntangled }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const windowsRef = useRef(windows);
  const isEntangledRef = useRef(isEntangled);

  useEffect(() => {
    windowsRef.current = windows;
    isEntangledRef.current = isEntangled;
  }, [windows, isEntangled]);

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const scene = new THREE.Scene();

    // Use OrthographicCamera to map 1:1 with screen pixels
    const camera = new THREE.OrthographicCamera(
      0,
      window.screen.width,
      0,
      window.screen.height,
      0.1,
      1000
    );
    camera.position.z = 100;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(renderer.domElement);

    // Particles Setup
    const particleCount = 3000;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const targets = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    const screenW = window.screen.width;
    const screenH = window.screen.height;

    // Grid settings for Order mode
    const cols = 60;
    const rows = 50;
    const cellW = screenW / cols;
    const cellH = screenH / rows;

    for (let i = 0; i < particleCount; i++) {
      // Random initial positions
      positions[i * 3] = Math.random() * screenW;
      positions[i * 3 + 1] = Math.random() * screenH;
      positions[i * 3 + 2] = 0;

      // Initial velocities
      velocities[i * 3] = (Math.random() - 0.5) * 2;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 2;
      velocities[i * 3 + 2] = 0;

      // Target positions (Grid)
      const col = i % cols;
      const row = Math.floor(i / cols);
      targets[i * 3] = col * cellW + cellW / 2;
      targets[i * 3 + 1] = row * cellH + cellH / 2;
      targets[i * 3 + 2] = 0;

      // Colors
      colors[i * 3] = 0.8;
      colors[i * 3 + 1] = 0.8;
      colors[i * 3 + 2] = 0.8;

      // Sizes
      sizes[i] = Math.random() * 2 + 2;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const uniforms = {
      time: { value: 0 },
      isEntangled: { value: 0 },
      windowCenters: { value: [] as THREE.Vector2[] },
      windowCount: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        varying vec2 vUv;
        uniform float time;
        uniform float isEntangled;
        uniform vec2 windowCenters[10];
        uniform int windowCount;

        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          
          // Calculate distance to nearest window center
          float minDist = 10000.0;
          for(int i = 0; i < 10; i++) {
            if(i >= windowCount) break;
            float dist = distance(position.xy, windowCenters[i]);
            minDist = min(minDist, dist);
          }

          // Adjust size and color based on proximity and entanglement
          float proximityFactor = clamp(1.0 - (minDist / 500.0), 0.0, 1.0);
          
          if (isEntangled > 0.5) {
            // Order mode: Indigo/Blue glow near centers
            vColor = mix(vColor, vec3(0.4, 0.5, 1.0), proximityFactor * 0.8);
            gl_PointSize = size * (1.0 + proximityFactor * 1.5);
          } else {
            // Chaos mode: Rose/Red glow near centers
            vColor = mix(vColor, vec3(1.0, 0.3, 0.4), proximityFactor * 0.8);
            gl_PointSize = size * (1.0 + proximityFactor * 2.0);
          }

          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        
        void main() {
          // Circular particle with soft edge
          vec2 xy = gl_PointCoord.xy - vec2(0.5);
          float ll = length(xy);
          if (ll > 0.5) discard;
          
          // Subtle glow effect
          float alpha = (0.5 - ll) * 2.0;
          alpha = pow(alpha, 1.5); // softer falloff
          
          gl_FragColor = vec4(vColor, alpha * 0.8);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particles = new THREE.Points(geometry, material);
    scene.add(particles);

    // Tendrils (Lines between windows)
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.5,
      linewidth: 2,
    });
    const lineGeometry = new THREE.BufferGeometry();
    const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
    scene.add(lines);

    const noise3D = createNoise3D();
    let time = 0;

    const updateCamera = () => {
      camera.left = 0;
      camera.right = window.screen.width;
      camera.top = 0;
      camera.bottom = window.screen.height;
      camera.updateProjectionMatrix();

      camera.setViewOffset(
        window.screen.width,
        window.screen.height,
        window.screenX,
        window.screenY,
        window.innerWidth,
        window.innerHeight
      );
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const animate = () => {
      requestAnimationFrame(animate);
      time += 0.01;
      uniforms.time.value = time;

      updateCamera();

      const posAttribute = geometry.attributes.position;
      const posArray = posAttribute.array as Float32Array;
      const isEntangledNow = isEntangledRef.current;
      const currentWindows = windowsRef.current;
      
      uniforms.isEntangled.value = isEntangledNow ? 1 : 0;

      const windowList = Object.values(currentWindows) as WindowState[];
      
      // Update uniform window centers
      const centers: THREE.Vector2[] = [];
      for (let i = 0; i < Math.min(windowList.length, 10); i++) {
        centers.push(new THREE.Vector2(windowList[i].centerX, windowList[i].centerY));
      }
      uniforms.windowCenters.value = centers;
      uniforms.windowCount.value = centers.length;

      // Update particles physics
      for (let i = 0; i < particleCount; i++) {
        const ix = i * 3;
        const iy = i * 3 + 1;

        if (isEntangledNow) {
          // Order Mode: Spring physics towards targets
          const tx = targets[ix];
          const ty = targets[iy];
          
          // Spring force
          const k = 0.02; // spring constant
          const damp = 0.85; // damping
          
          const fx = (tx - posArray[ix]) * k;
          const fy = (ty - posArray[iy]) * k;
          
          velocities[ix] = (velocities[ix] + fx) * damp;
          velocities[iy] = (velocities[iy] + fy) * damp;
          
          posArray[ix] += velocities[ix];
          posArray[iy] += velocities[iy];
          
          // Add slight breathing to grid
          posArray[ix] += Math.sin(time * 2 + i) * 0.2;
          posArray[iy] += Math.cos(time * 2 + i) * 0.2;
        } else {
          // Chaos Mode: Fluid dynamics with Perlin noise and inertia
          const x = posArray[ix];
          const y = posArray[iy];
          
          // Calculate noise field angle
          const noiseScale = 0.002;
          const angle = noise3D(x * noiseScale, y * noiseScale, time * 0.2) * Math.PI * 2;
          
          // Acceleration from noise field
          const force = 0.5;
          const ax = Math.cos(angle) * force;
          const ay = Math.sin(angle) * force;
          
          // Apply acceleration to velocity
          velocities[ix] += ax;
          velocities[iy] += ay;
          
          // Apply friction/damping
          const friction = 0.95;
          velocities[ix] *= friction;
          velocities[iy] *= friction;
          
          // Limit max speed
          const maxSpeed = 4.0;
          const speedSq = velocities[ix] * velocities[ix] + velocities[iy] * velocities[iy];
          if (speedSq > maxSpeed * maxSpeed) {
            const speed = Math.sqrt(speedSq);
            velocities[ix] = (velocities[ix] / speed) * maxSpeed;
            velocities[iy] = (velocities[iy] / speed) * maxSpeed;
          }
          
          // Update position
          posArray[ix] += velocities[ix];
          posArray[iy] += velocities[iy];

          // Wrap around screen
          if (posArray[ix] < 0) posArray[ix] = screenW;
          if (posArray[ix] > screenW) posArray[ix] = 0;
          if (posArray[iy] < 0) posArray[iy] = screenH;
          if (posArray[iy] > screenH) posArray[iy] = 0;
        }
      }
      posAttribute.needsUpdate = true;

      // Update Tendrils
      if (windowList.length > 1) {
        const linePositions: number[] = [];
        for (let i = 0; i < windowList.length; i++) {
          for (let j = i + 1; j < windowList.length; j++) {
            const w1 = windowList[i];
            const w2 = windowList[j];
            linePositions.push(w1.centerX, w1.centerY, 0);
            linePositions.push(w2.centerX, w2.centerY, 0);
          }
        }
        lineGeometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(linePositions, 3)
        );
        lines.visible = true;
        
        // Change color based on entanglement
        lineMaterial.color.setHex(isEntangledNow ? 0x4f46e5 : 0xf43f5e); // indigo-600 vs rose-500
      } else {
        lines.visible = false;
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      updateCamera();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 pointer-events-none" />;
};
