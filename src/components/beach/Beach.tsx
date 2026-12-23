"use client";

import dynamic from "next/dynamic";
import { Component, type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { BuoyInput } from "./Scene";
import { readDay } from "./scroll";

// The 3D code is a separate download that starts only after the page is usable.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

const STILLS = ["morning", "midday", "afternoon", "golden", "dusk"];

class Catch extends Component<{ onError: () => void; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/** The beach behind the home page: a still picture first, then the live scene. */
export function Beach() {
  const [mode, setMode] = useState<"loading" | "live" | "still">("loading");
  const [lite, setLite] = useState(false);
  const [running, setRunning] = useState(true);
  const [shown, setShown] = useState(false);
  const [still, setStill] = useState(0);
  const buoy = useRef<BuoyInput>({ pull: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const start = useRef<number | null>(null);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0;
    const choose = () => {
      window.clearTimeout(timer);
      if (calm.matches || !hasWebGL()) {
        setShown(false);
        setMode("still");
        return;
      }
      setLite(window.matchMedia("(max-width: 760px), (pointer: coarse)").matches);
      timer = window.setTimeout(() => setMode("live"), 200);
    };
    if (document.readyState === "complete") choose();
    else window.addEventListener("load", choose, { once: true });
    calm.addEventListener("change", choose);
    const pause = () => setRunning(!document.hidden);
    document.addEventListener("visibilitychange", pause);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", choose);
      calm.removeEventListener("change", choose);
      document.removeEventListener("visibilitychange", pause);
    };
  }, []);

  // Without the live scene, swap between five still pictures instead.
  useEffect(() => {
    if (mode !== "still") return;
    const update = () => setStill(Math.round(readDay()));
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [mode]);

  const onReady = useCallback(() => setShown(true), []);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientY;
    buoy.current.pull = 0.55;
  };
  const move = (e: PointerEvent) => {
    if (start.current !== null) buoy.current.pull = Math.min(1, Math.max(0.2, 0.55 + (e.clientY - start.current) / 90));
  };
  const up = () => {
    start.current = null;
    buoy.current.pull = 0;
  };
  const dunk = () => {
    buoy.current.pull = 1;
    window.setTimeout(up, 380);
  };

  return (
    <>
      <div className="fixed inset-0 z-0 h-lvh" aria-hidden="true">
        <picture>
          <source media="(orientation: portrait)" srcSet={`/beach/${STILLS[still]}-phone.webp`} />
          <img src={`/beach/${STILLS[still]}.webp`} alt="" className="h-full w-full object-cover" fetchPriority="high" />
        </picture>
        {mode === "live" && (
          <div className={`absolute inset-0 transition-opacity duration-700 ${shown ? "opacity-100" : "opacity-0"}`}>
            <Catch onError={() => { setShown(false); setMode("still"); }}>
              <Scene lite={lite} running={running} buoy={buoy} button={button} onReady={onReady} />
            </Catch>
          </div>
        )}
      </div>
      {mode === "live" && shown && (
        <button
          ref={button}
          type="button"
          aria-label="Dunk the buoy"
          className="fixed top-0 left-0 z-10 size-16 cursor-grab touch-none rounded-full active:cursor-grabbing"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onClick={(e) => { if (e.detail === 0) dunk(); }}
        />
      )}
    </>
  );
}
