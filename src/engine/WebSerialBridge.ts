interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorSerialLike {
  requestPort(): Promise<SerialPortLike>;
}

export class WebSerialBridge {
  private port: SerialPortLike | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private reading = false;
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private rxBuffer = '';
  private lastWriteMs = 0;

  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public isConnected(): boolean {
    return this.port !== null && this.writer !== null;
  }

  public async connect(onHardwareInputs: (inputs: boolean[]) => void, onDisconnect?: () => void): Promise<boolean> {
    if (!WebSerialBridge.isSupported()) {
      return false;
    }
    const serial = (navigator as unknown as { serial: NavigatorSerialLike }).serial;
    const port = await serial.requestPort();
    await port.open({ baudRate: 115200 });
    this.port = port;
    this.writer = port.writable ? port.writable.getWriter() : null;

    if (port.readable) {
      this.reader = port.readable.getReader();
      this.reading = true;
      void this.readLoop(onHardwareInputs, onDisconnect);
    }
    return true;
  }

  private async readLoop(
    onHardwareInputs: (inputs: boolean[]) => void,
    onDisconnect?: () => void
  ): Promise<void> {
    try {
      while (this.reading && this.reader) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this.rxBuffer += this.decoder.decode(value, { stream: true });
          const lines = this.rxBuffer.split(/\r?\n/);
          this.rxBuffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('I:') && line.length >= 10) {
              const bits = line
                .slice(2, 10)
                .split('')
                .map((c) => c === '1');
              onHardwareInputs(bits);
            }
          }
        }
      }
    } catch {
      // Device disconnected or read interrupted
    } finally {
      await this.disconnect();
      onDisconnect?.();
    }
  }

  public async sendOutputs(outputs: boolean[], analogOutputs: number[]): Promise<void> {
    if (!this.writer) return;
    const now = performance.now();
    // 20 Hz (50ms) packet rate
    if (now - this.lastWriteMs < 50) return;
    this.lastWriteMs = now;

    const bits = outputs.slice(0, 8).map((v) => (v ? '1' : '0')).join('');
    const qw0 = Math.round(analogOutputs[0] ?? 0);
    const packet = `Q:${bits},QW0:${qw0}\n`;
    try {
      await this.writer.write(this.encoder.encode(packet));
    } catch {
      // ignore transient serial write error
    }
  }

  public async disconnect(): Promise<void> {
    this.reading = false;
    try {
      await this.reader?.cancel();
    } catch {
      // ignore
    }
    try {
      this.reader?.releaseLock();
    } catch {
      // ignore
    }
    try {
      this.writer?.releaseLock();
    } catch {
      // ignore
    }
    try {
      await this.port?.close();
    } catch {
      // ignore
    }
    this.reader = null;
    this.writer = null;
    this.port = null;
  }
}
