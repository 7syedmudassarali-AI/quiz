/**
 * Local Browser Audio & Voice Activity Proctoring Detector
 * 
 * Complies with strict privacy and security constraints:
 * - Processes audio 100% locally in-memory via the Web Audio API (AnalyserNode).
 * - NEVER records, permanently buffers, stores, or uploads raw audio data.
 * - Detects general speech/voice activity for informational metrics.
 * - Normal human conversation or background ambient sound is NOT classified as cheating.
 * - Applies throttling/cooldown to prevent excessive event emissions.
 * - Fully stops all MediaStream audio tracks and closes AudioContext immediately upon termination.
 * - Compatible with standard modern desktop browsers and Windows Tauri WebView2.
 */

export type AudioMonitoringState = "idle" | "requesting" | "active" | "denied" | "unsupported" | "error";

export interface AudioMonitoringOptions {
  /** Sampling check interval in milliseconds (default: 250ms for low CPU usage) */
  pollIntervalMs?: number;
  /** RMS volume threshold for vocal activity detection (0-100 scale, default: 20) */
  volumeThreshold?: number;
  /** Cooldown in milliseconds between consecutive logged audio activity events (default: 30000ms) */
  cooldownMs?: number;
  /** Consecutive positive windows required to confirm voice activity and reduce transient clicks (default: 2) */
  consecutiveWindowsRequired?: number;
}

export interface AudioMonitoringCallbacks {
  onAudioActivity?: (event: { timestamp: number; averageVolume: number }) => void;
  onVoiceActivity?: (event: { timestamp: number; averageVolume: number }) => void;
  onPermissionDenied: (error: any) => void;
  onStateChange?: (state: AudioMonitoringState) => void;
  onVolumeChange?: (volume: number) => void;
}

class AudioActivityDetector {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private monitorInterval: NodeJS.Timeout | null = null;
  private state: AudioMonitoringState = "idle";
  private lastActivityTimestamp = 0;
  private consecutiveVoiceHits = 0;
  private callbacks: AudioMonitoringCallbacks | null = null;
  private options: Required<AudioMonitoringOptions> = {
    pollIntervalMs: 250,
    volumeThreshold: 20,
    cooldownMs: 30000,
    consecutiveWindowsRequired: 2
  };

  /**
   * Checks whether the current runtime environment supports audio capture and analysis
   */
  public isSupported(): boolean {
    if (typeof window === "undefined") return false;
    const hasMediaDevices = !!(navigator?.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
    const hasAudioContext = !!(window.AudioContext || (window as any).webkitAudioContext);
    return hasMediaDevices && hasAudioContext;
  }

  public getState(): AudioMonitoringState {
    return this.state;
  }

  private setState(newState: AudioMonitoringState) {
    this.state = newState;
    if (this.callbacks?.onStateChange) {
      this.callbacks.onStateChange(newState);
    }
  }

  /**
   * Prompts for microphone access and starts local real-time voice activity monitoring.
   */
  public async start(
    callbacks: AudioMonitoringCallbacks,
    options?: AudioMonitoringOptions
  ): Promise<boolean> {
    this.callbacks = callbacks;
    if (options) {
      this.options = { ...this.options, ...options };
    }

    if (!this.isSupported()) {
      console.warn("[AudioProctor] Web Audio or MediaDevices API is not supported in this runtime.");
      this.setState("unsupported");
      return false;
    }

    // Stop any existing stream before starting a new one
    this.stop();

    try {
      this.setState("requesting");

      // Request standard audio input stream with echo cancellation and noise suppression
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      this.mediaStream = stream;

      // Initialize Web Audio Context
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioContext = new AudioContextClass();

      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume().catch(() => {});
      }

      // Create AnalyserNode (FFT size 512 = 256 frequency bins, ultra-low CPU consumption)
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.3;

      // Connect source to analyser only (NOT to destination/speakers, avoiding any audio loopback)
      this.sourceNode = this.audioContext.createMediaStreamSource(stream);
      this.sourceNode.connect(this.analyser);

      this.setState("active");
      this.lastActivityTimestamp = 0;
      this.consecutiveVoiceHits = 0;

      // Buffer allocations for periodic analysis
      const bufferLength = this.analyser.frequencyBinCount; // 256
      const timeData = new Uint8Array(this.analyser.fftSize);
      const freqData = new Uint8Array(bufferLength);

      // Start periodic lightweight polling loop (e.g. 4 times per second)
      this.monitorInterval = setInterval(() => {
        if (!this.analyser || this.state !== "active") return;

        // 1. Measure RMS volume from Time Domain
        this.analyser.getByteTimeDomainData(timeData);
        let sumSquaredDiff = 0;
        for (let i = 0; i < timeData.length; i++) {
          const diff = timeData[i] - 128;
          sumSquaredDiff += diff * diff;
        }
        const rms = Math.sqrt(sumSquaredDiff / timeData.length);
        // Normalize to a 0 - 100 percentage scale
        const normalizedVolume = Math.min(100, Math.round((rms / 64) * 100));

        if (this.callbacks?.onVolumeChange) {
          this.callbacks.onVolumeChange(normalizedVolume);
        }

        // 2. Measure vocal frequency spectrum energy (approx 100 Hz to 3000 Hz)
        // With sample rate ~44100Hz or ~48000Hz, bin width is ~86Hz-93Hz.
        // Index range 2 to 35 covers ~170Hz - ~3000Hz (human vocal fundamental and harmonics)
        this.analyser.getByteFrequencyData(freqData);
        let voiceBandEnergy = 0;
        const startBin = 2;
        const endBin = Math.min(36, bufferLength);
        for (let i = startBin; i < endBin; i++) {
          voiceBandEnergy += freqData[i];
        }
        const avgVoiceBandEnergy = (voiceBandEnergy / (endBin - startBin));

        // 3. Determine if current window exhibits speech/voice characteristics
        // Both RMS volume and vocal band concentration must exceed threshold
        const isVoiceCandidate = normalizedVolume >= this.options.volumeThreshold && avgVoiceBandEnergy >= 25;

        if (isVoiceCandidate) {
          this.consecutiveVoiceHits++;
        } else {
          this.consecutiveVoiceHits = 0;
        }

        // 4. Trigger informational callback if sustained over the required window count and cooldown elapsed
        const now = Date.now();
        if (
          this.consecutiveVoiceHits >= this.options.consecutiveWindowsRequired &&
          now - this.lastActivityTimestamp >= this.options.cooldownMs
        ) {
          this.lastActivityTimestamp = now;
          this.consecutiveVoiceHits = 0;

          const eventPayload = {
            timestamp: now,
            averageVolume: normalizedVolume
          };

          if (this.callbacks?.onAudioActivity) {
            this.callbacks.onAudioActivity(eventPayload);
          } else if (this.callbacks?.onVoiceActivity) {
            this.callbacks.onVoiceActivity(eventPayload);
          }
        }
      }, this.options.pollIntervalMs);

      return true;
    } catch (err: any) {
      console.warn("[AudioProctor] Microphone access denied or encountered error:", err);
      this.stop();
      this.setState("denied");
      if (this.callbacks?.onPermissionDenied) {
        this.callbacks.onPermissionDenied(err);
      }
      return false;
    }
  }

  /**
   * Immediately terminates all microphone tracks, halts analysis intervals,
   * closes the AudioContext, and resets monitoring state.
   */
  public stop() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch (e) {}
      this.sourceNode = null;
    }

    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch (e) {}
      this.analyser = null;
    }

    if (this.audioContext) {
      try {
        if (this.audioContext.state !== "closed") {
          this.audioContext.close().catch(() => {});
        }
      } catch (e) {}
      this.audioContext = null;
    }

    if (this.mediaStream) {
      try {
        if (typeof this.mediaStream.getAudioTracks === "function") {
          this.mediaStream.getAudioTracks().forEach((track) => {
            track.stop();
            track.enabled = false;
          });
        }
        this.mediaStream.getTracks().forEach((track) => {
          track.stop();
          track.enabled = false;
        });
      } catch (e) {}
      this.mediaStream = null;
    }

    this.consecutiveVoiceHits = 0;
    if (this.callbacks?.onVolumeChange) {
      this.callbacks.onVolumeChange(0);
    }
    this.setState("idle");
  }
}

// Global singleton instance for easy lifecycle control
export const audioActivityDetector = new AudioActivityDetector();
