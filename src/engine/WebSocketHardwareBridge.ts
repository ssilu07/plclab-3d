export interface HardwareFrameIn {
  inputs?: boolean[];
  analogInputs?: number[];
}

export interface HardwareFrameOut {
  type: 'outputs';
  q: number[];
  qw: number[];
}

export class WebSocketHardwareBridge {
  private socket: WebSocket | null = null;
  private lastSendMs = 0;
  private connectedUrl = '';

  public static isSupported(): boolean {
    return typeof WebSocket !== 'undefined';
  }

  public isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }

  public getUrl(): string {
    return this.connectedUrl;
  }

  public connect(
    url: string,
    onHardwareFrame: (frame: HardwareFrameIn) => void,
    onStatusChange?: (connected: boolean, error?: string) => void
  ): Promise<boolean> {
    if (!WebSocketHardwareBridge.isSupported()) {
      onStatusChange?.(false, 'WebSocket not supported in this runtime');
      return Promise.resolve(false);
    }

    const trimmed = url.trim();
    if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
      onStatusChange?.(false, 'URL must start with ws:// or wss://');
      return Promise.resolve(false);
    }

    this.disconnect();

    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(trimmed);
        this.socket = ws;
        this.connectedUrl = trimmed;
        let settled = false;

        const timeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            ws.close();
            onStatusChange?.(false, 'Connection timed out');
            resolve(false);
          }
        }, 5000);

        ws.onopen = () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            onStatusChange?.(true);
            resolve(true);
          }
        };

        ws.onmessage = (event) => {
          try {
            const text = typeof event.data === 'string' ? event.data : '';
            if (!text) return;
            const parsed = JSON.parse(text) as {
              i?: (boolean | number)[];
              inputs?: (boolean | number)[];
              iw?: number[];
              analogInputs?: number[];
            };
            const rawI = parsed.inputs ?? parsed.i;
            const rawIW = parsed.analogInputs ?? parsed.iw;
            const frame: HardwareFrameIn = {};
            if (Array.isArray(rawI)) {
              frame.inputs = rawI.slice(0, 8).map((v) => Boolean(v));
            }
            if (Array.isArray(rawIW)) {
              frame.analogInputs = rawIW
                .slice(0, 4)
                .map((v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1000, Number(v))) : 0));
            }
            if (frame.inputs || frame.analogInputs) {
              onHardwareFrame(frame);
            }
          } catch {
            // ignore malformed JSON frame
          }
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            this.socket = null;
            onStatusChange?.(false, 'Could not connect to ESP32 WebSocket');
            resolve(false);
          }
        };

        ws.onclose = () => {
          window.clearTimeout(timeout);
          if (this.socket === ws) {
            this.socket = null;
            this.connectedUrl = '';
            onStatusChange?.(false);
          }
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };
      } catch {
        this.socket = null;
        onStatusChange?.(false, 'Invalid WebSocket URL');
        resolve(false);
      }
    });
  }

  public sendOutputs(outputs: boolean[], analogOutputs: number[]): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    // 20 Hz stream rate (50ms)
    if (now - this.lastSendMs < 50) return;
    this.lastSendMs = now;

    const frame: HardwareFrameOut = {
      type: 'outputs',
      q: outputs.slice(0, 8).map((v) => (v ? 1 : 0)),
      qw: analogOutputs.slice(0, 2).map((v) => Math.round(v ?? 0)),
    };
    try {
      this.socket.send(JSON.stringify(frame));
    } catch {
      // ignore transient socket errors
    }
  }

  public disconnect(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
      this.connectedUrl = '';
    }
  }
}
