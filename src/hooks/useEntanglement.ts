import { useEffect, useState, useRef } from 'react';

export type WindowState = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  mouseX: number;
  mouseY: number;
  isMouseDown: boolean;
};

export type GlobalState = {
  windows: Record<string, WindowState>;
  isEntangled: boolean;
};

type Message =
  | { type: 'UPDATE_WINDOW'; state: WindowState }
  | { type: 'REMOVE_WINDOW'; id: string }
  | { type: 'SET_ENTANGLED'; value: boolean }
  | { type: 'SYNC_REQUEST' }
  | { type: 'SYNC_RESPONSE'; state: GlobalState };

export function useEntanglement() {
  const [windows, setWindows] = useState<Record<string, WindowState>>({});
  const [isEntangled, setIsEntangled] = useState(false);
  const idRef = useRef(Math.random().toString(36).substring(2, 9));
  const channelRef = useRef<BroadcastChannel | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, isDown: false });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = window.screenX + e.clientX;
      mouseRef.current.y = window.screenY + e.clientY;
    };
    const handleMouseDown = () => {
      mouseRef.current.isDown = true;
    };
    const handleMouseUp = () => {
      mouseRef.current.isDown = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  useEffect(() => {
    const channel = new BroadcastChannel('entangled_windows');
    channelRef.current = channel;

    const id = idRef.current;

    const getMyState = (): WindowState => ({
      id,
      x: window.screenX,
      y: window.screenY,
      width: window.innerWidth,
      height: window.innerHeight,
      centerX: window.screenX + window.innerWidth / 2,
      centerY: window.screenY + window.innerHeight / 2,
      mouseX: mouseRef.current.x,
      mouseY: mouseRef.current.y,
      isMouseDown: mouseRef.current.isDown,
    });

    // Add self to windows
    setWindows((prev) => ({ ...prev, [id]: getMyState() }));

    const handleMessage = (event: MessageEvent<Message>) => {
      const msg = event.data;
      if (msg.type === 'UPDATE_WINDOW') {
        setWindows((prev) => ({ ...prev, [msg.state.id]: msg.state }));
      } else if (msg.type === 'REMOVE_WINDOW') {
        setWindows((prev) => {
          const next = { ...prev };
          delete next[msg.id];
          return next;
        });
      } else if (msg.type === 'SET_ENTANGLED') {
        setIsEntangled(msg.value);
      } else if (msg.type === 'SYNC_REQUEST') {
        // Send our current state back
        channel.postMessage({
          type: 'SYNC_RESPONSE',
          state: {
            windows: { [id]: getMyState() },
            isEntangled: isEntangled, // We might not be the source of truth, but we share what we know
          },
        });
      } else if (msg.type === 'SYNC_RESPONSE') {
        setWindows((prev) => ({ ...prev, ...msg.state.windows }));
        // Only update isEntangled if we are currently false (to avoid overriding true with false from a new window)
        // Actually, just taking the max or trusting the network is fine.
        setIsEntangled((prev) => prev || msg.state.isEntangled);
      }
    };

    channel.addEventListener('message', handleMessage);

    // Request sync from others
    channel.postMessage({ type: 'SYNC_REQUEST' });

    // Broadcast our state periodically and on resize/move
    let lastState: WindowState | null = null;

    const broadcastState = () => {
      const state = getMyState();
      if (
        !lastState ||
        lastState.x !== state.x ||
        lastState.y !== state.y ||
        lastState.width !== state.width ||
        lastState.height !== state.height ||
        lastState.mouseX !== state.mouseX ||
        lastState.mouseY !== state.mouseY ||
        lastState.isMouseDown !== state.isMouseDown
      ) {
        lastState = state;
        setWindows((prev) => ({ ...prev, [id]: state }));
        channel.postMessage({ type: 'UPDATE_WINDOW', state });
      }
    };

    let animationFrameId: number;
    const loop = () => {
      broadcastState();
      animationFrameId = requestAnimationFrame(loop);
    };
    loop();

    const handleUnload = () => {
      channel.postMessage({ type: 'REMOVE_WINDOW', id });
      channel.close();
    };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('beforeunload', handleUnload);
      handleUnload();
    };
  }, []);

  const toggleEntangled = () => {
    const next = !isEntangled;
    setIsEntangled(next);
    channelRef.current?.postMessage({ type: 'SET_ENTANGLED', value: next });
  };

  return {
    myId: idRef.current,
    windows,
    isEntangled,
    toggleEntangled,
  };
}
