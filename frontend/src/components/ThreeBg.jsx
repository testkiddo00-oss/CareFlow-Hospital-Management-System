import { useEffect, useRef } from "react";
import * as THREE from "three";

export const ThreeBg = () => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) { return undefined; }
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return undefined;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, el.clientWidth / el.clientHeight, 0.1, 1000);
    camera.position.z = 15;
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.1, 12, 12);
    const mat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.25 });
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.18 });
    for (let i = 0; i < 65; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 15);
      group.add(m);
    }
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      c.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.18), crossMat));
      c.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.18), crossMat));
      c.position.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 8);
      group.add(c);
    }
    scene.add(group);
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      group.rotation.y += 0.0012;
      group.rotation.x += 0.0006;
      renderer.render(scene, camera);
    };
    animate();
    const onResize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode) { el.removeChild(renderer.domElement); }
    };
  }, []);
  return <div ref={ref} className="absolute inset-0 pointer-events-none z-0" aria-hidden="true" />;
};
