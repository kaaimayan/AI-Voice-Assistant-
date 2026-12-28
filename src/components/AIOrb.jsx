import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sphere } from "@react-three/drei";
import * as THREE from "three";

const STATE_PALETTE = {
  idle: { color: "#b69af5", emissive: "#7c56cf", emissiveIntensity: 0.25 },
  listening: { color: "#a5b4fc", emissive: "#06b6d4", emissiveIntensity: 0.45 },
  thinking: { color: "#c4b5fd", emissive: "#8b5cf6", emissiveIntensity: 0.55 },
  responding: { color: "#d8b4fe", emissive: "#9270d9", emissiveIntensity: 0.7 },
  speaking: { color: "#d8b4fe", emissive: "#9270d9", emissiveIntensity: 0.72 },
  error: { color: "#fda4af", emissive: "#e11d48", emissiveIntensity: 0.6 },
};

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return <div className="ai-orb-fallback" aria-label="NOVA 3D Orb" />;
    }
    return this.props.children;
  }
}

function OrbCore({ state }) {
  const matRef = useRef(null);
  const ringARef = useRef(null);
  const ringBRef = useRef(null);
  const particlesRef = useRef(null);

  const particlePositions = useMemo(() => {
    const count = 48;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 1.48;
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, []);

  const palette = STATE_PALETTE[state] || STATE_PALETTE.idle;
  const targetColor = useMemo(() => new THREE.Color(palette.color), [palette.color]);
  const targetEmissive = useMemo(
    () => new THREE.Color(palette.emissive),
    [palette.emissive]
  );

  useFrame((clockState, delta) => {
    const t = clockState.clock.getElapsedTime();

    if (matRef.current) {
      matRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
      matRef.current.emissive.lerp(targetEmissive, Math.min(1, delta * 5));

      const isPulseState = state === "responding" || state === "speaking";
      const pulse = isPulseState
        ? palette.emissiveIntensity + Math.sin(t * 5.5) * 0.28
        : state === "thinking"
        ? palette.emissiveIntensity + Math.sin(t * 3.5) * 0.15
        : palette.emissiveIntensity;
      matRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        matRef.current.emissiveIntensity,
        pulse,
        Math.min(1, delta * 6)
      );
    }

    if (ringARef.current) {
      const speedA = state === "thinking" ? 1.5 : state === "listening" ? 0.9 : 0.35;
      ringARef.current.rotation.z += delta * speedA;
      ringARef.current.rotation.x = Math.PI / 2.6 + Math.sin(t * 0.7) * 0.12;
      const scaleA =
        state === "listening" ? 1.1 + Math.sin(t * 4) * 0.08 : 1;
      ringARef.current.scale.setScalar(
        THREE.MathUtils.lerp(ringARef.current.scale.x, scaleA, Math.min(1, delta * 5))
      );
    }

    if (ringBRef.current) {
      const speedB = state === "thinking" ? -1.8 : -0.4;
      ringBRef.current.rotation.y += delta * speedB;
      ringBRef.current.rotation.z = Math.cos(t * 0.6) * 0.4;
      const scaleB =
        state === "listening" ? 1.15 + Math.cos(t * 4) * 0.08 : 1;
      ringBRef.current.scale.setScalar(
        THREE.MathUtils.lerp(ringBRef.current.scale.x, scaleB, Math.min(1, delta * 5))
      );
    }

    if (particlesRef.current) {
      const pSpeed = state === "thinking" ? 1.4 : state === "responding" ? 0.75 : 0.2;
      particlesRef.current.rotation.y += delta * pSpeed;
      particlesRef.current.rotation.x += delta * (pSpeed * 0.35);
    }
  });

  return (
    <Float
      speed={state === "responding" ? 3.2 : 2}
      rotationIntensity={0.35}
      floatIntensity={0.55}
    >
      <group>
        <Sphere args={[1, 48, 48]}>
          <meshPhysicalMaterial
            ref={matRef}
            color={palette.color}
            emissive={palette.emissive}
            emissiveIntensity={palette.emissiveIntensity}
            roughness={0.14}
            metalness={0.18}
            clearcoat={0.85}
            clearcoatRoughness={0.12}
            transmission={0.18}
            thickness={0.7}
          />
        </Sphere>

        {/* Outer Orbital Ring A */}
        <mesh ref={ringARef}>
          <torusGeometry args={[1.32, 0.016, 16, 80]} />
          <meshBasicMaterial
            color={state === "error" ? "#fb7185" : "#c4b5fd"}
            transparent
            opacity={state === "listening" ? 0.85 : 0.55}
          />
        </mesh>

        {/* Outer Orbital Ring B */}
        <mesh ref={ringBRef}>
          <torusGeometry args={[1.48, 0.012, 16, 80]} />
          <meshBasicMaterial
            color={state === "listening" ? "#67e8f9" : "#9270d9"}
            transparent
            opacity={state === "thinking" || state === "listening" ? 0.7 : 0.35}
          />
        </mesh>

        {/* Rotating Thinking Particles */}
        <points ref={particlesRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={particlePositions.length / 3}
              array={particlePositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            size={state === "thinking" ? 0.055 : 0.036}
            color={state === "error" ? "#fda4af" : "#9270d9"}
            transparent
            opacity={state === "thinking" ? 0.9 : 0.45}
            sizeAttenuation
          />
        </points>
      </group>
    </Float>
  );
}

export default function AIOrb({ state = "idle", visible = true }) {
  const [pageVisible, setPageVisible] = useState(() =>
    typeof document !== "undefined" ? !document.hidden : true
  );

  useEffect(() => {
    const onVisibilityChange = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const shouldAnimate = visible && pageVisible;

  return (
    <div className="ai-orb" aria-label={`NOVA 3D Assistant (${state})`}>
      <WebGLErrorBoundary>
        <Canvas
          dpr={[1, 1.75]}
          frameloop={shouldAnimate ? "always" : "never"}
          camera={{ position: [0, 0, 4.1], fov: 45 }}
          gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
        >
          <ambientLight intensity={1.45} />
          <pointLight position={[3, 3, 4]} intensity={2.2} color="#ffffff" />
          <pointLight position={[-3, -2, 2]} intensity={1.1} color="#b69af5" />
          <OrbCore state={state} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
