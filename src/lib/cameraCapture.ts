export interface CameraCaptureResult {
  ok: boolean;
  dataUrl?: string;
  capturedAt?: number;
  error?: string;
}

const MAX_CAPTURE_WIDTH = 480;
const JPEG_QUALITY = 0.68;

/**
 * Captures a single compressed JPEG snapshot from the user's webcam
 * and immediately releases all hardware camera tracks.
 */
export async function captureWebcamPhoto(): Promise<CameraCaptureResult> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      error: "Camera is not supported in this browser or context."
    };
  }

  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: "user"
      },
      audio: false
    });

    video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      if (!video) {
        reject(new Error("Video element initialization failed."));
        return;
      }
      const timeout = setTimeout(() => reject(new Error("Camera timed out while initializing.")), 7000);
      video.onloadedmetadata = () => {
        clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("Unable to read video stream from camera."));
      };
    });

    await video.play().catch(() => {});

    // Give auto-exposure/webcam sensor a brief moment to produce a clear frame
    await new Promise((resolve) => setTimeout(resolve, 350));

    const sourceWidth = video.videoWidth || 640;
    const sourceHeight = video.videoHeight || 480;
    const scale = sourceWidth > MAX_CAPTURE_WIDTH ? MAX_CAPTURE_WIDTH / sourceWidth : 1;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        ok: false,
        error: "Could not create image canvas context."
      };
    }

    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);

    if (!dataUrl || !dataUrl.startsWith("data:image/jpeg;base64,")) {
      return {
        ok: false,
        error: "Captured image was empty or invalid."
      };
    }

    return {
      ok: true,
      dataUrl,
      capturedAt: Date.now()
    };
  } catch (err: any) {
    const msg =
      err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
        ? "Camera permission denied."
        : err?.name === "NotFoundError"
          ? "No camera device detected."
          : err?.message || "Failed to capture camera photo.";
    return {
      ok: false,
      error: msg
    };
  } finally {
    if (video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // ignore cleanup errors
      }
    }
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore cleanup errors
        }
      });
    }
  }
}
