"use client";

import { useEffect, useRef } from "react";

/** Which home page form an example belongs to. */
export type ExampleTarget = "money" | "trace";

/** An example to play into a form: the address to type, an optional date (YYYY-MM-DD), and where to go after. */
export type ExampleFill = { target: ExampleTarget; address: string; date?: string; href: string };

const EVENT = "raven:example-fill";

/** Ask the matching form to type the example in and press its button. False if no form is on the page to do it. */
export function playExample(fill: ExampleFill): boolean {
  // A form that handles it cancels the event, so the caller knows to skip its own navigation.
  return !window.dispatchEvent(new CustomEvent<ExampleFill>(EVENT, { detail: fill, cancelable: true }));
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Lets a form play examples: types the address in, sets the date, shows the button pressed, then navigates.
 * Each callback is given the latest run's `alive()` check, so a second click cancels the first.
 */
export function useExampleFill(
  target: ExampleTarget,
  steps: {
    setAddress: (v: string) => void;
    setDate?: (v: string) => void;
    setPressed: (v: boolean) => void;
    go: (href: string) => void;
    input: React.RefObject<HTMLInputElement | null>;
  },
) {
  const run = useRef(0);
  const latest = useRef(steps);
  useEffect(() => {
    latest.current = steps;
  });

  useEffect(() => {
    async function onFill(e: Event) {
      const fill = (e as CustomEvent<ExampleFill>).detail;
      if (fill.target !== target) return;
      e.preventDefault();
      const id = ++run.current;
      const alive = () => run.current === id;
      const s = latest.current;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      s.input.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      s.input.current?.focus({ preventScroll: true });
      s.setPressed(false);
      if (reduce) {
        s.setAddress(fill.address);
      } else {
        s.setAddress("");
        // About 0.7s for a full Solana address, however long it is.
        const step = Math.max(1, Math.round(fill.address.length / 28));
        for (let i = step; i < fill.address.length + step; i += step) {
          await wait(25);
          if (!alive()) return;
          s.setAddress(fill.address.slice(0, i));
          // A value set from code doesn't scroll the box, so keep the end of the typed text in view.
          requestAnimationFrame(() => {
            const el = s.input.current;
            if (el) el.scrollLeft = el.scrollWidth;
          });
        }
      }
      s.setDate?.(fill.date ?? "");
      await wait(reduce ? 0 : 250);
      if (!alive()) return;
      s.setPressed(true);
      await wait(reduce ? 0 : 200);
      if (!alive()) return;
      s.go(fill.href);
    }
    window.addEventListener(EVENT, onFill);
    return () => window.removeEventListener(EVENT, onFill);
  }, [target]);
}
