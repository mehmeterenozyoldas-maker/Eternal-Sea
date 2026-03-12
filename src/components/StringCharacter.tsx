import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createNoise3D } from 'simplex-noise';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { WindowState } from '../hooks/useEntanglement';

interface StringCharacterProps {
  myId: string;
  windows: Record<string, WindowState>;
  isEntangled: boolean;
}

export const StringCharacter: React.FC<StringCharacterProps> = ({ myId, windows, isEntangled }) => {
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
    scene.background = new THREE.Color(0x050505);
    scene.fog = new THREE.FogExp2(0x050505, 0.02);

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 2, 10);

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(5, 10, 5);
    scene.add(dirLight);

    const pointLight1 = new THREE.PointLight(0x00ffff, 5, 20);
    pointLight1.position.set(-2, 3, 2);
    scene.add(pointLight1);

    const pointLight2 = new THREE.PointLight(0xff00ff, 5, 20);
    pointLight2.position.set(2, 3, 2);
    scene.add(pointLight2);

    // Post-Processing
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
    bloomPass.threshold = 0.2;
    bloomPass.strength = 1.5;
    bloomPass.radius = 0.5;
    composer.addPass(bloomPass);

    const bokehPass = new BokehPass(scene, camera, {
      focus: 10.0,
      aperture: 0.00005,
      maxblur: 0.01,
    });
    composer.addPass(bokehPass);

    // Procedural Humanoid Config
    const numStrings = 3000;
    const numSegments = 8;
    const segmentLength = 0.15;
    const totalInstances = numStrings * (numSegments - 1);

    const geometry = new THREE.CylinderGeometry(0.01, 0.002, 1, 5);
    geometry.translate(0, 0.5, 0); // Origin at base
    geometry.rotateX(Math.PI / 2); // Point along Z axis

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.8,
      emissive: 0x222222,
      emissiveIntensity: 0.5,
    });

    const instancedMesh = new THREE.InstancedMesh(geometry, material, totalInstances);
    instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(instancedMesh);

    // Interaction Indicators
    const indicatorGeo = new THREE.SphereGeometry(0.1, 16, 16);
    const indicatorMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    const indicatorMesh = new THREE.InstancedMesh(indicatorGeo, indicatorMat, 20); // Max 20 indicators
    indicatorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(indicatorMesh);

    // Initialize Strings
    const strings: { rootIdx: number; t: number; angle: number; radius: number }[] = [];
    const points: THREE.Vector3[][] = [];
    const oldPoints: THREE.Vector3[][] = [];

    const color = new THREE.Color();
    let instanceIdx = 0;

    for (let i = 0; i < numStrings; i++) {
      // Assign to a random body segment (0 to 13)
      const rootIdx = Math.floor(Math.random() * 14);
      const t = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 0.1 + 0.05; // Thickness of limb

      strings.push({ rootIdx, t, angle, radius });

      const stringPoints: THREE.Vector3[] = [];
      const stringOldPoints: THREE.Vector3[] = [];
      for (let j = 0; j < numSegments; j++) {
        stringPoints.push(new THREE.Vector3(0, 0, 0));
        stringOldPoints.push(new THREE.Vector3(0, 0, 0));
      }
      points.push(stringPoints);
      oldPoints.push(stringOldPoints);

      // Set colors
      for (let j = 0; j < numSegments - 1; j++) {
        const segT = j / (numSegments - 1);
        // Cyan to Magenta to Yellow
        color.setHSL((i / numStrings) * 0.3 + 0.5 + segT * 0.2, 1.0, 0.6);
        instancedMesh.setColorAt(instanceIdx++, color);
      }
    }
    instancedMesh.instanceColor!.needsUpdate = true;

    const noise3D = createNoise3D();
    const clock = new THREE.Clock();

    const dummy = new THREE.Object3D();
    const target = new THREE.Vector3();

    const characterPos = new THREE.Vector3(0, 0, 0);
    const characterVelocity = new THREE.Vector3(0, 0, 0);
    let animTime = 0;

    const animate = () => {
      requestAnimationFrame(animate);
      const time = clock.getElapsedTime();

      // Calculate interaction points from other windows and mouse
      const interactionPoints: { pos: THREE.Vector3; force: number; isMouse: boolean }[] = [];
      const currentWindows = windowsRef.current;
      
      let targetPos = new THREE.Vector3(0, 0, 0);
      let activeMousePos: THREE.Vector3 | null = null;
      let avgWindowPos = new THREE.Vector3();
      let windowCount = 0;

      Object.values(currentWindows).forEach(wObj => {
        const w = wObj as WindowState;
        // Window center interaction
        const localCX = w.centerX - window.screenX;
        const localCY = w.centerY - window.screenY;
        const ndcX = (localCX / window.innerWidth) * 2 - 1;
        const ndcY = -(localCY / window.innerHeight) * 2 + 1;
        const vec = new THREE.Vector3(ndcX, ndcY, 0.5);
        vec.unproject(camera);
        vec.sub(camera.position).normalize();
        const distance = -camera.position.z / vec.z;
        const pos = new THREE.Vector3().copy(camera.position).add(vec.multiplyScalar(distance));
        
        avgWindowPos.add(pos);
        windowCount++;

        if (w.id !== myId) {
          // Entangled = attract, Chaos = repel
          interactionPoints.push({ pos, force: isEntangledRef.current ? 0.02 : -0.05, isMouse: false });
        }

        // Mouse interaction (Hover and Click)
        const localMX = w.mouseX - window.screenX;
        const localMY = w.mouseY - window.screenY;
        
        // Only process if mouse is within this window or it's another window's mouse
        if (w.id !== myId || (localMX >= 0 && localMX <= window.innerWidth && localMY >= 0 && localMY <= window.innerHeight)) {
          const mNdcX = (localMX / window.innerWidth) * 2 - 1;
          const mNdcY = -(localMY / window.innerHeight) * 2 + 1;
          const mVec = new THREE.Vector3(mNdcX, mNdcY, 0.5);
          mVec.unproject(camera);
          mVec.sub(camera.position).normalize();
          const mDistance = -camera.position.z / mVec.z;
          const mPos = new THREE.Vector3().copy(camera.position).add(mVec.multiplyScalar(mDistance));
          
          if (w.isMouseDown) {
            // Mouse click attracts strongly
            interactionPoints.push({ pos: mPos, force: 0.15, isMouse: true });
            activeMousePos = mPos;
          } else {
            // Mouse hover repels subtly
            interactionPoints.push({ pos: mPos, force: -0.02, isMouse: true });
          }
        }
      });

      if (activeMousePos) {
        targetPos.copy(activeMousePos);
        targetPos.y -= 1.0;
      } else if (windowCount > 0) {
        avgWindowPos.divideScalar(windowCount);
        targetPos.copy(avgWindowPos);
        targetPos.y -= 1.0;
      }

      targetPos.z = 0;
      const oldPos = characterPos.clone();
      characterPos.lerp(targetPos, 0.02);
      characterVelocity.subVectors(characterPos, oldPos);
      
      const speed = characterVelocity.length();
      animTime += 0.016 * (1.0 + speed * 100.0); 
      const tAnim = animTime * 3.0;
      const cx = characterPos.x;
      const cy = characterPos.y;

      // Animate Humanoid Skeleton (Improved Motion Design)
      const walkCycle = Math.sin(tAnim);
      const walkCycleOffset = Math.sin(tAnim + Math.PI / 2); // Cosine
      
      // Pelvis bounce and sway
      const pelvisY = Math.sin(tAnim * 2) * 0.08 + 1.0 + cy;
      const pelvisX = Math.sin(tAnim) * 0.05 + cx;
      const pelvis = new THREE.Vector3(pelvisX, pelvisY, 0);
      
      // Spine rotation (anticipation and follow-through)
      const spineTwist = Math.sin(tAnim) * 0.15;
      const torso = new THREE.Vector3(pelvisX - spineTwist, pelvisY + 0.7, 0);
      
      // Head bob (delayed)
      const headBob = Math.sin(tAnim * 2 - 0.5) * 0.05;
      const head = new THREE.Vector3(pelvisX - spineTwist * 1.2, pelvisY + 1.2 + headBob, 0);

      // Shoulders with twist
      const shoulderL = new THREE.Vector3(-0.3 - spineTwist + cx, pelvisY + 0.6, spineTwist);
      const shoulderR = new THREE.Vector3(0.3 - spineTwist + cx, pelvisY + 0.6, -spineTwist);

      // Hips
      const hipL = new THREE.Vector3(-0.15 + pelvisX, pelvisY, 0);
      const hipR = new THREE.Vector3(0.15 + pelvisX, pelvisY, 0);

      // Arms (with elbow bend and follow-through)
      const armSwing = walkCycle;
      const elbowL = new THREE.Vector3(-0.4 - spineTwist + cx, pelvisY + 0.2, armSwing * 0.5);
      const handL = new THREE.Vector3(-0.4 - spineTwist + cx, pelvisY - 0.2, armSwing * 0.8 + 0.2 * Math.max(0, armSwing));

      const elbowR = new THREE.Vector3(0.4 - spineTwist + cx, pelvisY + 0.2, -armSwing * 0.5);
      const handR = new THREE.Vector3(0.4 - spineTwist + cx, pelvisY - 0.2, -armSwing * 0.8 + 0.2 * Math.max(0, -armSwing));

      // Legs (with knee lift)
      const legSwing = walkCycle;
      const kneeLiftL = Math.max(0, -legSwing) * 0.3;
      const kneeLiftR = Math.max(0, legSwing) * 0.3;
      
      const kneeL = new THREE.Vector3(-0.15 + pelvisX, pelvisY - 0.5 + kneeLiftL, -legSwing * 0.5);
      const footL = new THREE.Vector3(-0.15 + pelvisX, pelvisY - 1.0 + kneeLiftL * 0.5, -legSwing * 0.8 - 0.2);

      const kneeR = new THREE.Vector3(0.15 + pelvisX, pelvisY - 0.5 + kneeLiftR, legSwing * 0.5);
      const footR = new THREE.Vector3(0.15 + pelvisX, pelvisY - 1.0 + kneeLiftR * 0.5, legSwing * 0.8 - 0.2);

      const skeletonSegments = [
        [pelvis, torso], // 0
        [torso, head], // 1
        [torso, shoulderL], // 2
        [torso, shoulderR], // 3
        [shoulderL, elbowL], // 4
        [elbowL, handL], // 5
        [shoulderR, elbowR], // 6
        [elbowR, handR], // 7
        [pelvis, hipL], // 8
        [pelvis, hipR], // 9
        [hipL, kneeL], // 10
        [kneeL, footL], // 11
        [hipR, kneeR], // 12
        [kneeR, footR], // 13
      ];

      // Physics settings
      const gravity = new THREE.Vector3(0, -0.01, 0);
      const drag = isEntangledRef.current ? 0.8 : 0.95; // More drag when entangled to make it snap to order
      const turbulenceStrength = isEntangledRef.current ? 0.001 : 0.01; // More chaotic when not entangled

      // Update Indicator Mesh
      let indIdx = 0;
      for (const interaction of interactionPoints) {
        if (indIdx >= 20) break;
        dummy.position.copy(interaction.pos);
        
        // Pulse effect
        const scale = interaction.isMouse ? 1.5 + Math.sin(time * 10) * 0.5 : 1.0 + Math.sin(time * 5) * 0.2;
        dummy.scale.setScalar(scale);
        
        dummy.updateMatrix();
        indicatorMesh.setMatrixAt(indIdx, dummy.matrix);
        
        // Color
        const c = new THREE.Color();
        if (interaction.isMouse) {
          c.setHex(0xffffff); // White for mouse
        } else {
          c.setHex(isEntangledRef.current ? 0x00ff00 : 0xff0000); // Green/Red for windows
        }
        indicatorMesh.setColorAt(indIdx, c);
        
        indIdx++;
      }
      // Hide unused indicators
      for (let i = indIdx; i < 20; i++) {
        dummy.position.set(0, 0, 1000); // Move far away
        dummy.updateMatrix();
        indicatorMesh.setMatrixAt(i, dummy.matrix);
      }
      indicatorMesh.instanceMatrix.needsUpdate = true;
      if (indicatorMesh.instanceColor) indicatorMesh.instanceColor.needsUpdate = true;

      let instIdx = 0;

      for (let i = 0; i < numStrings; i++) {
        const rootInfo = strings[i];
        const seg = skeletonSegments[rootInfo.rootIdx];
        
        // Calculate root position
        const rootPos = new THREE.Vector3().lerpVectors(seg[0], seg[1], rootInfo.t);
        // Add radial offset (simple approximation)
        rootPos.x += Math.cos(rootInfo.angle) * rootInfo.radius;
        rootPos.z += Math.sin(rootInfo.angle) * rootInfo.radius;

        points[i][0].copy(rootPos);

        // Verlet Integration
        for (let j = 1; j < numSegments; j++) {
          const p = points[i][j];
          const oldP = oldPoints[i][j];
          
          const vel = new THREE.Vector3().subVectors(p, oldP).multiplyScalar(drag);
          oldP.copy(p);
          
          p.add(vel);
          p.add(gravity);
          
          // Turbulence
          const noiseX = noise3D(p.x * 2.0, p.y * 2.0, time * 0.5);
          const noiseZ = noise3D(p.y * 2.0, p.z * 2.0, time * 0.5 + 100);
          p.x += noiseX * turbulenceStrength;
          p.z += noiseZ * turbulenceStrength;

          // Interactions
          for (const interaction of interactionPoints) {
            const dir = new THREE.Vector3().subVectors(interaction.pos, p);
            const distSq = dir.lengthSq();
            if (distSq > 0.1 && distSq < 25.0) { // Limit range
              dir.normalize();
              const strength = interaction.force / distSq;
              p.add(dir.multiplyScalar(strength));
            }
          }
        }

        // Constraints
        for (let iter = 0; iter < 2; iter++) {
          for (let j = 1; j < numSegments; j++) {
            const p1 = points[i][j-1];
            const p2 = points[i][j];
            const delta = new THREE.Vector3().subVectors(p2, p1);
            const dist = delta.length();
            const diff = (dist - segmentLength) / Math.max(dist, 0.001);
            
            delta.multiplyScalar(diff * 0.5);
            
            if (j === 1) {
              p2.sub(delta.multiplyScalar(2)); // Root is fixed
            } else {
              p1.add(delta);
              p2.sub(delta);
            }
          }
        }

        // Update Instance Matrices
        for (let j = 0; j < numSegments - 1; j++) {
          const p1 = points[i][j];
          const p2 = points[i][j+1];
          const dist = p1.distanceTo(p2);
          
          dummy.position.copy(p1);
          target.subVectors(p2, p1).normalize();
          
          // Avoid singularity
          if (target.lengthSq() > 0.0001) {
            // Calculate quaternion to point Z axis towards target
            const axis = new THREE.Vector3(0, 0, 1).cross(target);
            const angle = Math.acos(new THREE.Vector3(0, 0, 1).dot(target));
            if (axis.lengthSq() > 0.0001) {
              axis.normalize();
              dummy.quaternion.setFromAxisAngle(axis, angle);
            } else {
              if (target.z < 0) {
                dummy.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
              } else {
                dummy.quaternion.identity();
              }
            }
          }
          
          dummy.scale.set(1, 1, dist);
          dummy.updateMatrix();
          instancedMesh.setMatrixAt(instIdx++, dummy.matrix);
        }
      }
      
      instancedMesh.instanceMatrix.needsUpdate = true;

      // Camera movement (Base orbit + Parallax)
      const baseCamX = Math.sin(time * 0.2) * 5;
      const baseCamZ = Math.cos(time * 0.2) * 5;
      
      // Calculate local mouse for parallax
      const myWindow = currentWindows[myId];
      let parallaxX = 0;
      let parallaxY = 0;
      if (myWindow) {
        const localMX = myWindow.mouseX - window.screenX;
        const localMY = myWindow.mouseY - window.screenY;
        if (localMX >= 0 && localMX <= window.innerWidth && localMY >= 0 && localMY <= window.innerHeight) {
          parallaxX = (localMX / window.innerWidth - 0.5) * 2.0; // -1 to 1
          parallaxY = -(localMY / window.innerHeight - 0.5) * 2.0; // -1 to 1
        }
      }

      // Smooth parallax target
      const targetCamX = baseCamX + parallaxX * 1.5;
      const targetCamY = 2 + parallaxY * 1.0;
      const targetCamZ = baseCamZ;

      // Easing for smooth camera motion
      camera.position.x += (targetCamX - camera.position.x) * 0.05;
      camera.position.y += (targetCamY - camera.position.y) * 0.05;
      camera.position.z += (targetCamZ - camera.position.z) * 0.05;
      
      camera.lookAt(0, 1, 0);

      // Multi-window Entanglement Camera Offset
      camera.setViewOffset(
        window.screen.width,
        window.screen.height,
        window.screenX,
        window.screenY,
        window.innerWidth,
        window.innerHeight
      );

      // Update Bokeh focus
      // @ts-ignore
      if (bokehPass.uniforms && bokehPass.uniforms['focus']) {
        // @ts-ignore
        bokehPass.uniforms['focus'].value = camera.position.distanceTo(new THREE.Vector3(0, 1, 0));
      }

      composer.render();
    };

    animate();

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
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
      composer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0" />;
};
