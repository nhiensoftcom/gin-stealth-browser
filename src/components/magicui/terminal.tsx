"use client";

import {
  Children,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, useInView } from "motion/react";
import type { MotionProps } from "motion/react";
import { cn } from "../../lib/utils";

// ─── Sequence Context ──────────────────────────────────────
interface SequenceContextValue {
  completeItem: (index: number) => void;
  activeIndex: number;
  sequenceStarted: boolean;
}

const SequenceContext = createContext<SequenceContextValue | null>(null);
const useSequence = () => useContext(SequenceContext);
const ItemIndexContext = createContext<number | null>(null);
const useItemIndex = () => useContext(ItemIndexContext);

// ─── AnimatedSpan ──────────────────────────────────────────
interface AnimatedSpanProps extends MotionProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

export function AnimatedSpan({
  children,
  delay = 0,
  className,
  ...props
}: AnimatedSpanProps) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const sequence = useSequence();
  const itemIndex = useItemIndex();
  const [hasStarted, setHasStarted] = useState(false);

  useEffect(() => {
    if (!sequence || itemIndex === null) return;
    if (!sequence.sequenceStarted || hasStarted) return;
    if (sequence.activeIndex === itemIndex) {
      setHasStarted(true);
    }
  }, [sequence?.activeIndex, sequence?.sequenceStarted, hasStarted, itemIndex]);

  const shouldAnimate = sequence ? hasStarted : true;

  return (
    <motion.div
      ref={elementRef}
      initial={{ opacity: 0, y: -5 }}
      animate={shouldAnimate ? { opacity: 1, y: 0 } : { opacity: 0, y: -5 }}
      transition={{ duration: 0.3, delay: sequence ? 0 : delay / 1000 }}
      className={cn("grid text-sm font-normal tracking-tight", className)}
      onAnimationComplete={() => {
        if (!sequence || itemIndex === null) return;
        sequence.completeItem(itemIndex);
      }}
      {...props}
    >
      {children}
    </motion.div>
  );
}

// ─── TypingAnimation ───────────────────────────────────────
interface TypingAnimationProps extends MotionProps {
  children: string;
  className?: string;
  duration?: number;
  delay?: number;
}

export function TypingAnimation({
  children,
  className,
  duration = 60,
  delay = 0,
  ...props
}: TypingAnimationProps) {
  const [displayedText, setDisplayedText] = useState("");
  const [started, setStarted] = useState(false);
  const sequence = useSequence();
  const itemIndex = useItemIndex();

  useEffect(() => {
    if (sequence && itemIndex !== null) {
      if (!sequence.sequenceStarted || started) return;
      if (sequence.activeIndex === itemIndex) setStarted(true);
      return;
    }
    const t = setTimeout(() => setStarted(true), delay);
    return () => clearTimeout(t);
  }, [delay, started, sequence?.activeIndex, sequence?.sequenceStarted, itemIndex]);

  useEffect(() => {
    if (!started) return;
    let i = 0;
    const iv = setInterval(() => {
      if (i < children.length) {
        setDisplayedText(children.substring(0, i + 1));
        i++;
      } else {
        clearInterval(iv);
        if (sequence && itemIndex !== null) sequence.completeItem(itemIndex);
      }
    }, duration);
    return () => clearInterval(iv);
  }, [children, duration, started]);

  return (
    <motion.span
      className={cn("text-sm font-normal tracking-tight", className)}
      {...props}
    >
      {displayedText}
    </motion.span>
  );
}

// ─── Terminal ──────────────────────────────────────────────
interface TerminalProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  sequence?: boolean;
}

export function Terminal({
  children,
  className,
  title = "Terminal",
  sequence = true,
}: TerminalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isInView = useInView(containerRef, { amount: 0.3, once: true });

  const [activeIndex, setActiveIndex] = useState(0);
  const sequenceStarted = sequence ? isInView : false;

  const contextValue = useMemo<SequenceContextValue | null>(() => {
    if (!sequence) return null;
    return {
      completeItem: (index: number) => {
        setActiveIndex((c) => (index === c ? c + 1 : c));
      },
      activeIndex,
      sequenceStarted,
    };
  }, [sequence, activeIndex, sequenceStarted]);

  const wrappedChildren = useMemo(() => {
    if (!sequence) return children;
    return Children.toArray(children).map((child, index) => (
      <ItemIndexContext.Provider key={index} value={index}>
        {child}
      </ItemIndexContext.Provider>
    ));
  }, [children, sequence]);

  const content = (
    <div
      ref={containerRef}
      className={cn(
        "z-0 w-full rounded-xl border border-border bg-background overflow-hidden",
        className
      )}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex gap-x-2">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
          <div className="h-2.5 w-2.5 rounded-full bg-yellow-500/80" />
          <div className="h-2.5 w-2.5 rounded-full bg-green-500/80" />
        </div>
        <span className="text-xs text-muted-foreground font-medium ml-2">
          {title}
        </span>
      </div>
      <pre className="p-4 overflow-auto max-h-[400px]">
        <code className="grid gap-y-1">{wrappedChildren}</code>
      </pre>
    </div>
  );

  if (!sequence) return content;

  return (
    <SequenceContext.Provider value={contextValue}>
      {content}
    </SequenceContext.Provider>
  );
}

// ─── LiveTerminal (for real-time logs) ─────────────────────
interface LogEntry {
  timestamp: string;
  level: "info" | "warn" | "error" | "success";
  message: string;
}

interface LiveTerminalProps {
  logs: LogEntry[];
  className?: string;
  title?: string;
  maxHeight?: string;
}

const levelColors: Record<string, string> = {
  info: "text-blue-400",
  warn: "text-yellow-400",
  error: "text-red-400",
  success: "text-emerald-400",
};

const levelIcons: Record<string, string> = {
  info: "\u25CF",
  warn: "\u25B2",
  error: "\u2717",
  success: "\u2713",
};

export function LiveTerminal({
  logs,
  className,
  title = "Live Logs",
  maxHeight = "320px",
}: LiveTerminalProps) {
  const scrollRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div
      className={cn(
        "w-full rounded-xl border border-border bg-card overflow-hidden",
        className
      )}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex gap-x-2">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
          <div className="h-2.5 w-2.5 rounded-full bg-yellow-500/80" />
          <div className="h-2.5 w-2.5 rounded-full bg-green-500/80" />
        </div>
        <span className="text-xs text-muted-foreground font-medium ml-2">
          {title}
        </span>
        {logs.length > 0 && (
          <span className="text-[10px] text-muted-foreground/50 ml-auto font-mono">
            {logs.length} entries
          </span>
        )}
      </div>
      <pre
        ref={scrollRef}
        className="p-4 overflow-auto font-mono text-xs leading-relaxed"
        style={{ maxHeight }}
      >
        {logs.length === 0 ? (
          <span className="text-muted-foreground/50">
            Waiting for activity...
          </span>
        ) : (
          logs.map((log, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-muted-foreground/40 shrink-0">
                {log.timestamp}
              </span>
              <span className={cn("shrink-0", levelColors[log.level])}>
                {levelIcons[log.level]}
              </span>
              <span className="text-foreground/80">{log.message}</span>
            </div>
          ))
        )}
      </pre>
    </div>
  );
}
