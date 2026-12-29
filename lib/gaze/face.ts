import type { FaceLandmarker } from "@mediapipe/tasks-vision";

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

const WASM_PATH = "/mediapipe/wasm";
const MODEL_PATH = "/models/face_landmarker.task";

/** Load MediaPipe Face Landmarker once per page. Tries GPU, then CPU. */
export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      const common = {
        runningMode: "VIDEO" as const,
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      };
      try {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...common,
          baseOptions: { modelAssetPath: MODEL_PATH, delegate: "GPU" },
        });
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...common,
          baseOptions: { modelAssetPath: MODEL_PATH, delegate: "CPU" },
        });
      }
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}
