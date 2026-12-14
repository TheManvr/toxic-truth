export function resolveVendorUrls(vendorBase = './vendor/mediapipe', documentBaseUrl = 'http://localhost:8080/') {
  const cleanBase = String(vendorBase || './vendor/mediapipe').replace(/\/+$/, '');
  const baseUrl = new URL(`${cleanBase}/`, documentBaseUrl);
  return {
    bundle: new URL('vision_bundle.mjs', baseUrl).href,
    wasm: new URL('wasm', baseUrl).href,
    handModel: new URL('hand_landmarker.task', baseUrl).href,
    faceModel: new URL('face_landmarker.task', baseUrl).href,
  };
}

export class TrackingEngine {
  constructor({ vendorBase = './vendor/mediapipe' } = {}) {
    this.vendorBase = vendorBase;
    this.videoEl = null;
    this.stream = null;
    this.handLandmarker = null;
    this.faceLandmarker = null;
    this.faceEnabled = false;
    this.ready = false;
    this.loading = false;
    this.error = null;
    this.lastVideoTime = -1;
    this.lastHands = [];
    this.lastFace = null;
    this.lastDetectMs = 0;
    this.minIntervalMs = 25; // ~40 Hz ML inference for smooth responsive hand movement
  }

  setFaceEnabled(enabled) {
    this.faceEnabled = Boolean(enabled);
    if (!this.faceEnabled) {
      this.lastFace = null;
    }
  }

  getStatus() {
    return {
      ready: this.ready,
      loading: this.loading,
      error: this.error,
      faceEnabled: this.faceEnabled,
      videoReady: Boolean(this.videoEl && this.videoEl.readyState >= 2),
    };
  }

  async init({ videoEl }) {
    if (this.ready) return { ok: true };
    if (this.loading) return { ok: false, error: 'Already initializing' };

    this.loading = true;
    this.error = null;
    this.videoEl = videoEl;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Webcam API is unavailable in this browser.');
      }

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      const baseUri = typeof document !== 'undefined' ? document.baseURI : window.location.href;
      const urls = resolveVendorUrls(this.vendorBase, baseUri);
      const visionMod = await import(urls.bundle);
      const { FilesetResolver, HandLandmarker, FaceLandmarker } = visionMod;
      const vision = await FilesetResolver.forVisionTasks(urls.wasm);

      this.handLandmarker = await this.#createLandmarkerWithFallback(HandLandmarker, vision, {
        baseOptions: {
          modelAssetPath: urls.handModel,
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.35,
        minHandPresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      });

      this.faceLandmarker = await this.#createLandmarkerWithFallback(FaceLandmarker, vision, {
        baseOptions: {
          modelAssetPath: urls.faceModel,
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        minFaceDetectionConfidence: 0.35,
        minFacePresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      });

      this.ready = true;
      this.loading = false;
      return { ok: true };
    } catch (err) {
      this.stop();
      if (this.videoEl) {
        this.videoEl.srcObject = null;
      }
      this.loading = false;
      this.ready = false;
      this.error = err?.message || 'Unable to start camera or MediaPipe models.';
      return { ok: false, error: this.error };
    }
  }

  async #createLandmarkerWithFallback(LandmarkerClass, vision, options) {
    try {
      return await LandmarkerClass.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'GPU' },
      });
    } catch {
      return await LandmarkerClass.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'CPU' },
      });
    }
  }

  detect(nowMs) {
    if (!this.ready || !this.videoEl || this.videoEl.readyState < 2) {
      return { hands: [], face: null, videoReady: false, error: this.error };
    }

    const currentTime = this.videoEl.currentTime;
    if (currentTime === this.lastVideoTime || nowMs - this.lastDetectMs < this.minIntervalMs) {
      return {
        hands: this.lastHands,
        face: this.lastFace,
        videoReady: true,
        error: null,
      };
    }

    this.lastVideoTime = currentTime;
    this.lastDetectMs = nowMs;

    try {
      const handRes = this.handLandmarker.detectForVideo(this.videoEl, nowMs);
      this.lastHands = (handRes?.landmarks || []).map((hand) =>
        hand.map((lm) => ({ x: 1 - lm.x, y: lm.y, z: lm.z ?? 0 }))
      );

      if (this.faceEnabled && this.faceLandmarker) {
        const faceRes = this.faceLandmarker.detectForVideo(this.videoEl, nowMs);
        const firstFace = faceRes?.faceLandmarks?.[0] || null;
        this.lastFace = firstFace
          ? firstFace.map((lm) => ({ x: 1 - lm.x, y: lm.y, z: lm.z ?? 0 }))
          : null;
      } else {
        this.lastFace = null;
      }
    } catch (err) {
      this.error = err?.message || 'Tracking error';
    }

    return {
      hands: this.lastHands,
      face: this.lastFace,
      videoReady: true,
      error: this.error,
    };
  }

  stop() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.ready = false;
  }
}
