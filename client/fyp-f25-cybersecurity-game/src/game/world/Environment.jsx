// ============================================================
// Street + building scenery for the three sectors.
//
// Layout (units ≈ metres). The street runs along the X axis in front of
// the building; the building front faces +Z. Interior is a roofless
// "dollhouse" cut-away so the camera can look in from above.
//   Z > 5   : road        Z 0..5 : pavement      Z < 0 : interior
// ============================================================

import { Html } from "@react-three/drei";

export const THEMES = {
  bank: {
    key: "bank",
    sign: "SECURE BANK",
    wall: "#cbd5e1",
    accent: "#0ea5e9",
    floor: "#e2e8f0",
    skyline: ["#334155", "#475569", "#1e293b"],
  },
  office: {
    key: "office",
    sign: "NEXUS CORP",
    wall: "#a5b4fc",
    accent: "#8b5cf6",
    floor: "#cbd5e1",
    skyline: ["#312e81", "#3730a3", "#1e1b4b"],
  },
  hospital: {
    key: "hospital",
    sign: "CITY HOSPITAL",
    wall: "#f1f5f9",
    accent: "#10b981",
    floor: "#f8fafc",
    skyline: ["#0f766e", "#115e59", "#134e4a"],
  },
};

export const themeFor = (module) =>
  module === "corporate" ? THEMES.office : module === "healthcare" ? THEMES.hospital : THEMES.bank;

const Box = ({ p, s, c, emissive, ei = 0.6, ...rest }) => (
  <mesh position={p} castShadow receiveShadow {...rest}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} emissive={emissive} emissiveIntensity={emissive ? ei : 0} />
  </mesh>
);

function Streetlight({ x }) {
  return (
    <group position={[x, 0, 4.2]}>
      <Box p={[0, 2, 0]} s={[0.12, 4, 0.12]} c="#475569" />
      <Box p={[0.35, 4, 0]} s={[0.8, 0.1, 0.1]} c="#475569" />
      <Box p={[0.7, 3.92, 0]} s={[0.35, 0.1, 0.25]} c="#fde68a" emissive="#fde68a" ei={1.2} />
      <pointLight position={[0.7, 3.6, 0]} intensity={6} distance={9} color="#fde68a" />
    </group>
  );
}

function Tree({ x, z }) {
  return (
    <group position={[x, 0, z]}>
      <Box p={[0, 0.6, 0]} s={[0.25, 1.2, 0.25]} c="#78350f" />
      <mesh position={[0, 1.7, 0]} castShadow>
        <coneGeometry args={[0.9, 2, 8]} />
        <meshStandardMaterial color="#15803d" />
      </mesh>
    </group>
  );
}

function Skyline({ colors }) {
  const towers = [];
  for (let i = -6; i <= 6; i += 1) {
    const h = 6 + ((i * 37) % 9) + 4;
    towers.push(
      <Box key={i} p={[i * 5, h / 2, -26]} s={[3.6, h, 3.6]} c={colors[Math.abs(i) % colors.length]} />
    );
  }
  // windows glow
  return <group>{towers}</group>;
}

function Interior({ theme }) {
  const w = 7;
  return (
    <group>
      {/* floor */}
      <Box p={[0, -0.05, -5.5]} s={[w * 2, 0.1, 11]} c={theme.floor} />
      {/* back wall */}
      <Box p={[0, 2, -11]} s={[w * 2, 4, 0.3]} c={theme.wall} />
      {/* side walls */}
      <Box p={[-w, 2, -5.5]} s={[0.3, 4, 11]} c={theme.wall} />
      <Box p={[w, 2, -5.5]} s={[0.3, 4, 11]} c={theme.wall} />
      {/* accent strip */}
      <Box p={[0, 3.2, -10.82]} s={[w * 2, 0.35, 0.05]} c={theme.accent} emissive={theme.accent} ei={0.5} />
      <pointLight position={[0, 3.6, -5]} intensity={22} distance={16} color="#ffffff" />

      {theme.key === "bank" && <BankProps accent={theme.accent} />}
      {theme.key === "office" && <OfficeProps accent={theme.accent} />}
      {theme.key === "hospital" && <HospitalProps accent={theme.accent} />}
    </group>
  );
}

function Counter({ accent, z = -6.4 }) {
  return (
    <group position={[0, 0, z]}>
      <Box p={[0, 0.55, 0]} s={[8, 1.1, 0.9]} c="#64748b" />
      <Box p={[0, 1.12, 0]} s={[8.2, 0.08, 1.05]} c="#e2e8f0" />
      <Box p={[-2.2, 1.45, -0.1]} s={[0.9, 0.55, 0.06]} c="#0f172a" emissive={accent} ei={0.8} />
      <Box p={[-2.2, 1.2, -0.1]} s={[0.25, 0.1, 0.2]} c="#334155" />
    </group>
  );
}

function BankProps({ accent }) {
  return (
    <group>
      <Counter accent={accent} />
      {/* vault door */}
      <mesh position={[4.8, 1.6, -10.7]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.3, 1.3, 0.3, 24]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.35} />
      </mesh>
      {/* ATMs */}
      {[-5.5, -4.2].map((x) => (
        <group key={x} position={[x, 0, -9.8]}>
          <Box p={[0, 1.1, 0]} s={[0.9, 2.2, 0.8]} c="#1e293b" />
          <Box p={[0, 1.5, 0.42]} s={[0.6, 0.45, 0.04]} c="#0b1220" emissive="#22d3ee" ei={0.9} />
        </group>
      ))}
      <Box p={[-4.8, 0.3, -2.5]} s={[1.6, 0.6, 0.5]} c="#475569" />
      <Box p={[4.8, 0.3, -2.5]} s={[1.6, 0.6, 0.5]} c="#475569" />
    </group>
  );
}

function OfficeProps({ accent }) {
  return (
    <group>
      <Counter accent={accent} />
      {/* server racks */}
      {[-5.6, -4.6, -3.6].map((x) => (
        <group key={x} position={[x, 0, -10.2]}>
          <Box p={[0, 1.2, 0]} s={[0.9, 2.4, 0.9]} c="#0f172a" />
          {[0.4, 0.9, 1.4, 1.9].map((y) => (
            <Box key={y} p={[0, y, 0.46]} s={[0.7, 0.06, 0.02]} c="#22c55e" emissive="#22c55e" ei={1.2} />
          ))}
        </group>
      ))}
      {/* desks with monitors */}
      {[-4.5, 4.5].map((x) => (
        <group key={x} position={[x, 0, -2.6]}>
          <Box p={[0, 0.7, 0]} s={[2, 0.08, 1]} c="#78716c" />
          <Box p={[0, 1.05, -0.2]} s={[0.7, 0.45, 0.05]} c="#0f172a" emissive={accent} ei={0.7} />
        </group>
      ))}
    </group>
  );
}

function HospitalProps({ accent }) {
  return (
    <group>
      <Counter accent={accent} />
      {/* beds */}
      {[-5, -2.5, 2.5, 5].map((x) => (
        <group key={x} position={[x, 0, -9.3]}>
          <Box p={[0, 0.45, 0]} s={[1.2, 0.25, 2.2]} c="#f8fafc" />
          <Box p={[0, 0.25, 0]} s={[1.3, 0.3, 2.3]} c="#94a3b8" />
          <Box p={[0, 0.75, -0.8]} s={[0.9, 0.25, 0.5]} c="#bae6fd" />
        </group>
      ))}
      {/* red cross on the back wall */}
      <Box p={[0, 2.4, -10.8]} s={[0.25, 0.9, 0.06]} c="#ef4444" emissive="#ef4444" ei={0.6} />
      <Box p={[0, 2.4, -10.8]} s={[0.9, 0.25, 0.06]} c="#ef4444" emissive="#ef4444" ei={0.6} />
      {/* monitor */}
      <Box p={[3.5, 0.9, -2.8]} s={[0.1, 1.8, 0.1]} c="#64748b" />
      <Box p={[3.5, 1.7, -2.8]} s={[0.7, 0.45, 0.06]} c="#0b1220" emissive="#10b981" ei={0.9} />
    </group>
  );
}

export function Scene({ theme }) {
  const w = 7;
  return (
    <group>
      {/* sky-ish ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      {/* road */}
      <Box p={[0, -0.02, 14]} s={[90, 0.06, 9]} c="#111827" />
      {[-24, -16, -8, 0, 8, 16, 24].map((x) => (
        <Box key={x} p={[x, 0.03, 14]} s={[3, 0.02, 0.18]} c="#fbbf24" />
      ))}
      {/* pavement */}
      <Box p={[0, 0.04, 2.5]} s={[90, 0.14, 5.2]} c="#6b7280" />
      <Box p={[0, 0.04, 8.4]} s={[90, 0.14, 1.2]} c="#6b7280" />

      {/* building facade (door gap in the middle) */}
      <Box p={[-4.4, 2, 0]} s={[w - 1.2 + 0.15, 4, 0.3]} c={theme.wall} />
      <Box p={[4.4, 2, 0]} s={[w - 1.2 + 0.15, 4, 0.3]} c={theme.wall} />
      <Box p={[0, 3.3, 0]} s={[2.4, 1.4, 0.3]} c={theme.wall} />
      {/* facade windows */}
      {[-5.5, 5.5].map((x) => (
        <Box key={x} p={[x, 2.2, 0.17]} s={[2.4, 1.4, 0.04]} c="#0b1220" emissive={theme.accent} ei={0.25} />
      ))}
      <Box p={[0, 4.35, 0.1]} s={[w * 2 + 0.3, 0.7, 0.5]} c="#1e293b" />
      <Html position={[0, 4.35, 0.4]} center transform distanceFactor={9} occlude={false} pointerEvents="none">
        <div style={{ color: "#fff", fontWeight: 800, letterSpacing: 4, fontSize: 40, textShadow: `0 0 18px ${theme.accent}`, whiteSpace: "nowrap" }}>
          {theme.sign}
        </div>
      </Html>
      {/* door frame glow */}
      <Box p={[0, 1.3, 0.05]} s={[2.4, 0.06, 0.1]} c={theme.accent} emissive={theme.accent} ei={1} />

      <Interior theme={theme} />
      <Skyline colors={theme.skyline} />

      {[-12, -6, 6, 12].map((x) => <Streetlight key={x} x={x} />)}
      {[-10, 10, 16, -17].map((x) => <Tree key={x} x={x} z={6.3} />)}
    </group>
  );
}
