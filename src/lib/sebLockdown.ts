/**
 * Safe Exam Browser (SEB) Client Lockdown & Virtual Environment Detection Utilities
 */

export interface VMDetectionResult {
  isVirtualMachine: boolean;
  detectedVendor: string;
  detectedRenderer: string;
  indicators: string[];
}

const VM_RENDERER_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /vmware|svga3d/i, label: "VMware Hypervisor GPU (SVGA3D)" },
  { pattern: /virtualbox|vbox/i, label: "Oracle VirtualBox Virtual GPU" },
  { pattern: /parallels/i, label: "Parallels Desktop Virtual GPU" },
  { pattern: /qemu|virtio|virgl|bochs/i, label: "QEMU / KVM VirtIO Virtual GPU" },
  { pattern: /hyper-v|hyperv|rdpdd/i, label: "Microsoft Hyper-V Virtual Video" },
  { pattern: /xen|citrix/i, label: "Xen / Citrix Virtual Environment" }
];

/**
 * Detects whether the browser is executing inside a Virtual Machine or Hypervisor environment
 * instead of a native hardware environment using WebGL unmasked renderer/vendor inspection
 * and platform hardware heuristics.
 */
export function detectVirtualEnvironment(): VMDetectionResult {
  const indicators: string[] = [];
  let detectedVendor = "Unknown Vendor";
  let detectedRenderer = "Unknown Renderer";

  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);

    if (gl) {
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        detectedVendor = String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || "Standard Vendor");
        detectedRenderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "Standard Renderer");
      } else {
        detectedVendor = String(gl.getParameter(gl.VENDOR) || "Standard Vendor");
        detectedRenderer = String(gl.getParameter(gl.RENDERER) || "Standard Renderer");
      }

      const combinedGpuString = `${detectedVendor} ${detectedRenderer}`;
      for (const item of VM_RENDERER_PATTERNS) {
        if (item.pattern.test(combinedGpuString)) {
          indicators.push(item.label);
        }
      }
    }
  } catch (err) {
    console.warn("SEB VM WebGL check warning:", err);
  }

  // Check user-agent / platform for explicit virtual machine markers
  try {
    const ua = navigator.userAgent || "";
    if (/VirtualBox|VMware|Parallels|QEMU/i.test(ua)) {
      indicators.push("Virtual Machine User-Agent Signature");
    }
  } catch {
    // ignore
  }

  return {
    isVirtualMachine: indicators.length > 0,
    detectedVendor,
    detectedRenderer,
    indicators
  };
}

/**
 * Engages W3C Keyboard Lock API (when in Fullscreen on supported Chromium browsers)
 * to intercept system keys such as Windows Start Menu (Meta), Alt+Tab, Escape, and F10.
 */
export async function engageSEBKeyboardLock(): Promise<boolean> {
  try {
    const nav = navigator as any;
    if (nav.keyboard && typeof nav.keyboard.lock === "function") {
      await nav.keyboard.lock([
        "Escape",
        "MetaLeft",
        "MetaRight",
        "AltLeft",
        "AltRight",
        "Tab",
        "F10",
        "F11",
        "ControlLeft",
        "ControlRight",
        "ContextMenu",
        "Delete"
      ]);
      return true;
    }
  } catch (err) {
    // Keyboard lock is best-effort and requires fullscreen in Chromium browsers
    console.debug("SEB Keyboard Lock API unavailable or restricted in this context:", err);
  }
  return false;
}

/**
 * Releases W3C Keyboard Lock API when leaving the exam session.
 */
export function releaseSEBKeyboardLock(): void {
  try {
    const nav = navigator as any;
    if (nav.keyboard && typeof nav.keyboard.unlock === "function") {
      nav.keyboard.unlock();
    }
  } catch {
    // ignore
  }
}
