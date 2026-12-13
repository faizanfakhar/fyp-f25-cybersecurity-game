// ============================================================
// StageHtml.jsx — HTML label pinned to a 3D point, for the legacy
// R3F stage. Replaces drei's <Html>, whose cleanup unmounts its
// inner React root synchronously while R3F is committing. React 19
// refuses that ("Attempted to synchronously unmount a root while
// React was already rendering") and then throws a removeChild
// NotFoundError. Here the unmount is deferred until after the
// commit. Deleted with the legacy stage in Phase 6.
// ============================================================

import { useLayoutEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * @param {{ position?: [number, number, number], distanceFactor?: number, children: React.ReactNode }} props
 * distanceFactor scales the label with distance like drei's prop of the same name.
 */
export default function StageHtml({ position = [0, 0, 0], distanceFactor, children }) {
  const group = useRef(null);
  const holder = useRef(null); // { el, root }
  const { gl, camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    const el = document.createElement("div");
    el.style.cssText = "position:absolute;top:0;left:0;pointer-events:none;will-change:transform;";
    gl.domElement.parentNode?.appendChild(el);
    const root = createRoot(el);
    holder.current = { el, root };
    return () => {
      holder.current = null;
      setTimeout(() => {
        root.unmount();
        el.remove();
      }, 0);
    };
  }, [gl]);

  useLayoutEffect(() => {
    holder.current?.root.render(<div style={{ transform: "translate3d(-50%, -50%, 0)" }}>{children}</div>);
  });

  useFrame(() => {
    const h = holder.current;
    if (!h || !group.current) return;
    group.current.getWorldPosition(v);
    const dist = camera.position.distanceTo(v);
    v.project(camera);
    if (v.z > 1) {
      h.el.style.display = "none"; // behind the camera
      return;
    }
    h.el.style.display = "";
    const x = (v.x * 0.5 + 0.5) * size.width;
    const y = (-v.y * 0.5 + 0.5) * size.height;
    let scale = 1;
    if (distanceFactor && camera.isPerspectiveCamera) {
      const fov = (camera.fov * Math.PI) / 180;
      scale = distanceFactor / (2 * Math.tan(fov / 2) * dist);
    }
    h.el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  });

  return <group ref={group} position={position} />;
}
